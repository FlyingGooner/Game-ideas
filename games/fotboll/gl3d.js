// games/fotboll/gl3d.js – Ytterfot i 3D med WebGL2 (samma grund som Matchboll: games/tennis/gl3d.js). Hela planen i
// kvällsljus med klippta ränder och alla linjer, två mål med nät (buktar ut vid mål), reklamskyltar runt om, läktare på
// alla fyra sidor med publik som jublar, strålkastarmaster. Spelarna är mjuka former på leder (rig.js), bollen har egen
// dekor och snurrar. Skuggkartan följer kameran. Saknas WebGL2 returnerar gl3d() null och art.js ritar i 2D.
import { Mesh, G, hexCol, segment, oriented, basis, ID, normalMat, mmul, upload, program, texture, canvas, geoMesh, sphereGeo, VS, FS, SVS, SFS, add, mul, norm, cross, dot, sub, mix3 } from '../tennis/gl3d.js';
import { PITCH, GOAL, BOX, R } from './physics.js';
import { joints } from './rig.js';
import { SURFS, G2, netPoint } from './net.js';
import { rng } from './engine.js';
import { TARGET } from './frispark.js';
import { glMatrices, P as project } from './art.js';

const M = { x: 46, z: 64 };   // gräset utanför linjerna
const BRANDS = ['YTTERFOT', 'GAME IDEAS', 'MATCHBOLL', 'KUNGSDRAG', 'PASSA & SKJUT', 'SVEP'];
const CROWD = ['#e8e4dc', '#d6d0c4', '#8d96a8', '#5d6b85', '#e8344a', '#b42a3a', '#2f4a7a', '#e0b84c', '#f2f2f2', '#3a3a40', '#2f6fe0', '#36d6e7', '#e8344a', '#2f6fe0'];
const SKINC = ['#e8b890', '#c98f66', '#8a5a3c', '#f0c8a0', '#a06a4a', '#d8a882'];

/* ---------- Texturer ---------- */
function pitchTex() {
  const W = 1024, H = 2048, cv = canvas(W, H), x = cv.getContext('2d'), r = rng(3);
  const X = (m) => ((m + M.x) / (2 * M.x)) * W, Z = (m) => ((m + M.z) / (2 * M.z)) * H;
  x.fillStyle = '#2f5f22'; x.fillRect(0, 0, W, H);
  for (let z = -PITCH.hl, i = 0; z < PITCH.hl - 0.01; z += 105 / 18, i++) { x.fillStyle = i % 2 ? '#418230' : '#3a7629'; x.fillRect(X(-PITCH.hw - 2), Z(z), X(PITCH.hw + 2) - X(-PITCH.hw - 2), Z(z + 105 / 18) - Z(z) + 1); }
  for (let xx = -PITCH.hw, i = 0; xx < PITCH.hw - 0.01; xx += 68 / 8, i++) { x.fillStyle = i % 2 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.035)'; x.fillRect(X(xx), Z(-PITCH.hl), X(xx + 68 / 8) - X(xx), Z(PITCH.hl) - Z(-PITCH.hl)); }   // klippt i rutor
  const img = x.getImageData(0, 0, W, H), d = img.data;
  for (let i = 0; i < d.length; i += 4) { const n = (r() - 0.5) * 14; d[i] += n; d[i + 1] += n * 1.2; d[i + 2] += n * 0.6; }
  x.putImageData(img, 0, 0);
  for (let i = 0; i < 900; i++) {   // slitage i målområdena och mitten
    const e = i % 3 === 0 ? 0 : i % 3 === 1 ? -1 : 1, mx = (r() - 0.5) * (e ? 10 : 6), mz = e ? e * (PITCH.hl - r() * r() * 7) : (r() - 0.5) * 6, rr = 1 + r() * 4;
    x.fillStyle = 'rgba(' + (e ? '110,100,58,' : '70,92,40,') + (0.02 + r() * (e ? 0.06 : 0.03)).toFixed(3) + ')'; x.beginPath(); x.ellipse(X(mx), Z(mz), rr * 1.3, rr * 2, 0, 0, Math.PI * 2); x.fill();
  }
  return cv;
}
function adTex() {
  const cv = canvas(1024, 1024), x = cv.getContext('2d');
  BRANDS.forEach((t, i) => {
    const y = i * 160, g = x.createLinearGradient(0, y, 0, y + 160);
    const c = [['#0a2a12', '#2e8a3a'], ['#3a0b14', '#b42a3a'], ['#0b1a4a', '#1d3f9e'], ['#2a1a05', '#c77a12'], ['#071f2a', '#1f8aa8'], ['#1a0a2a', '#6a2ab4']][i % 6];
    g.addColorStop(0, c[0]); g.addColorStop(0.5, c[1]); g.addColorStop(1, c[0]); x.fillStyle = g; x.fillRect(0, y, 1024, 160);
    x.font = 'italic 900 104px system-ui, -apple-system, "Segoe UI", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillStyle = 'rgba(0,0,0,0.35)'; x.fillText(t, 516, y + 86); x.fillStyle = '#ffffff'; x.fillText(t, 512, y + 82);
    x.fillStyle = 'rgba(255,255,255,0.08)'; for (let k = 0; k < 160; k += 4) x.fillRect(0, y + k, 1024, 1);
  });
  return cv;
}
// Tavlan i krysset: vit skiva med röda ringar och gul mitt, mörk kant (frispark.js TARGET).
function targetTex() {
  const n = 256, cv = canvas(n, n), x = cv.getContext('2d');
  x.fillStyle = '#1c2238'; x.fillRect(0, 0, n, n); x.fillStyle = '#ffffff'; x.fillRect(10, 10, n - 20, n - 20);
  for (const [r, c] of [[110, '#e8344a'], [86, '#ffffff'], [62, '#e8344a'], [38, '#ffffff'], [20, '#ffd23f']]) { x.fillStyle = c; x.beginPath(); x.arc(n / 2, n / 2, r, 0, Math.PI * 2); x.fill(); }
  return cv;
}
function boardMesh() {   // tavlorna i båda kryssen med två remmar upp till ribban
  const m = new Mesh(), straps = new Mesh(), h = TARGET.size / 2, z = -PITCH.hl + TARGET.z, top = TARGET.y + h, sc = hexCol('#2a2f45');
  for (const s of [-1, 1]) {
    const cx = s * TARGET.x, cy = TARGET.y;
    m.quad([cx - h, cy - h, z], [cx + h, cy - h, z], [cx + h, cy + h, z], [cx - h, cy + h, z], [1, 1, 1], [[0, 0], [1, 0], [1, 1], [0, 1]]);
    for (const dx of [-h * 0.7, h * 0.7]) straps.quad([cx + dx - 0.02, top, z], [cx + dx + 0.02, top, z], [cx + dx + 0.02, GOAL.h, z + 0.08], [cx + dx - 0.02, GOAL.h, z + 0.08], sc);
  }
  return { m, straps };
}
function netTex() {
  const cv = canvas(64, 64), x = cv.getContext('2d');
  x.fillStyle = 'rgba(255,255,255,0.1)'; x.fillRect(0, 0, 64, 64);   // svag ton så att nätet syns på avstånd
  x.strokeStyle = 'rgba(245,245,250,1)'; x.lineWidth = 5;
  x.beginPath(); x.moveTo(0, 32); x.lineTo(32, 0); x.lineTo(64, 32); x.lineTo(32, 64); x.closePath(); x.stroke();
  return cv;
}

