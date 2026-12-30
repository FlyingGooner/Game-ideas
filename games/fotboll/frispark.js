// games/fotboll/frispark.js – Ytterfot som frisparksspel (0.8.0): en serie med tio frisparkar runt straffområdet.
// Datorn ställer upp en mur och en målvakt. Du skjuter direkt (skruv runt eller över muren) – bara skott sedan 0.8.4 – tills
// det blir mål, räddning, att bollen går ut, att försvararna tar den eller att tiden går ut. Bygger på Match i engine.js (samma fysik, svep, löpningar, tacklingar och målvakt).
import { PITCH, GOAL, BOX, R, step, predict, shot, newBall } from './physics.js';
import { Match, SPEED } from './engine.js';
import { makeNet, netStep, G2 } from './net.js';
import { capsules, hitBody } from './body.js';
import { RU } from './anim.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, k) => a + (b - a) * k;
const { RUN, JOG } = SPEED;
export const TRIES = 10;
const GZ = -PITCH.hl;          // målet du anfaller
const LIVE = 3.5;              // sekunder efter skottet innan nästa frispark (bara skott sedan 0.8.4)
const WALL_D = 9.15;
// poäng: mål 3, i krysset +1, genom tavlan +2 (play: mål efter passning, fanns till 0.8.3)
export const POINTS = { direct: 3, play: 2, corner: 1, target: 2 };
// Tavlorna i kryssen (användaren 2026-12-30: "tavlor vid kryssen som går sönder när man träffar"): hänger i ribban
// strax bakom mållinjen. Bollen som går in genom en tavla krossar den: 2 extra poäng. Hela igen vid nästa frispark.
export const TARGET = { size: 0.75, x: GOAL.hw - 0.5, y: GOAL.h - 0.5, z: -0.12 };
export const targetHit = (x, y) => [-1, 1].findIndex((s) => Math.abs(x - s * TARGET.x) < TARGET.size / 2 + R * 0.6 && Math.abs(y - TARGET.y) < TARGET.size / 2 + R * 0.6);

export class FreeKick extends Match {
  constructor(o = {}) {
    super({ ...o, len: 99 });
    this.net = makeNet(GZ);
    this.fk = true; this.tries = TRIES; this.tryN = -1; this.points = 0; this.goals = 0; this.directs = 0; this.corners = 0;
    this.ref = { x: -30, z: 0, vx: 0, vz: 0, yaw: 0, ph: 0 };
    this.nextTry();
  }
  keeper(s) { return this.players.find((p) => p.t === s && p.role === 'gk') || null; }
  get minute() { return Math.min(TRIES, this.tryN + 1); }
  kickoff() { /* ersätts av setupTry */ }

