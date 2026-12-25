// games/teknik/metro.js – Tekniklabbets storstadsscen (0.3.30, användaren: "en demo på en person i en stadsmiljö som typ
// New York, på högsta nivån ska det vara närmast fotorealistiskt"). Egen stad, egen design, inga riktiga byggnader eller märken.
// En person i ullrock med kaffe i handen går längs trottoaren på en enkelriktad aveny som aldrig tar slut: kvarter om 60 m
// och tvärgator om 20 m upprepas (fyra varianter per grafiknivå, valda med ett frö per kvarter). Tegelhus med brandtrappor
// och vattentorn på taken, höga hus i sten med indragna toppar, glastorn som speglar, butiker med markiser, gula taxibilar,
// bussar, ånga ur gatubrunnar, trafikljus, lyktstolpar, träd, brandposter och fotgängare. Dag: låg sol rakt in längs
// tvärgatorna och blöt asfalt efter regn. Natt: gatlyktor, skyltfönster, upplysta fönster, billyktor och duggregn.
// Ju högre grafiknivå desto fler hus, fönster, detaljer, bilar, människor och ljuskällor; speglingar i Hög och Mobil max.
import { Mesh, model, TEX, SPR, spriteMesh, hex, rng, stage, look, lights, skyDome, rainMesh, drawRain } from '../kit.js';

const SEG = 80, BLOCK = 60, AV = 10, SW = 6, X0 = AV + SW;   // kvarterets längd, kvarter, halva avenyn, trottoar, husliv
const WALK_X = AV + 3.1, STRIDE = 1.45;
// Tid på dygnet (0.3.31): 0 sol, 1 solnedgång (lågt längs tvärgatorna), 2 natt, 3 mulet (grått, blött, dis)
const nrm = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); };
const TOD = [
  { dir: nrm([0.55, 0.72, 0.42]), sun: 1, amb: 1.05, wet: 0.35, fog: [0.72, 0.78, 0.86], fd: [90, 330], far: [0.62, 0.68, 0.78, 1], sprite: [1, 0.97, 0.88], ss: 34, lit: 0.55 },
  { dir: nrm([0.95, 0.1, 0.08]), sun: 1, amb: 0.95, wet: 0.45, fog: [0.86, 0.6, 0.42], fd: [70, 300], far: [0.55, 0.42, 0.4, 1], sprite: [1, 0.62, 0.3], ss: 70, lit: 0.4 },
  { dir: nrm([-0.4, 0.8, 0.45]), sun: 0.05, amb: 0.5, wet: 0.75, fog: [0.05, 0.05, 0.08], fd: [60, 260], far: [0.05, 0.06, 0.1, 1], lit: 0 },
  { dir: nrm([0.3, 0.9, 0.3]), sun: 0.22, amb: 0.95, wet: 0.85, fog: [0.52, 0.57, 0.56], fd: [45, 250], far: [0.48, 0.53, 0.53, 1], lit: 0.5 },
];
const pick = (r, a) => a[Math.floor(r() * a.length)];
const hash = (i) => { let x = (i * 2654435761) >>> 0; x ^= x >>> 15; x = Math.imul(x, 2246822519) >>> 0; x ^= x >>> 13; return x >>> 0; };
export const walkAtCity = (d) => ({ x: WALK_X, z: d, h: 0 });

const BRICK = ['#7a3a2a', '#8a4a32', '#6a3226', '#9a5a3e', '#5a2e24', '#8a6a52'], STONE = ['#b8ac98', '#a8a090', '#c8bca4', '#9a9080', '#8a8478'], GLASSC = ['#3a5a72', '#2a4a62', '#4a6a7a', '#5a7080', '#2a3a4a'];

// Ett hus: fotavtryck x0..x1 (bort från avenyn), z0..z1, höjd h; typ brick/stone/glass. Fönster som geometri nära avenyn på högre nivåer.
function building(m, x0, x1, z0, z1, h, kind, r, dl, front, side) {
  const { g, win, lit } = m, w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, sx = side;   // side: +1 öster, -1 väster
  const col = kind === 'brick' ? pick(r, BRICK) : kind === 'stone' ? pick(r, STONE) : pick(r, GLASSC);
  const tex = kind === 'brick' ? TEX.brick : kind === 'stone' ? TEX.facade : TEX.facade;
  if (kind === 'glass') {
    win.box(cx, 0, cz, w, h, d, col, '#2a3440');   // glastornet ritas blankt (speglar i Hög)
    for (let y = 4; y < h; y += 3.6) g.box(cx, y, cz, w + 0.08, 0.18, d + 0.08, '#2a2e34');   // våningsband
    if (dl >= 2) { const n = Math.max(2, Math.round((front ? d : w) / 1.6)); for (let k = 0; k <= n; k++) { const f = k / n; if (front) g.box(cx - sx * w / 2, 4, z0 + d * f, 0.12, h - 4, 0.1, '#3a3e44'); } }   // fönsterspröjsar mot avenyn
    g.box(cx, 0, cz, w + 0.3, 4.2, d + 0.3, '#2a2c30');   // entrévåning
    if (dl >= 1) for (let y = 4.4; y < h - 2; y += 3.6) if (r() < 0.5) lit.box(cx - sx * (w / 2 + 0.02), y + 0.6, z0 + r() * d, 0.04, 2.2, 1.4 + r() * 3, pick(r, ['#f0d8a0', '#e8e8f0', '#c8d8f0']));   // tända kontor
    g.box(cx, h, cz, w * 0.7, 2.5, d * 0.7, '#3a3e44'); if (dl >= 2) g.box(cx, h + 2.5, cz, 0.4, 8 + r() * 8, 0.4, '#5a5e64');   // maskinrum och mast
    return;
  }
  const fh0 = kind === 'brick' ? 3.1 : 3.5;
  g.with(dl >= 2 && front && kind === 'stone' ? TEX.dirt : tex, () => g.box(cx, 0, cz, w, h, d, col));   // stenhus med riktiga fönster: slät sten i stället för fönstermönstret
  // fönster mot avenyn (och tvärgatan) som geometri: mörkt glas med karm, en del tända, luftkonditionering
  const fh = kind === 'brick' ? 3.1 : 3.5, nf = Math.floor((h - 4.5) / fh), wantWin = dl >= 2 && front;
  if (wantWin) {
    const fx = cx - sx * (w / 2 + 0.03), nw = Math.max(1, Math.floor(d / 2.3));
    for (let f = 0; f < nf; f++) for (let k = 0; k < nw; k++) {
      const y = 4.5 + f * fh + 0.5, z = z0 + (k + 0.5) * d / nw;
      if (r() < 0.18) lit.box(fx, y, z, 0.02, 1.7, 1.05, pick(r, ['#f0c880', '#f8e0b0', '#e0e8f0', '#f0b070'])); else win.box(fx, y, z, 0.02, 1.7, 1.05, '#1a222c');
      g.box(fx - sx * 0.04, y - 0.12, z, 0.14, 0.12, 1.3, kind === 'brick' ? '#c8c0b0' : '#d8d0c0');   // fönsterbänk
      if (dl >= 3) { g.box(fx - sx * 0.02, y + 1.7, z, 0.1, 0.18, 1.3, kind === 'brick' ? '#a89a88' : col); g.box(fx - sx * 0.025, y + 0.8, z, 0.03, 0.05, 1.05, '#e8e4dc'); }   // överstycke, mittpost
      if (dl >= 3 && r() < 0.06) g.with(TEX.metal, () => g.box(fx - sx * 0.3, y, z, 0.6, 0.45, 0.75, '#b8bcc4'));   // luftkonditionering
    }
  }
  // gesims, takkant och taksaker
  g.box(cx, h - 0.6, cz, w + 0.5, 0.6, d + 0.5, kind === 'brick' ? '#5a4a3e' : '#8a8274', kind === 'brick' ? '#4a3a30' : '#7a7266', 0.95);
  if (dl >= 1) g.box(cx, 4.2, cz, w + 0.25, 0.35, d + 0.25, kind === 'brick' ? '#6a5a4e' : '#9a9282');
  if (kind === 'stone' && h > 40 && dl >= 1) { g.with(tex, () => g.box(cx, h, cz, w * 0.72, h * 0.18, d * 0.72, col)); g.box(cx, h + h * 0.18, cz, w * 0.45, h * 0.08, d * 0.45, col, '#5a5a54', 0.7); if (dl >= 3) g.box(cx, h * 1.26, cz, 0.6, h * 0.12, 0.6, '#8a8a84', '#c8c8c0', 0.1); }   // indragna toppar och spira
  if (kind === 'brick' && h < 40 && (dl >= 1 && r() < 0.55)) {   // vattentorn av trä på ben
    const tx = cx + (r() - 0.5) * w * 0.4, tz = cz + (r() - 0.5) * d * 0.4;
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g.box(tx + a * 1.1, h, tz + b * 1.1, 0.15, 3, 0.15, '#3a3a3a');
    g.cyl(tx, h + 3, tz, 1.7, 3.6, '#6a4a32', dl >= 3 ? 14 : 9); if (dl >= 2) for (let k = 0; k < 3; k++) g.cyl(tx, h + 3.6 + k * 1.1, tz, 1.74, 0.08, '#2a2a2a', dl >= 3 ? 14 : 9);
    g.cyl(tx, h + 6.6, tz, 1.8, 1.3, '#4a3a2e', dl >= 3 ? 14 : 9, 0.1);
  }
  if (dl >= 2) for (let k = 0; k < 3; k++) g.with(TEX.metal, () => g.box(cx + (r() - 0.5) * w * 0.6, h, cz + (r() - 0.5) * d * 0.6, 1 + r() * 2, 0.8 + r(), 1 + r() * 2, '#7a7e84'));   // fläktar på taket
  // brandtrappa (tegelhus mot avenyn): plattformar med räcke och sicksackande trappor
  if (front && kind === 'brick' && dl >= 1 && nf > 2) {
    const fx = cx - sx * (w / 2 + 0.7), zc = cz + (r() - 0.5) * d * 0.3, len = Math.min(d * 0.6, 5);
    for (let f = 0; f < nf; f++) {
      const y = 4.5 + f * fh;
      g.with(TEX.grate, () => g.box(fx, y, zc, 1.3, 0.06, len, '#1e1e20'));
      if (dl >= 2) { g.box(fx - sx * 0.62, y, zc, 0.04, 0.9, len, '#1a1a1a'); g.box(fx, y + 0.88, zc, 1.3, 0.04, len, '#1a1a1a'); for (let k = -2; k <= 2; k++) g.box(fx - sx * 0.62, y, zc + k * len / 4.4, 0.03, 0.9, 0.03, '#1a1a1a'); }
      if (f < nf - 1) { const dir = f % 2 ? 1 : -1; g.at(fx, y + fh / 2, zc, 0); const L2 = Math.hypot(len * 0.7, fh); g.at(fx, y, zc + dir * len * 0.35, 0); g.with(TEX.grate, () => { for (let s = 0; s < 8; s++) g.box(0, s * fh / 8, -dir * s * len * 0.7 / 8, 0.7, 0.04, 0.28, '#1e1e20'); }); g.at(); void L2; }
    }
  }
}

