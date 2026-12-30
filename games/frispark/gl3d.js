// games/frispark/gl3d.js – Skruvskott i 3D med WebGL2 (samma grund som Matchboll: games/tennis/gl3d.js). Arenan i
// kvällsljus: planen med klippta ränder och linjer, målet med nät som buktar ut vid mål, reklamskyltar, läktare med
// publik som jublar, strålkastare. Spelarna är mjuka former som följer leder från rig.js; bollen har egen dekor och
// snurrar. Skuggkarta med mjuka kanter. Saknas WebGL2 returnerar gl3d() null och art.js ritar i 2D.
import { Mesh, G, hexCol, segment, oriented, basis, ID, normalMat, mmul, upload, program, texture, canvas, geoMesh, sphereGeo, VS, FS, SVS, SFS, add, mul, norm, cross, dot, sub, mix3 } from '../tennis/gl3d.js';
import { GOAL, R, BOX } from './physics.js';
import { joints } from './rig.js';
import { rng, BOARDS, BOARD_Z } from './engine.js';
import { glMatrices } from './art.js';

const PITCH = { x: 46, z0: -6, z1: 62 };
const BRANDS = ['SKRUVSKOTT', 'GAME IDEAS', 'MATCHBOLL', 'KUNGSDRAG', 'FRISPARK', 'SVEP & SKRUV'];
const CROWD = ['#e8e4dc', '#d6d0c4', '#8d96a8', '#5d6b85', '#e8344a', '#b42a3a', '#2f4a7a', '#e0b84c', '#f2f2f2', '#3a3a40', '#ff8a3d', '#36d6e7', '#e8344a', '#f4f4f4'];
const SKINC = ['#e8b890', '#c98f66', '#8a5a3c', '#f0c8a0', '#a06a4a', '#d8a882'];
const LO = sphereGeo(6, 4);

/* ---------- Texturer ---------- */
function pitchTex() {
  const W = 1024, H = 1024, cv = canvas(W, H), x = cv.getContext('2d'), r = rng(3);
  const X = (m) => ((m + PITCH.x) / (2 * PITCH.x)) * W, Z = (m) => ((m - PITCH.z0) / (PITCH.z1 - PITCH.z0)) * H;
  x.fillStyle = '#3c7a2a'; x.fillRect(0, 0, W, H);
  for (let z = 0, i = 0; z < PITCH.z1; z += 5.25, i++) { x.fillStyle = i % 2 ? '#418230' : '#3a7629'; x.fillRect(0, Z(z), W, Z(z + 5.25) - Z(z)); }
  x.fillStyle = '#2f5f22'; x.fillRect(0, 0, W, Z(-0.8)); x.fillRect(0, 0, X(-36), H); x.fillRect(X(36), 0, W, H);
  const img = x.getImageData(0, 0, W, H), d = img.data;
  for (let i = 0; i < d.length; i += 4) { const n = (r() - 0.5) * 16; d[i] += n; d[i + 1] += n * 1.2; d[i + 2] += n * 0.6; }
  x.putImageData(img, 0, 0);
  for (let i = 0; i < 500; i++) {   // slitage i målområdet och vid straffpunkten
    const mx = (r() - 0.5) * (i < 350 ? 9 : 3), mz = i < 350 ? r() * r() * 6 : BOX.spot + (r() - 0.5) * 2, rr = 1 + r() * 4;
    x.fillStyle = 'rgba(120,96,52,' + (0.04 + r() * 0.08).toFixed(3) + ')'; x.beginPath(); x.ellipse(X(mx), Z(mz), rr * 1.3, rr, 0, 0, Math.PI * 2); x.fill();
  }
  return cv;
}
function adTex() {
  const cv = canvas(1024, 1024), x = cv.getContext('2d');
  BRANDS.forEach((t, i) => {
    const y = i * 160, g = x.createLinearGradient(0, y, 0, y + 160);
    const c = [['#0b1a4a', '#1d3f9e'], ['#3a0b14', '#b42a3a'], ['#0a2a12', '#2e8a3a'], ['#2a1a05', '#c77a12'], ['#071f2a', '#1f8aa8'], ['#1a0a2a', '#6a2ab4']][i % 6];
    g.addColorStop(0, c[0]); g.addColorStop(0.5, c[1]); g.addColorStop(1, c[0]); x.fillStyle = g; x.fillRect(0, y, 1024, 160);
    x.font = 'italic 900 104px system-ui, -apple-system, "Segoe UI", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillStyle = 'rgba(0,0,0,0.35)'; x.fillText(t, 516, y + 86); x.fillStyle = '#ffffff'; x.fillText(t, 512, y + 82);
    x.fillStyle = 'rgba(255,255,255,0.08)'; for (let k = 0; k < 160; k += 4) x.fillRect(0, y + k, 1024, 1);   // LED-rader
  });
  return cv;
}
function netTex() {
  const cv = canvas(64, 64), x = cv.getContext('2d');
  x.strokeStyle = 'rgba(245,245,250,0.95)'; x.lineWidth = 3.5;
  x.beginPath(); x.moveTo(0, 32); x.lineTo(32, 0); x.lineTo(64, 32); x.lineTo(32, 64); x.closePath(); x.stroke();   // diagonala maskor
  return cv;
}

