// games/tennis/physics.js – Matchboll: banan, bollens fysik, slag som når ett mål, förutsägelse och poängräkning.
// Ingen DOM; testas i Node (tools/tests/tennis.node.mjs). Koordinater i meter: x åt sidan, y uppåt, z längs banan
// (nätet vid z = 0, du på z > 0, datorn på z < 0). Ingen luftmotstånd, så slagen kan räknas fram exakt och
// förutsägelsen blir samma som det som sedan händer.
export const C = { L: 11.885, W: 4.115, WD: 5.485, SV: 6.4, NET: 0.914, NETP: 1.07, R: 0.04, LINE: 0.05 };
export const SURF = {
  hard: { e: 0.74, f: 0.82 },    // medelsnabb, förutsägbar
  clay: { e: 0.8, f: 0.7 },      // långsam, hög studs
  grass: { e: 0.6, f: 0.9 },     // snabb, låg studs
};
// Skruv: hur mycket tyngdkraften förstärks i luften (överskruv faller fortare, slice svävar) och vad studsen gör.
export const SPIN = {
  top: { g: 1.55, e: 1.06, f: 0.08 },
  flat: { g: 1, e: 1, f: 0 },
  slice: { g: 0.7, e: 0.8, f: -0.12 },
  lob: { g: 1.15, e: 1, f: -0.04 },
  drop: { g: 0.85, e: 0.62, f: -0.32 },
  power: { g: 1.2, e: 1, f: 0.05 },
  serve: { g: 1.2, e: 1, f: 0.02 },
};
const GRAV = 9.81;
export const DT = 1 / 120;

export const netH = (x) => C.NET + (C.NETP - C.NET) * Math.min(1, Math.abs(x) / C.WD);
const tol = C.LINE / 2;
// side: +1 din halva (z > 0), -1 datorns. Linjerna räknas som inne.
export const inCourt = (x, z, side) => Math.abs(x) <= C.W + tol && z * side >= -tol && z * side <= C.L + tol;
// Serverutan: half = +1 rutan med x > 0, -1 rutan med x < 0.
export const inBox = (x, z, side, half) => x * half >= -tol && x * half <= C.W + tol && z * side >= -tol && z * side <= C.SV + tol;

export function newBall(x = 0, y = 1, z = 0) { return { x, y, z, vx: 0, vy: 0, vz: 0, ax: 0, spin: 'flat', gm: 1, by: -1, bounces: 0, net: false, serve: false }; }
export const cloneBall = (b) => ({ ...b });

// Ett tidssteg. Returnerar 'net', 'bounce' eller null.
export function step(b, surf, dt = DT) {
  const pz = b.z;
  b.vy -= GRAV * b.gm * dt;
  if (b.ax && !b.bounces && !b.net) b.vx += b.ax * dt;   // sidoskruv: bollen svänger i luften fram till studsen
  b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
  if (!b.net && pz !== 0 && Math.sign(pz) !== Math.sign(b.z) && Math.abs(b.x) < C.WD + 0.9) {
    if (b.y < netH(b.x) + C.R) {   // i nätet: bollen faller ner på samma sida
      b.net = true; b.z = Math.sign(pz) * 0.06; b.vz = -b.vz * 0.12; b.vx *= 0.3; b.vy = Math.min(b.vy, 0) * 0.3;
      return 'net';
    }
  }
  if (b.y <= C.R && b.vy < 0) {
    const s = SURF[surf] || SURF.hard, k = SPIN[b.spin] || SPIN.flat;
    b.y = C.R; b.vy = -b.vy * s.e * k.e;
    const f = Math.max(0.3, Math.min(0.98, s.f + k.f)); b.vx *= f; b.vz *= f;
    b.gm = 1 + (b.gm - 1) * 0.3; b.bounces++;
    if (b.vy < 0.4) b.vy = 0;
    return 'bounce';
  }
  return null;
}

