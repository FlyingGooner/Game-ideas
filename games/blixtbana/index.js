// games/blixtbana/index.js – Blixtbana: eget racingspel i hög fart med svävare genom cyberpunkstäder.
// Farkosten gasar själv; håll på vänster eller höger halva av skärmen för att styra, båda samtidigt = boost.
// Loppet (fysik, datorförare, varv) finns i track.js, 3D-motorn i games/engine.js.
import { Mesh, model, toScreen, SPR, TEX, spriteMesh, hex, rng, stage, look, lights as setLights, skyDome, rainMesh, drawRain, beamMesh, drawBeams, trailPush, drawTrail, stepParts, drawParts } from '../kit.js';   // mallen ovanpå motorn
import * as B from './track.js';
import { LOOK, blocked, building, dress } from './city.js';
import { el, rotated } from '../../ui.js';


let R = null, M = null;
const WORLD = [];   // banans stad byggs första gången banan visas och sparas
const ST = stage((r) => models(r));
function ensure(canvas) { const ok = ST.ensure(canvas); R = ST.R; M = ST.M; return ok; }
// Farkoster (en per färg), sprites, ljuspöl och regn – delas av alla banor.
function car(col) {
  const m = new Mesh(), dark = '#1a1c24', glass = '#0e1a2a';
  m.with(TEX.metal, () => {
    m.box(0, 0.22, -0.2, 1.5, 0.34, 2.3, col, col, 0.86);   // kropp
    m.box(0, 0.22, 1.25, 1.1, 0.26, 1.1, col, col, 0.35);   // spetsig nos
    m.box(-0.95, 0.16, -0.55, 0.5, 0.42, 1.9, dark, col);    // motorkapslar
    m.box(0.95, 0.16, -0.55, 0.5, 0.42, 1.9, dark, col);
  });
  m.box(0, 0.54, 0.15, 0.62, 0.3, 1.0, glass, '#2a5a8a', 0.6);   // cockpit
  for (const x of [-0.95, 0.95]) { m.box(x, 0.58, -1.2, 0.07, 0.55, 0.5, col); m.box(x, 0.18, -1.52, 0.36, 0.3, 0.06, '#ffffff'); }   // fenor och munstycken
  m.box(0, 0.4, -1.25, 1.2, 0.06, 0.35, dark);   // vinge
  // detaljer (0.3.29): kilformad nos med splitter, luftintag, sidokjolar, livrérand, cockpitram, backspeglar, kylflänsar, nummerskylt
  const lite = mixHex(col, '#ffffff', 0.35);
  m.with(TEX.metal, () => { m.box(0, 0.12, 1.85, 1.0, 0.1, 0.5, col, col, 0.4); m.box(0, 0.06, 1.95, 1.5, 0.04, 0.5, dark); });   // nosspets och splitter
  for (const x of [-1, 1]) {
    m.box(x * 0.58, 0.36, 0.75, 0.3, 0.14, 0.4, dark); m.box(x * 0.58, 0.38, 0.95, 0.24, 0.08, 0.02, '#05070c');   // luftintag
    m.box(x * 0.78, 0.06, -0.2, 0.06, 0.14, 2.1, dark);   // sidokjol
    m.box(x * 0.4, 0.4, -0.2, 0.14, 0.02, 2.3, lite);   // livrérand
    m.box(x * 1.21, 0.2, -0.55, 0.02, 0.2, 1.5, lite);   // rand på kapseln
    for (let k = 0; k < 4; k++) m.box(x * 0.95, 0.4, -1.1 + k * 0.18, 0.4, 0.05, 0.06, '#3a3c44');   // kylflänsar
    m.box(x * 0.38, 0.6, 0.55, 0.12, 0.06, 0.08, dark);   // backspegel
    m.box(x * 0.6, 0.42, 1.65, 0.3, 0.04, 0.25, col, col, 0.6);   // canard
  }
  m.box(0, 0.69, 0.15, 0.66, 0.03, 1.04, dark).box(0, 0.54, 0.66, 0.66, 0.3, 0.03, dark);   // cockpitram
  m.box(0, 0.44, -1.25, 1.24, 0.02, 0.2, lite).box(0, 0.24, -1.55, 0.6, 0.12, 0.04, '#e8e8e8');   // vingkant, nummerskylt
  return m;
}
// Lysande delar på farkosten (ritas utan ljus): strålkastare, baklyktor, neonlist under (färgas per bil)
function carLamps() { const m = new Mesh(); for (const x of [-1, 1]) { m.box(x * 0.45, 0.24, 1.74, 0.26, 0.06, 0.04, '#f4f8ff'); m.box(x * 0.45, 0.32, -1.32, 0.3, 0.05, 0.04, '#ff2a3a'); } return m.box(0, 0.32, -1.32, 0.3, 0.05, 0.04, '#ff2a3a'); }
function carNeon() { const m = new Mesh(); for (const x of [-1, 1]) m.box(x * 0.8, 0.02, -0.2, 0.05, 0.04, 2.0, '#ffffff'); return m.box(0, 0.02, 1.4, 1.0, 0.04, 0.05, '#ffffff'); }
function mixHex(a, b, k) { const p = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)); const A = p(a), Bc = p(b); return '#' + A.map((v, i) => Math.round(v + (Bc[i] - v) * k).toString(16).padStart(2, '0')).join(''); }
function models(R) {
  const rain = rainMesh({ seed: 9 });
  return { cars: B.COLORS.map((c) => R.upload(car(c))), lamps: R.upload(carLamps()), neon: R.upload(carNeon()), spr: R.upload(spriteMesh()), pool: R.upload(new Mesh().disc(0, 0.05, 0, 1, '#ffffff', 14)), rain: R.upload(rain),
    spark: R.upload(new Mesh().box(0, -0.5, 0, 1, 1, 1, '#ffffff')),
    blade: R.upload((() => { const m = new Mesh(); m.box(-0.6, -0.6, -0.6, 1.2, 1.2, 1.2, '#d8dce4'); for (let k = 0; k < 3; k++) { const a = k / 3 * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a); m.quad([0, c * 0.4 - sn * 0.5, sn * 0.4 + c * 0.5], [0, c * 0.4 + sn * 0.5, sn * 0.4 - c * 0.5], [0, c * 22, sn * 22], [0, c * 22, sn * 22], '#e8ecf4'); m.quad([0, c * 0.4 + sn * 0.5, sn * 0.4 - c * 0.5], [0, c * 0.4 - sn * 0.5, sn * 0.4 + c * 0.5], [0, c * 22, sn * 22], [0, c * 22, sn * 22], '#c8ccd4'); } return m; })()),
    cone: R.upload(beamMesh()),
    drone: R.upload(new Mesh().box(0, 0, 0, 0.9, 0.25, 0.9, '#1a1c22').box(-0.7, 0.1, -0.7, 0.4, 0.06, 0.4, '#3a3c44').box(0.7, 0.1, 0.7, 0.4, 0.06, 0.4, '#3a3c44')),
    train: R.upload((() => { const m = new Mesh(); for (let k = 0; k < 24; k++) m.with(TEX.metal, () => m.box(k * 9, 0, 0, 8.4, 3.2, 2.8, ['#5a2a22', '#2a3a4a', '#4a4a4a', '#6a5a2a'][k % 4], '#2a2a2a')); m.box(-4, 0, 0, 3, 3.6, 3, '#c83a2a'); return m; })()),
    ship: R.upload((() => { const m = new Mesh(); m.cyl(0, 0, 0, 7, 50, '#2a2c34', 12, 7); m.box(-2, -3, 18, 4, 3, 10, '#1a1c22'); return m; })()) };
}
// Staden och banan: väg med räfflade kanter i neon, energiväggar, pelare, boostplattor, laddfält, startlinje,
// skyskrapor tätt längs banan med neonfönster, skyltar och hologram, och en himmel med megatorn.
function world(R, ti) {
  const tr = B.TRACKS[ti], T = B.build(tr), dist = tr.dist | 0, L = LOOK[dist], C = B.CONFIG, hw = C.hw, r = rng(31 + ti);
  const g = new Mesh(), lights = new Mesh(), wall = new Mesh(), pads = new Mesh(), pit = new Mesh(), holo = new Mesh(), sky = new Mesh(), skyL = new Mesh();
  const m = { g, lights, holo, flick: new Mesh(), buoys: new Mesh(), crowd: new Mesh(), water: new Mesh(), fogM: new Mesh(),
    elev: [], pads: [], smoke: [], gantry: [], cams: [], flashes: [], drones: [], turb: [], arcs: [], train: [], sparks: [], ships: [], search: [], landmark: null };
  const P = (s, d, dy = 0) => { const p = B.at(T, s); return [p.x + p.rx * d, p.y + dy, p.z + p.rz * d]; };
  const [n0, n1, n2] = L.neon;
  // vägen, kanterna och väggarna i bitar om ds meter
  for (let i = 0; i < T.n; i++) {
    const s0 = i * T.ds, s1 = (i + 1) * T.ds;
    g.with(TEX.asphalt, () => g.quad(P(s0, hw), P(s1, hw), P(s1, -hw), P(s0, -hw), '#2a2c36'));   // matt, mörk banyta (kontrast mot staden)
    for (const sg of [1, -1]) {
      g.quad(P(s0, sg * hw, 0), P(s0, sg * hw, -0.8), P(s1, sg * hw, -0.8), P(s1, sg * hw, 0), '#1c1d26');   // kant ner (syns utifrån)
      g.quad(P(s1, sg * hw, 0), P(s1, sg * hw, -0.8), P(s0, sg * hw, -0.8), P(s0, sg * hw, 0), '#1c1d26');
      const on = Math.floor(i / 3) % 2, c = on ? (sg > 0 ? n0 : n1) : '#d8dce8';   // räfflad kant: neon och vitt
      const a = sg > 0 ? [P(s0, hw, 0.03), P(s1, hw, 0.03), P(s1, hw - 0.5, 0.03), P(s0, hw - 0.5, 0.03)] : [P(s0, -hw + 0.5, 0.03), P(s1, -hw + 0.5, 0.03), P(s1, -hw, 0.03), P(s0, -hw, 0.03)];
      lights.quad(...a, c);
      const w0 = P(s0, sg * (hw + 0.2)), w1 = P(s1, sg * (hw + 0.2)), up = (p) => [p[0], p[1] + 1.3, p[2]];
      wall.quad(w0, w1, up(w1), up(w0), sg > 0 ? n0 : n1); wall.quad(w1, w0, up(w0), up(w1), sg > 0 ? n0 : n1);
    }
    if (i % 6 < 3) lights.quad(P(s0, 0.12, 0.02), P(s1, 0.12, 0.02), P(s1, -0.12, 0.02), P(s0, -0.12, 0.02), '#8a8fa8');   // streckad mittlinje
    if (i % 6 === 0) for (const sg of [1, -1]) { const p = P(s0, sg * (hw + 0.2)); g.box(p[0], p[1] - 0.8, p[2], 0.3, 2.3, 0.3, '#2a2c38'); lights.box(p[0], p[1] + 1.5, p[2], 0.34, 0.12, 0.34, sg > 0 ? n0 : n1); }   // stolpar
    const p = B.at(T, s0);
    if (i % 10 === 0 && p.y > 1.2) g.with(TEX.concrete, () => g.box(p.x, -0.5, p.z, 1.6, p.y - 0.3, 1.6, '#4a4c58'));   // pelare under vägen
  }
  // startlinje (rutig) och boostplattor (pilar, pulserar) och laddfältet (längs vänsterkanten)
  for (let k = 0; k < 14; k++) for (let j = 0; j < 2; j++) { const d0 = -hw + k, s = j * 1; g.quad(P(s, d0 + 1, 0.04), P(s + 1, d0 + 1, 0.04), P(s + 1, d0, 0.04), P(s, d0, 0.04), (k + j) % 2 ? '#f0f0f0' : '#111111'); }
  for (const [f, d] of tr.pads) for (let k = 0; k < 3; k++) {
    const s = f * T.L - 3 + k * 1.6;
    pads.quad(P(s, d + 1.8, 0.05), P(s + 0.6, d + 1.8, 0.05), P(s + 1.6, d, 0.05), P(s + 1.0, d, 0.05), '#ffd23f');
    pads.quad(P(s + 1.0, d, 0.05), P(s + 1.6, d, 0.05), P(s + 0.6, d - 1.8, 0.05), P(s, d - 1.8, 0.05), '#ffd23f');
  }
  for (let s = tr.pit[0] * T.L; s < tr.pit[1] * T.L; s += 2) pit.quad(P(s, -hw + 2.6, 0.04), P(s + 1.6, -hw + 2.6, 0.04), P(s + 1.6, -hw + 0.4, 0.04), P(s, -hw + 0.4, 0.04), '#5bff9b');
  // marken: mörka gator med ett rutnät av gatljus
  g.quad([-720, -0.6, -720], [-720, -0.6, 720], [720, -0.6, 720], [720, -0.6, -720], L.ground);
  for (let x = -680; x <= 680; x += 40) { const c = x % 120 === 0 ? '#3a3050' : '#2a2238', ww = x % 120 === 0 ? 0.4 : 0.15; lights.quad([x - ww, -0.55, -680], [x - ww, -0.55, 680], [x + ww, -0.55, 680], [x + ww, -0.55, -680], c); lights.quad([-680, -0.55, x + ww], [680, -0.55, x + ww], [680, -0.55, x - ww], [-680, -0.55, x - ww], c); }
  m.streets = []; for (let x = -600; x <= 600; x += 120) m.streets.push([0, x], [1, x]);   // huvudgator med bilar (ritas i drawCity)
  // skyskrapor längs banan: håll avstånd till vägen (alla delar av banan), täta och höga närmast
  const grid = new Map(), cell = 20, key = (x, z) => `${Math.floor(x / cell)},${Math.floor(z / cell)}`;
  for (let i = 0; i < T.n; i++) { const k = key(T.X[i], T.Z[i]); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i); }
  const clear = (x, z, rad) => { for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const i of grid.get(`${Math.floor(x / cell) + a},${Math.floor(z / cell) + b}`) || []) if (Math.hypot(T.X[i] - x, T.Z[i] - z) < rad) return false; return true; };
  const blds = [];
  for (let s = 0; s < T.L; s += R.detail >= 3 ? 9 : 11) for (const sg of [1, -1]) {
    if (r() < 0.25 || (B.onBridge(T, s) && r() < 0.8) || B.inTunnel(T, s)) continue;   // utsikt från broarna, inga hus vid tunnlarna
    const w = 7 + r() * 9, dd = hw + 5 + w / 2 + r() * 10, p = B.at(T, s), x = p.x + p.rx * sg * dd, z = p.z + p.rz * sg * dd;
    if (blocked(dist, x, z, w) || !clear(x, z, w * 0.75 + hw + 3) || blds.some((b) => Math.abs(b.x - x) < (b.w + w) / 2 + 1 && Math.abs(b.z - z) < (b.w + w) / 2 + 1)) continue;
    blds.push({ x, z, w, h: 18 + r() * r() * 90 + p.y, face: Math.atan2(-p.rx * sg, -p.rz * sg) });
  }
  const far = 140 + 70 * Math.max(0, R.detail);   // fler hus längre bort på högre nivåer (tätare stad)
  for (let i = 0; i < far; i++) {   // fler längre bort (stadens djup)
    const x = (r() - 0.5) * 1250, z = (r() - 0.5) * 1250, w = 10 + r() * 16;
    if (!blocked(dist, x, z, w) && clear(x, z, w + hw + 12) && !blds.some((b) => Math.abs(b.x - x) < (b.w + w) / 2 && Math.abs(b.z - z) < (b.w + w) / 2)) blds.push({ x, z, w, h: 30 + r() * 110 });
  }
  for (const b of blds) building(dist, m, b, r, L);
  // Tunnlar (0.3.25): betongvalv var 4:e meter med ljusringar i distriktets neon, väggar med paneler
  for (let s = 0; s < T.L; s += 4) {
    if (!B.inTunnel(T, s)) continue;
    const k = Math.floor(s / 4), a = P(s, hw + 1.2), b = P(s, -hw - 1.2), c = P(s + 4, -hw - 1.2), d = P(s + 4, hw + 1.2), H = 7.5, upY = (p, y) => [p[0], p[1] + y, p[2]];
    g.with(TEX.concrete, () => { g.quad(upY(d, H), upY(c, H), upY(b, H), upY(a, H), '#2a2c34'); g.quad(upY(a, H), upY(b, H), upY(c, H), upY(d, H), '#2a2c34'); for (const [p0, p1] of [[a, d], [c, b]]) { g.quad(p0, p1, upY(p1, H), upY(p0, H), '#30323a'); g.quad(p1, p0, upY(p0, H), upY(p1, H), '#30323a'); } });
    if (k % 3 === 0) { const c0 = k % 6 === 0 ? n0 : n1; for (const [p0, p1] of [[a, b]]) { lights.quad(upY(p0, H - 0.05), upY(p1, H - 0.05), upY(P(s + 0.5, -hw - 1.2), H - 0.05), upY(P(s + 0.5, hw + 1.2), H - 0.05), c0); for (const p of [p0, p1]) lights.box(p[0], p[1], p[2], 0.25, H, 0.25, c0); } }
    if (k % 2 === 0) for (const sg of [1, -1]) { const p = P(s + 2, sg * (hw + 1.1), 3.2); lights.box(p[0], p[1], p[2], 0.15, 0.4, 0.15, '#d8e4ff'); }
  }
  // Höga broar: pyloner med stag och varningsljus där banan lyfter över staden
  for (let s = 0; s < T.L; s += 70) {
    if (!B.onBridge(T, s)) continue;
    const p = B.at(T, s);
    for (const sg of [1, -1]) {
      const q = P(s, sg * (hw + 2.5)), top = p.y + 16;
      g.with(TEX.metal, () => g.box(q[0], -0.6, q[2], 1.2, top + 0.6, 1.2, '#3a3c46'));
      lights.box(q[0], top, q[2], 0.6, 0.6, 0.6, '#ff2a2a');
      for (const ds of [-24, -12, 12, 24]) { const e = P(s + ds, sg * (hw + 0.4), 0.2); const n = 10; for (let j = 0; j < n; j++) { const f = j / n; lights.box(q[0] + (e[0] - q[0]) * f, top + (e[1] - top) * f, q[2] + (e[2] - q[2]) * f, 0.08, 0.08, 0.08, '#8a90a8'); } }
    }
  }
  dress(dist, { T, tr, hw, P, clear, r, L, m });
  for (const [cx, top, cz, ang, len] of m.gantry) { g.at(cx, top, cz, ang); g.box(0, 0, 0, 0.7, 1, len, '#1e2028'); lights.at(cx, top, cz, ang); lights.box(0, -0.15, 0, 0.75, 0.25, len - 1, L.neon[0]); lights.box(0, 0.6, 0, 0.75, 0.12, len - 1, L.neon[1]); g.at(); lights.at(); }   // portaler över banan
  // himlen kring kameran: glöd vid horisonten och megatorn i silhuett med glesa ljus
  skyDome(sky, [[-30, L.sky[3]], [0, L.sky[2]], [25, L.sky[1]], [90, L.sky[0]], [220, L.sky[0]]]);
  for (let i = 0; i < 90; i++) {
    const a = r() * Math.PI * 2, d = 230 + r() * 35, w = 8 + r() * 22, h = 40 + r() * r() * 170, x = Math.cos(a) * d, z = Math.sin(a) * d;
    sky.box(x, -30, z, w, h + 30, w, '#07060c', '#05040a', r() < 0.3 ? 0.6 : 1);
    for (let y = 0; y < h; y += 5) if (r() < 0.25) skyL.box(x - Math.cos(a) * (w / 2 + 0.2), y, z - Math.sin(a) * (w / 2 + 0.2), Math.abs(Math.sin(a)) * w * 0.6 + 0.3, 0.8, Math.abs(Math.cos(a)) * w * 0.6 + 0.3, r() < 0.2 ? L.neon[Math.floor(r() * 3)] : '#4a4a62');
    if (r() < 0.4) skyL.box(x, h - 0.5, z, 1, 1, 1, '#ff2a2a');
  }
  const up = (x) => (x.d.length ? R.upload(x) : null);
  return { T, L, m, flick: up(m.flick), buoys: up(m.buoys), crowd: up(m.crowd), water: up(m.water), fogM: up(m.fogM), ground: R.upload(g), lights: R.upload(lights), wall: R.upload(wall), pads: R.upload(pads), pit: R.upload(pit), holo: R.upload(holo), sky: R.upload(sky), skyL: R.upload(skyL),
    signs: blds.filter((b) => b.face != null).slice(0, 40).map((b) => [b.x, 10, b.z]) };
}
function useWorld(ti) { const k = ti * 8 + Math.max(0, R.detail); if (!WORLD[k]) WORLD[k] = world(R, ti); return WORLD[k]; }   // en stad per bana och detaljnivå

