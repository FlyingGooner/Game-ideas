// games/teknik/soldier.js – Tekniklabbets huvudscen (0.3.27, användaren: "medeltida stad, typ en by"): en soldat i bröstharnesk
// men utan hjälm går en slinga genom en medeltida by och stannar aldrig. Dag eller natt. Ju högre grafiknivå, desto fler
// detaljer (korsvirke, utskjutande övervåningar, fönsterluckor, marknadsstånd, kärror, tunnor, träd, väderkvarn, eld …),
// fler människor och fler ljuskällor (facklor, fönster, lyktor, brasa). Solen blänker i harnesket från Klassisk och uppåt,
// skarpare ju högre nivå; harnesket, pölar och fönster speglar i Hög och Mobil max. Egen design, ritad i kod med kit.js.
// Efter användarens scenbeskrivning (docs/SPEC.md "Tekniklabbet"): sen höstnatt eller höstdag med låg sol, ljusstrålar,
// markdimma, löv och aska i luften, lerig gata med hjulspår och pölar, halmtak med mossa, smedja med gnistor, tvättlinor,
// hund och höns, en knekt i gambeson, ringbrynja och harnesk med hillebard över axeln, mantel och andedräkt. Ingen hjälm.
import { Mesh, model, TEX, SPR, spriteMesh, hex, rng, stage, look, lights, skyDome } from '../kit.js';

const SUNDIR = [0.78, 0.3, 0.5], MOONDIR = [-0.5, 0.75, -0.6], SUN = (() => { const l = Math.hypot(...SUNDIR); return SUNDIR.map((x) => x / l); })();   // låg höstsol (motorns setSunDir)
const STRIDE = 1.5, PW = 2.4;   // steglängd (m), halva vägens bredd (m)

// Slingan genom byn: en mjuk, slingrande kurva, omräknad till jämna steg om 0,25 m
const STEP = 0.25, PATH = (() => {
  const f = (a) => [(80 + 16 * Math.sin(3 * a) + 8 * Math.cos(2 * a)) * Math.cos(a), (62 + 12 * Math.sin(2 * a + 1)) * Math.sin(a)];
  const raw = []; let L = 0; for (let i = 0; i <= 6000; i++) { const p = f(i / 6000 * Math.PI * 2); if (i) L += Math.hypot(p[0] - raw[i - 1][0], p[1] - raw[i - 1][1]); raw.push([...p, L]); }
  const n = Math.floor(L / STEP), X = new Float32Array(n), Z = new Float32Array(n); let j = 0;
  for (let i = 0; i < n; i++) { const s = i * L / n; while (raw[j + 1][2] < s) j++; const a = raw[j], b = raw[j + 1], k = (s - a[2]) / (b[2] - a[2] || 1); X[i] = a[0] + (b[0] - a[0]) * k; Z[i] = a[1] + (b[1] - a[1]) * k; }
  return { X, Z, n, L };
})();
export const LOOP = PATH.L;
// Platsen på slingan efter d meter: { x, z, h (riktning) }
export function walkAt(d) {
  const { X, Z, n } = PATH, u = ((d / LOOP) % 1 + 1) % 1 * n, i = Math.floor(u) % n, j = (i + 1) % n, k = u - Math.floor(u);
  const a = (i - 6 + n) % n, b = (i + 6) % n;
  return { x: X[i] + (X[j] - X[i]) * k, z: Z[i] + (Z[j] - Z[i]) * k, h: Math.atan2(X[b] - X[a], Z[b] - Z[a]) };
}
const pathDist0 = (x, z) => { let m = 1e9; for (let i = 0; i < PATH.n; i += 8) m = Math.min(m, Math.hypot(PATH.X[i] - x, PATH.Z[i] - z)); return m; };
// avståndet till vägen i ett rutnät om 1 m (för gräs, träd och stenar; räknas en gång)
const FX = 150, FZ = 130, FW = FX * 2, FH = FZ * 2; let FIELD = null;
const pathDist = (x, z) => {
  if (!FIELD) { FIELD = new Float32Array(FW * FH); for (let j = 0; j < FH; j++) for (let i = 0; i < FW; i++) FIELD[j * FW + i] = pathDist0(i - FX + 0.5, j - FZ + 0.5); }
  const i = Math.floor(x + FX), j = Math.floor(z + FZ); return i < 0 || j < 0 || i >= FW || j >= FH ? 60 + Math.hypot(Math.max(0, Math.abs(x) - FX), Math.max(0, Math.abs(z) - FZ)) : FIELD[j * FW + i];
};

const pick = (r, a) => a[Math.floor(r() * a.length)];
// Ett korsvirkeshus i lokala koordinater (framsidan mot +z), byggt in i meshar m = { g, glow, win }
function house(m, x, z, face, w, d, r, dl, out) {
  const { g, glow, win } = m, fl = 1 + (r() < 0.55 ? 1 : 0) + (dl >= 3 && r() < 0.2 ? 1 : 0), fh = 2.7, base = 0.7, H = base + fl * fh, jet = dl >= 3 && fl > 1 ? 0.35 : 0;
  const plaster = pick(r, ['#e6dcc4', '#dccfb0', '#ece4d4', '#d8c8a8', '#e0d4bc']), timber = pick(r, ['#3a2a1e', '#4a3422', '#2e221a']), roofC = r() < 0.85 ? [pick(r, ['#6a5a38', '#5e5034', '#74623e']), TEX.dirt] : [pick(r, ['#6a3a2e', '#5a3a30']), TEX.brick];   // halmtak, mörknade av regn
  for (const M of [g, glow, win]) M.at(x, 0, z, face);
  g.with(TEX.brick, () => g.box(0, 0, 0, w, base, d, '#7a746a', '#8a8478'));   // stengrund
  g.with(TEX.concrete, () => { g.box(0, base, 0, w, fh, d, plaster); if (fl > 1) g.box(0, base + fh, jet, w + jet * 2, (fl - 1) * fh, d + jet * 2, plaster); });   // väggar, utskjutande övervåning
  const W2 = w / 2 + jet, D2 = d / 2 + jet, top = H;
  if (dl >= 1) {   // korsvirke: hörnstolpar och bjälklag; fler stolpar och snedstag ju högre nivå
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) g.box(sx * (w / 2), base, sz * (d / 2), 0.22, fh, 0.22, timber);
    for (let f = 1; f <= fl; f++) { const y = base + f * fh - 0.18, o = f > 1 ? jet : 0; g.box(0, y, d / 2 + o + 0.02, w + o * 2 + 0.1, 0.2, 0.1, timber); g.box(0, y, -d / 2 - o - 0.02, w + o * 2 + 0.1, 0.2, 0.1, timber); g.box(w / 2 + o + 0.02, y, 0, 0.1, 0.2, d + o * 2, timber); g.box(-w / 2 - o - 0.02, y, 0, 0.1, 0.2, d + o * 2, timber); }
    if (dl >= 2) for (let f = 0; f < fl; f++) {
      const y0 = base + f * fh, o = f > 0 ? jet : 0, zf = d / 2 + o + 0.04;
      for (const u of [-w / 4, w / 4]) g.box(u, y0, zf, 0.16, fh, 0.06, timber);
      const q = (x0, x1) => { g.quad([x0, y0 + 0.1, zf + 0.01], [x0 + 0.18, y0 + 0.1, zf + 0.01], [x1 + 0.18, y0 + fh - 0.2, zf + 0.01], [x1, y0 + fh - 0.2, zf + 0.01], timber); };
      q(-w / 2 + 0.1, -w / 4 - 0.1); q(w / 2 - 0.28, w / 4 + 0.08);   // snedstag
    }
  }
  // fönster och dörr på framsidan (och baksidan från HD); varmt ljus i en del av dem på natten
  for (const side of dl >= 2 ? [1, -1] : [1]) for (let f = 0; f < fl; f++) for (const u of fl > 0 ? [-w / 4 - 0.05, w / 4 + 0.05] : []) {
    if (f === 0 && side === 1 && Math.abs(u) < 0.1) continue;
    const o = (f > 0 ? jet : 0) + d / 2 + 0.06, y = base + f * fh + 0.9, zz = side * o, q = (a, b, c, e, col, M) => M.quad([u + a * side, b, zz], [u + c * side, b, zz], [u + c * side, e, zz], [u + a * side, e, zz], col);
    q(-0.45, y, 0.45, y + 1.0, '#2a2218', win);
    if (dl >= 2) { g.box(u, y - 0.12, zz, 1.1, 0.12, 0.12, timber); }
    if (dl >= 3) { for (const s2 of [-1, 1]) g.box(u + s2 * 0.7, y, zz + side * 0.02, 0.32, 1.0, 0.05, pick(r, ['#2a4a32', '#6a2a22', '#2a3a5a', '#5a4a2a'])); }   // fönsterluckor
    if (dl >= 4 && f > 0 && r() < 0.5) { g.box(u, y - 0.3, zz + side * 0.15, 0.9, 0.2, 0.25, '#5a3a22'); for (let k = 0; k < 4; k++) g.box(u - 0.3 + k * 0.2, y - 0.1, zz + side * 0.15, 0.12, 0.14, 0.12, pick(r, ['#d83a4a', '#e8c83a', '#c84ad8', '#ffffff'])); }   // blomlåda
    if (r() < 0.5) glow.quad([u - 0.45 * side, y, zz + side * 0.01], [u + 0.45 * side, y, zz + side * 0.01], [u + 0.45 * side, y + 1.0, zz + side * 0.01], [u - 0.45 * side, y + 1.0, zz + side * 0.01], pick(r, ['#ffb860', '#ffc878', '#ffa848']));
  }
  g.box(0, base - 0.5, d / 2 + 0.05, 1.0, 2.2, 0.06, '#5a3a22'); g.box(0, base + 1.7, d / 2 + 0.08, 1.2, 0.12, 0.1, timber);   // dörr
  if (dl >= 2 && r() < 0.3) { g.box(0.9, base + 2.2, d / 2 + 0.5, 0.06, 0.06, 0.9, '#2a2a2a'); g.box(0.9, base + 1.5, d / 2 + 0.85, 0.6, 0.6, 0.05, pick(r, ['#8a2a22', '#2a4a6a', '#6a5a22'])); }   // hängande skylt
  // sadeltak med takfot och gavelspetsar
  const rh = d * 0.55 + 0.6, ov = 0.45, ex = W2 + 0.3, ez = D2 + ov, ry2 = top + rh;
  const slope = (s) => { const a = [-ex, top - 0.15, s * ez], b = [ex, top - 0.15, s * ez], c = [ex, ry2, 0], e = [-ex, ry2, 0]; g.with(roofC[1], () => { g.quad(a, b, c, e, roofC[0]); g.quad(e, c, b, a, roofC[0]); }); };
  slope(1); slope(-1);
  for (const s of [-1, 1]) { g.tri([s * W2, top, -D2], [s * W2, top, D2], [s * W2, ry2 - 0.2, 0], plaster); g.tri([s * W2, top, D2], [s * W2, top, -D2], [s * W2, ry2 - 0.2, 0], plaster); }
  if (dl >= 1) g.box(0, ry2 - 0.08, 0, ex * 2 + 0.1, 0.16, 0.24, timber);   // nock
  if (dl >= 3) for (let k = 0; k < 3; k++) { const u = (r() - 0.5) * ex * 1.6, f = 0.2 + r() * 0.5, s2 = r() < 0.5 ? 1 : -1, y = top - 0.1 + (ry2 - top) * f, zz = s2 * ez * (1 - f) + s2 * 0.03, sz = 0.6 + r(); g.quad([u - sz, y, zz], [u + sz, y, zz], [u + sz * 0.8, y + 0.5, zz - s2 * 0.5], [u - sz * 0.8, y + 0.5, zz - s2 * 0.5], '#4a5a2a'); g.quad([u + sz, y, zz], [u - sz, y, zz], [u - sz * 0.8, y + 0.5, zz - s2 * 0.5], [u + sz * 0.8, y + 0.5, zz - s2 * 0.5], '#4a5a2a'); }   // mossa på taket
  if (dl >= 3) { for (const s2 of [-1, 1]) g.box(s2 * (w / 2 - 0.4), 0, d / 2 + 0.02, 0.8, 0.25, 0.05, '#3e5a2a'); if (r() < 0.6) { const u = (r() - 0.5) * w * 0.4, y = base + 0.6 + r(); g.quad([u, y, d / 2 + 0.03], [u + 0.7, y, d / 2 + 0.03], [u + 0.6, y + 0.5, d / 2 + 0.03], [u + 0.05, y + 0.45, d / 2 + 0.03], '#7a5e3e'); } }   // mossa vid grunden, flagnad lerklining
  const cx = (r() - 0.5) * w * 0.5; g.with(TEX.brick, () => g.box(cx, top, -d * 0.15, 0.7, rh + 0.9, 0.7, '#6a645a'));   // skorsten
  for (const M of [g, glow, win]) M.at();
  const cs = Math.cos(face), sn = Math.sin(face), wp = (lx, ly, lz) => [x + lx * cs + lz * sn, ly, z - lx * sn + lz * cs];
  out.smoke.push(wp(cx, top + rh + 1, -d * 0.15));
  out.doors.push(wp(0.85, base + 2.2, d / 2 + 0.35));
  if (r() < 0.25) out.hearth.push(wp(-w / 4 - 0.05, base + 1.4, d / 2 + 0.12));   // öppen glugg med eldsken inifrån
}

