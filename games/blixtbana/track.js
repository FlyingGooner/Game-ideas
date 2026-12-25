// games/blixtbana/track.js – Blixtbana: banorna och loppet. Ren simulering utan DOM (testas i Node).
// Loppet räknas i banans koordinater: s = sträcka längs banan (m), d = sidled från mitten (m, + = höger).
// Farkosterna gasar själva; föraren styr (−1…1) och boostar (kostar energi). Väggarna tar energi, laddfältet ger tillbaka.
export const CONFIG = {
  laps: 3, hw: 7, edge: 0.9,          // varv, banans halva bredd, avstånd till väggen för farkostens mitt
  vmax: 62, boostV: 1.45, boostT: 1.5, boostCost: 12, boostCd: 0.5, padT: 1.1,
  steer: 44, steerRate: 7, damp: 2.6, centri: 0.33,
  wallLoss: 0.86, wallDmg: 3, recharge: 24, count: 3, cars: 6, ds: 2,
};
// Banorna ritas som slutna kurvor: f(u) → [x, z, y] för u i [0, 1). Polära kurvor korsar aldrig sig själva; Åttan korsar
// sig själv på olika höjd (en bro). pads: boostplattor [andel av varvet, d]; pit: laddfält [från, till] (andel), längs vänsterkanten.
const TAU = Math.PI * 2;
export const TRACKS = [
  // Alla banor går genom staden Neo-Tuna (användarens grafikspec, 0.3.19): dist = distrikt 0 Korpspiran, 1 Kanalkorridoren, 2 Kraftringen, 3 Smedjekärnan, 4 Skuggbasaren.
  { id: 'ring', dist: 0, name: 'Korpspiran', text: 'Neo-Tunas centrum: svart glas, lutande megaskrapor och hologram. Bred och snabb, långa raksträckor för boost.',
    f: (u) => { const a = u * TAU, r = 170 * (1 + 0.16 * Math.sin(3 * a) + 0.08 * Math.cos(2 * a)); return [Math.cos(a) * r * 1.25, Math.sin(a) * r, 4 + 4 * Math.sin(2 * a + 1)]; },
    pads: [[0.12, 0], [0.45, -3], [0.47, 3], [0.78, 0]], pit: [0.94, 0.995], sky: 0, col: '#36d6e7' },
  { id: 'dal', dist: 1, name: 'Kanalkorridoren', text: 'Längs den oljesvarta kanalen: slussar, broar i flera våningar och dimbankar. Upp och ner, snäva kurvor – spara boosten.',
    f: (u) => { const a = u * TAU, r = 180 * (1 + 0.2 * Math.cos(2 * a) + 0.06 * Math.sin(5 * a)); return [Math.cos(a) * r, Math.sin(a) * r * 1.2, 11 + 8 * Math.sin(3 * a) + 2 * Math.cos(a)]; },
    pads: [[0.2, 2], [0.5, -2], [0.83, 0]], pit: [0.9, 0.96], sky: 1, col: '#ff5bd2' },
  { id: 'atta', dist: 2, name: 'Kraftringen', text: 'En åtta över ytterområdet: transformatorer, vindkraftverk och godståg. Banan korsar sig själv på en bro.',
    f: (u) => { const a = u * TAU; return [220 * Math.sin(a), 120 * Math.sin(2 * a), 6 - 6 * Math.cos(a) + 1]; },
    pads: [[0.0, 0], [0.25, 2], [0.5, 0], [0.75, -2]], pit: [0.6, 0.66], sky: 2, col: '#ff3d3d' },
  { id: 'smedja', dist: 3, name: 'Smedjekärnan', text: 'Gamla industriområdet: tegelfabriker i stålburar, skorstenar, kranar och gnistregn. Tekniskt, med backar.',
    f: (u) => { const a = u * TAU, r = 150 * (1 + 0.24 * Math.sin(2 * a + 0.5) + 0.09 * Math.cos(3 * a)); return [Math.cos(a) * r * 1.15, Math.sin(a) * r, 9 + 5 * Math.sin(2 * a) + 3 * Math.cos(3 * a)]; },
    pads: [[0.1, 0], [0.4, 2], [0.7, -2]], pit: [0.86, 0.92], sky: 3, col: '#ffb23d' },
  { id: 'basar', dist: 4, name: 'Skuggbasaren', text: 'Trångt mellan staplade containerbostäder, kabelhärvor och trasiga skyltar. Fyra kurvor i rad – håll linjen.',
    f: (u) => { const a = u * TAU, r = 165 * (1 + 0.14 * Math.cos(4 * a) + 0.1 * Math.sin(a)); return [Math.cos(a) * r, Math.sin(a) * r * 0.95, 8 + 6 * Math.sin(4 * a + 0.7)]; },
    pads: [[0.06, 0], [0.31, -2], [0.56, 2], [0.81, 0]], pit: [0.9, 0.95], sky: 4, col: '#c8ff3d' },
];
// Större och mer omväxlande banor (0.3.25, användaren: "världarna ska vara större, nu är det väldigt repetitivt"):
// kurvorna skalas 1,7 × i sidled och 1,4 × i höjd; hi = höga broar [från, till, höjd] (andel av varvet) där banan lyfter
// över staden, tun = tunnlar [från, till] med ljusringar. Inga broar vid åttans korsning (u ≈ 0 och 0,5).
const SCALE = 1.7, YS = 1.4;
const EXTRA = {
  ring: { hi: [[0.28, 0.42, 22]], tun: [[0.6, 0.7]] },
  dal: { hi: [[0.55, 0.68, 18]], tun: [[0.06, 0.14]] },
  atta: { hi: [[0.15, 0.32, 12]], tun: [[0.62, 0.7]] },
  smedja: { hi: [[0.44, 0.58, 20]], tun: [[0.74, 0.82]] },
  basar: { hi: [[0.17, 0.3, 16]], tun: [[0.6, 0.7]] },
};
for (const t of TRACKS) Object.assign(t, EXTRA[t.id] || {});
// Punkten på banan för u i [0, 1): skalad kurva plus broarna.
export function shape(tr, u) {
  const p = tr.f(u); let y = p[2] * YS;
  for (const [a, b, h] of tr.hi || []) if (u > a && u < b) { const k = Math.sin(Math.PI * (u - a) / (b - a)); y += h * k * k; }
  return [p[0] * SCALE, p[1] * SCALE, y];
}
// Ligger sträckan s (m) i en tunnel / på en hög bro?
export const inTunnel = (T, s) => { const u = (((s / T.L) % 1) + 1) % 1; return (T.tr.tun || []).some(([a, b]) => u > a && u < b); };
export const onBridge = (T, s) => { const u = (((s / T.L) % 1) + 1) % 1; return (T.tr.hi || []).some(([a, b]) => u > a + 0.02 && u < b - 0.02); };
// Bygg banan: jämnt fördelade punkter var ds:e meter, riktning, högervektor, kurvatur (+ = högersväng) och lutning.
export function build(tr) {
  const N0 = 4000, P = []; let L = 0;
  for (let i = 0; i <= N0; i++) { const p = shape(tr, i / N0); if (i) L += Math.hypot(p[0] - P[i - 1][0], p[1] - P[i - 1][1]); P.push(p); }
  const n = Math.round(L / CONFIG.ds), ds = L / n, X = new Float32Array(n), Z = new Float32Array(n), Y = new Float32Array(n), FX = new Float32Array(n), FZ = new Float32Array(n), K = new Float32Array(n);
  let j = 0, acc = 0;
  for (let i = 0; i < n; i++) {
    const want = i * ds;
    while (j < N0 && acc + Math.hypot(P[j + 1][0] - P[j][0], P[j + 1][1] - P[j][1]) < want) { acc += Math.hypot(P[j + 1][0] - P[j][0], P[j + 1][1] - P[j][1]); j++; }
    const seg = Math.hypot(P[j + 1][0] - P[j][0], P[j + 1][1] - P[j][1]) || 1, t = (want - acc) / seg;
    X[i] = P[j][0] + (P[j + 1][0] - P[j][0]) * t; Z[i] = P[j][1] + (P[j + 1][1] - P[j][1]) * t; Y[i] = P[j][2] + (P[j + 1][2] - P[j][2]) * t;
  }
  for (let i = 0; i < n; i++) { const a = (i + 1) % n, b = (i - 1 + n) % n, dx = X[a] - X[b], dz = Z[a] - Z[b], l = Math.hypot(dx, dz) || 1; FX[i] = dx / l; FZ[i] = dz / l; }
  for (let i = 0; i < n; i++) { const a = (i + 1) % n, b = (i - 1 + n) % n; K[i] = (-FZ[i] * (FX[a] - FX[b]) + FX[i] * (FZ[a] - FZ[b])) / (2 * ds); }
  // jämna ut kurvaturen lite (förarna känner av den, inte varje punkt)
  const K2 = new Float32Array(n); for (let i = 0; i < n; i++) { let sum = 0; for (let k = -3; k <= 3; k++) sum += K[(i + k + n) % n]; K2[i] = sum / 7; }
  return { tr, L, n, ds, X, Y, Z, FX, FZ, K: K2 };
}
const wrap = (T, s) => ((s % T.L) + T.L) % T.L;
// Ett ställe på banan: punkt, riktning, höger (−fz, fx), höjd, kurvatur och lutning (stigning per meter).
export function at(T, s) {
  s = wrap(T, s); const f = s / T.ds, i = Math.floor(f) % T.n, j = (i + 1) % T.n, t = f - Math.floor(f);
  const fx = T.FX[i] + (T.FX[j] - T.FX[i]) * t, fz = T.FZ[i] + (T.FZ[j] - T.FZ[i]) * t, l = Math.hypot(fx, fz) || 1;
  return { x: T.X[i] + (T.X[j] - T.X[i]) * t, z: T.Z[i] + (T.Z[j] - T.Z[i]) * t, y: T.Y[i] + (T.Y[j] - T.Y[i]) * t, fx: fx / l, fz: fz / l, rx: -fz / l, rz: fx / l, k: T.K[i] + (T.K[j] - T.K[i]) * t, slope: (T.Y[j] - T.Y[i]) / T.ds };
}
// Var i världen en farkost är (med höjd över banan).
export function pos(T, c) { const p = at(T, c.s); return { x: p.x + p.rx * c.d, y: p.y, z: p.z + p.rz * c.d, p }; }
// Kurvaturen i snitt framför (för datorförarna)
function ahead(T, s, a, b) { let k = 0, n = 0; for (let x = a; x <= b; x += 4) { k += at(T, s + x).k; n++; } return k / n; }