// Måltavlorna: röda och vita ringar, gul mitt och poängen (vänster halva 200, höger 150).
function boardTex() {
  const cv = canvas(512, 256), x = cv.getContext('2d');
  for (const [i, pts] of [[0, 200], [1, 150]]) {
    const cx = i * 256 + 128;
    x.fillStyle = '#f4f4f4'; x.fillRect(i * 256, 0, 256, 256);
    x.fillStyle = '#e8344a'; x.fillRect(i * 256 + 8, 8, 240, 240);
    for (const [r, c] of [[108, '#ffffff'], [86, '#e8344a'], [64, '#ffffff'], [42, '#ffd23f']]) { x.fillStyle = c; x.beginPath(); x.arc(cx, 128, r, 0, Math.PI * 2); x.fill(); }
    x.font = 'italic 900 56px system-ui, -apple-system, "Segoe UI", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.lineWidth = 8; x.strokeStyle = '#14204a'; x.strokeText('+' + pts, cx, 130); x.fillStyle = '#ffffff'; x.fillText('+' + pts, cx, 130);
  }
  return cv;
}
function boardMesh(gl, B, half) {
  const m = new Mesh(), z = BOARD_Z, x0 = B.x - B.s, x1 = B.x + B.s, y0 = B.y - B.s, y1 = B.y + B.s, u0 = half * 0.5, u1 = u0 + 0.5;
  m.quad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], [1, 1, 1], [[u0, 0], [u1, 0], [u1, 1], [u0, 1]]);
  m.quad([x1, y0, z - 0.03], [x0, y0, z - 0.03], [x0, y1, z - 0.03], [x1, y1, z - 0.03], [0.85, 0.85, 0.85], [[0.02, 0.02], [0.02, 0.02], [0.02, 0.02], [0.02, 0.02]]);
  return upload(gl, m);
}