/* ---------- Vyn: kamera, effekter, flygande trafik ---------- */
function newView() {
  const r = rng(77), traffic = [];
  // floder av flygande trafik i fasta banor mellan skyskraporna: röda bakljus åt ena hållet, vita strålkastare åt andra
  const lanes = [[400, 34], [500, 48], [600, 62], [340, 80], [700, 40]];   // 1,7 × större stad (0.3.25)
  for (const [rad, y] of lanes) for (const dir of [1, -1]) for (let i = 0; i < 14; i++) traffic.push({ rad: rad + dir * 3, y: y + dir * 1.5, a: r() * Math.PI * 2, w: dir * (16 + r() * 6) / rad, c: dir > 0 ? [1, 0.25, 0.2] : [0.9, 0.95, 1] });
  return { cam: null, parts: [], shake: 0, traffic, fov: 1, flash: 0 };
}
function carPose(T, c) {
  const p = B.at(T, c.s), slip = Math.atan2(c.vd, Math.max(8, c.v)) * 0.8, fx = p.fx * Math.cos(slip) + p.rx * Math.sin(slip), fz = p.fz * Math.cos(slip) + p.rz * Math.sin(slip);
  const hover = 0.55 + Math.sin(performance.now() / 300 + c.id) * 0.06;
  return { x: p.x + p.rx * c.d, y: p.y + hover, z: p.z + p.rz * c.d, fx, fz, ry: Math.atan2(fx, fz), rx: -Math.atan(p.slope), p };
}
function chase(v, T, c, dt) {
  const q = carPose(T, c), back = 7.5, up = 2.7, ahead = B.at(T, c.s + 14);
  const eye = [q.x - q.fx * back, q.y + up, q.z - q.fz * back], tgt = [(q.x + ahead.x + ahead.rx * c.d * 0.5) / 2, q.y + 0.9, (q.z + ahead.z + ahead.rz * c.d * 0.5) / 2];
  if (!v.cam) v.cam = { eye: eye.slice(), tgt: tgt.slice(), fov: 1 };
  const k = Math.min(1, dt * 9), k2 = Math.min(1, dt * 14);
  for (let i = 0; i < 3; i++) { v.cam.eye[i] += (eye[i] - v.cam.eye[i]) * k; v.cam.tgt[i] += (tgt[i] - v.cam.tgt[i]) * k2; }
  const want = 0.98 + Math.min(0.28, Math.max(0, c.v - 40) / 160) + (c.boostT > 0 ? 0.12 : 0);
  v.fov += (want - v.fov) * Math.min(1, dt * 4); v.cam.fov = v.fov;
}
function effects(v, r) {
  const T = B.trackOf(r);
  for (const e of r.events) {
    if (e.k === 'wall' || e.k === 'bump') {
      const c = r.cars[e.id ?? e.a], q = carPose(T, c), sx = e.k === 'wall' ? c.d + e.side * 0.8 : c.d;
      const p = B.at(T, c.s); for (let i = 0; i < 10; i++) v.parts.push({ x: p.x + p.rx * sx, y: q.y, z: p.z + p.rz * sx, vx: (Math.random() - 0.5) * 8 + q.fx * c.v * 0.7, vy: 2 + Math.random() * 4, vz: (Math.random() - 0.5) * 8 + q.fz * c.v * 0.7, life: 0.4 + Math.random() * 0.4, col: [1, 0.8, 0.4] });
      if ((e.id === 0 || e.a === 0 || e.b === 0)) v.shake = Math.max(v.shake, e.k === 'wall' ? 0.35 : 0.2);
    } else if (e.k === 'out') {
      const c = r.cars[e.id], q = carPose(T, c); for (let i = 0; i < 40; i++) v.parts.push({ x: q.x, y: q.y, z: q.z, vx: (Math.random() - 0.5) * 16, vy: 3 + Math.random() * 8, vz: (Math.random() - 0.5) * 16, life: 0.8 + Math.random() * 0.8, col: [1, 0.5, 0.2] });
      if (e.id === 0) v.shake = 0.8;
    } else if ((e.k === 'boost' || e.k === 'pad') && e.id === 0) v.flash = 0.25;
  }
}
function stepView(v, dt) {
  stepParts(v.parts, dt);
  for (const f of v.traffic) f.a += f.w * dt;
  v.shake = Math.max(0, v.shake - dt * 1.6); v.flash = Math.max(0, v.flash - dt);
}
function drawWorld(v, r, w, h, t) {
  const W = useWorld(r.track), T = W.T, L = W.L;
  const sh = v.shake, cam = sh ? { ...v.cam, eye: v.cam.eye.map((c) => c + (Math.random() - 0.5) * sh) } : v.cam;
  const me0 = r.cars[0]; look(R, { sun: 0.45, wet: 0.9, speed: Math.min(1, (me0.v || 0) / B.CONFIG.vmax * 0.6 + (me0.boostT > 0 ? 0.5 : 0)) });   // mulen natt, blöta ytor; färgfransar i fart
  const vp = R.frame(w, h, cam, L.fog, [70, 250]);
  const poses = r.cars.map((c) => carPose(T, c));
  {   // punktljus: farkosternas munstycken och boostplattor nära kameran
    const ls = [];
    r.cars.forEach((c, i) => { if (c.out) return; const q = poses[i], k = c.boostT > 0 ? 2.2 : 1.1, cc = hex(B.COLORS[i]); ls.push([q.x - q.fx * 1.8, q.y + 0.2, q.z - q.fz * 1.8, c.boostT > 0 ? 9 : 6, cc[0] * k, cc[1] * k, cc[2] * k]); });
    for (const [f, d] of T.tr.pads) { const p = B.at(T, f * T.L); ls.push([p.x + p.rx * d, p.y + 0.8, p.z + p.rz * d, 7, 1.4, 1.1, 0.3]); }
    for (const [x, y, z] of W.m.cams) ls.push([x, y - 1, z, 10, 0.5, 0.55, 0.7]);   // portalerna lyser ner på banan
    setLights(R, ls, cam.tgt);
  }
  R.draw(W.sky, model(cam.eye[0], 0, cam.eye[2]), { unlit: true, nofog: true });
  R.draw(W.skyL, model(cam.eye[0], 0, cam.eye[2]), { unlit: true, nofog: true });
  R.draw(W.ground, model());
  if (W.water) R.draw(W.water, model(), { gloss: 1 });
  if (W.crowd) R.draw(W.crowd, model());
  R.draw(W.lights, model(), { unlit: true });
  r.cars.forEach((c, i) => { if (c.out) return; const q = poses[i], Mm = model(q.x, q.y, q.z, q.ry, 1, q.rx); R.draw(M.cars[i], Mm, { gloss: 0.5 }); R.draw(M.lamps, Mm, { unlit: true }); R.draw(M.neon, Mm, { unlit: true, tint: [...hex(B.COLORS[i]), 0.85] }); });
  drawParts(R, M.spark, v.parts);
  // additivt: munstycken, svävglöd, plattor, laddfält, hologram, väggar, trafiken, regn
  // ljusspår bakom farkosterna (längre och ljusare i boost)
  if (!v.trails) v.trails = r.cars.map(() => []);
  r.cars.forEach((c, i) => { if (c.out) { v.trails[i].length = 0; return; } const q = poses[i]; trailPush(v.trails[i], [q.x - q.fx * 1.9, q.y + 0.3, q.z - q.fz * 1.9], c.boostT > 0 ? 18 : 10); drawTrail(R, M.spr, v.trails[i], c.boostT > 0 ? [1, 0.8, 0.5] : hex(B.COLORS[i]), { size: c.boostT > 0 ? 1.4 : 0.8, alpha: 0.55 }); });
  r.cars.forEach((c, i) => {
    if (c.out) return; const q = poses[i], cc = hex(B.COLORS[i]), bo = c.boostT > 0;
    R.draw(M.pool, model(q.x, q.p.y + 0.06, q.z, 0, 1.8), { tint: [...cc, 1], unlit: true, alpha: 0.35, add: true });
    for (const sx of [-0.95, 0.95]) { const ex = q.x - q.fx * 1.6 + q.fz * sx, ez = q.z - q.fz * 1.6 - q.fx * sx; R.sprite(M.spr, ex, q.y + 0.32, ez, (bo ? 1.6 : 0.9) + Math.random() * 0.2, SPR.flash, { tint: bo ? [1, 0.7, 0.4, 1] : [...cc, 1], add: true }); }
    if (bo) R.sprite(M.spr, q.x - q.fx * 3, q.y + 0.3, q.z - q.fz * 3, 2.6, SPR.boom + ((t * 20) | 0) % 4, { add: true, alpha: 0.6 });
  });
  R.draw(W.pads, model(), { unlit: true, alpha: 0.55 + 0.4 * Math.sin(t * 10), add: true });
  R.draw(W.pit, model(), { unlit: true, alpha: 0.3 + 0.2 * Math.sin(t * 4), add: true });
  R.draw(W.holo, model(), { unlit: true, alpha: 0.16 + 0.06 * Math.sin(t * 23) * Math.sin(t * 3.1), add: true });
  for (const f of v.traffic) R.sprite(M.spr, Math.cos(f.a) * f.rad * 1.3, f.y, Math.sin(f.a) * f.rad, 2.4, SPR.spark, { tint: [...f.c, 1], add: true });
  drawCity(W, v, r, t, cam);
  R.draw(W.wall, model(), { unlit: true, alpha: 0.12, add: true });
  drawRain(R, M.rain, cam.eye, t, { y0: cam.eye[1] - 18 });
  R.finish();
  return vp;
}