// Ett kvarter (en variant): avenyns båda sidor, tvärgatan, trottoarer, gatumöbler, ångbrunnar, träd och lyktor.
function segment(R, dl, v) {
  const r = rng(1000 + v * 77 + dl), g = new Mesh(), win = new Mesh(), lit = new Mesh(), road = new Mesh(), wet = new Mesh(), sign = new Mesh(), m = { g, win, lit };
  const lamps = [], steam = [], tl = [], shop = [];
  // gatan: asfalt i bitar, vägmarkeringar, övergångsställen, brunnslock, lagningar
  road.with(TEX.asphalt, () => { for (let z = 0; z < SEG; z += 10) { road.quad([-AV, 0, z], [-AV, 0, z + 10], [AV, 0, z + 10], [AV, 0, z], '#3a3c40'); } for (let x = AV; x < 200; x += 20) for (const sx of [1, -1]) { const a = sx > 0 ? x : -x - 20; road.quad([a, 0, BLOCK], [a, 0, SEG], [a + 20, 0, SEG], [a + 20, 0, BLOCK], '#3a3c40'); } });
  for (const x of [-3.3, 3.3]) for (let z = 2; z < BLOCK - 2; z += 9) road.quad([x - 0.08, 0.012, z], [x - 0.08, 0.012, z + 4.5], [x + 0.08, 0.012, z + 4.5], [x + 0.08, 0.012, z], '#d8d8d0');   // vita streck
  for (const z of [BLOCK + 1, SEG - 4]) { for (let x = -AV + 0.5; x < AV - 0.5; x += 1.4) road.quad([x, 0.013, z + 0.35], [x, 0.013, z + 2.65], [x + 0.75, 0.013, z + 2.65], [x + 0.75, 0.013, z + 0.35], '#d8b43a'); for (const zz of [z, z + 2.85]) road.quad([-AV, 0.013, zz], [-AV, 0.013, zz + 0.15], [AV, 0.013, zz + 0.15], [AV, 0.013, zz], '#e8e8e0'); }   // övergångsställen: gula ränder mellan vita linjer
  road.quad([-AV + 0.3, 0.012, BLOCK - 0.6], [-AV + 0.3, 0.012, BLOCK - 0.2], [AV - 0.3, 0.012, BLOCK - 0.2], [AV - 0.3, 0.012, BLOCK - 0.6], '#e8e8e0');   // stopplinje
  for (let k = 0; k < [1, 2, 3, 5, 7][dl]; k++) { const x = (r() - 0.5) * AV * 1.6, z = r() * BLOCK; road.with(TEX.asphalt, () => road.quad([x - 1, 0.008, z - 1.5], [x - 1, 0.008, z + 1.5], [x + 1.4, 0.008, z + 1.5], [x + 1.4, 0.008, z - 1.5], '#2a2c30')); }   // lagningar
  for (let k = 0; k < 2; k++) { const x = (r() - 0.5) * AV * 1.2, z = 6 + r() * (BLOCK - 12); road.with(TEX.grate, () => road.cyl(x, 0.005, z, 0.45, 0.02, '#2a2a2c', 12)); steam.push([x, 0.1, z, 0.6 + r() * 0.6]); }   // ångbrunnar
  if (dl >= 2 && r() < 0.6) { const x = (r() - 0.5) * AV, z = 10 + r() * 40; for (let k = 0; k < 2; k++) g.cyl(x, 0, z + k * 0.01, 0.35, 2.6, k ? '#f0f0f0' : '#e85a1a', 10, 0.3); for (let y = 0.4; y < 2.5; y += 0.6) g.cyl(x, y, z, 0.36, 0.25, '#f4f4f4', 10, 0.35); steam.push([x, 2.6, z, 1.6]); }   // orange-vit ångskorsten
  // vattenpölar (blanka; speglar i Hög och Mobil max)
  for (let k = 0; k < [3, 6, 10, 16, 24][dl]; k++) { const x = (r() - 0.5) * AV * 1.8, z = r() * SEG, s = 0.8 + r() * 2.5; wet.quad([x - s, 0.02, z - s * 0.6], [x - s * 0.7, 0.02, z + s * 0.7], [x + s, 0.02, z + s * 0.5], [x + s * 0.8, 0.02, z - s * 0.7], '#14181e'); }
  // trottoarer med kantsten och plattfogar
  for (const sx of [-1, 1]) {
    const a = sx * AV, b = sx * X0;
    g.with(TEX.concrete, () => { for (let z = 0; z < BLOCK; z += 6) g.box((a + b) / 2, 0, z + 3, SW, 0.16, 6, '#8a8884', '#9a9894'); });
    g.box(a + sx * 0.12, 0, BLOCK / 2, 0.24, 0.17, BLOCK, '#a8a49c');   // kantsten
    if (dl >= 2) for (let z = 1.5; z < BLOCK; z += 1.5) g.box((a + b) / 2, 0.161, z, SW, 0.004, 0.03, '#6a6864');
    // tvärgatans trottoarer längs husraden
    g.with(TEX.concrete, () => { for (const zz of [BLOCK + 2.5, SEG - 2.5]) for (let x = X0; x < 140; x += 8) g.box(sx * (x + 4), 0, zz, 8, 0.16, 5, '#8a8884', '#9a9894'); });
  }
  // husen: en rad mot avenyn (smala tomter, olika höjd och typ) och höga hus bakom; tvärgatans husrader
  for (const sx of [-1, 1]) {
    let z = 0.5;
    while (z < BLOCK - 4) {
      const d = Math.min(BLOCK - 0.5 - z, 7 + r() * 14), kindR = r(), kind = kindR < 0.5 ? 'brick' : kindR < 0.82 ? 'stone' : 'glass';
      const h = kind === 'brick' ? 14 + r() * 14 : kind === 'stone' ? 24 + r() * r() * 90 : 60 + r() * 110, dep = 14 + r() * 12;
      const x0 = X0, x1 = X0 + dep;
      building(m, sx > 0 ? x0 : -x1, sx > 0 ? x1 : -x0, z, z + d, h, kind, r, dl, true, sx);
      // butik i bottenvåningen: skyltfönster (tänt på natten), markis, skylt
      const fx = sx * (X0 + 0.04), zc = z + d / 2;
      lit.box(fx, 0.5, zc, 0.03, 2.8, d * 0.75, pick(r, ['#e8d0a0', '#f0e0c0', '#d0e0f0', '#f0c8a0']));
      g.box(fx + sx * 0.02, 0.16, zc, 0.06, 0.34, d * 0.8, '#2a2a2c'); g.box(fx + sx * 0.02, 3.3, zc, 0.06, 0.25, d * 0.8, '#2a2a2c');
      shop.push([fx - sx * 1.2, 2.2, zc]);
      if (r() < 0.6) { const ac = pick(r, ['#2a5a3a', '#7a1e22', '#1e2e5a', '#3a3a3a', '#8a5a1e']); g.at(fx - sx * 0.8, 3.6, zc, 0); g.box(0, -0.4, 0, 1.6, 0.06, d * 0.7, ac, ac, 1); g.box(-sx * 0.8, -0.8, 0, 0.04, 0.45, d * 0.7, ac); g.at(); }   // markis
      if (dl >= 1) sign.box(fx - sx * 0.15, 3.65, zc, 0.12, 0.55, Math.min(4, d * 0.5), pick(r, ['#e8e0c8', '#f0c060', '#e84a3a', '#5ad0f0', '#f070c0']));   // skylt
      if (dl >= 3 && r() < 0.35) sign.box(fx - sx * 0.9, 5.5, zc + d * 0.3, 0.9, 1.6, 0.12, pick(r, ['#ff4a6a', '#4af0ff', '#ffd040', '#a0ff60']));   // utskjutande neonskylt
      z += d + 0.3;
    }
    // bakre hus (lägre detalj) och tvärgatans rader
    for (let x = X0 + 28; x < 150; x += 16 + r() * 8) { const w2 = 12 + r() * 6, h2 = 20 + r() * r() * 120, k = r() < 0.4 ? 'glass' : r() < 0.5 ? 'stone' : 'brick'; building(m, sx > 0 ? x : -x - w2, sx > 0 ? x + w2 : -x, 2, BLOCK - 2, h2, k, r, Math.min(dl, 1), false, sx); }
  }
  // gatumöbler på trottoarerna: lyktstolpar, träd, brandposter, papperskorgar, tidningslådor, bänkar, cykelställ, metronedgång
  for (const sx of [-1, 1]) {
    const cx = sx * (AV + 0.8);
    for (let z = 6; z < BLOCK; z += 22) { g.with(TEX.metal, () => { g.cyl(cx, 0.16, z, 0.09, 7.5, '#2a3a2e', 8, 0.06); g.box(cx - sx * 0.9, 7.5, z, 1.9, 0.1, 0.12, '#2a3a2e'); g.box(cx - sx * 1.7, 7.25, z, 0.6, 0.25, 0.32, '#3a3a3a'); }); lit.box(cx - sx * 1.7, 7.2, z, 0.5, 0.06, 0.26, '#fff0d0'); lamps.push([cx - sx * 1.7, 7, z]); }
    if (dl >= 1) for (let z = 15; z < BLOCK - 4; z += 14 + r() * 6) { g.box(cx + sx * 0.4, 0.165, z, 1.2, 0.02, 1.2, '#3a2e22'); g.cyl(cx + sx * 0.4, 0.16, z, 0.12, 3, '#3a2e24', 7, 0.09); for (let k = 0; k < [2, 4, 6, 9, 12][dl]; k++) { const a = r() * 6.3, dd = r() * 0.9, s = 0.7 + r() * 0.5, c = pick(r, ['#4a6a2e', '#5a7a32', '#6a8a38', '#7a8a34', '#8a8a30']); g.ball(cx + sx * 0.4 + Math.cos(a) * dd, 3.4 + r() * 1.6, z + Math.sin(a) * dd, s * 1.2, s, s * 1.2, c, [6, 7, 8, 10, 12][dl], '#8aa848'); } }   // träd
    if (dl >= 1) { const z = 3 + r() * 6; g.cyl(cx, 0.16, z, 0.16, 0.6, '#c8a020', 8, 0.14); g.cyl(cx, 0.76, z, 0.1, 0.12, '#c8a020', 8, 0.04); g.box(cx, 0.45, z, 0.46, 0.1, 0.1, '#b89018'); }   // brandpost
    if (dl >= 2) for (let k = 0; k < 2; k++) { const z = 10 + r() * 40; g.with(TEX.grate, () => g.cyl(cx, 0.16, z, 0.3, 0.9, '#2a4a32', 9, 0.32)); }   // papperskorgar
    if (dl >= 2 && r() < 0.7) { const z = 20 + r() * 30; for (let k = 0; k < 3; k++) g.box(cx, 0.16, z + k * 0.55, 0.45, 1.1, 0.5, pick(r, ['#c82a22', '#2a4ac8', '#e8e8e0', '#2a8a3a', '#e8a020']), '#3a3a3a'); }   // tidningslådor
    if (dl >= 3 && r() < 0.6) { const z = 30 + r() * 20; g.box(sx * (X0 - 0.6), 0.16, z, 0.5, 0.45, 1.8, '#4a3a2a'); g.box(sx * (X0 - 0.4), 0.6, z, 0.08, 0.5, 1.8, '#4a3a2a'); }   // bänk vid husväggen
    if (dl >= 3 && r() < 0.5) { const z = 40 + r() * 10; for (let k = 0; k < 4; k++) { g.box(cx + sx * 0.2, 0.16, z + k * 0.7, 0.05, 0.8, 0.6, '#5a5a5e'); if (r() < 0.6) { g.box(cx + sx * 0.2, 0.5, z + k * 0.7, 0.04, 0.04, 1.7, '#1a1a1a'); g.cyl(cx + sx * 0.2, 0.16, z + k * 0.7 - 0.6, 0.34, 0.04, '#111', 10); } } }   // cykelställ
    if (v % 2 === (sx > 0 ? 0 : 1) && dl >= 1) {   // metronedgång med räcken och två gröna lampor
      const z = 38, x = sx * (AV + 1.45);
      g.box(x, 0.155, z, 2.2, 0.01, 4.2, '#141414'); for (const o of [-1.15, 1.15]) { g.box(x + o, 0.16, z, 0.06, 1.0, 4.2, '#1e3a2a'); g.box(x + o, 1.1, z, 0.1, 0.06, 4.2, '#2a4a36'); }
      g.box(x, 0.16, z - 2.1, 2.3, 1.0, 0.06, '#1e3a2a');
      for (const o of [-1.15, 1.15]) { g.cyl(x + o, 1.1, z + 2.1, 0.04, 1.2, '#1e3a2a', 6); lit.box(x + o, 2.3, z + 2.1, 0.32, 0.32, 0.32, '#3ae07a'); lamps.push([x + o, 2.4, z + 2.1, 1]); }
    }
  }
  // trafikljus vid tvärgatan (två hörn)
  for (const sx of [-1, 1]) { const x = sx * (AV + 0.6), z = BLOCK - 0.5; g.cyl(x, 0.16, z, 0.1, 5.6, '#2a2a2a', 8); g.box(x - sx * 2.4, 5.4, z, 4.8, 0.12, 0.12, '#2a2a2a'); g.box(x - sx * 4.4, 4.3, z, 0.42, 1.25, 0.38, '#1a1a1a'); tl.push([x - sx * 4.4, 4.3, z - 0.2]); g.box(x, 2.6, z + sx * 0.25, 0.35, 0.6, 0.12, '#1a1a1a'); }
  const up = (mm) => (mm.d.length ? R.upload(mm) : null);
  return { g: up(g), win: up(win), lit: up(lit), road: up(road), wet: up(wet), sign: up(sign), lamps, steam, tl, shop };
}