/* ---------- Den stillastående arenan ---------- */
function crowdPerson(m, x, y, z, r, face) {
  const c = hexCol(CROWD[Math.floor(r() * CROWD.length)]), ph = r() * 6.28;
  m.shape(G.cube, basis([0.17, 0, 0], [0, 0.25, 0], [0, 0, 0.12], [x, y + 0.27, z]), c, [ph, 2]);
  m.shape(LO, basis([0.1, 0, 0], [0, 0.11, 0], [0, 0, 0.1], [x, y + 0.63, z + face * 0.01]), hexCol(SKINC[Math.floor(r() * SKINC.length)]), [ph, 2]);
  if (r() < 0.25) { const a = r() < 0.5 ? -1 : 1; m.shape(G.cube, basis([0.04, 0, 0], [0, 0.2, 0], [0, 0, 0.04], [x + a * 0.2, y + 0.62, z]), c, [ph, 2]); }   // halsduk eller arm uppe
}
function buildArena(gl) {
  const r = rng(21), m = new Mesh(), crowd = new Mesh(), ground = new Mesh(), lines = new Mesh(), casters = new Mesh(), glow = new Mesh(), ads = new Mesh();
  ground.quad([-PITCH.x, 0, PITCH.z1], [PITCH.x, 0, PITCH.z1], [PITCH.x, 0, PITCH.z0], [-PITCH.x, 0, PITCH.z0], [1, 1, 1], [[0, 1], [1, 1], [1, 0], [0, 0]]);
  m.quad([-120, -0.02, 140], [120, -0.02, 140], [120, -0.02, -60], [-120, -0.02, -60], hexCol('#1d2a1a'));
  // linjerna
  const y = 0.006, wc = [0.96, 0.97, 0.98], lw = 0.12;
  const hx = (z, x0, x1) => lines.quad([x0, y, z + lw / 2], [x1, y, z + lw / 2], [x1, y, z - lw / 2], [x0, y, z - lw / 2], wc);
  const vz = (x, z0, z1) => lines.quad([x - lw / 2, y, z1], [x + lw / 2, y, z1], [x + lw / 2, y, z0], [x - lw / 2, y, z0], wc);
  hx(0, -34, 34); vz(-34, 0, 52.5); vz(34, 0, 52.5); hx(52.5, -34, 34);
  hx(BOX.d, -BOX.hw, BOX.hw); vz(-BOX.hw, 0, BOX.d); vz(BOX.hw, 0, BOX.d);
  hx(BOX.sd, -BOX.shw, BOX.shw); vz(-BOX.shw, 0, BOX.sd); vz(BOX.shw, 0, BOX.sd);
  const arc = (cx, cz, rad, a0, a1, n) => { for (let i = 0; i < n; i++) { const t0 = a0 + (a1 - a0) * i / n, t1 = a0 + (a1 - a0) * (i + 1) / n; const p = (t, rr) => [cx + Math.cos(t) * rr, y, cz + Math.sin(t) * rr]; lines.quad(p(t0, rad - lw / 2), p(t1, rad - lw / 2), p(t1, rad + lw / 2), p(t0, rad + lw / 2), wc); } };
  const da = Math.acos((BOX.d - BOX.spot) / 9.15); arc(0, BOX.spot, 9.15, Math.PI / 2 - (Math.PI / 2 - da), Math.PI / 2 + (Math.PI / 2 - da), 24);
  arc(0, 52.5, 9.15, Math.PI, 2 * Math.PI, 30); arc(0, BOX.spot, 0.11, 0, Math.PI * 2, 10); arc(0, BOX.spot, 0.05, 0, Math.PI * 2, 10);
  for (const sx of [-1, 1]) arc(sx * 34, 0, 1, sx < 0 ? 0 : Math.PI / 2, sx < 0 ? Math.PI / 2 : Math.PI, 8);
  // målet: stolpar, ribba och bågar bakåt
  const pr = GOAL.post, hw = GOAL.hw + pr, top = GOAL.h + pr, white = [0.97, 0.97, 0.97];
  for (const sx of [-1, 1]) {
    casters.shape(G.cyl, segment([sx * hw, 0, 0], [sx * hw, top + pr, 0], pr).m, white);
    casters.shape(G.cylLo, segment([sx * hw, top, -0.02], [sx * GOAL.hw, 2.3, -GOAL.roof], 0.025).m, white);
    casters.shape(G.cylLo, segment([sx * GOAL.hw, 2.3, -GOAL.roof], [sx * GOAL.hw, 0, -GOAL.back], 0.025).m, white);
  }
  casters.shape(G.cyl, segment([-hw - pr, top, 0], [hw + pr, top, 0], pr).m, white);
  casters.shape(G.cylLo, segment([-GOAL.hw, 0.02, -GOAL.back], [GOAL.hw, 0.02, -GOAL.back], 0.025).m, white);
  casters.shape(G.cylLo, segment([-GOAL.hw, 2.3, -GOAL.roof], [GOAL.hw, 2.3, -GOAL.roof], 0.02).m, white);
  // reklamskyltarna bakom målet (lyser lite)
  const row = (i) => { const v0 = 1 - ((i % BRANDS.length) * 160 + 156) / 1024, v1 = 1 - ((i % BRANDS.length) * 160 + 4) / 1024; return [[0, v0], [1, v0], [1, v1], [0, v1]]; };
  for (let i = 0; i < 10; i++) { const x0 = -40 + i * 8, x1 = x0 + 8; ads.quad([x0, 0, -4], [x1, 0, -4], [x1, 0.95, -4.15], [x0, 0.95, -4.15], [1, 1, 1], row(i)); }
  for (const sx of [-1, 1]) for (let i = 0; i < 8; i++) { const z0 = -4 + i * 8, z1 = z0 + 8, xx = sx * 37.5; if (sx < 0) ads.quad([xx, 0, z1], [xx, 0, z0], [xx - 0.15, 0.95, z0], [xx - 0.15, 0.95, z1], [1, 1, 1], row(i + 2)); else ads.quad([xx, 0, z0], [xx, 0, z1], [xx + 0.15, 0.95, z1], [xx + 0.15, 0.95, z0], [1, 1, 1], row(i + 3)); }
  casters.box([0, 0.5, -4.25], [40, 0.5, 0.08], hexCol('#15151c'));
  // läktaren bakom målet: trappsteg med publik
  const rows = 24, z0 = -6, depth = 21, hi = 19;
  m.box([0, 0.65, z0 + 0.3], [56, 0.65, 0.3], hexCol('#26222a'));
  for (let i = 0; i < rows; i++) {
    const za = z0 - (i / rows) * depth, zb = z0 - ((i + 1) / rows) * depth, ya = 1.3 + (i / rows) * hi, yb = 1.3 + ((i + 1) / rows) * hi;
    m.box([0, (ya + yb) / 2 - 0.5, (za + zb) / 2], [56, (yb - ya) / 2 + 0.5, (za - zb) / 2], hexCol(i % 2 ? '#3d3640' : '#38323b'));
    for (let k = 0; k < 150; k++) {
      const x = -54 + (k + (i % 2) * 0.5 + r() * 0.2) * 0.72;
      if (Math.abs(((x + 54) % 18) - 9) < 0.5 || r() > 0.9) continue;   // trappor och tomma platser
      crowdPerson(crowd, x, ya + (yb - ya) * 0.0 + (yb - ya), (za + zb) / 2, r, 1);
    }
  }
  // tak med strålkastarramp
  const rz = z0 - depth - 1, ry = 1.3 + hi + 2.4;
  m.box([0, ry + 1, rz + 2], [60, 0.4, 5], hexCol('#1a161c'));
  m.box([0, ry + 0.45, rz + 6.9], [60, 0.12, 0.3], hexCol('#0e0c10'));
  for (let i = 0; i < 20; i++) glow.box([-47.5 + i * 5, ry + 0.25, rz + 6.95], [1.1, 0.18, 0.05], [1, 0.97, 0.88], 0, [0, 3]);
  // sidoläktarna
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 12; i++) {
      const xa = 39 + i * 1.0, ya = 1.3 + i * 0.75, yb = ya + 0.75;
      m.box([sx * (xa + 0.5), yb / 2, 28], [0.5, yb / 2, 34], hexCol(i % 2 ? '#3d3640' : '#38323b'));
      for (let z = -5; z < 62; z += 0.72) { if (r() > 0.86) continue; crowdPerson(crowd, sx * (xa + 0.55), yb, z + r() * 0.15, r, -sx); }
    }
    m.box([sx * 52, 12, 28], [0.5, 4, 34], hexCol('#1a161c'));
    for (let i = 0; i < 8; i++) glow.box([sx * 51.4, 10.8, -2 + i * 8], [0.05, 0.25, 1.6], [1, 0.97, 0.88], 0, [0, 3]);
  }
  // hörnflaggor och avbytarbänk i fjärran
  for (const sx of [-1, 1]) { casters.shape(G.cylLo, segment([sx * 34, 0, 0], [sx * 34, 1.5, 0], 0.02).m, [0.95, 0.95, 0.95]); casters.quad([sx * 34, 1.5, 0], [sx * 34, 1.2, 0], [sx * 34 - sx * 0.01, 1.2, 0.45], [sx * 34 - sx * 0.01, 1.5, 0.45], hexCol('#ffd23f')); }
  // fotografer bakom mållinjen
  for (const x of [-12, -8.5, 8.5, 12, 16]) { casters.box([x, 0.35, -2.6], [0.2, 0.35, 0.2], hexCol('#22263a')); casters.box([x, 0.85, -2.6], [0.22, 0.25, 0.16], hexCol(r() < 0.5 ? '#ff8a3d' : '#3b4170')); casters.shape(LO, basis([0.11, 0, 0], [0, 0.12, 0], [0, 0, 0.11], [x, 1.22, -2.6]), hexCol(SKINC[Math.floor(r() * 6)])); casters.box([x, 1.15, -2.35], [0.08, 0.07, 0.2], hexCol('#141418')); }
  return { m: upload(gl, m), crowd: upload(gl, crowd), ground: upload(gl, ground), lines: upload(gl, lines), casters: upload(gl, casters), glow: upload(gl, glow), ads: upload(gl, ads) };
}

