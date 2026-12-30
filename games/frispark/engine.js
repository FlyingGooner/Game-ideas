// games/frispark/engine.js – Skruvskott: en serie frisparkar utan DOM. Svepet blir ett skott (gesture() → shoot()),
// muren hoppar, målvakten läser bollen och kastar sig, och resultatet ger poäng och texter. Ställningar för
// skytten, muren och målvakten räknas här (poses()) och ritas av gl3d.js eller art.js.
import { GOAL, R, DT, WALL_D, BOX, newBall, step, crossing, solve, launch, frame, segDist } from './physics.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, k) => a + (b - a) * k;
const ease = (k) => 1 - Math.pow(1 - clamp(k, 0, 1), 3);
export function rng(seed) { let s = seed >>> 0 || 1; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const gauss = (r) => { let u = 0, v = 0; while (!u) u = r(); while (!v) v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };

// Målvakten och muren per nivå: reaktion (s), fel i läsningen (m), hur långt han når med höften (m), dykfart,
// chans att gissa fel håll, chans att muren hoppar, vindens styrka.
export const LEVELS = [
  { name: 'Lätt', react: 0.3, err: 0.55, reach: 1.75, dive: 0.82, guess: 0.14, jump: 0.45, wind: 0.6, catch: 18 },
  { name: 'Medel', react: 0.22, err: 0.36, reach: 2.05, dive: 1, guess: 0.07, jump: 0.7, wind: 1, catch: 21 },
  { name: 'Svår', react: 0.16, err: 0.2, reach: 2.35, dive: 1.18, guess: 0.025, jump: 0.88, wind: 1.3, catch: 24 },
];
export const KICKS = 10;      // frisparkar i en arkadomgång
export const CURL = 7.5;      // största skruv (m/s² vid 25 m/s)
export const RUN = 0.42;      // ansatsen från svep till träff (s)
const KZ = 0.45;              // målvaktens plan framför mållinjen
const HANDS = 1.08, FEET = 0.97;
// Måltavlorna i målets hörn (användaren: "måltavlor i hörnen … ger mer poäng … så går de sönder"): krysset 200,
// nere 150. En träffad tavla splittras och är borta resten av omgången; alla fyra = +500 och nya tavlor.
export const BOARDS = [
  { x: -3.0, y: 1.84, s: 0.58, pts: 200 }, { x: 3.0, y: 1.84, s: 0.58, pts: 200 },
  { x: -3.0, y: 0.6, s: 0.58, pts: 150 }, { x: 3.0, y: 0.6, s: 0.58, pts: 150 },
];
export const BOARD_Z = -0.12;
export const KITS = {
  me: { shirt: '#e8344a', shorts: '#f4f4f4', socks: '#e8344a', shoe: '#1a1a1a', sleeve: '#e8344a' },
  wall: { shirt: '#2d5fd6', shorts: '#14204a', socks: '#2d5fd6', shoe: '#f4f4f4', sleeve: '#2d5fd6' },
  keeper: { shirt: '#c8f03c', shorts: '#1a1a1a', socks: '#c8f03c', shoe: '#1a1a1a', sleeve: '#c8f03c', gloves: '#f4f4f4' },
};
const SKINS = ['#e8b890', '#c98f66', '#8a5a3c', '#f0c8a0', '#a06a4a', '#d8a882'];
const HAIRS = ['#2a1d14', '#6b4a2a', '#1a1a1a', '#c9a060', '#3a2a1a'];

// Svepet: riktning på skärmen (dx, dy), längd (px), skärmens höjd h, böjning (+ = buktar åt höger), snärt (px/ms).
// aimX(dx, dy) ger punkten i målets plan (x) som svepet pekar mot – den räknas av art.js med kameran.
export function gesture(g, aimX) {
  const L = Math.hypot(g.dx, g.dy), up = -g.dy;
  if (L < 24 || up < L * 0.35) return { ok: false, len: L };
  const tx = clamp(aimX(g.dx, g.dy), -8, 8);
  const ty = clamp(0.15 + (L / g.h - 0.08) * 7, 0.12, 3.4);
  const v = g.vmax != null ? g.vmax : L / g.ms;
  const pw = clamp((v * 1000 / g.h - 1.1) / 3.4, 0, 1);
  const sd = Math.abs(g.side || 0) < 0.035 ? 0 : clamp((g.side - Math.sign(g.side) * 0.035) / 0.2, -1, 1);
  return { ok: true, tx, ty, pw, curl: -sd * CURL, speed: 17 + 16 * pw, len: L };
}
// Spridningen (rad) för ett skott: hårdare och mer skruv = mer risk.
export const spread = (s) => ({ yaw: 0.005 + 0.012 * s.pw * s.pw + 0.004 * Math.abs(s.curl) / CURL, elev: 0.004 + 0.01 * s.pw * s.pw });

// Var frisparken ligger: avstånd och vinkel växer med numret (n) och nivån.
function spot(seed, n, mode) {
  const r = rng(seed * 31 + n * 7919 + 17), k = mode === 'streak' ? clamp(n / 12, 0, 1) : n / (KICKS - 1);
  const D = clamp(18.5 + k * 9 + (r() - 0.5) * 4, 18, 32), ang = (r() - 0.5) * 2 * (0.12 + 0.42 * k);
  let x = D * Math.sin(ang), z = D * Math.cos(ang);
  if (z < BOX.d + 1 && Math.abs(x) < BOX.hw + 1) z = BOX.d + 1.2;
  const wind = n >= (mode === 'streak' ? 4 : 5) ? (r() < 0.5 ? -1 : 1) * Math.round((0.8 + r() * 2.4) * 10) / 10 : 0;
  return { x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10, wind, side: r() < 0.5 ? -1 : 1 };
}

export class World {
  // o: { lvl, mode: 'arcade'|'streak', seed, n, score, combo, goals, auto }
  constructor(o = {}) {
    this.lvl = clamp(o.lvl ?? 1, 0, 2); this.L = LEVELS[this.lvl]; this.mode = o.mode === 'streak' ? 'streak' : 'arcade';
    this.seed = o.seed || ((Math.random() * 1e9) | 0); this.n = o.n || 0; this.score = o.score || 0; this.combo = o.combo || 0; this.goals = o.goals || 0;
    this.auto = !!o.auto; this.r = rng(this.seed ^ 0x5bd1e995); this.t = 0; this.acc = 0;
    this.events = []; this.texts = []; this.stats = { kicks: 0, goals: 0, best: 0, top: 0 };
    this.boards = (o.boards ?? 15) & 15; this.shards = [];
    this.over = false; this.phase = 'aim'; this.result = null; this.shot = null; this.cheer = -9; this.net = null; this.held = false;
    this.setup();
  }
  say(text, o = {}) { this.texts.push({ text, t0: this.t + (o.delay || 0), dur: o.dur || 1.4, color: o.color || '#fff', big: o.big !== false, y: o.y ?? 0.36 }); }
  get total() { return this.mode === 'arcade' ? KICKS : 0; }
  setup() {
    const S = spot(this.seed, this.n, this.mode), L = this.L;
    this.spot = S; this.wind = Math.round(S.wind * L.wind * 10) / 10;
    this.ball = newBall(S.x, S.z); this.ball0 = { x: S.x, z: S.z };
    const D = Math.hypot(S.x, S.z), f = [-S.x / D, -S.z / D], rt = [-f[1], f[0]];
    this.D = D; this.f = f; this.rt = rt;
    // muren: 9,15 m bort, första man på linjen mot den närmaste stolpen (lite utanför), resten in mot mitten
    const near = Math.abs(S.x) > 1 ? Math.sign(S.x) : S.side, post = [near * GOAL.hw, 0];
    const toPost = [post[0] - S.x, post[1] - S.z], lp = Math.hypot(...toPost), wp = [S.x + toPost[0] / lp * WALL_D, S.z + toPost[1] / lp * WALL_D];
    const nWall = D < 21 ? 5 : D < 26 ? 4 : 3, side = Math.sign(wp[0] * rt[0] + wp[1] * rt[1]) || near;   // åt vilket håll muren sträcker sig in
    this.wall = [];
    for (let i = 0; i < nWall; i++) {
      const o = (0.35 - i * 0.56) * side;
      this.wall.push({ x: wp[0] + rt[0] * o, z: wp[1] + rt[1] * o, y: 0, jT: -1, jH: 0, hit: -9, skin: SKINS[(i * 3 + this.n) % SKINS.length], hair: HAIRS[(i + this.n) % HAIRS.length] });
    }
    this.k = { x: -near * 0.55, y: 0.92, roll: 0, ph: 'ready', from: null, to: null, t0: 0, dur: 0, side: 0, sway: 0 };   // målvakten
    this.kicker = { start: [S.x - f[0] * 1.9 - rt[0] * 1.0, S.z - f[1] * 1.9 - rt[1] * 1.0] };
    this.phase = 'aim'; this.phaseT = this.t; this.result = null; this.shot = null; this.kickT = -9; this.net = null; this.held = false; this.trail = [];
    this.flags = {};
    if (this.refill) { this.refill = 0; this.boards = 15; this.shards = []; }
    const no = this.mode === 'arcade' ? 'FRISPARK ' + (this.n + 1) + '/' + KICKS : 'FRISPARK ' + (this.n + 1);
    this.say(no, { dur: 1.3, color: '#ffd23f', y: 0.3 }); this.say(Math.round(D) + ' METER', { dur: 1.3, big: false, delay: 0.08, y: 0.38 });
    if (this.wind) this.say('VIND ' + Math.abs(this.wind).toFixed(1) + ' M/S', { dur: 1.3, big: false, delay: 0.16, color: '#9fe8ff', y: 0.43 });
  }
  // Förhandsvisning av ett skott (utan slump): yaw/elev och banan.
  plan(g) {
    const s = solve(this.ball0, g.tx, g.ty, g.speed, g.curl, this.wind);
    return { ...g, yaw: s.yaw, elev: s.elev, t: s.t };
  }
  swipe(g) {
    if (this.phase !== 'aim' || !g || !g.ok) return false;
    const p = this.plan(g), sp = spread(g), r = this.r;
    this.shot = { ...p, yaw: p.yaw + gauss(r) * sp.yaw, elev: p.elev + gauss(r) * sp.elev, speed: p.speed + gauss(r) * 0.4, curl: p.curl * (1 + gauss(r) * 0.08) };
    this.phase = 'runup'; this.phaseT = this.t;
    return true;
  }
  update(dt) {
    this.acc = Math.min(this.acc + dt, 0.25);
    while (this.acc >= DT) { this.acc -= DT; this.tick(DT); }
    this.texts = this.texts.filter((x) => this.t - x.t0 < x.dur);
  }
  tick(dt) {
    this.t += dt;
    const b = this.ball, t = this.t;
    if (this.phase === 'aim' && this.auto && t - this.phaseT > 0.9) this.swipe(this.autoShot());
    if (this.phase === 'runup' && t - this.phaseT >= RUN) this.kick();
    for (const w of this.wall) {   // hopp
      w.y = w.jT >= 0 && t >= w.jT ? Math.max(0, w.jH * 4 * ((t - w.jT) / 0.55) * (1 - (t - w.jT) / 0.55)) : 0;
    }
    this.keeper(dt);
    if (b.live) {
      const pz = b.z, ev = step(b, dt, this.wind);
      if (ev === 'bounce' && b.y < 0.2 && Math.abs(b.vy) > 1.5) this.events.push({ k: 'bounce' });
      if (this.held) { const J = this.keeperHands(); b.x = J[0]; b.y = J[1]; b.z = KZ + 0.1; b.vx = b.vy = b.vz = 0; }
      else this.collide(pz);
      if (this.trail.length === 0 || t - this.trail[this.trail.length - 1][3] > 1 / 60) { this.trail.push([b.x, b.y, b.z, t]); if (this.trail.length > 40) this.trail.shift(); }
    }
    for (const p of this.shards) {
      p.vy -= 9.8 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.a += p.va * dt;
      const zb = -GOAL.back + 0.05; if (p.z < zb && Math.abs(p.x) < GOAL.hw) { p.z = zb; p.vz = 0; p.vx *= 0.5; }
      if (p.y < 0.01) { p.y = 0.01; p.vy = 0; p.vx *= 0.8; p.vz *= 0.8; p.va *= 0.8; }
    }
    if (this.shards.length && t - this.shards[0].t0 > 6) this.shards = [];
    if (this.refill && t > this.refill && this.phase !== 'flight') { this.refill = 0; this.boards = 15; this.shards = []; }
    if (this.phase === 'flight' && !this.result) {
      if (t - this.kickT > 4.5 || (b.live && Math.hypot(b.vx, b.vz) < 0.6 && b.y <= R + 0.01 && t - this.kickT > 0.8)) this.resolve('short');
    }
    if (this.result && t - this.result.t > 2.4 && !this.over) this.next();
  }
  kick() {
    const s = this.shot, b = this.ball, v = launch(this.ball0, s.yaw, s.elev, s.speed);
    Object.assign(b, v, { curl: s.curl, live: true });
    this.phase = 'flight'; this.kickT = this.t; this.stats.kicks++;
    this.kmh = Math.round(s.speed * 3.6);
    this.events.push({ k: 'kick', pw: s.pw, kmh: this.kmh });
    // muren hoppar (lite olika)
    for (const w of this.wall) if (this.r() < this.L.jump) { w.jT = this.t + 0.1 + this.r() * 0.1; w.jH = 0.32 + this.r() * 0.14; }
    // målvakten läser bollen
    const c = crossing({ ...b }, this.wind, KZ), L = this.L, r = this.r;
    const confuse = 1 + Math.abs(s.curl) / CURL * 0.8 + (this.wind ? 0.15 : 0);
    let T = c ? { x: c.x + gauss(r) * L.err * confuse, y: c.y + gauss(r) * L.err * 0.5, t: c.t } : null;
    if (T && r() < L.guess * confuse) T.x = this.k.x - (T.x - this.k.x) * 0.8;   // gissar fel håll
    this.k.plan = T; this.k.go = this.t + L.react * (1 + 0.25 * (confuse - 1)) + (this.screened(b) ? 0.05 : 0);
  }
  screened(b) { return this.wall.length > 3 && Math.abs(b.x) < 2.5; }
  // Målvakten: redo → kliv, hopp eller dyk mot punkten han läst → ligger kvar.
  keeper(dt) {
    const k = this.k, t = this.t, L = this.L;
    if (k.ph === 'ready') {
      k.sway = Math.sin(t * 3.2) * 0.04;
      if (this.phase === 'aim' || this.phase === 'runup') { const want = this.wall.length ? -Math.sign(this.wall[0].x) * 0.45 : 0; k.x = lerp(k.x, want, dt * 2); }
      if (k.plan && t >= k.go) {
        const T = k.plan, dx = T.x - k.x, from = { x: k.x, y: k.y, roll: 0 };
        let to, dur;
        if (Math.abs(dx) < 0.6 && T.y < 1.85) { to = { x: k.x + dx, y: 0.92, roll: 0 }; dur = 0.22; k.kind = 'step'; }
        else if (Math.abs(dx) < 0.95 && T.y >= 1.85) { to = { x: k.x + dx * 0.9, y: clamp(T.y - HANDS, 0.92, 1.5), roll: clamp(dx * 0.4, -0.35, 0.35) }; dur = 0.3; k.kind = 'jump'; }
        else {
          const s = Math.sign(dx) || 1, F0 = [k.x + s * 0.25, 0.05], a = [T.x - F0[0], Math.max(0.05, T.y - F0[1])], al = Math.hypot(a[0], a[1]);
          let ax = a[0] / al, ay = a[1] / al; const roll = clamp(Math.atan2(ax, ay), -1.5, 1.5); ax = Math.sin(roll); ay = Math.cos(roll);
          let hx = T.x - ax * (HANDS - 0.05), hy = Math.max(0.35, T.y - ay * (HANDS - 0.05));
          const ddx = hx - k.x, ddy = hy - 0.92, dd = Math.hypot(ddx, ddy), lim = L.reach;
          if (dd > lim) { hx = k.x + ddx / dd * lim; hy = 0.92 + ddy / dd * lim; }
          to = { x: hx, y: hy, roll }; dur = (0.2 + 0.14 * Math.min(dd, lim)) / L.dive; k.kind = 'dive';
        }
        Object.assign(k, { ph: 'move', from, to, t0: t, dur, side: Math.sign(dx) || 1 });
      }
    } else if (k.ph === 'move') {
      const e = ease((t - k.t0) / k.dur), arc = k.kind === 'dive' ? Math.sin(Math.PI * clamp((t - k.t0) / k.dur, 0, 1)) * 0.12 : 0;
      k.x = lerp(k.from.x, k.to.x, e); k.y = lerp(k.from.y, k.to.y, e) + arc; k.roll = lerp(k.from.roll, k.to.roll, e);
      if (t - k.t0 > k.dur + (k.kind === 'dive' ? 0.12 : 0.35)) {
        if (k.kind === 'dive') Object.assign(k, { ph: 'fall', from: { x: k.x, y: k.y, roll: k.roll }, t0: t, dur: Math.sqrt(Math.max(0.05, k.y - 0.24) / 4.9) + 0.05 });
        else { k.ph = 'land'; k.t0 = t; }
      }
    } else if (k.ph === 'fall') {
      const e = clamp((t - k.t0) / k.dur, 0, 1);
      k.y = lerp(k.from.y, 0.24, e * e); k.roll = lerp(k.from.roll, k.side * 1.5, e);
      if (e >= 1) k.ph = 'down';
    } else if (k.ph === 'land') { k.y = lerp(k.y, 0.92, dt * 6); k.roll = lerp(k.roll, 0, dt * 6); }
  }
  keeperAxis() { const k = this.k; return [Math.sin(k.roll), Math.cos(k.roll)]; }
  keeperHands() { const k = this.k, a = this.keeperAxis(); return [k.x + a[0] * HANDS, k.y + a[1] * HANDS]; }
  // Kroppen som sträckor i målvaktens plan: kropp (fötter → händer) och, när han står, armarna ut åt sidorna.
  keeperSegs() {
    const k = this.k, a = this.keeperAxis(), up = k.ph === 'move' || k.ph === 'fall' || k.ph === 'down';
    const segs = [[[k.x - a[0] * FEET, k.y - a[1] * FEET], [k.x + a[0] * (up ? HANDS : 0.62), k.y + a[1] * (up ? HANDS : 0.62)], 0.2]];
    if (!up || k.kind === 'step') segs.push([[k.x - 0.72, k.y + 0.34], [k.x + 0.72, k.y + 0.34], 0.09]);
    return segs;
  }
  collide(pz) {
    const b = this.ball, t = this.t, res = this.result;
    // muren
    if (!res) for (const w of this.wall) {
      const dx = b.x - w.x, dz = b.z - w.z;
      if (Math.abs(dz) < 0.2 + R && Math.abs(dx) < 0.24 + R && b.y - R < w.y + 1.84 && b.y + R > w.y + 0.06) {
        const v = Math.hypot(b.vx, b.vz);   // studsar tillbaka mot skytten
        b.vx = -this.f[0] * v * 0.22 + (this.r() - 0.5) * 4; b.vz = -this.f[1] * v * 0.22; b.vy = Math.abs(b.vy) * 0.3 + 1.6; b.curl = 0;
        b.x = w.x - this.f[0] * (0.2 + R + 0.03) + dx * 0.5; b.z = w.z - this.f[1] * (0.2 + R + 0.03);
        w.hit = t; this.events.push({ k: 'wall' }); this.resolve('wall'); return;
      }
      if (!this.flags.under && Math.abs(dz) < 0.2 && Math.abs(dx) < 0.3 && b.y + R <= w.y + 0.06 && w.y > 0.1) this.flags.under = true;
    }
    // målvakten
    if (!res) {
      if (Math.abs(b.z - KZ) < 0.3 && !this.flags.passedKeeper) {
        for (const [p0, p1, rr] of this.keeperSegs()) {
          if (segDist([b.x, b.y], p0, p1) < rr + R) {
            const v = Math.hypot(b.vx, b.vy, b.vz), H = this.keeperHands();
            if (v < this.L.catch && Math.hypot(b.x - H[0], b.y - H[1]) < 0.5 && this.k.kind !== 'dive') { this.held = true; this.events.push({ k: 'save', caught: true }); this.resolve('save', { caught: true }); }
            else {
              b.vz = Math.abs(b.vz) * 0.3 + 1.5; b.vx = Math.sign(b.x - this.k.x || 1) * (2 + Math.abs(b.vx) * 0.3); b.vy = Math.abs(b.vy) * 0.25 + 2.5; b.curl = 0; b.z = KZ + 0.32;
              this.events.push({ k: 'save' }); this.resolve('save');
            }
            return;
          }
        }
      }
      if (b.z < KZ - 0.3) this.flags.passedKeeper = true;
    }
    // ramen
    const fr = frame(b);
    if (fr) { this.flags.post = fr; this.events.push({ k: 'post', bar: fr === 'bar' }); }
    // mållinjen
    if (!this.result && b.z < -R && pz >= -R) {
      if (Math.abs(b.x) < GOAL.hw && b.y < GOAL.h) this.goal();
      else this.resolve(b.y >= GOAL.h ? 'over' : 'wide');
    }
    // nätet (i mål) och reklamskyltarna (bakom)
    if (this.result && this.result.kind === 'goal' && b.z < 0) {
      const zb = -GOAL.back + (GOAL.back - GOAL.roof) * clamp(b.y / 2.3, 0, 1);   // baksidan lutar
      if (b.z < zb + R) { this.bulge(b.x, b.y, Math.abs(b.vz)); b.z = zb + R; b.vz = Math.abs(b.vz) * 0.08; b.vx *= 0.3; b.vy *= 0.3; }
      if (Math.abs(b.x) > GOAL.hw - R) { if (Math.abs(b.vx) > 2) this.bulge(b.x, b.y, Math.abs(b.vx) * 0.5); b.x = Math.sign(b.x) * (GOAL.hw - R); b.vx *= -0.1; }
      if (b.y > GOAL.h - R) { b.y = GOAL.h - R; b.vy = -Math.abs(b.vy) * 0.1; }
    }
    if (b.z < -3.6 + R) { b.z = -3.6 + R; b.vz = Math.abs(b.vz) * 0.3; }
  }
  bulge(x, y, v) { if (!this.net || this.net.a < 0.3) { this.net = { x, y, a: clamp(v / 18, 0.25, 0.8), t: this.t }; this.events.push({ k: 'net' }); } }
  // Mål: grundpoäng 100 och bonusar, gånger målen i rad (högst ×3).
  goal() {
    const b = this.ball, bonus = [];
    // var bollen passerade mållinjen
    const kryss = Math.abs(b.x) > 2.75 && b.y > 1.75;
    if (kryss) bonus.push(['KRYSSET!', 100]);
    BOARDS.forEach((B, i) => {
      if (!(this.boards >> i & 1) || Math.abs(b.x - B.x) > B.s + R || Math.abs(b.y - B.y) > B.s + R) return;
      this.boards &= ~(1 << i); this.smash(i); bonus.push(['MÅLTAVLA!', B.pts]);
      if (!this.boards) { bonus.push(['ALLA FYRA!', 500]); this.refill = this.t + 1.2; }
    });
    if (this.flags.post) bonus.push([this.flags.post === 'bar' ? 'RIBBA IN!' : 'STOLPE IN!', 50]);
    if (this.flags.under) bonus.push(['UNDER MUREN!', 100]);
    if (Math.abs(this.shot.curl) > 4.5) bonus.push(['SKRUV!', 50]);
    if (this.kmh >= 100) bonus.push(['KANON!', 50]);
    const mult = Math.min(3, 1 + this.combo), pts = (100 + bonus.reduce((s, x) => s + x[1], 0)) * mult;
    this.score += pts; this.combo++; this.goals++; this.stats.goals++;
    this.stats.top = Math.max(this.stats.top, pts);
    this.say('MÅL!', { dur: 2.2, color: '#ffd23f', y: 0.32 });
    bonus.forEach(([t, p], i) => this.say(t.trim() + ' +' + p, { dur: 2, big: false, delay: 0.25 + i * 0.18, color: '#9fe8ff', y: 0.455 + i * 0.05 }));
    this.say('+' + pts + (mult > 1 ? '  ×' + mult : ''), { dur: 2, big: false, delay: 0.15, color: '#c8f03c', y: 0.4 });
    this.cheer = this.t;
    this.resolve('goal', { pts, bonus });
  }
  // Tavlan splittras: bitar som flyger in i nätet och faller.
  smash(i) {
    const B = BOARDS[i], r = this.r, b = this.ball;
    for (let k = 0; k < 26; k++) {
      const x = B.x + (r() - 0.5) * B.s * 2, y = B.y + (r() - 0.5) * B.s * 2;
      this.shards.push({ x, y, z: BOARD_Z, vx: (x - b.x) * 5 + b.vx * 0.15 + (r() - 0.5) * 3, vy: (y - b.y) * 5 + r() * 3.5, vz: b.vz * (0.1 + r() * 0.2) - r() * 2, a: r() * 6, va: (r() - 0.5) * 30, s: 0.12 + r() * 0.16, c: k % 3, t0: this.t });
    }
    this.events.push({ k: 'board', i });
  }
  resolve(kind, o = {}) {
    if (this.result) return;
    this.result = { kind, t: this.t, ...o };
    if (kind !== 'goal') {
      this.combo = 0;
      const msg = { save: o.caught ? 'FÅNGAD!' : 'RÄDDAD!', wall: 'I MUREN!', over: this.flags.post === 'bar' ? 'I RIBBAN!' : 'ÖVER!', wide: this.flags.post === 'post' ? 'I STOLPEN!' : 'UTANFÖR!', short: 'FÖR KORT!' }[kind];
      this.say(msg, { dur: 2, color: kind === 'save' ? '#9fe8ff' : '#ff9a80', y: 0.34 });
    }
    this.events.push({ k: 'result', kind });
  }
  next() {
    const goal = this.result.kind === 'goal';
    this.n++;
    if ((this.mode === 'arcade' && this.n >= KICKS) || (this.mode === 'streak' && !goal)) { this.over = true; this.phase = 'over'; this.events.push({ k: 'over' }); return; }
    this.setup();
  }
  // Demon: datorn väljer ett rimligt skott.
  autoShot() {
    const r = this.r, sx = r() < 0.5 ? -1 : 1, high = r() < 0.7;
    const tx = sx * (2 + r() * 1.5), ty = high ? 1.7 + r() * 0.6 : 0.3 + r() * 0.4, pw = 0.3 + r() * 0.5;
    return { ok: true, tx, ty, pw, speed: 17 + 16 * pw, curl: (r() - 0.5) * 2 * CURL * 0.8 };
  }
  // Ställningarna (se rig.js) och vem som har vilka kläder.
  poses() {
    const out = [], t = this.t, S = this.ball0, f = this.f, rt = this.rt, yawF = Math.atan2(f[0], f[1]);
    // skytten
    const ks = this.kicker.start, plant = [S.x - f[0] * 0.32 - rt[0] * 0.34, S.z - f[1] * 0.32 - rt[1] * 0.34];
    let P;
    if (this.phase === 'aim') {
      const yaw = Math.atan2(S.x - ks[0], S.z - ks[1]), br = Math.sin(t * 2.2) * 0.02;
      P = { x: ks[0], z: ks[1], yaw, lean: 0.06 + br, legs: [{ a: 0.05, o: 0.08 }, { a: -0.05, o: 0.08 }], arms: [{ s: 0.5, p: -0.25, e: 1.6 }, { s: 0.5, p: -0.25, e: 1.6 }] };
    } else if (this.phase === 'runup') {
      const k = clamp((t - this.phaseT) / RUN, 0, 1), m = ease(k * 0.85), ph = k * 3.2 * Math.PI;
      const x = lerp(ks[0], plant[0], m), z = lerp(ks[1], plant[1], m), yaw = lerp(Math.atan2(S.x - ks[0], S.z - ks[1]), yawF + 0.25, k);
      if (k < 0.66) P = { x, z, yaw, lean: 0.18, legs: [{ a: Math.sin(ph) * 0.7, b: 0.3 + Math.max(0, -Math.sin(ph)) * 0.9 }, { a: -Math.sin(ph) * 0.7, b: 0.3 + Math.max(0, Math.sin(ph)) * 0.9 }], arms: [{ p: -Math.sin(ph) * 0.7, s: 0.15, e: 1.2 }, { p: Math.sin(ph) * 0.7, s: 0.15, e: 1.2 }] };
      else { const q = (k - 0.66) / 0.34; P = { x, z, yaw, lean: 0.05 - q * 0.12, roll: -0.12 * q, legs: [{ a: 0.15, b: 0.35 }, { a: lerp(-0.4, -1.0, Math.min(1, q * 2)) + Math.max(0, q - 0.5) * 2.2, b: lerp(0.6, 1.5, Math.min(1, q * 2)) - Math.max(0, q - 0.5) * 2.6 }], arms: [{ s: 1.1, p: 0.3, e: 0.3 }, { s: 0.6, p: -0.7, e: 0.4 }] }; }
    } else {
      const tk = t - this.kickT, res = this.result, after = res ? t - res.t : -1;
      const x = plant[0] + f[0] * clamp(tk, 0, 0.6) * 1.2, z = plant[1] + f[1] * clamp(tk, 0, 0.6) * 1.2;
      if (tk < 0.35 || after < 0.25) { const q = clamp(tk / 0.3, 0, 1); P = { x, z, yaw: yawF + 0.25 * (1 - q), lean: -0.08, roll: -0.1 * (1 - q), legs: [{ a: 0.1, b: 0.2 }, { a: lerp(0.3, 1.25, Math.min(1, q * 1.5)) - Math.max(0, q - 0.7) * 2, b: 0.15 }], arms: [{ s: 1.1, p: 0.2, e: 0.3 }, { s: 0.5, p: -0.4, e: 0.5 }] }; }
      else if (res && res.kind === 'goal') { const j = Math.abs(Math.sin(after * 7)) * 0.18; P = { x, z, y: j, yaw: yawF + Math.PI * clamp(after - 0.3, 0, 1), lean: -0.1, legs: [{ a: 0.2, b: 0.4 }, { a: -0.1, b: 0.3 }], arms: [{ p: 2.9, s: 0.45, e: 0.1 }, { p: 2.9, s: 0.45, e: 0.1 }] }; }
      else if (res) P = { x, z, yaw: yawF, lean: 0.15, legs: [{ a: 0.05 }, { a: -0.05 }], arms: [{ p: 2.4, s: 0.7, e: 2.2 }, { p: 2.4, s: 0.7, e: 2.2 }] };
      else P = { x, z, yaw: yawF, lean: 0.1, legs: [{ a: 0.1, b: 0.2 }, { a: 0.2, b: 0.3 }], arms: [{ s: 0.4, p: 0.1, e: 0.5 }, { s: 0.4, p: 0.1, e: 0.5 }] };
    }
    out.push({ P, kit: KITS.me, skin: '#d8a882', hair: '#2a1d14', who: 'me' });
    // muren: tittar mot bollen, händerna framför
    this.wall.forEach((w, i) => {
      const yaw = Math.atan2(S.x - w.x, S.z - w.z), air = w.y > 0.02, hit = t - w.hit < 0.6;
      out.push({ P: { x: w.x, z: w.z, y: w.y, yaw, lean: hit ? -0.3 : 0.04 + Math.sin(t * 2 + i) * 0.015, legs: [{ a: air ? 0.25 : 0, b: air ? 0.5 : 0.05, o: 0.06 }, { a: air ? 0.25 : 0, b: air ? 0.5 : 0.05, o: 0.06 }], arms: [{ p: 0.42, s: -0.3, e: 0.5 }, { p: 0.42, s: -0.3, e: 0.5 }] }, kit: KITS.wall, skin: w.skin, hair: w.hair, who: 'wall' });
    });
    // målvakten: tittar ut mot planen (+z)
    const k = this.k, a = this.keeperAxis();
    let KP;
    if (k.ph === 'ready' || k.ph === 'land' || (k.ph === 'move' && k.kind === 'step')) {
      const sq = k.ph === 'ready' && (this.phase === 'runup' || this.phase === 'flight') ? 0.15 : 0;
      KP = { x: k.x + k.sway, z: KZ - 0.1, yaw: Math.atan2(S.x - k.x, S.z) * 0.6, lean: 0.25 + sq, legs: [{ a: 0.35 + sq, b: 0.75 + sq * 2, o: 0.18 }, { a: 0.35 + sq, b: 0.75 + sq * 2, o: 0.18 }], arms: [{ s: 0.9, p: 0.55, e: 0.7 }, { s: 0.9, p: 0.55, e: 0.7 }] };
      if (k.ph === 'move' || this.held) KP.arms = [{ s: 0.25, p: 1.3, e: 0.6 }, { s: 0.25, p: 1.3, e: 0.6 }];
    } else {
      const dv = k.kind === 'dive' || k.ph === 'fall' || k.ph === 'down';
      KP = { x: k.x, y: k.y, z: KZ - 0.1, yaw: 0, roll: k.roll, lean: dv ? 0.15 : 0.05, ground: false, legs: [{ a: 0.1, b: dv ? 0.5 : 0.3, o: 0.12 }, { a: -0.1, b: 0.15, o: 0.06 }], arms: [{ p: Math.PI - 0.15, s: 0.18, e: 0.05 }, { p: Math.PI - 0.15, s: 0.18, e: 0.05 }] };
    }
    out.push({ P: KP, kit: KITS.keeper, skin: '#c98f66', hair: '#1a1a1a', who: 'keeper' });
    return out;
  }
}
export { KZ };
