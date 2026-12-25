// games/blixtbana/city.js – staden Neo-Tuna runt Blixtbanas banor (användarens grafikspec "Neo-Tuna", 0.3.19).
// Fem distrikt med egna färger, hus och föremål: 0 Korpspiran (svart glas, hologram), 1 Kanalkorridoren (kanal, broar,
// pråmar, dimma), 2 Kraftringen (transformatorer, vindkraftverk, godståg), 3 Smedjekärnan (tegel i stålburar, skorstenar,
// kranar, gnistor), 4 Skuggbasaren (staplade containrar, kablar, trasiga skyltar).
// Allt ritas i kod (inga bilder). Banan själv är matt och mörk med skarpa ljuslinjer; staden har detaljerna (läsbarhet i fart).
import { TEX } from '../engine.js';
import * as B from './track.js';

// Färger per distrikt: dimma/horisont, himmel (natt, marinblått/petrol), neon (tre), mark
export const LOOK = [
  { fog: [0.04, 0.05, 0.12], sky: ['#060a1c', '#0c1430', '#2a1a4a', '#04060e'], neon: ['#3d8bff', '#ff3da8', '#e8f4ff'], ground: '#090b14' },
  { fog: [0.02, 0.07, 0.09], sky: ['#03101a', '#06202a', '#164a52', '#02070a'], neon: ['#36e7e0', '#e8f4ff', '#5be7ff'], ground: '#060b0e' },
  { fog: [0.07, 0.03, 0.09], sky: ['#0a0614', '#1a0a24', '#4a1430', '#05030a'], neon: ['#ff2a2a', '#9b4bff', '#b8c0cc'], ground: '#0b0910' },
  { fog: [0.1, 0.06, 0.04], sky: ['#0c0a10', '#1e1414', '#5a2a14', '#060405'], neon: ['#ffb23d', '#ff6a1f', '#d8c8b0'], ground: '#0e0a08' },
  { fog: [0.06, 0.07, 0.04], sky: ['#080a0c', '#141a14', '#3a3a14', '#040504'], neon: ['#e8d03d', '#5bff6b', '#ff3d3d'], ground: '#0a0b08' },
];
// Kanalen (Kanalkorridoren): ett band längs x-axeln; hus ställs inte i den.
const CANAL = 22;
export function blocked(dist, x, z, w) { return dist === 1 && Math.abs(z) < CANAL + w / 2 + 2; }

const dq = (m, a, b, c, d, col) => { m.quad(a, b, c, d, col); m.quad(b, a, d, c, col); };   // tvåsidig yta
const pick = (r, a) => a[Math.floor(r() * a.length)];