// Bollens väg framåt: punkter var 1/60 s (t, x, y, z, b = antal studsar), och första studsen.
export function predict(b0, surf, T = 3.2) {
  const b = cloneBall(b0), out = [];
  let t = 0, first = null, net = false;
  for (let i = 0; t < T; i++) {
    const ev = step(b, surf); t += DT;
    if (ev === 'net') net = true;
    if (ev === 'bounce' && !first) first = { x: b.x, z: b.z, t };
    if (i % 2) out.push({ t, x: b.x, y: b.y, z: b.z, b: b.bounces });
    if (b.bounces >= 2) break;
  }
  return { path: out, first, net };
}

// Ett slag från punkten from till marken vid to med fart (m/s längs marken). Höjer bågen tills bollen går minst
// clear över nätet (clear < 0: kan gå i nätet). ax: sidoskruv (m/s², bollen svänger men landar ändå vid to).
// Returnerar hastigheten.
export function solve(from, to, speed, spin, clear = 0.25, ax = 0) {
  const g = GRAV * ((SPIN[spin] || SPIN.flat).g), dx = to.x - from.x, dz = to.z - from.z, d = Math.max(0.5, Math.hypot(dx, dz));
  let t = d / Math.max(3, speed), v = null;
  for (let i = 0; i < 60; i++) {
    const vx = (dx - 0.5 * ax * t * t) / t, vz = dz / t, vy = (C.R - from.y + 0.5 * g * t * t) / t;
    v = { vx, vy, vz, t, ax };
    if (Math.sign(from.z) === Math.sign(to.z) || vz === 0) return v;
    const s = -from.z / vz, y = from.y + vy * s - 0.5 * g * s * s, x = from.x + vx * s + 0.5 * ax * s * s;
    if (y >= netH(x) + clear) return v;
    t *= 1.05;
  }
  return v;
}
export function launch(b, from, v, spin, by) {
  Object.assign(b, { x: from.x, y: from.y, z: from.z, vx: v.vx, vy: v.vy, vz: v.vz, ax: v.ax || 0, spin, gm: (SPIN[spin] || SPIN.flat).g, by, bounces: 0, net: false, serve: false });
}

/* ---------- Poäng: game, ett set med tiebreak. Spelare 0 = du, 1 = datorn ---------- */
export function newScore(len = 4, srv = 0) { return { len, g: [0, 0], p: [0, 0], tb: false, tbs: srv, srv, over: -1 }; }
export const server = (m) => (m.tb ? (m.tbs + Math.floor((m.p[0] + m.p[1] + 1) / 2)) % 2 : m.srv);
export const deuceSide = (m) => (m.p[0] + m.p[1]) % 2 === 0;
// Ger poängen till w. Returnerar 'point', 'game' eller 'match'.
export function award(m, w) {
  const o = 1 - w;
  m.p[w]++;
  if (m.tb) {
    if (m.p[w] >= 7 && m.p[w] - m.p[o] >= 2) { m.g[w]++; m.over = w; return 'match'; }
    return 'point';
  }
  if (m.p[w] >= 4 && m.p[w] - m.p[o] >= 2) {
    m.g[w]++; m.p = [0, 0]; m.srv = 1 - m.srv;
    if (m.g[w] >= m.len && m.g[w] - m.g[o] >= 2) { m.over = w; return 'match'; }
    if (m.g[0] === m.len && m.g[1] === m.len) { m.tb = true; m.tbs = m.srv; }
    return 'game';
  }
  return 'point';
}
const cloneScore = (m) => ({ ...m, g: m.g.slice(), p: m.p.slice() });
export const matchBall = (m, w) => m.over < 0 && award(cloneScore(m), w) === 'match';
const NAMES = ['0', '15', '30', '40'];
// Ställningen i gamet: { a, b } (text för varje spelare), { deuce: true } eller { adv: w }.
export function call(m) {
  const [a, b] = m.p;
  if (m.tb) return { a: String(a), b: String(b) };
  if (a >= 3 && b >= 3) return a === b ? { deuce: true } : { adv: a > b ? 0 : 1 };
  return { a: NAMES[a], b: NAMES[b] };
}
