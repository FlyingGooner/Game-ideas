// games/tennis/engine.js – Matchboll: en match som pågår. Spelarna springer själva till bollen; du väljer slaget med
// ett svep (se gesture() nedan), datorn väljer själv. Ingen DOM; ritas av art.js och testas i Node.
// Händelser (ljud, texter) läggs i w.events och hämtas av den som ritar.
import { C, DT, newBall, step, predict, solve, launch, inCourt, inBox, newScore, server, deuceSide, award, matchBall, call } from './physics.js';

export const LEVELS = [
  { name: 'Lätt', speed: 5.6, react: 0.28, err: 0.7, wide: 2.2, deep: [7.8, 9.8], serve: 30, letOut: 0.5, reach: 1.45, miss: 0.05, press: 0.55, pace: 0 },
  { name: 'Medel', speed: 6.3, react: 0.19, err: 0.5, wide: 3.0, deep: [8.6, 10.6], serve: 38, letOut: 0.92, reach: 1.6, miss: 0.02, press: 0.42, pace: 0.5 },
  { name: 'Svår', speed: 7.2, react: 0.12, err: 0.32, wide: 3.5, deep: [9.4, 11.1], serve: 45, letOut: 1, reach: 1.75, miss: 0.012, press: 0.3, pace: 2 },
];
const ME = { speed: 5.8, reach: 1.25, lunge: 1.75 };
// Spelstilar för datorn: läggs ovanpå nivån. pace = fart på slagen, net = chans att gå mot nätet, back = står längre bak.
export const STYLES = {
  base: { name: 'Grundlinjespelare', speed: 0, reach: 0, serve: 0, pace: 0, miss: 0, net: 0, back: 0, lob: 0.5, drop: 1 },
  def: { name: 'Försvarare', speed: 0.7, reach: 0.15, serve: -4, pace: -2.5, miss: -0.015, net: 0, back: 1.2, lob: 0.75, drop: 0.5 },
  net: { name: 'Nätspelare', speed: 0.4, reach: 0.2, serve: 4, pace: 1.0, miss: -0.004, net: 0.7, back: 0, lob: 0.3, drop: 1.6 },
  power: { name: 'Kraftspelare', speed: -0.5, reach: 0, serve: 6, pace: 3.2, miss: 0.03, net: 0.12, back: 0.4, lob: 0.25, drop: 0.4 },
};
// Turneringen: fyra egna motståndare, en omgång i taget. look = kläder och utseende i grafiken.
export const RIVALS = [
  { name: 'ELSA', style: 'base', lvl: 0, surf: 'hard', round: 'Första omgången', look: { shirt: '#ff5fa2', shorts: '#3a0f2c', hair: '#c98a3a', skin: '#e8b890', shoe: '#f2f2f2', frame: '#ffd23f', tail: true } },
  { name: 'BO', style: 'def', lvl: 1, surf: 'clay', round: 'Kvartsfinal', look: { shirt: '#ffd23f', shorts: '#1f2a44', hair: '#2a1d14', skin: '#c98f66', shoe: '#2b2b33', frame: '#5fa8ff' } },
  { name: 'KIM', style: 'net', lvl: 1, surf: 'grass', round: 'Semifinal', look: { shirt: '#f4f4f4', shorts: '#f4f4f4', hair: '#141414', skin: '#8a5a3c', shoe: '#f2f2f2', frame: '#7cf29a', cap: '#2f7d5b' } },
  { name: 'MALTE', style: 'power', lvl: 2, surf: 'hard', round: 'Final', look: { shirt: '#ff4a3d', shorts: '#141414', hair: '#e8d8a8', skin: '#f0c8a0', shoe: '#141414', frame: '#ff4a3d', cap: '#141414' } },
];
export const CURVE = 6;   // m/s² sidoskruv vid fullt böjt svep
const SIDE = [1, -1];   // spelare 0 (du) står på z > 0

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// Hur bra tajmingen är: bäst när svepet kommer 0,2–0,8 s innan bollen är framme (ungefär när den passerar nätet).
export const timing = (lead) => (lead < 0.2 ? 0.3 + 3.5 * lead : lead <= 0.8 ? 1 : Math.max(0.7, 1 - (lead - 0.8) * 0.5));
function gauss(rnd) { let u = 0, v = 0; while (!u) u = rnd(); while (!v) v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }

// Ett svep → slag. g: { dx, dy (px, uppåt negativt), ms, bend (största avvikelse från en rak linje / längd), h (skärmhöjd),
// vmax (högsta farten i px/ms under svepets sista del, valfri), side (svepets båge åt höger +, vänster −, / längd) }.
//   tryck: säkert slag mot mitten · uppåt: grundslag med överskruv (snett = riktning, snärt = hårdare)
//   lätt böjt svep: bollen skruvar åt samma håll som bågen · uppåt i en stor båge: lobb · nedåt: slice · kort nedåt: stoppboll
export const SHOT_NAMES = { tap: 'SÄKERT', top: 'ÖVERSKRUV', lob: 'LOBB', slice: 'SLICE', drop: 'STOPPBOLL', power: 'KRAFTSLAG' };
export function gesture(g) {
  const L = Math.hypot(g.dx, g.dy), h = g.h || 700;
  if (L < 14) return { kind: 'tap', aim: 0, pw: 0.35, len: L, curve: 0 };
  const side = g.side ?? 0, curve = Math.abs(side) < 0.04 ? 0 : clamp(side / 0.2, -1, 1);   // skruv: bollen följer svepets båge
  const v = g.vmax || L / Math.max(40, g.ms);   // px/ms: snärten i slutet av svepet säger mest om kraften
  const pw = clamp(0.35 * Math.min(1, L / (0.28 * h)) + 0.65 * clamp((v - 0.3) / 1.5, 0, 1), 0, 1);
  const deg = Math.atan2(g.dx, Math.abs(g.dy)) * 180 / Math.PI, dead = 5;   // rakt fram inom ±5°
  const aim = Math.abs(deg) < dead ? 0 : clamp(Math.sign(deg) * (Math.abs(deg) - dead) / 35, -1, 1);
  if (g.dy < 0) return { kind: g.bend > 0.22 && L > 0.08 * h ? 'lob' : 'top', aim, pw, len: L, curve };
  return { kind: L < 0.11 * h ? 'drop' : 'slice', aim, pw, len: L, curve: L < 0.11 * h ? 0 : curve };
}
// Betyget på tajmingen: hur långt innan träffen svepet kom (s).
export const rating = (lead, late) => (late || lead < 0.2 ? 'SENT' : lead > 0.8 ? 'TIDIGT' : 'BRA');

export class World {
  // o: { surf, lvl, len, auto (båda spelas av datorn, demon), score (sparad ställning), rnd }
  constructor(o = {}) {
    this.surf = o.surf || 'hard'; this.lvl = clamp(o.lvl ?? 1, 0, 2); this.auto = !!o.auto; this.rnd = o.rnd || Math.random;
    this.style = STYLES[o.style] ? o.style : 'base'; this.name = o.name || 'DATORN'; this.look = o.look || null;
    const L = LEVELS[this.auto ? 1 : this.lvl], Y = STYLES[this.style];
    this.AL = { ...L, speed: L.speed + Y.speed, reach: L.reach + Y.reach, serve: L.serve + Y.serve, miss: Math.max(0.01, L.miss + Y.miss), Y };
    this.m = o.score || newScore(o.len || 4, this.rnd() < 0.5 ? 0 : 1);
    this.ball = newBall(); this.t = 0; this.acc = 0; this.events = []; this.msgs = []; this.trail = [];
    this.pl = [0, 1].map((i) => ({ i, side: SIDE[i], x: 0, z: SIDE[i] * (C.L + 0.5), tx: 0, tz: SIDE[i] * (C.L + 0.5), run: 0, swing: -1, plan: null, wait: 0, face: 0 }));
    this.meter = 0; this.fault = 0; this.queued = null; this.late = false; this.hint = null; this.kmh = 0; this.stats = { aces: 0, perfect: 0, rally: 0 };
    this.phase = 'over';
    if (this.m.over < 0) this.startPoint();
  }
  emit(k, o = {}) { this.events.push({ k, ...o }); if (this.events.length > 40) this.events.shift(); }
  say(text, o = {}) { this.msgs.push({ text, t0: this.t + (o.delay || 0), dur: o.dur || 1.1, big: o.big !== false, color: o.color || null }); }
  srvBox() { const s = server(this.m), S = SIDE[s], ds = deuceSide(this.m); return { s, S, sx: S * (ds ? 0.9 : -0.9), half: -S * (ds ? 1 : -1) }; }