// Neo-Tunas rörliga delar: vindkraftverk, strålkastare i molnen, rök, hissar, godståg, luftskepp, drönare, blixtar och gnistor
function drawCity(W, v, r, t, cam) {
  const m = W.m, L = W.L, me = r.cars[0], T = W.T, q0 = carPose(T, me), n0 = hex(L.neon[0]), n1 = hex(L.neon[1]);
  // bilar på huvudgatorna nere i staden: vita strålkastare åt ena hållet, röda bakljus åt andra (bara nära kameran)
  if (m.streets) for (const [ax, c] of m.streets) {
    const cc = ax ? cam.eye[0] : cam.eye[2]; if (Math.abs(c - (ax ? cam.eye[2] : cam.eye[0])) > 260) continue;
    for (let j = 0; j < 10; j++) for (const dir of [1, -1]) {
      const u = ((t * 14 * dir + j * 53 + c * 0.7) % 520 + 520) % 520 - 260 + cc, o = dir * 1.6, x = ax ? u : c + o, z = ax ? c + o : u;
      R.sprite(M.spr, x, -0.2, z, 1.1, SPR.spark, { tint: dir > 0 ? [1, 0.95, 0.8, 1] : [1, 0.15, 0.1, 1], add: true });
    }
  }
  for (const [x, y, z, ry, sc, ph] of m.turb) R.draw(M.blade, model(x, y, z, ry, sc, t * 0.5 + ph));
  drawBeams(R, M.cone, m.search, t);
  for (const [x, y, z, k] of m.smoke) for (let j = 0; j < 4; j++) { const f = ((t * 0.12 + j / 4 + x * 0.001) % 1 + 1) % 1; R.sprite(M.spr, x + f * 6 * k, y + f * 22 * k, z, (2 + f * 9) * k, SPR.smoke, { alpha: 0.5 * (1 - f), tint: [...n0.map((c) => c * 0.5 + 0.25), 0.5] }); }   // upplyst rök
  for (const [x, z, h, ph, c] of m.elev) R.sprite(M.spr, x, (Math.sin(t * 0.25 + ph) * 0.5 + 0.5) * h, z, 1.6, SPR.spark, { tint: [...hex(c), 1], add: true });
  for (const [rz, dir] of m.train) { const x = ((t * 22 * dir) % 1600 + 2400) % 1600 - 800; R.draw(M.train, model(x, -0.2, rz + dir * 1.5, 0, 1)); R.sprite(M.spr, x - 5, 1.6, rz + dir * 1.5, 2.5, SPR.flash, { tint: [1, 0.9, 0.7, 1], add: true }); }
  for (const [x0, y, z0, rad, w] of m.ships) { const a = t * w, x = x0 + Math.cos(a) * rad, z = z0 + Math.sin(a) * rad; R.draw(M.ship, model(x, y, z, -a, 1, Math.PI / 2)); R.draw(M.cone, model(x, y - 4, z, a, 0.5, Math.PI - 0.5), { unlit: true, alpha: 0.05, add: true }); R.sprite(M.spr, x, y - 6, z, 4, SPR.flash, { tint: [1, 0.3, 0.3, 1], add: true, alpha: 0.5 + 0.5 * Math.sin(t * 4) }); }
  for (const [x, y, z] of m.drones) { const dx = Math.sin(t * 0.7 + x) * 6; R.draw(M.drone, model(x + dx, y, z, t)); R.draw(M.cone, model(x + dx, y, z, 0, [0.45, 0.06, 0.45], Math.PI), { unlit: true, alpha: 0.07, add: true }); }
  for (const [x, y, z] of m.arcs) if (Math.sin(t * 13 + x) > 0.93) R.sprite(M.spr, x + Math.random() * 3, y + Math.random() * 2, z, 4 + Math.random() * 3, SPR.spark, { tint: [0.7, 0.6, 1, 1], add: true });   // ljusbågar
  for (const [x, y, z] of m.sparks) for (let j = 0; j < 6; j++) { const f = ((t * 1.6 + j / 6) % 1); R.sprite(M.spr, x + Math.sin(j * 7) * f * 3, y + f * 4 - f * f * 7, z + Math.cos(j * 5) * f * 3, 0.6, SPR.spark, { tint: [1, 0.75, 0.3, 1], add: true }); }   // gnistregn
  // drönare som filmar loppet: följer dig snett framför
  for (const sd of [1, -1]) { const p = B.at(T, me.s + 14 + sd * 4), x = p.x + p.rx * sd * 9, z = p.z + p.rz * sd * 9, y = p.y + 4 + Math.sin(t * 2 + sd); R.draw(M.drone, model(x, y, z, Math.atan2(q0.x - x, q0.z - z))); R.sprite(M.spr, x, y + 0.3, z, 0.6, SPR.spark, { tint: [1, 0.2, 0.2, 1], add: true, alpha: (t * 2) % 1 < 0.5 ? 1 : 0.2 }); }
  for (const [x, y, z, s] of m.cams) { const d = ((me.s % T.L) - s + T.L) % T.L; if (d < 6) R.sprite(M.spr, x, y, z, 5, SPR.flash, { add: true, tint: [1, 1, 1, 1] }); }   // fartkameror blixtrar
  for (let j = 0; j < 3 && m.flashes.length; j++) if (Math.random() < 0.35) { const f = m.flashes[(Math.random() * m.flashes.length) | 0]; R.sprite(M.spr, f[0], f[1], f[2], 1.4, SPR.flash, { add: true, tint: [1, 1, 1, 1] }); }   // kamerablixtar på läktaren
  if (W.buoys) R.draw(W.buoys, model(), { unlit: true, add: true, alpha: (t % 1.2) < 0.6 ? 0.9 : 0.25 });
  if (W.flick) R.draw(W.flick, model(), { unlit: true, add: true, alpha: Math.sin(t * 31) * Math.sin(t * 7.3) > -0.35 ? 0.85 : 0.12 });
  if (W.fogM) R.draw(W.fogM, model(), { unlit: true, alpha: 0.1 });
  void n1;
}