// Gran: stam och lager av kottar (fler lager och sidor ju högre nivå), mörkt grönt med ljusare skott
function spruce(g, x, z, h, r, dl) {
  const n = [3, 4, 6, 8, 11][dl], sides = [5, 6, 7, 8, 10][dl], top = h * 0.12;
  g.cyl(x, 0, z, h * 0.025 + 0.08, h * 0.95, '#4a3424', 6, 0.04);
  for (let i = 0; i < n; i++) {
    const f = i / n, y = h * 0.14 + f * (h * 0.8), rad = (1 - f) * h * 0.25 + 0.25, th = h * 0.8 / n * 1.9, c = pick(r, ['#1c3622', '#223e28', '#28462c', '#1e3a26']);
    g.cyl(x + (r() - 0.5) * 0.15, y, z + (r() - 0.5) * 0.15, rad, th, c, sides, rad * 0.12, i % 2 ? '#2e5232' : c);
  }
  g.cyl(x, h * 0.92, z, 0.25, top, '#2a4a2e', sides, 0.01);
}
// Tall: hög, rödbrun stam och glesa, platta kronor högst upp
function pine(g, x, z, h, r, dl) {
  g.cyl(x, 0, z, 0.16 + h * 0.012, h * 0.85, '#7a4a32', 7, 0.08);
  for (let k = 0; k < [4, 5, 7, 9, 12][dl]; k++) { const a = r() * 6.3, d = 0.4 + r() * 1.8, y = h * (0.55 + r() * 0.38), w = 1.2 + r() * 1.4; g.cyl(x + Math.cos(a) * d, y, z + Math.sin(a) * d, w, 1.1 + r() * 0.6, pick(r, ['#2a4a2a', '#30522e', '#264426']), [5, 6, 7, 8, 9][dl], w * 0.5, '#3a5e34'); }
}
// Sten: en tillknycklad ikosaeder; grå sidor, mossa ovanpå; halvt nedsjunken
const ICO = (() => { const t = (1 + Math.sqrt(5)) / 2, v = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map((p) => { const l = Math.hypot(...p); return p.map((q) => q / l); });
  return { v, f: [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]] }; })();