  /* ---------- Poängen ---------- */
  startPoint() {
    const { s, S, sx, half } = this.srvBox(), r = 1 - s;
    const P = this.pl[s], R = this.pl[r];
    P.x = P.tx = sx; P.z = P.tz = S * (C.L + 0.15);
    R.x = R.tx = half * 2.4; R.z = R.tz = -S * (C.L + 0.6);
    P.plan = R.plan = null; P.swing = R.swing = -1;
    Object.assign(this.ball, newBall(sx + 0.25 * S, 1.0, S * (C.L + 0.05)));
    this.phase = 'serve'; this.pt = this.t; this.queued = null; this.hold = null; this.late = false; this.hint = null; this.trail = []; this.rally = 0;
  }
  toss() {
    if (this.phase !== 'serve') return;
    const { s, S } = this.srvBox();
    Object.assign(this.ball, newBall(this.pl[s].x + 0.25 * S, 1.5, S * (C.L + 0.05)));
    this.ball.vy = 5.4; this.ball.toss = true;
    this.phase = 'toss'; this.pt = this.t; this.aiHitAt = 0.5 + (this.rnd() - 0.5) * 0.08 * (3 - this.lvl);
    this.emit('toss');
  }
  serve(q, aim, pw) {
    const { s, S, half } = this.srvBox(), b = this.ball, R = -S, second = this.fault === 1;
    q = clamp(q, 0, 1);
    let speed = 24 + 22 * q * (0.5 + 0.5 * pw), sd = 0.12 + 0.9 * (1 - q) + Math.max(0, speed - 32) / 16 * 0.25, clear = q > 0.55 ? 0.1 : -0.12;
    if (s === 1 || this.auto) {
      const L = this.AL;
      speed = L.serve * (0.9 + 0.2 * this.rnd()); sd = L.err * 0.32; clear = 0.08;
      if (second) { speed *= 0.72; sd *= 0.5; clear = 0.3; }
      aim = (this.rnd() * 2 - 1) * 0.9; pw = 0.7;
    }
    const tx = half * C.W / 2 + aim * 1.85 + gauss(this.rnd) * sd, tz = R * (C.SV - 0.5 - (1 - pw) * 1.6) + gauss(this.rnd) * sd;
    const from = { x: b.x, y: Math.max(2.2, b.y), z: b.z }, v = solve(from, { x: tx, z: tz }, speed, 'serve', clear);
    launch(b, from, v, 'serve', s); b.serve = true; b.half = half;
    this.kmh = Math.round(Math.hypot(v.vx, v.vy, v.vz) * 3.6);
    this.phase = 'rally'; this.pl[s].swing = 0; this.pl[s].stroke = 'serve';
    this.emit('hit', { who: s, kind: 'serve', power: speed / 46, max: s === 0 && q > 0.9 && pw > 0.55 });
    if (s === 0 && !this.auto && q > 0.9 && pw > 0.55) this.say('MAX', { dur: 0.7, color: '#ff5f5f' });
    this.planFor(1 - s);
    this.recover(s, tx);
  }
  // Poängen är slut: vem vann och varför. Sedan nästa poäng efter en paus.
  endPoint(w, why) {
    if (this.phase === 'dead') return;
    const r = award(this.m, w);
    this.phase = 'dead'; this.pt = this.t; this.fault = 0; this.queued = null; this.hint = null;
    const T = { out: 'UTE!', net: 'NÄT', ace: 'ESS!', double: 'DUBBELFEL', winner: w === 0 ? 'SNYGGT!' : null };
    if (why === 'ace' && w === 0) this.stats.aces++;
    if (T[why]) this.say(T[why], { dur: 0.9 });
    const d = T[why] ? 0.85 : 0;
    if (r === 'match') { this.say(w === 0 ? 'DU VANN!' : this.name + ' VANN', { delay: d, dur: 3 }); this.emit('over', { w }); }
    else if (r === 'game') { this.say(this.m.tb ? 'TIEBREAK' : 'GAME', { delay: d, dur: 1.2, color: '#ffd23f' }); }
    else {
      const c = call(this.m);
      this.say(c.deuce ? 'LIKA' : c.adv != null ? (c.adv === 0 ? 'FÖRDEL DU' : 'FÖRDEL ' + this.name) : c.a + '–' + c.b, { delay: d, dur: 1.1, big: false });
      for (const p of [0, 1]) if (matchBall(this.m, p)) this.say('MATCHBOLL', { delay: d + 1.0, dur: 1, color: '#ff5f5f' });
    }
    this.emit('point', { w, why, res: r });
  }
  faultServe(why) {
    if (this.phase === 'dead') return;
    if (this.fault === 1) { this.endPoint(1 - this.ball.by, 'double'); return; }
    this.fault = 1; this.phase = 'dead'; this.pt = this.t; this.refault = true; this.hint = null;
    this.say(why === 'net' ? 'NÄT – FEL' : 'FEL', { dur: 1 });
    this.emit('fault');
  }