/* ---------- Menyns demo: datorn kör ett lopp, kameran följer en farkost ---------- */
let demo = null;
function preview(ctx, w, h, t, api) {
  if (!ensure(api.canvas)) { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h); return; }
  if (api.bench && (!demo || demo.bench !== api.bench)) demo = { r: B.create({ track: 0, seed: 4242, level: 3, ai: [true] }), v: newView(), last: t, t0: t, focus: 0, ft: 1e9, bench: api.bench };   // benchmark: alltid samma lopp
  else if (!api.bench && demo && demo.bench) demo = null;
  if (!demo || (!demo.bench && (demo.r.finished >= B.CONFIG.cars - 1 || t - demo.t0 > 120))) demo = { r: B.create({ track: Math.floor(Math.random() * B.TRACKS.length), seed: (Math.random() * 1e9) >>> 0, level: 3, ai: [true] }), v: newView(), last: t, t0: t, focus: Math.floor(Math.random() * 6), ft: 9 };
  const d = demo, dt = Math.min(0.1, t - d.last); d.last = t;
  if (d.r.t < B.CONFIG.count) d.r.t = B.CONFIG.count;   // ingen nedräkning i demon
  d.r.events.length = 0; B.step(d.r, dt); effects(d.v, d.r); stepView(d.v, dt);
  if ((d.ft -= dt) <= 0 || d.r.cars[d.focus].out) { d.focus = (d.focus + 1 + Math.floor(Math.random() * 4)) % 6; d.ft = 9; d.v.cam = null; }
  chase(d.v, B.trackOf(d.r), d.r.cars[d.focus], dt);
  drawWorld(d.v, d.r, w, h, t);
  ctx.drawImage(R.canvas, 0, 0, w, h);
}