/* ---------- Nätet: tak, baksida och sidor; buktar ut där bollen tog ---------- */
function netMesh(net, t) {
  const m = new Mesh(), n = 20, hw = GOAL.hw, k = net ? net.a * Math.exp(-(t - net.t) * 2.2) * Math.cos((t - net.t) * 9) : 0;
  const bulge = (x, y, dirs) => { if (!net || Math.abs(k) < 0.005) return [0, 0, 0]; const g = Math.exp(-((x - net.x) ** 2 + (y - net.y) ** 2) / 0.7); return mul(dirs, k * g); };
  const surf = (fn, us, vs, dir) => {
    for (let i = 0; i < us; i++) for (let j = 0; j < vs; j++) {
      const P = (a, b) => { const p = fn(a / us, b / vs); return add(p, bulge(p[0], p[1], dir)); }, s = 1 / 0.16;
      const a = P(i, j), b = P(i + 1, j), c = P(i + 1, j + 1), d = P(i, j + 1);
      const uv = (a0, b0) => { const p = fn(a0 / us, b0 / vs); return [(p[0] + p[2]) * s, (p[1] - p[2] * 0.3) * s]; };
      m.quad(a, b, c, d, [1, 1, 1], [uv(i, j), uv(i + 1, j), uv(i + 1, j + 1), uv(i, j + 1)]);
    }
  };
  const back = (u, v) => [-hw + 2 * hw * u, 2.3 * v, -GOAL.back + (GOAL.back - GOAL.roof) * v];
  const roof = (u, v) => [-hw + 2 * hw * u, GOAL.h - (GOAL.h - 2.3) * v, -GOAL.roof * v];
  surf(back, n, 8, [0, 0, -1]); surf(roof, n, 5, [0, 0.4, -0.6]);
  for (const sx of [-1, 1]) surf((u, v) => [sx * hw, v * (GOAL.h - (GOAL.h - 2.3) * u), -GOAL.back * u * (1 - v) - GOAL.roof * u * v], 8, 8, [sx, 0, 0]);
  return m;
}