// Tröjorna: en ruta per lag och nummer (4 dräkter × 11 nummer). u = runt kroppen (framsida 0,25, rygg 0,75), v = uppifrån.
const KITC = 11, KITR = 4, CELL = 128;
function kitAtlas(kits) {
  const cv = canvas(KITC * CELL, KITR * CELL), x = cv.getContext('2d');
  kits.forEach((k, r) => {
    for (let n = 1; n <= KITC; n++) {
      const X0 = (n - 1) * CELL, Y0 = r * CELL, U = (u) => X0 + u * CELL, V = (v) => Y0 + v * CELL;
      x.fillStyle = k.shirt; x.fillRect(X0, Y0, CELL, CELL);
      const g = x.createLinearGradient(X0, 0, X0 + CELL, 0);   // mörkare på sidorna
      for (const [o, a] of [[0, 0.28], [0.12, 0], [0.38, 0], [0.5, 0.28], [0.62, 0], [0.88, 0], [1, 0.28]]) g.addColorStop(o, 'rgba(0,0,0,' + a + ')');
      x.fillStyle = g; x.fillRect(X0, Y0, CELL, CELL);
      x.fillStyle = 'rgba(255,255,255,0.05)'; for (let i = 0; i < CELL; i += 6) x.fillRect(X0, Y0 + i, CELL, 2);   // tyget
      x.fillStyle = k.trim; x.fillRect(X0, V(0.12), CELL, CELL * 0.07);   // kragen
      x.beginPath(); x.moveTo(U(0.19), V(0.18)); x.lineTo(U(0.25), V(0.33)); x.lineTo(U(0.31), V(0.18)); x.closePath(); x.fill();   // v-ringning
      x.fillRect(U(0.06), V(0.2), CELL * 0.02, CELL * 0.5); x.fillRect(U(0.44), V(0.2), CELL * 0.02, CELL * 0.5);   // sidoränder
      x.fillRect(U(0.56), V(0.2), CELL * 0.02, CELL * 0.5); x.fillRect(U(0.92), V(0.2), CELL * 0.02, CELL * 0.5);
      x.fillStyle = k.trim; x.beginPath(); x.arc(U(0.3), V(0.36), CELL * 0.022, 0, Math.PI * 2); x.fill();   // märket på bröstet
      x.font = '900 ' + Math.round(CELL * 0.36) + 'px system-ui, -apple-system, "Segoe UI", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.save(); x.translate(U(0.75), V(0.5)); x.scale(0.62, 1);   // numret på ryggen (sfären sträcker ut det på bredden)
      x.lineWidth = 5; x.strokeStyle = 'rgba(0,0,0,0.35)'; x.strokeText(String(n), 0, 0); x.fillStyle = k.trim; x.fillText(String(n), 0, 0); x.restore();
      x.save(); x.translate(U(0.25), V(0.55)); x.scale(0.5, 0.6); x.fillStyle = k.trim; x.globalAlpha = 0.85; x.fillText(String(n), 0, 0); x.restore();   // litet nummer fram
    }
  });
  return cv;
}
function torsoGeo(seg = 20, rings = 14) {   // en sfär med uv, för tröjan
  const m = new Mesh(), pt = (i, j) => { const th = (j / rings) * Math.PI, ph = (i / seg) * Math.PI * 2; return [Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph)]; };
  for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) {
    const a = pt(i, j), b = pt(i + 1, j), c = pt(i + 1, j + 1), d = pt(i, j + 1), uv = (ii, jj) => [ii / seg, 1 - jj / rings];
    for (const [v, w] of [[a, uv(i, j)], [c, uv(i + 1, j + 1)], [b, uv(i + 1, j)], [a, uv(i, j)], [d, uv(i, j + 1)], [c, uv(i + 1, j + 1)]]) m.vert(v, v, [1, 1, 1], w);
  }
  return m;
}