// Ett hus i distriktets stil. b = { x, z, w, h, face (mot banan, eller null) }. m = meshar.
export function building(dist, m, b, r, L) {
  const { g, lights, holo, flick } = m, [n0, n1, n2] = L.neon, base = -0.6; let top = b.h, w0 = b.w;
  const windows = (h, w, step, chance, cols) => {
    for (let y = 3; y < h - 2; y += step) for (let f = 0; f < 4; f++) {
      if (r() > chance) continue;
      const c = pick(r, cols), ww = w * (0.5 + r() * 0.4), o = w / 2 + 0.04;
      const [x, z, sx, sz] = f === 0 ? [b.x, b.z + o, ww, 0.04] : f === 1 ? [b.x + o, b.z, 0.04, ww] : f === 2 ? [b.x, b.z - o, ww, 0.04] : [b.x - o, b.z, 0.04, ww];
      lights.box(x, y + base, z, sx, 0.5, sz, c);
    }
  };
  const sign = (y, hgt, c, into = holo) => {   // skylt mot banan
    if (b.face == null) return;
    const fx = Math.sin(b.face), fz = Math.cos(b.face), o = b.w / 2 + 0.3, sx = b.x + fx * o, sz = b.z + fz * o, wx = Math.cos(b.face) * 1.4, wz = -Math.sin(b.face) * 1.4;
    dq(into === holo ? lights : into, [sx - wx, y, sz - wz], [sx + wx, y, sz + wz], [sx + wx, y + hgt, sz + wz], [sx - wx, y + hgt, sz - wz], c);
  };
  if (dist === 0) {   // Korpspiran: svart glas och borstad titan, toppar som lutar mot banan, hisschakt med ljusspår
    const col = pick(r, ['#0a0c14', '#0e1018', '#121420']), h = b.h * 1.25; top = h;
    g.with(TEX.metal, () => g.box(b.x, base, b.z, b.w, h * 0.7, b.w, col, '#08090e'));
    const fx = b.face != null ? Math.sin(b.face) : 0, fz = b.face != null ? Math.cos(b.face) : 0;
    for (let k = 1; k <= 3; k++) { const o = k * b.w * 0.07; g.with(TEX.metal, () => g.box(b.x + fx * o, base + h * (0.6 + k * 0.1), b.z + fz * o, b.w * (1 - k * 0.12), h * 0.1, b.w * (1 - k * 0.12), col, '#08090e')); }   // lutar in mot banan
    windows(h, b.w, 3.2, 0.35, ['#9ab8ff', '#e8f4ff', '#4a5a8a', n1]);
    const ex = b.x + (b.w / 2 + 0.1) * (r() < 0.5 ? 1 : -1);
    lights.box(ex, base, b.z, 0.08, h, 0.6, '#2a3a6a');   // hisschakt
    m.elev.push([ex + 0.1 * Math.sign(ex - b.x), b.z, h, r() * 10, n0]);
    if (b.h > 40 && r() < 0.35) { m.pads.push([b.x, base + h + 0.1, b.z]); g.box(b.x, base + h, b.z, b.w * 0.8, 0.3, b.w * 0.8, '#1a1c24'); lights.box(b.x, base + h + 0.3, b.z, b.w * 0.5, 0.05, 0.3, '#ffffff'); }   // helikopterplatta
    sign(8 + r() * 20, 9, pick(r, [n0, n1]));
    if (r() < 0.25) { const hy = base + h + 3, hs = 12 + r() * 14; for (const [ax, az] of [[1, 0], [0, 1]]) dq(holo, [b.x - ax * hs, hy, b.z - az * hs], [b.x + ax * hs, hy, b.z + az * hs], [b.x + ax * hs, hy + hs * 2.5, b.z + az * hs], [b.x - ax * hs, hy + hs * 2.5, b.z - az * hs], pick(r, [n0, n1])); }   // 3D-hologram 30–70 m
  } else if (dist === 1) {   // Kanalkorridoren: betong, bostadsmoduler, kallt vitt ljus
    const col = pick(r, ['#2a2e34', '#24282e', '#30343a']);
    const h = b.h * 0.8; top = h;
    g.with(TEX.concrete, () => g.box(b.x, base, b.z, b.w, h, b.w, col, '#16181c'));
    windows(h, b.w, 2.8, 0.5, ['#e8f4ff', '#a8c8d8', '#6a7a88', n0]);
    if (h > 34) { const h2 = h * (0.25 + r() * 0.25), w2 = b.w * 0.62; g.with(TEX.concrete, () => g.box(b.x, base + h, b.z, w2, h2, w2, col, '#16181c')); for (let y = 2; y < h2 - 1; y += 2.8) if (r() < 0.5) lights.box(b.x, base + h + y, b.z, w2 + 0.08, 0.45, w2 * 0.6, '#e8f4ff'); top = h + h2; w0 = w2; }   // indraget torn
    sign(6 + r() * 12, 6, n0);
  } else if (dist === 2) {   // Kraftringen: låga, breda datahallar och logistikcenter med ljuslister, kylfläktar på taket
    const w = b.w * 1.4, h = Math.min(26, b.h * 0.4) + 6; top = h + 0.8; w0 = w * 0.4;
    g.with(TEX.metal, () => g.box(b.x, base, b.z, w, h, w, '#3a3e48', '#20232a'));
    for (let y = 2; y < h; y += 4) lights.box(b.x, base + y, b.z, w + 0.1, 0.2, w + 0.1, r() < 0.5 ? n1 : '#b8c0cc');
    for (let k = 0; k < 3; k++) { const fx = b.x + (k - 1) * w * 0.28; g.cyl(fx, base + h, b.z, w * 0.11, 0.8, '#2a2c34', 10); lights.disc(fx, base + h + 0.85, b.z, w * 0.09, '#5a1a1a', 10); }
    sign(4, 5, n0);
  } else if (dist === 3) {   // Smedjekärnan: rött tegel inkapslat i stålburar, gjutjärn, sotgrått
    const h = Math.min(40, b.h * 0.55) + 8, col = pick(r, ['#6a2e22', '#7a3a28', '#5a2a20']); top = h;
    g.with(TEX.brick, () => g.box(b.x, base, b.z, b.w, h, b.w, col, '#2a2420'));
    for (let k = -1; k <= 1; k += 2) for (const ax of [0, 1]) { const o = k * (b.w / 2 + 0.6); g.box(ax ? b.x + o : b.x, base, ax ? b.z : b.z + o, ax ? 0.3 : b.w + 1.4, h + 2, ax ? b.w + 1.4 : 0.3, '#2a2c30', '#2a2c30', 1); }   // stålbur
    for (let y = 6; y < h + 2; y += 6) for (const [sx, sz] of [[b.w + 1.5, 0.35], [0.35, b.w + 1.5]]) g.box(b.x, base + y, b.z, sx, 0.3, sz, '#33353a');
    windows(h, b.w, 3, 0.75, ['#ffb23d', '#ff8a3d', '#ffd08a', '#8a5a2a']);
    for (let y = 6; y < h + 2; y += 12) lights.box(b.x, base + y + 0.35, b.z, b.w + 1.55, 0.12, b.w + 1.55, n0);   // bärnstenslister längs stålburen
    if (r() < 0.5) { const cx = b.x + (r() - 0.5) * b.w * 0.5, ch = h + 20 + r() * 30; g.with(TEX.brick, () => g.cyl(cx, base + h, b.z, 1.6, ch - h, '#4a2a22', 10, 1.2)); lights.cyl(cx, base + ch - 3, b.z, 1.35, 0.5, n0, 10); m.smoke.push([cx, base + ch, b.z, 1.2]); }   // skorsten (serverkylare) med ljusring och rök
    sign(5 + r() * 8, 5, n1);
  } else {   // Skuggbasaren: containerbostäder staplade upp till 20 våningar, tvättlinor, kabelhärvor, trasiga skyltar
    const floors = Math.min(20, Math.floor(b.h / 2.6) + 2), cw = b.w; top = floors * 2.6; w0 = cw * 0.8;
    for (let f = 0; f < floors; f++) {
      const off = (r() - 0.5) * 1.6, col = pick(r, ['#6a4a1a', '#2a4a5a', '#5a2a22', '#3a4a2a', '#4a4a4a', '#7a6a2a']), y = base + f * 2.6;
      g.with(TEX.metal, () => g.box(b.x + off, y, b.z - off * 0.5, cw * (0.8 + r() * 0.3), 2.5, cw * 0.9, col, '#202020'));
      if (r() < 0.55) lights.box(b.x + off, y + 1, b.z - off * 0.5 + cw * 0.46, cw * 0.25, 0.8, 0.05, pick(r, ['#e8d03d', '#ffd8a0', '#5bff6b', '#c8a868']));
      if (r() < 0.12) { const ly = y + 2.2; lights.box(b.x + off, ly, b.z + cw * 0.5 + 0.8, cw * 0.8, 0.03, 0.03, '#3a3a3a'); for (let k = 0; k < 5; k++) lights.box(b.x + off - cw * 0.35 + k * cw * 0.17, ly - 0.6, b.z + cw * 0.5 + 0.8, 0.5, 0.6, 0.02, pick(r, ['#c84a4a', '#4a8ac8', '#e8e8e8', '#e8c84a'])); }   // tvättlina
    }
    if (b.face != null) sign(4 + r() * 14, 4 + r() * 3, pick(r, L.neon), flick);   // trasig, flimrande skylt
  }
  // Gemensamt (0.3.25, mer variation): butiker i gatuplan, saker på taket och antenner med blinkande toppljus
  if (dist !== 2) for (let f = 0; f < 4; f++) {
    if (r() < 0.35) continue;
    const o = b.w / 2 + 0.06, c = pick(r, ['#ffcf7a', '#ff7ad0', '#7affe0', '#ff9a4a', '#a0b8ff', n2]), sw = b.w * (0.35 + r() * 0.5);
    const [x, z, sx, sz] = f === 0 ? [b.x, b.z + o, sw, 0.05] : f === 1 ? [b.x + o, b.z, 0.05, sw] : f === 2 ? [b.x, b.z - o, sw, 0.05] : [b.x - o, b.z, 0.05, sw];
    lights.box(x, base + 0.3, z, sx, 2.4, sz, c);   // skyltfönster
    lights.box(x, base + 2.9, z, sx > 1 ? sx * 1.05 : 0.7, 0.35, sz > 1 ? sz * 1.05 : 0.7, pick(r, [n0, n1, '#ffffff']));   // markis med ljuslist
  }
  const ty = base + top, nC = 1 + Math.floor(r() * 4);
  for (let k = 0; k < nC; k++) {
    const ox = (r() - 0.5) * w0 * 0.6, oz = (r() - 0.5) * w0 * 0.6, kind = r();
    if (kind < 0.45) g.with(TEX.metal, () => g.box(b.x + ox, ty, b.z + oz, 1.4 + r() * 1.8, 0.9 + r(), 1.2 + r() * 1.4, '#3a3c44', '#24262c'));   // ventilation
    else if (kind < 0.7) g.cyl(b.x + ox, ty, b.z + oz, 1 + r() * 0.8, 2 + r() * 2, '#4a3a2e', 10);   // vattentank
    else { const ah = 4 + r() * 12; g.box(b.x + ox, ty, b.z + oz, 0.18, ah, 0.18, '#5a5c64'); lights.box(b.x + ox, ty + ah, b.z + oz, 0.45, 0.45, 0.45, '#ff2a2a'); }   // antenn
  }
  if (top > 50 && r() < 0.5) lights.box(b.x, ty + 0.05, b.z, w0 * 0.9, 0.12, w0 * 0.9, pick(r, [n0, n1]));   // ljuslist på takkanten
}