let rnd = Math.random;
function seeded(seed) { let r = seed >>> 0 || 1; return () => { r ^= r << 13; r >>>= 0; r ^= r >> 17; r ^= r << 5; r >>>= 0; return r / 4294967296; }; }
export const NAMES = ['Du', 'Glimt', 'Rost', 'Kvasar', 'Nova', 'Spik'];
export const COLORS = ['#36d6e7', '#ff5b4a', '#ffd23f', '#9b6bff', '#5bff9b', '#ff8ad8'];
// Ett nytt lopp. o: { track (index), seed, level (0–5: datorförarnas skicklighet), ai: [true, …] (spelaren = bil 0) }
export function create(o = {}) {
  const ti = Math.max(0, Math.min(TRACKS.length - 1, o.track | 0)), lv = Math.max(0, Math.min(5, o.level | 0));
  rnd = seeded(o.seed || 1);
  const cars = [];
  for (let i = 0; i < CONFIG.cars; i++) {
    const row = Math.floor(i / 2), side = i % 2 ? 1 : -1;
    cars.push({ id: i, name: NAMES[i], col: COLORS[i], s: -8 - row * 9 - (CONFIG.cars - 1 - i) * 0 + 0, d: side * 2.6, v: 0, vd: 0, steer: 0, want: 0, boostT: 0, cd: 0, energy: 100,
      lap: 0, done: false, out: false, time: 0, place: 0, ai: i ? true : !!(o.ai && o.ai[0]), skill: i ? 0.9 + lv * 0.018 + (i / CONFIG.cars) * 0.05 : 1, lane: (rnd() - 0.5) * 3, wall: 0 });
  }
  // spelaren startar längst bak (som i ett riktigt lopp), datorförarna framför i ordning
  cars.sort((a, b) => a.id - b.id); cars.forEach((c, i) => { const slot = CONFIG.cars - 1 - i; c.s = -6 - Math.floor(slot / 2) * 9; c.d = (slot % 2 ? 1 : -1) * 2.6; });
  return { track: ti, t: 0, cars, events: [], input: { steer: 0, boost: false }, finished: 0, seed: o.seed || 1, level: lv };
}
const TR = [];
export function trackOf(r) { return TR[r.track] || (TR[r.track] = build(TRACKS[r.track])); }
export const progress = (T, c) => c.lap * T.L + c.s + (c.done ? 1e6 - c.place * 1e3 : 0) - (c.out ? 2e6 : 0);
export function standings(r) { const T = trackOf(r); return r.cars.slice().sort((a, b) => progress(T, b) - progress(T, a)); }
export function placeOf(r, c) { return standings(r).indexOf(c) + 1; }

