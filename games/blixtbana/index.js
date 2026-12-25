// games/blixtbana/index.js – Blixtbana: eget racingspel i hög fart med svävare genom cyberpunkstäder.
// Farkosten gasar själv; håll på vänster eller höger halva av skärmen för att styra, båda samtidigt = boost.
// Loppet (fysik, datorförare, varv) finns i track.js, 3D-motorn i games/engine.js.
import { renderer, Mesh, model, toScreen, SPR, TEX, spriteMesh, gfx } from '../engine.js';
import * as B from './track.js';
import { el, rotated } from '../../ui.js';

// Färger per bana: dimma/horisont, himmel, neon (tre färger), mark
const LOOK = [
  { fog: [0.1, 0.04, 0.15], sky: ['#1a0a2a', '#3a0f4a', '#7a1f6a', '#0a0612'], neon: ['#36d6e7', '#ff3da8', '#b05bff'], ground: '#0c0a14' },
  { fog: [0.03, 0.07, 0.12], sky: ['#061420', '#0a2a3a', '#1f5a6a', '#03080e'], neon: ['#5be7ff', '#e8f4ff', '#ffb23d'], ground: '#070c12' },
  { fog: [0.13, 0.06, 0.04], sky: ['#1a0a06', '#3a160c', '#8a3a14', '#0a0504'], neon: ['#ffb23d', '#ff3d3d', '#5bff9b'], ground: '#100a08' },
];
const hex = (c) => [parseInt(c.slice(1, 3), 16) / 255, parseInt(c.slice(3, 5), 16) / 255, parseInt(c.slice(5, 7), 16) / 255];
const rng = (seed) => { let r = seed >>> 0 || 1; return () => { r ^= r << 13; r >>>= 0; r ^= r >> 17; r ^= r << 5; r >>>= 0; return r / 4294967296; }; };