  /* ---------- En frispark läggs ut ---------- */
  nextTry() {
    this.tryN++;
    if (this.tryN >= TRIES) {
      this.tryN = TRIES - 1; this.state = 'end'; this.over = true; this.owner = null;
      this.say('SLUT', { big: true, dur: 3, color: '#e6ff9a' }); this.events.push({ k: 'whistle' }, { k: 'over' });
      return;
    }
    this.setupTry();
  }
  setupTry() {
    const r = this.r;
    this.targets = [-1, 1].map((s) => ({ x: s * TARGET.x, y: TARGET.y, z: GZ + TARGET.z, broken: null }));
    // var: 18–31 m från målet, utanför straffområdet, inte för snett
    let bx, bz, d;
    for (let i = 0; i < 40; i++) {
      d = 18 + r() * 13; const a = (r() - 0.5) * 1.5 * (d < 22 ? 0.75 : 1);
      bx = Math.sin(a) * d; bz = GZ + Math.cos(a) * d;
      if (bz > GZ + BOX.d + 1 || Math.abs(bx) > BOX.hw + 1) break;
    }
    this.fkDist = Math.round(Math.hypot(bx, bz - GZ));
    this.state = 'kickoff'; this.stT = this.t; this.pending = null; this.endWhy = null; this.kicks = 0; this.kickT = 0; this.pass = null; this.queued = null; this.shotBy = null;
    this.netAt = null; this.scorer = null; this.runs = [null, null]; this.steer = null; this.pick = null; this.path = [];
    Object.assign(this.ball, newBall(bx, bz)); this.net.touch = 0;
    const tg = { x: -bx, z: GZ - bz }, tl = Math.hypot(tg.x, tg.z), ux = tg.x / tl, uz = tg.z / tl;   // riktningen mot målet
    const yawTo = (p, x, z) => { p.yaw = Math.atan2(x - p.x, z - p.z); };
    const P = []; const put = (p, x, z) => { p.x = x; p.z = z; p.hx = x; p.hz = z; p.vx = p.vz = 0; p.act = null; p.cool = 0; p.tk = 0; p.jumpT = null; P.push(p); return p; };
    // ditt lag: bara skytten bakom bollen (användaren 2026-12-30: inga passningar, bara skott på mål)
    const side = bx > 2 ? -1 : bx < -2 ? 1 : r() < 0.5 ? -1 : 1;
    // högerfotad: ansatsen snett bakifrån från stödbenets sida (R = (−fz, fx) pekar mot sparkbenet, se rig.js)
    const k = put(this.mkP(0, 10, 'fwd'), bx - ux * 2.3 + uz * 1.3, bz - uz * 2.3 - ux * 1.3); yawTo(k, bx, bz);
    // datorn: målvakt och mur
    const gk = put(this.mkP(1, 0, 'gk'), clamp(-bx * 0.08 + (bx > 0 ? -0.5 : 0.5), -2, 2), GZ + 0.6); yawTo(gk, bx, bz);
    const n = Math.max(2, (d < 21 ? 5 : d < 25 ? 4 : d < 29 ? 3 : 2) + (this.lvl === 2 && d < 28 ? 1 : 0) - (this.lvl === 0 && d > 21 ? 1 : 0));
    // muren täcker den närmaste stolpen; mitt framför målet: mitten
    const near = Math.abs(bx) < 3 ? 0 : Math.sign(bx) * (GOAL.hw - n * 0.32 + 0.5);
    const wx = near - bx, wz = GZ - bz, wl = Math.hypot(wx, wz), wux = wx / wl, wuz = wz / wl, cx = bx + wux * WALL_D, cz = bz + wuz * WALL_D;
    for (let i = 0; i < n; i++) { const o = (i - (n - 1) / 2) * 0.62, w = put(this.mkP(1, 1 + i, 'wall'), cx - wuz * o, cz + wux * o); yawTo(w, bx, bz); }
    this.players = P;
    this.ref = { ...this.ref, x: bx + (bx > 0 ? -12 : 12), z: bz - 6, vx: 0, vz: 0 };
    this.take(k, 0);
    this.say('FRISPARK ' + (this.tryN + 1) + ' AV ' + TRIES, { dur: 1.6, y: 0.24, color: '#e6ff9a' });
    this.say(this.fkDist + ' M', { dur: 1.6, y: 0.3, delay: 0.15, color: '#ffffff' });
    this.events.push({ k: 'whistle', short: true });
  }