/* ---------- Spelet ---------- */
const clock = (sec) => `${Math.floor(sec / 60)}:${(sec % 60).toFixed(2).padStart(5, '0')}`;
const dot = (col) => { const i = el('i'); i.style.background = col; return i; };
const NAMEL = (c) => (c.id === 0 ? 'Du' : c.name);
function start(api) {
  const root = api.root;
  if (!ensure(api.canvas)) { root.replaceChildren(el('div', { class: 'bl-panel' }, el('h2', { text: 'Kan inte visa 3D' }), el('p', { text: 'Den här webbläsaren har inte WebGL, som spelet behöver.' }), el('button', { type: 'button', class: 'btn primary', 'data-bl': 'menu', text: 'Till menyn' }))); root.addEventListener('click', (e) => { if (e.target.closest('[data-bl=menu]')) api.exit(); }); return { step() {}, draw() {}, stop() {} }; }
  // Rekorden nollställs en gång när banorna blev större (0.3.26, användaren): bästa varv per bana och snabbaste seger; vinster/förluster (nivån) behålls
  if (api.opt('rv', 0) < 1) { for (let i = 0; i < 5; i++) api.setOpt('best' + i, 0); const x = api.best(); if (x) x.best = 0; api.setOpt('rv', 1); }
  const rec = api.best() || {}, level = Math.max(0, Math.min(5, (rec.wins || 0) - (rec.losses || 0)));
  let trackI = Math.min(B.TRACKS.length - 1, api.opt('track', 0)), r = null, v = newView(), phase = 'brief', endT = 0, saveT = 5, lastCount = -1, msgT = 0, best = null;
  const touches = new Map(), keys = new Set();
  const ov = el('canvas', { class: 'bl-ov' }), panel = el('div', { class: 'bl-panel' }), msg = el('div', { class: 'bl-msg', role: 'status', 'aria-live': 'polite' });
  const posN = el('b', { 'data-no-tr': '', text: '6' }), lapN = el('b', { 'data-no-tr': '', text: '1/3' }), timeN = el('span', { class: 'bl-time', 'data-no-tr': '', text: '0:00.00' }), speedN = el('b', { 'data-no-tr': '', text: '0' });
  const speedBox = el('div', { class: 'bl-speed' }, speedN, el('small', { 'data-no-tr': '', text: 'km/h' }));
  const energy = el('i'), boostEl = el('div', { class: 'bl-boost' }, el('span', { text: 'BOOST' })), count = el('div', { class: 'bl-count', 'data-no-tr': '', 'aria-live': 'assertive' });
  const zoneL = el('div', { class: 'bl-zone l', 'aria-hidden': 'true' }, el('span', { 'data-no-tr': '', text: '◀' })), zoneR = el('div', { class: 'bl-zone r', 'aria-hidden': 'true' }, el('span', { 'data-no-tr': '', text: '▶' }));
  root.replaceChildren(ov, zoneL, zoneR,
    el('div', { class: 'bl-top' }, el('button', { type: 'button', class: 'bl-pause', 'data-bl': 'pause', 'aria-label': 'Paus' }, '❚❚'),
      el('div', { class: 'bl-energy' }, el('small', { text: 'Energi' }), el('span', { class: 'track' }, energy)),
      el('div', { class: 'bl-lap' }, el('small', { text: 'Varv' }), lapN, timeN),
      speedBox,
      el('div', { class: 'bl-pos' }, posN, el('small', { 'data-no-tr': '', text: '/6' }))),
    boostEl, count, msg, panel);
  const say = (text) => { msg.replaceChildren(el('span', { text })); msg.classList.remove('show'); void msg.offsetWidth; msg.classList.add('show'); msgT = 2.2; };

  function briefing() {
    phase = 'brief'; r = B.create({ track: trackI, seed: 1 + trackI, level, ai: [true] }); r.t = B.CONFIG.count; v = newView();
    panel.hidden = false;
    const tb = (api.opt('best' + trackI, 0) || 0) / 100;
    panel.replaceChildren(el('h2', { class: 'bl-logo', 'data-no-tr': '', text: 'BLIXTBANA' }),
      el('details', { class: 'bl-how' }, el('summary', { text: 'Så spelar du' }), el('ul', {},
        el('li', { text: 'Farkosten gasar själv. Styrning: Knappar (◀ ▶ på ena sidan, BOOST på den andra) eller En hand (allt i ett hörn, tummen kan glida mellan knapparna). Vänd sidorna om du vill.' }),
        el('li', { text: 'Boost kostar energi.' }),
        el('li', { text: 'Väggarna och krockar tar energi. Kör över det gröna laddfältet längs vänsterkanten för att ladda.' }),
        el('li', { text: 'Gula pilar på banan ger gratis boost. Tar energin slut är du ute.' }),
        el('li', { text: 'Tre varv. Vinn mot fem datorförare – de blir bättre ju fler lopp du vinner.' }))),
      el('h3', { text: 'Styrning' }),
      el('div', { class: 'chips' }, ...[[0, 'Knappar'], [1, 'En hand']].map(([k, t]) => el('button', { type: 'button', class: 'chip' + (k === ctl ? ' on' : ''), 'data-bl': 'ctl', 'data-v': String(k), 'aria-pressed': String(k === ctl), text: t })),
        el('button', { type: 'button', class: 'chip' + (flip ? ' on' : ''), 'data-bl': 'flip', 'aria-pressed': String(!!flip), text: '⇄ Vänd sidorna' })),
      el('p', { class: 'muted small', text: ctl === 0 ? (flip ? 'Boost till vänster, ◀ ▶ till höger.' : '◀ ▶ till vänster, boost till höger.') : ctl === 1 ? (flip ? 'Allt i högra hörnet – för höger tumme.' : 'Allt i vänstra hörnet – för vänster tumme.') : 'Håll på vänster eller höger halva, båda samtidigt = boost.' }),
      el('h3', { text: 'Bana' }),
      el('div', { class: 'chips' }, ...B.TRACKS.map((tr, i) => el('button', { type: 'button', class: 'chip' + (i === trackI ? ' on' : ''), 'data-bl': 'track', 'data-i': String(i), 'aria-pressed': String(i === trackI), text: tr.name }))),
      el('p', { class: 'muted small', text: B.TRACKS[trackI].text }),
      ...(tb ? [el('p', { class: 'muted small' }, el('span', { text: 'Bästa varv' }), el('span', { 'data-no-tr': '', text: ': ' + clock(tb) }))] : []),
      el('div', { class: 'bl-btns' }, el('button', { type: 'button', class: 'btn', 'data-bl': 'menu', text: 'Till menyn' }), el('button', { type: 'button', class: 'btn primary', 'data-bl': 'go', text: '▶ Starta' })));
  }
  function go() { r = B.create({ track: trackI, seed: (Math.random() * 1e9) >>> 0, level }); v = newView(); phase = 'race'; panel.hidden = true; lastCount = -1; best = null; api.unlock(); save(); }
  function results() {
    phase = 'end'; endT = 0; api.clearMatch();
    const me = r.cars[0], place = me.out ? 0 : me.place || B.placeOf(r, me);
    api.record({ win: place === 1, time: me.time });
    api.sfx(place === 1 ? 'win' : 'lose');
    const order = B.standings(r);
    panel.hidden = false;
    panel.replaceChildren(el('h2', { class: 'bl-logo', text: me.out ? 'Utslagen' : place === 1 ? 'Seger!' : `${place}:a plats` }),
      el('ol', { class: 'bl-res' }, ...order.map((c) => el('li', { class: c.id === 0 ? 'me' : '' }, dot(c.col), el('span', { text: NAMEL(c) }), el('b', { 'data-no-tr': c.done ? '' : null, text: c.done ? clock(c.time) : c.out ? 'Ute' : '–' })))),
      ...(best ? [el('p', { class: 'muted small' }, el('span', { text: 'Bästa varv' }), el('span', { 'data-no-tr': '', text: ': ' + clock(best) }))] : []),
      el('div', { class: 'bl-btns' }, el('button', { type: 'button', class: 'btn', 'data-bl': 'menu', text: 'Till menyn' }), el('button', { type: 'button', class: 'btn', 'data-bl': 'brief', text: 'Byt bana' }), el('button', { type: 'button', class: 'btn primary', 'data-bl': 'go', text: '↻ Igen' })));
  }
  function save() { if (phase === 'race' && r) api.saveMatch({ race: B.snapshot(r), track: trackI }); }
  // styrning (i sidans koordinater – sidan kan vara vriden). Två lägen (val i panelen, sparas):
  // 'halves' = håll vänster eller höger halva, båda samtidigt = boost (två händer);
  // 'right'/'left' = knappar ◀ ▶ och BOOST samlade i ett hörn, så att en tumme når allt (en hand). Tummen kan glida mellan knapparna.
  const half = () => (rotated() ? innerHeight : innerWidth) / 2;
  const page = (e) => (rotated() ? e.clientY : e.clientX);
  // Bara knappar (0.3.19, användaren): ctl 0 = knappar på var sida (◀ ▶ på ena, BOOST på andra), 1 = en hand (allt i ett hörn). flip vänder sidorna. (Joystick och Halvorna togs bort; gamla val 2–3 blir 0.)
  let both = false, ctl = api.opt('ctl', 0) === 1 ? 1 : 0, flip = api.opt('flip', 0) ? 1 : 0;
  const key = (k, label, txt) => el('div', { class: 'bl-key ' + k, 'data-k': k, 'aria-label': label }, el('span', { 'data-no-tr': k === 'b' ? null : '', text: txt }));
  const steerPad = el('div', { class: 'bl-pad steer', role: 'group', 'aria-label': 'Styrning' }, key('l', 'Vänster', '◀'), key('r', 'Höger', '▶'));
  const boostPad = el('div', { class: 'bl-pad boostk', role: 'group', 'aria-label': 'Boost' }, key('b', 'Boost', 'BOOST'));
  const padKeys = new Map(), pads = [steerPad, boostPad];
  root.insertBefore(steerPad, panel); root.insertBefore(boostPad, panel);
  function setCtl(c, f) {
    // Knappar: förval ◀ ▶ till vänster och BOOST till höger (0.3.24, användaren); En hand: förval vänstra hörnet
    ctl = c; flip = f; const steer = f ? 'right' : 'left', boost = f ? 'left' : 'right';   // förval (0.3.24, användaren): ◀ ▶ till vänster, BOOST till höger
    steerPad.className = 'bl-pad steer ' + steer;
    boostPad.className = 'bl-pad boostk ' + (c === 1 ? steer + ' stack' : boost);
    for (const p of pads) p.hidden = c === 2; zoneL.hidden = zoneR.hidden = c !== 2; boostEl.hidden = c !== 2;   // med knappar visar boostknappen själv om den är redo
  }
  setCtl(ctl, flip);
  function input() {
    let l = 0, rr = 0, b2 = false;
    if (ctl === 2) for (const x of touches.values()) { if (x < half()) l++; else rr++; }
    for (const k of padKeys.values()) { if (k === 'l') l++; else if (k === 'r') rr++; else if (k === 'b') b2 = true; }
    if (keys.has('l')) l++; if (keys.has('r')) rr++;
    zoneL.classList.toggle('on', l > 0); zoneR.classList.toggle('on', rr > 0);
    for (const p of pads) for (const k of p.children) k.classList.toggle('on', [...padKeys.values()].includes(k.dataset.k));
    if (!r) return;
    const b = (ctl === 2 && l > 0 && rr > 0) || b2;
    if (b && !both && phase === 'race') r.input.boost = true;
    both = b;
    r.input.steer = l > 0 && rr > 0 ? 0 : rr > 0 ? 1 : l > 0 ? -1 : 0;
  }
  ov.addEventListener('pointerdown', (e) => { api.unlock(); if (ctl !== 2) return; touches.set(e.pointerId, page(e)); try { ov.setPointerCapture(e.pointerId); } catch { /* ok */ } input(); });
  ov.addEventListener('pointermove', (e) => { if (touches.has(e.pointerId)) { touches.set(e.pointerId, page(e)); input(); } });
  const up = (e) => { touches.delete(e.pointerId); input(); };
  ov.addEventListener('pointerup', up); ov.addEventListener('pointercancel', up);
  const keyAt = (e) => { const k = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('.bl-key'); return k && pads.some((p) => p.contains(k)) ? k.dataset.k : null; };
  for (const pad of pads) {
    pad.addEventListener('pointerdown', (e) => { api.unlock(); e.preventDefault(); const k = keyAt(e); if (!k) return; padKeys.set(e.pointerId, k); try { pad.setPointerCapture(e.pointerId); } catch { /* ok */ } input(); });
    pad.addEventListener('pointermove', (e) => { if (!padKeys.has(e.pointerId)) return; const k = keyAt(e); if (k && k !== padKeys.get(e.pointerId)) { padKeys.set(e.pointerId, k); input(); } });
    const padUp = (e) => { padKeys.delete(e.pointerId); input(); };
    pad.addEventListener('pointerup', padUp); pad.addEventListener('pointercancel', padUp);
  }
  const KEY = { ArrowLeft: 'l', a: 'l', A: 'l', ArrowRight: 'r', d: 'r', D: 'r' };
  const kd = (e) => { if (KEY[e.key]) { keys.add(KEY[e.key]); input(); } else if ((e.key === ' ' || e.key === 'ArrowUp' || e.key === 'w') && r && phase === 'race') { r.input.boost = true; e.preventDefault(); } };
  const ku = (e) => { if (KEY[e.key]) { keys.delete(KEY[e.key]); input(); } };
  addEventListener('keydown', kd); addEventListener('keyup', ku);
  const onClick = (e) => {
    const b = e.target.closest('[data-bl]'); if (!b) return;
    const k = b.dataset.bl;
    if (k === 'pause') api.pause();
    else if (k === 'menu') api.exit();
    else if (k === 'go') go();
    else if (k === 'brief') briefing();
    else if (k === 'ctl') { setCtl(Number(b.dataset.v), flip); api.setOpt('ctl', ctl); briefing(); }
    else if (k === 'flip') { setCtl(ctl, flip ? 0 : 1); api.setOpt('flip', flip); briefing(); }
    else if (k === 'track') { trackI = Number(b.dataset.i); api.setOpt('track', trackI); briefing(); }
  };
  root.addEventListener('click', onClick);
  // fortsätt ett sparat lopp
  const saved = api.loadMatch(), restored = saved && saved.race ? B.restore(saved.race) : null;
  if (restored) { r = restored; trackI = r.track; phase = 'race'; panel.hidden = true; } else briefing();

  function hud(t) {
    if (!r) return;
    const me = r.cars[0], T = B.trackOf(r);
    posN.textContent = String(me.out ? '–' : me.done ? me.place : B.placeOf(r, me));
    lapN.textContent = `${Math.min(B.CONFIG.laps, me.lap + 1)}/${B.CONFIG.laps}`;
    timeN.textContent = clock(Math.max(0, (me.done ? me.time : r.t - B.CONFIG.count)));
    speedN.textContent = String(Math.round(me.v * 3.6 * 1.6));   // visas lite snabbare (det är framtiden)
    energy.style.width = me.energy + '%'; energy.className = me.energy < 25 ? 'low' : me.charging ? 'charge' : '';
    boostEl.classList.toggle('ready', me.cd <= 0 && me.energy > B.CONFIG.boostCost + 4 && phase === 'race' && r.t >= B.CONFIG.count);
    boostEl.classList.toggle('on', me.boostT > 0);
    const bk = boostPad.firstChild; bk.classList.toggle('ready', boostEl.classList.contains('ready')); bk.classList.toggle('active', me.boostT > 0);
    const cdown = Math.ceil(B.CONFIG.count - r.t);
    if (phase === 'race' && cdown !== lastCount) {
      lastCount = cdown;
      if (cdown > 0) { count.textContent = String(cdown); count.className = 'bl-count show'; api.sfx('beep'); }
      else if (cdown === 0) { count.textContent = api.tr('KÖR!'); count.className = 'bl-count show go'; api.sfx('go'); setTimeout(() => { count.className = 'bl-count'; }, 700); }
    }
    void T;
  }
  function overlay(vp, w, h) {
    const dpr = Math.min(2, self.devicePixelRatio || 1);
    if (ov.width !== Math.round(w * dpr)) { ov.width = Math.round(w * dpr); ov.height = Math.round(h * dpr); }
    const c = ov.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, h);
    const me = r.cars[0], T = B.trackOf(r);
    // fartlinjer i boost
    if (me.boostT > 0 || v.flash > 0) {
      c.strokeStyle = 'rgba(200,240,255,.35)'; c.lineWidth = 1.5; c.beginPath();
      for (let i = 0; i < 26; i++) { const a = Math.random() * Math.PI * 2, r0 = Math.min(w, h) * (0.3 + Math.random() * 0.2), r1 = r0 + 40 + Math.random() * 80; c.moveTo(w / 2 + Math.cos(a) * r0, h / 2 + Math.sin(a) * r0 * 0.7); c.lineTo(w / 2 + Math.cos(a) * r1, h / 2 + Math.sin(a) * r1 * 0.7); }
      c.stroke();
    }
    // namn över farkosterna strax framför
    c.font = '700 11px ui-monospace, monospace'; c.textAlign = 'center';
    for (const o of r.cars) {
      if (o.id === 0 || o.out) continue; const q = carPose(T, o), p = toScreen(vp, q.x, q.y + 1.5, q.z, w, h); if (!p) continue;
      const dist = Math.hypot(q.x - v.cam.eye[0], q.z - v.cam.eye[2]); if (dist > 70) continue;
      c.fillStyle = o.col; c.globalAlpha = Math.min(1, (70 - dist) / 30); c.fillText(o.name, p[0], p[1]);
    }
    c.globalAlpha = 1;
    if (v.flash > 0) { c.fillStyle = `rgba(255,220,140,${v.flash * 0.6})`; c.fillRect(0, 0, w, h); }
  }
  return {
    get race() { return r; }, get trackL() { return r ? B.trackOf(r).L : 0; },   // för testerna
    step(dt) {
      if (!r) return;
      const me = r.cars[0];
      if (phase === 'race') {
        r.events.length = 0; B.step(r, dt); effects(v, r);
        for (const e of r.events) {
          const mine = e.id === 0 || e.a === 0 || e.b === 0;
          if (e.k === 'wall' && mine) api.sfx('scrape', Math.min(1, e.imp / 8));
          else if (e.k === 'bump' && mine) api.sfx('bump');
          else if (e.k === 'boost' && e.id === 0) api.sfx('boost');
          else if (e.k === 'pad' && e.id === 0) { api.sfx('pad'); api.sfx('boost'); }
          else if (e.k === 'lap' && e.id === 0) {
            const lt = r.t - B.CONFIG.count - (me.lapStart || 0); me.lapStart = r.t - B.CONFIG.count;
            if (!best || lt < best) best = lt;
            const key = 'best' + trackI, old = api.opt(key, 0); if (!old || lt * 100 < old) api.setOpt(key, Math.min(999999, Math.round(lt * 100)));
            if (e.lap < B.CONFIG.laps) { api.sfx('lap'); say(e.lap === B.CONFIG.laps - 1 ? api.tr('Sista varvet!') : `${api.tr('Varv')} ${e.lap + 1}`); }
          } else if (e.k === 'finish' && e.id === 0) say(e.place === 1 ? api.tr('Vinst!') : `${e.place}:a`);
          else if (e.k === 'out' && e.id === 0) { api.sfx('bigboom'); say(api.tr('Energin slut – du är ute')); }
          else if (e.k === 'out') api.sfx('boom');
        }
        if (me.energy < 25 && !me.out && Math.floor(r.t * 2) % 2 === 0 && Math.floor((r.t - dt) * 2) % 2 === 1) api.sfx('alarm');
        if ((me.done || me.out) && (endT += dt) > 2.5) results();
        if ((saveT -= dt) <= 0) { saveT = 4; save(); }
        api.music('race');
        if (!me.out) api.loop('race', 0.5 + Math.min(0.5, me.v / 120), Math.min(1.2, me.v / 75) + (me.boostT > 0 ? 0.3 : 0));
      } else {   // panelen visas: datorn kör runt bakom den
        r.events.length = 0; r.cars[0].ai = true; B.step(r, dt);
      }
      if (msgT > 0 && (msgT -= dt) <= 0) msg.classList.remove('show');
      stepView(v, dt);
      chase(v, B.trackOf(r), me, dt);
    },
    draw(w, h, t, px) {
      if (!r || !v.cam) return;
      const vp = drawWorld(v, r, Math.max(1, Math.round(w * px)), Math.max(1, Math.round(h * px)), t);
      overlay(vp, w, h); hud(t);
    },
    save, resumed: !!restored,
    stop() { removeEventListener('keydown', kd); removeEventListener('keyup', ku); root.removeEventListener('click', onClick); },
    get race() { return r; }, get phase() { return phase; },
  };
}

export const BLIXTBANA = {
  id: 'blixtbana', name: 'Blixtbana', genre: 'Racing · cyberpunk', color: '#ff3da8',
  blurb: 'Svävare i hög fart genom neonstäder. Styr med skärmens halvor, boosta med båda.',
  preview, start,
};