let R = null, M = null;
const WORLD = [];   // banans stad byggs första gången banan visas och sparas
function ensure(canvas) {
  if (R === null) { try { R = renderer(canvas); } catch { R = false; } if (R) M = models(R); }
  return R;
}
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
  return m;
}
function models(R) {
  const rain = new Mesh(), rr = rng(9);
  for (let i = 0; i < 260; i++) { const x = (rr() - 0.5) * 60, z = (rr() - 0.5) * 60, y = rr() * 30, a = rr() * Math.PI; rain.quad([x, y, z], [x + Math.cos(a) * 0.03, y, z + Math.sin(a) * 0.03], [x + Math.cos(a) * 0.03, y + 1.4, z + Math.sin(a) * 0.03], [x, y + 1.4, z], '#9fb8d8'); }
  return { cars: B.COLORS.map((c) => R.upload(car(c))), spr: R.upload(spriteMesh()), pool: R.upload(new Mesh().disc(0, 0.05, 0, 1, '#ffffff', 14)), rain: R.upload(rain),
    spark: R.upload(new Mesh().box(0, -0.5, 0, 1, 1, 1, '#ffffff')) };
}
// Staden och banan: väg med räfflade kanter i neon, energiväggar, pelare, boostplattor, laddfält, startlinje,
// skyskrapor tätt längs banan med neonfönster, skyltar och hologram, och en himmel med megatorn.
function world(R, ti) {
  const tr = B.TRACKS[ti], T = B.build(tr), L = LOOK[tr.sky], C = B.CONFIG, hw = C.hw, r = rng(31 + ti);
  const g = new Mesh(), lights = new Mesh(), wall = new Mesh(), pads = new Mesh(), pit = new Mesh(), holo = new Mesh(), sky = new Mesh(), skyL = new Mesh();
  const P = (s, d, dy = 0) => { const p = B.at(T, s); return [p.x + p.rx * d, p.y + dy, p.z + p.rz * d]; };
  const [n0, n1, n2] = L.neon;
  // vägen, kanterna och väggarna i bitar om ds meter
  for (let i = 0; i < T.n; i++) {
    const s0 = i * T.ds, s1 = (i + 1) * T.ds;
    g.with(TEX.asphalt, () => g.quad(P(s0, hw), P(s1, hw), P(s1, -hw), P(s0, -hw), '#3a3c48'));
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
  g.quad([-420, -0.6, -420], [-420, -0.6, 420], [420, -0.6, 420], [420, -0.6, -420], L.ground);
  for (let x = -400; x <= 400; x += 40) { lights.quad([x - 0.15, -0.55, -400], [x - 0.15, -0.55, 400], [x + 0.15, -0.55, 400], [x + 0.15, -0.55, -400], '#2a2238'); lights.quad([-400, -0.55, x + 0.15], [400, -0.55, x + 0.15], [400, -0.55, x - 0.15], [-400, -0.55, x - 0.15], '#2a2238'); }
  // skyskrapor längs banan: håll avstånd till vägen (alla delar av banan), täta och höga närmast
  const grid = new Map(), cell = 20, key = (x, z) => `${Math.floor(x / cell)},${Math.floor(z / cell)}`;
  for (let i = 0; i < T.n; i++) { const k = key(T.X[i], T.Z[i]); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i); }
  const clear = (x, z, rad) => { for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const i of grid.get(`${Math.floor(x / cell) + a},${Math.floor(z / cell) + b}`) || []) if (Math.hypot(T.X[i] - x, T.Z[i] - z) < rad) return false; return true; };
  const blds = [];
  for (let s = 0; s < T.L; s += 11) for (const sg of [1, -1]) {
    if (r() < 0.25) continue;
    const w = 7 + r() * 9, dd = hw + 5 + w / 2 + r() * 10, p = B.at(T, s), x = p.x + p.rx * sg * dd, z = p.z + p.rz * sg * dd;
    if (!clear(x, z, w * 0.75 + hw + 3) || blds.some((b) => Math.abs(b.x - x) < (b.w + w) / 2 + 1 && Math.abs(b.z - z) < (b.w + w) / 2 + 1)) continue;
    blds.push({ x, z, w, h: 18 + r() * r() * 90 + p.y, face: Math.atan2(-p.rx * sg, -p.rz * sg) });
  }
  for (let i = 0; i < 70; i++) {   // fler längre bort (stadens djup)
    const x = (r() - 0.5) * 720, z = (r() - 0.5) * 720, w = 10 + r() * 16;
    if (clear(x, z, w + hw + 12) && !blds.some((b) => Math.abs(b.x - x) < (b.w + w) / 2 && Math.abs(b.z - z) < (b.w + w) / 2)) blds.push({ x, z, w, h: 30 + r() * 110 });
  }
  const COLS = ['#1c1e2a', '#22202c', '#161a24', '#24222a'];
  for (const b of blds) {
    const col = COLS[Math.floor(r() * COLS.length)];
    g.with(TEX.facade, () => g.box(b.x, -0.6, b.z, b.w, b.h, b.w, col, '#101118'));
    if (b.h > 50 && r() < 0.6) g.with(TEX.facade, () => g.box(b.x, b.h - 0.6, b.z, b.w * 0.6, b.h * 0.18, b.w * 0.6, col, '#101118'));   // indragen topp
    const top = b.h > 50 ? b.h + b.h * 0.18 - 0.6 : b.h - 0.6;
    g.box(b.x, top, b.z, 0.12, 6, 0.12, '#3a3c48'); lights.box(b.x, top + 6, b.z, 0.4, 0.4, 0.4, '#ff2a2a');   // antenn med varningsljus
    // neonband och fönsterrader
    for (let y = 3; y < b.h - 2; y += 2.6) for (let f = 0; f < 4; f++) {
      if (r() < 0.5) continue;
      const c = r() < 0.18 ? L.neon[Math.floor(r() * 3)] : r() < 0.6 ? '#6a7088' : '#c8a868', ww = b.w * (0.5 + r() * 0.4), o = b.w / 2 + 0.04;
      const [x, z, w, d] = f === 0 ? [b.x, b.z + o, ww, 0.04] : f === 1 ? [b.x + o, b.z, 0.04, ww] : f === 2 ? [b.x, b.z - o, ww, 0.04] : [b.x - o, b.z, 0.04, ww];
      lights.box(x, y - 0.6, z, w, 0.5, d, c);
    }
    if (b.face != null && r() < 0.45) {   // stor skylt mot banan och ett hologram över taket
      const fx = Math.sin(b.face), fz = Math.cos(b.face), o = b.w / 2 + 0.3, y = 6 + r() * Math.min(25, b.h - 10), c = L.neon[Math.floor(r() * 3)];
      const sx = b.x + fx * o, sz = b.z + fz * o, wx = Math.cos(b.face) * 1.2, wz = -Math.sin(b.face) * 1.2;
      lights.quad([sx - wx, y, sz - wz], [sx + wx, y, sz + wz], [sx + wx, y + 7, sz + wz], [sx - wx, y + 7, sz - wz], c);
      lights.quad([sx + wx, y, sz + wz], [sx - wx, y, sz - wz], [sx - wx, y + 7, sz - wz], [sx + wx, y + 7, sz + wz], c);
      if (r() < 0.5) { const hy = top + 4, hs = b.w * 0.7, hc = L.neon[Math.floor(r() * 3)]; for (const [ax, az] of [[1, 0], [0, 1]]) { holo.quad([b.x - ax * hs, hy, b.z - az * hs], [b.x + ax * hs, hy, b.z + az * hs], [b.x + ax * hs, hy + hs * 1.2, b.z + az * hs], [b.x - ax * hs, hy + hs * 1.2, b.z - az * hs], hc); holo.quad([b.x + ax * hs, hy, b.z + az * hs], [b.x - ax * hs, hy, b.z - az * hs], [b.x - ax * hs, hy + hs * 1.2, b.z - az * hs], [b.x + ax * hs, hy + hs * 1.2, b.z + az * hs], hc); } }
    }
  }
  // himlen kring kameran: glöd vid horisonten och megatorn i silhuett med glesa ljus
  const RS = 280, bands = [[-30, L.sky[3]], [0, L.sky[2]], [25, L.sky[1]], [90, L.sky[0]], [220, L.sky[0]]];
  for (let i = 0; i < 32; i++) {
    const a0 = i / 32 * Math.PI * 2, a1 = (i + 1) / 32 * Math.PI * 2, p = (a, y) => [Math.cos(a) * RS, y, Math.sin(a) * RS];
    for (let k = 0; k < bands.length - 1; k++) sky.quad(p(a1, bands[k][0]), p(a0, bands[k][0]), p(a0, bands[k + 1][0]), p(a1, bands[k + 1][0]), bands[k][1], bands[k + 1][1]);
  }
  for (let i = 0; i < 90; i++) {
    const a = r() * Math.PI * 2, d = 230 + r() * 35, w = 8 + r() * 22, h = 40 + r() * r() * 170, x = Math.cos(a) * d, z = Math.sin(a) * d;
    sky.box(x, -30, z, w, h + 30, w, '#07060c', '#05040a', r() < 0.3 ? 0.6 : 1);
    for (let y = 0; y < h; y += 5) if (r() < 0.25) skyL.box(x - Math.cos(a) * (w / 2 + 0.2), y, z - Math.sin(a) * (w / 2 + 0.2), Math.abs(Math.sin(a)) * w * 0.6 + 0.3, 0.8, Math.abs(Math.cos(a)) * w * 0.6 + 0.3, r() < 0.2 ? L.neon[Math.floor(r() * 3)] : '#4a4a62');
    if (r() < 0.4) skyL.box(x, h - 0.5, z, 1, 1, 1, '#ff2a2a');
  }
  return { T, L, ground: R.upload(g), lights: R.upload(lights), wall: R.upload(wall), pads: R.upload(pads), pit: R.upload(pit), holo: R.upload(holo), sky: R.upload(sky), skyL: R.upload(skyL),
    signs: blds.filter((b) => b.face != null).slice(0, 40).map((b) => [b.x, 10, b.z]) };
}
function useWorld(ti) { if (!WORLD[ti]) WORLD[ti] = world(R, ti); return WORLD[ti]; }

