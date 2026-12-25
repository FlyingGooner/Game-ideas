// games/stalfront/models.js – Stålfronts egna lågpolygonmodeller: robot (gående och svävande), stridsvagn, svävare,
// flygare, högkvarter, utpost och staden (mark, vägar, hus med upplysta fönster). Allt byggs i koden, framåt = +z.
import { Mesh, TEX, spriteMesh } from '../engine.js';
import { MAP, NODES, ROADS, POSTS, HQ, WATER, PLATS, HAZARDS, rng, inWater, heightAt } from './sim.js';

// Lagfärger enligt grafikspecen: blått/cyan mot rött/orange. Resten av världen är dämpad (asfaltgrått, mörkblått, brunt, oliv).
export const TEAM = [{ main: '#2f68c8', light: '#6fdcf0', dark: '#1a2f5c' }, { main: '#c83a26', light: '#ff9440', dark: '#5e1c12' }];
const METAL = '#7d8087', DARK = '#2e3033', GLASS = '#141a24';

function walkerTorso(c) {
  const m = new Mesh();
  m.box(0, -0.15, 0, 1.0, 0.25, 0.9, DARK);                           // midja
  m.box(0, 0, 0, 1.5, 0.9, 1.3, c.main, c.light, 0.85);
  m.box(0, 0.25, 0.5, 0.9, 0.42, 0.4, GLASS, GLASS, 0.8);              // hytt
  m.box(0, 0.05, -0.75, 1.0, 0.7, 0.5, c.dark, c.dark, 0.85);          // ryggsäck
  for (const x of [-0.25, 0.25]) m.cyl(x, 0.6, -0.95, 0.12, 0.35, METAL, 6);   // avgasrör
  for (const x of [-0.95, 0.95]) {
    m.box(x, 0.55, 0, 0.6, 0.3, 0.9, c.main, c.light, 0.8);            // axelskydd
    m.box(x, 0.05, 0.05, 0.42, 0.5, 0.7, c.dark);                      // arm
    m.box(x, 0.2, 0.65, 0.22, 0.22, 1.2, DARK); m.box(x, 0.2, 1.2, 0.3, 0.3, 0.15, METAL);   // kanon och mynning
  }
  m.box(-0.45, 0.9, -0.4, 0.06, 0.9, 0.06, METAL);                    // antenn
  // detaljer (0.3.29): fasade kanter, nitar, ventilgaller, varningsrand, hyttram, rökgranatkastare och kablar
  m.box(0, 0.9, 0, 1.2, 0.08, 1.0, c.light, c.light, 0.8);             // toppens avfasning
  for (const x of [-0.76, 0.76]) for (const z of [-0.55, 0, 0.55]) m.box(x, 0.7, z, 0.04, 0.06, 0.06, '#c8ccd4');   // nitar
  m.with(TEX.grate, () => m.box(0, 0.35, -1.01, 0.7, 0.35, 0.02, '#2a2c30'));   // ventilgaller bak
  m.with(TEX.hazard, () => m.box(0, -0.02, 0.66, 1.3, 0.1, 0.02, '#d8b020'));   // varningsrand
  m.box(0, 0.48, 0.72, 0.95, 0.05, 0.08, c.dark).box(-0.47, 0.25, 0.72, 0.05, 0.42, 0.08, c.dark).box(0.47, 0.25, 0.72, 0.05, 0.42, 0.08, c.dark);   // hyttram
  for (const x of [-0.95, 0.95]) { for (let k = 0; k < 3; k++) m.cyl(x + (k - 1) * 0.14, 0.7, -0.2, 0.05, 0.14, '#2a2c30', 6); m.box(x, 0.2, 0.25, 0.46, 0.06, 0.06, '#c8ccd4'); m.box(x * 1.06, 0.55, 0.35, 0.02, 0.18, 0.4, c.light); }   // kastare, ringar, märke
  m.cyl(0.42, 0.1, -0.98, 0.04, 0.5, '#1a1a1a', 5).cyl(-0.42, 0.1, -0.98, 0.04, 0.5, '#1a1a1a', 5);   // kablar
  return m;
}
// Lysande delar (ritas utan ljus): visir, lampor.
function walkerGlow() { return new Mesh().box(0, 0.32, 0.71, 0.7, 0.1, 0.05, '#7ff4ff').box(-0.45, 1.78, -0.4, 0.12, 0.12, 0.12, '#ff4040'); }
function hoverGlow() { const m = new Mesh(); for (const x of [-0.95, 0.95]) for (const z of [-0.7, 0.8]) m.box(x, 0.02, z, 0.32, 0.06, 0.6, '#9ff8ff'); return m.box(0, 0.6, 1.31, 1.1, 0.08, 0.04, '#fff3b0'); }
function leg(c) {
  return new Mesh().box(0, -0.75, 0, 0.42, 0.75, 0.5, c.dark).box(0, -0.95, 0.12, 0.5, 0.35, 0.4, c.main, c.light)   // lår och knäskydd
    .box(0, -1.3, 0.05, 0.36, 0.6, 0.42, METAL).box(0, -1.4, 0.15, 0.62, 0.18, 0.95, DARK).box(0, -1.4, 0.65, 0.5, 0.12, 0.2, METAL)
    .cyl(0, -0.62, -0.28, 0.07, 0.55, '#c8ccd4', 6).box(0, -0.72, 0.36, 0.3, 0.05, 0.04, '#d8b020').box(-0.23, -0.9, 0.12, 0.04, 0.28, 0.3, c.light).box(0.23, -0.9, 0.12, 0.04, 0.28, 0.3, c.light).box(0, -1.44, -0.35, 0.5, 0.1, 0.25, '#23262c');   // hydraulkolv, rand, knäkanter, häl
}
function hoverMech(c) {
  const m = new Mesh();
  m.box(0, 0.35, 0, 1.7, 0.5, 2.6, c.main, c.light, 0.8);
  m.box(0, 0.85, -0.25, 1.0, 0.4, 1.1, GLASS, GLASS, 0.75);
  for (const x of [-0.95, 0.95]) { m.box(x, 0.1, -0.7, 0.4, 0.4, 0.9, c.dark); m.box(x, 0.1, 0.8, 0.4, 0.4, 0.7, c.dark); }   // svävkuddar
  m.box(0, 0.85, 0.9, 0.2, 0.2, 1.1, DARK);
  m.box(0, 0.85, -1.15, 1.6, 0.1, 0.35, c.dark).box(-0.7, 0.85, -1.15, 0.08, 0.5, 0.35, c.dark).box(0.7, 0.85, -1.15, 0.08, 0.5, 0.35, c.dark);   // vinge bak
  m.box(0, 0.62, 0.2, 1.4, 0.05, 2.0, c.light, c.light, 0.85); m.with(TEX.hazard, () => m.box(0, 0.4, 1.31, 1.5, 0.12, 0.02, '#d8b020')); for (const x of [-0.5, 0.5]) { m.cyl(x, 0.55, -1.32, 0.13, 0.2, '#2a2c30', 8); m.box(x, 0.85, 1.4, 0.1, 0.1, 0.3, METAL); } m.with(TEX.grate, () => m.box(0, 0.62, -0.95, 0.9, 0.03, 0.4, '#2a2c30'));   // avfasning, rand, munstycken, sensorer, galler
  return m;
}
function tankHull(c) {
  const m = new Mesh().box(0, 0.25, 0, 1.4, 0.55, 2.0, c.main, c.light, 0.85).box(0, 0.25, 1.0, 1.2, 0.3, 0.3, c.dark);
  for (const x of [-0.8, 0.8]) { m.box(x, 0, 0, 0.42, 0.5, 2.2, DARK); m.box(x, 0.5, 0, 0.5, 0.08, 2.3, c.dark); for (let z = -0.9; z <= 0.95; z += 0.45) m.box(x * 1.04, 0.05, z, 0.44, 0.38, 0.14, '#23262c'); }   // band och kjol
  m.box(0, 0.54, 0, 1.2, 0.06, 1.7, c.light, c.light, 0.85);   // däckets avfasning
  m.with(TEX.grate, () => m.box(0, 0.56, -0.75, 0.9, 0.04, 0.45, '#2a2c30'));   // motorgaller
  for (const x of [-0.4, 0.4]) { m.box(x, 0.4, 1.12, 0.18, 0.1, 0.06, '#fff0c0'); m.box(x * 1.6, 0.6, -0.95, 0.08, 0.3, 0.08, '#6a5a4a'); }   // strålkastare, bensindunkar
  for (const x of [-0.8, 0.8]) for (let z = -0.9; z <= 0.95; z += 0.45) m.cyl(x * 1.1, 0.1, z, 0.13, 0.02, METAL, 7);   // hjulnav
  m.with(TEX.hazard, () => m.box(0, 0.1, 1.16, 1.15, 0.08, 0.02, '#d8b020'));
  return m.box(0, 0.8, -0.8, 0.6, 0.12, 0.4, METAL);
}
function tankTurret(c) { return new Mesh().box(0, 0, 0, 0.95, 0.42, 1.0, c.main, c.light, 0.8).box(0, 0.15, 0.6, 0.17, 0.17, 1.3, DARK).box(0, 0.15, 1.25, 0.26, 0.26, 0.2, METAL).box(-0.32, 0.42, -0.2, 0.05, 0.8, 0.05, METAL).box(0.25, 0.42, -0.15, 0.3, 0.15, 0.35, c.dark)
  .box(0, 0.08, 0.55, 0.36, 0.3, 0.12, c.dark).cyl(0, 0.15, 0.85, 0.11, 0.25, '#2a2c30', 8).box(0, -0.05, -0.62, 1.0, 0.3, 0.25, c.dark).box(-0.25, 0.42, 0.15, 0.22, 0.1, 0.22, METAL).box(-0.25, 0.52, 0.3, 0.05, 0.05, 0.3, DARK).box(0.5, 0.05, 0.1, 0.04, 0.2, 0.5, c.light).box(-0.5, 0.05, 0.1, 0.04, 0.2, 0.5, c.light); }   // mantel, rökutsug, korg bak, lucka med kulspruta, sidmärken