  /* ---------- Rörelse: var ska spelaren stå när bollen kommer? ---------- */
  planFor(i) {
    const P = this.pl[i], b = this.ball, pr = predict(b, this.surf);
    if (i === 0) this.hint = pr.first && Math.sign(pr.first.z) === P.side ? pr.first : null;
    P.plan = null;
    if (pr.net) return;
    const L = this.ai(i) ? this.AL : null, speed = L ? L.speed : ME.speed, react = L ? L.react : 0.16;
    if (L && pr.first && !(b.serve ? inBox(pr.first.x, pr.first.z, P.side, b.half) : inCourt(pr.first.x, pr.first.z, P.side)) && this.rnd() < L.letOut) { P.wait = react; P.plan = { leave: true }; P.tx = clamp(pr.first.x * 0.5, -3, 3); return; }
    const volley = Math.abs(P.z) < 6.5;
    let best = null, bestGap = Infinity, early = null;
    for (let k = 0; k < pr.path.length; k++) {
      const s = pr.path[k], prev = pr.path[k - 1];
      if (s.z * P.side < 0.5 || Math.abs(s.z) > C.L + 5.5) continue;
      const down = prev && s.y <= prev.y;
      const ok = s.b === 1 ? s.y > 0.5 && s.y < 1.5 && (down || s.y > 1.1) : volley && s.b === 0 && s.y > 0.5 && s.y < 2.3 && Math.abs(s.z) < 7;
      if (!ok) continue;
      const need = Math.hypot(s.x - P.x, s.z + P.side * 0.25 - P.z) / speed + react;
      if (need <= s.t) { best = s; break; }
      if (!early && s.b === 1) early = s;
      if (need - s.t < bestGap) { bestGap = need - s.t; best = s; }
    }
    if (!best) {   // låg studs (slice, stoppboll): ta bollen nära toppen
      let top = null;
      for (const s of pr.path) if (s.b === 1 && s.z * P.side > 0.5 && s.y > 0.2 && Math.abs(s.z) < C.L + 5.5 && (!top || s.y > top.y)) top = s;
      best = top;
    }
    if (!best) return;
    P.plan = { x: best.x, z: best.z + P.side * 0.25, y: best.y, t: this.t + best.t }; P.wait = react;
  }
  recover(i, tx, deep = true) {
    const P = this.pl[i];
    P.plan = null; P.tx = clamp(tx * 0.28, -1.6, 1.6); P.tz = P.side * (C.L + 0.5);
    if (!this.ai(i) || this.auto) return;
    const Y = this.AL.Y, O = this.pl[1 - i];
    if (Y.net && deep && Math.abs(O.z) > C.L - 1 && this.rnd() < Y.net) { P.tx = clamp(tx * 0.45, -2, 2); P.tz = P.side * (3.0 + this.rnd()); }   // mot nätet
    else P.tz = P.side * (C.L + 0.5 + Y.back);
  }
  ai(i) { return this.auto || i === 1; }

