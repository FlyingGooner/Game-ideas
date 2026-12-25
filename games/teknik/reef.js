// games/teknik/reef.js – Tekniklabbets undervattensscen "Revet" (0.3.34, användaren: "hav med fiskar").
// Egen design. Kameran glider runt ett korallrev på några meters djup: sandbotten med vågmönster, klippor med koraller
// (hjorthornskorall, hjärnkorall, bordskorall, gorgonior, rörsvampar), havsanemoner och sjögräs som vajar, en kelpskog
// runt om, ett ankare med kätting och amforor. Fiskstim som simmar tillsammans, färgglada revfiskar, en rocka som
// flaxar, en haj i diset och lysande maneter. Ljuset: kaustik (ljusmönstret från vågorna) på botten, ljusstrålar
// ner genom vattnet, vattenytan ovanför med solen, blått dis som äter färgerna på avstånd och svävande partiklar.
// Allt ritas i kod. Ju högre konsolgeneration desto tätare rev, fler fiskar, mjukare former och fler partiklar.
import { Mesh, model, TEX, SPR, spriteMesh, hex, rng, stage, look, skyDome, beamMesh } from '../kit.js';
import { glbModel, glbEntity, glbDraw } from '../glb.js';
import { MODELS } from '../../models/index.js';
import { SPECIES, SHOW } from '../../models/presets.js';
import { flock, advance } from './boids.js';
import { waterSurface, drawWater } from './water.js';

const SURF = 14, FOG = [0.02, 0.19, 0.26], SUN = [0.28, 1, 0.18];
const DL = (a, dl) => a[Math.max(0, Math.min(4, dl))];
const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sc3 = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const lerpHex = (a, b, k) => { const x = hex(a), y = hex(b); return x.map((v, i) => v + (y[i] - v) * k); };