function rock(g, x, z, s, r, moss, flat = 0.65) {
  const j = ICO.v.map((p) => [x + p[0] * s * (0.75 + r() * 0.5), (p[1] * s * flat * (0.75 + r() * 0.5)) + s * 0.1, z + p[2] * s * (0.75 + r() * 0.5)]), grey = pick(r, ['#6a6862', '#77756e', '#5e5c56', '#706a60']);
  for (const [a, b, c] of ICO.f) { const ny = (ICO.v[a][1] + ICO.v[b][1] + ICO.v[c][1]) / 3; g.tri(j[a], j[c], j[b], moss && ny > 0.45 ? pick(r, ['#4e5e30', '#5a6a36']) : ny < -0.2 ? '#4a4842' : grey); }
}
// Lövträd i höstfärger: stam och klumpar av löv
function leafy(g, x, z, h, r, dl) {
  g.cyl(x, 0, z, 0.22, h * 0.6, '#4a3626', 7, 0.14);
  for (let k = 0; k < [2, 3, 5, 7, 9][dl]; k++) { const a = r() * 6.3, d = r() * h * 0.18; const c = pick(r, ['#c8782a', '#b85a22', '#d8a03a', '#7a8a30', '#a84a1e']), cx = x + Math.cos(a) * d, cz = z + Math.sin(a) * d, cy = h * (0.55 + r() * 0.3), sz = h * (0.16 + r() * 0.1);
    const j = ICO.v.map((p) => [cx + p[0] * sz * (0.8 + r() * 0.4), cy + p[1] * sz * 0.8, cz + p[2] * sz * (0.8 + r() * 0.4)]); for (const [a2, b, c2] of ICO.f) g.tri(j[a2], j[c2], j[b], ICO.v[a2][1] < -0.3 ? '#4a3a1e' : c); }
}
// Gräs i rutor om 24 m kring vägen: strån som böjer sig i vinden, torrare gult och blommor på högre nivåer
function grass(R, dl, blocked) {
  const dens = [0, 1, 2, 3.5, 5][dl], r = rng(55), chunks = [];
  if (!dens) return chunks;
  for (let cz = -FZ; cz < FZ; cz += 24) for (let cx = -FX; cx < FX; cx += 24) {
    const m = new Mesh(); let n = 0;
    const N = Math.round(24 * 24 * dens);
    for (let k = 0; k < N; k++) {
      const x = cx + r() * 24, z = cz + r() * 24, pd = pathDist(x, z);
      if (pd < PW + 0.15 || blocked(x, z)) continue;
      const edge = pd < PW + 1.4, far = pd > 30; if (far && r() < 0.55) continue;
      const h = edge ? 0.12 + r() * 0.25 : 0.25 + r() * r() * 0.6, w = 0.035 + r() * 0.03, a = r() * Math.PI, lx = Math.cos(a) * w, lz = Math.sin(a) * w, lean = (r() - 0.5) * h * 0.5;
      const tip = r() < 0.22 ? pick(r, ['#a89a50', '#b8a860', '#9a8a48']) : pick(r, ['#6a8a34', '#7a9a3c', '#5e7e30', '#86a244']);
      m.blade([x - lx, 0, z - lz], [x + lx, 0, z + lz], [x + lean, h, z + lean * 0.5], '#2a3e1a', tip); n++;
      if (dl >= 3 && r() < 0.015) { const fc = pick(r, ['#e8e4f0', '#b08ad8', '#e8d040', '#d84a5a']); m.blade([x - 0.05, h * 0.9, z], [x + 0.05, h * 0.9, z], [x, h * 0.9 + 0.06, z + 0.05], fc, fc, 0.8); m.blade([x, h * 0.9, z - 0.05], [x, h * 0.9, z + 0.05], [x + 0.05, h * 0.9 + 0.06, z], fc, fc, 0.8); }
    }
    if (n) chunks.push([cx + 12, cz + 12, R.upload(m)]);
  }
  return chunks;
}
function village(R, dl) {
  const r = rng(77), g = new Mesh(), glow = new Mesh(), win = new Mesh(), pud = new Mesh(), cloth = new Mesh(), fire = [], torch = [], out = { smoke: [], doors: [], hearth: [] }, stalls = [], blds = [], lines = [], dogs = [], hens = [];
  g.with(TEX.dirt, () => { for (let x = -420; x < 420; x += 20) for (let z = -420; z < 420; z += 20) g.quad([x, 0, z], [x, 0, z + 20], [x + 20, 0, z + 20], [x + 20, 0, z], '#4e6a34'); });   // gräs (i rutor: Retro räknar dimman per hörn)
  // vägen: jord eller kullersten (HD och uppåt), med kantstenar från Hög
  for (let i = 0; i < PATH.n; i += 4) {
    const a = walkAt(i * STEP), b = walkAt((i + 4) * STEP + 0.05), ra = [Math.cos(a.h), -Math.sin(a.h)], rb = [Math.cos(b.h), -Math.sin(b.h)], y = 0.03;
    const q = (w0, w1, col, tx) => g.with(tx, () => g.quad([a.x + ra[0] * w1, y, a.z + ra[1] * w1], [b.x + rb[0] * w1, y, b.z + rb[1] * w1], [b.x + rb[0] * w0, y, b.z + rb[1] * w0], [a.x + ra[0] * w0, y, a.z + ra[1] * w0], col));
    q(PW, -PW, '#4e3e2c', TEX.dirt); q(PW + 1.2, PW, '#4a4a2e', TEX.dirt); q(-PW, -PW - 1.2, '#4a4a2e', TEX.dirt);   // tung, mörk lera
    if (dl >= 2) for (const o of [-0.95, 0.95]) { const y2 = 0.04, qq = (w0, w1, col, M) => M.quad([a.x + ra[0] * w1, y2, a.z + ra[1] * w1], [b.x + rb[0] * w1, y2, b.z + rb[1] * w1], [b.x + rb[0] * w0, y2, b.z + rb[1] * w0], [a.x + ra[0] * w0, y2, a.z + ra[1] * w0], col); if (dl >= 3 && r() < 0.55) qq(o + 0.2, o - 0.2, '#2a2c2e', pud); else qq(o + 0.2, o - 0.2, '#3a2e22', g); }   // hjulspår, fyllda med regnvatten på högre nivåer
    if (dl >= 2 && r() < 0.5) { const o = (r() - 0.5) * PW * 1.8, p = [a.x + ra[0] * o, a.z + ra[1] * o], an = r() * 3; g.quad([p[0], 0.05, p[1]], [p[0] + Math.cos(an) * 0.5, 0.05, p[1] + Math.sin(an) * 0.5], [p[0] + Math.cos(an) * 0.5 + 0.06, 0.05, p[1] + Math.sin(an) * 0.5 + 0.06], [p[0] + 0.06, 0.05, p[1] + 0.06], '#b8a058'); }   // halmstrå
    if (dl >= 3 && r() < 0.5) { const o = (r() - 0.5) * PW * 2.2, p = [a.x + ra[0] * o, a.z + ra[1] * o]; g.box(p[0], 0, p[1], 0.18, 0.09, 0.14, '#6a665e'); }   // småsten
    if (dl >= 3 && r() < 0.06) { const o = (r() - 0.5) * PW * 1.4, p = [a.x + ra[0] * o, a.z + ra[1] * o], s = 0.8 + r() * 1.2; pud.quad([p[0] - s, 0.045, p[1] - s * 0.7], [p[0] - s, 0.045, p[1] + s * 0.7], [p[0] + s, 0.045, p[1] + s * 0.7], [p[0] + s, 0.045, p[1] - s * 0.7], '#30302c'); }   // pöl
  }
  const free = (x, z, rad) => pathDist(x, z) > rad + PW + 1.5 && !blds.some((b) => Math.hypot(b[0] - x, b[1] - z) < b[2] + rad + 0.8);
  // hus längs slingan på båda sidor (tätare ju högre nivå) och en rad till bakom på HD och uppåt
  const step = [20, 15, 12, 11, 10][dl];
  for (let s = 0; s < LOOP; s += step) for (const side of [1, -1]) for (const row of dl >= 2 ? [0, 1] : [0]) {
    if (r() < 0.15) continue;
    const p = walkAt(s + (r() - 0.5) * 3), w = 5.5 + r() * 3.5, d = 5 + r() * 2.5, dd = PW + 3 + d / 2 + row * 13 + r() * 2, x = p.x + Math.cos(p.h) * side * dd, z = p.z - Math.sin(p.h) * side * dd, rad = Math.hypot(w, d) / 2;
    if (!free(x, z, rad - 1)) continue;
    blds.push([x, z, rad]); house({ g, glow, win }, x, z, p.h - side * Math.PI / 2, w, d, r, dl, out);
  }
  // torget i mitten: brunn, marknadsstånd (Klassisk och uppåt), brasa (Hög och uppåt), kapell med klocktorn
  g.with(TEX.concrete, () => g.disc(0, 0.035, 0, 17, '#8a8274', 24));
  g.with(TEX.brick, () => g.cyl(0, 0, 0, 1.3, 0.9, '#7a746a', 12)); g.disc(0, 0.5, 0, 1.05, '#1a2228', 12);
  for (const s of [-1, 1]) g.box(s * 1.1, 0.9, 0, 0.16, 1.9, 0.16, '#4a3422'); g.box(0, 2.8, 0, 2.6, 0.12, 0.2, '#4a3422'); g.box(0, 2.9, 0, 2.8, 0.5, 1.8, '#7a3426', '#7a3426', 0.1);
  blds.push([0, 0, 2]);
  if (dl >= 1) for (let k = 0; k < [0, 4, 6, 8, 10][dl]; k++) {
    const a = k / [1, 4, 6, 8, 10][dl] * Math.PI * 2 + 0.3, x = Math.cos(a) * 10, z = Math.sin(a) * 10, ry = -a + Math.PI / 2, col = pick(r, ['#b83a2a', '#2a5aa8', '#d8b03a', '#3a8a4a', '#e8e0d0', '#8a3a8a']);
    g.at(x, 0, z, ry); for (const [px, pz] of [[-1.4, -0.8], [1.4, -0.8], [-1.4, 0.8], [1.4, 0.8]]) g.box(px, 0, pz, 0.12, pz < 0 ? 2.6 : 2.2, 0.12, '#4a3422');
    g.box(0, 0.8, 0.3, 2.8, 0.12, 1.1, '#6a4a2a'); for (let j = 0; j < 6; j++) g.box(-1.1 + j * 0.44, 0.92, 0.3 + (r() - 0.5) * 0.4, 0.3, 0.22, 0.3, pick(r, ['#c8a03a', '#a83a2a', '#5a8a3a', '#d8c8a8', '#8a5a2a']));   // bord med varor
    g.at(); cloth.at(x, 0, z, ry); cloth.quad([-1.6, 2.65, -1.0], [1.6, 2.65, -1.0], [1.6, 2.2, 1.1], [-1.6, 2.2, 1.1], col); cloth.quad([1.6, 2.65, -1.0], [-1.6, 2.65, -1.0], [-1.6, 2.2, 1.1], [1.6, 2.2, 1.1], col); cloth.at();
    stalls.push([x - Math.sin(ry) * -1.2, z - Math.cos(ry) * -1.2, ry + Math.PI]); blds.push([x, z, 2]);
  }
  if (dl >= 3) { for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI; g.at(0, 0, 13, a); g.box(0, 0.05, 0, 0.25, 0.25, 1.6, '#4a3422'); } g.at(); fire.push([0, 0.4, 13, 1.6]); blds.push([0, 13, 1.5]); }
  { const cx = 0, cz = -24; if (free(cx, cz, 6)) { g.with(TEX.brick, () => { g.box(cx, 0, cz, 8, 6, 12, '#9a948a'); g.box(cx, 0, cz + 7, 3.4, 15, 3.4, '#9a948a'); }); g.box(cx, 6, cz, 8.6, 3.2, 12.6, '#5a5a62', '#5a5a62', 0.05); g.box(cx, 15, cz + 7, 3.8, 5, 3.8, '#5a5a62', '#5a5a62', 0.05); win.quad([cx - 0.6, 10, cz + 8.72], [cx + 0.6, 10, cz + 8.72], [cx + 0.6, 12.4, cz + 8.72], [cx - 0.6, 12.4, cz + 8.72], '#1a1410'); glow.quad([cx - 0.9, 1.5, cz - 6.02], [cx + 0.9, 1.5, cz - 6.02], [cx + 0.9, 4.2, cz - 6.02], [cx - 0.9, 4.2, cz - 6.02], '#ffb860'); blds.push([cx, cz, 7]); } }
  // smedjan längre ner på gatan: öppen framsida, ässja som glöder, städ; gnistorna ritas varje bild
  let forge = null;
  { const p = walkAt(LOOP * 0.32), side = 1, dd = PW + 4.5, x = p.x + Math.cos(p.h) * side * dd, z = p.z - Math.sin(p.h) * side * dd, ry = p.h - side * Math.PI / 2;
    g.at(x, 0, z, ry); for (const [px, pz] of [[-3, 2], [3, 2], [-3, -2], [3, -2]]) g.box(px, 0, pz, 0.3, 3.2, 0.3, '#3a2a1e');
    g.with(TEX.brick, () => { g.box(0, 0, -2.1, 6.4, 3.2, 0.3, '#5a5248'); g.box(-1.6, 0, -1.2, 1.8, 1.0, 1.4, '#6a645a'); g.box(-1.6, 1.0, -1.6, 0.9, 2.8, 0.9, '#6a645a', '#6a645a', 0.7); });
    glow.box(-1.6, 1.0, -1.2, 1.3, 0.06, 0.9, '#ff7a20');
    g.with(TEX.metal, () => { g.box(0.8, 0, 0.2, 0.4, 0.6, 0.4, '#3a3028'); g.box(0.8, 0.6, 0.2, 0.9, 0.22, 0.32, '#2a2a2c'); });
    g.with(TEX.dirt, () => { g.quad([-3.6, 3.2, 2.6], [3.6, 3.2, 2.6], [3.6, 4.6, -0.2], [-3.6, 4.6, -0.2], '#5e5034'); g.quad([3.6, 3.2, -2.6], [-3.6, 3.2, -2.6], [-3.6, 4.6, -0.2], [3.6, 4.6, -0.2], '#5e5034'); g.quad([3.6, 4.6, -0.2], [-3.6, 4.6, -0.2], [-3.6, 3.2, 2.6], [3.6, 3.2, 2.6], '#5e5034'); g.quad([-3.6, 4.6, -0.2], [3.6, 4.6, -0.2], [3.6, 3.2, -2.6], [-3.6, 3.2, -2.6], '#5e5034'); });
    g.at(); glow.at();
    const cs = Math.cos(ry), sn = Math.sin(ry), wp = (lx, ly, lz) => [x + lx * cs + lz * sn, ly, z - lx * sn + lz * cs];
    forge = { hearth: wp(-1.6, 1.2, -1.2), anvil: wp(0.8, 0.85, 0.2), smoke: wp(-1.6, 4.8, -1.6) }; out.smoke.push(forge.smoke); blds.push([x, z, 4.5]); }
  // tvättlinor med linnetyg (svänger i vinden), hund vid en husknut, höns vid en gärdsgård, låda med rovor
  if (dl >= 2) for (let k = 0; k < [0, 0, 4, 7, 10][dl]; k++) { const p = walkAt(r() * LOOP), side = r() < 0.5 ? 1 : -1, dd = PW + 3, x = p.x + Math.cos(p.h) * side * dd, z = p.z - Math.sin(p.h) * side * dd; if (!free(x, z, 1.5)) continue; const ry = p.h; for (const s2 of [-2, 2]) g.box(x + Math.cos(ry) * 0 + Math.sin(ry) * s2, 0, z + Math.cos(ry) * s2, 0.1, 2.3, 0.1, '#4a3a2a'); lines.push([x, 2.2, z, ry + Math.PI / 2, r() * 6]); }
  if (dl >= 2) for (let k = 0; k < [0, 0, 1, 2, 3][dl]; k++) { const b = blds[Math.floor(r() * blds.length)]; dogs.push([b[0] + b[2] * 0.8, b[1] + b[2] * 0.8, r() * 6, r() * 6]); }
  if (dl >= 3) for (let k = 0; k < 2; k++) { const p = walkAt(r() * LOOP), side = r() < 0.5 ? 1 : -1, dd = PW + 3.5, x = p.x + Math.cos(p.h) * side * dd, z = p.z - Math.sin(p.h) * side * dd; if (!free(x, z, 2)) continue;
    for (let j = -3; j <= 3; j += 0.5) { const fx = x + Math.sin(p.h) * j, fz = z + Math.cos(p.h) * j; g.at(fx, 0, fz, p.h + 0.5); g.box(0, 0, 0, 0.07, 1.2, 0.07, '#6a5a40'); g.at(fx, 0, fz, p.h - 0.5); g.box(0, 0, 0, 0.07, 1.2, 0.07, '#6a5a40'); g.at(); }   // gärdsgård med snedställda störar
    g.box(x + Math.sin(p.h) * 0, 0.9, z, Math.abs(Math.cos(p.h)) * 0.06 + Math.abs(Math.sin(p.h)) * 6, 0.06, Math.abs(Math.sin(p.h)) * 0.06 + Math.abs(Math.cos(p.h)) * 6, '#5a4a32');
    for (let j = 0; j < (dl >= 4 ? 6 : 4); j++) hens.push([x + Math.cos(p.h) * side * -(1 + r() * 1.5) + Math.sin(p.h) * (r() - 0.5) * 5, z - Math.sin(p.h) * side * -(1 + r() * 1.5) + Math.cos(p.h) * (r() - 0.5) * 5, r() * 6]); }
  if (dl >= 3) for (const [x, , z] of out.doors.slice(0, 6)) { g.box(x + 0.6, 0, z, 0.7, 0.4, 0.5, '#7a5a34'); for (let j = 0; j < 5; j++) g.box(x + 0.4 + (j % 3) * 0.2, 0.4, z - 0.1 + (j > 2 ? 0.2 : 0), 0.14, 0.12, 0.14, '#c8a8b8', '#6a8a3a'); }   // smutsiga rovor
  // facklor längs vägen (fler ju högre nivå) och lyktor vid dörrarna
  for (let s = 5; s < LOOP; s += [40, 28, 22, 18, 14][dl]) {
    const p = walkAt(s), side = Math.floor(s / 10) % 2 ? 1 : -1, x = p.x + Math.cos(p.h) * side * (PW + 0.8), z = p.z - Math.sin(p.h) * side * (PW + 0.8);
    g.box(x, 0, z, 0.14, 2.4, 0.14, '#3a2a1e'); g.box(x, 2.3, z, 0.24, 0.3, 0.24, '#2a2420'); torch.push([x, 2.75, z]);
  }
  const doors = out.doors.filter(() => r() < [0, 0.2, 0.35, 0.5, 0.7][dl]);
  for (const [x, y, z] of doors) torch.push([x, y, z, 0.6]);
  // saker kring husen: tunnor, lådor, vedtravar, kärror, staket, träd, höstackar, åkrar
  const props = [0, 30, 70, 130, 200][dl];
  for (let k = 0; k < props; k++) {
    const s = r() * LOOP, p = walkAt(s), side = r() < 0.5 ? 1 : -1, dd = PW + 1.6 + r() * 2.5, x = p.x + Math.cos(p.h) * side * dd, z = p.z - Math.sin(p.h) * side * dd, kind = r();
    if (!free(x, z, 0.3) && kind > 0.15) continue;
    if (kind < 0.35) { for (let j = 0; j < 1 + (r() * 3 | 0); j++) g.with(TEX.metal, () => g.cyl(x + j * 0.7, 0, z, 0.32, 0.9, '#6a4a2a', 10, 0.36)); }   // tunnor
    else if (kind < 0.55) { g.box(x, 0, z, 0.8, 0.7, 0.8, '#8a6a3a'); if (r() < 0.5) g.box(x + 0.1, 0.7, z, 0.6, 0.5, 0.6, '#9a7a4a'); }   // lådor
    else if (kind < 0.7 && dl >= 2) { for (let j = 0; j < 3; j++) g.box(x, j * 0.28, z, 1.6, 0.28, 0.6, '#7a5a3a'); }   // vedtrave
    else if (kind < 0.8 && dl >= 2) { g.at(x, 0, z, p.h); g.box(0, 0.6, 0, 1.4, 0.5, 2.4, '#6a4a2a'); for (const s2 of [-1, 1]) { g.at(x, 0, z, p.h); } g.at(); const cs = Math.cos(p.h), sn = Math.sin(p.h); for (const s2 of [-0.8, 0.8]) g.cyl(x + s2 * cs, 0, z - s2 * sn, 0.55, 0.12, '#3a2a1a', 10); }   // kärra
    else if (kind < 0.9 && dl >= 1) { const tx = x + Math.cos(p.h) * side * 3, tz = z - Math.sin(p.h) * side * 3; if (free(tx, tz, 1.5)) { leafy(g, tx, tz, 6 + r() * 4, r, dl); blds.push([tx, tz, 1.6]); } }   // lövträd i höstfärger
  }
  if (dl >= 1) for (let k = 0; k < [0, 3, 5, 8, 10][dl]; k++) {   // åkrar med höstackar och staket utanför byn
    const a = r() * Math.PI * 2, d = 125 + r() * 60, x = Math.cos(a) * d, z = Math.sin(a) * d * 0.85, w = 18 + r() * 14, ry = r() * Math.PI;
    g.at(x, 0, z, ry); for (let j = 0; j < 8; j++) g.quad([-w / 2, 0.02, -w / 2 + j * w / 8], [-w / 2, 0.02, -w / 2 + (j + 0.6) * w / 8], [w / 2, 0.02, -w / 2 + (j + 0.6) * w / 8], [w / 2, 0.02, -w / 2 + j * w / 8], k % 2 ? '#b8a050' : '#6a8a3a');
    if (dl >= 2) for (let j = -w / 2; j <= w / 2; j += 2.5) for (const s2 of [-1, 1]) { g.box(j, 0, s2 * w / 2, 0.12, 1.1, 0.12, '#5a4a32'); g.box(j + 1.25, 0.8, s2 * w / 2, 2.5, 0.1, 0.06, '#5a4a32'); }
    for (let j = 0; j < 3; j++) g.cyl((r() - 0.5) * w * 0.7, 0, (r() - 0.5) * w * 0.7, 1.2, 1.6, '#c8a850', 10, 0.2);
    g.at();
  }
  // skogen: granar och tallar utanför byn (fler, högre och mer detaljerade ju högre nivå), lövträd och döda stockar emellan
  for (let k = 0, tries = 0; k < [30, 80, 170, 280, 420][dl] && tries < 6000; tries++) {
    const a = r() * Math.PI * 2, d = 20 + r() * r() * 190, x = Math.cos(a) * (60 + d) * 1.15, z = Math.sin(a) * (50 + d), pd = pathDist(x, z);
    if (pd < 16 || Math.hypot(x, z) > 245 || blds.some((b) => Math.hypot(b[0] - x, b[1] - z) < b[2] + 3)) continue;
    const h = 9 + r() * 12 + Math.min(8, pd * 0.1), kind = r();
    if (kind < 0.62) spruce(g, x, z, h, r, dl); else if (kind < 0.9) pine(g, x, z, h * 1.15, r, dl); else leafy(g, x, z, 6 + r() * 5, r, dl);
    blds.push([x, z, 1.2]); k++;
    if (dl >= 2 && r() < 0.06) g.cyl(x + 3, 0, z + 1, 0.3, 0.5, '#5a4030', 7, 0.28);   // stubbe
    if (dl >= 2 && r() < 0.05) { g.at(x + 2, 0.3, z - 2, r() * 3); g.with(TEX.metal, () => g.box(0, 0, 0, 0.55, 0.55, 5 + r() * 3, '#5a4632')); g.at(); }   // fallen stock
  }
  // stenar: småsten längs vägkanten, stora stenblock i ängen och skogen (mossiga), en kvarnsten här och där
  for (let k = 0; k < [0, 50, 130, 260, 450][dl]; k++) { const p = walkAt(r() * LOOP), side = r() < 0.5 ? 1 : -1, dd = PW + 0.2 + r() * 1.4, x = p.x + Math.cos(p.h) * side * dd, z = p.z - Math.sin(p.h) * side * dd; if (!blds.some((b) => Math.hypot(b[0] - x, b[1] - z) < b[2])) rock(g, x, z, 0.08 + r() * 0.22, r, false); }
  for (let k = 0, tries = 0; k < [6, 20, 45, 80, 130][dl] && tries < 3000; tries++) { const x = (r() - 0.5) * 360, z = (r() - 0.5) * 300, pd = pathDist(x, z); if (pd < PW + 2 || blds.some((b) => Math.hypot(b[0] - x, b[1] - z) < b[2] + 1.5)) continue; const s2 = 0.5 + r() * r() * 2.2; rock(g, x, z, s2, r, dl >= 1); if (dl >= 3 && r() < 0.6) for (let j = 0; j < 3; j++) rock(g, x + (r() - 0.5) * s2 * 3, z + (r() - 0.5) * s2 * 3, s2 * (0.2 + r() * 0.3), r, true); blds.push([x, z, s2]); k++; }
  // palissad av spetsade stockar på byns yttersida (HD och uppåt), med lutande stöttor
  if (dl >= 2) for (let s = LOOP * 0.55; s < LOOP * 0.78; s += 0.48) {
    const p = walkAt(s), side = -1, dd = 26, x = p.x + Math.cos(p.h) * side * dd, z = p.z - Math.sin(p.h) * side * dd, hh = 3.4 + r() * 0.9;
    if (blds.some((b) => Math.hypot(b[0] - x, b[1] - z) < b[2] + 0.3)) continue;
    g.cyl(x, 0, z, 0.2, hh, pick(r, ['#5e4630', '#6a5036', '#54402c']), dl >= 3 ? 7 : 5, 0.19); g.cyl(x, hh, z, 0.19, 0.7, '#7a6448', dl >= 3 ? 7 : 5, 0.02);
    if (dl >= 3 && Math.round(s / 0.48) % 12 === 0) { g.at(x, 0, z, p.h); g.box(0, 0, -1.2, 0.18, 0.18, 2.6, '#4a3a28'); g.at(); }
  }
  // väderkvarn (HD och uppåt) – vingarna ritas och snurrar varje bild
  const mill = dl >= 2 ? [150, 30, -0.4] : null;
  if (mill) { g.with(TEX.concrete, () => g.cyl(mill[0], 0, mill[1], 3.4, 10, '#d8d0c0', 12, 2.4)); g.cyl(mill[0], 10, mill[1], 2.6, 2.4, '#5a3a2a', 12, 0.3); }
  // himlen: dag och natt, och en ring av kullar, skog och en borg i fjärran (ritas vid kameran)
  const skyD = new Mesh(), skyN = new Mesh(), stars = new Mesh(), far = new Mesh();
  skyDome(skyD, [[-30, '#8a8478'], [0, '#d8b480'], [18, '#a8a094'], [60, '#7a8698'], [220, '#4a5a74']]);   // sen höstdag: gyllene horisont, blygrå himmel
  for (let i = 0; i < [10, 18, 28, 40, 55][dl]; i++) { const a = r() * Math.PI * 2, d = 170 + r() * 50, x = Math.cos(a) * d, z = Math.sin(a) * d, y = 70 + r() * 60, sw = 30 + r() * 50; skyD.box(x, y, z, sw, 5 + r() * 8, sw * 0.6, pick(r, ['#8a8a90', '#7a7c84', '#9a989a']), '#b8b4b0', 0.8); }   // söndertrasat molntäcke
  skyDome(skyN, [[-30, '#05060c'], [0, '#141a2a'], [25, '#0a0e1e'], [90, '#04060e'], [220, '#020308']]);
  for (let i = 0; i < 300; i++) { const a = r() * Math.PI * 2, e = 0.12 + r() * 1.3, x = Math.cos(a) * Math.cos(e) * 250, y = Math.sin(e) * 250, z = Math.sin(a) * Math.cos(e) * 250, s = 0.4 + r() * 0.7; stars.box(x, y, z, s, s, s, r() < 0.2 ? '#a8c0ff' : '#ffffff'); }
  stars.disc(0, 0, 0, 0, '#000000');
  for (let i = 0; i < 70; i++) { const a = i / 70 * Math.PI * 2, d = 235, x = Math.cos(a) * d, z = Math.sin(a) * d, h = 10 + Math.sin(a * 3) * 6 + r() * 6; far.box(x, -2, z, 30, h, 30, '#5a7a6a', '#6a8a7a', 0.4); }
  for (let i = 0; i < [40, 80, 120, 160, 200][dl]; i++) { const a = r() * Math.PI * 2, d = 215 + r() * 12, x = Math.cos(a) * d, z = Math.sin(a) * d, h = 5 + r() * 6; far.box(x, 4, z, 2.6, h, 2.6, '#3a5a44', '#3a5a44', 0.05); }
  { const a = -0.9, x = Math.cos(a) * 225, z = Math.sin(a) * 225; far.box(x, 10, z, 22, 14, 14, '#7a7a80'); for (const s of [-1, 1]) far.box(x + s * 12, 10, z, 6, 24, 6, '#7a7a80', '#5a5a64'); far.box(x, 10, z, 7, 30, 7, '#7a7a80', '#5a5a64', 0.8); for (let k = -5; k <= 5; k++) far.box(x + k * 2, 24, z + 7, 1, 1.2, 1, '#7a7a80'); }   // borgen
  const moon = new Mesh(); moon.disc(0, 0, 0, 7, '#e8ecf8', 20);
  const up = (m) => (m.d.length ? R.upload(m) : null);
  const blk = new Uint8Array(FW * FH); for (const [bx, bz, br] of blds) { if (br > 6) continue; for (let j = Math.floor(bz - br + FZ); j <= bz + br + FZ; j++) for (let i = Math.floor(bx - br + FX); i <= bx + br + FX; i++) if (i >= 0 && j >= 0 && i < FW && j < FH && Math.hypot(i - FX + 0.5 - bx, j - FZ + 0.5 - bz) < br * 0.85) blk[j * FW + i] = 1; }
  const gch = grass(R, dl, (x, z) => { const i = Math.floor(x + FX), j = Math.floor(z + FZ); return i >= 0 && j >= 0 && i < FW && j < FH && blk[j * FW + i] === 1; });
  return { gch, g: R.upload(g), glow: up(glow), win: up(win), pud: up(pud), cloth: up(cloth), skyD: R.upload(skyD), skyN: R.upload(skyN), stars: R.upload(stars), far: R.upload(far), moon: R.upload(moon),
    torch, fire, smoke: out.smoke, stalls, mill, forge, lines, dogs, hens, hearth: out.hearth };
}