/* ---------- Arenan (ritas en gång) ---------- */
function person(m, x, y, z, r, rot, fan) {   // fan: lagets färg (halsdukar och tröjor i den egna klacken)
  const c = hexCol(fan && r() < 0.55 ? fan : CROWD[Math.floor(r() * CROWD.length)]), ph = r() * 6.28, ca = Math.cos(rot), sa = Math.sin(rot), hh = 0.9 + r() * 0.2;
  m.shape(G.cube, basis([0.19 * ca, 0, -0.19 * sa], [0, 0.26 * hh, 0], [0.12 * sa, 0, 0.12 * ca], [x, y + 0.28 * hh, z]), c, [ph, 2]);
  m.shape(G.cube, basis([0.085 * ca, 0, -0.085 * sa], [0, 0.1, 0], [0.09 * sa, 0, 0.09 * ca], [x, y + 0.64 * hh, z]), hexCol(SKINC[Math.floor(r() * SKINC.length)]), [ph, 2]);
  if (fan && r() < 0.22) m.shape(G.cube, basis([0.36 * ca, 0, -0.36 * sa], [0, 0.04, 0], [0.02 * sa, 0, 0.02 * ca], [x, y + 0.98 * hh, z]), hexCol(fan), [ph, 2]);   // halsduk över huvudet
}