/* ---------- Bollen: vit med mörka fält ---------- */
function ballMesh(gl) {
  const geo = sphereGeo(28, 18), m = new Mesh(), ph = (1 + Math.sqrt(5)) / 2;
  const ico = [[-1, ph, 0], [1, ph, 0], [-1, -ph, 0], [1, -ph, 0], [0, -1, ph], [0, 1, ph], [0, -1, -ph], [0, 1, -ph], [ph, 0, -1], [ph, 0, 1], [-ph, 0, -1], [-ph, 0, 1]].map(norm);
  for (let i = 0; i < geo.pos.length; i += 3) {
    const n = [geo.nor[i], geo.nor[i + 1], geo.nor[i + 2]], best = Math.max(...ico.map((v) => dot(v, n)));
    const col = best > 0.955 ? [0.12, 0.14, 0.22] : best > 0.94 ? [0.9, 0.25, 0.3] : [0.97, 0.97, 0.96];
    m.vert([geo.pos[i], geo.pos[i + 1], geo.pos[i + 2]], n, col);
  }
  return upload(gl, m);
}

/* ---------- Spelarna ---------- */
function bodyParts(p) {
  const J = joints(p.P), K = p.kit, parts = [], col = (h) => hexCol(h);
  const seg = (a, b, r, c, r2) => parts.push({ g: 'cyl', m: segment(a, b, r, r2 || r).m, c: col(c) });
  const ell = (c, s, cl, ax = [J.R, J.U, J.F]) => parts.push({ g: 'sphere', m: oriented(c, ax[0], ax[1], ax[2], s), c: col(cl) });
  const ball = (c, r, cl) => ell(c, [r, r, r], cl, [[1, 0, 0], [0, 1, 0], [0, 0, 1]]);
  for (const L of J.legs) {
    const mid = mix3(L.hip, L.knee, 0.5);
    seg(L.hip, mid, 0.088, K.shorts, 0.08); seg(mid, L.knee, 0.07, p.skin, 0.06); ball(L.knee, 0.058, p.skin);
    seg(L.knee, L.ankle, 0.062, K.socks, 0.048);
    const fd = norm(sub(L.toe, L.ankle)), side = norm(cross(fd, [0, 1, 0])), up = cross(side, fd);
    parts.push({ g: 'sphere', m: oriented(mix3(L.ankle, L.toe, 0.55), side, up, fd, [0.055, 0.045, 0.13]), c: col(K.shoe) });
  }
  const P0 = J.pelvis, U = J.U;
  ell(add(P0, mul(U, -0.02)), [0.19, 0.13, 0.13], K.shorts);
  ell(add(P0, mul(U, 0.27)), [0.19, 0.27, 0.125], K.shirt);
  ell(add(P0, mul(U, 0.45)), [0.215, 0.075, 0.115], K.shirt);
  seg(add(P0, mul(U, 0.5)), J.head, 0.05, p.skin);
  ball(J.head, 0.115, p.skin);
  ell(add(add(J.head, mul(U, 0.035)), mul(J.F, -0.025)), [0.118, 0.1, 0.12], p.hair);
  for (const s of [-1, 1]) ball(add(add(J.head, mul(J.F, 0.105)), add(mul(J.R, s * 0.04), mul(U, 0.01))), 0.013, '#1a1a1a');
  for (const A of J.arms) {
    const mid = mix3(A.sh, A.el, K.gloves ? 1 : 0.55);
    seg(A.sh, mid, 0.06, K.sleeve, 0.055); if (!K.gloves) seg(mid, A.el, 0.048, p.skin);
    ball(A.el, 0.047, K.gloves ? K.sleeve : p.skin); seg(A.el, A.ha, 0.044, K.gloves ? K.sleeve : p.skin);
    ball(A.ha, K.gloves ? 0.068 : 0.046, K.gloves || p.skin);
  }
  return parts;
}