function soldier(R) {
  const thigh = new Mesh(), shin = new Mesh(), body = new Mesh(), plate = new Mesh(), head = new Mesh(), arm = new Mesh(), cape = new Mesh();
  const G = '#4a4a4c', HO = '#3e3a34', SK = '#c8946e', HR = '#3a2618', ST = '#a8acb4', LE = '#4a3020';   // mörkgrå gambeson, hamrat stål
  thigh.ell(0, -0.48, 0, 0.08, 0.09, 0.48, HO, 12, 1.15);
  shin.ell(0, -0.46, 0, 0.07, 0.075, 0.46, LE, 12, 1.12); shin.box(0, -0.48, 0.03, 0.17, 0.12, 0.28, '#2a1e16'); shin.with(TEX.metal, () => shin.box(0, -0.14, 0.07, 0.15, 0.12, 0.05, ST));   // läderstövel, knäskydd
  body.ell(0, 0.82, 0, 0.18, 0.12, 0.62, G, 14, 1.12); body.ball(0, 1.42, 0, 0.215, 0.07, 0.13, G, 14);   // vadderad vapenrock med rundade axlar
  body.with(TEX.grate, () => body.box(0, 0.72, 0, 0.42, 0.3, 0.26, '#7a7c80', '#7a7c80', 1.05));   // ringbrynja nedtill
  body.box(0, 0.98, 0, 0.42, 0.07, 0.27, LE); body.box(0, 1.46, 0, 0.1, 0.08, 0.1, SK);   // bälte, hals
  body.with(TEX.metal, () => { body.box(-0.24, 0.45, -0.02, 0.05, 0.62, 0.08, '#2a2018'); body.box(-0.24, 1.0, -0.02, 0.2, 0.04, 0.05, '#c8a040'); body.box(-0.24, 1.04, -0.02, 0.04, 0.14, 0.04, '#3a2a1a'); });   // svärd i skidan, parerstång, kavel
  body.with(TEX.metal, () => body.box(0.24, 0.62, 0.06, 0.04, 0.34, 0.05, '#3a3a3c'));   // dolk
  body.box(0.12, 0.84, 0.15, 0.14, 0.14, 0.07, '#5a3a22'); body.cyl(-0.12, 0.72, -0.16, 0.07, 0.22, '#6a4a2a', 8);   // läderpung, träflaska
  for (let k = 0; k < 6; k++) body.box(-0.15 + k * 0.06, 0.88 + (k % 2) * 0.12, 0.112, 0.012, 0.08, 0.004, '#2a2a2a');   // grova stygn
  plate.with(TEX.metal, () => { plate.box(0, 0.95, 0, 0.42, 0.44, 0.27, ST, ST, 0.94); plate.box(0, 1.08, 0.14, 0.06, 0.28, 0.02, '#d8dce4'); for (const s of [-1, 1]) plate.box(s * 0.25, 1.36, 0, 0.18, 0.1, 0.22, ST); });   // bröstharnesk med mittrygg, axelskydd
  arm.ell(0, -0.34, 0, 0.055, 0.06, 0.34, G, 10, 1.15); arm.with(TEX.metal, () => arm.box(0, -0.62, 0, 0.11, 0.3, 0.12, ST)); arm.box(0, -0.72, 0, 0.1, 0.1, 0.1, LE);   // överarm, armskydd, handske
  head.ball(0, 1.6, 0, 0.088, 0.115, 0.1, SK, 16); head.ball(0, 1.645, -0.018, 0.096, 0.09, 0.104, HR, 16); head.ell(0, 1.47, -0.06, 0.08, 0.05, 0.16, HR, 10, 1.1);   // ansikte, hår till nacken
  head.box(-0.036, 1.615, 0.096, 0.026, 0.012, 0.01, '#1a1410'); head.box(0.036, 1.615, 0.096, 0.026, 0.012, 0.01, '#1a1410'); head.ball(0, 1.53, 0.035, 0.078, 0.07, 0.07, HR, 12); head.ball(0, 1.585, 0.1, 0.014, 0.026, 0.02, '#b07a58', 8);   // ögon, skägg, näsa
  for (const s of [-1, 1]) head.ball(s * 0.088, 1.6, 0, 0.015, 0.03, 0.022, SK, 8);
  cape.box(0, -0.95, 0, 0.26, 0.95, 0.04, '#3a3a2e', '#4a4a3a', 0.8); cape.box(0, -0.95, 0, 0.27, 0.14, 0.045, '#2a2a20');   // tung yllekappe över ena axeln, blöt nederkant med lerstänk
  const halb = new Mesh(); halb.with(TEX.metal, () => { halb.box(0, -0.4, 0, 0.045, 2.3, 0.045, '#8a6a42'); halb.box(0, 1.55, 0.1, 0.03, 0.42, 0.26, '#6a6c70'); halb.box(0, 1.68, 0.24, 0.032, 0.16, 0.04, '#d8dce4'); halb.box(0, 1.9, 0, 0.03, 0.32, 0.03, '#6a6c70'); halb.box(0, 1.6, -0.12, 0.03, 0.08, 0.16, '#6a6c70'); });   // hillebard: askträskaft, blad med slipad egg, spets, hake
  return { thigh: R.upload(thigh.smooth()), shin: R.upload(shin.smooth()), body: R.upload(body.smooth()), plate: R.upload(plate), head: R.upload(head.smooth()), arm: R.upload(arm.smooth()), cape: R.upload(cape), halb: R.upload(halb) };
}
function people(R) {
  const leg = new Mesh(), body = new Mesh(), skirt = new Mesh(), head = new Mesh(), hair = new Mesh(), blade = new Mesh();
  leg.ell(0, -0.84, 0, 0.065, 0.075, 0.84, '#ffffff', 10, 1.2);
  body.ell(0, 0.82, 0, 0.19, 0.12, 0.56, '#ffffff', 12, 1.0); body.ball(0, 1.38, 0, 0.2, 0.07, 0.13, '#ffffff', 12); body.ell(-0.23, 0.9, 0, 0.045, 0.05, 0.5, '#ffffff', 8, 1.2); body.ell(0.23, 0.9, 0, 0.045, 0.05, 0.5, '#ffffff', 8, 1.2);
  skirt.ell(0, 0.02, 0, 0.27, 0.2, 0.9, '#ffffff', 14, 0.68);
  head.ball(0, 1.56, 0, 0.085, 0.11, 0.096, '#ffffff', 12); hair.ball(0, 1.6, -0.014, 0.092, 0.088, 0.1, '#ffffff', 12);
  blade.box(0, -0.4, 0, 0.12, 0.8, 9, '#e8e0d0'); blade.box(0, -0.4, 0, 9, 0.8, 0.12, '#e8e0d0');   // väderkvarnens vingar (kors)
  const dog = new Mesh(), dogH = new Mesh(), hen = new Mesh(), linen = new Mesh(), bucket = new Mesh();
  dog.box(0, 0.32, 0, 0.22, 0.24, 0.7, '#6a5a44'); for (const [x, z] of [[-0.08, 0.26], [0.08, 0.26], [-0.08, -0.26], [0.08, -0.26]]) dog.box(x, 0, z, 0.06, 0.34, 0.06, '#5a4a38'); dog.box(0, 0.48, -0.36, 0.04, 0.04, 0.24, '#6a5a44');   // mager hund
  dogH.box(0, -0.06, 0.08, 0.16, 0.16, 0.24, '#6a5a44'); dogH.box(0, -0.08, 0.24, 0.08, 0.08, 0.1, '#3a2e24'); for (const s of [-1, 1]) dogH.box(s * 0.06, 0.08, 0.02, 0.04, 0.08, 0.04, '#5a4a38');
  hen.box(0, 0.12, 0, 0.16, 0.16, 0.24, '#c8b090'); hen.box(0, 0.24, 0.1, 0.08, 0.1, 0.08, '#c8b090'); hen.box(0, 0.32, 0.11, 0.03, 0.04, 0.05, '#c83a2a'); hen.box(0, 0.26, 0.16, 0.03, 0.03, 0.05, '#d8a02a');
  linen.box(-4, 0, 0, 8, 0.02, 0.02, '#3a3a3a'); [[-3.3, '#d8d0bc'], [-2.2, '#c8bca4'], [-0.9, '#e0d8c8'], [0.4, '#b8b0a0'], [1.7, '#d0c8b0'], [2.9, '#c8c0a8']].forEach(([x, c], i) => linen.box(x, -0.9 - (i % 2) * 0.2, 0, 0.9, 0.9 + (i % 2) * 0.2, 0.03, c));
  bucket.cyl(0, -0.25, 0, 0.13, 0.25, '#5a4a32', 8, 0.15);
  // detaljer på byborna (0.3.29): ansikte, bälte, skor, halmhatt, förkläde, korg
  const face = new Mesh(), kit = new Mesh(), hat = new Mesh(), apron = new Mesh(), basket = new Mesh();
  for (const sd of [-1, 1]) face.box(sd * 0.033, 1.575, 0.093, 0.022, 0.011, 0.01, '#1a1410'); face.ball(0, 1.54, 0.096, 0.013, 0.025, 0.018, '#b07a58', 8); face.box(0, 1.505, 0.085, 0.04, 0.009, 0.008, '#6a3a2a');
  kit.box(0, 0.9, 0, 0.4, 0.05, 0.24, '#3a2818'); kit.box(0.12, 0.8, 0.12, 0.08, 0.1, 0.04, '#5a3a22'); kit.box(0, 1.38, 0, 0.3, 0.06, 0.23, '#2a2018');
  hat.cyl(0, 1.66, 0, 0.32, 0.03, '#c8a868', 12, 0.32, '#d8b878'); hat.cyl(0, 1.69, 0, 0.13, 0.12, '#c8a868', 10, 0.1, '#d8b878'); hat.cyl(0, 1.69, 0, 0.135, 0.025, '#6a3a22', 10);
  apron.box(0, 0.38, 0.17, 0.32, 0.55, 0.02, '#d8d0bc'); apron.box(0, 0.92, 0.12, 0.34, 0.03, 0.01, '#d8d0bc');
  basket.cyl(0, 0, 0, 0.2, 0.18, '#8a6a3a', 9, 0.24, '#5a3a22'); basket.box(0, 0.1, 0, 0.3, 0.06, 0.1, '#c84a2a').box(0.05, 0.12, 0.05, 0.12, 0.08, 0.12, '#6a8a2a');
  // häst med kärra (HD och uppåt): kropp, hals, huvud med man, svans; ben och hjul ritas var för sig
  const horse = new Mesh(), hleg = new Mesh(), cart = new Mesh(), wheel = new Mesh(), HC = '#6a4426', HD = '#3a2416';
  horse.box(0, 1.0, 0, 0.5, 0.62, 1.5, HC, '#7a5232', 0.92); horse.box(0, 1.05, 0.55, 0.52, 0.6, 0.5, HC);   // bål och bringa
  horse.at(0, 1.45, 0.78, 0); horse.box(0, 0, 0, 0.26, 0.6, 0.34, HC, HC, 0.8); horse.at();   // hals
  horse.box(0, 1.92, 1.02, 0.22, 0.22, 0.6, HC, HC, 0.8); horse.box(0, 1.92, 1.32, 0.18, 0.16, 0.08, HD);   // huvud och mule
  for (const sd of [-1, 1]) { horse.box(sd * 0.07, 2.12, 0.86, 0.05, 0.12, 0.06, HC); horse.box(sd * 0.112, 2.02, 1.12, 0.012, 0.03, 0.03, '#0a0806'); }   // öron och ögon
  horse.box(0, 1.6, 0.72, 0.08, 0.6, 0.36, HD); horse.box(0, 1.98, 0.88, 0.1, 0.1, 0.16, HD);   // man
  horse.box(0, 0.75, -0.82, 0.12, 0.6, 0.12, HD, HD, 0.6);   // svans
  horse.box(0, 1.3, 0.1, 0.54, 0.06, 0.6, '#3a2818'); horse.box(0, 1.0, 0.82, 0.56, 0.12, 0.08, '#2a1e14');   // sele och bröstrem
  for (const sd of [-1, 1]) horse.box(sd * 0.3, 1.05, -0.4, 0.05, 0.05, 2.0, '#4a3420');   // skaklar
  hleg.box(0, -0.75, 0, 0.13, 0.75, 0.15, HC); hleg.box(0, -0.75, 0, 0.15, 0.12, 0.17, '#e8e0d0'); hleg.box(0, -0.78, 0, 0.16, 0.05, 0.18, '#1a1410');   // ben, vit sock, hov
  cart.with(TEX.metal, () => { for (let k = 0; k < 5; k++) cart.box(0, 0.75, -0.8 + k * 0.4, 1.4, 0.06, 0.38, '#7a5a38'); });   // flak av plankor
  for (const sd of [-1, 1]) cart.box(sd * 0.7, 0.8, 0, 0.06, 0.35, 2.0, '#6a4a2e'); cart.box(0, 0.8, -1.0, 1.4, 0.35, 0.06, '#6a4a2e'); cart.box(0, 0.6, 0, 1.6, 0.08, 0.08, '#3a2a1c');   // sidor, axel
  cart.box(-0.3, 0.81, -0.2, 0.5, 0.4, 0.5, '#a88a58', '#b89a68', 0.8); cart.box(0.3, 0.81, -0.5, 0.5, 0.35, 0.5, '#a88a58', '#b89a68', 0.8); cart.cyl(0.25, 0.81, 0.4, 0.22, 0.5, '#6a4a2a', 8);   // säckar och tunna
  for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2, b = (k + 1) / 12 * Math.PI * 2, r0 = 0.5, r1 = 0.43; wheel.quad([0.05, Math.sin(a) * r0, Math.cos(a) * r0], [0.05, Math.sin(b) * r0, Math.cos(b) * r0], [0.05, Math.sin(b) * r1, Math.cos(b) * r1], [0.05, Math.sin(a) * r1, Math.cos(a) * r1], '#4a3420'); wheel.quad([-0.05, Math.sin(a) * r1, Math.cos(a) * r1], [-0.05, Math.sin(b) * r1, Math.cos(b) * r1], [-0.05, Math.sin(b) * r0, Math.cos(b) * r0], [-0.05, Math.sin(a) * r0, Math.cos(a) * r0], '#4a3420'); wheel.quad([-0.05, Math.sin(a) * r0, Math.cos(a) * r0], [-0.05, Math.sin(b) * r0, Math.cos(b) * r0], [0.05, Math.sin(b) * r0, Math.cos(b) * r0], [0.05, Math.sin(a) * r0, Math.cos(a) * r0], '#2a2a2c'); }
  for (let k = 0; k < 6; k++) { wheel.at(0, 0, 0, 0); const a = k / 6 * Math.PI; wheel.quad([0.02, Math.sin(a) * 0.44, Math.cos(a) * 0.44], [0.02, -Math.sin(a) * 0.44, -Math.cos(a) * 0.44], [0.02, -Math.sin(a) * 0.44 + Math.cos(a) * 0.04, -Math.cos(a) * 0.44 - Math.sin(a) * 0.04], [0.02, Math.sin(a) * 0.44 + Math.cos(a) * 0.04, Math.cos(a) * 0.44 - Math.sin(a) * 0.04], '#5a4028'); }
  wheel.box(0, -0.07, 0, 0.14, 0.14, 0.14, '#3a3a3c');
  return { face: R.upload(face), kit: R.upload(kit), hat: R.upload(hat), apron: R.upload(apron), basket: R.upload(basket), horse: R.upload(horse), hleg: R.upload(hleg), cart: R.upload(cart), wheel: R.upload(wheel), leg: R.upload(leg.smooth()), body: R.upload(body.smooth()), skirt: R.upload(skirt.smooth()), head: R.upload(head.smooth()), hair: R.upload(hair.smooth()), blade: R.upload(blade), dog: R.upload(dog), dogH: R.upload(dogH), hen: R.upload(hen), linen: R.upload(linen), bucket: R.upload(bucket) };
}

