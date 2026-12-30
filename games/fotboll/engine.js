// games/fotboll/engine.js – Ytterfot: en match 11 mot 11 utan DOM. Båda lagen spelar 4-4-2 och flyttar sig efter
// bollen; den som har bollen dribblar själv framåt. Du (lag 0, anfaller mot z = -52,5) passar och skjuter med svep
// (planUser/userAct) och tacklar med svep när datorn har bollen. Datorn (lag 1) passar, dribblar och skjuter själv.
// Bollen följer physics.js (samma fysik som Matchboll). Målvakterna läser skotten och dyker. Inkast, hörnor,
// inspark, avspark, halvtid och klocka. Händelser till ljud och effekter i this.events.
import { PITCH, GOAL, BOX, R, DT, newBall, step, predict, groundPass, loft, shot, crossing } from './physics.js';
import { joints } from './rig.js';
import { capsules, hitBody } from './body.js';
import * as A from './anim.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, k) => a + (b - a) * k;
const ease = (k) => 1 - Math.pow(1 - clamp(k, 0, 1), 3);
export function rng(seed) { let s = seed >>> 0 || 1; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const gauss = (r) => (r() + r() + r() - 1.5) * 1.15;

// spd: datorns löpfart, press: hur hårt den pressar, tackle: chans att vinna bollen av dig, icpt: chans att ta en
// passning, keep: målvaktens skicklighet, shoot: lust att skjuta, err: datorns fel, steal: din tacklings chans.
export const LEVELS = [
  { name: 'Lätt', spd: 0.86, press: 0.7, tackle: 0.22, icpt: 0.45, keep: 0.78, shoot: 0.45, err: 1.5, steal: 0.82 },
  { name: 'Medel', spd: 0.95, press: 0.88, tackle: 0.36, icpt: 0.65, keep: 0.86, shoot: 0.6, err: 1.0, steal: 0.7 },
  { name: 'Svår', spd: 1.03, press: 1, tackle: 0.5, icpt: 0.82, keep: 0.97, shoot: 0.75, err: 0.65, steal: 0.58 },
];
export const LENGTHS = [3, 5, 8];   // riktiga minuter per match (90 matchminuter)
export const CURL = 9.5;            // m/s² skruv vid fullt böjt svep (0.8.5: 6 → 9.5, tydligare skruv)
export const KITS = [
  { row: 0, shirt: '#e8344a', sleeve: '#e8344a', shorts: '#f4f4f4', socks: '#e8344a', shoe: '#1a1a1a' },
  { row: 1, shirt: '#2f6fe0', sleeve: '#2f6fe0', shorts: '#14204a', socks: '#2f6fe0', shoe: '#f4f4f4' },
];
const BOOTS = ['#1a1a1a', '#f4f4f4', '#ff5a2e', '#36d6e7', '#c8f03c', '#1a1a1a', '#ffd23f'];
export const REF_KIT = { shirt: '#16161c', sleeve: '#16161c', shorts: '#16161c', socks: '#16161c', shoe: '#1a1a1a' };
export const GK_KITS = [
  { row: 2, shirt: '#c8f03c', sleeve: '#c8f03c', shorts: '#1a1a1a', socks: '#c8f03c', shoe: '#1a1a1a', gloves: '#f4f4f4' },
  { row: 3, shirt: '#ff8a3d', sleeve: '#ff8a3d', shorts: '#1a1a1a', socks: '#ff8a3d', shoe: '#1a1a1a', gloves: '#f4f4f4' },
];
const SKINS = ['#e8b890', '#c98f66', '#8a5a3c', '#f0c8a0', '#a06a4a', '#d8a882', '#6e4a32'];
const HAIRS = ['#2a1d14', '#1a1a1a', '#6b4a2a', '#c9a060', '#3a2a1a', '#8a3a1a'];
// 4-4-2: roll, x (−1…1 av bredden), djup (0 = egen mållinje, 1 = motståndarens)
const FORM = [['gk', 0, 0.015], ['def', -0.7, 0.19], ['def', -0.24, 0.16], ['def', 0.24, 0.16], ['def', 0.7, 0.19],
  ['mid', -0.74, 0.4], ['mid', -0.24, 0.36], ['mid', 0.24, 0.36], ['mid', 0.74, 0.4], ['fwd', -0.2, 0.58], ['fwd', 0.22, 0.6]];
const NUMS = [1, 2, 4, 5, 3, 7, 8, 6, 11, 9, 10];
const L2 = PITCH.hl * 2;
export const dirOf = (s) => (s === 0 ? -1 : 1);            // anfallsriktning i z
export const ownGoalZ = (s) => -dirOf(s) * PITCH.hl;        // egna målets mållinje
const RUN = 7.2, JOG = 5, DRIB = 6.3, MYDRIB = 4.2;
export const SPEED = { RUN, JOG, DRIB, MYDRIB };

export class Match {
  constructor(o = {}) {
    this.lvl = clamp(o.lvl | 0, 0, 2); this.L = LEVELS[this.lvl]; this.len = o.len || 5; this.auto = !!o.auto;
    this.r = rng(o.seed || ((Math.random() * 1e9) | 0));
    this.t = 0; this.clock = 0; this.half = 1; this.score = [0, 0]; this.events = []; this.texts = []; this.over = false; this.runs = [null, null];
    this.ref = { x: -8, z: 6, vx: 0, vz: 0, yaw: Math.PI, ph: 0 };   // domaren följer spelet snett bakom bollen
    this.ball = newBall(); this.owner = null; this.last = 0; this.pass = null; this.path = []; this.acc = 0; this.cheer = -9;
    this.stats = { shots: [0, 0], passes: [0, 0], done: [0, 0] };
    this.players = [];
    for (const s of [0, 1]) FORM.forEach(([role, x, d], i) => this.players.push(this.mkP(s, i, role, x, d)));
    this.kickoff(0);
  }
  mkP(s, i, role, x = 0, d = 0) {
    return { t: s, i, role, bx: x, bd: d, x: 0, z: 0, vx: 0, vz: 0, yaw: s === 0 ? Math.PI : 0, ph: this.r() * 6, act: null, cool: 0, tk: 0, dec: 0, num: NUMS[i],
      kit: role === 'gk' ? GK_KITS[s] : KITS[s], skin: SKINS[(i * 3 + s * 5) % SKINS.length], hair: HAIRS[(i * 2 + s) % HAIRS.length] };
  }
  team(s) { return this.players.filter((p) => p.t === s); }
  keeper(s) { return this.players[s * 11]; }
  say(text, o = {}) { this.texts.push({ text, t0: this.t + (o.delay || 0), dur: o.dur || 1.6, big: !!o.big, color: o.color || '#ffffff', y: o.y ?? 0.3 }); this.texts = this.texts.filter((m) => this.t - m.t0 < m.dur + 0.5); }
  get minute() { return Math.min(90, Math.floor(this.clock / 60) + 1); }

  /* ---------- Avspark, fasta situationer ---------- */
  place(bd) {   // alla till sin plats, bollen på djupet bd (för lag 0)
    for (const p of this.players) { const h = this.home(p, bd, 0, p.t === this.kickTeam); p.x = h.x; p.z = h.z; p.vx = p.vz = 0; p.act = null; p.cool = 0; p.yaw = dirOf(p.t) < 0 ? Math.PI : 0; }
  }
  kickoff(s) {
    this.kickTeam = s; this.state = 'kickoff'; this.stT = this.t; this.pass = null;
    for (const p of this.players) {
      const d = Math.min(this.home(p, 0.5, 0, p.t === s).d, p.role === 'fwd' && p.t === s ? 0.5 : 0.455);
      p.x = clamp(p.bx * PITCH.hw * 0.8, -30, 30); p.z = ownGoalZ(p.t) + dirOf(p.t) * d * L2; p.vx = p.vz = 0; p.act = null; p.cool = 0; p.yaw = dirOf(p.t) < 0 ? Math.PI : 0;
    }
    const k = this.team(s)[9]; k.x = 0.4; k.z = -dirOf(s) * 0.4; this.team(s)[10].x = 4; this.team(s)[10].z = -dirOf(s) * 0.6;
    Object.assign(this.ball, newBall(0, 0)); this.take(k, 0.6);
  }
  restart(p, x, z, kind) {   // inkast, hörna, inspark: p får bollen på platsen efter en stund
    this.state = 'restart'; this.stT = this.t; this.pass = null; this.owner = null;
    Object.assign(this.ball, newBall(x, z)); p.x = x; p.z = z; p.vx = p.vz = 0;
    this.take(p, 0.9); this.restartKind = kind;
    this.say({ throw: 'INKAST', corner: 'HÖRNA', goalkick: 'INSPARK' }[kind], { dur: 1.1, y: 0.32, color: '#e6ff9a' });
    this.events.push({ k: 'whistle', short: true });
  }
  take(p, wait = 0.35) {   // p får bollen vid fötterna
    this.owner = p; this.last = p.t; this.pass = null; p.dec = this.t + wait + this.r() * 0.3; p.tk = 0;
    if (p.t === 0) this.gotAt = this.t;
    for (const q of this.players) q.tk = 0;
    // ett svep som gjordes innan bollen kom: spela den direkt (som när man sveper tidigt i Matchboll)
    const qd = this.queued; this.queued = null;
    if (qd && p.t === 0 && p.role !== 'gk' && this.t - qd.t < 3 && this.state === 'play') { this.firstTime = true; this.userAct(qd.g); this.firstTime = false; if (!this.owner) this.say('DIREKT!', { dur: 0.8, y: 0.32, color: '#ffd23f' }); }
  }

  /* ---------- Var spelarna vill stå ---------- */
  // bd: bollens djup för lag 0 (0 = vårt mål, 1 = deras), bx: bollens x, has: laget har bollen.
  home(p, bd0, bx, has) {
    const s = p.t, bd = s === 0 ? bd0 : 1 - bd0;
    let d;
    if (p.role === 'gk') d = 0.012 + clamp(bd, 0, 0.6) * 0.05;
    else {
      d = p.bd * 0.62 + bd * 0.44 + (has ? 0.07 : -0.06) - 0.05;
      if (p.role === 'def') d = Math.min(d, has ? 0.62 : Math.max(0.1, bd - 0.04));
      if (p.role === 'fwd' && has) d += 0.05;
      d = clamp(d, p.role === 'def' ? 0.06 : 0.12, has ? 0.88 : 0.7);
    }
    const x = p.role === 'gk' ? clamp(bx * 0.08, -2, 2) : clamp(p.bx * PITCH.hw * (has ? 0.86 : 0.7) + bx * 0.28, -PITCH.hw + 1.5, PITCH.hw - 1.5);
    return { x, z: ownGoalZ(s) + dirOf(s) * d * L2, d };
  }
  ballDepth() { return clamp((this.ball.z - ownGoalZ(0)) * dirOf(0) / L2, 0, 1); }

  /* ---------- Varje bild ---------- */
  update(dt) {
    if (this.over) { this.t += dt; return; }
    this.t += dt;
    const live = this.state === 'play' || this.state === 'restart';
    if (live || this.state === 'kickoff') {
      const before = this.clock; this.clock += dt * 5400 / (this.len * 60);
      if (before < 2700 && this.clock >= 2700 && this.half === 1) { this.half = 2; this.state = 'half'; this.stT = this.t; this.owner = null; this.say('HALVTID', { big: true, dur: 2.4, color: '#e6ff9a' }); this.events.push({ k: 'whistle' }); }
      else if (this.clock >= 5400) { this.clock = 5400; this.state = 'end'; this.over = true; this.owner = null; this.say('SLUTSIGNAL', { big: true, dur: 3, color: '#e6ff9a' }); this.events.push({ k: 'whistle' }, { k: 'over' }); return; }
    }
    if (this.state === 'kickoff' && this.t - this.stT > 1.3) { this.state = 'play'; if (this.owner && this.owner.t === 0) this.gotAt = this.t; this.events.push({ k: 'whistle', short: true }); }
    if (this.state === 'restart' && this.t - this.stT > 0.9) { this.state = 'play'; if (this.owner && this.owner.t === 0) this.gotAt = this.t; }
    if (this.state === 'goal' && this.t - this.stT > 3.4) this.kickoff(this.scored === 0 ? 1 : 0);
    if (this.state === 'half' && this.t - this.stT > 2.6) this.kickoff(1);
    const frozen = this.state === 'kickoff' || this.state === 'restart';
    // spelarna
    this.thinkTeams(frozen);
    for (const p of this.players) this.move(p, dt, frozen);
    { const f = this.ref, b = this.ball, side = b.x > 0 ? -1 : 1, tx = clamp(b.x * 0.5 + side * 9, -PITCH.hw + 3, PITCH.hw - 3), tz = clamp(b.z + 7, -PITCH.hl + 8, PITCH.hl - 8);
      const dx = tx - f.x, dz = tz - f.z, d = Math.hypot(dx, dz), v = d > 0.6 ? Math.min(6.2, d * 1.1) : 0;
      f.vx = lerp(f.vx, d ? dx / d * v : 0, Math.min(1, dt * 3)); f.vz = lerp(f.vz, d ? dz / d * v : 0, Math.min(1, dt * 3)); f.x += f.vx * dt; f.z += f.vz * dt;
      const sp = Math.hypot(f.vx, f.vz); if (sp > 0.4) f.yaw = Math.atan2(f.vx, f.vz); else f.yaw = Math.atan2(b.x - f.x, b.z - f.z); f.ph += dt * (4 + sp * 1.4); }
    // bollen (fasta steg)
    this.acc += dt;
    while (this.acc >= DT) { this.acc -= DT; this.ballStep(); }
    this.animate(dt);
  }
  // Vem jagar bollen när ingen har den: den i laget som hinner först till en punkt på banan.
  chaser(s) {
    if (this.pass && this.pass.to && this.pass.to.t === s && this.pass.to.cool <= 0) return { p: this.pass.to, x: this.pass.x, z: this.pass.z };
    let best = null;
    const path = this.path.length ? this.path : [{ t: 0, x: this.ball.x, y: this.ball.y, z: this.ball.z }];
    for (const p of this.team(s)) {
      if (p.cool > 0 || (p.act && p.act.k === 'slide')) continue;
      if (p.role === 'gk' && Math.hypot(this.ball.x, this.ball.z - ownGoalZ(s)) > 20) continue;
      const sp = this.speedOf(p, RUN), margin = this.pass && this.pass.from.t !== s ? 0.3 : 0;
      for (const q of path) {
        if (q.y > 2) continue;
        const tt = Math.hypot(q.x - p.x, q.z - p.z) / sp + 0.15 + margin;
        if (tt <= q.t + 0.05 || q === path[path.length - 1]) { if (!best || tt < best.tt) best = { p, x: q.x, z: q.z, tt }; break; }
      }
    }
    return best;
  }
  speedOf(p, v) { return p.t === 1 ? v * this.L.spd : v; }
  thinkTeams(frozen) {
    const o = this.owner, bd = this.ballDepth(), bx = this.ball.x, t = this.t;
    if (this.state === 'goal' || this.state === 'half' || this.state === 'end') {
      for (const p of this.players) { const h = this.home(p, 0.5, 0, false); p.goal = { x: lerp(p.x, h.x, 0.02), z: lerp(p.z, h.z, 0.02), v: 1.5 }; if (this.state === 'goal' && p.t === this.scored && this.t - this.stT < 3.2) {
        const sc = this.scorer, gz = ownGoalZ(1 - p.t);
        if (p === sc) p.goal = { x: Math.sign(p.x || 1) * 9, z: gz - dirOf(p.t) * 15, v: RUN * 0.6 };   // målskytten springer mot hörnet och jublar
        else if (sc && Math.hypot(p.x - sc.x, p.z - sc.z) < 28 && p.role !== 'gk') p.goal = { x: sc.x + (p.i % 3 - 1) * 0.9, z: sc.z + dirOf(p.t) * -0.9, v: RUN * 0.8 };   // lagkamraterna kommer och firar
        else p.goal = { x: p.x, z: p.z, v: 0 };
      } }
      return;
    }
    for (const s of [0, 1]) {
      const has = o && o.t === s, ch = !o ? this.chaser(s) : null;
      // när motståndaren har bollen: en (två på Svår) pressar, resten håller formen
      let press = [];
      if (o && o.t !== s) {
        const cand = this.team(s).filter((p) => p.role !== 'gk' && !(p.act && p.act.k === 'down')).sort((a, b) => Math.hypot(a.x - o.x, a.z - o.z) - Math.hypot(b.x - o.x, b.z - o.z));
        press = cand.slice(0, s === 1 && this.lvl === 2 ? 2 : 1);
        if (s === 0 && this.pickP()) press = [this.pickP()];   // spelaren du tryckte på pressar
      }
      for (const p of this.team(s)) {
        if (p === o) continue;
        if (p.role === 'gk') { this.keeperThink(p); continue; }
        const h = this.home(p, bd, bx, has);
        if (ch && ch.p === p) {
          const theirs = this.pass && this.pass.from.t !== s && s === 0 && !this.auto;
          p.goal = { x: ch.x, z: ch.z, v: theirs && !(p.boost > this.t) ? JOG * 0.75 : RUN };
          if (theirs) this.icptBy = p;
        }
        else if (s === 0 && !this.auto && this.steerOn() && p === this.selected() && !(this.pass && this.pass.from.t === 1)) {   // du styr försvararen
          const st = this.steer; p.goal = { x: p.x + st.x * 5, z: p.z + st.z * 5, v: lerp(JOG * 0.7, RUN, st.m) };
        }
        else if (press.includes(p)) {
          const k = press.indexOf(p), lead = k ? 2.5 : 0.35, gz = ownGoalZ(s);
          // den andra täcker vägen mot målet
          const tx = o.x + o.vx * lead * 0.3 + (k ? (0 - o.x) * 0.15 : 0), tz = o.z + o.vz * lead * 0.3 + (k ? (gz - o.z) * 0.12 : 0);
          p.goal = { x: tx, z: tz, v: s === 1 ? RUN * this.L.press * 0.85 : p.boost > this.t || this.auto ? RUN : JOG * 0.8 };
        } else {
          let v = JOG;
          if (has && p.role === 'fwd') { h.z += dirOf(s) * 2 * Math.sin(t * 0.7 + p.i); v = RUN * 0.8; }   // anfallarna söker djupled
          const rn = this.runs[s];
          if (has && rn && rn.p === p && rn.until > t) { h.x = rn.x; h.z = rn.z; v = RUN * 0.92; }   // djupledslöpning bakom backlinjen
          p.goal = { x: h.x, z: h.z, v };
        }
      }
    }
    if (o && !frozen) { this.planRun(o); this.ownerThink(o); }
  }
  // När ett lag har bollen startar en anfallare (ibland en mittfältare) då och då en löpning bakom motståndarnas sista back.
  planRun(o) {
    const s = o.t, d = dirOf(s), rn = this.runs[s], t = this.t;
    if (rn && rn.until > t) return;
    if (rn && t - rn.until < 2.5) return;
    const line = this.team(1 - s).filter((q) => q.role !== 'gk').reduce((m, q) => (d < 0 ? Math.min(m, q.z) : Math.max(m, q.z)), d < 0 ? 99 : -99);
    const gz = ownGoalZ(1 - s); if (Math.abs(gz - line) < 9) { this.runs[s] = null; return; }
    const c = this.team(s).filter((p) => p !== o && (p.role === 'fwd' || p.role === 'mid') && (p.z - o.z) * d > -2 && Math.abs(p.z - line) < 14);
    if (!c.length) return;
    const p = c[Math.floor(this.r() * c.length)], x = clamp(p.x * 0.6 + (this.r() - 0.5) * 10, -PITCH.hw + 6, PITCH.hw - 6), z = line + d * (5 + this.r() * 5);
    this.runs[s] = { p, x, z: clamp(z, -PITCH.hl + 6, PITCH.hl - 6), until: t + 2.6 };
  }
  keeperThink(k) {
    const s = k.t, gz = ownGoalZ(s), b = this.ball;
    if (k.act && k.act.k === 'dive') return;
    if (this.owner === k) return;
    const dist = Math.hypot(b.x, b.z - gz), out = clamp(1 + dist * 0.05, 1, 4.5);
    const ang = Math.atan2(b.x, (b.z - gz) * dirOf(s));
    let x = clamp(Math.sin(ang) * out, -GOAL.hw + 0.6, GOAL.hw - 0.6), z = gz + dirOf(s) * Math.max(0.6, Math.cos(ang) * out);
    // lös boll nära målet: gå ut och ta den
    if (!this.owner && dist < 15 && Math.hypot(b.vx, b.vz) < 9 && b.y < 1.2) { x = b.x; z = b.z; }
    k.goal = { x, z, v: dist < 15 ? RUN : 4 };
  }
  // Den som har bollen: dribbla framåt runt motståndarna; datorn (och demon) väljer också pass och skott.
  ownerThink(p) {
    const s = p.t, dz = dirOf(s), gz = -ownGoalZ(s), opp = this.team(1 - s);
    let ax = (0 - p.x) * 0.02, az = dz;
    let near = 99;
    for (const q of opp) {
      const ddx = p.x - q.x, ddz = p.z - q.z, d = Math.hypot(ddx, ddz); near = Math.min(near, d);
      if (d < 7 && d > 0.01 && (q.z - p.z) * dz > -1) { const w = (7 - d) / 7; ax += (ddx / d || 0.1) * w * 1.6; }   // viker åt sidan, aldrig bakåt
    }
    if (Math.abs(p.x) > PITCH.hw - 4) ax -= Math.sign(p.x) * 0.8;
    const st = s === 0 && !this.auto && this.steerOn() ? this.steer : null;
    if (st) { ax = st.x; az = st.z; }   // du styr dribblingen med fingret
    const l = Math.hypot(ax, az) || 1;
    p.goal = { x: p.x + ax / l * 5, z: p.z + az / l * 5, v: p.role === 'gk' ? 0 : st ? lerp(MYDRIB * 0.55, DRIB * 1.06, st.m) : (s === 0 && !this.auto ? MYDRIB : this.speedOf(p, DRIB)) * (near < 2 ? 0.8 : 1) };
    p.near = near;
    if (p.role === 'gk') p.goal.v = 0;
    const cpu = s === 1 || this.auto;
    if (!cpu || this.t < p.dec || this.state !== 'play') return;
    p.dec = this.t + 0.45 + this.r() * 0.7;
    const dGoal = Math.hypot(p.x, p.z - gz), err = s === 1 ? this.L.err : 1;
    if (p.role !== 'gk' && dGoal < 30 && Math.abs(p.x) < 22 && this.r() < (s === 1 ? this.L.shoot : 0.65) * (dGoal < 18 ? 1.5 : 0.6)) {
      const k = this.keeper(1 - s), side = k.x > 0 ? -1 : 1;
      const tx = side * (1.6 + this.r() * 1.9) + gauss(this.r) * 0.6 * err, ty = 0.3 + this.r() * 1.9 + gauss(this.r) * 0.3 * err;
      this.kick(p, shot(this.foot(p), tx, ty, gz, 25 + this.r() * 8, (this.r() - 0.5) * 6), 'shot', null, { x: tx, z: gz });
      return;
    }
    if (p.role === 'gk' || (near < 3.5 && this.r() < 0.85) || this.r() < 0.14) {
      const T = this.bestPass(p);
      if (T) this.passTo(p, T.q, T.x, T.z, T.loft, err, (this.r() - 0.5) * 4);
    }
  }
  foot(p) { return { x: this.ball.x, y: this.ball.y, z: this.ball.z }; }
  // Bästa passningen: framåt, fri väg (ingen motståndare nära linjen) och en fri mottagare.
  bestPass(p) {
    const s = p.t, dz = dirOf(s), opp = this.team(1 - s);
    let best = null;
    for (const q of this.team(s)) {
      if (q === p || (q.role === 'gk' && p.role !== 'gk')) continue;
      const lead = q.role === 'fwd' || q.role === 'mid' ? 2.5 : 0.8, x = clamp(q.x + q.vx * 0.4, -PITCH.hw + 1, PITCH.hw - 1), z = clamp(q.z + q.vz * 0.4 + dz * lead, -PITCH.hl + 2, PITCH.hl - 2);
      const d = Math.hypot(x - p.x, z - p.z); if (d < 6 || d > 45) continue;
      let lane = 99, free = 99;
      for (const o of opp) { lane = Math.min(lane, segDist(o.x, o.z, p.x, p.z, x, z)); free = Math.min(free, Math.hypot(o.x - x, o.z - z)); }
      const fwd = (z - p.z) * dz, sc = (fwd > 0 ? fwd * 0.3 : fwd * 0.35) + Math.min(lane, 4) * 0.7 + Math.min(free, 8) * 0.45 - d * 0.04 + this.r() * 0.6 - (q.role === 'gk' ? 3 : 0);
      if (!best || sc > best.sc) best = { q, x, z, sc, loft: lane < 1.5 || d > 32 };
    }
    return best;
  }
  passTo(p, q, x, z, isLoft, err = 1, curl = 0) {
    const f = this.foot(p), d = Math.hypot(x - f.x, z - f.z), e = 0.035 * d * err;
    x += gauss(this.r) * e; z += gauss(this.r) * e;
    const v = isLoft ? loft(f, { x, z }, clamp(0.5 + d / 24, 0.7, 1.9), curl, f.y) : groundPass(f, { x, z }, 9 + d * 0.15);
    this.kick(p, v, isLoft ? 'loft' : 'pass', q, { x, z });
  }
  kick(p, v, kind, to, target) {
    const b = this.ball;
    this.owner = null; Object.assign(b, { vx: v.vx, vy: v.vy, vz: v.vz, wx: v.wx || 0, wy: v.wy || 0, wz: v.wz || 0, ax: 0, az: 0, bounces: 0, kt: 0, kn: 0 });
    if (kind === 'shot' && v.knuckle) b.kn = 1 + this.r() * 100;   // flytande skott: fladdret slumpas när bollen lämnar foten (syns inte i siktet)
    if (b.vy > 0) b.y = Math.max(b.y, R + 0.001);
    this.last = p.t; this.kicker = p; p.cool = 0.3; p.act = { k: 'kick', t0: this.t };
    this.pass = to ? { from: p, to, x: target.x, z: target.z, t0: this.t, kind } : null;
    this.shotBy = kind === 'shot' ? p.t : null;
    if (kind === 'shot') { this.stats.shots[p.t]++; this.planSave(); }
    else this.stats.passes[p.t]++;
    this.path = predict(b, 3.5);
    const pw = Math.hypot(v.vx, v.vy, v.vz);
    this.events.push({ k: 'kick', pw: clamp((pw - 10) / 20, 0, 1), kind, team: p.t });
  }

  /* ---------- Rörelse ---------- */
  move(p, dt, frozen) {
    p.cool = Math.max(0, p.cool - dt);
    const a = p.act;
    if (a && a.k === 'slide') {
      const k = (this.t - a.t0) / 0.5;
      if (k < 1) { const v = 8 * (1 - k * 0.7); p.vx = a.dx * v; p.vz = a.dz * v; p.x += p.vx * dt; p.z += p.vz * dt; this.slideHit(p); return; }
      p.act = { k: 'down', t0: this.t }; p.vx = p.vz = 0;
    }
    if (a && a.k === 'down') { if (this.t - a.t0 > 0.55) p.act = null; else return; }
    if (a && a.k === 'kick' && this.t - a.t0 > (a.ru ? 0.6 : 0.35)) p.act = null;
    if (a && a.k === 'trap' && this.t - a.t0 > 0.35) p.act = null;
    if (a && a.k === 'dive') { this.diveMove(p); return; }
    if (frozen || !p.goal) { p.vx *= 0.8; p.vz *= 0.8; if (this.owner !== p && !frozen) { p.x += p.vx * dt; p.z += p.vz * dt; } this.face(p, dt); this.carry(p); return; }
    const g = p.goal, dx = g.x - p.x, dz = g.z - p.z, d = Math.hypot(dx, dz);
    const v = g.v * Math.min(1, d / 1.2);
    const tx = d > 0.01 ? dx / d * v : 0, tz = d > 0.01 ? dz / d * v : 0, k = Math.min(1, dt * (this.owner === p ? 5 : 6));
    p.vx += (tx - p.vx) * k; p.vz += (tz - p.vz) * k;
    p.x = clamp(p.x + p.vx * dt, -PITCH.hw - 3, PITCH.hw + 3); p.z = clamp(p.z + p.vz * dt, -PITCH.hl - 2, PITCH.hl + 2);
    const sp = Math.hypot(p.vx, p.vz); p.ph += sp * dt * 1.55;
    this.face(p, dt);
    this.carry(p);
    // datorns pressare (och din när du står still) försöker ta bollen
    const o = this.owner;
    const grace = p.t === 1 && !this.auto && this.t - (this.gotAt || 0) < [1.7, 1.2, 0.7][this.lvl];   // du får en stund på dig efter mottagningen
    if (o && o.t !== p.t && p.role !== 'gk' && p.cool <= 0 && this.state === 'play' && !grace && Math.hypot(o.x - p.x, o.z - p.z) < 1.15) {
      p.tk += dt;
      if (p.tk > (p.t === 1 ? [1.15, 0.95, 0.8][this.lvl] : 0.5)) {
        p.tk = 0;
        const ch = p.t === 1 ? this.L.tackle : this.auto ? 0.3 : p.boost > this.t ? 0.5 : 0.12;
        if (this.r() < ch) this.steal(p, o); else p.cool = p.t === 1 ? 0.8 : 0.5;
      }
    } else if (!o || o.t === p.t) p.tk = 0;
  }
  face(p, dt) {
    const sp = Math.hypot(p.vx, p.vz), b = this.ball;
    const want = sp > 0.6 ? Math.atan2(p.vx, p.vz) : Math.atan2(b.x - p.x, b.z - p.z);
    let d = want - p.yaw; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
    p.yaw += d * Math.min(1, dt * 9);
  }
  carry(p) {   // bollen vid fötterna på den som dribblar
    if (this.owner !== p) return;
    const b = this.ball, f = [Math.sin(p.yaw), Math.cos(p.yaw)], sp = Math.hypot(p.vx, p.vz), touch = 0.55 + Math.max(0, Math.sin(p.ph * 0.5)) * 0.25 * Math.min(1, sp / 4);
    if (p.role === 'gk') { b.x = p.x + f[0] * 0.3; b.y = 1.05; b.z = p.z + f[1] * 0.3; }
    else { b.x = p.x + f[0] * touch; b.y = R; b.z = p.z + f[1] * touch; }
    b.vx = p.vx; b.vy = 0; b.vz = p.vz; b.ax = b.az = 0; b.wx *= 0.3; b.wy *= 0.3; b.wz *= 0.3; b.rot += sp / 60 / R;
  }
  steal(p, o) {
    this.owner = null; o.cool = 0.8; o.act = { k: 'down', t0: this.t };
    const f = [Math.sin(p.yaw), Math.cos(p.yaw)], b = this.ball;
    Object.assign(b, { vx: f[0] * 3.5 + (this.r() - 0.5) * 2, vy: 0, vz: f[1] * 3.5 + (this.r() - 0.5) * 2, ax: 0, az: 0, wx: 0, wy: 0, wz: 0, kn: 0, y: R });
    this.last = p.t; this.pass = null; this.queued = null; this.path = predict(b, 3);
    this.events.push({ k: 'tackle', team: p.t });
    if (p.t === 0) this.say('BOLLEN VUNNEN', { dur: 1, y: 0.32, color: '#7cf29a' });
  }

  /* ---------- Bollen ---------- */
  ballStep() {
    const b = this.ball;
    if (this.owner) { if (this.owner.act && this.owner.act.k === 'dive') this.carry(this.owner); return; }
    const pz = b.z, px = b.x, py = b.y;
    if (step(b) === 'bounce' && b.vy > 1.5) this.events.push({ k: 'bounce' });
    this.pathTick();
    if (this.state === 'goal') { this.inNet(); return; }
    if (this.state !== 'play') return;
    this.frame(px, py, pz);
    this.saveCheck();
    // ut över mållinjen eller sidlinjen
    for (const end of [-1, 1]) {
      const zl = end * PITCH.hl;
      if ((pz - zl) * (b.z - zl) <= 0 && pz !== b.z && Math.abs(b.z) >= PITCH.hl) {
        const k = (pz - zl) / (pz - b.z), x = px + (b.x - px) * k, y = py + (b.y - py) * k;
        if (Math.abs(x) < GOAL.hw && y < GOAL.h) { this.goal(end < 0 ? 0 : 1); return; }
        const def = end < 0 ? 1 : 0;   // laget som försvarar den här kortsidan
        if (this.shotBy === 1 - def && Math.abs(x) < GOAL.hw + 2.5 && y < GOAL.h + 1.5) { this.events.push({ k: 'near', team: 1 - def }); this.cheer = this.t - 1.6; this.say('NÄRA!', { dur: 1, y: 0.3, color: '#ffffff' }); }   // strax utanför: publiken suckar
        if (this.last === def) { const att = this.team(1 - def).filter((q) => q.role !== 'gk').sort((a, c) => Math.hypot(a.x - x, a.z - zl) - Math.hypot(c.x - x, c.z - zl))[0]; this.restart(att, Math.sign(x || 1) * (PITCH.hw - 0.4), end * (PITCH.hl - 0.4), 'corner'); }
        else this.restart(this.keeper(def), Math.sign(x || 1) * 5, end * (PITCH.hl - 5.5), 'goalkick');
        return;
      }
    }
    if (Math.abs(b.x) > PITCH.hw + R) {
      const s = 1 - this.last, x = Math.sign(b.x) * (PITCH.hw - 0.2), z = clamp(b.z, -PITCH.hl + 1, PITCH.hl - 1);
      const p = this.team(s).filter((q) => q.role !== 'gk').sort((a, c) => Math.hypot(a.x - x, a.z - z) - Math.hypot(c.x - x, c.z - z))[0];
      this.restart(p, x, z, 'throw'); return;
    }
    this.pickup();
  }
  pathTick() { while (this.path.length && this.path[0].t < 0.001) this.path.shift(); for (const q of this.path) q.t -= DT; }
  // Stolpar och ribba: bollen studsar tillbaka.
  frame(px, py, pz) {
    const b = this.ball;
    for (const end of [-1, 1]) {
      const zl = end * PITCH.hl;
      if (Math.abs(b.z - zl) > 0.4) continue;
      for (const sx of [-1, 1]) {
        const cx = sx * (GOAL.hw + GOAL.post), d = Math.hypot(b.x - cx, b.z - zl);
        if (b.y < GOAL.h + GOAL.post && d < R + GOAL.post) { const nx = (b.x - cx) / d, nz = (b.z - zl) / d, vn = b.vx * nx + b.vz * nz; if (vn < 0) { b.vx -= 1.7 * vn * nx; b.vz -= 1.7 * vn * nz; b.ax = b.az = 0; b.wx *= 0.3; b.wy *= 0.3; b.wz *= 0.3; this.events.push({ k: 'post' }); this.path = predict(b, 3); } }
      }
      const dy = b.y - (GOAL.h + GOAL.post), d2 = Math.hypot(dy, b.z - zl);
      if (Math.abs(b.x) < GOAL.hw + GOAL.post && d2 < R + GOAL.post) { const ny = dy / d2, nz = (b.z - zl) / d2, vn = b.vy * ny + b.vz * nz; if (vn < 0) { b.vy -= 1.7 * vn * ny; b.vz -= 1.7 * vn * nz; b.ax = b.az = 0; b.wx *= 0.3; b.wy *= 0.3; b.wz *= 0.3; this.events.push({ k: 'post', bar: true }); this.path = predict(b, 3); } }
    }
  }
  inNet() {   // bollen i nätet: stannar mot baksidan
    const b = this.ball, end = Math.sign(b.z), back = PITCH.hl + GOAL.back - R;
    if (Math.abs(b.z) > back) { b.z = end * back; b.vz *= -0.15; b.vx *= 0.4; this.netHit = this.t; }
    if (Math.abs(b.x) > GOAL.hw - R && Math.abs(b.z) > PITCH.hl) { b.x = Math.sign(b.x) * (GOAL.hw - R); b.vx *= -0.2; }
    if (b.y > GOAL.h - R && Math.abs(b.z) > PITCH.hl) { b.y = GOAL.h - R; b.vy = -Math.abs(b.vy) * 0.2; }
  }
  goal(s) {
    this.score[s]++; this.scored = s; this.scorer = this.kicker && this.kicker.t === s && this.kicker.role !== 'gk' ? this.kicker : null; this.state = 'goal'; this.stT = this.t; this.cheer = this.t; this.owner = null; this.pass = null;
    this.netAt = { x: this.ball.x, y: this.ball.y, z: Math.sign(this.ball.z) * PITCH.hl, t: this.t, v: Math.hypot(this.ball.vx, this.ball.vz) };
    this.events.push({ k: 'goal', team: s });
    this.say(s === 0 ? 'MÅÅÅL!' : 'MÅL FÖR DATORN', { big: true, dur: 2.6, color: s === 0 ? '#ffd23f' : '#9fb8ff' });
    this.say(this.score[0] + ' – ' + this.score[1], { dur: 2.2, delay: 0.5, y: 0.4 });
  }
  // Någon tar bollen: nära fötterna (målvakten också med händerna). Motståndare lyckas inte alltid med en hård passning.
  pickup() {
    const b = this.ball, sp = Math.hypot(b.vx, b.vy, b.vz);
    let best = null;
    for (const p of this.players) {
      if (p.cool > 0 || (p.act && (p.act.k === 'down' || p.act.k === 'slide'))) continue;
      const gk = p.role === 'gk' && Math.abs(b.z - ownGoalZ(p.t)) < BOX.d && Math.abs(b.x) < BOX.hw;
      if (p.jumpT != null && this.t - p.jumpT > 0.04 && this.t - p.jumpT < 0.56) continue;   // i luften: tar inte bollen med fötterna
      const d = Math.hypot(b.x - p.x, b.z - p.z), reach = gk ? 1.0 : 0.7, hy = gk ? 2.3 : this.pass && this.pass.to === p ? 1.75 : 0.95;   // mottagaren tar bollen med bröstet
      if (gk && sp > 12 && this.shotBy === 1 - p.t) continue;   // hårda skott: bara den planerade räddningen (saveCheck)
      if (d < reach && b.y < hy && (!best || d < best.d)) best = { p, d, gk };
    }
    if (!best) return;
    const p = best.p, mine = this.pass && this.pass.from.t === p.t;
    if (!best.gk && sp > 11 && !mine) {   // en passning från motståndaren: inte alltid
      const ch = p.t === 1 ? this.L.icpt : this.auto ? 0.6 : p.boost > this.t ? 0.92 : 0.3;
      if (this.r() > ch) { b.vx *= -0.3 + this.r() * 0.3; b.vz *= -0.25; b.vy = Math.abs(b.vy) * 0.3 + 1.2; b.x += (this.r() - 0.5) * 0.2; p.cool = 0.6; this.events.push({ k: 'block' }); this.path = predict(b, 3); this.last = p.t; return; }
    }
    if (this.pass && this.pass.from.t === p.t && p !== this.pass.from) this.stats.done[p.t]++;
    if (this.pass && this.pass.from.t !== p.t && p.t === 0) this.say('BRUTEN', { dur: 0.9, y: 0.32, color: '#7cf29a' });
    const hi = b.y;
    this.take(p);
    if (p.role === 'gk') { p.dec = this.t + 1.1; this.events.push({ k: 'catch' }); }
    else { this.events.push({ k: 'control' }); if (hi > 0.6) p.act = { k: 'trap', t0: this.t, h: hi }; }
  }

  /* ---------- Målvakten ---------- */
  // När ett skott går iväg: var det når målvaktens linje, och om han hinner dit. Han dyker oavsett; räddningen
  // avgörs när bollen kommer fram.
  // Målvakten läser skottet (med ett fel som beror på nivån; fladderskott läser han sämre), väntar sin reaktionstid och
  // dyker så att händerna (lederna i rig.js, samma som ritas) når punkten där han tror att bollen kommer. Om det blir
  // en räddning avgörs av kontakten i saveCheck: händerna, kroppen eller ingenting.
  planSave() {
    const s = 1 - this.shotBy, k = this.keeper(s), b = this.ball; if (!k) return;
    const gz = ownGoalZ(s), c = crossing(b, k.z, 3), cg = crossing(b, gz, 3);
    if (!c || !cg || Math.abs(cg.x) > GOAL.hw + 1.2 || cg.y > GOAL.h + 0.8) return;
    const skill = s === 1 ? this.L.keep : 0.86, react = 0.23 / skill + (this.screen || 0), sig = (1.1 - skill) * 1.5 + (b.kn ? 0.45 : 0) + (this.screen || 0) * 2.5;   // screen: muren skymmer sikten
    const rx = c.x + gauss(this.r) * sig, ry = clamp(c.y + gauss(this.r) * sig * 0.6, 0.12, 2.7);
    const avail = c.t - react, maxMove = clamp((0.2 + Math.max(0, avail) * 4.6) * skill * skill, 0.2, 3.4 * skill - 1.0);
    let best = null;
    for (let roll = -1.55; roll <= 1.551; roll += 0.05) {
      const J = joints(diveP(0, 0, 0.95, k.yaw, roll)), ox = (J.arms[0].ha[0] + J.arms[1].ha[0]) / 2, oy = (J.arms[0].ha[1] + J.arms[1].ha[1]) / 2 - 0.95;
      const px = rx - ox, py = ry - oy, cost = Math.max(0, Math.abs(px - k.x) - maxMove) * 3 + Math.max(0, 0.3 - py) * 4 + Math.max(0, py - 1.75) * 4 + Math.abs(roll) * 0.05;
      if (!best || cost < best.cost) best = { cost, roll, px, py };
    }
    const x1 = clamp(best.px, k.x - maxMove, k.x + maxMove), y1 = clamp(best.py, 0.3, 1.75);
    k.act = { k: 'dive', t0: this.t + react, t1: this.t + Math.max(react + 0.15, c.t - 0.03), x0: k.x, x1, y1, roll: best.roll };
  }
  diveMove(k) {
    const a = k.act; if (this.t < a.t0) return;
    const e = ease((this.t - a.t0) / Math.max(0.15, a.t1 - a.t0));
    k.x = lerp(a.x0, a.x1, e); k.diveY = lerp(0, a.y1 - 0.95, e); k.roll = a.roll * e;
    if (this.t > a.t1 + 1.1) { k.act = null; k.diveY = 0; k.roll = 0; }
  }
  // Bollen mot målvakten: händerna (en kapsel mellan handskarna) eller kroppen. Fånga om bollen träffar handflatorna och
  // inte går för fort, annars boxa ut från målet eller tippa över ribban.
  saveCheck() {
    const b = this.ball, sp = Math.hypot(b.vx, b.vy, b.vz); if (sp < 4 || this.owner) return;
    for (const s of [0, 1]) {
      const k = this.keeper(s); if (!k || (k.touchT && this.t - k.touchT < 0.25)) continue;
      if (Math.abs(b.x - k.x) > 3.2 || Math.abs(b.z - k.z) > 2.5) continue;
      const P = this.targetPose(k).P, J = joints(P), h0 = J.arms[0].ha, h1 = J.arms[1].ha, skill = s === 1 ? this.L.keep : 0.86, out = dirOf(s);
      const vx = h1[0] - h0[0], vy = h1[1] - h0[1], vz = h1[2] - h0[2], l = vx * vx + vy * vy + vz * vz;
      const u = l ? clamp(((b.x - h0[0]) * vx + (b.y - h0[1]) * vy + (b.z - h0[2]) * vz) / l, 0, 1) : 0.5;
      const cx = h0[0] + vx * u, cy = h0[1] + vy * u, cz = h0[2] + vz * u, d = Math.hypot(b.x - cx, b.y - cy, b.z - cz);
      let how = null;
      if (d < R + 0.13) {
        const central = Math.abs(u - 0.5) * 2 + Math.max(0, d - R - 0.06) * 8;
        if (sp < 11 + 11 * skill && central < 0.8 && !b.kn && this.r() < 0.35 + 0.6 * skill) {
          k.touchT = this.t; this.say('RÄDDNING!', { dur: 1.1, y: 0.32, color: s === 0 ? '#7cf29a' : '#9fb8ff' });
          this.events.push({ k: 'save', team: s, how: 'catch' }); this.take(k); k.dec = this.t + 1.3; return;
        }
        const nx = (b.x - cx) / (d || 1), ny = (b.y - cy) / (d || 1), nz = (b.z - cz) / (d || 1), vn = b.vx * nx + b.vy * ny + b.vz * nz;
        if (vn < 0) { b.vx -= 1.3 * vn * nx; b.vy -= 1.3 * vn * ny; b.vz -= 1.3 * vn * nz; }
        b.vx *= 0.55; b.vy *= 0.55; b.vz *= 0.55;
        if (b.vz * out < 1.5 + sp * 0.1) b.vz = out * (1.5 + sp * 0.1);   // ut från målet
        if (b.y > GOAL.h - 0.5 && Math.abs(b.x) < GOAL.hw + 0.4) { b.vy = Math.max(b.vy, 3.5); how = 'tip'; }   // tippad över ribban
        else if (Math.abs(b.x) > GOAL.hw - 0.9) { b.vx += Math.sign(b.x) * 2.5; how = 'tip'; }   // runt stolpen
        else how = 'parry';
        b.wx = b.wy = b.wz = 0; b.kn = 0; b.ax = b.az = 0;
      } else {
        const part = hitBody(b, capsules(P)); if (part) how = 'block';
      }
      if (!how) continue;
      k.touchT = this.t; this.last = s; this.pass = null; this.shotBy = null; this.path = predict(b, 3);
      this.say('RÄDDNING!', { dur: 1.1, y: 0.32, color: s === 0 ? '#7cf29a' : '#9fb8ff' });
      this.events.push({ k: 'save', team: s, how });
      return;
    }
  }

  /* ---------- Du ---------- */
  // Svepet → handling. g: { dir: [x, z] på planen, len (del av skärmhöjden), pw (0–1), side (böj, −1…1) }.
  // Svep mot målet nära nog = skott; annars passning till den lagkamrat som ligger bäst i svepets riktning
  // (kort svep = längs marken, långt = luftboll) eller ut i ytan om ingen finns där.
  planUser(g) {
    let p = this.owner, f;
    if (!p && this.pass && this.pass.from.t === 0 && this.pass.to && this.pass.to.role !== 'gk') { p = this.pass.to; f = { x: this.pass.x, y: R, z: this.pass.z }; }   // svep innan bollen kommer
    else if (!p && this.state === 'play' && !this.auto) {   // lös boll, retur eller datorns passning: den av dina som hinner först spelar den direkt
      const c = this.chaser(0); if (c && c.p.role !== 'gk') { p = c.p; f = { x: c.x, y: R, z: c.z }; }
    }
    if (!p || p.t !== 0 || this.auto || !(this.state === 'play' || this.state === 'restart' || (this.fk && this.state === 'kickoff' && this.owner))) return null;
    f = f || this.foot(p); const ahead = !this.owner;
    const dx = g.dir[0], dz = g.dir[1], gz = -PITCH.hl, dGoal = Math.hypot(f.x, f.z - gz);
    if (dz < -0.2 && dGoal < 38 && p.role !== 'gk') {
      const s = (gz - f.z) / dz, gx = f.x + dx * s;
      if (Math.abs(gx) < GOAL.hw + 2.5) {
        const tx = clamp(gx, -GOAL.hw - 1.5, GOAL.hw + 1.5), ty = clamp(0.2 + (g.len - 0.12) * 5.5, 0.15, 3.3), speed = 23 + 15 * g.pw, curl = -g.side * CURL;
        // rotationen: rakt och hårt = flytande skott utan rotation; annars hårt = överskruv (dyker), mjukt = underskruv
        const sy = g.sy || 0, knuckle = Math.abs(g.side) < 0.12 && Math.abs(sy) < 0.15 && g.pw > 0.78, top = knuckle ? 0 : clamp((g.pw - 0.45) * 1.5 - (g.len > 0.5 ? 0.3 : 0) + sy * 0.7, -0.7, 0.9);   // sy: träffpunkten på bollen i skruvrutan (upp = överskruv)
        const spin = knuckle ? 'knuckle' : Math.abs(g.side) > 0.35 ? 'curl' : top > 0.3 ? 'dip' : top < -0.2 ? 'float' : null;
        return { kind: 'shot', ahead, from: ahead ? f : undefined, tx, ty, speed, curl, top, knuckle, spin, target: { x: tx, z: gz }, v: shot(f, tx, ty, gz, speed, curl, top) };
      }
    }
    const D = 8 + g.len * 70, loftIt = g.len > 0.34;
    let best = null;
    for (const q of this.team(0)) {
      if (q === p) continue;
      const x = q.x + q.vx * 0.5, z = q.z + q.vz * 0.5 + (q.role === 'gk' ? 0 : -1.2), ox = x - f.x, oz = z - f.z, d = Math.hypot(ox, oz);
      if (d < 3) continue;
      const ang = Math.acos(clamp((ox * dx + oz * dz) / d, -1, 1)) * 180 / Math.PI;
      if (ang > 32) continue;
      const sc = ang + Math.abs(d - D) * 0.5;
      if (!best || sc < best.sc) best = { q, x, z, d, sc };
    }
    let to, x, z;
    if (best) ({ q: to, x, z } = best);
    else {
      x = clamp(f.x + dx * D, -PITCH.hw + 1, PITCH.hw - 1); z = clamp(f.z + dz * D, -PITCH.hl + 1, PITCH.hl - 1);
      to = this.team(0).filter((q) => q !== p && q.role !== 'gk').sort((a, c) => Math.hypot(a.x - x, a.z - z) - Math.hypot(c.x - x, c.z - z))[0];
    }
    const d = Math.hypot(x - f.x, z - f.z), isLoft = loftIt || d > 34;
    const v = isLoft ? loft(f, { x, z }, clamp(0.45 + d / 26 - g.pw * 0.2, 0.6, 1.8), -g.side * CURL * 0.7, f.y) : groundPass(f, { x, z }, 7 + g.pw * 8 + d * 0.1);
    return { kind: isLoft ? 'loft' : 'pass', to, target: { x, z }, v, space: !best, ahead, from: f };
  }
  userAct(g) {
    const pl = this.planUser(g);
    if (pl && pl.ahead) {
      if (this.pass && this.pass.from.t === 1) this.tackle();   // datorns passning: spurta in och spela bollen direkt när du bryter
      this.queued = { g, t: this.t }; this.say(pl.kind === 'shot' ? 'DIREKTSKOTT' : 'DIREKTPASS', { dur: 0.8, y: 0.32, color: '#ffd23f' }); return 'queue'; }
    if (pl) {
      const p = this.owner;
      if (pl.kind === 'shot') {   // ungefärligt: hårdare = större spridning
        const sp = (0.25 + 0.9 * g.pw * g.pw + 0.2 * Math.abs(g.side)) * (this.firstTime ? 1.25 : 1), d = Math.hypot(p.x, p.z + PITCH.hl) / 20;
        const tx = pl.tx + gauss(this.r) * sp * d * 0.9, ty = Math.max(0.12, pl.ty + gauss(this.r) * sp * d * 0.45);
        this.kick(p, { ...shot(this.foot(p), tx, ty, -PITCH.hl, pl.speed, pl.curl, pl.top), knuckle: pl.knuckle }, 'shot', null, { x: tx, z: -PITCH.hl });
      } else {
        const d = Math.hypot(pl.target.x - p.x, pl.target.z - p.z), e = 0.02 * d * (0.6 + g.pw);
        const x = pl.target.x + gauss(this.r) * e, z = pl.target.z + gauss(this.r) * e, f = this.foot(p);
        const v = pl.kind === 'loft' ? loft(f, { x, z }, clamp(0.45 + d / 26 - g.pw * 0.2, 0.6, 1.8), -g.side * CURL * 0.7, f.y) : groundPass(f, { x, z }, 7 + g.pw * 8 + d * 0.1);
        this.kick(p, v, pl.kind, pl.to, { x, z });
      }
      return pl.kind;
    }
    if (this.state === 'play' && !this.auto && (!this.owner || this.owner.t === 1)) { this.tackle(g); return 'tackle'; }
    return null;
  }
  // Din spelare (den närmast bollen) glidtacklar mot bollen.
  // Håll och dra: riktningen på planen (dx, dz) och hur långt du drar (m 0–1). Gäller så länge den förnyas.
  userSteer(dx, dz, m) { const l = Math.hypot(dx, dz); if (l < 1e-3) return; this.steer = { x: dx / l, z: dz / l, m: clamp(m, 0, 1), until: this.t + 0.2 }; }
  steerOn() { return this.steer && this.steer.until > this.t && this.state === 'play'; }
  pickP() { const k = this.pick; return k && k.until > this.t && this.owner && this.owner.t === 1 && !(k.p.act && k.p.act.k === 'down') ? k.p : null; }
  // Tryck på planen: på en lagkamrat = passning dit (eller direktpass om bollen är på väg), i försvar = byt till spelaren närmast trycket.
  userTap(x, z) {
    if (this.auto || !(this.state === 'play' || (this.fk && this.state === 'kickoff'))) return null;
    const from = this.owner && this.owner.t === 0 ? this.owner : !this.owner && this.pass && this.pass.from.t === 0 ? this.pass.to : null;
    const near = (list, max) => list.map((p) => ({ p, d: Math.hypot(p.x - x, p.z - z) })).filter((q) => q.d < max).sort((a, b) => a.d - b.d)[0];
    if (from) {
      const q = near(this.team(0).filter((p) => p !== from && p.role !== 'gk'), 7); if (!q) return null;
      const bx = this.owner ? this.ball.x : this.pass.x, bz = this.owner ? this.ball.z : this.pass.z, dx = q.p.x + q.p.vx * 0.5 - bx, dz = q.p.z + q.p.vz * 0.5 - bz, l = Math.hypot(dx, dz) || 1;
      return this.userAct({ dir: [dx / l, dz / l], len: clamp((l - 8) / 70, 0.05, 0.3), pw: 0.35, side: 0 });
    }
    if (this.owner && this.owner.t === 1) {
      const q = near(this.team(0).filter((p) => p.role !== 'gk'), 9); if (!q) return null;
      this.pick = { p: q.p, until: this.t + 5 }; q.p.boost = this.t + 0.9; return 'pick';
    }
    return null;
  }
  selected() {
    if (this.owner && this.owner.t === 0) return this.owner;
    if (this.pickP()) return this.pickP();
    if (!this.owner && this.pass && this.pass.from.t === 1) { const c = this.chaser(0); if (c) return c.p; }
    const b = this.ball;
    return this.team(0).filter((q) => q.role !== 'gk' && !(q.act && q.act.k === 'down')).sort((a, c) => Math.hypot(a.x - b.x, a.z - b.z) - Math.hypot(c.x - b.x, c.z - b.z))[0];
  }
  tackle() {
    if (!this.owner && this.pass && this.pass.from.t === 1) {   // datorns passning: din bästa spelare spurtar till linjen
      const c = this.chaser(0); if (c) { c.p.boost = this.t + 1.6; this.events.push({ k: 'slide' }); this.say('BRYT!', { dur: 0.7, y: 0.32, color: '#7cf29a' }); }
      return;
    }
    const p = this.selected(); if (!p || p.cool > 0 || (p.act && p.act.k !== 'kick')) return;
    p.boost = this.t + 1.2;
    const b = this.ball, tx = b.x + b.vx * 0.25 - p.x, tz = b.z + b.vz * 0.25 - p.z, d = Math.hypot(tx, tz) || 1;
    if (d > 6) { p.goal = { x: b.x, z: b.z, v: RUN }; return; }
    p.act = { k: 'slide', t0: this.t, dx: tx / d, dz: tz / d, hit: false };
    this.events.push({ k: 'slide' });
  }
  slideHit(p) {
    const a = p.act, b = this.ball; if (a.hit) return;
    const fx = p.x + a.dx * 0.6, fz = p.z + a.dz * 0.6;
    if (Math.hypot(b.x - fx, b.z - fz) > 0.95 || b.y > 0.7) return;
    a.hit = true;
    const o = this.owner;
    if (o && o.t !== p.t) {
      if (this.r() < (p.t === 0 ? this.L.steal : 0.4)) this.steal(p, o);
      else { o.cool = 0.2; }
    } else if (!o) {
      Object.assign(b, { vx: a.dx * 6 + b.vx * 0.2, vy: 0.8, vz: a.dz * 6 + b.vz * 0.2, ax: 0, az: 0, wx: 0, wy: 0, wz: 0, kn: 0 }); this.last = p.t; this.pass = null; this.path = predict(b, 3);
      this.events.push({ k: 'block' });
    }
  }

  /* ---------- Ställningar för ritningen (rig.js) ---------- */
  // Ställningen för en spelare (rig.js), också för kropparna i body.js.
  // Ställningen spelaren ska ha nu (klippen i anim.js), utan utjämning: används för kontakterna (kroppar, målvaktens
  // händer) och som mål för animate(). rate: hur fort ställningen glider dit (högre = skarpare).
  targetPose(p) {
    const t = this.t, sp = Math.hypot(p.vx, p.vz), a = p.act, rn = Math.min(1, sp / 6.5), ph = p.ph, seed = p.i * 1.3 + p.t * 0.7, b = this.ball;
    let P = null, rate = 10, lookAt = true;
    if (a && a.k === 'runup') { P = A.kick(t - a.t0, a.curl || 0, a.hard ?? 0.6); rate = t - a.t0 < 0.08 ? 22 : 90; }
    else if (a && a.k === 'kick') { P = a.ru ? A.kick(A.RU - 0.025 + (t - a.t0), a.curl || 0, a.hard ?? 0.6) : A.quickKick(t - a.t0); rate = a.ru ? 90 : 30; lookAt = false; }
    else if (a && a.k === 'slide') {
      P = { lean: -0.75, roll: 0.25, legs: [{ a: 1.45, b: 0.1, t: -0.3 }, { a: 1.1, b: 0.9 }], arms: [{ s: 1.0, p: 0.9, e: 0.3 }, { s: 1.0, p: -0.4, e: 0.3 }] }; rate = 18;
    } else if (a && a.k === 'down') {
      const k = clamp((t - a.t0) / 0.55, 0, 1); P = { lean: lerp(-0.9, 0.3, k), legs: [{ a: lerp(1.4, 0.6, k), b: lerp(0.2, 1.6, k) }, { a: lerp(1.0, 0.3, k), b: lerp(0.8, 1.2, k) }], arms: [{ s: 0.8, p: 0.4, e: 0.6 }, { s: 0.8, p: 0.4, e: 0.6 }] };
    } else if (p.role === 'gk' && a && a.k === 'dive') {
      const side = Math.sign(a.x1 - a.x0) || 1;
      if (t < a.t0) { P = A.divePrep(clamp(1 - (a.t0 - t) / 0.2, 0, 1), side); rate = 22; }
      else {
        P = diveP(p.x, p.z, 0.95 + (p.diveY || 0), p.yaw, p.roll || 0); rate = 45; lookAt = false;
        const land = (t - a.t1 - 0.12) / 0.3; if (land > 0) { P = A.diveLand(P, Math.min(1, land)); rate = 14; }
      }
    } else if (p.role === 'gk' && this.owner === p) { P = A.keeperHold(t); rate = 12; }
    else if (p.role === 'gk' && rn < 0.55) {
      const set = this.kicker && this.kicker.act && this.kicker.act.k === 'runup' ? 1 : 0, rx = -Math.cos(p.yaw), rz = Math.sin(p.yaw), lat = (p.vx * rx + p.vz * rz) / Math.max(0.01, sp);
      P = sp > 0.5 ? A.shuffle(ph, Math.sign(lat), Math.min(1, sp / 3)) : A.keeperReady(t, seed, set); rate = 12;
    } else if (p.role === 'wall' && (this.state === 'kickoff' || (p.jumpT != null && t - p.jumpT < 0.7))) {
      P = A.wall(t, seed, p.jumpT != null && t >= p.jumpT ? (t - p.jumpT) / 0.7 : -1); rate = 20;
    }
    if (!P) P = A.run(ph, rn, t, seed);
    if (a && a.k === 'trap') { const k = clamp((t - a.t0) / 0.35, 0, 1), c = Math.sin(Math.PI * k); if (a.h > 1.1) { P.lean = -0.3 * c; P.arms = [{ s: 0.9 * c, p: 0.3, e: 0.5 }, { s: 0.9 * c, p: 0.3, e: 0.5 }]; } else { P.legs[1] = { a: 1.0 * c, b: 1.2 * c, t: 0.2 }; } rate = 20; }   // mottagning: bröstet eller låret
    // efter målet: skytten jublar, försvararna och målvakten är besvikna; efter en miss tar skytten sig för huvudet
    const u = t - this.stT;
    if (this.state === 'goal' && u < 3.4 && !(a && a.k === 'dive')) {
      if (p.t === this.scored && (!this.fk || p === this.kicker || !this.kicker)) { P = A.celebrate(u, ((this.tryN || 0) + p.i) % 3, ph); lookAt = false; rate = 10; }
      else if (p.t !== this.scored && u > 0.35) { P = A.dejected(t, p.role === 'gk' ? 2 : (p.i + (this.tryN || 0)) % 3, seed); lookAt = false; rate = 6; }
    } else if (this.state === 'after' && p === this.kicker && p.t === 0 && u > 0.2 && !(a && (a.k === 'kick' || a.k === 'runup'))) { P = A.dejected(t, this.endWhy === 'save' ? 1 : 0, seed); lookAt = false; rate = 6; }
    if (lookAt) { const L = A.look(b.x, b.y, b.z, p.x, p.z, p.yaw, P.tw || 0); P.hy = L.hy; P.hp = (P.hp || 0) + L.hp; }
    return { P: { x: p.x, z: p.z, yaw: p.yaw, ground: P.ground !== false, ...P }, rate };
  }
  // Utjämningen (anropas varje bild från update): varje spelare glider mot sin ställning.
  animate(dt) {
    if (!(dt > 0)) return;
    for (const p of this.players) {
      const T = this.targetPose(p), v = A.toV(T.P), g = T.P.ground !== false;
      if (p.anim && p.animG !== g) p.anim[5] += g ? -0.95 : 0.95;   // dyket (y absolut) ↔ på fötterna (y från marken)
      p.anim = A.smooth(p.anim, v, dt, T.rate); p.animG = g;
    }
  }
  poseOf(p, sel = null) {
    const T = this.targetPose(p), P = p.anim ? A.fromV(p.anim, T.P) : T.P;
    return ({ P, kit: p.kit, skin: p.skin, hair: p.hair, who: p.role === 'gk' ? 'keeper' : 'pl', team: p.t, sel: p === sel, num: p.num, style: (p.i * 7 + p.t * 3) % 5, boot: BOOTS[(p.i * 5 + p.t * 2) % BOOTS.length] });
  }
  poses() {
    const out = [], sel = this.auto ? null : this.selected();
    for (const p of this.players) out.push(this.poseOf(p, sel));
    const f = this.ref, run = Math.min(1, Math.hypot(f.vx, f.vz) / 6.5), ph = f.ph;
    const RP = A.run(ph, run * 0.85, this.t, 3), L = A.look(this.ball.x, this.ball.y, this.ball.z, f.x, f.z, f.yaw, RP.tw);
    out.push({ P: { x: f.x, z: f.z, yaw: f.yaw, ...RP, hy: L.hy, hp: L.hp },
      kit: REF_KIT, skin: '#c98f66', hair: '#1a1a1a', who: 'ref', team: -1, sel: false, num: 0 });
    return out;
  }
}
// Målvaktens ställning i dyket (samma i ritningen och när dyket räknas fram).
export function diveP(x, z, y, yaw, roll) {
  return { x, z, y, yaw, roll, lean: 0.1, ground: false, legs: [{ a: 0.15, b: 0.5, o: 0.15 }, { a: -0.1, b: 0.15, o: 0.05 }], arms: [{ p: Math.PI - 0.15, s: 0.15, e: 0.05 }, { p: Math.PI - 0.15, s: 0.15, e: 0.05 }] };
}
// Kortaste avståndet från punkten (px, pz) till sträckan (ax, az)–(bx, bz).
export function segDist(px, pz, ax, az, bx, bz) {
  const vx = bx - ax, vz = bz - az, l = vx * vx + vz * vz || 1, k = clamp(((px - ax) * vx + (pz - az) * vz) / l, 0, 1);
  return Math.hypot(px - ax - vx * k, pz - az - vz * k);
}