function hoverUnit(c) {
  return new Mesh().box(0, 0.3, 0, 1.0, 0.35, 1.6, c.main, c.light, 0.55).box(0, 0.62, -0.3, 0.45, 0.25, 0.6, GLASS).box(0, 0.6, -0.65, 0.08, 0.5, 0.35, c.dark)
    .box(-0.55, 0.1, 0, 0.25, 0.25, 1.3, c.dark).box(0.55, 0.1, 0, 0.25, 0.25, 1.3, c.dark);
}
// Motståndarens flygande farkost: kropp, cockpit, korta vingar med motorer, kanoner under nosen.
function gunship(c) {
  const m = new Mesh().box(0, 0, 0, 1.2, 0.7, 2.6, c.main, c.light, 0.7).box(0, 0.45, 0.6, 0.8, 0.4, 0.9, GLASS, GLASS, 0.7).box(0, 0.2, -1.5, 0.5, 0.35, 1.2, c.dark);
  for (const x of [-1, 1]) { m.box(x * 1.15, 0.1, -0.1, 1.2, 0.12, 1.0, c.dark); m.cyl(x * 1.6, -0.2, -0.1, 0.32, 0.7, METAL, 6); m.box(x * 0.35, -0.35, 1.2, 0.12, 0.12, 0.9, DARK); }
  m.box(0, 0.36, 0, 1.0, 0.06, 2.2, c.light, c.light, 0.85); for (const x of [-1, 1]) { m.box(x * 1.7, 0.1, -0.1, 0.05, 0.3, 0.9, c.light); m.box(x * 0.6, -0.2, 0.3, 0.2, 0.2, 0.5, '#2a2c30'); } m.with(TEX.hazard, () => m.box(0, -0.36, 0.6, 0.8, 0.02, 0.3, '#d8b020'));   // rygg, vingspetsar, raketkapslar, rand
  return m.box(0, 0.4, -2, 0.08, 0.6, 0.5, c.main).box(0, 0.15, -2.1, 1.4, 0.06, 0.35, c.dark);
}
function gunshipGlow() { const m = new Mesh(); for (const x of [-1.6, 1.6]) m.box(x, -0.25, -0.1, 0.4, 0.06, 0.4, '#ffb36b'); return m.box(0, 0.05, 1.31, 0.6, 0.12, 0.04, '#fff3b0'); }
// Tornet: fundament (i staden), huvud med kanon i ägarens färg, och skrot när det skjutits sönder.
function towerHead() { return new Mesh().box(0, 0, 0, 1.3, 0.8, 1.3, '#ffffff', '#ffffff', 0.8).box(0, 0.25, 0.8, 0.22, 0.22, 1.1, '#3a3f48').box(0, 0.8, 0, 0.1, 0.8, 0.1, METAL); }
function rubble() { const m = new Mesh(), R = rng(4); for (let i = 0; i < 7; i++) m.box((R() - 0.5) * 2, 0, (R() - 0.5) * 2, 0.4 + R() * 0.6, 0.2 + R() * 0.5, 0.4 + R() * 0.6, '#4a4d55', '#5a5d66'); return m; }
function station(type) {
  const col = type === 'repair' ? '#5dff8a' : type === 'ammo' ? '#ffd23f' : '#f2ffb8', m = new Mesh();
  if (type === 'repair') m.box(0, 0, 0, 0.9, 0.3, 0.3, col).box(0, -0.3, 0, 0.3, 0.9, 0.3, col);
  else if (type === 'ammo') m.box(0, -0.3, 0, 0.8, 0.6, 0.55, col, '#fff1a8').box(0, 0, 0, 0.82, 0.08, 0.57, '#3a3214');
  else m.cyl(0, -0.4, 0, 0.35, 0.8, col, 6, 0.05);
  return m;
}
function flyer(c) {
  return new Mesh().box(0, 0, 0, 0.5, 0.4, 1.7, c.main, c.light, 0.7).box(0, 0.08, -0.1, 2.4, 0.08, 0.7, c.dark).box(0, 0.08, -0.75, 1.0, 0.06, 0.35, c.dark)
    .box(0, 0.2, -0.75, 0.06, 0.45, 0.35, c.main).box(0, 0.25, 0.3, 0.3, 0.2, 0.5, GLASS);
}
function hq(c) {
  const m = new Mesh();
  m.box(0, 0, 0, 6.4, 1.1, 6.4, METAL, '#a3a8b5').box(0, 1.1, 0, 4.2, 2.6, 4.2, c.main, c.light, 0.75);
  m.box(0, 0, 3.2, 2.0, 1.6, 0.6, c.dark).box(0, 0, 3.5, 1.4, 1.2, 0.1, '#15171c');   // port
  m.cyl(0, 3.7, 0, 1.3, 0.9, c.dark, 8, 0.9).box(0, 4.6, 0, 0.12, 1.8, 0.12, METAL);
  for (const [x, z] of [[-2.6, -2.6], [2.6, -2.6], [2.6, 2.6], [-2.6, 2.6]]) m.box(x, 1.1, z, 0.7, 1.4, 0.7, c.dark, c.light).box(x, 2.5, z, 0.9, 0.2, 0.9, METAL);
  return m;
}
function hqGlow(c) {
  const m = new Mesh(); for (const z of [-2.13, 2.13]) m.box(0, 2.2, z, 3.2, 0.12, 0.05, c.light); for (const x of [-2.13, 2.13]) m.box(x, 2.2, 0, 0.05, 0.12, 3.2, c.light);
  return m.box(0, 0.9, 3.56, 1.2, 0.1, 0.05, '#fff3b0');
}
function dish() { return new Mesh().box(0, 0, 0, 0.12, 0.4, 0.12, METAL).box(0, 0.4, 0, 1.3, 0.55, 0.12, '#c9ced8', '#c9ced8', 0.8).box(0, 0.65, 0.25, 0.08, 0.08, 0.5, DARK); }
function beacon() { return new Mesh().box(0, 0, 0, 0.3, 0.3, 0.3, '#ffffff'); }
function waterGlint() {
  const m = new Mesh(), R = rng(31);
  for (let i = 0; i < 260; i++) {
    let x = (R() - 0.5) * 210, z = (R() - 0.5) * 270;
    if (Math.abs(x) < MAP.hw + 2 && Math.abs(z) < MAP.hh + 2 && !inWater(x, z)) continue;
    const w = 1 + R() * 3; m.quad([x - w, -0.25, z], [x - w, -0.25, z + 0.15], [x + w, -0.25, z + 0.15], [x + w, -0.25, z], '#6f8aa6');
  }
  return m;
}
// Staden: marken i rutor, vägarna, utposternas fundament, hus och vatten utanför kartan. Fönstren ritas för sig (självlysande).
function city(blds) {
  const g = new Mesh(), lights = new Mesh(), R = rng(5), T = 4, fires = [];   // fires: [x, y, z, storlek] – bränder som ritas i spelet
  g.quad([-120, -0.6, -150], [-120, -0.6, 150], [120, -0.6, 150], [120, -0.6, -150], '#0b141c');   // vattnet (mörkt, smutsigt)
  const inW = (x, z) => WATER.some((r) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1);
  const wet = (x0, z0, x1, z1) => WATER.some((r) => x1 > r.x0 && x0 < r.x1 && z1 > r.z0 && z0 < r.z1);
  // kajkanter: runt kartan och runt vattnet (betong från vattenytan upp till marken, båda sidor)
  const wall = (x0, z0, x1, z1) => g.with(TEX.concrete, () => { const q = [[x0, -0.6, z0], [x1, -0.6, z1], [x1, 0, z1], [x0, 0, z0]]; g.quad(...q, '#46474a'); g.quad(q[3], q[2], q[1], q[0], '#46474a'); });
  const W = MAP.hw, H = MAP.hh;
  wall(-W, -H, W, -H); wall(W, -H, W, H); wall(W, H, -W, H); wall(-W, H, -W, -H);
  for (const r of WATER) {
    const x0 = Math.max(-W, r.x0), x1 = Math.min(W, r.x1), z0 = Math.max(-H, r.z0), z1 = Math.min(H, r.z1);
    if (z0 > -H) wall(x0, z0, x1, z0); if (z1 < H) wall(x0, z1, x1, z1); if (x0 > -W) wall(x0, z0, x0, z1); if (x1 < W) wall(x1, z0, x1, z1);
  }
  // marken: asfalt med fläckar av jord i brunt och oliv (rutor som når vattnet delas i bitar om 1 m)
  for (let x = -W; x < W; x += T) for (let z = -H; z < H; z += T) {
    const tw = Math.min(T, W - x), td = Math.min(T, H - z);
    const r = R(), dirt = r < 0.22, c = dirt ? (r < 0.11 ? '#3b3a2a' : '#40372c') : (Math.round((x + W) / T) + Math.round((z + H) / T)) % 2 ? '#35373a' : '#3c3e42';
    g.mat = dirt ? TEX.dirt : TEX.asphalt;
    if (!wet(x, z, x + tw, z + td)) g.quad([x, 0, z], [x, 0, z + td], [x + tw, 0, z + td], [x + tw, 0, z], c);
    else for (let i = 0; i < tw; i++) for (let j = 0; j < td; j++) if (!inW(x + i + 0.5, z + j + 0.5)) { const a = Math.min(1, tw - i), b = Math.min(1, td - j); g.quad([x + i, 0, z + j], [x + i, 0, z + j + b], [x + i + a, 0, z + j + b], [x + i + a, 0, z + j], c); }
    g.mat = 0;
  }
  // vattenpölar på marken (mörkblå, glänser lite)
  for (let i = 0; i < 70; i++) {
    const x = (R() - 0.5) * MAP.hw * 2, z = (R() - 0.5) * MAP.hh * 2, r = 0.6 + R() * 1.4;
    if (inWater(x, z) || heightAt(x, z) > 0) continue;
    g.disc(x, 0.03, z, r, '#1a2230', 7); g.disc(-x, 0.03, -z, r, '#1a2230', 7);
  }
  for (const [i, j] of ROADS) {
    const a = NODES[i], b = NODES[j], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz), nx = -dz / l * 1.6, nz = dx / l * 1.6;
    g.mat = TEX.asphalt;   // vägen i bitar om 3 m (affina texturer blir för sneda på långa trianglar)
    const nSeg = Math.ceil(l / 3);
    for (let q = 0; q < nSeg; q++) {
      const u0 = q / nSeg, u1 = (q + 1) / nSeg, P0 = [a.x + dx * u0, a.z + dz * u0], P1 = [a.x + dx * u1, a.z + dz * u1];
      g.quad([P0[0] + nx, 0.08, P0[1] + nz], [P1[0] + nx, 0.08, P1[1] + nz], [P1[0] - nx, 0.08, P1[1] - nz], [P0[0] - nx, 0.08, P0[1] - nz], '#4a4b4d');
    }
    g.mat = 0;
    // trottoarer med kantsten längs vägen (inte över korsningar, broar eller plattan)
    for (const sg of [-1, 1]) {
      const ox = nx / 1.6 * sg, oz = nz / 1.6 * sg, segs = Math.ceil(l / 3);
      for (let q = 1; q < segs - 1; q++) {
        const u0 = q / segs, u1 = (q + 1) / segs, x0 = a.x + dx * u0, z0 = a.z + dz * u0, x1 = a.x + dx * u1, z1 = a.z + dz * u1;
        const xs = [x0 + ox * 2.4, x1 + ox * 2.4, x0, x1], zs = [z0 + oz * 2.4, z1 + oz * 2.4, z0, z1];
        if (wet(Math.min(...xs) - 1, Math.min(...zs) - 1, Math.max(...xs) + 1, Math.max(...zs) + 1) || heightAt(xs[0], zs[0]) > 0 || heightAt(xs[1], zs[1]) > 0 || HAZARDS.some((h) => Math.hypot(h.x - xs[0], h.z - zs[0]) < 3)) continue;
        const P = (x, z, o, y) => [x + ox * o, y, z + oz * o];
        const q4 = [P(x0, z0, 1.6, 0.14), P(x1, z1, 1.6, 0.14), P(x1, z1, 2.6, 0.14), P(x0, z0, 2.6, 0.14)];
        g.with(TEX.concrete, () => { g.quad(...q4, '#505255'); g.quad(q4[3], q4[2], q4[1], q4[0], '#505255'); });   // båda sidor (bara den uppåt syns)
        g.quad(P(x0, z0, 1.6, 0), P(x1, z1, 1.6, 0), P(x1, z1, 1.6, 0.14), P(x0, z0, 1.6, 0.14), '#6a6c70'); g.quad(P(x0, z0, 1.6, 0.14), P(x1, z1, 1.6, 0.14), P(x1, z1, 1.6, 0), P(x0, z0, 1.6, 0), '#6a6c70');   // kantsten
      }
    }
    for (let k = 4; k < l - 4.5; k += 3) {   // mittlinje (inte över utposter och baser)
      const px = a.x + dx / l * k, pz = a.z + dz / l * k, ex = dx / l * 0.7, ez = dz / l * 0.7, wx = nx * 0.06, wz = nz * 0.06;
      lights.quad([px + wx, 0.16, pz + wz], [px + ex + wx, 0.16, pz + ez + wz], [px + ex - wx, 0.16, pz + ez - wz], [px - wx, 0.16, pz - wz], '#9c8640');
    }
  }
  // broar: sidor och räcken där vägarna går över floderna
  // (vägens del över vattnet: t-intervallet där sträckan ligger i vattnets rektangel, i bitar om ca 1,5 m; inte under plattor)
  for (const [i, j] of ROADS) {
    const a = NODES[i], b = NODES[j], dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz);
    const span = (p, d, lo, hi) => (Math.abs(d) < 1e-9 ? (p > lo && p < hi ? [-Infinity, Infinity] : [1, 0]) : [Math.min((lo - p) / d, (hi - p) / d), Math.max((lo - p) / d, (hi - p) / d)]);
    for (const r of WATER) {
      const sx = span(a.x, dx, r.x0 - 0.4, r.x1 + 0.4), sz = span(a.z, dz, r.z0 - 0.4, r.z1 + 0.4), t0 = Math.max(0, sx[0], sz[0]), t1 = Math.min(1, sx[1], sz[1]);
      if (t1 <= t0) continue;
      const n = Math.max(1, Math.round((t1 - t0) * L / 1.5)), nx = -dz / L * 1.9, nz = dx / L * 1.9;
      for (let k = 0; k < n; k++) {
        const u0 = t0 + (t1 - t0) * k / n, u1 = t0 + (t1 - t0) * (k + 1) / n, p0 = { x: a.x + dx * u0, z: a.z + dz * u0 }, p1 = { x: a.x + dx * u1, z: a.z + dz * u1 };
        if (heightAt((p0.x + p1.x) / 2, (p0.z + p1.z) / 2) > 0.3) continue;
        const wall = (sg, y0, y1, col) => { const q = [[p0.x + nx * sg, y0, p0.z + nz * sg], [p1.x + nx * sg, y0, p1.z + nz * sg], [p1.x + nx * sg, y1, p1.z + nz * sg], [p0.x + nx * sg, y1, p0.z + nz * sg]]; g.quad(...q, col); g.quad(q[3], q[2], q[1], q[0], col); };
        g.with(TEX.grate, () => g.quad([p0.x + nx, 0.07, p0.z + nz], [p1.x + nx, 0.07, p1.z + nz], [p1.x - nx, 0.07, p1.z - nz], [p0.x - nx, 0.07, p0.z - nz], '#55504a'));
        g.with(TEX.concrete, () => { for (const sg of [-1, 1]) wall(sg, -0.6, 0.07, '#3a3530'); });
        g.with(TEX.hazard, () => { for (const sg of [-1, 1]) wall(sg * 1.02, 0.07, 0.55, '#8a7a3a'); });
      }
    }
  }
  // plattorna med ramper (och pelare under höga plattor över vatten)
  const both = (q, col) => { g.quad(...q, col); g.quad(q[3], q[2], q[1], q[0], col); };
  for (const p of PLATS) {
    g.with(TEX.concrete, () => g.box(p.x, inW(p.x, p.z) ? -0.6 : 0, p.z, p.w * 2, p.h + (inW(p.x, p.z) ? 0.6 : 0), p.d * 2, '#4a463e', '#3a3833'));
    g.with(TEX.metal, () => { const nx = Math.max(1, Math.round(p.w / 2.5)), nz = Math.max(1, Math.round(p.d / 2.5)), sx = p.w * 2 / nx, sz = p.d * 2 / nz; for (let a = 0; a < nx; a++) for (let b = 0; b < nz; b++) { const x = p.x - p.w + a * sx, z = p.z - p.d + b * sz; g.quad([x, p.h + 0.12, z], [x, p.h + 0.12, z + sz], [x + sx, p.h + 0.12, z + sz], [x + sx, p.h + 0.12, z], (a + b) % 2 ? '#575a4c' : '#5d5f52'); } });   // plåtgolv i rutor
    g.with(TEX.hazard, () => {
      if (!p.ramps.some((r) => r.ax === 'z')) for (const sz of [-1, 1]) g.box(p.x, p.h, p.z + sz * p.d, p.w * 2 + 0.2, 0.12, 0.3, '#8a7a3a');
      if (!p.ramps.some((r) => r.ax === 'x')) for (const sx of [-1, 1]) g.box(p.x + sx * p.w, p.h, p.z, 0.3, 0.12, p.d * 2 + 0.2, '#8a7a3a');
    });
    for (const r of p.ramps) {
      const hw = r.ax === 'x' ? p.w : p.d, o = r.o || 0, h = p.h + 0.02, w = r.rw, L = r.len;
      const Pt = (u, v, y) => (r.ax === 'x' ? [p.x + r.sg * u, y, p.z + o + v] : [p.x + o + v, y, p.z + r.sg * u]);
      g.with(TEX.grate, () => both([Pt(hw, -w, h), Pt(hw, w, h), Pt(hw + L, w, 0.03), Pt(hw + L, -w, 0.03)], '#57534a'));
      for (const v of [-w, w]) { const tri = [Pt(hw, v, 0), Pt(hw + L, v, 0), Pt(hw, v, h)]; g.tri(...tri, '#3a3833'); g.tri(tri[2], tri[1], tri[0], '#3a3833'); }
      for (let k = 0.4; k < L; k += 0.7) { const y = h * (1 - k / L) + 0.02; both([Pt(hw + k, -w + 0.1, y), Pt(hw + k, w - 0.1, y), Pt(hw + k + 0.15, w - 0.1, y - 0.01), Pt(hw + k + 0.15, -w + 0.1, y - 0.01)], '#77715f'); }   // räfflor
    }
  }
  // gasventiler: galler i en gul-svart ring (lågan ritas i spelet)
  for (const h of HAZARDS) {
    g.with(TEX.grate, () => g.disc(h.x, 0.1, h.z, 1.6, '#2a2624', 10));
    g.with(TEX.hazard, () => g.disc(h.x, 0.11, h.z, 2.3, '#8a7a3a', 14, 1.7));
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + 0.4; g.box(h.x + Math.cos(a) * 1.1, 0.1, h.z + Math.sin(a) * 1.1, 0.35, 0.3, 0.35, '#3a3430'); }
  }
  g.with(TEX.metal, () => { for (const p of POSTS) { const y = heightAt(p.x, p.z); g.cyl(p.x, y, p.z, 2.0, 0.3, METAL, 6, 1.8, '#5f6268').box(p.x, y + 0.3, p.z, 0.9, 1.6, 0.9, DARK, DARK, 0.7); } });
  g.with(TEX.grate, () => { for (const h of HQ) g.disc(h.x, 0.12, h.z, 9, '#2a2c30', 16); });
  // husen: betong, tegel och fasader i grått, brunt, oliv och mörkblått
  const COLS = [['#4d5056', TEX.facade], ['#5a4a3c', TEX.brick], ['#4a4f3a', TEX.concrete], ['#36405a', TEX.facade], ['#55504a', TEX.concrete], ['#4f3e34', TEX.brick]];
  for (const b of blds) {
    if (b.style === 'tank') {   // oljecistern: rund, med gul rand och stege
      g.with(TEX.metal, () => g.cyl(b.x, 0, b.z, b.w / 2, b.h, '#7a7a72', 12, b.w / 2, '#5a5a54'));
      g.with(TEX.hazard, () => g.cyl(b.x, b.h * 0.7, b.z, b.w / 2 + 0.03, 0.35, '#8a7a3a', 12, b.w / 2 + 0.03));
      g.box(b.x + b.w / 2 + 0.05, 0, b.z, 0.1, b.h, 0.4, DARK); lights.box(b.x, b.h + 0.05, b.z, 0.2, 0.2, 0.2, '#ff3b3b');
      continue;
    }
    if (b.style === 'pipe') {   // rörbrygga: två rör på ben
      const long = b.w > b.d;
      for (const k of [-0.18, 0.18]) g.with(TEX.metal, () => g.box(b.x + (long ? 0 : k), 0.75, b.z + (long ? k : 0), long ? b.w : 0.32, 0.32, long ? 0.32 : b.d, '#6b6a60', '#4a4944'));
      for (let u = -0.5; u <= 0.5; u += 0.25) g.box(b.x + (long ? u * (b.w - 0.3) : 0), 0, b.z + (long ? 0 : u * (b.d - 0.3)), 0.15, 1.1, 0.15, DARK);
      continue;
    }
    const [col, tx] = COLS[Math.floor(R() * COLS.length)];
    g.with(tx, () => g.box(b.x, 0, b.z, b.w, b.h, b.d, col, '#34363a'));
    if (b.h > 3.5 && R() < 0.4) {   // ruin: sönderskjuten topp med taggiga betongbitar, armeringsjärn, sotig – brinner ibland
      for (let k = 0; k < 5; k++) { const w = b.w * (0.2 + R() * 0.3), d = b.d * (0.2 + R() * 0.3), x = b.x + (R() - 0.5) * (b.w - w), z = b.z + (R() - 0.5) * (b.d - d); g.with(tx, () => g.box(x, b.h, z, w, 0.3 + R() * 1.8, d, col, '#2a2826')); }
      for (let k = 0; k < 6; k++) g.box(b.x + (R() - 0.5) * b.w * 0.9, b.h, b.z + (R() - 0.5) * b.d * 0.9, 0.05, 0.6 + R() * 1.2, 0.05, '#5a3a2a');
      g.box(b.x, b.h * 0.55, b.z + b.d / 2 + 0.02, b.w * 0.7, b.h * 0.35, 0.02, '#141210');   // sotfläck
      if (R() < 0.45) fires.push([b.x + (R() - 0.5) * b.w * 0.5, b.h + 0.3, b.z + (R() - 0.5) * b.d * 0.5, 1 + R() * 0.6]);
      for (let y = 1; y < b.h - 1; y += 1.3) for (const side of [0, 1, 2, 3]) {   // tomma, svarta fönster
        if (R() < 0.4) continue; const ww = (side % 2 ? b.d : b.w) * 0.7;
        const [x, z, w, d] = side === 0 ? [b.x, b.z + b.d / 2 + 0.03, ww, 0.04] : side === 1 ? [b.x + b.w / 2 + 0.03, b.z, 0.04, ww] : side === 2 ? [b.x, b.z - b.d / 2 - 0.03, ww, 0.04] : [b.x - b.w / 2 - 0.03, b.z, 0.04, ww];
        if (R() < 0.12) lights.box(x, y, z, w, 0.35, d, '#c0502a'); else g.box(x, y, z, w, 0.35, d, '#0e0d0c');   // någon glöd där inne
      }
      continue;
    }
    g.with(TEX.metal, () => g.box(b.x, b.h, b.z, b.w + 0.1, 0.25, b.d + 0.1, '#2a2b2e'));   // takkant
    if (b.h > 3.5) g.box(b.x + b.w * 0.15, b.h, b.z - b.d * 0.1, b.w * 0.3, 0.6, b.d * 0.3, DARK);   // takhus
    if (b.h > 7) g.with(tx, () => g.box(b.x - b.w * 0.1, b.h + 0.25, b.z + b.d * 0.05, b.w * 0.6, b.h * 0.35, b.d * 0.6, col, '#34363a'));   // indragen överdel på höga hus
    if (b.h > 4 && b.h < 8 && R() < 0.35) {   // takskylt på stolpar, svagt upplyst
      const sw = b.w * 0.8, sy = b.h + 0.25;
      for (const sx of [-sw / 2 + 0.1, sw / 2 - 0.1]) g.box(b.x + sx, sy, b.z, 0.08, 1, 0.08, DARK);
      lights.box(b.x, sy + 1, b.z, sw, 0.9, 0.08, ['#7a2a24', '#5a2a20', '#7a5a24', '#3a2a24'][Math.floor(R() * 4)]);
    }
    if (R() < 0.5) g.cyl(b.x - b.w * 0.2, b.h + 0.25, b.z + b.d * 0.2, 0.45, 0.9, '#6b5b4b', 6, 0.45, '#4d4237');   // vattentank
    if (R() < 0.6) g.box(b.x + b.w * 0.25, b.h + 0.25, b.z + b.d * 0.25, 0.6, 0.4, 0.5, '#8a8f99');   // fläkt
    if (b.h > 6 && R() < 0.6) { g.box(b.x, b.h + 0.25, b.z, 0.06, 2.2, 0.06, METAL); lights.box(b.x, b.h + 2.45, b.z, 0.18, 0.18, 0.18, '#ff3b3b'); }
    if (R() < 0.12) {   // trasig skylt på en fasad (rött och bärnsten)
      const neon = ['#a8302a', '#b0602a'][Math.floor(R() * 2)], y = 1.2 + R() * Math.max(0.5, b.h - 2.5);
      lights.box(b.x, y, b.z + b.d / 2 + 0.06, b.w * 0.55, 0.45, 0.06, neon);
    }
    // fönsterrader på fasaderna
    for (let y = 1; y < b.h - 0.6; y += 1.3) for (const side of [0, 1, 2, 3]) {
      if (R() < 0.45) continue;
      const ww = (side % 2 ? b.d : b.w) * 0.7, r = R();
      const [x, z, w, d] = side === 0 ? [b.x, b.z + b.d / 2 + 0.03, ww, 0.04] : side === 1 ? [b.x + b.w / 2 + 0.03, b.z, 0.04, ww] : side === 2 ? [b.x, b.z - b.d / 2 - 0.03, ww, 0.04] : [b.x - b.w / 2 - 0.03, b.z, 0.04, ww];
      if (r < 0.35) lights.box(x, y, z, w, 0.35, d, r < 0.27 ? '#a8844a' : '#8a3a28'); else g.box(x, y, z, w, 0.35, d, '#141416');   // de flesta mörka (strömmen borta)
    }
  }
  // krigszonen: utbrända bilar längs vägarna, grushögar, stridsvagnshinder och taggtrådsstängsel runt kartan
  const free = (x, z, m) => !WATER.some((r) => x > r.x0 - m && x < r.x1 + m && z > r.z0 - m && z < r.z1 + m) && heightAt(x, z) <= 0 && !blds.some((b) => Math.abs(b.x - x) < b.w / 2 + m && Math.abs(b.z - z) < b.d / 2 + m) && !HAZARDS.some((h) => Math.hypot(h.x - x, h.z - z) < 3.5) && !POSTS.some((p) => Math.hypot(p.x - x, p.z - z) < 4.5) && !HQ.some((h) => Math.hypot(h.x - x, h.z - z) < 10);
  const wreck = (x, z, along) => {
    const [w, d] = along ? [1.9, 0.95] : [0.95, 1.9];
    g.with(TEX.metal, () => { g.box(x, 0.12, z, w, 0.5, d, '#2e2420', '#3a2c24'); g.box(x + (along ? -0.15 : 0), 0.62, z + (along ? 0 : -0.15), w * (along ? 0.5 : 0.9), 0.35, d * (along ? 0.9 : 0.5), '#241c18'); });
    for (const [ox, oz] of [[-0.6, -0.4], [0.6, -0.4], [-0.6, 0.4], [0.6, 0.4]]) g.box(x + (along ? ox : oz), 0, z + (along ? oz : ox), 0.25, 0.22, 0.25, '#151312');
    g.box(x, 0.63, z, w * 0.3, 0.02, d * 0.3, '#5a2e1c');   // rost
    if (R() < 0.3) fires.push([x, 0.8, z, 0.7]);
  };
  for (const [i, j] of ROADS) {
    const a = NODES[i], b = NODES[j], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz), nx = -dz / l, nz = dx / l, along = Math.abs(dx) > Math.abs(dz);
    for (let k = 6; k < l - 5; k += 8) if (R() < 0.45) { const sd = R() < 0.5 ? -3.3 : 3.3, x = a.x + dx / l * k + nx * sd, z = a.z + dz / l * k + nz * sd; if (free(x, z, 1.2)) wreck(x, z, along); }
  }
  for (let i = 0; i < 40; i++) {   // grushögar och skrot
    const x = (R() - 0.5) * MAP.hw * 1.9, z = (R() - 0.5) * MAP.hh * 1.9;
    if (!free(x, z, 1) || ROADS.some(([a, b]) => { const A = NODES[a], B = NODES[b], ddx = B.x - A.x, ddz = B.z - A.z, t = Math.max(0, Math.min(1, ((x - A.x) * ddx + (z - A.z) * ddz) / (ddx * ddx + ddz * ddz))); return Math.hypot(x - A.x - ddx * t, z - A.z - ddz * t) < 3; })) continue;
    for (const sg of [1, -1]) for (let k = 0; k < 5; k++) g.with(TEX.concrete, () => g.box(sg * x + (R() - 0.5) * 1.6, 0, sg * z + (R() - 0.5) * 1.6, 0.3 + R() * 0.6, 0.15 + R() * 0.45, 0.3 + R() * 0.6, '#3e3a36', '#4a4540'));
  }
  const W2 = MAP.hw - 0.6, H2 = MAP.hh - 0.6;
  const fence = (x0, z0, x1, z1) => {   // stolpar och två rader taggtråd
    const l = Math.hypot(x1 - x0, z1 - z0), n = Math.round(l / 3);
    for (let k = 0; k <= n; k++) { const x = x0 + (x1 - x0) * k / n, z = z0 + (z1 - z0) * k / n; if (!WATER.some((r) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1)) g.box(x, 0, z, 0.1, 1.5, 0.1, '#3a302a'); }
    for (const y of [0.7, 1.3]) { const xs = Math.abs(x1 - x0) > 0.1; g.box((x0 + x1) / 2, y, (z0 + z1) / 2, xs ? l : 0.03, 0.03, xs ? 0.03 : l, '#5a524a'); }
  };
  fence(-W2, -H2, W2, -H2); fence(-W2, H2, W2, H2); fence(-W2, -H2, -W2, H2); fence(W2, -H2, W2, H2);
  for (let i = 0; i < 26; i++) {   // stridsvagnshinder (tre korslagda balkar) innanför stängslet
    const side = i % 4, u = R() * 2 - 1, x = side < 2 ? u * (MAP.hw - 2) : (side === 2 ? -1 : 1) * (MAP.hw - 2), z = side < 2 ? (side === 0 ? -1 : 1) * (MAP.hh - 2) : u * (MAP.hh - 2);
    if (!free(x, z, 1)) continue;
    for (const [w, h, d, y] of [[1.4, 0.18, 0.18, 0.5], [0.18, 0.18, 1.4, 0.5], [0.18, 1.2, 0.18, 0]]) g.box(x, y, z, w, h, d, '#4a3428', '#5a4030');
  }
  return { ground: g, lights, fires };
}
// Himlen: en cylinder (insidan) med glöd vid horisonten, stjärnor högre upp. Ritas utan dimma och följer kameran.
export const HORIZON = [0.1, 0.075, 0.068];   // dimman: tät, mörk, brunröd av rök och brand (0.3.9)
function sky() {
  const m = new Mesh(), R = rng(9), n = 28, r = 230, bands = [[-20, '#1a1311'], [0, '#2c1712'], [9, '#4e2316'], [22, '#2a1715'], [55, '#0f0b0c'], [130, '#050405']];   // brandglöd vid horisonten (staden brinner), svart rök högre upp
  for (let i = 0; i < n; i++) {
    const a0 = i / n * Math.PI * 2, a1 = (i + 1) / n * Math.PI * 2;
    for (let b = 0; b < bands.length - 1; b++) {
      const [y0, c0] = bands[b], [y1, c1] = bands[b + 1];
      const p = (a, y) => [Math.cos(a) * r, y, Math.sin(a) * r];
      m.quad(p(a0, y0), p(a1, y0), p(a1, y1), p(a0, y1), c0, c1);   // vänd inåt
    }
  }
  for (let i = 0; i < 35; i++) {   // några få stjärnor genom röken
    const a = R() * Math.PI * 2, y = 40 + R() * 80, x = Math.cos(a) * (r - 2), z = Math.sin(a) * (r - 2), s = 0.25 + R() * 0.5, tx = -Math.sin(a) * s, tz = Math.cos(a) * s;
    m.quad([x - tx, y - s, z - tz], [x + tx, y - s, z + tz], [x + tx, y + s, z + tz], [x - tx, y + s, z - tz], R() < 0.3 ? '#6a4a40' : '#4a4a52');
  }
  // månen
  const mx = -40, my = 42, mz = -140, mr = 6;
  for (let i = 0; i < 16; i++) { const a0 = i / 16 * Math.PI * 2, a1 = (i + 1) / 16 * Math.PI * 2; m.tri([mx, my, mz], [mx + Math.cos(a0) * mr, my + Math.sin(a0) * mr, mz], [mx + Math.cos(a1) * mr, my + Math.sin(a1) * mr, mz], '#7a4a3a'); }   // blodröd måne bakom röken
  return m;
}
// Stadssiluetten på andra sidan vattnet (mörka hus med några fönster).
function skyline(m, lights) {
  const R = rng(21);
  for (let i = 0; i < 130; i++) {
    const a = i / 130 * Math.PI * 2 + R() * 0.03, r = 105 + R() * 45, x = Math.cos(a) * r * 0.75, z = Math.sin(a) * r, w = 5 + R() * 9, h = 8 + R() * R() * 48;
    if (Math.abs(x) < MAP.hw + 12 && Math.abs(z) < MAP.hh + 12) continue;
    m.box(x, -0.6, z, w, h, w, R() < 0.5 ? '#16141a' : '#1b1614', '#100e0e');
    if (R() < 0.4) for (let k = 0; k < 3; k++) m.box(x + (R() - 0.5) * w * 0.6, h - 0.6, z + (R() - 0.5) * w * 0.6, w * 0.3, R() * 5, w * 0.3, '#16141a');   // sönderskjutna toppar
    if (R() < 0.25) lights.box(x, R() * h * 0.6, z + (z > 0 ? -1 : 1) * (w / 2 + 0.1), w * 0.8, 1.5 + R() * 3, 0.1, R() < 0.5 ? '#a8401c' : '#7a2a14');   // brinnande våningar på andra sidan vattnet
    for (let k = 0; k < h / 3; k++) if (R() < 0.5) lights.box(x + (R() - 0.5) * w * 0.6, k * 3 + 1, z + (z > 0 ? -1 : 1) * (w / 2 + 0.05), 0.9, 0.5, 0.1, R() < 0.85 ? '#5a4430' : '#8a3020');
    if (h > 30) lights.box(x, h - 0.6, z, 0.4, 0.4, 0.4, '#ff3b3b');   // flyglampa
  }
}
// Gatlyktor längs vägarna: stolpe, lampa (självlysande) och var de står (för ljuspölarna).
function lamps(g, lights) {
  const out = [];
  for (const [i, j] of ROADS) {
    const a = NODES[i], b = NODES[j], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz), nx = -dz / l, nz = dx / l;
    for (let k = 7; k < l - 6; k += 11) {
      const side = (Math.round(k / 11) % 2 ? 1 : -1) * 2.2, x = a.x + dx / l * k + nx * side, z = a.z + dz / l * k + nz * side;
      if (WATER.some((r) => x > r.x0 - 0.3 && x < r.x1 + 0.3 && z > r.z0 - 0.3 && z < r.z1 + 0.3) || heightAt(x, z) > 0) continue;
      g.box(x, 0, z, 0.16, 3.2, 0.16, '#34363a');
      lights.box(x - nx * side * 0.18, 3.1, z - nz * side * 0.18, 0.32, 0.14, 0.32, '#e0c070');
      out.push([x - nx * side * 0.5, z - nz * side * 0.5]);
    }
  }
  return out;
}
// Regn: tunna streck i en låda på 40 × 40 m som ritas runt kameran och faller (ljust, läggs på som ljus).
function rain() {
  const m = new Mesh(), R = rng(77);
  for (let i = 0; i < 260; i++) {
    const x = (R() - 0.5) * 40, y = R() * 16, z = (R() - 0.5) * 40, l = 0.9 + R() * 0.6;
    m.quad([x, y, z], [x + 0.03, y, z], [x + 0.03 - 0.12, y + l, z], [x - 0.12, y + l, z], '#8a98aa');
    m.quad([x, y, z], [x, y, z + 0.03], [x - 0.12, y + l, z + 0.03], [x - 0.12, y + l, z], '#8a98aa');
  }
  return m;
}
// Eldklot och rökpuffar: en oktaeder (8 trianglar).
function octa() {
  const m = new Mesh(), P = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  for (const [a, b, c] of [[0, 2, 4], [4, 2, 1], [1, 2, 5], [5, 2, 0], [4, 3, 0], [1, 3, 4], [5, 3, 1], [0, 3, 5]]) m.tri(P[a], P[b], P[c], '#ffffff');
  return m;
}
// Laddar upp alla modeller till ritaren. → {walker: [lag0, lag1], …}
// Fordonen får metallplåt: alla ytor som inte redan har en textur.
const plated = (m, t = TEX.metal) => { for (let i = 9; i < m.d.length; i += 10) if (!m.d[i]) m.d[i] = t; return m; };
// Kartans egna modeller (staden, vattnet, lyktorna) för den karta som är vald i sim.js (useMap).
export function buildCity(R, blds) {
  const c = city(blds), lampPos = lamps(c.ground, c.lights); skyline(c.ground, c.lights);
  return { ground: R.upload(c.ground), lights: R.upload(c.lights), glint: R.upload(waterGlint()), lampPos, fires: c.fires };
}
export function buildModels(R) {
  const per = (f) => TEAM.map((c) => R.upload(plated(f(c))));
  return {
    gunship: per(gunship), gunshipGlow: R.upload(gunshipGlow()), towerHead: R.upload(plated(towerHead(), TEX.metal)), rubble: R.upload(plated(rubble(), TEX.concrete)),
    station: { repair: R.upload(station('repair')), ammo: R.upload(station('ammo')), power: R.upload(station('power')) },
    torso: per(walkerTorso), walkerGlow: R.upload(walkerGlow()), hoverGlow: R.upload(hoverGlow()), hqGlow: per(hqGlow),
    dish: R.upload(plated(dish())), beacon: R.upload(beacon()), leg: per(leg), hoverMech: per(hoverMech), tankHull: per(tankHull), tankTurret: per(tankTurret), hover: per(hoverUnit), flyer: per(flyer), hq: per(hq),
    cap: R.upload(new Mesh().cyl(0, 0, 0, 0.55, 0.55, '#ffffff', 6, 0.3)),
    ring: R.upload(new Mesh().disc(0, 0.2, 0, 4, '#ffffff', 24, 3.75)),
    shadow: R.upload(new Mesh().disc(0, 0.22, 0, 1, '#000000', 10)),
    cube: R.upload(new Mesh().box(0, -0.5, 0, 1, 1, 1, '#ffffff')),
    sky: R.upload(sky()),
    pool: R.upload(new Mesh().disc(0, 0.25, 0, 1, '#ffffff', 14)),   // ljuspöl (ritas med add)
    ball: R.upload(octa()), mine: R.upload(new Mesh().cyl(0, 0, 0, 0.45, 0.22, '#3a3f4a', 8, 0.35, '#5a606c').box(0, 0.22, 0, 0.2, 0.2, 0.2, '#22252c')), scorch: R.upload(new Mesh().disc(0, 0.18, 0, 1, '#000000', 9)),
    beam: R.upload(new Mesh().cyl(0, 0, 0, 1, 1, '#ffffff', 8, 0.6)),
    spr: R.upload(spriteMesh()),
    rain: R.upload(rain()),
  };
}