function goalFrame(casters, e) {   // e = −1 bortre målet (z = −52,5), +1 det närmre; nätet går utåt
  const Z = (zl) => e * (PITCH.hl - zl), pr = GOAL.post, hw = GOAL.hw + pr, top = GOAL.h + pr, white = [0.97, 0.97, 0.97];
  for (const sx of [-1, 1]) {
    casters.shape(G.cyl, segment([sx * hw, 0, Z(0)], [sx * hw, top + pr, Z(0)], pr).m, white);
    casters.shape(G.cylLo, segment([sx * hw, top, Z(-0.02)], [sx * GOAL.hw, G2.top, Z(-G2.roof)], 0.025).m, white);
    casters.shape(G.cylLo, segment([sx * GOAL.hw, G2.top, Z(-G2.roof)], [sx * GOAL.hw, 0, Z(-G2.back)], 0.025).m, white);
  }
  casters.shape(G.cyl, segment([-hw - pr, top, Z(0)], [hw + pr, top, Z(0)], pr).m, white);
  casters.shape(G.cylLo, segment([-GOAL.hw, 0.02, Z(-G2.back)], [GOAL.hw, 0.02, Z(-G2.back)], 0.025).m, white);
}
function buildArena(gl) {
  const r = rng(21), m = new Mesh(), crowd = new Mesh(), ground = new Mesh(), lines = new Mesh(), casters = new Mesh(), glow = new Mesh(), ads = new Mesh();
  ground.quad([-M.x, 0, M.z], [M.x, 0, M.z], [M.x, 0, -M.z], [-M.x, 0, -M.z], [1, 1, 1], [[0, 0], [1, 0], [1, 1], [0, 1]]);
  m.quad([-160, -0.02, 160], [160, -0.02, 160], [160, -0.02, -160], [-160, -0.02, -160], hexCol('#1d2a1a'));
  // linjerna
  const y = 0.006, wc = [0.96, 0.97, 0.98], lw = 0.12, X = PITCH.hw, Zl = PITCH.hl;
  const hx = (z, x0, x1) => lines.quad([x0, y, z + lw / 2], [x1, y, z + lw / 2], [x1, y, z - lw / 2], [x0, y, z - lw / 2], wc);
  const vz = (x, z0, z1) => lines.quad([x - lw / 2, y, z1], [x + lw / 2, y, z1], [x + lw / 2, y, z0], [x - lw / 2, y, z0], wc);
  const arc = (cx, cz, rad, a0, a1, n) => { for (let i = 0; i < n; i++) { const t0 = a0 + (a1 - a0) * i / n, t1 = a0 + (a1 - a0) * (i + 1) / n; const p = (t, rr) => [cx + Math.cos(t) * rr, y, cz + Math.sin(t) * rr]; lines.quad(p(t0, rad - lw / 2), p(t1, rad - lw / 2), p(t1, rad + lw / 2), p(t0, rad + lw / 2), wc); } };
  hx(-Zl, -X, X); hx(Zl, -X, X); vz(-X, -Zl, Zl); vz(X, -Zl, Zl); hx(0, -X, X);
  arc(0, 0, 9.15, 0, Math.PI * 2, 48); arc(0, 0, 0.15, 0, Math.PI * 2, 10);
  for (const e of [-1, 1]) {
    const zl = e * Zl, zb = zl - e * BOX.d, zs = zl - e * BOX.sd, sp = zl - e * BOX.spot;
    hx(zb, -BOX.hw, BOX.hw); vz(-BOX.hw, Math.min(zl, zb), Math.max(zl, zb)); vz(BOX.hw, Math.min(zl, zb), Math.max(zl, zb));
    hx(zs, -BOX.shw, BOX.shw); vz(-BOX.shw, Math.min(zl, zs), Math.max(zl, zs)); vz(BOX.shw, Math.min(zl, zs), Math.max(zl, zs));
    arc(0, sp, 0.12, 0, Math.PI * 2, 10);
    const da = Math.acos((BOX.d - BOX.spot) / 9.15), mid = e < 0 ? Math.PI / 2 : -Math.PI / 2; arc(0, sp, 9.15, mid - (Math.PI / 2 - da), mid + (Math.PI / 2 - da), 24);
    for (const sx of [-1, 1]) { const a0 = Math.atan2(-e, -sx); arc(sx * X, zl, 1, a0 - Math.PI / 4, a0 + Math.PI / 4, 8); }
    goalFrame(casters, e);
    for (const sx of [-1, 1]) { casters.shape(G.cylLo, segment([sx * X, 0, zl], [sx * X, 1.5, zl], 0.02).m, [0.95, 0.95, 0.95]); casters.quad([sx * X, 1.5, zl], [sx * X, 1.2, zl], [sx * X, 1.2, zl - e * 0.45], [sx * X, 1.5, zl - e * 0.45], hexCol('#ffd23f')); }
  }
  // reklamskyltarna runt planen (lyser lite)
  const row = (i) => { const v0 = 1 - ((i % BRANDS.length) * 160 + 156) / 1024, v1 = 1 - ((i % BRANDS.length) * 160 + 4) / 1024; return [[0, v0], [1, v0], [1, v1], [0, v1]]; };
  for (const e of [-1, 1]) for (let i = 0; i < 10; i++) { const x0 = -40 + i * 8, x1 = x0 + 8, z = e * (Zl + 4); ads.quad([e < 0 ? x0 : x1, 0, z], [e < 0 ? x1 : x0, 0, z], [e < 0 ? x1 : x0, 0.95, z + e * 0.15], [e < 0 ? x0 : x1, 0.95, z + e * 0.15], [1, 1, 1], row(i + (e > 0 ? 3 : 0))); }
  for (const sx of [-1, 1]) for (let i = 0; i < 14; i++) { const z0 = -56 + i * 8, z1 = z0 + 8, xx = sx * (X + 4); if (sx < 0) ads.quad([xx, 0, z1], [xx, 0, z0], [xx - 0.15, 0.95, z0], [xx - 0.15, 0.95, z1], [1, 1, 1], row(i + 2)); else ads.quad([xx, 0, z0], [xx, 0, z1], [xx + 0.15, 0.95, z1], [xx + 0.15, 0.95, z0], [1, 1, 1], row(i + 1)); }
  // läktarna: trappsteg med publik på alla fyra sidor
  const ROWS = 12, RISE = 0.8, DEP = 0.95;
  for (const e of [-1, 1]) {   // kortsidorna
    const z0 = e * (Zl + 6);
    for (let i = 0; i < ROWS; i++) {
      const za = z0 + e * i * DEP, ya = 1.2 + i * RISE;
      m.box([0, ya / 2, za + e * DEP / 2], [44, ya / 2, DEP / 2], hexCol(e < 0 ? (i % 2 ? '#2a3a6a' : '#24345e') : (i % 2 ? '#6a2a34' : '#5e242e')));
      for (let x = -43; x < 43; x += 0.85) { if (r() > 0.93 || Math.abs(((x + 43) % 17) - 8.5) < 0.45) continue; person(crowd, x + r() * 0.1, ya, za + e * DEP * 0.5, r, e < 0 ? 0 : Math.PI, e < 0 ? '#2f6fe0' : '#e8344a'); }
    }
    m.box([0, 1.2 + ROWS * RISE + 4, z0 + e * (ROWS * DEP + 3)], [46, 0.4, 4], hexCol('#1a161c'));
    glow.box([0, 1.2 + ROWS * RISE + 0.5, z0 + e * (ROWS * DEP + 0.2)], [44, 0.35, 0.05], hexCol(e < 0 ? '#5f8fff' : '#ff6a7a'), 0, [0, 3]);   // ljusremsa i lagfärgen
    for (let i = 0; i < 9; i++) glow.box([-40 + i * 10, 1.2 + ROWS * RISE + 3.5, z0 + e * (ROWS * DEP + 0.9)], [1.8, 0.22, 0.05], [1, 0.97, 0.88], 0, [0, 3]);
  }
  for (const sx of [-1, 1]) {  // långsidorna
    const x0 = sx * (X + 6);
    for (let i = 0; i < ROWS; i++) {
      const xa = x0 + sx * i * DEP, ya = 1.2 + i * RISE;
      m.box([xa + sx * DEP / 2, ya / 2, 0], [DEP / 2, ya / 2, 60], hexCol(i % 2 ? '#3a3f4c' : '#343947'));
      for (let z = -59; z < 59; z += 0.85) { if (r() > 0.92 || Math.abs(((z + 59) % 19) - 9.5) < 0.5) continue; person(crowd, xa + sx * DEP * 0.5, ya, z + r() * 0.1, r, sx < 0 ? Math.PI / 2 : -Math.PI / 2); }
    }
    m.box([x0 + sx * (ROWS * DEP + 3), 1.2 + ROWS * RISE + 4, 0], [4, 0.4, 62], hexCol('#1a161c'));
    for (let i = 0; i < 12; i++) glow.box([x0 + sx * (ROWS * DEP + 0.9), 1.2 + ROWS * RISE + 3.5, -55 + i * 10], [0.05, 0.22, 1.8], [1, 0.97, 0.88], 0, [0, 3]);
  }
  // strålkastarmaster i hörnen
  for (const sx of [-1, 1]) for (const e of [-1, 1]) {
    const bx = sx * (X + 20), bz = e * (Zl + 18);
    casters.shape(G.cylLo, segment([bx, 0, bz], [bx, 34, bz], 0.5).m, hexCol('#2a2a32'));
    m.box([bx, 35, bz], [3.4, 1.6, 0.4], hexCol('#1a1a20'), Math.atan2(-bx, -bz));
    for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) { const a = Math.atan2(-bx, -bz), ox = (i - 1.5) * 1.5, oy = (j - 0.5) * 1.4; glow.box([bx + Math.cos(a) * ox + Math.sin(a) * 0.45, 35 + oy, bz - Math.sin(a) * ox + Math.cos(a) * 0.45], [0.6, 0.5, 0.05], [1, 0.97, 0.88], a, [0, 3]); }
  }
  // avbytarbänkar
  for (const z of [-8, 8]) { casters.box([-(X + 2.6), 0.6, z], [0.6, 0.6, 3], hexCol('#2a3050')); casters.box([-(X + 2.2), 1.25, z], [0.9, 0.06, 3.2], hexCol('#9fb8ff')); }
  return { m: upload(gl, m), crowd: upload(gl, crowd), ground: upload(gl, ground), lines: upload(gl, lines), casters: upload(gl, casters), glow: upload(gl, glow), ads: upload(gl, ads) };
}