function boost(r, c) {
  if (c.cd > 0 || c.energy <= CONFIG.boostCost + 4 || c.out) return false;
  c.boostT = Math.max(c.boostT, CONFIG.boostT); c.energy -= CONFIG.boostCost; c.cd = CONFIG.boostT + CONFIG.boostCd; r.events.push({ k: 'boost', id: c.id });
  return true;
}
export const tryBoost = boost;
function drive(r, T, c, dt) {   // datorförare (och autopilot för spelaren efter mål)
  const k = ahead(T, c.s, 10 + c.v * 0.2, 40 + c.v * 0.5), hw = CONFIG.hw - CONFIG.edge;
  let target = Math.max(-1, Math.min(1, k * 260)) * hw * 0.6 + c.lane;
  for (const o of r.cars) {   // kör om: väj för den som är strax framför
    if (o === c || o.out) continue; const ds = wrap(T, o.s - c.s);
    if (ds < 14 && ds > 0 && Math.abs(o.d - c.d) < 2.2) target = o.d + (o.d > c.d || o.d > hw - 2 ? -2.8 : 2.8) * (o.d > hw - 2 ? 1 : 1);
  }
  target = Math.max(-hw + 0.4, Math.min(hw - 0.4, target));
  const ff = c.v * c.v * at(T, c.s).k * CONFIG.centri / CONFIG.steer;   // håll emot kurvan
  c.want = Math.max(-1, Math.min(1, ff + (target - c.d) * 0.3 - c.vd * 0.22));
  if (c.energy > 50 && Math.abs(k) < 0.0035 && rnd() < dt * 0.25) boost(r, c);
}
export function step(r, dt) {
  const T = trackOf(r), C = CONFIG, hw = C.hw - C.edge;
  r.t += dt;
  if (r.t < C.count) return;
  const lead = standings(r)[0], me = r.cars[0];
  for (const c of r.cars) {
    if (c.out) continue;
    if (c.ai || c.done) drive(r, T, c, dt);
    else { c.want = r.input.steer; if (r.input.boost) { boost(r, c); r.input.boost = false; } }
    c.steer += Math.max(-C.steerRate * dt, Math.min(C.steerRate * dt, c.want - c.steer));
    // datorförarna: lite gummiband så att loppet håller ihop (aldrig mer än några procent)
    let sk = c.skill; if (c.id && !me.done) { const gap = progress(T, me) - progress(T, c); sk *= 1 + Math.max(-0.04, Math.min(0.05, gap / 2000)); }
    const p = at(T, c.s), target = C.vmax * sk * (c.boostT > 0 ? C.boostV : 1) * (1 - Math.max(-0.08, Math.min(0.08, p.slope * 1.5)));
    c.v += (target - c.v) * (c.v < target ? (c.boostT > 0 ? 2.2 : 0.55) : 1.2) * dt;
    c.vd += (c.steer * C.steer - c.v * c.v * p.k * C.centri) * dt; c.vd *= Math.exp(-C.damp * dt); c.d += c.vd * dt;
    c.wall -= dt;
    if (Math.abs(c.d) > hw) {
      const sg = Math.sign(c.d); c.d = sg * hw;
      if (Math.sign(c.vd) === sg) { const imp = Math.abs(c.vd); c.vd = -c.vd * 0.35; if (imp > 1.5 && c.wall <= 0) { c.v *= C.wallLoss; c.energy -= C.wallDmg + imp * 0.6; c.wall = 0.25; r.events.push({ k: 'wall', id: c.id, side: sg, imp }); } else c.energy -= imp * 0.05; }
    }
    const s0 = c.s; c.s += c.v * dt;
    for (const [f, d] of T.tr.pads) { const ps = f * T.L; if (crossed(T, s0, c.s, ps) && Math.abs(c.d - d) < 2) { c.boostT = Math.max(c.boostT, C.padT); r.events.push({ k: 'pad', id: c.id }); } }
    const [p0, p1] = T.tr.pit, sw = wrap(T, c.s) / T.L;
    if (sw > p0 && sw < p1 && c.d < -hw + 2.6) { if (c.energy < 100) { c.energy = Math.min(100, c.energy + C.recharge * dt); c.charging = true; } } else c.charging = false;
    if (c.s >= T.L) { c.s -= T.L; c.lap++; if (!c.done) { r.events.push({ k: 'lap', id: c.id, lap: c.lap }); if (c.lap >= C.laps) { c.done = true; c.time = r.t - C.count; c.place = ++r.finished; r.events.push({ k: 'finish', id: c.id, place: c.place }); } } }
    c.boostT -= dt; c.cd -= dt; c.bumpT = (c.bumpT || 0) - dt;
    if (c.energy <= 0) { c.energy = 0; c.out = true; c.v = 0; r.events.push({ k: 'out', id: c.id }); }
  }
  // farkosterna stöter i varandra
  for (let i = 0; i < r.cars.length; i++) for (let j = i + 1; j < r.cars.length; j++) {
    const a = r.cars[i], b = r.cars[j]; if (a.out || b.out) continue;
    let ds = wrap(T, b.s - a.s); if (ds > T.L / 2) ds -= T.L;
    const dd = b.d - a.d;
    if (Math.abs(ds) < 3.4 && Math.abs(dd) < 1.8) {
      const push = (1.8 - Math.abs(dd)) / 2 * (dd >= 0 ? 1 : -1); a.d -= push; b.d += push;
      const vd = (a.vd - b.vd) * 0.5; a.vd -= vd + push * 3; b.vd += vd + push * 3;
      const back = ds > 0 ? a : b, front = ds > 0 ? b : a; if (Math.abs(dd) < 1.2 && back.v > front.v) { const dv = back.v - front.v; back.v -= dv * 0.6; front.v += dv * 0.3; }
      if (!(a.bumpT > 0) && !(b.bumpT > 0)) { a.energy -= 1.5; b.energy -= 1.5; a.bumpT = b.bumpT = 0.6; r.events.push({ k: 'bump', a: a.id, b: b.id, s: (a.s + b.s) / 2, d: (a.d + b.d) / 2 }); }
    }
  }
}
function crossed(T, s0, s1, ps) { for (const o of [0, T.L, -T.L]) { const p = ps + o; if (s0 < p && s1 >= p) return true; } return false; }
// Spara och läsa ett lopp (gi.match): bara siffror och sanningsvärden, granskas vid läsning.
export function snapshot(r) { return { track: r.track, t: r.t, seed: r.seed, level: r.level, finished: r.finished, cars: r.cars.map((c) => ({ ...c })) }; }
export function restore(o) {
  if (!o || typeof o !== 'object' || !Array.isArray(o.cars) || o.cars.length !== CONFIG.cars) return null;
  const r = create({ track: o.track, seed: o.seed, level: o.level }), num = (x, a, b, d) => (typeof x === 'number' && isFinite(x) ? Math.max(a, Math.min(b, x)) : d);
  const T = trackOf(r);
  r.t = num(o.t, 0, 3600, 0); r.finished = num(o.finished, 0, CONFIG.cars, 0) | 0;
  r.cars.forEach((c, i) => { const x = o.cars[i] || {};
    Object.assign(c, { s: num(x.s, -100, T.L, c.s), d: num(x.d, -CONFIG.hw, CONFIG.hw, 0), v: num(x.v, 0, 200, 0), vd: num(x.vd, -50, 50, 0), steer: num(x.steer, -1, 1, 0), boostT: num(x.boostT, -9, 9, 0), cd: num(x.cd, -9, 9, 0),
      energy: num(x.energy, 0, 100, 100), lap: num(x.lap, 0, CONFIG.laps + 5, 0) | 0, done: x.done === true, out: x.out === true, time: num(x.time, 0, 3600, 0), place: num(x.place, 0, CONFIG.cars, 0) | 0 }); });
  return r;
}