function atmos(R) {
  const mist = new Mesh(), ray = new Mesh(), r = rng(9);
  for (let i = 0; i < 40; i++) { const x = (r() - 0.5) * 90, z = (r() - 0.5) * 90, s = 6 + r() * 10, y = 0.25 + r() * 0.9; mist.quad([x - s, y, z - s], [x - s, y, z + s], [x + s, y, z + s], [x + s, y, z - s], '#c8ccd0'); }   // markdimma
  const e = SUN.map((q) => q * 80); ray.quad([-1.2, 0, 0], [1.2, 0, 0], [1.2 + e[0], e[1], e[2]], [-1.2 + e[0], e[1], e[2]], '#ffd890'); ray.quad([1.2, 0, 0], [-1.2, 0, 0], [-1.2 + e[0], e[1], e[2]], [1.2 + e[0], e[1], e[2]], '#ffd890');   // ljusstråle från solen
  return { mist: R.upload(mist), ray: R.upload(ray) };
}
const SC = stage((R) => ({ sold: soldier(R), ppl: people(R), at: atmos(R), spr: R.upload(spriteMesh()), v: [] }));
export const ensure = (canvas) => SC.ensure(canvas);
const CLOTH = ['#7a4a2a', '#4a6a3a', '#8a2a22', '#3a4a6a', '#a89070', '#5a3a5a', '#6a6a5a', '#9a6a3a'].map(hex);
const SKIN = ['#e0b090', '#c8946e', '#8a5a3a', '#f0c8a8'].map(hex), HAIR = ['#2a1e16', '#6a4a2a', '#c8a060', '#1a1a1a', '#8a8a8a', '#a84a22'].map(hex);