/* ---------- Näten: buktar ut där bollen tog vid mål ---------- */
function netMesh(net, t, sim) {   // sim: nätet från net.js (bara vid målet du anfaller i frisparkarna)
  const m = new Mesh();
  for (const e of [-1, 1]) {
    const Z = (zl) => e * (PITCH.hl - zl), here = net && Math.sign(net.z) === e, k = here ? Math.min(0.8, net.v / 25) * Math.exp(-(t - net.t) * 2.2) * Math.cos((t - net.t) * 9) : 0;
    const bulge = (p, dir) => { if (!here || Math.abs(k) < 0.005) return p; const g = Math.exp(-((p[0] - net.x) ** 2 + (p[1] - net.y) ** 2) / 0.8); return add(p, mul(dir, k * g)); };
    const live = sim && sim.end === e;
    SURFS.forEach((S, si) => {
      const dir = [S.dir[0], S.dir[1], S.dir[2] * e], s = 1 / 0.16;
      const W = (a, b) => { if (live) return netPoint(sim, si, a, b); const p = S.fn(a / S.us, b / S.vs); return bulge([p[0], p[1], Z(p[2])], dir); };
      const uv = (a, b) => { const p = S.fn(a / S.us, b / S.vs); return [(p[0] - p[2]) * s, (p[1] + p[2] * 0.3) * s]; };
      for (let i = 0; i < S.us; i++) for (let j = 0; j < S.vs; j++) m.quad(W(i, j), W(i + 1, j), W(i + 1, j + 1), W(i, j + 1), [1, 1, 1], [uv(i, j), uv(i + 1, j), uv(i + 1, j + 1), uv(i, j + 1)]);
    });
  }
  return m;
}

/* ---------- Bollen ---------- */
function ballMesh(gl) {
  const geo = sphereGeo(24, 16), m = new Mesh(), ph = (1 + Math.sqrt(5)) / 2;
  const ico = [[-1, ph, 0], [1, ph, 0], [-1, -ph, 0], [1, -ph, 0], [0, -1, ph], [0, 1, ph], [0, -1, -ph], [0, 1, -ph], [ph, 0, -1], [ph, 0, 1], [-ph, 0, -1], [-ph, 0, 1]].map(norm);
  for (let i = 0; i < geo.pos.length; i += 3) {
    const n = [geo.nor[i], geo.nor[i + 1], geo.nor[i + 2]], best = Math.max(...ico.map((v) => dot(v, n)));
    m.vert([geo.pos[i], geo.pos[i + 1], geo.pos[i + 2]], n, best > 0.955 ? [0.12, 0.14, 0.22] : best > 0.94 ? [0.2, 0.75, 0.4] : [0.97, 0.97, 0.96]);
  }
  return upload(gl, m);
}