// Föremål längs banan och distriktets landmärken. ctx = { T, tr, hw, P, clear, r, L, m }.
export function dress(dist, ctx) {
  const { T, tr, hw, P, clear, r, L, m } = ctx, { g, lights, holo, buoys, crowd, water, fogM } = m, [n0, n1, n2] = L.neon;
  // Täta, återkommande föremål var ~30 m (fartkänsla): reklampelare, master, pyloner, stålramar, kabelstolpar
  for (let s = 6; s < T.L; s += 30) for (const sg of [1, -1]) {
    const p = P(s, sg * (hw + 3.2)), y0 = p[1] - 0.8;
    if (dist === 0) { g.with(TEX.metal, () => g.box(p[0], y0, p[2], 0.9, 11, 0.9, '#14161e')); lights.box(p[0], y0 + 3, p[2], 0.95, 6, 0.95, sg > 0 ? n0 : n1); }   // reklampelare
    else if (dist === 1) { g.box(p[0], y0, p[2], 0.35, 9, 0.35, '#3a3e44'); lights.box(p[0] - sg * 0, y0 + 9, p[2], 1.4, 0.25, 0.5, '#e8f4ff'); }   // mast med kallt ljus
    else if (dist === 2) { for (const [ox, oz] of [[-0.9, -0.9], [0.9, -0.9], [-0.9, 0.9], [0.9, 0.9]]) g.box(p[0] + ox, y0, p[2] + oz, 0.18, 16, 0.18, '#5a5e68', '#5a5e68', 1); g.box(p[0], y0 + 15, p[2], 5, 0.3, 0.4, '#5a5e68'); lights.box(p[0], y0 + 16.2, p[2], 0.4, 0.4, 0.4, n0); }   // kraftledningspylon
    else if (dist === 3) { g.box(p[0], y0, p[2], 0.5, 8, 0.5, '#2a2c30'); lights.box(p[0], y0 + 7.4, p[2], 0.7, 0.3, 0.7, n0); }   // gjutjärnsstolpe med bärnstensljus
    else { g.box(p[0], y0, p[2], 0.3, 9, 0.3, '#2a2a24'); if (sg > 0) { const q = P(s, -(hw + 3.2)); for (let k = 0; k < 3; k++) { const sag = 1.2 + k * 0.5; lights.box((p[0] + q[0]) / 2, Math.min(p[1], q[1]) + 8 - 0.8 - sag - k * 0.3, (p[2] + q[2]) / 2, Math.abs(p[0] - q[0]) + 0.1, 0.05, Math.abs(p[2] - q[2]) + 0.1, '#1a1a18'); } } }   // kabelhärvor över banan
  }
  // Portaler över banan var ~120 m: ljuslist och en fartkamera som blixtrar
  for (let s = 60; s < T.L - 20; s += 120) {
    const a = P(s, hw + 1.2), b = P(s, -hw - 1.2), top = Math.max(a[1], b[1]) + 7;
    for (const q of [a, b]) g.box(q[0], q[1] - 0.8, q[2], 0.6, top - q[1] + 0.8, 0.6, '#1e2028');
    const cx = (a[0] + b[0]) / 2, cz = (a[2] + b[2]) / 2, len = Math.hypot(a[0] - b[0], a[2] - b[2]), ang = Math.atan2(b[0] - a[0], b[2] - a[2]);
    m.gantry.push([cx, top, cz, ang, len]);
    m.cams.push([cx, top - 0.6, cz, s]);
  }
  // Slitage på banans kanter: brännmärken och skrapmärken
  for (let k = 0; k < Math.floor(T.L / 14); k++) { const s = r() * T.L, d = (r() < 0.5 ? 1 : -1) * (hw - 1 - r() * 2.5), l = 3 + r() * 6, w = 0.25 + r() * 0.6; g.quad(P(s, d + w, 0.035), P(s + l, d + w, 0.035), P(s + l, d, 0.035), P(s, d, 0.035), '#141418'); }
  // Svävande varningsbojar utanför väggarna (blinkar)
  for (let s = 0; s < T.L; s += 45) for (const sg of [1, -1]) { const p = P(s + 22, sg * (hw + 6 + r() * 3), 2.5 + r() * 1.5); buoys.box(p[0], p[1], p[2], 0.6, 0.6, 0.6, '#ff8a1f'); }
  // Publikläktare bakom kraftfältet vid start/mål: siluetter och kamerablixtar
  for (const sg of [1, -1]) for (let s = -36; s < 36; s += 2) for (let row = 0; row < 5; row++) {
    const p = P(s, sg * (hw + 2.5 + row * 1.3)), y = p[1] - 0.6 + row * 0.9;
    g.box(p[0], y - 0.9, p[2], 1.6, 0.9, 1.6, '#1a1c22');
    if (r() < 0.8) { crowd.box(p[0] + (r() - 0.5) * 0.6, y, p[2] + (r() - 0.5) * 0.6, 0.45, 0.75 + r() * 0.2, 0.4, pick(r, ['#2a2a34', '#3a2a2a', '#24303a', '#383838'])); if (r() < 0.25) m.flashes.push([p[0], y + 0.9, p[2]]); }
  }
  // Distriktens egna saker
  if (dist === 1) {   // kanalen: oljesvart vatten, kajer, broar, pråmar med bostadsmoduler och dimbankar
    water.quad([-720, -0.5, -CANAL], [-720, -0.5, CANAL], [720, -0.5, CANAL], [720, -0.5, -CANAL], '#05080a');
    for (const sg of [1, -1]) g.with(TEX.concrete, () => g.box(0, -6, sg * (CANAL + 1), 1440, 6.1, 2, '#3a3e44'));
    for (let x = -680; x <= 680; x += 80) { if (!clear(x, 0, 10)) continue; g.with(TEX.concrete, () => g.box(x, -0.6, 0, 6, 0.8, CANAL * 2 + 4, '#3a3e44')); lights.box(x - 3, 0.2, 0, 0.1, 0.1, CANAL * 2 + 4, n0); lights.box(x + 3, 0.2, 0, 0.1, 0.1, CANAL * 2 + 4, n0); }   // broar
    for (let k = 0; k < 24; k++) { const x = (r() - 0.5) * 1300, z = (r() - 0.5) * (CANAL * 1.2); if (!clear(x, z, 14)) continue; g.with(TEX.metal, () => g.box(x, -0.6, z, 14, 1.4, 5, '#1a1e22')); for (let j = 0; j < 3; j++) { g.box(x - 4 + j * 4, 0.8, z, 3.4, 2.4, 3.6, pick(r, ['#2a3a44', '#3a3a3a', '#44403a'])); lights.box(x - 4 + j * 4, 1.6, z + 1.82, 1.2, 0.7, 0.04, '#e8f4ff'); } m.drones.push([x, 6 + r() * 4, z]); }   // pråmar; drönare som skannar vattnet
    for (let x = -680; x <= 680; x += 30) fogM.quad([x, 0.4, -CANAL], [x + 30, 0.4, -CANAL], [x + 30, 0.4, CANAL], [x, 0.4, CANAL], '#6a8a94');   // låg dimma över vattnet
  }
  if (dist === 2) {   // vindkraftverk med kolfiberblad, transformatorstationer med ljusbågar, en järnväg för godståg
    for (let k = 0; k < 15; k++) { const a = r() * Math.PI * 2, d = 200 + r() * 200, x = Math.cos(a) * d * 1.4, z = Math.sin(a) * d; if (!clear(x, z, 25)) continue; g.cyl(x, -0.6, z, 1.6, 60, '#b8c0cc', 10, 0.9); m.turb.push([x, 60, z, r() * Math.PI, 1, r() * 6]); lights.box(x, 61, z, 0.6, 0.6, 0.6, n0); }
    for (let k = 0; k < 16; k++) { const x = (r() - 0.5) * 1000, z = (r() - 0.5) * 1000; if (!clear(x, z, 18)) continue; for (let j = 0; j < 4; j++) { const tx = x + (j % 2) * 6 - 3, tz = z + (j >> 1) * 6 - 3; g.with(TEX.grate, () => g.box(tx, -0.6, tz, 3.4, 4, 3.4, '#4a4e58', '#2a2c34')); g.cyl(tx, 3.4, tz, 0.3, 2.4, '#8a8e98', 6); } m.arcs.push([x, 5.5, z]); }
    const rz = 520; g.box(0, -0.6, rz, 1440, 0.4, 4, '#2a2a30'); for (const o of [-0.8, 0.8]) lights.box(0, -0.15, rz + o, 1440, 0.06, 0.08, '#4a4a58');
    m.train.push([rz, 1]); m.train.push([rz, -1]);
  }
  if (dist === 3) {   // kranar med neonkablar och gnistregn från svetsrobotar
    for (let k = 0; k < 14; k++) {
      const x = (r() - 0.5) * 950, z = (r() - 0.5) * 950; if (!clear(x, z, 22)) continue;
      const h = 34 + r() * 20, a = r() * Math.PI * 2, jx = Math.cos(a), jz = Math.sin(a);
      g.with(TEX.grate, () => g.box(x, -0.6, z, 2, h, 2, '#8a6a2a', '#8a6a2a'));
      for (let j = -6; j < 26; j += 2) g.box(x + jx * j, h - 0.6, z + jz * j, 1.2, 1.2, 1.2, '#8a6a2a');   // utliggare
      lights.box(x + jx * 18, h / 2, z + jz * 18, 0.08, h - 2, 0.08, n1);   // neonkabel ner
      m.sparks.push([x + jx * 18, 4, z + jz * 18]);
    }
  }
  if (dist === 0) {   // svävande luftskepp med strålkastare (dynamiska), fler hologram
    m.ships.push([0, 90, 0, 370, 0.02]); m.ships.push([0, 120, 0, 500, -0.014]); m.ships.push([0, 105, 0, 260, 0.017]);
  }
  // strålkastare som sveper genom molnen (alla distrikt)
  for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2 + r(), d = 340 + r() * 100; m.search.push([Math.cos(a) * d, Math.sin(a) * d, r() * 6, 0.25 + r() * 0.3]); }

  // Landmärke i linje med den längsta raksträckan (syns långt bort och visar var kurvan kommer)
  let best = [0, 0], run = 0, start = 0;
  for (let i = 0; i < T.n * 2; i++) { const k = Math.abs(T.K[i % T.n]); if (k < 1 / 260) { if (!run) start = i; run++; if (run > best[1]) best = [start, run]; } else run = 0; }
  const sEnd = (best[0] + best[1]) * T.ds, e = B.at(T, sEnd);
  let lx = e.x + e.fx * 150, lz = e.z + e.fz * 150; for (let k = 0; k < 8 && !clear(lx, lz, 40); k++) { lx += e.fx * 30; lz += e.fz * 30; }
  m.landmark = [lx, lz];
  if (dist === 0) { g.with(TEX.metal, () => g.box(lx, -0.6, lz, 24, 170, 24, '#0a0c14', '#08090e', 0.55)); for (let y = 10; y < 170; y += 8) lights.box(lx, y, lz, 24 * (1 - y / 170 * 0.45) + 0.2, 0.4, 24 * (1 - y / 170 * 0.45) + 0.2, y % 16 ? n0 : n1); for (const [ax, az] of [[1, 0], [0, 1]]) dq(holo, [lx - ax * 40, 175, lz - az * 40], [lx + ax * 40, 175, lz + az * 40], [lx + ax * 40, 255, lz + az * 40], [lx - ax * 40, 255, lz - az * 40], n1); }   // Spiran
  else if (dist === 1) { const px = -e.fz, pz = e.fx; for (const sg of [-1, 1]) { const tx = lx + px * sg * 60, tz = lz + pz * sg * 60; g.with(TEX.concrete, () => g.box(tx, -0.6, tz, 5, 70, 5, '#3a3e44')); lights.box(tx, 70, tz, 1, 1, 1, '#ff2a2a'); } for (let k = 0; k <= 24; k++) { const f = k / 24 - 0.5, y = 68 - 46 * (1 - 4 * f * f); lights.box(lx + px * f * 120, y, lz + pz * f * 120, 1.2, 0.4, 1.2, n1); lights.box(lx + px * f * 120, 22, lz + pz * f * 120, 5, 0.5, 5, n0); } }   // upplyst hängbro
  else if (dist === 2) { g.cyl(lx, -0.6, lz, 4, 150, '#c8ccd4', 12, 2); m.turb.push([lx, 150, lz, Math.atan2(-e.fx, -e.fz), 3, 0]); lights.box(lx, 151, lz, 1.5, 1.5, 1.5, n0); }   // jätteverk
  else if (dist === 3) { g.with(TEX.concrete, () => g.cyl(lx, -0.6, lz, 34, 80, '#4a4440', 20, 22)); for (const y of [20, 45, 70]) lights.cyl(lx, y, lz, 34 - y * 0.15 + 0.3, 0.8, n0, 20); m.smoke.push([lx, 80, lz, 8]); }   // kyltorn
  else { for (let f = 0; f < 22; f++) g.with(TEX.metal, () => g.box(lx + (r() - 0.5) * 3, -0.6 + f * 2.6, lz, 16, 2.5, 12, pick(r, ['#5a4a1a', '#2a4a5a', '#5a2a22']))); dq(m.flick, [lx - 22, 60, lz], [lx + 22, 60, lz], [lx + 22, 84, lz], [lx - 22, 84, lz], n1); }   // jätteskylt på containertorn
}