// Detaljlager per karta och grafiknivå (0.3.29, användaren: "förbättra grafiken med detaljer och allt"): mer ju högre nivå.
// Husfasader (stuprör, luftkonditionering, balkonger, brandtrappor), elstolpar med hängande kablar, skräp och papper,
// betongbitar, tunnor (en del brinner), sandsäckar, däckstaplar, kratrar med sot, brunnslock och varningslampor på taken.
export function buildDetail(R, blds, dl) {
  const g = new Mesh(), L = new Mesh(), r = rng(91 + dl), fires = [], blink = [];
  const W = MAP.hw, H = MAP.hh;
  const segD = (x, z) => { let m = 1e9; for (const [i, j] of ROADS) { const a = NODES[i], b = NODES[j], dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / l2)); m = Math.min(m, Math.hypot(a.x + dx * t - x, a.z + dz * t - z)); } return m; };
  const inB = (x, z, m = 0.3) => blds.some((b) => Math.abs(x - b.x) < b.w / 2 + m && Math.abs(z - b.z) < b.d / 2 + m);
  const okAt = (x, z, m = 0.4) => Math.abs(x) < W - 1 && Math.abs(z) < H - 1 && !inWater(x, z) && !(heightAt(x, z) > 0) && !inB(x, z, m) && !HAZARDS.some((h) => Math.hypot(h.x - x, h.z - z) < 2.5) && !POSTS.some((p) => Math.hypot(p.x - x, p.z - z) < 3.5) && !HQ.some((p) => Math.hypot(p.x - x, p.z - z) < 6);
  const pick = (a) => a[Math.floor(r() * a.length)];
  // fasaderna
  for (const b of blds) {
    if (b.style) continue;
    for (let f = 0; f < 4; f++) {
      if (r() > [0.15, 0.35, 0.55, 0.75, 0.9][dl]) continue;
      const nx = [0, 1, 0, -1][f], nz = [1, 0, -1, 0][f], half = nz ? b.d / 2 : b.w / 2, span = nz ? b.w : b.d, tx = -nz, tz = nx, P = (u, y, o = 0) => [b.x + nx * (half + o) + tx * u, y, b.z + nz * (half + o) + tz * u];
      const p0 = P((r() - 0.5) * span * 0.8, 0, 0.06); g.box(p0[0], 0, p0[2], 0.1, b.h, 0.1, '#3a3c40');   // stuprör
      if (dl >= 1) for (let k = 0; k < 1 + (r() * 3 | 0); k++) { const q = P((r() - 0.5) * span * 0.7, 1 + r() * Math.max(0.5, b.h - 2), 0.2); g.with(TEX.metal, () => g.box(q[0], q[1], q[2], nz ? 0.55 : 0.35, 0.35, nz ? 0.35 : 0.55, '#7a7e86')); }   // luftkonditionering
      if (dl >= 2 && b.h > 4) for (let y = 2.2; y < b.h - 1; y += 2.4) if (r() < 0.35) { const q = P((r() - 0.5) * span * 0.5, y, 0.35); g.box(q[0], y, q[2], nz ? 1.2 : 0.7, 0.1, nz ? 0.7 : 1.2, '#4a4c50'); g.box(q[0] + nx * 0.33, y + 0.1, q[2] + nz * 0.33, nz ? 1.2 : 0.04, 0.45, nz ? 0.04 : 1.2, '#2a2c30'); }   // balkonger med räcke
      if (dl >= 3 && b.h > 6 && r() < 0.4) { const u = (r() - 0.5) * span * 0.4; for (let y = 1.6; y < b.h - 1; y += 1.6) { const q = P(u, y, 0.4); g.with(TEX.grate, () => g.box(q[0], y, q[2], nz ? 1.4 : 0.7, 0.06, nz ? 0.7 : 1.4, '#3a3a3c')); const s2 = P(u + ((y / 1.6) % 2 ? 0.5 : -0.5), y - 1.6, 0.4); g.at(s2[0], s2[1], s2[2], Math.atan2(tx, tz)); g.box(0, 0, 0, 0.5, 0.06, 0.06, '#3a3a3c'); g.at(); } }   // brandtrappa
      if (dl >= 2 && r() < 0.15) { const q = P((r() - 0.5) * span * 0.6, 0.9 + r() * 1.5, 0.03); L.box(q[0], q[1], q[2], nz ? 0.9 : 0.04, 0.5, nz ? 0.04 : 0.9, pick(['#c8402a', '#d8a030', '#2a8ac8', '#c83a8a'])); }   // klotter/affisch som lyser svagt
    }
    if (dl >= 2 && b.h > 5 && r() < 0.35) { L.box(b.x, b.h + 0.3, b.z, 0.18, 0.18, 0.18, '#ff2a1a'); blink.push([b.x, b.h + 0.4, b.z]); g.box(b.x, b.h + 0.25, b.z, 0.06, 0.1, 0.06, '#2a2a2a'); }   // varningslampa på taket
    if (dl >= 3 && b.h > 3 && r() < 0.5) { for (let k = 0; k < 3; k++) g.box(b.x + (r() - 0.5) * b.w * 0.6, b.h + 0.25, b.z + (r() - 0.5) * b.d * 0.6, 0.05, 0.6 + r() * 1.5, 0.05, '#5a5c62'); }   // antenner
  }
  // elstolpar med kablar som hänger längs vägarna (HD och uppåt)
  if (dl >= 2) for (const [i, j] of ROADS) {
    const a = NODES[i], b = NODES[j], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz), nx = -dz / l, nz = dx / l; let prev = null;
    for (let u = 6; u < l - 6; u += 9) {
      const x = a.x + dx * u / l + nx * 3.1, z = a.z + dz * u / l + nz * 3.1;
      if (!okAt(x, z, 0.2)) { prev = null; continue; }
      g.with(TEX.metal, () => g.box(x, 0, z, 0.12, 3.6, 0.12, '#4a3c30')); g.box(x, 3.3, z, nz ? 0.08 : 1.2, 0.08, nz ? 1.2 : 0.08, '#3a3a3a');
      if (prev) for (const o of [-0.5, 0.5]) { const n = 8; for (let k = 0; k < n; k++) { const f0 = k / n, f1 = (k + 1) / n, sag = (f) => 4 * f * (1 - f) * 0.5, P = (f) => [prev[0] + (x - prev[0]) * f + nz * o * 0, 3.35 - sag(f), prev[1] + (z - prev[1]) * f]; const p0 = P(f0), p1 = P(f1); const mx = (p0[0] + p1[0]) / 2 + (nz ? 0 : o), mz = (p0[2] + p1[2]) / 2 + (nz ? o : 0); g.box(mx, Math.min(p0[1], p1[1]), mz, Math.abs(p1[0] - p0[0]) + 0.03, Math.abs(p1[1] - p0[1]) + 0.03, Math.abs(p1[2] - p0[2]) + 0.03, '#141414'); } }
      prev = [x, z];
    }
  }
  // saker på marken
  const N = (a) => a[dl];
  const place = (n, fn, m = 0.6) => { for (let k = 0, tries = 0; k < n && tries < n * 12; tries++) { const x = (r() - 0.5) * W * 2, z = (r() - 0.5) * H * 2; if (!okAt(x, z, m)) continue; if (segD(x, z) < 2.2) continue; fn(x, z); k++; } };
  place(N([0, 80, 180, 320, 480]), (x, z) => g.quad([x - 0.15, 0.04, z - 0.1], [x - 0.15, 0.04, z + 0.1], [x + 0.15, 0.04, z + 0.12], [x + 0.13, 0.04, z - 0.1], pick(['#8a8478', '#6a665e', '#9a9488', '#4a463e'])), 0.2);   // papper och skräp
  place(N([0, 10, 25, 45, 70]), (x, z) => { const n = 2 + (r() * 3 | 0); for (let k = 0; k < n; k++) { const ox = x + (r() - 0.5) * 0.9, oz = z + (r() - 0.5) * 0.9; g.with(TEX.metal, () => g.cyl(ox, 0, oz, 0.2, 0.55, pick(['#5a3a22', '#2a4a5a', '#6a5a2a', '#3a3a3a']), dl >= 3 ? 9 : 6, 0.2)); if (dl >= 2 && r() < 0.12) fires.push([ox, 0.6, oz, 0.35]); } });   // tunnor, en del brinner
  if (dl >= 2) place(N([0, 0, 12, 24, 36]), (x, z) => { for (let k = 0; k < 3 + (r() * 4 | 0); k++) g.box(x + (r() - 0.5) * 1.6, 0, z + (r() - 0.5) * 1.6, 0.3 + r() * 0.5, 0.15 + r() * 0.3, 0.3 + r() * 0.5, pick(['#5a5a58', '#6a6a66', '#4a4a48']), '#7a7a76', 0.7); g.box(x, 0.2, z, 0.04, 0.04, 1.4, '#6a3a22'); });   // betongbitar med armeringsjärn
  if (dl >= 2) place(N([0, 0, 6, 12, 20]), (x, z) => { g.disc(x, 0.035, z, 1.4, '#1a1612', 10); g.disc(x, 0.04, z, 0.9, '#0e0c0a', 10); for (let k = 0; k < 6; k++) { const a = k / 6 * 6.3; g.box(x + Math.cos(a) * 1.3, 0, z + Math.sin(a) * 1.3, 0.35, 0.18, 0.35, '#3a3632', '#4a4640', 0.6); } });   // kratrar med sot
  if (dl >= 3) place(N([0, 0, 0, 10, 18]), (x, z) => { const ry = r() * 3; g.at(x, 0, z, ry); for (let k = -2; k <= 2; k++) for (let j = 0; j < 2; j++) g.box(k * 0.42, j * 0.22, 0, 0.4, 0.22, 0.3, '#7a6a48', '#8a7a56', 0.85); g.at(); });   // sandsäckar
  if (dl >= 3) place(N([0, 0, 0, 8, 14]), (x, z) => { for (let k = 0; k < 4; k++) g.cyl(x + (k % 2) * 0.1, k * 0.16, z, 0.32, 0.16, '#151515', 10, 0.32, '#202020'); });   // däckstaplar
  if (dl >= 1) for (const [i, j] of ROADS) { const a = NODES[i], b = NODES[j]; for (let u = 0.25; u < 1; u += 0.5) { const x = a.x + (b.x - a.x) * u, z = a.z + (b.z - a.z) * u; if (!inWater(x, z) && !(heightAt(x, z) > 0)) g.with(TEX.grate, () => g.cyl(x + 0.6, 0.085, z + 0.6, 0.35, 0.02, '#2a2a2c', 10)); } }   // brunnslock
  return { detG: g.d.length ? R.upload(g) : null, detL: L.d.length ? R.upload(L) : null, detFires: fires, blink };
}