/* ---------- Spelarna ---------- */
function bodyParts(p, near) {
  const J = joints(p.P), K = p.kit, parts = [], col = (h) => hexCol(h);
  const seg = (a, b, r, c, r2) => parts.push({ g: 'cyl', m: segment(a, b, r, r2 || r).m, c: col(c) });
  const ell = (c, s, cl, ax = [J.R, J.U, J.F]) => parts.push({ g: 'sphere', m: oriented(c, ax[0], ax[1], ax[2], s), c: col(cl) });
  const ball = (c, r, cl) => ell(c, [r, r, r], cl, [[1, 0, 0], [0, 1, 0], [0, 0, 1]]);
  for (const L of J.legs) {
    const mid = mix3(L.hip, L.knee, 0.5);
    seg(L.hip, mid, 0.09, K.shorts, 0.082); seg(mid, L.knee, 0.072, p.skin, 0.062);
    seg(L.knee, L.ankle, 0.064, K.socks, 0.05);
    const fd = norm(sub(L.toe, L.ankle)), side = norm(cross(fd, [0, 1, 0])), up = cross(side, fd);
    parts.push({ g: 'sphere', m: oriented(mix3(L.ankle, L.toe, 0.55), side, up, fd, [0.058, 0.048, 0.14]), c: col(p.boot || K.shoe) });
  }
  const P0 = J.pelvis, U = J.U;
  ell(add(P0, mul(U, -0.02)), [0.2, 0.14, 0.14], K.shorts, [J.RH || J.R, J.U, cross(J.RH || J.R, J.U)]);
  if (p.who === 'ref') ell(add(P0, mul(U, 0.27)), [0.2, 0.28, 0.13], K.shirt); else parts.push({ g: 'torso', m: oriented(add(P0, mul(U, 0.27)), J.R, J.U, J.F, [0.2, 0.28, 0.13]), c: [1, 1, 1], cell: [((p.num || 1) - 1) % KITC, K.row || 0] });
  ell(add(P0, mul(U, 0.45)), [0.225, 0.08, 0.12], K.shirt);
  seg(add(P0, mul(U, 0.5)), J.head, 0.052, p.skin);
  ball(J.head, 0.12, p.skin);
  const HU = J.HU || U, HF = J.HF || J.F, HR = J.HR || J.R, HA = [HR, HU, HF];   // huvudets axlar (tittar mot bollen)
  const st = p.style || 0;   // frisyrer: vanlig, kort, lång, rakad, knut
  if (st === 0 || st === 4) ell(add(add(J.head, mul(HU, 0.035)), mul(HF, -0.025)), [0.124, 0.105, 0.125], p.hair, HA);
  else if (st === 1) ell(add(add(J.head, mul(HU, 0.05)), mul(HF, -0.02)), [0.122, 0.085, 0.122], p.hair, HA);
  else if (st === 2) { ell(add(add(J.head, mul(HU, 0.03)), mul(HF, -0.03)), [0.128, 0.11, 0.13], p.hair, HA); ell(add(add(J.head, mul(HU, -0.06)), mul(HF, -0.09)), [0.1, 0.12, 0.06], p.hair, HA); }
  else ell(add(add(J.head, mul(HU, 0.045)), mul(HF, -0.02)), [0.121, 0.08, 0.121], '#2a221c', HA);
  if (st === 4) ball(add(add(J.head, mul(HU, 0.1)), mul(HF, -0.1)), 0.045, p.hair);
  if (near) for (const s of [-1, 1]) ball(add(add(J.head, mul(HF, 0.11)), add(mul(HR, s * 0.042), mul(HU, 0.01))), 0.014, '#1a1a1a');
  for (const A of J.arms) {
    const gl = !!K.gloves, mid = mix3(A.sh, A.el, gl ? 1 : 0.55);
    seg(A.sh, mid, 0.062, K.sleeve, 0.056); if (!gl) seg(mid, A.el, 0.05, p.skin);
    seg(A.el, A.ha, 0.046, gl ? K.sleeve : p.skin);
    ball(A.ha, gl ? 0.07 : 0.048, gl ? K.gloves : p.skin);
  }
  return parts;
}

/* ---------- Ljuset: skuggkartan runt det kameran ser ---------- */
const LD = norm([0.35, 1, -0.45]);
function lightVP(cx, cz) {
  const eye = add([cx, 0, cz], mul(LD, 80)), Z = LD, X = norm(cross([0, 1, 0.0001], Z)), Y = cross(Z, X);
  const V = new Float32Array([X[0], Y[0], Z[0], 0, X[1], Y[1], Z[1], 0, X[2], Y[2], Z[2], 0, -dot(X, eye), -dot(Y, eye), -dot(Z, eye), 1]);
  let l = 1e9, r = -1e9, b = 1e9, t = -1e9, n = 1e9, f = -1e9;
  for (const x of [cx - 30, cx + 30]) for (const y of [0, 4]) for (const z of [cz - 40, cz + 25]) {
    const p = [x - eye[0], y - eye[1], z - eye[2]], a = dot(X, p), c = dot(Y, p), d = -dot(Z, p);
    l = Math.min(l, a); r = Math.max(r, a); b = Math.min(b, c); t = Math.max(t, c); n = Math.min(n, d); f = Math.max(f, d);
  }
  n -= 5; f += 5;
  const O = new Float32Array([2 / (r - l), 0, 0, 0, 0, 2 / (t - b), 0, 0, 0, 0, -2 / (f - n), 0, -(r + l) / (r - l), -(t + b) / (t - b), -(f + n) / (f - n), 1]);
  return mmul(O, V);
}