/* ---------- Vyn: kamera, effekter, flygande trafik ---------- */
function newView() {
  const r = rng(77), traffic = [];
  for (let i = 0; i < 46; i++) traffic.push({ x: (r() - 0.5) * 600, z: (r() - 0.5) * 600, y: 25 + r() * 60, a: r() * Math.PI * 2, v: 14 + r() * 20, c: r() < 0.5 ? [1, 0.35, 0.3] : [0.85, 0.95, 1] });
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
  for (const p of v.parts) { p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vy -= 16 * dt; p.life -= dt; }
  v.parts = v.parts.filter((p) => p.life > 0).slice(-240);
  for (const f of v.traffic) { f.x += Math.cos(f.a) * f.v * dt; f.z += Math.sin(f.a) * f.v * dt; if (Math.abs(f.x) > 320) f.x = -Math.sign(f.x) * 318; if (Math.abs(f.z) > 320) f.z = -Math.sign(f.z) * 318; }
  v.shake = Math.max(0, v.shake - dt * 1.6); v.flash = Math.max(0, v.flash - dt);
}
function drawWorld(v, r, w, h, t) {
  const W = useWorld(r.track), T = W.T, L = W.L;
  R.setStyle(gfx.gen);
  const sh = v.shake, cam = sh ? { ...v.cam, eye: v.cam.eye.map((c) => c + (Math.random() - 0.5) * sh) } : v.cam;
  R.setSun(0.45); R.setWet(0.9); const me0 = r.cars[0]; R.speedFx(Math.min(1, (me0.v || 0) / B.CONFIG.vmax * 0.6 + (me0.boostT > 0 ? 0.5 : 0)));   // mulen natt, blöta ytor; färgfransar i fart
  const vp = R.frame(w, h, cam, L.fog, [70, 250]);
  const poses = r.cars.map((c) => carPose(T, c));
  if (R.style !== 'gen5') {   // punktljus: farkosternas munstycken och boostplattor nära kameran
    const ls = [];
    r.cars.forEach((c, i) => { if (c.out) return; const q = poses[i], k = c.boostT > 0 ? 2.2 : 1.1, cc = hex(B.COLORS[i]); ls.push([q.x - q.fx * 1.8, q.y + 0.2, q.z - q.fz * 1.8, c.boostT > 0 ? 9 : 6, cc[0] * k, cc[1] * k, cc[2] * k]); });
    for (const [f, d] of T.tr.pads) { const p = B.at(T, f * T.L); ls.push([p.x + p.rx * d, p.y + 0.8, p.z + p.rz * d, 7, 1.4, 1.1, 0.3]); }
    const c = cam.tgt; R.lights(ls.sort((a, b) => Math.hypot(a[0] - c[0], a[2] - c[2]) - Math.hypot(b[0] - c[0], b[2] - c[2])).slice(0, R.maxLights || 8));
  }
  R.draw(W.sky, model(cam.eye[0], 0, cam.eye[2]), { unlit: true, nofog: true });
  R.draw(W.skyL, model(cam.eye[0], 0, cam.eye[2]), { unlit: true, nofog: true });
  R.draw(W.ground, model());
  R.draw(W.lights, model(), { unlit: true });
  r.cars.forEach((c, i) => { if (c.out) return; const q = poses[i]; R.draw(M.cars[i], model(q.x, q.y, q.z, q.ry, 1, q.rx)); });
  for (const p of v.parts) R.draw(M.spark, model(p.x, p.y, p.z, p.life * 6, 0.12 * Math.min(1, p.life * 3)), { tint: [...p.col, 1], unlit: true });
  // additivt: munstycken, svävglöd, plattor, laddfält, hologram, väggar, trafiken, regn
  r.cars.forEach((c, i) => {
    if (c.out) return; const q = poses[i], cc = hex(B.COLORS[i]), bo = c.boostT > 0;
    R.draw(M.pool, model(q.x, q.p.y + 0.06, q.z, 0, 1.8), { tint: [...cc, 1], unlit: true, alpha: 0.35, add: true });
    for (const sx of [-0.95, 0.95]) { const ex = q.x - q.fx * 1.6 + q.fz * sx, ez = q.z - q.fz * 1.6 - q.fx * sx; R.sprite(M.spr, ex, q.y + 0.32, ez, (bo ? 1.6 : 0.9) + Math.random() * 0.2, SPR.flash, { tint: bo ? [1, 0.7, 0.4, 1] : [...cc, 1], add: true }); }
    if (bo) R.sprite(M.spr, q.x - q.fx * 3, q.y + 0.3, q.z - q.fz * 3, 2.6, SPR.boom + ((t * 20) | 0) % 4, { add: true, alpha: 0.6 });
  });
  R.draw(W.pads, model(), { unlit: true, alpha: 0.55 + 0.4 * Math.sin(t * 10), add: true });
  R.draw(W.pit, model(), { unlit: true, alpha: 0.3 + 0.2 * Math.sin(t * 4), add: true });
  R.draw(W.holo, model(), { unlit: true, alpha: 0.16 + 0.06 * Math.sin(t * 23) * Math.sin(t * 3.1), add: true });
  for (const f of v.traffic) R.sprite(M.spr, f.x, f.y, f.z, 2.2, SPR.spark, { tint: [...f.c, 1], add: true });
  R.draw(W.wall, model(), { unlit: true, alpha: 0.12, add: true });
  const cx = Math.round(cam.eye[0] / 60) * 60, cz = Math.round(cam.eye[2] / 60) * 60, ry = cam.eye[1];
  for (const [dx, dz] of [[0, 0], [60, 0], [-60, 0], [0, 60], [0, -60]]) R.draw(M.rain, model(cx + dx, ry - 18 - ((t * 22) % 30) + 30 * 0, cz + dz), { unlit: true, alpha: 0.18, add: true });
  R.finish();
  return vp;
}