// Bilar: taxi, personbil, suv, buss, skåpbil. Lyktor ritas separat (lyser).
function vehicles(R) {
  const mk = (len, wid, hgt, col, cab, kind) => {
    const m = new Mesh(), d = '#1a1c20', gl = '#1a2430';
    m.with(TEX.metal, () => { m.box(0, 0.32, 0, wid, hgt * 0.42, len, col, col, 0.97); });
    if (kind === 'bus') { m.box(0, 0.32 + hgt * 0.42, 0, wid, hgt * 0.5, len, col, '#e8e8e8'); for (const s of [-1, 1]) m.box(s * wid / 2, 0.32 + hgt * 0.45, 0.4, 0.03, hgt * 0.34, len * 0.8, gl); m.box(0, 0.3 + hgt * 0.6, len / 2, wid * 0.9, hgt * 0.4, 0.03, gl); }
    else { m.box(0, 0.32 + hgt * 0.42, -len * 0.05 + cab, wid * 0.86, hgt * 0.46, len * 0.48, col, col, 0.82); for (const s of [-1, 1]) m.box(s * wid * 0.43, 0.36 + hgt * 0.47, -len * 0.05 + cab, 0.03, hgt * 0.3, len * 0.42, gl); m.box(0, 0.36 + hgt * 0.47, -len * 0.05 + cab + len * 0.24, wid * 0.76, hgt * 0.32, 0.03, gl); m.box(0, 0.36 + hgt * 0.47, -len * 0.05 + cab - len * 0.24, wid * 0.76, hgt * 0.3, 0.03, gl); }
    for (const s of [-1, 1]) for (const z of [len * 0.32, -len * 0.32]) { m.box(s * wid * 0.47, 0.02, z, 0.24, 0.6, 0.62, '#111114'); m.box(s * wid * 0.5, 0.2, z, 0.02, 0.25, 0.25, '#9a9ea4'); }   // hjul och fälgar
    m.box(0, 0.22, len / 2, wid * 0.98, 0.18, 0.08, d); m.box(0, 0.22, -len / 2, wid * 0.98, 0.18, 0.08, d);   // stötfångare
    if (kind === 'taxi') { m.box(0, 0.32 + hgt * 0.88, -len * 0.05 + cab, 1.0, 0.36, 0.3, '#1a1a1e'); for (const sz of [-1, 1]) m.box(0, 0.32 + hgt * 0.88 + 0.06, -len * 0.05 + cab + sz * 0.155, 0.9, 0.24, 0.01, '#2a5ae0'); m.box(0, 0.38, 0, wid + 0.02, 0.1, len * 0.8, '#1a1a1a'); for (let k = -3; k <= 3; k++) m.box(wid / 2 + 0.01, 0.38, k * 0.25, 0.01, 0.1, 0.12, k % 2 ? '#f0f0f0' : '#1a1a1a'); }   // taklykta och rutig rand
    for (const s of [-1, 1]) m.box(s * wid * 0.52, 0.32 + hgt * 0.42, len * 0.12, 0.08, 0.08, 0.14, d);   // backspeglar
    return m;
  };
  const lampsF = (len, wid) => { const m = new Mesh(); for (const s of [-1, 1]) m.box(s * wid * 0.36, 0.45, len / 2 + 0.02, wid * 0.2, 0.1, 0.03, '#f8f4e8'); return m; };
  const lampsB = (len, wid) => { const m = new Mesh(); for (const s of [-1, 1]) m.box(s * wid * 0.38, 0.5, -len / 2 - 0.02, wid * 0.18, 0.12, 0.03, '#ff2a20'); return m; };
  const T = [['taxi', 4.9, 1.85, 1.45, '#f2c41a', 0.1], ['taxi', 4.9, 1.85, 1.45, '#eeba10', 0.1], ['car', 4.7, 1.8, 1.4, '#2a2e36', 0], ['car', 4.6, 1.8, 1.4, '#8a1e22', 0], ['suv', 5.0, 1.95, 1.75, '#1a1a1e', -0.1], ['car', 4.5, 1.78, 1.42, '#c8ccd0', 0], ['van', 5.6, 2.0, 2.3, '#e8e8e4', -0.6], ['bus', 12, 2.55, 3.1, '#2a5aa8', 0], ['taxi', 4.9, 1.85, 1.45, '#f2c41a', 0.1], ['suv', 5.0, 1.95, 1.75, '#3a4a5a', -0.1]];
  return T.map(([kind, len, wid, hgt, col, cab]) => ({ len, wid, m: R.upload(mk(len, wid, hgt, col, kind === 'van' ? -0.8 : cab, kind)), f: R.upload(lampsF(len, wid)), b: R.upload(lampsB(len, wid)), kind }));
}