/* ---------- Ljuset och skuggkartan ---------- */
function lightVP() {
  const Ld = norm([0.28, 1, -0.5]), eye = mul(Ld, 60), Z = Ld, X = norm(cross([0, 1, 0.0001], Z)), Y = cross(Z, X);
  const V = new Float32Array([X[0], Y[0], Z[0], 0, X[1], Y[1], Z[1], 0, X[2], Y[2], Z[2], 0, -dot(X, eye), -dot(Y, eye), -dot(Z, eye), 1]);
  let l = 1e9, r = -1e9, b = 1e9, t = -1e9, n = 1e9, f = -1e9;
  for (const x of [-26, 26]) for (const y of [0, 5]) for (const z of [-5, 38]) {
    const p = [x - eye[0], y - eye[1], z - eye[2]], a = dot(X, p), c = dot(Y, p), d = -dot(Z, p);
    l = Math.min(l, a); r = Math.max(r, a); b = Math.min(b, c); t = Math.max(t, c); n = Math.min(n, d); f = Math.max(f, d);
  }
  n -= 5; f += 5;
  const O = new Float32Array([2 / (r - l), 0, 0, 0, 0, 2 / (t - b), 0, 0, 0, 0, -2 / (f - n), 0, -(r + l) / (r - l), -(t + b) / (t - b), -(f + n) / (f - n), 1]);
  return { m: mmul(O, V), dir: Ld };
}