// Rör längs en axel a→b med radier efter profilen prof (0…1 längs axeln) och tvärsnitt sx/sy (ellips). col(punkt, upp) ger färgen.
function lathe(m, a, b, prof, n, col, sx = 1, sy = 1) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d) || 1e-6, w = sc3(d, 1 / L);
  const u = norm(cross(w, Math.abs(w[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), v = cross(u, w);
  const ring = (k) => { const c = add3(a, sc3(d, k / (prof.length - 1))), r = prof[k]; const out = []; for (let i = 0; i <= n; i++) { const an = i / n * Math.PI * 2, ca = Math.cos(an) * r * sx, sa = Math.sin(an) * r * sy; out.push([c[0] + u[0] * ca + v[0] * sa, c[1] + u[1] * ca + v[1] * sa, c[2] + u[2] * ca + v[2] * sa, Math.sin(an)]); } return out; };
  let r0 = ring(0);
  for (let k = 1; k < prof.length; k++) {
    const r1 = ring(k);
    for (let i = 0; i < n; i++) {
      const p = [r0[i], r0[i + 1], r1[i + 1], r1[i]].map((q) => [q[0], q[1], q[2]]), c = [r0[i], r0[i + 1], r1[i + 1], r1[i]].map((q, j) => col(p[j], q[3]));
      m.tri(p[0], p[2], p[1], c[0], c[2], c[1]).tri(p[0], p[3], p[2], c[0], c[3], c[2]);
    }
    r0 = r1;
  }
  return m;
}
const tube = (m, a, b, r0, r1, c0, c1, n) => lathe(m, a, b, [r0, r1], n, (p) => (Math.hypot(p[0] - a[0], p[1] - a[1], p[2] - a[2]) < Math.hypot(p[0] - b[0], p[1] - b[1], p[2] - b[2]) ? hex(c0) : hex(c1)));
// Hörn med vikt för strömmen (aT 40–60 vajar i motorn): w 0 står still, 1 rör sig mest.
function sway(m, a, b, c, ca, cb, cc, wa, wb, wc) {
  for (const [p, col, w] of [[a, ca, wa], [b, cb, wb], [c, cc, wc]]) { const q = m.p(p); m.d.push(q[0], q[1], q[2], 0, 1, 0, col[0], col[1], col[2], 40 + 20 * Math.min(1, Math.max(0, w))); }
}
const wOf = (y) => Math.min(1, Math.sqrt(Math.max(0, y) / 6));   // vikten växer med höjden: sjögräs vajar lite, kelpens topp mycket
// Band (sjögräs, kelp, tentakler): punkter längs stjälken, bredd w, böjs åt sidan s.
function ribbon(m, pts, wid, c0, c1, side) {
  for (let k = 0; k < pts.length - 1; k++) {
    const a = pts[k], b = pts[k + 1], wa = wid * (1 - k / pts.length), wb = wid * (1 - (k + 1) / pts.length), f0 = k / (pts.length - 1), f1 = (k + 1) / (pts.length - 1);
    const ca = lerpHex(c0, c1, f0), cb = lerpHex(c0, c1, f1);
    const a0 = add3(a, sc3(side, -wa)), a1 = add3(a, sc3(side, wa)), b0 = add3(b, sc3(side, -wb)), b1 = add3(b, sc3(side, wb));
    sway(m, a0, a1, b1, ca, ca, cb, wOf(a[1]), wOf(a[1]), wOf(b[1])); sway(m, a0, b1, b0, ca, cb, cb, wOf(a[1]), wOf(b[1]), wOf(b[1]));
  }
}
// Knölig sten: en sfär vars radie varierar med en jämn funktion av riktningen.
function rock(m, x, y, z, r, ry, seg, c0, c1, seed) {
  const st = Math.max(3, seg >> 1), P = (i, j) => { const th = j / st * Math.PI, ph = i / seg * Math.PI * 2, dx = Math.sin(th) * Math.cos(ph), dy = Math.cos(th), dz = Math.sin(th) * Math.sin(ph); const k = 1 + 0.18 * Math.sin(dx * 3.1 + seed) * Math.cos(dz * 2.7 + seed * 1.7) + 0.1 * Math.sin(dy * 5.3 + dx * 4 + seed * 0.3); return [x + dx * r * k, y + dy * r * ry * k, z + dz * r * k]; };
  for (let j = 0; j < st; j++) for (let i = 0; i < seg; i++) {
    const a = P(i, j), b = P(i + 1, j), c = P(i + 1, j + 1), d = P(i, j + 1), col = (p) => lerpHex(c0, c1, Math.min(1, Math.max(0, (p[1] - y) / (r * ry) * 0.5 + 0.5)));
    if (j > 0) m.tri(a, b, c, col(a), col(b), col(c)); if (j < st - 1) m.tri(a, c, d, col(a), col(c), col(d));
  }
}
const sand = (x, z) => 0.05 * Math.sin(x * 2.1 + Math.sin(z * 0.37) * 2) + 0.03 * Math.sin(z * 3.3 + x * 0.7) + 0.6 * Math.sin(x * 0.11 + 1) * Math.cos(z * 0.09) - 0.3;

// ---------- revet (byggs en gång per nivå) ----------
function reef(R, dl) {
  const r = rng(41 + dl), g = new Mesh(), sw = new Mesh(), fan = new Mesh(), n = DL([4, 5, 6, 8, 10], dl), seg = DL([6, 8, 11, 14, 18], dl);
  // sandbotten med vågmönster (rutor tätare ju högre nivå), mörkare fläckar
  const st = DL([4, 3, 2, 1.5, 1], dl), E = 48;
  g.with(TEX.dirt, () => {
    for (let x = -E; x < E; x += st) for (let z = -E; z < E; z += st) {
      const P = (a, b) => [a, sand(a, b), b], C = (a, b) => { const k = 0.5 + 0.5 * Math.sin(a * 0.31 + b * 0.17) * Math.cos(b * 0.23); return lerpHex('#7a6c4e', '#a8987a', k); };
      const a = P(x, z), b = P(x + st, z), c = P(x + st, z + st), d = P(x, z + st);
      g.tri(a, c, b, C(x, z), C(x + st, z + st), C(x + st, z)).tri(a, d, c, C(x, z), C(x, z + st), C(x + st, z + st));
    }
  });
  // klipporna i mitten: en rygg av stenar som bär korallerna
  const rocks = [];
  for (let k = 0; k < DL([5, 7, 9, 12, 14], dl); k++) { const a = r() * Math.PI * 2, d = r() * 5, rr = 1.2 + r() * 1.6; rocks.push([Math.cos(a) * d * 1.3, sand(0, 0) - 0.3 + r() * 0.4, Math.sin(a) * d * 0.8, rr, 0.6 + r() * 0.3]); }
  for (let k = 0; k < DL([4, 8, 12, 18, 26], dl); k++) { const a = r() * Math.PI * 2, d = 7 + r() * 9, x = Math.cos(a) * d, z = Math.sin(a) * d; rocks.push([x, sand(x, z) - 0.1, z, 0.3 + r() * 0.9, 0.5 + r() * 0.3]); }
  for (const [x, y, z, rr, ry] of rocks) rock(g, x, y, z, rr, ry, seg, '#3a3a40', r() < 0.5 ? '#6a6058' : '#5a5a6a', r() * 10);
  const ground = (x, z) => { let y = sand(x, z); for (const [cx, cy, cz, rr, ry] of rocks) { const d2 = (x - cx) ** 2 + (z - cz) ** 2; if (d2 < rr * rr * 0.8) y = Math.max(y, cy + Math.sqrt(rr * rr - d2) * ry * 0.95); } return y; };
  const spot = (rad) => { const a = r() * Math.PI * 2, d = Math.sqrt(r()) * rad, x = Math.cos(a) * d, z = Math.sin(a) * d; return [x, ground(x, z), z]; };
  // koraller
  const CORAL = [['#c87a5a', '#f0b890'], ['#8a5aa8', '#d0a8f0'], ['#4a7ac8', '#a8d0ff'], ['#c8a84a', '#f8e8a0'], ['#d85a7a', '#ffb0c8'], ['#5aa88a', '#b0f0d0']];
  function staghorn(p, dir, len, rad, depth, cs) {
    const e = add3(p, sc3(dir, len)); tube(g, p, e, rad, rad * 0.72, cs[0], depth <= 1 ? cs[1] : cs[0], Math.max(3, n - 2));
    if (depth <= 0) { g.ball(e[0], e[1], e[2], rad * 0.75, rad * 0.75, rad * 0.75, cs[1], Math.max(4, n - 2)); return; }
    for (let k = 0; k < 2 + (r() < 0.4 ? 1 : 0); k++) staghorn(e, norm([dir[0] + (r() - 0.5) * 1.3, dir[1] + 0.5 + r() * 0.4, dir[2] + (r() - 0.5) * 1.3]), len * (0.65 + r() * 0.2), rad * 0.72, depth - 1, cs);
  }
  const nC = DL([25, 45, 80, 130, 190], dl);
  for (let k = 0; k < nC; k++) {
    const [x, y, z] = spot(k < nC * 0.6 ? 6.5 : 12), cs = CORAL[Math.floor(r() * CORAL.length)], kind = r();
    if (kind < 0.3) staghorn([x, y - 0.05, z], norm([r() - 0.5, 1.6, r() - 0.5]), 0.25 + r() * 0.2, 0.035 + r() * 0.02, DL([1, 2, 2, 3, 3], dl), cs);
    else if (kind < 0.45) { const s = 0.25 + r() * 0.35; g.ball(x, y, z, s, s * 0.6, s, cs[0], seg, cs[1]); if (dl >= 2) for (let q = 0; q < 6; q++) g.ball(x + Math.cos(q) * s * 0.5, y + s * 0.45, z + Math.sin(q * 1.7) * s * 0.5, s * 0.25, s * 0.08, s * 0.25, cs[1], 6); }   // hjärnkorall med åsar
    else if (kind < 0.58) { const s = 0.5 + r() * 0.6, h = 0.3 + r() * 0.5; tube(g, [x, y - 0.05, z], [x, y + h, z], 0.06, 0.08, cs[0], cs[0], Math.max(4, n - 2)); g.ell(x, y + h, z, s, s * 0.85, 0.06, cs[0], seg, 1.05, cs[1]); }   // bordskorall
    else if (kind < 0.72) { for (let q = 0; q < 3 + Math.floor(r() * 4); q++) { const ox = (r() - 0.5) * 0.35, oz = (r() - 0.5) * 0.35, h = 0.3 + r() * 0.7, rr = 0.05 + r() * 0.05; g.cyl(x + ox, y - 0.05, z + oz, rr, h, cs[0], Math.max(5, n), rr * 1.15, '#1a1014'); } }   // rörsvampar med mörk öppning
    else if (kind < 0.86) {   // gorgonia (solfjäderkorall): förgrenad i ett plan
      const a = r() * Math.PI, ux = Math.cos(a), uz = Math.sin(a), cs2 = r() < 0.5 ? ['#c83a3a', '#ff8a6a'] : ['#a83ac8', '#e8a0ff'];
      const fanB = (p, ang, len, depth) => { const e = [p[0] + Math.sin(ang) * len * ux, p[1] + Math.cos(ang) * len, p[2] + Math.sin(ang) * len * uz]; tube(fan, p, e, 0.012 + depth * 0.006, 0.01 + depth * 0.005, cs2[0], cs2[1], 3); if (depth > 0) { fanB(e, ang - 0.35 - r() * 0.2, len * 0.8, depth - 1); fanB(e, ang + 0.35 + r() * 0.2, len * 0.8, depth - 1); } };
      fanB([x, y - 0.05, z], 0, 0.25 + r() * 0.15, DL([2, 3, 4, 4, 5], dl));
    } else { const s = 0.15 + r() * 0.2; for (let q = 0; q < 5; q++) g.ball(x + Math.cos(q * 1.3) * s, y + q * 0.04, z + Math.sin(q * 1.3) * s, s * 0.6, s * 0.4, s * 0.6, cs[0], Math.max(6, seg - 4), cs[1]); }   // knölkorall
  }
  // havsanemoner: tentakler som vajar (platserna sparas: clownfiskarna bor i dem)
  const anem = [];
  for (let k = 0; k < DL([2, 4, 7, 10, 14], dl); k++) {
    const [x, y, z] = spot(8), cs = r() < 0.5 ? ['#c86a9a', '#ffd0f0'] : ['#5ac88a', '#e0ffd0'], nt = DL([8, 12, 18, 26, 34], dl); anem.push([x, y, z]);
    g.cyl(x, y - 0.05, z, 0.12, 0.15, '#8a3a4a', Math.max(6, n), 0.14);
    for (let q = 0; q < nt; q++) { const a = q / nt * Math.PI * 2 + r() * 0.2, rr = 0.06 + r() * 0.06, L = 0.25 + r() * 0.15, bx = Math.cos(a), bz = Math.sin(a), b = [x + bx * rr, y + 0.1, z + bz * rr]; ribbon(sw, [b, [b[0] + bx * L * 0.4, b[1] + L * 0.6, b[2] + bz * L * 0.4], [b[0] + bx * L * 0.9, b[1] + L, b[2] + bz * L * 0.9]], 0.012, cs[0], cs[1], [-bz, 0, bx]); }
  }
  // sjöborrar och sjöstjärnor
  if (dl >= 1) for (let k = 0; k < DL([0, 6, 12, 20, 30], dl); k++) {
    const [x, y, z] = spot(10);
    if (k % 2) { g.ball(x, y + 0.06, z, 0.08, 0.07, 0.08, '#1a1420', 8); for (let q = 0; q < DL([0, 8, 12, 18, 24], dl); q++) { const a = q * 2.4, b = Math.acos(1 - (q + 0.5) / 12 * 1.2), d = [Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a)]; tube(g, [x + d[0] * 0.06, y + 0.06 + d[1] * 0.06, z + d[2] * 0.06], [x + d[0] * 0.2, y + 0.06 + d[1] * 0.2, z + d[2] * 0.2], 0.006, 0.001, '#2a1a30', '#4a3a5a', 3); } }
    else { const c = r() < 0.5 ? '#e86a2a' : '#c83a5a'; for (let q = 0; q < 5; q++) { const a = q / 5 * Math.PI * 2 + r(); tube(g, [x, y + 0.02, z], [x + Math.cos(a) * 0.16, y + 0.015, z + Math.sin(a) * 0.16], 0.03, 0.008, c, c, 4); } g.ball(x, y + 0.02, z, 0.04, 0.02, 0.04, c, 6); }
  }
  // sjögräs i fläckar på sanden
  for (let k = 0, N = DL([80, 200, 500, 1000, 1800], dl); k < N; k++) {
    const pc = k % 7, a0 = pc * 0.9 + 0.4, d0 = 8 + (pc * 3.1) % 7, cx = Math.cos(a0) * d0, cz = Math.sin(a0) * d0, a = r() * 6.28, d = Math.sqrt(r()) * 3, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d, y = sand(x, z), h = 0.25 + r() * 0.45, lean = (r() - 0.5) * 0.15, s = [Math.cos(a), 0, Math.sin(a)];
    ribbon(sw, [[x, y - 0.02, z], [x + lean, y + h * 0.5, z], [x + lean * 2.5, y + h, z + lean]], 0.025, '#3a5a2a', r() < 0.5 ? '#8aa84a' : '#6a9a3a', s);
  }
  // kelpskogen runt revet: långa stjälkar med blad, vajar mest i toppen
  for (let k = 0, N = DL([6, 10, 18, 26, 36], dl); k < N; k++) {
    const a = k / N * Math.PI * 2 + r() * 0.3, d = 16 + r() * 8, x = Math.cos(a) * d, z = Math.sin(a) * d, y = sand(x, z), H = 6 + r() * 6, ns = DL([4, 6, 8, 12, 16], dl), pts = [];
    for (let q = 0; q <= ns; q++) pts.push([x + Math.sin(q * 0.7 + k) * 0.2, y + H * q / ns, z + Math.cos(q * 0.5 + k) * 0.2]);
    ribbon(sw, pts, 0.05, '#4a3a1a', '#6a5a22', [Math.cos(a + 1.57), 0, Math.sin(a + 1.57)]);
    for (let q = 1; q < ns; q++) { const p = pts[q], sd = q % 2 ? 1 : -1, ba = a + sd * 1.2 + r() * 0.5, dir = [Math.cos(ba), 0.5, Math.sin(ba)], e = add3(p, sc3(dir, 0.9 + r() * 0.5)); ribbon(sw, [p, add3(p, sc3(dir, 0.45)), e], 0.14, '#5a5a1e', '#9a8a2a', [-dir[2], 0, dir[0]]); }
  }
  // ankare med kätting och amforor (en gammal last på botten)
  if (dl >= 1) {
    const ax = 5.5, az = -6, ay = sand(ax, az);
    g.with(TEX.metal, () => {
      tube(g, [ax - 1, ay + 0.12, az], [ax + 0.9, ay + 0.2, az + 0.2], 0.07, 0.07, '#4a3a32', '#5a4a3a', n);   // skaft liggande
      for (const s of [-1, 1]) tube(g, [ax - 1, ay + 0.12, az], [ax - 1.4, ay + 0.15 + (s > 0 ? 0.6 : 0.05), az + s * 0.6], 0.06, 0.03, '#4a3a32', '#5a4a3a', n);   // armar
      tube(g, [ax + 0.9, ay + 0.05, az - 0.4], [ax + 0.9, ay + 0.1, az + 0.8], 0.04, 0.04, '#3a2e28', '#3a2e28', n);   // stock
      for (let q = 0; q < DL([0, 6, 10, 14, 18], dl); q++) { const cx = ax + 1 + q * 0.16, cz = az + 0.25 + Math.sin(q * 0.4) * 0.3, cy = sand(cx, cz) + 0.04; if (q % 2) g.box(cx, cy - 0.03, cz, 0.18, 0.06, 0.03, '#3a2e28'); else g.box(cx, cy - 0.06, cz, 0.18, 0.03, 0.08, '#3a2e28'); }   // kätting
    });
    for (let q = 0; q < DL([0, 3, 5, 7, 9], dl); q++) {
      const x = ax - 2.5 + q * 0.55 + r() * 0.2, z = az + 1.2 + r() * 0.8, y = sand(x, z) + 0.15, a = r() * 6.28, up = q % 3 === 0, b = up ? [x, y + 0.55, z] : [x + Math.cos(a) * 0.6, y + 0.05, z + Math.sin(a) * 0.6];
      lathe(g, [x, up ? y - 0.15 : y, z], b, [0.05, 0.17, 0.2, 0.17, 0.08, 0.05, 0.06], Math.max(6, n), (p) => lerpHex('#8a4a2a', '#b86a3a', (p[1] - y + 0.2) * 1.5));
    }
  }
  const spots = []; for (let k = 0; k < 48; k++) spots.push([...spot(k < 24 ? 6 : 11), r() * 6.28, r()]);   // platser för användarens modeller på revet
  return { g: R.upload(g.smooth(dl >= 2 ? 40 : 0.1)), sw: R.upload(sw), fan: R.upload(fan), spots, anem, ground };
}

// ---------- fiskar ----------
// Kropp längs +z (huvudet framåt), mitten i origo, längd 1. Ryggen mörk, buken ljus (motskuggning), ögon och fenor.
function fishMesh(n, top, belly, opt = {}) {
  const m = new Mesh(), tail = new Mesh(), W = opt.w || 0.45, Hh = opt.h || 1, prof = opt.prof || [0.01, 0.1, 0.15, 0.17, 0.16, 0.13, 0.08, 0.035];
  const st = opt.stripe;
  lathe(m, [0, 0, -0.5], [0, 0, 0.5], prof, n, (p, s) => { let c = lerpHex(belly, top, Math.min(1, Math.max(0, s * 0.8 + 0.5))); if (st && Math.abs(Math.sin(p[2] * st[0] * Math.PI)) < st[1]) c = hex(st[2]); return c; }, W, Hh);
  for (const s of [-1, 1]) { m.ball(s * 0.06 * W / 0.45, 0.04 * Hh, 0.3, 0.025, 0.025, 0.02, '#f0f0e8', 6); m.ball(s * 0.068 * W / 0.45, 0.04 * Hh, 0.31, 0.015, 0.015, 0.012, '#0a0a0a', 6); }   // ögon
  const fc = opt.fin ? hex(opt.fin) : hex(top);
  m.tri([0, 0.14 * Hh, 0.15], [0, 0.14 * Hh, -0.25], [0, (0.14 + (opt.dorsal || 0.12)) * Hh, -0.15], fc, fc, fc);   // ryggfena
  m.tri([0, -0.12 * Hh, 0.05], [0, -0.17 * Hh, -0.18], [0, -0.1 * Hh, -0.25], fc, fc, fc);   // bukfena
  for (const s of [-1, 1]) m.tri([s * 0.05, -0.02, 0.15], [s * 0.16, -0.06, 0.0], [s * 0.05, -0.05, 0.05], fc, fc, fc);   // bröstfenor
  const tc = opt.tail ? hex(opt.tail) : fc, th = (opt.tailH || 0.22) * Hh;
  tail.tri([0, 0, 0], [0, th, -0.22], [0, 0.0, -0.13], tc, tc, tc).tri([0, 0, 0], [0, 0, -0.13], [0, -th, -0.22], tc, tc, tc);
  return { m, tail };
}
const KINDS = [
  ['#2a4a6a', '#d8e0e8', {}],   // stimfisk: blågrå rygg, silver buk
  ['#e8c020', '#f8e040', { h: 1.5, w: 0.3, dorsal: 0.25, tail: '#f0d030' }],   // gul kirurgfisk
  ['#2a4ac8', '#4a8af0', { h: 1.2, w: 0.32, tail: '#f8d020', fin: '#1a2a6a' }],   // blå med gul stjärt
  ['#e86a1a', '#f8a050', { stripe: [3, 0.12, '#f8f8f0'], fin: '#e86a1a' }],   // orange med vita band
  ['#d8d0c0', '#f0e8e0', { h: 1.9, w: 0.22, dorsal: 0.45, stripe: [5, 0.18, '#1a1a1a'], tail: '#f0d030' }],   // randig fjärilsfisk
  ['#5a6a72', '#c8ccc8', { h: 0.9, w: 0.5, dorsal: 0.3, tailH: 0.35, prof: [0.01, 0.08, 0.13, 0.15, 0.14, 0.1, 0.06, 0.025] }],   // haj (grå, spetsig)
];
function fishes(R, dl) {
  const n = DL([5, 6, 8, 10, 12], dl);
  return KINDS.map(([t, b, o]) => { const f = fishMesh(n, t, b, o); return { m: R.upload(f.m.smooth(dl >= 1 ? 50 : 0.1)), tail: R.upload(f.tail) }; });
}
// Rocka: platt kropp med vingar som flaxar (vingarna byggs med framåt = +x så att de kan rotera kring längdaxeln).
function ray(R, dl) {
  const n = DL([6, 8, 10, 14, 18], dl), body = new Mesh(), wl = new Mesh(), wr = new Mesh();
  body.ball(0, 0, 0, 0.35, 0.08, 0.55, '#3a3e48', n, '#2a2e36'); tube(body, [0, 0, -0.5], [0, 0.02, -1.9], 0.03, 0.005, '#2a2e36', '#2a2e36', 4);
  for (const s of [-1, 1]) body.ball(s * 0.12, 0.06, 0.42, 0.03, 0.03, 0.03, '#0a0a0a', 6);
  const wing = (m, s) => { const P = (fx, fz) => [0.5 - fx * 0.9 + fz * 0.4 * 0, 0, s * (0.3 + fz * 1.3)]; for (let i = 0; i < 4; i++) { const z0 = i / 4, z1 = (i + 1) / 4, w0 = 1 - z0 * 0.9, w1 = 1 - z1 * 0.9; const a = [0.45 * w0 - 0.2 * z0, 0, s * (0.3 + z0 * 1.3)], b = [-0.5 * w0 + 0.3 * z0, 0, s * (0.3 + z0 * 1.3)], c = [-0.5 * w1 + 0.3 * z1, 0, s * (0.3 + z1 * 1.3)], d = [0.45 * w1 - 0.2 * z1, 0, s * (0.3 + z1 * 1.3)]; const ct = hex('#3a3e48'), cb = hex('#d8d8d0'); m.tri(a, s > 0 ? c : b, s > 0 ? b : c, ct, ct, ct).tri(a, s > 0 ? d : c, s > 0 ? c : d, ct, ct, ct); m.tri(a, s > 0 ? b : c, s > 0 ? c : b, cb, cb, cb).tri(a, s > 0 ? c : d, s > 0 ? d : c, cb, cb, cb); } void P; };
  wing(wl, 1); wing(wr, -1);
  return { body: R.upload(body.smooth()), wl: R.upload(wl), wr: R.upload(wr) };
}
// Manet: genomskinlig klocka och tentakler som vajar med strömmen.
function jelly(R, dl) {
  const n = DL([6, 8, 10, 14, 18], dl), bell = new Mesh(), ten = new Mesh();
  lathe(bell, [0, -0.05, 0], [0, 0.35, 0], [0.32, 0.34, 0.32, 0.26, 0.16, 0.01], n, (p) => lerpHex('#4a8ac8', '#c8e8ff', p[1] * 2.5));
  for (let q = 0; q < DL([4, 6, 8, 12, 16], dl); q++) { const a = q * 2.4, x = Math.cos(a) * 0.22, z = Math.sin(a) * 0.22, pts = []; for (let k = 0; k <= 5; k++) pts.push([x * (1 - k * 0.05), -0.05 - k * 0.22, z * (1 - k * 0.05)]); ribbon(ten, pts.map((p) => [p[0], p[1] + 6, p[2]]), 0.015, '#a8d8ff', '#4a7ab8', [-Math.sin(a), 0, Math.cos(a)]); }
  return { bell: R.upload(bell), ten: R.upload(ten) };
}
function backdrop(R) {
  const sky = new Mesh(), surf = new Mesh();
  skyDome(sky, [[-60, '#010810'], [-10, '#021822'], [8, '#063a48'], [40, '#0e6070'], [120, '#2a90a0'], [280, '#5ac0c8']]);   // djupblått nedåt, ljust mot ytan
  // vattenytan sedd underifrån: ljusa vågceller med mörka dalar (mönstret upprepas var 6:e meter så att det kan följa kameran)
  const E = 60, s = 0.75, K = Math.PI * 2 / 6, wv = (a, b) => { const v = Math.abs(Math.sin(a * K * 2 + Math.sin(b * K) * 1.5) * Math.sin(b * K * 2 + Math.sin(a * K * 3) * 1.2)); return lerpHex('#145a68', '#b8f0ec', v * v); };
  for (let x = -E; x < E; x += s) for (let z = -E; z < E; z += s) surf.tri([x, 0, z], [x + s, 0, z], [x + s, 0, z + s], wv(x, z), wv(x + s, z), wv(x + s, z + s)).tri([x, 0, z], [x + s, 0, z + s], [x, 0, z + s], wv(x, z), wv(x + s, z + s), wv(x, z + s));
  return { sky: R.upload(sky), surf: R.upload(surf), beam: R.upload(beamMesh(24, 0.5, 3.2)) };
}

const SC = stage((R) => ({ bd: backdrop(R), spr: R.upload(spriteMesh()), reef: [], fish: [], ray: [], jelly: [], glb: null }));
// Användarens egna modeller (models/index.js), namngivna efter arterna i models/presets.js. Laddas en gång; utan
// WebGL 2, med okänt namn eller vid fel ritas den arten i kod som förut.
function userModels(R) {
  const out = {};
  for (const [name, d] of Object.entries(MODELS)) {
    const sp = SPECIES[name]; if (!sp) { console.warn('modell utan art', name); continue; }
    try { const m = glbModel(R, d.src, { yaw: d.yaw || 0, pivot: sp.kind === 'coral' ? 'base' : undefined }); if (m) out[name] = glbEntity([[m, 1e9]]); } catch (err) { console.warn('modell', name, err.message); }
  }
  return out;
}
// Platser för koraller på revet (Poisson-disk: minst avstånd mellan dem, bara där ytan lutar lite, normal.y > 0,45).
function coralSpots(RF, n, seed) {
  const r = rng(seed), out = [], md = n > 600 ? 0.22 : 0.32, G = RF.ground;
  for (let tries = 0; out.length < n && tries < n * 30; tries++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 11, x = Math.cos(a) * d, z = Math.sin(a) * d, y = G(x, z), e = 0.08;
    const nx = G(x - e, z) - G(x + e, z), nz = G(x, z - e) - G(x, z + e), ny = 2 * e, nl = Math.hypot(nx, ny, nz);
    if (ny / nl < 0.45 || (y < 0.25 && r() < 0.7)) continue;   // inte på branta sidor; mest på klipporna, lite på sanden
    if (out.some((q) => (q[0] - x) ** 2 + (q[2] - z) ** 2 < md * md)) continue;
    out.push([x, y - 0.03, z, r() * Math.PI * 2, Math.atan2(nz, ny) * 0.5, -Math.atan2(nx, ny) * 0.5, r(), r(), r()]);
  }
  return out;
}
// Arternas stim (Boids). Clownfiskar bor i anemonerna, palettkirurger patrullerar över revet, gula kirurger betar
// vid korallerna och småfisken simmar i ett eller två stora stim.
function makeFlocks(RF, dl) {
  const r = rng(77 + dl), F = [], top = (k) => { const sp = RF.spots[k % RF.spots.length]; return [sp[0], sp[1] + 0.7, sp[2]]; };
  const nS = DL([24, 50, 100, 170, 260], dl);
  F.push({ sp: 'school', fl: flock('school', nS, dl >= 3 ? [[0, 3.2, 0], [2, 5, -3]] : [[0, 3.2, 0]], r) });
  F.push({ sp: 'blue_tang', fl: flock('blue_tang', DL([2, 4, 6, 9, 12], dl), [[0, 2.4, 0]], r) });
  F.push({ sp: 'yellow_tang', fl: flock('yellow_tang', DL([2, 3, 5, 8, 10], dl), [top(3), top(11), top(19)], r) });
  F.push({ sp: 'butterfly', fl: flock('yellow_tang', DL([1, 2, 3, 4, 6], dl), [top(7), top(15)], r) });
  const an = RF.anem.slice(0, DL([1, 2, 4, 6, 8], dl)).map(([x, y, z]) => [x, y + 0.35, z]);
  if (an.length) F.push({ sp: 'clownfish', fl: flock('clownfish', an.length * 2, an, r) });
  return F;
}
const BUTTERFLY = { scale: [0.14, 0.2], fallback: 4 };
export const ensureReef = (canvas) => SC.ensure(canvas);
const hsh = (i) => { let x = (i * 2654435761) >>> 0; x ^= x >>> 15; x = Math.imul(x, 2246822519) >>> 0; x ^= x >>> 13; return (x >>> 0) / 4294967296; };
const rot = (o, ry, rx) => { const y = o[1] * Math.cos(rx) - o[2] * Math.sin(rx), z1 = o[1] * Math.sin(rx) + o[2] * Math.cos(rx), c = Math.cos(ry), s = Math.sin(ry); return [o[0] * c + z1 * s, y, -o[0] * s + z1 * c]; };

// En fisk: position p, riktning d (rörelse), storlek s, art F, fas ph. Kroppen slingrar och stjärten slår.
function drawFish(R, F, p, d, s, ph, o) {
  const yaw = Math.atan2(d[0], d[2]), pitch = -Math.atan2(d[1], Math.hypot(d[0], d[2])) * 0.7, wig = Math.sin(ph) * 0.12;
  R.draw(F.m, model(p[0], p[1], p[2], yaw + wig, s, pitch), o);
  const tb = rot([0, 0, -0.5 * s], yaw + wig, pitch);
  R.draw(F.tail, model(p[0] + tb[0], p[1] + tb[1], p[2] + tb[2], yaw - Math.sin(ph - 0.6) * 0.55, s, pitch), o);
}
export const reefCam = (t) => {
  const a = t * 0.05, rr = 10 + 3 * Math.sin(t * 0.07);
  return { eye: [Math.sin(a) * rr, 2.7 + 1.3 * Math.sin(t * 0.09 + 1), Math.cos(a) * rr], tgt: [Math.sin(a + 0.9) * 2.5, 1.2 + 0.5 * Math.sin(t * 0.13), Math.cos(a + 0.9) * 2.5], fov: 0.9 };
};

export function drawReef(w, h, o) {
  const R = SC.R, M = SC.M, dl = Math.max(0, R.detail), t = o.t;
  const RF = M.reef[dl] || (M.reef[dl] = reef(R, dl)), FI = M.fish[dl] || (M.fish[dl] = fishes(R, dl)), RA = M.ray[dl] || (M.ray[dl] = ray(R, dl)), JE = M.jelly[dl] || (M.jelly[dl] = jelly(R, dl));
  look(R, { sun: 0.8, amb: 0.62, wet: 0, sunDir: SUN, wind: [t * 0.45, 0.42], caus: [dl >= 1 ? DL([0, 0.55, 0.7, 0.85, 1], dl) : 0, t] });
  const cam = reefCam(t), eye = cam.eye;
  if (o.look) {   // dra med fingret: titta runt fritt, även rakt upp mot ytan och solen
    const dx = cam.tgt[0] - eye[0], dy = cam.tgt[1] - eye[1], dz = cam.tgt[2] - eye[2], yw = Math.atan2(dx, dz) + o.look.yaw, pt = Math.max(-1.2, Math.min(1.45, Math.atan2(dy, Math.hypot(dx, dz)) + o.look.pitch));
    cam.tgt = [eye[0] + Math.sin(yw) * Math.cos(pt) * 5, eye[1] + Math.sin(pt) * 5, eye[2] + Math.cos(yw) * Math.cos(pt) * 5];
  }
  const vp = R.frame(w, h, cam, FOG, [2, 30]);
  R.lights([]);
  R.draw(M.bd.sky, model(eye[0], 0, eye[2]), { unlit: true, nofog: true });
  const sx0 = eye[0] - (eye[0] % 6), sz0 = eye[2] - (eye[2] % 6), dr = (t * 0.35) % 6;
  const WS = dl >= 2 ? (M.water === undefined ? (M.water = waterSurface(R, DL([0, 0, 96, 128, 160], dl))) : M.water) : null;
  if (WS) drawWater(R, WS, SURF, { t, sun: SUN, sunC: [1, 0.97, 0.88], zen: [0.18, 0.55, 0.95], hor: [0.65, 0.85, 0.98], dens: 0.035 });   // Gerstnervågor och Snells fönster
  else R.draw(M.bd.surf, model(sx0, SURF, sz0), { unlit: true, two: true });
  if (dl >= 1 && !WS) R.draw(M.bd.surf, model(sx0 - dr, SURF - 0.05, sz0 + dr * 0.5, 0.6), { unlit: true, two: true, add: true, alpha: 0.35, noshadow: true });   // ett andra lager som glider: ytan skimrar
  // solen genom ytan: där solens riktning möter ytan sett från kameran – kärna, gloria och ett stort sken (Snells fönster)
  const sk = (SURF - 0.3 - eye[1]) / SUN[1], sx = eye[0] + SUN[0] * sk, sz = eye[2] + SUN[2] * sk;
  R.sprite(M.spr, sx, SURF - 0.3, sz, 30, SPR.smoke, { add: true, nofog: true, alpha: 0.18, tint: [0.5, 0.95, 0.95, 1] });
  R.sprite(M.spr, sx, SURF - 0.3, sz, 9, SPR.smoke, { add: true, nofog: true, alpha: 0.55, tint: [0.85, 1, 0.95, 1] });
  if (!WS) R.sprite(M.spr, sx, SURF - 0.3, sz, 3.5, SPR.flash, { add: true, nofog: true, alpha: 1, tint: [1, 1, 0.95, 1] });   // med vattenshadern syns solskivan i Snells fönster
  if (dl >= 1 && !WS) for (let i = 0, N = DL([0, 10, 18, 28, 40], dl); i < N; i++) { const a = i * 2.39 + t * 0.05, d = 1.5 + (i * 1.37) % 9, tw = Math.max(0, Math.sin(t * 3 + i * 1.7)); if (tw > 0.2) R.sprite(M.spr, sx + Math.cos(a) * d, SURF - 0.35, sz + Math.sin(a) * d, 0.6 + tw * 0.8, SPR.flash, { add: true, nofog: true, alpha: tw * 0.5, tint: [0.9, 1, 1, 1] }); }   // glitter i vågorna
  R.draw(RF.g, model(0, 0, 0));
  R.draw(RF.fan, model(0, 0, 0), { two: true });
  R.draw(RF.sw, model(0, 0, 0), { two: true, noshadow: true });
  const UM = M.glb || (M.glb = userModels(R)), CUR = [Math.cos(t * 0.1) * 0.9 + 0.3, 0.35 + Math.sin(t * 0.13) * 0.3];
  // användarens koraller och anemoner på revets yta (instansierade, upp till 1 200)
  for (const name of ['acropora', 'anemone']) {
    const E = UM[name]; if (!E) continue; const P = SPECIES[name], key = name + dl;
    const L = (M.cs || (M.cs = {}))[key] || (M.cs[key] = coralSpots(RF, DL(P.count, dl), name === 'acropora' ? 5 : 9).map((q) => { const sc = P.scale[0] + (P.scale[1] - P.scale[0]) * q[6], m = model(q[0], q[1], q[2], q[3], sc, q[4]); return { m, d: [q[7] * 6.28, P.sway[0] + (P.sway[1] - P.sway[0]) * q[8], P.freq ? P.freq[0] + (P.freq[1] - P.freq[0]) * q[8] : 0, q[7]] }; }));
    glbDraw(R, E, L, { t, coral: { cur: CUR, tip: P.tip }, water: true });
  }
  // fiskarna: Boids per art (fasta steg, så samma rörelse oavsett bilder/s)
  const FL = M.fl && M.fl.dl === dl ? M.fl : (M.fl = { dl, list: makeFlocks(RF, dl) }), env = { ground: RF.ground, surf: SURF, cam: eye };
  const fo = dl >= 3 ? { mat: 4, noshadow: true } : { noshadow: true };
  for (const { sp, fl } of FL.list) {
    advance(fl, t, env);
    const P = SPECIES[sp] || BUTTERFLY, E = UM[sp], inst = E ? [] : null;
    fl.f.forEach((b, i) => {
      const sz = (P.scale[0] + (P.scale[1] - P.scale[0]) * hsh(i + 31 * sp.length)) * SHOW, v = b.v, yaw = Math.atan2(v[0], v[2]), pitch = -Math.atan2(v[1], Math.hypot(v[0], v[2])) * 0.7;
      if (inst) inst.push({ m: model(b.p[0], b.p[1], b.p[2], yaw, sz, pitch), d: [b.ph * P.swim.freq / 6, 1, 1, 0] });
      else drawFish(R, FI[P.fallback], b.p, v, sz * (sp === 'school' ? 1 : 1.1), b.ph * 2.2, sp === 'school' ? fo : {});
    });
    if (inst) glbDraw(R, E, inst, { t: 0, swim: P.swim, sss: P.sss, roughMin: P.roughMin, water: true });
  }
  // hajen i diset (HD och uppåt)
  if (dl >= 2) { const a = -t * 0.06 + 1, p = [Math.cos(a) * 22, 4.5 + Math.sin(t * 0.1), Math.sin(a) * 22], d = [Math.sin(a), 0, -Math.cos(a)]; drawFish(R, FI[5], p, d, 2.6, t * 3, {}); }
  // rockan: glider runt och flaxar långsamt
  { const a = t * 0.08 + 2, p = [Math.cos(a) * 9, 1.6 + Math.sin(t * 0.17) * 0.6, Math.sin(a) * 8], d = [-Math.sin(a) * 9, Math.cos(t * 0.17) * 0.1, Math.cos(a) * 8], yaw = Math.atan2(d[0], d[2]), fl = Math.sin(t * 1.4) * 0.35, s = 1.4;
    R.draw(RA.body, model(p[0], p[1], p[2], yaw, s));
    R.draw(RA.wl, model(p[0], p[1], p[2], yaw - Math.PI / 2, s, fl), { two: true }); R.draw(RA.wr, model(p[0], p[1], p[2], yaw - Math.PI / 2, s, -fl), { two: true }); }
  // maneter: pulserar och stiger långsamt, lyser svagt
  for (let i = 0, N = DL([0, 2, 4, 6, 9], dl); i < N; i++) {
    const x = Math.cos(i * 1.9) * (5 + i), z = Math.sin(i * 1.9) * (4 + i * 0.7), y = 2 + ((t * 0.12 + i * 1.7) % 9), pu = 1 + Math.sin(t * 1.8 + i) * 0.1;
    R.draw(JE.ten, model(x, y - 6, z), { two: true, alpha: 0.5, add: true, unlit: true, noshadow: true });
    R.draw(JE.bell, model(x, y, z, 0, pu), { alpha: 0.45, add: true, unlit: true, two: true });
  }
  // ljusstrålar ner genom vattnet
  if (dl >= 1) for (let i = 0, N = DL([0, 5, 8, 12, 16], dl); i < N; i++) { const a = i * 2.39, d = 2 + (i * 1.7) % 10, x = cam.tgt[0] + Math.cos(a) * d, z = cam.tgt[2] + Math.sin(a) * d; R.draw(M.bd.beam, model(x, SURF + 1, z, a, 1, Math.PI - 0.25 + Math.sin(t * 0.2 + i) * 0.05), { unlit: true, add: true, alpha: 0.035 + 0.02 * Math.sin(t * 0.5 + i * 1.3), tint: [0.6, 0.95, 0.9, 1], nofog: false }); }
  // bubblor från en spricka i klippan
  for (let i = 0, N = DL([4, 8, 14, 20, 28], dl); i < N; i++) { const f = ((t * 0.18 + i / N) % 1), x = 1.2 + Math.sin(t * 2 + i * 3) * 0.08 * f * 4, z = -0.8 + Math.cos(t * 1.7 + i) * 0.08 * f * 4; R.sprite(M.spr, x, 1.6 + f * (SURF - 1.6), z, 0.05 + f * 0.12, SPR.spark, { add: true, alpha: 0.6 * (1 - f * 0.6), tint: [0.85, 1, 1, 1] }); }
  // svävande partiklar (marin snö) i en låda runt kameran
  for (let i = 0, N = DL([40, 80, 140, 220, 320], dl); i < N; i++) {
    const B = 16, wrap = (v, c) => c - B / 2 + ((((v - c + B / 2) % B) + B) % B);
    const x = wrap(hsh(i) * 60 + Math.sin(t * 0.2 + i) * 0.3, eye[0]), y = wrap(hsh(i + 9) * 40 - t * 0.08, eye[1]), z = wrap(hsh(i + 17) * 60 + t * 0.15, eye[2]);
    if (y < 0 || y > SURF) continue;
    R.sprite(M.spr, x, y, z, 0.03 + hsh(i + 3) * 0.04, SPR.spark, { alpha: 0.5, tint: [0.75, 0.9, 0.9, 1] });
  }
  R.finish();
  return vp;
}