// Personen (0.3.32, enligt användarens grafikspecifikation): delad i material – hud (ljuset tränger in), tyg med lyster
// (rock, jeans, halsduk), hår av tofsar med glansband, ögon med vita, iris, pupill och blänk som blinkar och flackar,
// händer med fingrar. Lemmar som elliptiska cylindrar med mjuka normaler (fler sidor ju högre nivå); byggs per nivå.
const EYE = [[-0.034, 1.632, 0.083], [0.034, 1.632, 0.083]];   // ögonens mitt (huvudets koordinater)
function hero(R, dl) {
  const n = [6, 8, 12, 16, 20][dl], COAT = '#2a3448', SK = '#d0a080', HR = '#2a1e16', JE = '#2e3a52', r = rng(7);
  const M = {}; for (const k of ['thigh', 'shin', 'shoe', 'body', 'neck', 'coat', 'arm', 'fore', 'hand', 'head', 'hair', 'brow', 'eyes', 'iris', 'lid', 'cup', 'bag']) M[k] = new Mesh();
  M.thigh.ell(0, -0.46, 0, 0.075, 0.08, 0.46, JE, n, 1.18); if (dl >= 2) M.thigh.box(0.07, -0.2, 0.02, 0.012, 0.3, 0.05, '#3a4a66');   // jeans med söm
  M.shin.ell(0, -0.44, 0, 0.06, 0.064, 0.44, JE, n, 1.2); M.shin.cyl(0, -0.44, 0, 0.068, 0.04, '#26324a', n);   // uppvikt kant
  M.shoe.box(0, -0.5, 0.04, 0.11, 0.09, 0.27, '#f0f0ec', '#f4f4f0', 0.9); M.shoe.box(0, -0.505, 0.04, 0.115, 0.025, 0.28, '#c8c8c4'); if (dl >= 2) M.shoe.box(0, -0.46, 0.1, 0.06, 0.012, 0.1, '#d8d8d4');   // vita skor, sula, snörning
  M.body.ell(0, 0.92, 0, 0.17, 0.12, 0.5, COAT, n, 1.25); M.body.ball(0, 1.4, 0, 0.215, 0.07, 0.15, COAT, n);   // rock: bål och rundade axlar
  M.body.cyl(0, 1.36, 0, 0.11, 0.14, '#8a8a8e', n, 0.12); if (dl >= 2) M.body.box(0.05, 1.1, 0.14, 0.07, 0.36, 0.03, '#8a8a8e');   // halsduk med hängande ände
  if (dl >= 1) { M.body.box(0, 1.3, 0.15, 0.2, 0.18, 0.04, '#1e2636', '#1e2636', 0.6); for (let k = 0; k < 3; k++) M.body.box(0.06, 1.02 + k * 0.1, 0.205, 0.025, 0.025, 0.01, '#141414'); }   // slag och knappar
  if (dl >= 2) { for (const sx of [-1, 1]) M.body.box(sx * 0.12, 0.9, 0.17, 0.12, 0.012, 0.03, '#1e2636'); }   // fickor
  M.neck.cyl(0, 1.44, 0, 0.055, 0.12, SK, n);
  M.coat.ell(0, -0.5, 0, 0.23, 0.16, 0.5, COAT, n, 0.78); if (dl >= 1) M.coat.box(0, -0.48, 0.2, 0.012, 0.48, 0.02, '#1e2636');   // rockens nedre del (pendlar), sprund
  M.arm.ell(0, -0.3, 0, 0.052, 0.056, 0.3, COAT, n, 1.12);
  M.fore.ell(0, -0.27, 0, 0.045, 0.048, 0.27, COAT, n, 1.1); M.fore.cyl(0, -0.27, 0, 0.05, 0.03, '#1e2636', n);   // ärm med mudd
  // hand: handflata och fingrar (tumme åt sidan), lätt böjda
  M.hand.ball(0, -0.33, 0.005, 0.035, 0.05, 0.022, SK, n);
  if (dl >= 1) { for (let k = 0; k < 4; k++) M.hand.cyl(-0.024 + k * 0.016, -0.42, 0.012, 0.0075, 0.06, SK, Math.max(5, n >> 1), 0.0085); M.hand.cyl(0.036, -0.37, 0.02, 0.009, 0.045, SK, Math.max(5, n >> 1), 0.01); }
  // huvud: skalle, haka, kindben, öron, näsa, läppar (hud)
  M.head.ball(0, 1.62, 0, 0.086, 0.112, 0.098, SK, n); M.head.ball(0, 1.53, 0.035, 0.065, 0.045, 0.06, SK, n);
  if (dl >= 1) { for (const sx of [-1, 1]) { M.head.ball(sx * 0.088, 1.62, 0, 0.015, 0.03, 0.022, SK, 8); } M.head.ball(0, 1.6, 0.096, 0.011, 0.024, 0.015, '#c89470', 8); M.head.ball(0, 1.566, 0.088, 0.026, 0.008, 0.012, '#a86a5a', 8); M.head.ball(0, 1.554, 0.086, 0.022, 0.007, 0.011, '#b87a68', 8); }
  // ögonen: vitor (blank), iris med pupill och blänk ritas för sig så att de kan flacka; ögonlock när han blinkar
  for (const [x, y, z] of EYE) { M.eyes.ball(x, y, z, 0.017, 0.012, 0.012, '#f0ece6', 10); M.lid.ball(x, y + 0.002, z + 0.002, 0.019, 0.015, 0.014, SK, 8); }
  const fd = (x, y, z, rr, col, k) => { for (let i = 0; i < k; i++) { const a0 = i / k * Math.PI * 2, a1 = (i + 1) / k * Math.PI * 2; M.iris.tri([x, y, z], [x + Math.cos(a1) * rr, y - Math.sin(a1) * rr, z], [x + Math.cos(a0) * rr, y - Math.sin(a0) * rr, z], col); } };   // skiva vänd framåt
  fd(0, 0, 0.0124, 0.0082, '#5a3e26', 12); fd(0, 0, 0.0127, 0.0038, '#0a0806', 10); fd(0.003, 0.003, 0.013, 0.0015, '#ffffff', 6);
  for (const [x, y] of EYE) M.brow.box(x, y + 0.022, 0.09, 0.034, 0.008, 0.012, HR, HR, 0.8);
  // håret: en kalott och tofsar (fler ju högre nivå) som ger struktur och glansband
  M.hair.ball(0, 1.665, -0.012, 0.092, 0.085, 0.1, HR, n);
  for (let k = 0; k < [0, 12, 30, 60, 110][dl]; k++) { const a = r() * Math.PI * 2, b = r() * 1.2, cx = Math.sin(b) * Math.cos(a), cy = Math.cos(b), cz = Math.sin(b) * Math.sin(a); if (cz > 0.45 && cy < 0.75) continue; M.hair.ball(cx * 0.088, 1.665 + cy * 0.083, -0.012 + cz * 0.096, 0.02, 0.007, 0.03, r() < 0.6 ? HR : '#241a12', 6); }
  if (dl >= 2) M.brow.ball(0, 1.535, 0.037, 0.068, 0.047, 0.0615, '#7a5a46', n);   // skäggstubb
  M.cup.cyl(0, 0, 0, 0.038, 0.13, '#f0ece4', n, 0.044); M.cup.cyl(0, 0.13, 0, 0.046, 0.018, '#1a1a1a', n); M.cup.cyl(0, 0.04, 0, 0.042, 0.04, '#8a5a32', n, 0.044);   // kaffemugg med lock och hylsa
  M.bag.box(0, 0.8, -0.2, 0.3, 0.38, 0.12, '#3a2a1e', '#4a3a2a', 0.95); M.bag.box(0, 1.1, -0.06, 0.04, 0.4, 0.3, '#2a1e14');   // axelväska av läder och rem
  const out = {}; for (const k in M) out[k] = R.upload(['iris', 'shoe', 'cup'].includes(k) ? M[k] : M[k].smooth(dl >= 1 ? 55 : 0.1));
  return out;
}
// Fotgängare (färgas per person): ben, kropp med rock, huvud, hår.
function walkers(R) {
  const leg = new Mesh(), body = new Mesh(), head = new Mesh(), hair = new Mesh(), face = new Mesh(), bag = new Mesh();
  leg.cyl(0, -0.86, 0, 0.065, 0.86, '#ffffff', 7, 0.08); leg.box(0, -0.88, 0.03, 0.1, 0.08, 0.24, '#202020');
  body.ell(0, 0.5, 0, 0.2, 0.14, 0.92, '#ffffff', 12, 1.05); body.ball(0, 1.4, 0, 0.21, 0.07, 0.15, '#ffffff', 12); body.cyl(-0.23, 0.86, 0, 0.05, 0.56, '#ffffff', 8, 0.06); body.cyl(0.23, 0.86, 0, 0.05, 0.56, '#ffffff', 8, 0.06);
  head.ball(0, 1.6, 0, 0.085, 0.11, 0.096, '#ffffff', 12); hair.ball(0, 1.645, -0.012, 0.091, 0.085, 0.1, '#ffffff', 12);
  for (const s of [-1, 1]) face.box(s * 0.033, 1.615, 0.093, 0.022, 0.011, 0.01, '#1a1410');
  bag.box(0.26, 0.6, 0, 0.08, 0.3, 0.36, '#2a2a2a'); bag.box(0.26, 0.9, 0, 0.02, 0.3, 0.02, '#1a1a1a');
  return { leg: R.upload(leg.smooth()), body: R.upload(body.smooth()), head: R.upload(head.smooth()), hair: R.upload(hair.smooth()), face: R.upload(face), bag: R.upload(bag) };
}
function sky(R) {
  const d = new Mesh(), set = new Mesh(), over = new Mesh(), n = new Mesh(), far = new Mesh(), r = rng(31);
  skyDome(d, [[-40, '#a8b4c4'], [0, '#c8dcee'], [40, '#8ab4e0'], [240, '#3a6ab8']]);   // klarblå himmel
  skyDome(set, [[-40, '#6a5060'], [0, '#ff9a4a'], [14, '#f8a868'], [45, '#c88a9a'], [110, '#6a6a9a'], [240, '#2a3a6a']]);   // solnedgång: orange vid horisonten, rosa och lila upptill
  skyDome(over, [[-40, '#8a908e'], [0, '#c8ccc8'], [60, '#b0b6b4'], [240, '#8a9294']]);   // mulet
  for (let i = 0; i < 26; i++) { const a = r() * Math.PI * 2, dd = 200 + r() * 50, y = 80 + r() * 80, w = 40 + r() * 60, cw = Math.cos(a) * dd, sw = Math.sin(a) * dd, hh = 4 + r() * 6; d.box(cw, y, sw, w, hh, w * 0.5, '#e8eef4', '#ffffff', 0.8); set.box(cw, y * 0.7, sw, w * 1.3, hh * 0.6, w * 0.4, '#c86a5a', '#ffb070', 0.8); }   // moln
  skyDome(n, [[-40, '#0a0c14'], [0, '#2a2030'], [30, '#141a2c'], [240, '#06080e']]);   // natthimmel med stadens sken
  // silhuetten längst bort: höga torn åt båda hållen längs avenyn (följer kameran)
  for (let i = 0; i < 90; i++) { const a = r() * Math.PI * 2, dd = 230 + r() * 25, w = 8 + r() * 18, h = 30 + r() * r() * 160; far.box(Math.cos(a) * dd, -5, Math.sin(a) * dd, w, h, w, '#ffffff'); }
  far.box(0, -5, 240, 16, 220, 16, '#ffffff'); far.box(0, 215, 240, 9, 30, 9, '#ffffff', '#ffffff', 0.5); far.box(0, 245, 240, 1, 40, 1, '#ffffff');   // ett högt torn med spira rakt fram
  return { d: R.upload(d), set: R.upload(set), over: R.upload(over), n: R.upload(n), far: R.upload(far) };
}