// En bild. o: { d (meter längs slingan), night, cam: { yaw, pitch, dist }, camH (kamerans riktning), t }
export function drawSoldier(w, h, o) {
  const R = SC.R, M = SC.M, dl = Math.max(0, R.detail), C = M.v[dl] || (M.v[dl] = village(R, dl)), night = !!o.night, t = o.t;
  const pos = walkAt(o.d), ph = o.d / STRIDE * Math.PI, bob = Math.abs(Math.cos(ph)) * 0.05 - 0.02, H = pos.h;   // tunga steg; stövlarna sjunker lite i leran
  look(R, { sun: night ? 0.05 : 1, wet: 0.6, amb: night ? 0.42 : dl >= 3 ? 0.98 : 1.1, sunDir: night ? MOONDIR : SUNDIR, wind: [t, night ? 0.06 : 0.11] });
  const cm = o.cam, yaw = (o.camH ?? H) + Math.PI + cm.yaw, cp = Math.cos(cm.pitch), tgt = [pos.x, 1.35, pos.z];
  const eye = [tgt[0] + Math.sin(yaw) * cp * cm.dist, Math.max(0.3, tgt[1] + Math.sin(cm.pitch) * cm.dist), tgt[2] + Math.cos(yaw) * cp * cm.dist];
  const fog = night ? [0.04, 0.05, 0.09] : [0.74, 0.7, 0.62], cam = { eye, tgt, fov: 0.9 };
  const vp = R.frame(w, h, cam, fog, night ? [40, 190] : [55, 230]);
  // ljuskällor: facklor och lyktor (fladdrar), brasan; på dagen inga
  const fl = (x) => 0.85 + Math.sin(t * 11 + x * 3.1) * 0.08 + Math.sin(t * 23 + x) * 0.05;
  const fg = C.forge, beat = (t % 1.6) < 0.12;   // smedens hammarslag var 1,6 s
  const L = (night ? C.torch.map(([x, y, z, s]) => [x, y, z, s ? 9 : 13, 1.5 * fl(x), 0.82 * fl(x), 0.38]).concat(C.fire.map(([x, y, z]) => [x, y + 1, z, 20, 2.2 * fl(z), 1.1 * fl(z), 0.4])) : [])
    .concat(fg ? [[fg.hearth[0], 1.6, fg.hearth[2], night ? 16 : 9, 2.0 * fl(3), 0.9 * fl(3), 0.3]] : [])
    .concat(dl >= 3 ? C.hearth.map(([x, y, z]) => [x, y, z, night ? 7 : 4, 1.4 * fl(x), 0.7 * fl(x), 0.3]) : []);
  lights(R, L, tgt);
  R.draw(night ? C.skyN : C.skyD, model(eye[0], 0, eye[2]), { unlit: true, nofog: true });
  if (night) { R.draw(C.stars, model(eye[0], 0, eye[2]), { unlit: true, nofog: true }); R.sprite(M.spr, eye[0] - 120, 150, eye[2] - 150, 22, SPR.flash, { add: true, nofog: true, tint: [0.75, 0.8, 1, 1] }); }
  else R.sprite(M.spr, eye[0] + SUN[0] * 240, SUN[1] * 240, eye[2] + SUN[2] * 240, 40, SPR.flash, { add: true, nofog: true, tint: [1, 0.95, 0.8, 1] });   // solen
  R.draw(C.far, model(eye[0], 0, eye[2]), { unlit: true, nofog: true, ...(night ? { tint: [0.03, 0.04, 0.07, 0.9] } : { tint: [0.7, 0.78, 0.84, 0.45] }) });
  const gl = dl >= 4 ? 0.5 : dl >= 3 ? 0.35 : 0;
  R.draw(C.g, model());
  const gr = [0, 34, 48, 62, 80][dl]; for (const [x, z, m] of C.gch) if (Math.hypot(x - eye[0], z - eye[2]) < gr + 17) R.draw(m, model(), { two: true, noshadow: true });   // gräset nära kameran
  if (C.win) R.draw(C.win, model(), gl ? { gloss: gl } : {});
  if (C.cloth) R.draw(C.cloth, model());
  if (C.pud) R.draw(C.pud, model(), { gloss: 0.9 });
  if (C.glow) R.draw(C.glow, model(), night ? { unlit: true } : { unlit: true, tint: [0.36, 0.33, 0.3, 0.8] });
  for (const [x, y, z] of C.hearth) if (Math.abs(x - pos.x) + Math.abs(z - pos.z) < 70) R.sprite(M.spr, x, y, z, 0.7 * fl(x), SPR.flash, { add: true, alpha: night ? 0.9 : 0.6, tint: [1, 0.55, 0.2, 1] });   // eldsken i gluggen
  if (fg) { R.sprite(M.spr, fg.hearth[0], fg.hearth[1], fg.hearth[2], 1.4 * fl(5), SPR.flash, { add: true, tint: [1, 0.5, 0.15, 1] });
    if (dl >= 1) for (let j = 0; j < [0, 6, 12, 20, 30][dl]; j++) { const f = (t % 1.6) / 1.6 + j * 0.013, a = j * 2.4; if (f > 0.6) continue; const k2 = f / 0.6; R.sprite(M.spr, fg.anvil[0] + Math.cos(a) * k2 * 2.2, fg.anvil[1] + k2 * 1.6 - k2 * k2 * 2.2, fg.anvil[2] + Math.sin(a) * k2 * 2.2, 0.09, SPR.spark, { add: true, alpha: 1 - k2, tint: [1, 0.65, 0.2, 1] }); }
    if (beat) R.sprite(M.spr, fg.anvil[0], fg.anvil[1] + 0.2, fg.anvil[2], 0.8, SPR.flash, { add: true, tint: [1, 0.8, 0.4, 1] }); }
  for (const [x, y, z, ry, p0] of C.lines) R.draw(M.ppl.linen, model(x, y, z, ry, 1, Math.sin(t * 0.9 + p0) * 0.18 + 0.1));   // tvätten tungt i vinden
  for (const [x, z, a, p0] of C.dogs) { const sn2 = Math.sin(t * 0.3 + p0), ry = a + sn2 * 0.6; R.draw(M.ppl.dog, model(x, 0, z, ry), {}); R.draw(M.ppl.dogH, model(x + Math.sin(ry) * 0.42, 0.5, z + Math.cos(ry) * 0.42, ry, 1, 0.5 + Math.max(0, Math.sin(t * 2.2 + p0)) * 0.5)); }   // nosar
  for (const [x, z, p0] of C.hens) { const pk = Math.max(0, Math.sin(t * 3 + p0 * 5)) ** 4; R.draw(M.ppl.hen, model(x + Math.sin(t * 0.2 + p0) * 0.6, 0, z + Math.cos(t * 0.17 + p0) * 0.6, t * 0.2 + p0, 1, pk * 0.6)); }   // sprätter
  if (C.mill) R.draw(M.ppl.blade, model(C.mill[0] + Math.sin(C.mill[2]) * 2.8, 11.2, C.mill[1] + Math.cos(C.mill[2]) * 2.8, C.mill[2], 1, t * 0.6));
  // eld: facklor, lyktor och brasan (gnistor från Hög)
  for (const [x, y, z, s] of C.torch) { if (Math.abs(x - pos.x) + Math.abs(z - pos.z) > 120) continue; const k = s || 1, f = fl(x); R.sprite(M.spr, x, y, z, (night ? 0.75 : 0.45) * k * f, SPR.flash, { add: true, tint: [1, 0.6, 0.2, 1] }); if (dl >= 2) R.sprite(M.spr, x, y + 0.15, z, 0.35 * k, SPR.boom + ((t * 12 + x) | 0) % 4, { add: true, alpha: 0.6 }); }
  for (const [x, y, z, s] of C.fire) { for (let j = 0; j < 3; j++) R.sprite(M.spr, x + Math.sin(j * 2) * 0.3, y + j * 0.4, z, s * (1 - j * 0.25), SPR.boom + ((t * 10 + j) | 0) % 4, { add: true, alpha: 0.85 }); for (let j = 0; j < 8; j++) { const f = ((t * 0.5 + j / 8) % 1); R.sprite(M.spr, x + Math.sin(j * 7 + t) * f, y + f * 5, z + Math.cos(j * 5) * f, 0.12, SPR.spark, { add: true, alpha: 1 - f, tint: [1, 0.6, 0.2, 1] }); } }
  if (dl >= 2) for (const [x, y, z] of C.smoke) { if (Math.abs(x - pos.x) + Math.abs(z - pos.z) > 90) continue; for (let j = 0; j < 3; j++) { const f = ((t * 0.08 + j / 3 + x * 0.01) % 1 + 1) % 1; R.sprite(M.spr, x + f * 3, y + f * 9, z, 0.8 + f * 3, SPR.smoke, { alpha: (night ? 0.25 : 0.45) * (1 - f) }); } }   // rök ur skorstenarna
  // byborna: går längs vägen i båda riktningarna eller står vid marknadsstånden (fler ju högre nivå)
  const P = M.ppl, nP = [0, 8, 18, 34, 60][dl];
  const person = (x, z, ry, pp, i, walk) => {
    const cl = CLOTH[i % CLOTH.length], cl2 = CLOTH[(i * 3 + 2) % CLOTH.length], sk = SKIN[i % SKIN.length], hr = HAIR[(i * 5) % HAIR.length], c2 = Math.cos(ry), s3 = Math.sin(ry), dress = i % 3 === 1;
    if (dress) R.draw(P.skirt, model(x, 0, z, ry), { tint: [...cl2, 0.85] });
    else for (const sd of [-1, 1]) R.draw(P.leg, model(x + 0.09 * sd * c2, 0.98, z - 0.09 * sd * s3, ry, 1, walk ? Math.sin(pp) * 0.4 * sd : 0), { tint: [...cl2, 0.85] });
    R.draw(P.body, model(x, 0.02 + (walk ? Math.abs(Math.cos(pp)) * 0.03 : 0), z, ry), { tint: [...cl, 0.85] });
    R.draw(P.head, model(x, 0.02, z, ry), { tint: [...sk, 0.85] }); R.draw(P.hair, model(x, 0.02, z, ry), { tint: [...(i % 7 === 1 ? [0.8, 0.8, 0.78] : hr), 0.95] });
    if (i % 7 === 1) R.draw(P.bucket, model(x + 0.3 * c2, 0.72, z - 0.3 * s3, ry));   // gammal kvinna med en hink vatten
    if (dl >= 1) { const Mm = model(x, 0.02 + (walk ? Math.abs(Math.cos(pp)) * 0.03 : 0), z, ry); R.draw(P.face, model(x, 0.02, z, ry)); R.draw(P.kit, Mm); if (dress && dl >= 2) R.draw(P.apron, Mm); }
    if (dl >= 2 && i % 4 === 0) R.draw(P.hat, model(x, 0.02, z, ry));   // halmhatt
    if (dl >= 3 && i % 5 === 3) R.draw(P.basket, model(x - 0.28 * c2, 0.75, z + 0.28 * s3, ry));   // korg med äpplen och kål
  };
  // häst med kärra och kusk som kör runt byn åt andra hållet (HD och uppåt; två på Mobil max)
  if (dl >= 2) for (let k = 0; k < (dl >= 4 ? 2 : 1); k++) {
    const dd = ((LOOP * (0.5 + k * 0.37) - t * 1.7) % LOOP + LOOP) % LOOP, p = walkAt(dd), off = -1.75, x = p.x + Math.cos(p.h) * off, z = p.z - Math.sin(p.h) * off, ry = p.h + Math.PI, c2 = Math.cos(ry), s3 = Math.sin(ry);
    if (Math.abs(x - pos.x) + Math.abs(z - pos.z) > 120) continue;
    const ph2 = t * 1.7 / 1.4 * Math.PI * 2, bob2 = Math.abs(Math.sin(ph2)) * 0.03;
    R.draw(P.horse, model(x, bob2, z, ry));
    for (const [lx, lz, o] of [[-0.17, 0.6, 0], [0.17, 0.6, Math.PI], [-0.17, -0.55, Math.PI], [0.17, -0.55, 0]]) R.draw(P.hleg, model(x + lx * c2 + lz * s3, 0.8 + bob2, z - lx * s3 + lz * c2, ry, 1, Math.sin(ph2 + o) * 0.35));
    const cx = x - 2.4 * s3, cz = z - 2.4 * c2; R.draw(P.cart, model(cx, 0.0, cz, ry));
    for (const sd of [-1, 1]) R.draw(P.wheel, model(cx + sd * 0.82 * c2, 0.6, cz - sd * 0.82 * s3, ry, 1, -t * 1.7 / 0.5));
    person(x - 0.7 * c2 + 0.6 * s3, z + 0.7 * s3 + 0.6 * c2, ry, ph2 * 0.8, 11 + k * 5, true);   // bonden leder hästen vid huvudet
  }
  for (let i = 0; i < nP; i++) {
    const v = (0.8 + (i * 0.37) % 0.7) * (i % 2 ? 1 : -1), dd = (i * 197.3 + v * t) % LOOP, p = walkAt(dd), off = (i % 2 ? 1 : -1) * (1.2 + (i % 4) * 0.25);
    const x = p.x + Math.cos(p.h) * off, z = p.z - Math.sin(p.h) * off; if (Math.abs(x - pos.x) + Math.abs(z - pos.z) > 110) continue;
    person(x, z, p.h + (v < 0 ? Math.PI : 0), (i * 3.1 + Math.abs(v) * t) / 1.3 * Math.PI, i, true);
  }
  if (dl >= 2) C.stalls.forEach(([x, z, ry], i) => person(x, z, ry + Math.sin(t * 0.5 + i) * 0.3, 0, i + 7, false));
  // soldaten: ben med knän, armar som pendlar, vapenrock, harnesk (blankt på högre nivåer), mantel, huvud utan hjälm
  const cs = Math.cos(H), sn = Math.sin(H), sway = Math.sin(ph) * 0.035;
  for (const side of [-1, 1]) {
    const sw = Math.sin(ph) * 0.42 * side, bend = 0.12 + 0.75 * Math.max(0, Math.cos(ph) * side), hip = [pos.x + 0.1 * side * cs, 0.95 + bob, pos.z - 0.1 * side * sn];
    R.draw(M.sold.thigh, model(hip[0], hip[1], hip[2], H, 1, -sw));
    const kz = -0.46 * Math.sin(-sw), ky = -0.46 * Math.cos(-sw);
    R.draw(M.sold.shin, model(hip[0] + kz * sn, hip[1] + ky, hip[2] + kz * cs, H, 1, -sw + bend));
    const shp = [pos.x + 0.26 * side * cs, 1.42 + bob, pos.z - 0.26 * side * sn];
    R.draw(M.sold.arm, model(shp[0], shp[1], shp[2], H, 1, side > 0 ? -0.9 : sw * 0.8), dl >= 3 ? { gloss: 0.25 } : {});   // höger arm håller hillebarden
  }
  R.draw(M.sold.body, model(pos.x, bob - 0.02, pos.z, H + sway));
  R.draw(M.sold.plate, model(pos.x, bob - 0.02, pos.z, H + sway), dl >= 3 ? { gloss: dl >= 4 ? 0.55 : 0.4 } : {});
  if (dl >= 2) R.draw(M.sold.cape, model(pos.x - sn * 0.15 - cs * 0.16, 1.45 + bob, pos.z - cs * 0.15 + sn * 0.16, H + sway, 1, 0.1 + Math.abs(Math.sin(ph)) * 0.05 + Math.sin(t * 0.9) * 0.03));   // kappan över vänster axel
  { const hx = pos.x + 0.3 * cs + sn * 0.3, hz = pos.z - 0.3 * sn + cs * 0.3; R.draw(M.sold.halb, model(hx, 1.05 + bob, hz, H, 1, -0.75), dl >= 3 ? { gloss: 0.3 } : {}); }   // hillebarden vilar över höger axel
  if (dl >= 1) { const bp = (t % 3.2) / 3.2; if (bp < 0.45) { const k2 = bp / 0.45; R.sprite(M.spr, pos.x + sn * (0.18 + k2 * 0.4), 1.6 + k2 * 0.12 + bob, pos.z + cs * (0.18 + k2 * 0.4), 0.12 + k2 * 0.35, SPR.smoke, { alpha: 0.35 * (1 - k2) }); } }   // andedräkt i kylan
  R.draw(M.sold.head, model(pos.x, bob - 0.02, pos.z, H + sway * 2 + Math.sin(t * 0.4) * 0.15));
  // solen blänker i harnesket (dag, Klassisk och uppåt): starkare och skarpare ju högre nivå; facklorna på natten (Hög och uppåt)
  const glint = (n, px, src, k0) => {
    const v = [eye[0] - px[0], eye[1] - px[1], eye[2] - px[2]], vl = Math.hypot(...v), hv = [src[0] + v[0] / vl, src[1] + v[1] / vl, src[2] + v[2] / vl], hl = Math.hypot(...hv);
    const gp = Math.max(0, (n[0] * hv[0] + n[1] * hv[1] + n[2] * hv[2] + 0.35) / hl), g = Math.pow(Math.min(1, gp * 1.25), [1, 6, 10, 16, 24][dl]) * k0;
    if (g > 0.02) { R.sprite(M.spr, px[0], px[1], px[2], 0.1 + g * 0.5, SPR.flash, { add: true, alpha: Math.min(0.85, g), tint: [1, 0.96, 0.86, 1] }); if (dl >= 3) R.sprite(M.spr, px[0], px[1] + 0.05, px[2], 0.1 + g * 0.35, SPR.spark, { add: true, alpha: g }); }
  };
  const k = [0, 0.5, 0.75, 1, 1.3][dl];
  if (dl >= 1) for (const s of [1, -1]) {
    const n = [Math.sin(H + sway) * s, 0.15, Math.cos(H + sway) * s], px = [pos.x + n[0] * 0.15, 1.15 + bob, pos.z + n[2] * 0.15];
    if (!night) glint(n, px, SUN, k);
    else if (dl >= 3) { let best = null, bd = 1e9; for (const l of L) { const d2 = Math.hypot(l[0] - px[0], l[2] - px[2]); if (d2 < bd) { bd = d2; best = l; } } if (best && bd < 10) { const lv = [best[0] - px[0], best[1] - px[1], best[2] - px[2]], ll = Math.hypot(...lv); glint(n, px, lv.map((q) => q / ll), k * 0.6 * (1 - bd / 10)); } }
  }
  if (!night && dl >= 2) for (const s of [-1, 1]) glint([s * cs * 0.7, 0.7, -s * sn * 0.7], [pos.x + 0.25 * s * cs, 1.43 + bob, pos.z - 0.25 * s * sn], SUN, k * 0.6);   // axelskydden
  // atmosfären: markdimma (Klassisk och uppåt), ljusstrålar genom röken (dag, HD och uppåt), löv, damm och aska i luften
  if (dl >= 1) R.draw(M.at.mist, model(Math.round(pos.x / 10) * 10, 0, Math.round(pos.z / 10) * 10), { unlit: true, alpha: night ? 0.07 : 0.06, tint: night ? [0.12, 0.14, 0.2, 0.9] : [0.82, 0.78, 0.7, 0.6] });
  if (!night && dl >= 2) for (let i = 0; i < [0, 0, 4, 7, 10][dl]; i++) { const a = i * 2.39, d = 6 + (i * 7.3) % 20; R.draw(M.at.ray, model(pos.x + Math.cos(a) * d, 0, pos.z + Math.sin(a) * d), { unlit: true, add: true, alpha: 0.05 + 0.02 * Math.sin(t * 0.3 + i) }); }
  const nl = [0, 12, 28, 55, 95][dl];
  for (let i = 0; i < nl; i++) {
    const f = ((t * 0.07 + i * 0.137) % 1), x = eye[0] + ((i * 37.1) % 30) - 15 + Math.sin(t * 0.7 + i) * 1.5, z = eye[2] + ((i * 53.7) % 30) - 15 + Math.cos(t * 0.5 + i) * 1.5, leaf = i % 3 !== 2;
    R.sprite(M.spr, x, 9 * (1 - f), z, leaf ? 0.14 : 0.05, SPR.spark, leaf ? { tint: [[0.85, 0.45, 0.12, 1], [0.7, 0.25, 0.1, 1], [0.85, 0.7, 0.2, 1]][i % 3], alpha: 0.9 } : { add: true, alpha: 0.5, tint: night ? [0.5, 0.5, 0.6, 1] : [1, 0.9, 0.7, 1] });   // höstlöv och damm/aska
  }
  R.finish();
  return vp;
}
