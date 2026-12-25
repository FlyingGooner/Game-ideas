// games/stalfront/models.js – Stålfronts egna lågpolygonmodeller: robot (gående och svävande), stridsvagn, svävare,
// flygare, högkvarter, utpost och staden (mark, vägar, hus med upplysta fönster). Allt byggs i koden, framåt = +z.
import { Mesh } from '../engine.js';
import { MAP, NODES, ROADS, POSTS, HQ, rng } from './sim.js';

export const TEAM = [{ main: '#3d7bff', light: '#a8ccff', dark: '#1d3a80' }, { main: '#e8463a', light: '#ffb7a8', dark: '#7a1f18' }];
const METAL = '#8b909e', DARK = '#33373f', GLASS = '#1b2238';

function walkerTorso(c) {
  const m = new Mesh();
  m.box(0, 0, 0, 1.5, 0.9, 1.3, c.main, c.light, 0.85);
  m.box(0, 0.3, 0.55, 0.8, 0.35, 0.3, GLASS);                       // ruta
  for (const x of [-0.92, 0.92]) { m.box(x, 0.15, 0, 0.42, 0.5, 0.7, c.dark); m.box(x, 0.3, 0.6, 0.18, 0.18, 1.1, DARK); }   // armar och kanoner
  m.box(-0.45, 0.9, -0.4, 0.08, 0.7, 0.08, METAL);                    // antenn
  return m;
}
function leg(c) {
  return new Mesh().box(0, -0.75, 0, 0.42, 0.75, 0.5, c.dark).box(0, -1.3, 0.05, 0.36, 0.6, 0.42, METAL).box(0, -1.4, 0.15, 0.6, 0.18, 0.95, DARK);
}
function hoverMech(c) {
  const m = new Mesh();
  m.box(0, 0.35, 0, 1.7, 0.5, 2.6, c.main, c.light, 0.8);
  m.box(0, 0.85, -0.25, 1.0, 0.4, 1.1, GLASS, GLASS, 0.75);
  for (const x of [-0.95, 0.95]) { m.box(x, 0.1, -0.7, 0.4, 0.4, 0.9, c.dark); m.box(x, 0.1, 0.8, 0.4, 0.4, 0.7, c.dark); }   // svävkuddar
  m.box(0, 0.85, 0.9, 0.2, 0.2, 1.1, DARK);
  m.box(0, 0.85, -1.15, 1.6, 0.1, 0.35, c.dark).box(-0.7, 0.85, -1.15, 0.08, 0.5, 0.35, c.dark).box(0.7, 0.85, -1.15, 0.08, 0.5, 0.35, c.dark);   // vinge bak
  return m;
}
function tankHull(c) { return new Mesh().box(0, 0.25, 0, 1.4, 0.55, 2.0, c.main, c.light, 0.85).box(-0.8, 0, 0, 0.42, 0.55, 2.2, DARK).box(0.8, 0, 0, 0.42, 0.55, 2.2, DARK); }
function tankTurret(c) { return new Mesh().box(0, 0, 0, 0.95, 0.42, 1.0, c.main, c.light, 0.8).box(0, 0.15, 0.6, 0.17, 0.17, 1.3, DARK); }
function hoverUnit(c) {
  return new Mesh().box(0, 0.3, 0, 1.0, 0.35, 1.6, c.main, c.light, 0.55).box(0, 0.62, -0.3, 0.45, 0.25, 0.6, GLASS).box(0, 0.6, -0.65, 0.08, 0.5, 0.35, c.dark)
    .box(-0.55, 0.1, 0, 0.25, 0.25, 1.3, c.dark).box(0.55, 0.1, 0, 0.25, 0.25, 1.3, c.dark);
}
function flyer(c) {
  return new Mesh().box(0, 0, 0, 0.5, 0.4, 1.7, c.main, c.light, 0.7).box(0, 0.08, -0.1, 2.4, 0.08, 0.7, c.dark).box(0, 0.08, -0.75, 1.0, 0.06, 0.35, c.dark)
    .box(0, 0.2, -0.75, 0.06, 0.45, 0.35, c.main).box(0, 0.25, 0.3, 0.3, 0.2, 0.5, GLASS);
}
function hq(c) {
  const m = new Mesh();
  m.box(0, 0, 0, 6.4, 1.1, 6.4, METAL, '#a3a8b5').box(0, 1.1, 0, 4.2, 2.6, 4.2, c.main, c.light, 0.75);
  m.cyl(0, 3.7, 0, 1.3, 0.9, c.dark, 8, 0.9).box(0, 4.6, 0, 0.12, 1.8, 0.12, METAL);
  for (const [x, z] of [[-2.6, -2.6], [2.6, -2.6], [2.6, 2.6], [-2.6, 2.6]]) m.box(x, 1.1, z, 0.7, 1.4, 0.7, c.dark, c.light);
  return m;
}
// Staden: marken i rutor, vägarna, utposternas fundament, hus och vatten utanför kartan. Fönstren ritas för sig (självlysande).
function city(blds) {
  const g = new Mesh(), lights = new Mesh(), R = rng(5), T = 4;
  g.quad([-80, -0.6, -100], [-80, -0.6, 100], [80, -0.6, 100], [80, -0.6, -100], '#0f1b33');   // vattnet
  for (const [x0, z0, x1, z1] of [[-MAP.hw - 1, -MAP.hh - 1, MAP.hw + 1, MAP.hh + 1]]) {   // kajkant
    g.box((x0 + x1) / 2, -0.6, (z0 + z1) / 2, x1 - x0, 0.3, z1 - z0, '#4a4e5a', '#4a4e5a');
  }
  for (let x = -MAP.hw; x < MAP.hw; x += T) for (let z = -MAP.hh; z < MAP.hh; z += T) {
    const c = (Math.round((x + MAP.hw) / T) + Math.round((z + MAP.hh) / T)) % 2 ? '#283042' : '#343c54';
    g.quad([x, 0, z], [x, 0, z + T], [x + T, 0, z + T], [x + T, 0, z], c);
  }
  for (const [i, j] of ROADS) {
    const a = NODES[i], b = NODES[j], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz), nx = -dz / l * 1.6, nz = dx / l * 1.6;
    g.quad([a.x + nx, 0.08, a.z + nz], [b.x + nx, 0.08, b.z + nz], [b.x - nx, 0.08, b.z - nz], [a.x - nx, 0.08, a.z - nz], '#545a6c');
    for (let k = 4; k < l - 4.5; k += 3) {   // mittlinje (inte över utposter och baser)
      const px = a.x + dx / l * k, pz = a.z + dz / l * k, ex = dx / l * 0.7, ez = dz / l * 0.7, wx = nx * 0.06, wz = nz * 0.06;
      lights.quad([px + wx, 0.16, pz + wz], [px + ex + wx, 0.16, pz + ez + wz], [px + ex - wx, 0.16, pz + ez - wz], [px - wx, 0.16, pz - wz], '#b89a3c');
    }
  }
  for (const p of POSTS) g.cyl(p.x, 0, p.z, 2.3, 0.3, METAL, 6, 2.1, '#6f7482').box(p.x, 0.3, p.z, 0.8, 2.0, 0.8, DARK, DARK, 0.6);
  for (const h of HQ) g.disc(h.x, 0.12, h.z, 9, '#262b3a', 16);
  const COLS = ['#59606f', '#6b6f7c', '#4f5566', '#706a64', '#5b6470'];
  for (const b of blds) {
    const col = COLS[Math.floor(R() * COLS.length)];
    g.box(b.x, 0, b.z, b.w, b.h, b.d, col, '#3a3f4c');
    if (b.h > 3.5) g.box(b.x + b.w * 0.15, b.h, b.z - b.d * 0.1, b.w * 0.3, 0.6, b.d * 0.3, DARK);   // takhus
    // fönsterrader på fasaderna
    for (let y = 1; y < b.h - 0.6; y += 1.3) for (const side of [0, 1, 2, 3]) {
      if (R() < 0.45) continue;
      const lit = R() < 0.7 ? '#ffd88a' : '#7fd6ff', ww = (side % 2 ? b.d : b.w) * 0.7;
      const [x, z, w, d] = side === 0 ? [b.x, b.z + b.d / 2 + 0.03, ww, 0.04] : side === 1 ? [b.x + b.w / 2 + 0.03, b.z, 0.04, ww] : side === 2 ? [b.x, b.z - b.d / 2 - 0.03, ww, 0.04] : [b.x - b.w / 2 - 0.03, b.z, 0.04, ww];
      lights.box(x, y, z, w, 0.35, d, lit);
    }
  }
  return { ground: g, lights };
}
// Himlen: en cylinder (insidan) med glöd vid horisonten, stjärnor högre upp. Ritas utan dimma och följer kameran.
export const HORIZON = [0.24, 0.11, 0.26];
function sky() {
  const m = new Mesh(), R = rng(9), n = 24, r = 150, bands = [[-20, '#3d1c42'], [0, '#3d1c42'], [14, '#5a2a52'], [32, '#24163f'], [70, '#0d0b26'], [130, '#05061a']];
  for (let i = 0; i < n; i++) {
    const a0 = i / n * Math.PI * 2, a1 = (i + 1) / n * Math.PI * 2;
    for (let b = 0; b < bands.length - 1; b++) {
      const [y0, c0] = bands[b], [y1, c1] = bands[b + 1];
      const p = (a, y) => [Math.cos(a) * r, y, Math.sin(a) * r];
      m.quad(p(a0, y0), p(a1, y0), p(a1, y1), p(a0, y1), c0, c1);   // vänd inåt
    }
  }
  for (let i = 0; i < 140; i++) {   // stjärnor
    const a = R() * Math.PI * 2, y = 40 + R() * 80, x = Math.cos(a) * (r - 2), z = Math.sin(a) * (r - 2), s = 0.25 + R() * 0.5, tx = -Math.sin(a) * s, tz = Math.cos(a) * s;
    m.quad([x - tx, y - s, z - tz], [x + tx, y - s, z + tz], [x + tx, y + s, z + tz], [x - tx, y + s, z - tz], R() < 0.2 ? '#ffe6b0' : '#dfe8ff');
  }
  // månen
  const mx = -40, my = 42, mz = -140, mr = 6;
  for (let i = 0; i < 16; i++) { const a0 = i / 16 * Math.PI * 2, a1 = (i + 1) / 16 * Math.PI * 2; m.tri([mx, my, mz], [mx + Math.cos(a0) * mr, my + Math.sin(a0) * mr, mz], [mx + Math.cos(a1) * mr, my + Math.sin(a1) * mr, mz], '#f4ecd2'); }
  return m;
}
// Stadssiluetten på andra sidan vattnet (mörka hus med några fönster).
function skyline(m, lights) {
  const R = rng(21);
  for (let i = 0; i < 90; i++) {
    const a = i / 90 * Math.PI * 2 + R() * 0.03, r = 78 + R() * 30, x = Math.cos(a) * r * 0.75, z = Math.sin(a) * r, w = 4 + R() * 7, h = 6 + R() * R() * 34;
    if (Math.abs(x) < MAP.hw + 12 && Math.abs(z) < MAP.hh + 12) continue;
    m.box(x, -0.6, z, w, h, w, R() < 0.5 ? '#1c1a33' : '#231d38', '#15142a');
    for (let k = 0; k < h / 3; k++) if (R() < 0.5) lights.box(x + (R() - 0.5) * w * 0.6, k * 3 + 1, z + (z > 0 ? -1 : 1) * (w / 2 + 0.05), 0.9, 0.5, 0.1, R() < 0.8 ? '#ffcf7a' : '#ff5fa2');
    if (h > 26) lights.box(x, h - 0.6, z, 0.4, 0.4, 0.4, '#ff3b3b');   // flyglampa
  }
}
// Gatlyktor längs vägarna: stolpe, lampa (självlysande) och var de står (för ljuspölarna).
function lamps(g, lights) {
  const out = [];
  for (const [i, j] of ROADS) {
    const a = NODES[i], b = NODES[j], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz), nx = -dz / l, nz = dx / l;
    for (let k = 7; k < l - 6; k += 11) {
      const side = (Math.round(k / 11) % 2 ? 1 : -1) * 2.2, x = a.x + dx / l * k + nx * side, z = a.z + dz / l * k + nz * side;
      g.box(x, 0, z, 0.16, 3.2, 0.16, '#3b4050');
      lights.box(x - nx * side * 0.18, 3.1, z - nz * side * 0.18, 0.5, 0.18, 0.5, '#fff1c2');
      out.push([x - nx * side * 0.5, z - nz * side * 0.5]);
    }
  }
  return out;
}
// Laddar upp alla modeller till ritaren. → {walker: [lag0, lag1], …}
export function buildModels(R, blds) {
  const per = (f) => TEAM.map((c) => R.upload(f(c)));
  const c = city(blds), lampPos = lamps(c.ground, c.lights); skyline(c.ground, c.lights);
  return {
    torso: per(walkerTorso), leg: per(leg), hoverMech: per(hoverMech), tankHull: per(tankHull), tankTurret: per(tankTurret), hover: per(hoverUnit), flyer: per(flyer), hq: per(hq),
    ground: R.upload(c.ground), lights: R.upload(c.lights),
    cap: R.upload(new Mesh().cyl(0, 0, 0, 0.55, 0.55, '#ffffff', 6, 0.3)),
    ring: R.upload(new Mesh().disc(0, 0.2, 0, 4, '#ffffff', 24, 3.75)),
    shadow: R.upload(new Mesh().disc(0, 0.22, 0, 1, '#000000', 10)),
    cube: R.upload(new Mesh().box(0, -0.5, 0, 1, 1, 1, '#ffffff')),
    sky: R.upload(sky()), lampPos,
    pool: R.upload(new Mesh().disc(0, 0.25, 0, 1, '#ffffff', 14)),   // ljuspöl (ritas med add)
  };
}