/* ---------- Ytterfots egen shader: Matchbolls ljus + gräs, dis och strålkastare ---------- */
// uKind 1 = gräset: ränderna skiftar med blickvinkeln (som klippt gräs i verkligheten), fint brus nära kameran.
// Dis: långt bort blandas färgen mot kvällsluften. Fyra strålkastarmaster ger glans i hörnen.
const FB_FS = FS
  .replace('uniform float uAlpha, uEm, uSpec;', 'uniform float uAlpha, uEm, uSpec, uKind; uniform vec4 uUV;')
  .replace('texture(uTex, vUV.y > 1.5 ? vec2(0.5) : vUV)', 'texture(uTex, vUV.y > 1.5 ? vec2(0.5) : vUV * uUV.xy + uUV.zw)')
  .replace('vec3 aces(vec3 x)', `float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec3 aces(vec3 x)`)
  .replace('vec3 base = pow(vCol * uColor * tx.rgb, vec3(2.2));', `vec3 base = pow(vCol * uColor * tx.rgb, vec3(2.2));
  float dist = length(uEye - vW);
  if (uKind > 0.5) {
    vec3 Vg = normalize(uEye - vW);
    float st = mod(floor((vW.z + 52.5) / 5.8333), 2.0) * 2.0 - 1.0, sx = mod(floor((vW.x + 34.0) / 8.5), 2.0) * 2.0 - 1.0;
    base *= 1.0 + st * (Vg.z * 0.13) + sx * Vg.x * 0.05;
    float fine = (hash(floor(vW.xz * 28.0)) - 0.5) * 0.16 + (hash(floor(vW.xz * 7.0)) - 0.5) * 0.08;
    base *= 1.0 + fine * clamp(1.0 - dist / 45.0, 0.0, 1.0);
  }`)
  .replace('col += base * uEm;', `col += base * uEm;
    vec3 Vf = normalize(uEye - vW);
    for (int i = 0; i < 4; i++) {   // strålkastarna i hörnen
      vec3 Lp = vec3(i < 2 ? -54.0 : 54.0, 35.0, (i == 0 || i == 2) ? -70.0 : 70.0), Ld = normalize(Lp - vW);
      col += pow(max(dot(N, normalize(Ld + Vf)), 0.0), 60.0) * uSpec * vec3(1.0, 0.96, 0.86) * 0.35;
    }`)
  .replace('col = aces(col * 0.95);', `col = mix(col, vec3(0.035, 0.045, 0.09), clamp((dist - 70.0) / 160.0, 0.0, 0.55));   // dis långt bort
  col = aces(col * 0.95);`);