const SC = stage((R) => ({ veh: vehicles(R), wk: walkers(R), sky: sky(R), spr: R.upload(spriteMesh()), rain: R.upload(rainMesh({ seed: 4, n: 300 })), seg: [], hero: [] }));
export const ensureCity = (canvas) => SC.ensure(canvas);
const CLOTH = ['#2a2a2e', '#5a4a3a', '#7a2a2a', '#2a3a5a', '#8a7a62', '#3a4a3a', '#c8c0b0', '#1a1a1a', '#6a5a7a', '#a86a3a'].map(hex);
const PANTS = ['#1a1a1e', '#2a3a52', '#3a3a3a', '#5a4a3a', '#2a2a3a'].map(hex), SKIN = ['#e0b090', '#c8946e', '#8a5a3a', '#f0c8a8', '#5a3a26'].map(hex), HAIR = ['#2a1e16', '#6a4a2a', '#c8a060', '#1a1a1a', '#8a8a8a'].map(hex);

// Regi (0.3.32): kameran klipper själv var 5:e sekund mellan bildutsnitt, som en filmad scen – totalbild, halvbild och
// närbild framifrån (smal bildvinkel för porträtt), låg vinkel från sidan, över axeln och en följekamera bakom.
// Kameran glider långsamt inom varje utsnitt. shotAt(t) = { i, u } (vilket utsnitt, hur långt in 0–1).
const SHOTS = [0, 1, 2, 5, 3, 4], SHOT_S = 5;
export const shotAt = (t) => { const k = Math.floor(t / SHOT_S); return { i: SHOTS[k % SHOTS.length], u: t / SHOT_S - k }; };
function director(pos, t) {
  const { i, u } = shotAt(t), x = pos.x, z = pos.z;
  if (i === 0) return { eye: [x - 6 + u, 5 - u, z - 10 + u * 2], tgt: [x - 1.5, 1.6, z + 6], fov: 0.95 };   // totalbild snett ovanifrån
  if (i === 1) return { eye: [x - 0.7 + u * 0.3, 1.55, z + 3.4 - u * 0.3], tgt: [x, 1.3, z], fov: 0.5 };   // halvbild framifrån (följer)
  if (i === 2) return { eye: [x - 0.85, 1.63, z + 1.9], tgt: [x, 1.6 - u * 0.02, z], fov: 0.3 };   // närbild på ansiktet
  if (i === 3) return { eye: [x - 2.8, 0.45, z + 0.8 - u * 1.6], tgt: [x, 1.15, z], fov: 0.62 };   // låg vinkel från gatan
  if (i === 4) return { eye: [x + 0.45, 1.78, z - 1.3], tgt: [x - 0.6, 1.5, z + 8], fov: 0.75 };   // över axeln
  return { eye: [x + 0.4, 1.45, z - 3.1], tgt: [x - 0.4, 1.25, z + 4], fov: 0.82 };   // följekamera bakom (steadicam)
}
export function drawCity(w, h, o) {
  const R = SC.R, M = SC.M, dl = Math.max(0, R.detail), tod = o.tod ?? (o.night ? 2 : 0), T0 = TOD[tod], night = tod === 2, t = o.t, SUN = T0.dir;
  const S = (M.seg[dl] || (M.seg[dl] = [0, 1, 2, 3].map((v) => segment(R, dl, v)))), HE = M.hero[dl] || (M.hero[dl] = hero(R, dl));
  const pos = walkAtCity(o.d), ph = o.d / STRIDE * Math.PI, bob = Math.abs(Math.cos(ph)) * 0.035 - 0.01, H = 0;
  look(R, { sun: T0.sun, wet: T0.wet, amb: T0.amb * (dl >= 3 ? 1.05 : 1), sunDir: T0.dir });
  const cm = o.cam, yaw = H + Math.PI + cm.yaw, cp = Math.cos(cm.pitch), tgt = [pos.x, 1.4, pos.z];
  let eye = [tgt[0] + Math.sin(yaw) * cp * cm.dist, Math.max(0.3, tgt[1] + Math.sin(cm.pitch) * cm.dist), tgt[2] + Math.cos(yaw) * cp * cm.dist], fov = 0.95;
  if (o.dir) { const D = director(pos, t); eye = D.eye; tgt[0] = D.tgt[0]; tgt[1] = D.tgt[1]; tgt[2] = D.tgt[2]; fov = D.fov; }
  const fog = T0.fog, cam = { eye, tgt, fov };
  const vp = R.frame(w, h, cam, fog, T0.fd);
  const i0 = Math.floor(pos.z / SEG), back = 2, ahead = [2, 3, 3, 4, 4][dl];
  const segs = []; for (let i = i0 - back; i <= i0 + ahead; i++) segs.push([i, S[hash(i) % 4]]);
  // ljus: gatlyktor, metrolampor, skyltfönster (natt) och billyktor
  const L = [];
  for (const [i, s] of segs) {
    const oz = i * SEG;
    if (night) { for (const [x, y, z, k] of s.lamps) L.push([x, y, z + oz, k ? 6 : 18, k ? 0.4 : 1.5, k ? 1.3 : 1.25, k ? 0.6 : 0.95]); if (dl >= 2) for (const [x, y, z] of s.shop) L.push([x, y, z + oz, 7, 1.2, 1.0, 0.75]); }
  }
  const cars = [], V = M.veh, nC = [4, 7, 10, 14, 18][dl];
  for (let k = 0; k < nC; k++) {
    const lane = [-7.5, -4.5, -1.5, 1.5, 4.5, 7.5][k % 6], sp = 9 + (k * 3.7) % 5, span = 340, z = pos.z - 100 + ((((k * 61.3 - t * sp) % span) + span) % span), ve = V[k % V.length];
    cars.push([lane, z, ve]);
    if (night && dl >= 1) L.push([lane, 0.7, z - ve.len / 2 - 3, 9, 1.1, 1.05, 0.95]);
  }
  lights(R, L, tgt);
  R.draw([M.sky.d, M.sky.set, M.sky.n, M.sky.over][tod], model(eye[0], 0, eye[2]), { unlit: true, nofog: true });
  R.draw(M.sky.far, model(eye[0], 0, eye[2]), { unlit: true, nofog: true, tint: T0.far });
  if (night) for (let i = 0; i < 120; i++) { const a = i * 2.39, dd = 238, y = 10 + (i * 37) % 120; R.sprite(M.spr, eye[0] + Math.cos(a) * dd, y, eye[2] + Math.sin(a) * dd, 1.6, SPR.flash, { add: true, nofog: true, alpha: 0.5, tint: [1, 0.85, 0.55, 1] }); }   // fönster i silhuetten
  else if (T0.sprite) { R.sprite(M.spr, eye[0] + SUN[0] * 240, SUN[1] * 240, eye[2] + SUN[2] * 240, T0.ss, SPR.flash, { add: true, nofog: true, tint: [...T0.sprite, 1] }); if (tod === 1) R.sprite(M.spr, eye[0] + SUN[0] * 240, SUN[1] * 240, eye[2] + SUN[2] * 240, 160, SPR.flash, { add: true, nofog: true, alpha: 0.35, tint: [1, 0.5, 0.2, 1] }); }   // solen (stor och orange i solnedgången)
  const gl = dl >= 3 ? (dl >= 4 ? 0.65 : 0.45) : 0;
  for (const [i, s] of segs) {
    const Mm = model(0, 0, i * SEG);
    if (s.road) R.draw(s.road, Mm, gl ? { gloss: gl * 0.55 } : {});
    if (s.wet) R.draw(s.wet, Mm, dl >= 3 ? { gloss: 1 } : {});
    if (s.g) R.draw(s.g, Mm);
    if (s.win) R.draw(s.win, Mm, dl >= 3 ? { gloss: 0.85 } : {});
    if (s.lit) R.draw(s.lit, Mm, night ? { unlit: true } : { unlit: true, tint: [0.35, 0.36, 0.4, T0.lit] });
    if (s.sign) R.draw(s.sign, Mm, night ? { unlit: true } : {});
  }
  // trafikljus: grönt/gult/rött i cykel om 24 s; avenyn och tvärgatan omvänt
  const ph2 = (t % 24) / 24, col = ph2 < 0.45 ? [0.3, 1, 0.5] : ph2 < 0.55 ? [1, 0.75, 0.1] : [1, 0.15, 0.1], dy = ph2 < 0.45 ? -0.35 : ph2 < 0.55 ? 0 : 0.35;
  for (const [i, s] of segs) for (const [x, y, z] of s.tl) R.sprite(M.spr, x, y + 0.6 + dy, z + i * SEG, night ? 1.0 : 0.55, SPR.flash, { add: true, tint: [...col, 1] });
  // gatlyktornas sken och metrolampor (natt)
  if (night) for (const [i, s] of segs) for (const [x, y, z, k] of s.lamps) R.sprite(M.spr, x, y + 0.1, z + i * SEG, k ? 1.1 : 2.2, SPR.flash, { add: true, alpha: 0.8, tint: k ? [0.3, 1, 0.5, 1] : [1, 0.88, 0.65, 1] });
  // bilarna
  for (const [x, z, ve] of cars) {
    const Mm = model(x, 0.02, z, Math.PI);
    R.draw(ve.m, Mm, dl >= 3 ? { mat: 4 } : {}); R.draw(ve.f, Mm, { unlit: true }); R.draw(ve.b, Mm, { unlit: true });
    if (night) { R.sprite(M.spr, x - 0.65, 0.5, z - ve.len / 2 - 0.1, 1.2, SPR.flash, { add: true, tint: [1, 0.95, 0.85, 1] }); R.sprite(M.spr, x + 0.65, 0.5, z - ve.len / 2 - 0.1, 1.2, SPR.flash, { add: true, tint: [1, 0.95, 0.85, 1] }); R.sprite(M.spr, x, 0.55, z + ve.len / 2 + 0.1, 0.9, SPR.flash, { add: true, alpha: 0.7, tint: [1, 0.15, 0.1, 1] }); }
  }
  // fotgängare på båda trottoarerna, åt båda hållen
  const P = M.wk, nP = [6, 14, 28, 50, 80][dl];
  for (let k = 0; k < nP; k++) {
    const dir = k % 2 ? 1 : -1, sx = k % 3 === 0 ? -1 : 1, sp = 1.1 + (k * 0.31) % 0.6, span = 220, z = pos.z - 70 + ((((k * 37.7 + dir * sp * t) % span) + span) % span), x = sx * (AV + 1.8 + (k * 1.37) % 3.4);
    if (sx > 0 && Math.abs(x - pos.x) < 0.8 && Math.abs(z - pos.z) < 1.2) continue;
    if (Math.hypot(x - eye[0], z - eye[2]) < 1.6) continue;   // inte rakt genom kameran
    const ry = dir > 0 ? 0 : Math.PI, pp = (k * 2.1 + sp * t) / 0.7 * Math.PI, c2 = Math.cos(ry), s3 = Math.sin(ry), cl = CLOTH[k % CLOTH.length], pa = PANTS[(k * 3) % PANTS.length];
    for (const sd of [-1, 1]) R.draw(P.leg, model(x + 0.09 * sd * c2, 0.9, z - 0.09 * sd * s3, ry, 1, Math.sin(pp) * 0.38 * sd), { tint: [...pa, 0.9], mat: 2 });
    const yb = Math.abs(Math.cos(pp)) * 0.025;
    R.draw(P.body, model(x, yb, z, ry), { tint: [...cl, 0.88], mat: 2 }); R.draw(P.head, model(x, yb, z, ry), { tint: [...SKIN[k % SKIN.length], 0.85], mat: 1 }); R.draw(P.hair, model(x, yb, z, ry), { tint: [...HAIR[(k * 7) % HAIR.length], 0.95], mat: 3 });
    if (dl >= 1) R.draw(P.face, model(x, yb, z, ry)); if (dl >= 2 && k % 4 === 1) R.draw(P.bag, model(x, yb, z, ry));
  }
  // personen: rock som pendlar, armar (höger håller kaffet), ben med knän, väska, andning, huvudet vrids ibland,
  // ögonen flackar (saccader) och blinkar
  const cs = 1, sway = Math.sin(ph) * 0.03, breath = Math.sin(t * 1.7) * 0.004, SKN = { mat: 1 }, CL = { mat: 2 };
  for (const side of [-1, 1]) {
    const sw = Math.sin(ph) * 0.4 * side, bend = 0.1 + 0.7 * Math.max(0, Math.cos(ph) * side), hip = [pos.x + 0.09 * side * cs, 0.93 + bob, pos.z];
    R.draw(HE.thigh, model(hip[0], hip[1], hip[2], H, 1, -sw), CL);
    const kz = -0.46 * Math.sin(-sw), ky = -0.46 * Math.cos(-sw), Ms = model(hip[0], hip[1] + ky, hip[2] + kz, H, 1, -sw + bend);
    R.draw(HE.shin, Ms, CL); R.draw(HE.shoe, Ms);
    const shp = [pos.x + 0.22 * side, 1.4 + bob + breath, pos.z], aSw = side > 0 ? -0.25 : -sw * 0.7, ea = side > 0 ? -1.25 : -0.25 + Math.max(0, -sw) * 0.4;
    R.draw(HE.arm, model(shp[0], shp[1], shp[2], H, 1, aSw), CL);
    const ez = -0.3 * Math.sin(aSw), ey = -0.3 * Math.cos(aSw), el2 = [shp[0], shp[1] + ey, shp[2] + ez], Mf = model(el2[0], el2[1], el2[2], H, 1, ea);
    R.draw(HE.fore, Mf, CL); R.draw(HE.hand, Mf, SKN);
    if (side > 0) { const hz = el2[2] - 0.33 * Math.sin(ea), hy = el2[1] - 0.33 * Math.cos(ea); R.draw(HE.cup, model(el2[0], hy - 0.02, hz + 0.02, H)); }
  }
  const Mb = model(pos.x, bob - 0.01 + breath, pos.z, H + sway);
  R.draw(HE.body, Mb, CL); R.draw(HE.neck, Mb, SKN);
  R.draw(HE.coat, model(pos.x, 0.93 + bob, pos.z, H + sway, 1, Math.sin(ph * 2) * 0.03 - 0.04), CL);
  if (dl >= 1) R.draw(HE.bag, Mb);
  const hy0 = H + sway * 2 + Math.sin(t * 0.35) * 0.25, Mh = model(pos.x, bob - 0.01 + breath, pos.z, hy0);
  R.draw(HE.head, Mh, SKN); R.draw(HE.hair, Mh, { mat: 3 }); R.draw(HE.brow, Mh, { mat: 3 }); R.draw(HE.eyes, Mh, { mat: 5 });
  const sk = Math.floor(t / 0.9), sacc = (hash(sk) % 100 / 100 - 0.5) * 0.5, sacp = (hash(sk + 7) % 100 / 100 - 0.5) * 0.25, blink = (t % 3.7) < 0.12 || (t % 11.3) < 0.1;
  const ch = Math.cos(hy0), shh = Math.sin(hy0);
  for (const [ex, ey2, ez2] of EYE) R.draw(HE.iris, model(pos.x + ex * ch + ez2 * shh, ey2 + bob - 0.01 + breath, pos.z - ex * shh + ez2 * ch, hy0 + sacc, 1, sacp), { mat: 5 });
  if (blink) R.draw(HE.lid, Mh, SKN);
  if (dl >= 1) { const bp = (t % 4) / 4; if (bp < 0.4) { const k2 = bp / 0.4; R.sprite(M.spr, pos.x + 0.06, 1.62 + k2 * 0.12, pos.z + 0.15 + k2 * 0.35, 0.08 + k2 * 0.25, SPR.smoke, { alpha: 0.25 * (1 - k2) }); } }   // ånga från kaffet
  // ånga ur brunnarna och skorstenarna (fler och tätare ju högre nivå)
  const np = [2, 3, 5, 7, 10][dl];
  for (const [i, s] of segs) for (const [x, y, z, k] of s.steam) {
    if (Math.abs(i * SEG + z - pos.z) > 140) continue;
    for (let j = 0; j < np; j++) { const f = ((t * 0.18 + j / np + x * 0.13) % 1 + 1) % 1; R.sprite(M.spr, x + Math.sin(t * 0.6 + j) * 0.4 + f * 1.5, y + f * 6 * k, z + i * SEG + f * 0.8, (0.8 + f * 3.5) * k, SPR.smoke, { alpha: (night ? 0.3 : 0.4) * (1 - f) * (f < 0.1 ? f * 10 : 1), tint: night ? [0.6, 0.62, 0.7, 1] : [0.95, 0.9, 0.85, 1] }); }
  }
  // ljusstrålar längs tvärgatorna (dag, HD och uppåt) och duggregn på natten
  if (tod === 1 && dl >= 2) for (const [i] of segs) { if (Math.abs(i * SEG + BLOCK + 10 - pos.z) > 160) continue; for (let k = 0; k < 3; k++) R.sprite(M.spr, 40 - k * 25, 6 + k * 2, i * SEG + BLOCK + 10, 30 - k * 5, SPR.smoke, { add: true, alpha: 0.05, tint: [1, 0.8, 0.5, 1] }); }
  if ((night || tod === 3) && dl >= 1) drawRain(R, M.rain, eye, t, { alpha: dl >= 3 ? 0.14 : 0.1, layers: dl >= 3 ? [[20, 0], [24, 13]] : [[20, 0]] });
  // duvor och löv på trottoaren (Hög och uppåt)
  if (dl >= 3) for (let k = 0; k < (dl >= 4 ? 10 : 5); k++) { const z = Math.floor(pos.z / 30) * 30 + (k * 13.7) % 60, x = AV + 1 + (k * 2.3) % 4.5; R.sprite(M.spr, x, 0.24, z, 0.22, SPR.spark, { tint: [0.45, 0.46, 0.5, 1], alpha: 0.95 }); }
  R.finish();
  return vp;
}