/* ---------- Ritaren ---------- */
let RD = null, failed = false;
export function gl3d() {
  if (RD || failed) return RD;
  try {
    const cv = document.createElement('canvas');
    const gl = cv.getContext('webgl2', { antialias: true, alpha: false, premultipliedAlpha: false, powerPreference: 'high-performance' });
    if (!gl) { failed = true; return null; }
    const PR = program(gl, VS, FS), SP = program(gl, SVS, SFS);
    const prim = { sphere: geoMesh(gl, G.sphere), cyl: geoMesh(gl, G.cyl), cube: geoMesh(gl, G.cube) }, BALL = ballMesh(gl);
    const white = texture(gl, (() => { const c = canvas(2, 2), x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 2, 2); return c; })());
    const boardT = texture(gl, boardTex()), boardMs = BOARDS.map((B) => boardMesh(gl, B, B.pts === 200 ? 0 : 1));
    const pitch = texture(gl, pitchTex()), adsT = texture(gl, adTex()), netT = texture(gl, netTex(), { repeat: true });
    const SM = 2048, depth = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, depth);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SM, SM);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    const fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0);
    gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('fbo');
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    const AR = buildArena(gl), LV = lightVP();
    // nätet byggs om bara när det rör sig
    let netGeo = upload(gl, netMesh(null, 0)), netStill = true;
    const netBufs = (mesh) => { for (const [i, data] of [[0, mesh.pos], [1, mesh.nor], [2, mesh.col], [3, mesh.uv]]) { gl.bindBuffer(gl.ARRAY_BUFFER, netGeo.bufs[i]); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.DYNAMIC_DRAW); } netGeo.n = mesh.count; };
    cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); failed = true; RD = null; });

    const draw = (W, cam, w, h, dpr) => {
      const pw = Math.max(1, Math.round(w * dpr)), ph = Math.max(1, Math.round(h * dpr));
      if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; }
      const M = glMatrices(cam), VP = mmul(M.P, M.V);
      const moving = W.net && W.t - W.net.t < 2.2;
      if (moving || !netStill) { netBufs(netMesh(moving ? W.net : null, W.t)); netStill = !moving; }
      // dynamiskt: spelarna och bollen
      const dyn = [];
      for (const p of W.poses()) dyn.push(...bodyParts(p));
      const b = W.ball, v = [b.vx, 0, b.vz], vl = Math.hypot(b.vx, b.vz), ax = vl > 0.2 ? norm(cross([0, 1, 0], v)) : [1, 0, 0];
      const c = Math.cos(b.rot), s = Math.sin(b.rot), rot = (u) => add(add(mul(u, c), mul(cross(ax, u), s)), mul(ax, dot(ax, u) * (1 - c)));
      const ballM = basis(mul(rot([1, 0, 0]), R), mul(rot([0, 1, 0]), R), mul(rot([0, 0, 1]), R), [b.x, b.y, b.z]);
      gl.enable(gl.DEPTH_TEST);
      // 1) skuggkartan
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, SM, SM); gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.useProgram(SP.p); gl.uniformMatrix4fv(SP.u.uLVP, false, LV.m); gl.disable(gl.CULL_FACE);
      gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(2, 4);
      gl.uniformMatrix4fv(SP.u.uM, false, ID); gl.bindVertexArray(AR.casters.vao); gl.drawArrays(gl.TRIANGLES, 0, AR.casters.n);
      for (const d of dyn) { gl.uniformMatrix4fv(SP.u.uM, false, d.m); const g = prim[d.g]; gl.bindVertexArray(g.vao); gl.drawArrays(gl.TRIANGLES, 0, g.n); }
      gl.uniformMatrix4fv(SP.u.uM, false, ballM); gl.bindVertexArray(BALL.vao); gl.drawArrays(gl.TRIANGLES, 0, BALL.n);
      gl.uniformMatrix4fv(SP.u.uM, false, ID); BOARDS.forEach((B, i) => { if (W.boards >> i & 1) { gl.bindVertexArray(boardMs[i].vao); gl.drawArrays(gl.TRIANGLES, 0, boardMs[i].n); } });
      gl.disable(gl.POLYGON_OFFSET_FILL);
      // 2) bilden
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, pw, ph);
      gl.clearColor(0.03, 0.035, 0.09, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.useProgram(PR.p); const u = PR.u;
      gl.uniformMatrix4fv(u.uVP, false, VP); gl.uniformMatrix4fv(u.uLVP, false, LV.m); gl.uniform3fv(u.uLight, LV.dir); gl.uniform3fv(u.uEye, cam.eye);
      gl.uniform1f(u.uT, W.t); gl.uniform1f(u.uCheer, Math.max(0, 1 - (W.t - W.cheer) / 2.5));
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, depth); gl.uniform1i(u.uShadow, 1);
      gl.activeTexture(gl.TEXTURE0); gl.uniform1i(u.uTex, 0);
      const put = (mesh, m, tex, col = [1, 1, 1], o = {}) => {
        gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniformMatrix4fv(u.uM, false, m); gl.uniformMatrix3fv(u.uNM, false, normalMat(m));
        gl.uniform3fv(u.uColor, col); gl.uniform1f(u.uAlpha, o.alpha ?? 1); gl.uniform1f(u.uEm, o.em || 0); gl.uniform1f(u.uSpec, o.spec ?? 0.25);
        gl.bindVertexArray(mesh.vao); gl.drawArrays(gl.TRIANGLES, 0, mesh.n);
      };
      gl.disable(gl.CULL_FACE);
      put(AR.ground, ID, pitch, [1, 1, 1], { spec: 0.06 });
      put(AR.lines, ID, white, [1, 1, 1], { spec: 0.05 });
      put(AR.m, ID, white, [1, 1, 1], { spec: 0.05 });
      put(AR.ads, ID, adsT, [1, 1, 1], { em: 0.9, spec: 0.2 });
      put(AR.casters, ID, white, [1, 1, 1], { spec: 0.5 });
      put(AR.crowd, ID, white, [1, 1, 1], { spec: 0.04 });
      put(AR.glow, ID, white);
      gl.enable(gl.CULL_FACE);
      for (const d of dyn) put(prim[d.g], d.m, white, d.c, { spec: 0.3 });
      put(BALL, ballM, white, [1, 1, 1], { spec: 0.7, em: 0.12 });
      BOARDS.forEach((B, i) => { if (W.boards >> i & 1) put(boardMs[i], ID, boardT, [1, 1, 1], { spec: 0.35, em: 0.25 }); });
      const SC = [[0.91, 0.2, 0.29], [0.96, 0.96, 0.96], [1, 0.82, 0.25]];
      for (const p of W.shards) { const c = Math.cos(p.a), s2 = Math.sin(p.a); put(prim.cube, basis([c * p.s * 0.5, s2 * p.s * 0.5, 0], [-s2 * p.s * 0.35, c * p.s * 0.35, 0.05 * s2], [0, 0, 0.012], [p.x, p.y, p.z]), white, SC[p.c], { spec: 0.4, em: 0.2 }); }
      // 3) genomskinligt nät
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.disable(gl.CULL_FACE);
      put(netGeo, ID, netT, [1, 1, 1], { spec: 0, alpha: 0.9 });
      gl.depthMask(true); gl.disable(gl.BLEND); gl.bindVertexArray(null);
      return cv;
    };
    RD = { draw, canvas: cv };
  } catch (e) { failed = true; RD = null; }
  return RD;
}