/* ---------- Ritaren ---------- */
let RD = null, failed = false;
export function gl3d() {
  if (RD || failed) return RD;
  try {
    const cv = document.createElement('canvas');
    const gl = cv.getContext('webgl2', { antialias: true, alpha: false, premultipliedAlpha: false, powerPreference: 'high-performance' });
    if (!gl) { failed = true; return null; }
    const PR = program(gl, VS, FB_FS), KITT = texture(gl, kitAtlas([['#e8344a', '#ffffff'], ['#2f6fe0', '#ffffff'], ['#c8f03c', '#1a1a1a'], ['#ff8a3d', '#1a1a1a']].map(([shirt, trim]) => ({ shirt, trim })))), SP = program(gl, SVS, SFS);
    const prim = { sphere: geoMesh(gl, G.sphere), cyl: geoMesh(gl, G.cyl), torso: upload(gl, torsoGeo()) }, BALL = ballMesh(gl);
    const white = texture(gl, (() => { const c = canvas(2, 2), x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 2, 2); return c; })());
    const pitch = texture(gl, pitchTex()), adsT = texture(gl, adTex()), netT = texture(gl, netTex(), { repeat: true });
    const SM = 2048, depth = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, depth);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SM, SM);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    const fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0);
    gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('fbo');
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    const AR = buildArena(gl);
    const TG = boardMesh(), TGM = [0, 1].map(() => null), boardT = texture(gl, targetTex()), strapG = upload(gl, TG.straps);
    const boardG = (() => { const one = (s) => { const m = new Mesh(), q = TG.m; m.pos = q.pos.slice(s * 18, s * 18 + 18); m.nor = q.nor.slice(s * 18, s * 18 + 18); m.col = q.col.slice(s * 18, s * 18 + 18); m.uv = q.uv.slice(s * 12, s * 12 + 12); return upload(gl, m); }; return [one(0), one(1)]; })();
    let netGeo = upload(gl, netMesh(null, 0)), netStill = true;
    const netBufs = (mesh) => { for (const [i, data] of [[0, mesh.pos], [1, mesh.nor], [2, mesh.col], [3, mesh.uv]]) { gl.bindBuffer(gl.ARRAY_BUFFER, netGeo.bufs[i]); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.DYNAMIC_DRAW); } netGeo.n = mesh.count; };
    cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); failed = true; RD = null; });

    const draw = (W, cam, w, h, dpr) => {
      const pw = Math.max(1, Math.round(w * dpr)), ph = Math.max(1, Math.round(h * dpr));
      if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; }
      const Mx = glMatrices(cam), VP = mmul(Mx.P, Mx.V), LV = lightVP(cam.eye[0], cam.eye[2] - 24);
      const live = W.net && W.net.active, moving = live || (!W.net && W.netAt && W.t - W.netAt.t < 2.4);
      if (moving || !netStill) { netBufs(netMesh(moving && !W.net ? W.netAt : null, W.t, W.net)); netStill = !moving; }
      // spelarna som syns (med marginal)
      const dyn = [];
      for (const p of W.poses()) {
        const q = project(cam, p.P.x, 1, p.P.z);
        if (q[2] < 0.5 || q[0] < -80 || q[0] > w + 80 || q[1] < -120 || q[1] > h + 120) continue;
        dyn.push(...bodyParts(p, q[2] < 18));
      }
      const b = W.ball, v = [b.vx, 0, b.vz], vl = Math.hypot(b.vx, b.vz), ax = vl > 0.2 ? norm(cross([0, 1, 0], v)) : [1, 0, 0];
      const c = Math.cos(b.rot), s = Math.sin(b.rot), rot = (u) => add(add(mul(u, c), mul(cross(ax, u), s)), mul(ax, dot(ax, u) * (1 - c)));
      const ballM = basis(mul(rot([1, 0, 0]), R), mul(rot([0, 1, 0]), R), mul(rot([0, 0, 1]), R), [b.x, b.y, b.z]);
      gl.enable(gl.DEPTH_TEST);
      // 1) skuggkartan
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, SM, SM); gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.useProgram(SP.p); gl.uniformMatrix4fv(SP.u.uLVP, false, LV); gl.disable(gl.CULL_FACE);
      gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(2, 4);
      gl.uniformMatrix4fv(SP.u.uM, false, ID); gl.bindVertexArray(AR.casters.vao); gl.drawArrays(gl.TRIANGLES, 0, AR.casters.n);
      for (const d of dyn) { gl.uniformMatrix4fv(SP.u.uM, false, d.m); const g = prim[d.g]; gl.bindVertexArray(g.vao); gl.drawArrays(gl.TRIANGLES, 0, g.n); }
      gl.uniformMatrix4fv(SP.u.uM, false, ballM); gl.bindVertexArray(BALL.vao); gl.drawArrays(gl.TRIANGLES, 0, BALL.n);
      gl.disable(gl.POLYGON_OFFSET_FILL);
      // 2) bilden
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, pw, ph);
      gl.clearColor(0.03, 0.035, 0.09, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.useProgram(PR.p); const u = PR.u;
      gl.uniformMatrix4fv(u.uVP, false, VP); gl.uniformMatrix4fv(u.uLVP, false, LV); gl.uniform3fv(u.uLight, LD); gl.uniform3fv(u.uEye, cam.eye);
      gl.uniform1f(u.uT, W.t); gl.uniform1f(u.uCheer, Math.max(0, 1 - (W.t - W.cheer) / 3));
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, depth); gl.uniform1i(u.uShadow, 1);
      gl.activeTexture(gl.TEXTURE0); gl.uniform1i(u.uTex, 0);
      const put = (mesh, m, tex, col = [1, 1, 1], o = {}) => {
        gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniformMatrix4fv(u.uM, false, m); gl.uniformMatrix3fv(u.uNM, false, normalMat(m));
        gl.uniform3fv(u.uColor, col); gl.uniform1f(u.uAlpha, o.alpha ?? 1); gl.uniform1f(u.uEm, o.em || 0); gl.uniform1f(u.uSpec, o.spec ?? 0.25); gl.uniform1f(u.uKind, o.kind || 0); gl.uniform4fv(u.uUV, o.uv || [1, 1, 0, 0]);
        gl.bindVertexArray(mesh.vao); gl.drawArrays(gl.TRIANGLES, 0, mesh.n);
      };
      gl.disable(gl.CULL_FACE);
      put(AR.ground, ID, pitch, [1, 1, 1], { spec: 0.06, kind: 1 });
      put(AR.lines, ID, white, [1, 1, 1], { spec: 0.05 });
      put(AR.m, ID, white, [1, 1, 1], { spec: 0.05 });
      put(AR.ads, ID, adsT, [1, 1, 1], { em: 0.9, spec: 0.2 });
      put(AR.casters, ID, white, [1, 1, 1], { spec: 0.5 });
      put(AR.crowd, ID, white, [1, 1, 1], { spec: 0.04 });
      put(AR.glow, ID, white);
      gl.enable(gl.CULL_FACE);
      for (const d of dyn) d.cell ? put(prim.torso, d.m, KITT, d.c, { spec: 0.22, uv: [1 / KITC, 1 / KITR, d.cell[0] / KITC, 1 - (d.cell[1] + 1) / KITR] }) : put(prim[d.g], d.m, white, d.c, { spec: 0.3 });
      put(BALL, ballM, white, [1, 1, 1], { spec: 0.7, em: 0.15 });
      if (W.targets && W.fk) {   // tavlorna i kryssen (borta när de är krossade)
        if (W.targets.some((t) => !t.broken)) put(strapG, ID, white, [1, 1, 1], { spec: 0.1 });
        W.targets.forEach((t, i) => { if (!t.broken) put(boardG[i], ID, boardT, [1, 1, 1], { spec: 0.15, em: 0.25 }); });
      }
      // 3) genomskinliga nät
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.disable(gl.CULL_FACE);
      put(netGeo, ID, netT, [1, 1, 1], { spec: 0, alpha: 0.9 });
      gl.depthMask(true); gl.disable(gl.BLEND); gl.bindVertexArray(null);
      return cv;
    };
    RD = { draw, canvas: cv };
  } catch (e) { failed = true; RD = null; }
  return RD;
}