  /* ---------- Slagen ---------- */
  // Du: ett svep (gesture()) som väntar tills bollen är framme. Tidigt svep och rätt plats = bättre slag.
  swipe(g) {
    const h0 = this.hold; this.hold = null;
    if (this.auto) return;
    if (this.phase === 'serve' && server(this.m) === 0) { this.toss(); if (g.kind === 'tap') return; this.queuedServe = g; return; }
    if (this.phase === 'toss' && server(this.m) === 0) { this.hitServe(g); return; }
    if (this.phase !== 'rally' || this.ball.by === 0) return;
    if (this.late) { this.hitMe(g, 0.22, true); return; }
    this.queued = { g, at: this.queued && this.queued.g.kind === g.kind ? this.queued.at : h0 ? h0.at : this.t };   // tajmingen räknas från när svepet började
  }
  // Ett svep som pågår (fingret är kvar): används om bollen kommer innan fingret släpper.
  holding(g) { if (this.auto || this.phase !== 'rally' || this.ball.by === 0) { this.hold = null; return; } this.hold = this.hold ? { g, at: this.hold.at } : { g, at: this.t }; }
  release() { this.hold = null; }
  hitServe(g, auto) {
    const b = this.ball; if (b.y < 1.6) return;
    let q = 1 - Math.min(1, Math.abs(b.vy) / 5.4);
    if (auto) q = Math.min(q, 0.8);   // ett enda svep kastar upp och slår: bra, men aldrig MAX
    this.queuedServe = null; this.serve(g.kind === 'tap' ? q * 0.7 : q, g.aim, g.kind === 'tap' ? 0.4 : g.pw);
  }
  // Var ditt slag kommer att hamna (utan spridning) – för siktmarkeringen medan du sveper.
  aimOf(g) {
    if (!g) return null;
    if ((this.phase === 'serve' || this.phase === 'toss') && server(this.m) === 0) {
      const { half } = this.srvBox(), pw = g.kind === 'tap' ? 0.4 : g.pw, aim = g.kind === 'tap' ? 0 : g.aim;
      return { kind: 'serve', spin: 'serve', x: half * C.W / 2 + aim * 1.85, z: -(C.SV - 0.5 - (1 - pw) * 1.6), pw };
    }
    if (g.kind === 'tap') return { kind: 'tap', spin: 'top', x: 0, z: -(7.0 + 3.9 * 0.3), pw: 0.3 };
    const power = g.kind === 'top' && this.meter >= 1, pw = g.pw;
    const depth = power ? 9.6 + pw * 1.2 : g.kind === 'top' ? 7.0 + 3.9 * pw : g.kind === 'slice' ? 7.6 + 3.4 * pw : g.kind === 'lob' ? 9.2 + 2.2 * pw : 2.2 + 1.6 * pw;
    return { kind: power ? 'power' : g.kind, spin: power ? 'power' : g.kind, x: g.aim * 3.6, z: -depth, pw, curve: g.kind === 'drop' ? 0 : g.curve || 0 };
  }
  // Tajmingen för ringen runt din spelare: sekunder kvar tills bollen är framme, eller null.
  lead() {
    const P = this.pl[0], b = this.ball;
    if (this.auto || this.phase !== 'rally' || b.by !== 1 || !P.plan || !P.plan.t || P.plan.leave) return null;
    return P.plan.t - this.t;
  }
  hitMe(g, q, late, lead = 0.5) {
    const P = this.pl[0], b = this.ball, dist = Math.abs(b.x - P.x), opp = this.pl[1];
    q *= dist < 0.8 ? 1 : dist < ME.reach ? 0.78 : 0.38;
    let kind = g.kind, aim = g.aim, pw = g.pw, spin, speed, depth;
    if (kind === 'tap') { kind = 'top'; aim = 0; pw = 0.3; q *= 0.85; }
    if (late) aim = clamp(aim - Math.sign(b.x - P.x || 1) * 0.5, -1, 1);
    const power = kind === 'top' && this.meter >= 1;
    if (power) { this.meter = 0; spin = 'power'; speed = 33; depth = 9.6 + pw * 1.2; q = Math.max(q, 0.85); }
    else if (kind === 'top') { spin = 'top'; speed = 16 + 12 * pw; depth = 7.0 + 3.9 * pw; }
    else if (kind === 'slice') { spin = 'slice'; speed = 13 + 6 * pw; depth = 7.6 + 3.4 * pw; }
    else if (kind === 'lob') { spin = 'lob'; depth = 9.2 + 2.2 * pw; }
    else { spin = 'drop'; depth = 2.2 + 1.6 * pw; }
    const perfect = q > 0.92;
    const sd = 0.15 + (1 - q) * 1.6 + (power ? 0.25 : 0.75 * pw * pw) + 0.5 * Math.abs(aim) ** 1.5 + 0.15 * Math.abs(g.curve || 0);   // hårt, vasst och skruvat = risk   // hårt och nära linjen = risk
    const tx = aim * 3.6 + gauss(this.rnd) * sd, tz = -(depth + gauss(this.rnd) * sd);
    const from = { x: b.x, y: Math.max(0.3, b.y), z: b.z }, dist2 = Math.hypot(tx - b.x, tz - b.z);
    if (kind === 'lob') speed = dist2 / (1.55 + 0.2 * (opp.z > -7 ? 1 : 0));
    if (kind === 'drop') speed = dist2 / 0.95;
    const ax = kind === 'drop' ? 0 : -(g.curve || 0) * CURVE;   // svepets båge åt höger: bollen går ut åt höger och svänger in
    const v = solve(from, { x: tx, z: tz }, speed, spin, -0.15 + 0.45 * q, ax);
    this.shoot(0, from, v, spin);
    this.meter = power ? 0 : Math.min(1, this.meter + (perfect ? 0.22 : q > 0.6 ? 0.07 : 0));
    const rate = perfect ? 'PERFEKT' : rating(lead, late);
    if (perfect) this.stats.perfect++;
    this.say(rate, { dur: 0.7, big: false, color: { PERFEKT: '#7cf29a', BRA: '#36d6e7', TIDIGT: '#ffd23f', SENT: '#ffb36b' }[rate] });
    this.emit('hit', { who: 0, kind: spin, power: power ? 1 : speed / 30, perfect, rate });
    this.recover(0, tx);
  }
  // Datorn väljer slag efter läget: lobb eller passering när du står vid nätet, ibland stoppboll när du står långt bak.
  hitAI(i) {
    const P = this.pl[i], O = this.pl[1 - i], b = this.ball, L = this.AL, r = this.rnd;
    const dist = Math.abs(b.x - P.x), q = dist < 0.9 ? 1 : 0.6;
    let angle = false, spin = 'top', tx, depth = L.deep[0] + (L.deep[1] - L.deep[0]) * r(), speed = 15 + 4.5 * this.lvl + 6 * r() + L.Y.pace + L.pace;
    const oz = Math.abs(O.z);
    if (oz < 7) {
      if (r() < L.Y.lob) { spin = 'lob'; depth = 9.8 + r() * 1.2; tx = (r() * 2 - 1) * 2.5; }
      else { tx = (O.x > 0 ? -1 : 1) * (2.6 + 0.9 * r()); speed += 3; }
    } else if (oz > C.L + 1.2 && this.lvl >= 1 && r() < 0.18 * L.Y.drop) { spin = 'drop'; depth = 2.3 + r() * 1.5; tx = (r() * 2 - 1) * 2.8; }
    else {
      if (r() < 0.25) { spin = 'slice'; speed -= 3; }
      tx = this.lvl === 0 && r() < 0.5 ? O.x : (r() * 2 - 1) * L.wide;
      if (this.lvl > 0 && r() < 0.07 * this.lvl + (this.auto ? 0.15 : 0)) { tx = (r() < 0.5 ? -1 : 1) * (3.2 + 0.4 * r()); depth = 6.2 + r() * 1.3; speed -= 2; angle = true; }   // kort vinkel
      if (this.lvl > 0 && Math.abs(O.x) > 1.6 && r() < 0.18 + 0.14 * this.lvl) { tx = -Math.sign(O.x) * L.wide; speed += 2; }   // ut ur position: åt andra hållet
    }
    // misstag: grundnivå + press (snabb boll, långt att sträcka sig, kraftslag)
    const inc = Math.hypot(b.vx, b.vz), press = L.press * ((inc > 22 ? (inc - 22) * 0.02 : 0) + (dist > 1.0 ? 0.1 : 0) + (b.spin === 'power' ? 0.3 : 0) + (b.spin === 'drop' ? 0.12 : 0));
    const miss = r() < L.miss + press;
    const sd = L.err * (q < 1 ? 1.5 : 1) * (angle ? 0.5 : 1);
    tx = clamp(tx, -(C.WD - 0.5), C.WD - 0.5);   // siktar med marginal till linjen
    tx += gauss(r) * sd * 0.8; let tz = P.side * -1 * (depth + gauss(r) * sd * 0.6), clear = 0.3 - sd * 0.25;
    if (miss) { const how = r(); if (how < 0.35) { tz = -P.side * (0.5 + r()); clear = -1; spin = 'flat'; speed = 20; } else if (how < 0.7) tz = P.side * -1 * (C.L + 0.4 + r() * 1.8); else tx = Math.sign(tx || 1) * (C.W + 0.3 + r() * 1.4); }
    const from = { x: b.x, y: Math.max(0.3, b.y), z: b.z }, d = Math.hypot(tx - b.x, tz - b.z);
    if (spin === 'lob') speed = d / 1.6; if (spin === 'drop') speed = d / 0.95;
    const v = solve(from, { x: tx, z: tz }, speed, spin, clear);
    this.shoot(i, from, v, spin);
    this.emit('hit', { who: i, kind: spin, power: speed / 30 });
    this.recover(i, tx, spin !== 'drop' && spin !== 'lob' && Math.abs(tz) > 7.5);
  }
  shoot(i, from, v, spin) {
    const P = this.pl[i];
    P.stroke = this.ball.bounces === 0 ? 'volley' : (from.x - P.x) * P.side >= 0 ? 'fh' : 'bh';   // för grafiken
    launch(this.ball, from, v, spin, i);
    P.swing = 0; this.queued = null; this.late = false; this.rally++; this.trail = [];
    if (this.rally > this.stats.rally) this.stats.rally = this.rally;
    this.planFor(1 - i);
  }