/* ---------- Menyns demo: datorn kör ett lopp, kameran följer en farkost ---------- */
let demo = null;
function preview(ctx, w, h, t, api) {
  if (!ensure(api.canvas)) { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h); return; }
  if (!demo || demo.r.finished >= B.CONFIG.cars - 1 || t - demo.t0 > 120) demo = { r: B.create({ track: Math.floor(Math.random() * B.TRACKS.length), seed: (Math.random() * 1e9) >>> 0, level: 3, ai: [true] }), v: newView(), last: t, t0: t, focus: Math.floor(Math.random() * 6), ft: 9 };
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
        el('li', { text: 'Farkosten gasar själv. Styrning: Knappar (◀ ▶ på ena sidan, BOOST på den andra), En hand (allt i ett hörn, tummen kan glida mellan knapparna) eller Halvorna (håll på skärmens halvor, båda = boost). Vänd sidorna om du vill.' }),
        el('li', { text: 'Boost kostar energi.' }),
        el('li', { text: 'Väggarna och krockar tar energi. Kör över det gröna laddfältet längs vänsterkanten för att ladda.' }),
        el('li', { text: 'Gula pilar på banan ger gratis boost. Tar energin slut är du ute.' }),
        el('li', { text: 'Tre varv. Vinn mot fem datorförare – de blir bättre ju fler lopp du vinner.' }))),
      el('h3', { text: 'Styrning' }),
      el('div', { class: 'chips' }, ...[[3, 'Joystick'], [0, 'Knappar'], [1, 'En hand'], [2, 'Halvorna']].map(([k, t]) => el('button', { type: 'button', class: 'chip' + (k === ctl ? ' on' : ''), 'data-bl': 'ctl', 'data-v': String(k), 'aria-pressed': String(k === ctl), text: t })),
        ctl === 2 ? null : el('button', { type: 'button', class: 'chip' + (flip ? ' on' : ''), 'data-bl': 'flip', 'aria-pressed': String(!!flip), text: '⇄ Vänd sidorna' })),
      el('p', { class: 'muted small', text: ctl === 3 ? (flip ? 'Boost till vänster, joystick till höger.' : 'Joystick till vänster, boost till höger.') : ctl === 0 ? (flip ? '◀ ▶ till vänster, boost till höger.' : 'Boost till vänster, ◀ ▶ till höger.') : ctl === 1 ? (flip ? 'Allt i vänstra hörnet – för vänster tumme.' : 'Allt i högra hörnet – för höger tumme.') : 'Håll på vänster eller höger halva, båda samtidigt = boost.' }),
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
  // ctl: 3 = joystick (förval sedan 0.3.17, steglös som i Stålfront), 0 = knappar på var sida (◀ ▶ på ena, BOOST på andra), 1 = en hand (allt i ett hörn), 2 = halvorna. flip vänder sidorna.
  let both = false, ctl = Math.min(3, api.opt('ctl', 3)), flip = api.opt('flip', 0) ? 1 : 0;
  const key = (k, label, txt) => el('div', { class: 'bl-key ' + k, 'data-k': k, 'aria-label': label }, el('span', { 'data-no-tr': k === 'b' ? null : '', text: txt }));
  const steerPad = el('div', { class: 'bl-pad steer', role: 'group', 'aria-label': 'Styrning' }, key('l', 'Vänster', '◀'), key('r', 'Höger', '▶'));
  const boostPad = el('div', { class: 'bl-pad boostk', role: 'group', 'aria-label': 'Boost' }, key('b', 'Boost', 'BOOST'));
  const padKeys = new Map(), pads = [steerPad, boostPad];
  root.insertBefore(steerPad, panel); root.insertBefore(boostPad, panel);
  // joysticken: åt sidan styr steglöst, ju längre ut desto mer (död zon i mitten)
  const knob = el('i', { class: 'sf-knob' }), joyEl = el('div', { class: 'sf-joy bl-joy', role: 'group', 'aria-label': 'Joystick' }, knob);
  let joy = null; root.insertBefore(joyEl, panel);
  const joyAt = (e) => {
    const q = joyEl.getBoundingClientRect(), rot = rotated();
    let dx = rot ? (e.clientY - q.top) / q.height * 2 - 1 : (e.clientX - q.left) / q.width * 2 - 1, dy = rot ? (q.right - e.clientX) / q.width * 2 - 1 : (e.clientY - q.top) / q.height * 2 - 1;
    const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; }
    return { dx: Math.abs(dx) < 0.12 ? 0 : Math.sign(dx) * (Math.abs(dx) - 0.12) / 0.88, kx: dx, ky: dy };
  };
  const joyShow = () => { joyEl.classList.toggle('on', !!joy); knob.style.transform = joy ? `translate(${(joy.kx * 50).toFixed(1)}%, ${(joy.ky * 50).toFixed(1)}%)` : ''; };
  joyEl.addEventListener('pointerdown', (e) => { e.preventDefault(); api.unlock(); joy = { id: e.pointerId, ...joyAt(e) }; try { joyEl.setPointerCapture(e.pointerId); } catch { /* syntetisk */ } joyShow(); input(); });
  joyEl.addEventListener('pointermove', (e) => { if (!joy || e.pointerId !== joy.id) return; Object.assign(joy, joyAt(e)); joyShow(); input(); });
  const joyUp = (e) => { if (joy && e.pointerId === joy.id) { joy = null; joyShow(); input(); } };
  joyEl.addEventListener('pointerup', joyUp); joyEl.addEventListener('pointercancel', joyUp); joyEl.addEventListener('lostpointercapture', joyUp);
  function setCtl(c, f) {
    // Knappar: förval ◀ ▶ till höger och BOOST till vänster (0.3.16, användaren); En hand: förval högra hörnet
    ctl = c; flip = f; const steer = f ? 'left' : 'right', boost = f ? 'right' : 'left';
    steerPad.className = 'bl-pad steer ' + steer; const js = f ? 'right' : 'left'; joyEl.className = 'sf-joy bl-joy ' + js + (joy ? ' on' : '');
    boostPad.className = 'bl-pad boostk ' + (c === 1 ? steer + ' stack' : boost);
    if (c === 3) boostPad.className = 'bl-pad boostk ' + (f ? 'left' : 'right');   // joysticken till vänster som i Stålfront (0.3.18), BOOST till höger
    for (const p of pads) p.hidden = c === 2; steerPad.hidden = c === 2 || c === 3; joyEl.hidden = c !== 3; zoneL.hidden = zoneR.hidden = c !== 2; boostEl.hidden = c !== 2;   // med knappar visar boostknappen själv om den är redo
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
    r.input.steer = joy && ctl === 3 ? joy.dx : l > 0 && rr > 0 ? 0 : rr > 0 ? 1 : l > 0 ? -1 : 0;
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