  /* ---------- Varje bild ---------- */
  update(dt) {
    this.t += dt;
    if (this.over) return;
    const st = this.state;
    if (st === 'kickoff' && this.auto && this.owner && !this.pending && this.t - this.stT > 1.5) this.demoKick();
    if (this.pending && this.t >= this.pending.t && this.state === 'kickoff') {   // foten träffar bollen
      const pd = this.pending; pd.fire(); const q = pd.p;
      if (q.act && q.act.k === 'kick') Object.assign(q.act, { ru: true, curl: pd.curl, hard: pd.hard });
      this.pending = null;
    }
    if (st === 'play' && this.t - this.kickT > LIVE) this.endTry('time');
    if (st === 'goal' && this.t - this.stT > 3.0) this.nextTry();
    if (st === 'after' && this.t - this.stT > 1.7) this.nextTry();
    if (this.over) return;
    const frozen = this.state === 'kickoff' || this.state === 'after';
    this.thinkTeams(frozen);
    for (const p of this.players) this.move(p, dt, this.state === 'kickoff');
    { const f = this.ref, b = this.ball, tx = clamp(b.x + (b.x > 0 ? -11 : 11), -PITCH.hw + 3, PITCH.hw - 3), tz = clamp(b.z + 4, -PITCH.hl + 6, 0);
      const dx = tx - f.x, dz = tz - f.z, d = Math.hypot(dx, dz), v = d > 0.6 ? Math.min(6.2, d * 1.1) : 0;
      f.vx = lerp(f.vx, d ? dx / d * v : 0, Math.min(1, dt * 3)); f.vz = lerp(f.vz, d ? dz / d * v : 0, Math.min(1, dt * 3)); f.x += f.vx * dt; f.z += f.vz * dt;
      const sp = Math.hypot(f.vx, f.vz); f.yaw = sp > 0.4 ? Math.atan2(f.vx, f.vz) : Math.atan2(b.x - f.x, b.z - f.z); f.ph += dt * (4 + sp * 1.4); }
    this.acc += dt;
    while (this.acc >= 1 / 120) { this.acc -= 1 / 120; this.ballStep(); }
    this.animate(dt);
  }
  // Demon i menyn: datorn tar frisparken själv.
  // Bara skott: ett svep mot målet från frisparken, inget annat (inga passningar, inga tryck, inga tacklingar).
  planUser(g) { if (this.state !== 'kickoff' || this.pending) return null; const pl = super.planUser(g); return pl && pl.kind === 'shot' ? pl : null; }
  // Svepet väljer skottet; skytten tar sin ansats (två steg, anim.js RU) och skottet går när foten träffar bollen.
  userAct(g) {
    if (!this.planUser(g)) return null;
    this.runUp(this.owner, g.dir, g.side, g.pw, () => { this.pending = null; super.userAct(g); });
    return 'shot';
  }
  runUp(p, dir, curl, hard, fire) {
    const b = this.ball, l = Math.hypot(dir[0], dir[1]) || 1, fx = dir[0] / l, fz = dir[1] / l, rx = -fz, rz = fx;
    const to = { x: b.x - fx * 0.12 - rx * 0.2, z: b.z - fz * 0.12 - rz * 0.2 };   // stödfoten bredvid bollen, sparkfoten når den
    p.act = { k: 'runup', t0: this.t, from: { x: p.x, z: p.z }, to, yaw: Math.atan2(fx, fz), curl, hard };
    this.pending = { t: this.t + RU - 0.025, fire, p, curl, hard };   // när tån passerar bollen
  }
  // ansatsen: från startplatsen till stödfotens plats, vänder sig mot skottet
  move(p, dt, frozen) {
    const a = p.act;
    if (a && a.k === 'runup') {
      const k = Math.min(1, (this.t - a.t0) / (RU - 0.06)), e = k * k * (3 - 2 * k) * 0.35 + k * 0.65, ox = p.x, oz = p.z;
      p.x = a.from.x + (a.to.x - a.from.x) * e; p.z = a.from.z + (a.to.z - a.from.z) * e;
      p.vx = (p.x - ox) / Math.max(dt, 1e-3); p.vz = (p.z - oz) / Math.max(dt, 1e-3);
      let dy = a.yaw - p.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); p.yaw += dy * Math.min(1, dt * 14);
      return;
    }
    super.move(p, dt, frozen);
  }
  userTap() { return null; }
  demoKick() {
    const p = this.owner, r = this.r;
    const side = this.ball.x > 0 ? -1 : 1, tx = side * (1.8 + r() * 1.5), ty = 1.5 + r() * 0.8;
    const dx = tx - this.ball.x, dz = GZ - this.ball.z, l = Math.hypot(dx, dz), curl = -side * (2 + r() * 3);
    this.runUp(p, [dx / l, dz / l], -curl / 9.5, 0.7, () => { this.pending = null; this.kick(p, shot(this.foot(p), tx, ty, GZ, 25 + r() * 5, curl), 'shot', null, { x: tx, z: GZ }); });
  }
  kick(p, v, kind, to, target) {
    const first = this.state === 'kickoff';
    this.screen = first && kind === 'shot' && this.players.some((q) => q.role === 'wall') ? 0.12 : 0;   // muren skymmer målvakten
    super.kick(p, v, kind, to, target); this.screen = 0;
    this.kicks++;
    if (first) {
      this.state = 'play'; this.kickT = this.t; this.gotAt = this.t;
      if (kind === 'shot') for (const q of this.players) if (q.role === 'wall' && this.r() < [0.6, 0.82, 0.95][this.lvl]) q.jumpT = this.t + 0.04 + this.r() * 0.12;   // muren hoppar
    }
  }
  take(p, wait) {
    super.take(p, wait);
    if (this.fk && p.t === 1 && this.state === 'play') this.endTry(p.role === 'gk' ? 'save' : 'clear');
    else if (this.fk && p.t === 0 && this.state === 'play') this.endTry('time');   // returen till skytten: bara ett skott per frispark
  }
  carry(p) { if (this.state === 'kickoff') return; super.carry(p); }   // bollen ligger still på platsen tills frisparken tas
  endTry(why) {
    if (this.state !== 'play') return;
    this.endWhy = why;
    this.state = 'after'; this.stT = this.t; this.pass = null; this.queued = null;
    const T = { save: ['RÄDDAD', '#9fb8ff'], clear: ['RENSAD', '#9fb8ff'], miss: ['UTANFÖR', '#ffffff'], time: ['INGET MÅL', '#ffffff'] }[why];
    if (!(why === 'save' && this.texts.some((m) => m.text === 'RÄDDNING!' && this.t - m.t0 < 0.6))) this.say(T[0], { dur: 1.4, y: 0.3, color: T[1] });   // inte två texter om samma räddning
    this.events.push({ k: 'whistle', short: true }, { k: 'tryEnd', why });
  }
  goal(s, x = this.ball.x, y = this.ball.y) {
    if (this.state !== 'play') return;
    const direct = this.kicks === 1, corner = Math.abs(x) > GOAL.hw - 1.1 && y > GOAL.h - 0.9 || Math.abs(x) > GOAL.hw - 0.5 || y > GOAL.h - 0.45;
    const ti = targetHit(x, y), tg = ti >= 0 && this.targets && !this.targets[ti].broken ? this.targets[ti] : null;
    if (tg) { tg.broken = { t: this.t, vx: this.ball.vx, vy: this.ball.vy, vz: this.ball.vz }; this.targetsHit = (this.targetsHit || 0) + 1; this.events.push({ k: 'target', x: tg.x, y: tg.y, z: tg.z }); }
    const pts = (direct ? POINTS.direct : POINTS.play) + (corner ? POINTS.corner : 0) + (tg ? POINTS.target : 0);
    this.points += pts; this.goals++; if (direct) this.directs++; if (corner) this.corners++;
    this.score = [this.points, 0]; this.scored = 0; this.scorer = this.kicker && this.kicker.t === 0 ? this.kicker : null;
    this.state = 'goal'; this.stT = this.t; this.cheer = this.t; this.owner = null; this.pass = null;
    this.netAt = { x: this.ball.x, y: this.ball.y, z: GZ, t: this.t, v: Math.hypot(this.ball.vx, this.ball.vz) };
    this.events.push({ k: 'goal', team: 0, pts, direct, corner, target: !!tg });
    this.texts = [];   // inga andra texter över målet
    this.say('MÅÅÅL!', { big: true, dur: 2.4, color: '#ffd23f' });
    this.say('+' + pts + (tg ? ' TAVLAN!' : corner ? ' KRYSSET!' : direct ? ' DIREKT!' : ''), { dur: 2, delay: 0.45, y: 0.4, color: '#ffffff' });
  }

  /* ---------- Bollen ---------- */
  ballStep() {
    const b = this.ball;
    if (this.owner) { if (this.owner.act && this.owner.act.k === 'dive') this.carry(this.owner); return; }
    const pz = b.z, px = b.x, py = b.y;
    if (step(b) === 'bounce' && b.vy > 1.5) this.events.push({ k: 'bounce' });
    this.pathTick();
    netStep(this.net, this.state === 'goal' ? b : null, 1 / 120);   // nätet tar emot bollen efter mål och svänger sedan ut
    if (this.state === 'goal') { this.inNet(); return; }
    if (this.state !== 'play') return;
    this.frame(px, py, pz);
    this.saveCheck();
    this.bodyBlock();
    if ((pz - GZ) * (b.z - GZ) <= 0 && pz !== b.z) {
      const k = (pz - GZ) / (pz - b.z), x = px + (b.x - px) * k, y = py + (b.y - py) * k;
      if (Math.abs(x) < GOAL.hw && y < GOAL.h) { this.goal(0, x, y); return; }
      if (Math.abs(x) < GOAL.hw + 2.5 && y < GOAL.h + 1.5 && this.shotBy === 0) { this.events.push({ k: 'near', team: 0 }); this.cheer = this.t - 1.6; this.say('NÄRA!', { dur: 1, y: 0.24 }); }
      this.endTry('miss'); return;
    }
    if (Math.abs(b.x) > PITCH.hw + R || b.z > 0) { this.endTry('miss'); return; }
    this.pickup();
  }
  // Bollen träffar en försvarare i kroppen (muren, eller någon som står i vägen) och studsar.
  bodyBlock() {
    const b = this.ball, sp = Math.hypot(b.vx, b.vy, b.vz); if (sp < 3) return;
    for (const p of this.players) {
      if (p === this.owner || p.role === 'gk' || (p.act && (p.act.k === 'down' || p.act.k === 'slide'))) continue;
      if (p.t === 0 && (p === this.kicker && this.t - this.kickT < 0.4 || (this.pass && this.pass.to === p))) continue;   // skytten och mottagaren
      if (Math.abs(b.x - p.x) > 1.4 || Math.abs(b.z - p.z) > 1.4) continue;
      const jumping = p.jumpT != null && this.t - p.jumpT > 0 && this.t - p.jumpT < 0.6;
      if (b.y < 0.95 && !jumping) continue;   // låga bollar tas eller blockeras med foten (pickup)
      // fort boll: kolla också mellanlägen i steget, så att ett hårt skott inte smiter igenom ett ben (38 m/s = 32 cm per steg)
      const caps = capsules(this.targetPose(p).P), n = sp > 15 ? 3 : 1; let part = null;
      for (let k = n - 1; k >= 0 && !part; k--) {
        const q = k ? { ...b, x: b.x - b.vx * k / n / 120, y: b.y - b.vy * k / n / 120, z: b.z - b.vz * k / n / 120 } : b;
        part = hitBody(q, caps); if (part && q !== b) Object.assign(b, q);
      }
      if (!part) continue;
      this.last = p.t; this.pass = null; this.shotBy = null; this.path = predict(b, 3);
      this.events.push({ k: 'block', part });
      if (p.t === 1) this.say(p.role === 'wall' ? 'I MUREN' : part === 'head' ? 'NICK' : 'BLOCKERAD', { dur: 0.9, y: 0.3, color: '#9fb8ff' });
      return;
    }
  }
  // Nätet tar emot bollen (net.js); bara om något går snett hålls bollen inom nätets baksida.
  inNet() {
    const b = this.ball, back = -PITCH.hl - G2.back - 0.5;
    if (b.z < back) { b.z = back; b.vz = Math.abs(b.vz) * 0.1; }
    if (Math.abs(b.x) > GOAL.hw + 0.3 && b.z < -PITCH.hl) { b.x = Math.sign(b.x) * (GOAL.hw + 0.3); b.vx *= -0.2; }
  }

  /* ---------- Spelarna ---------- */
  thinkTeams(frozen) {
    const o = this.owner, t = this.t, b = this.ball;
    if (this.state === 'goal') {
      const sc = this.scorer;
      for (const p of this.players) {
        if (p.t === 0 && p === sc) p.goal = { x: Math.sign(p.x || 1) * 12, z: GZ + 10, v: RUN * 0.6 };   // målskytten jublar
        else if (p.t === 0 && sc) p.goal = { x: sc.x + (p.i % 3 - 1) * 0.9, z: sc.z + 0.9, v: RUN * 0.8 };
        else p.goal = { x: p.x, z: p.z, v: 0 };
      }
      return;
    }
    if (frozen) { for (const p of this.players) if (p !== o) { if (p.role === 'gk' && this.state === 'after') this.keeperThink(p); else p.goal = { x: p.hx ?? p.x, z: p.hz ?? p.z, v: 1.5 }; } return; }
    const ch0 = !o ? this.chaser(0) : null, ch1 = !o ? this.chaser(1) : null, since = t - this.kickT;
    // ditt lag: den som hinner först tar bollen, de andra löper in i straffområdet
    for (const p of this.team(0)) {
      if (p === o) continue;
      if (ch0 && ch0.p === p && (this.pass || since > 0.8)) { p.goal = { x: ch0.x, z: ch0.z, v: RUN }; continue; }
      if (!p.runT || t > p.runT) { p.run = { x: clamp((this.r() - 0.5) * 16, -9, 9), z: GZ + 5 + this.r() * 9 }; p.runT = t + 1.8 + this.r() * 1.5; }
      p.goal = { x: p.run.x, z: p.run.z, v: RUN * 0.85 };
    }
    // datorn: en pressar den som har bollen, markerarna följer sina spelare, muren faller tillbaka efter skottet
    const press = o && o.t === 0 ? this.team(1).filter((p) => p.role !== 'gk' && !(p.act && p.act.k === 'down')).sort((a, c) => Math.hypot(a.x - o.x, a.z - o.z) - Math.hypot(c.x - o.x, c.z - o.z)).slice(0, this.lvl === 2 ? 2 : 1) : [];
    const gxz = (x, z, k) => { const gx = -x, gz = GZ - z, l = Math.hypot(gx, gz) || 1; return { x: x + gx / l * k, z: z + gz / l * k }; };
    for (const p of this.team(1)) {
      if (p.role === 'gk') { this.keeperThink(p); continue; }
      const v = RUN * this.L.spd;
      if (ch1 && ch1.p === p) { p.goal = { x: ch1.x, z: ch1.z, v }; continue; }
      if (press.includes(p)) { const k = press.indexOf(p), q = k ? gxz(o.x, o.z, 2.5) : { x: o.x + o.vx * 0.1, z: o.z + o.vz * 0.1 }; p.goal = { x: q.x, z: q.z, v: v * this.L.press }; continue; }
      if (p.role === 'wall' && since < 0.7) { p.goal = { x: p.x, z: p.z, v: 0 }; continue; }
      if (p.mark) { const m = p.mark, q = gxz(m.x + m.vx * 0.3, m.z + m.vz * 0.3, 1.1); p.goal = { x: q.x, z: q.z, v: v * 0.95 }; continue; }
      const q = gxz(b.x, b.z, Math.hypot(b.x, b.z - GZ) * 0.55); p.goal = { x: q.x + (p.i % 3 - 1) * 1.6, z: q.z, v: JOG };   // täcker ytan mellan bollen och målet
    }
    if (o) this.ownerThink(o);
  }
}