  /* ---------- Ett tidssteg ---------- */
  update(dt) {
    this.acc = Math.min(this.acc + dt, 0.25);
    while (this.acc >= DT) { this.acc -= DT; this.tick(); }
    const now = this.t;
    this.msgs = this.msgs.filter((m) => now < m.t0 + m.dur);
  }
  tick() {
    const b = this.ball; this.t += DT;
    for (const P of this.pl) { if (P.swing >= 0) { P.swing += DT; if (P.swing > 0.45) P.swing = -1; } }
    if (this.phase === 'over') return;
    if (this.phase === 'serve') {
      const s = server(this.m);
      if (this.ai(s) && this.t - this.pt > 0.9) this.toss();
      this.move(); return;
    }
    if (this.phase === 'toss') {
      step(b, this.surf);
      const s = server(this.m);
      if (this.ai(s) && this.t - this.pt >= this.aiHitAt) { this.serve(0.9, 0, 0.7); return; }
      if (s === 0 && this.queuedServe && Math.abs(b.vy) < 0.6) { this.hitServe(this.queuedServe, true); return; }
      if (b.vy < 0 && b.y < 1.3) { this.phase = 'serve'; this.pt = this.t - 0.4; this.queuedServe = null; Object.assign(b, newBall(b.x, 1.0, b.z)); if (s === 0) this.say('KASTA IGEN', { dur: 0.8, big: false }); }
      return;
    }
    if (this.phase === 'dead') {
      step(b, this.surf); this.move();
      if (this.t - this.pt > 1.9) {
        if (this.m.over >= 0) this.phase = 'over';
        else { const refault = this.refault; this.refault = false; this.startPoint(); if (refault) this.fault = 1; }
      }
      return;
    }
    // rally
    const ev = step(b, this.surf);
    if (this.trail.length > 14) this.trail.shift();
    this.trail.push([b.x, b.y, b.z]);
    if (ev === 'net') { this.emit('net'); if (b.serve) this.faultServe('net'); else this.endPoint(1 - b.by, 'net'); return; }
    if (ev === 'bounce') {
      this.emit('bounce', { x: b.x, z: b.z, n: b.bounces });
      const side = b.by === 0 ? -1 : 1;
      if (b.bounces === 1) {
        const ok = b.serve ? inBox(b.x, b.z, side, b.half) : inCourt(b.x, b.z, side);
        if (!ok) { if (b.serve) this.faultServe('out'); else this.endPoint(1 - b.by, 'out'); return; }
      } else { this.endPoint(b.by, b.serve ? 'ace' : 'winner'); return; }
    }
    if (Math.abs(b.z) > C.L + 14 || Math.abs(b.x) > 16) { this.endPoint(b.bounces ? b.by : 1 - b.by, b.bounces ? 'winner' : 'out'); return; }
    this.move();
    this.contact();
  }
  // Är bollen inom räckhåll för den som ska slå? Datorn slår direkt, du när ditt svep finns.
  contact() {
    const b = this.ball, i = 1 - b.by; if (i < 0 || i > 1) return;
    const P = this.pl[i];
    if (b.net || b.z * P.side <= 0) return;
    if (P.plan && P.plan.leave) return;
    const volley = b.bounces === 0 && Math.abs(P.z) < 7;
    if (!(b.bounces === 1 || volley) || b.y < 0.12 || b.y > 2.9) return;
    if (P.plan && P.plan.y && b.bounces === 1 && b.vy > 0 && b.y < Math.min(0.6, P.plan.y - 0.1)) return;   // vänta tills bollen har stigit
    const front = (P.z - b.z) * P.side, dx = Math.abs(b.x - P.x);
    if (this.ai(i)) {
      const L = this.AL;
      if (front <= 0.6 && front >= -0.4 && dx <= L.reach) this.hitAI(i);
      return;
    }
    if (front <= 0.6 && front >= -0.4 && dx <= ME.lunge) {
      const q = this.queued || (this.hold && this.hold.g.len >= 30 ? this.hold : null);
      if (q) { this.hold = null; this.hitMe(q.g, timing(this.t - q.at), false, this.t - q.at); }
    } else if (front < -0.4 && front > -1.7 && dx <= ME.lunge) this.late = true;
    else this.late = false;
  }
  move() {
    for (const P of this.pl) {
      P.vx = 0; P.vz = 0;
      let tx = P.tx, tz = P.tz;
      if (P.plan && !P.plan.leave) { if (P.wait > 0) { P.wait -= DT; continue; } tx = P.plan.x; tz = P.plan.z; }
      else if (P.plan && P.plan.leave) { if (P.wait > 0) { P.wait -= DT; continue; } }
      const sp = this.ai(P.i) ? this.AL.speed : ME.speed;
      const dx = tx - P.x, dz = tz - P.z, d = Math.hypot(dx, dz);
      if (d < 0.02) continue;
      const k = Math.min(1, sp * DT / d);
      P.x += dx * k; P.z += dz * k; P.run += k * d; P.face = P.vx = dx * k / DT; P.vz = dz * k / DT;
    }
  }
}
