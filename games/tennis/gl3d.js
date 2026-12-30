// games/tennis/gl3d.js – Matchboll i riktig 3D med WebGL2, utan bibliotek. Arenan, publiken, nätet, domarstolen,
// spelarna och bollen är 3D-modeller med mjuk belysning (huvudljus, himmel/mark, motljus), skuggor från en
// skuggkarta (mjuka kanter), kantutjämning och filmisk tonkurva. Kameran är exakt samma som i art.js, så allt som
// ritas ovanpå i 2D (texter, tavla, svep, sikte, ringar) hamnar rätt. Saknas WebGL2 returnerar gl3d() null och
// art.js ritar som förut. Inga nätverksanrop: alla texturer ritas i kod.
import { C } from './physics.js';
import { COURTS, LOOK, ZB, XW, ZN, ST, WALL, BRANDS, poseOf, rng } from './art.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, k) => a + (b - a) * k;

/* ---------- Vektorer och matriser (kolumnvis, som WebGL) ---------- */
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const mix3 = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
function mmul(a, b) {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; }
  return o;
}
// Matris ur tre axlar (redan skalade) och en punkt.
const basis = (X, Y, Z, T) => new Float32Array([X[0], X[1], X[2], 0, Y[0], Y[1], Y[2], 0, Z[0], Z[1], Z[2], 0, T[0], T[1], T[2], 1]);
const ID = basis([1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, 0]);
// Normalmatris (3×3, invers transponat) för en matris med godtycklig skalning.
function normalMat(m) {
  const a = m[0], b = m[1], c = m[2], d = m[4], e = m[5], f = m[6], g = m[8], h = m[9], i = m[10];
  const A = e * i - f * h, B = -(d * i - f * g), Cc = d * h - e * g, det = a * A + b * B + c * Cc || 1e-9;
  return new Float32Array([A / det, B / det, Cc / det, -(b * i - c * h) / det, (a * i - c * g) / det, -(a * h - b * g) / det, (b * f - c * e) / det, -(a * f - c * d) / det, (a * e - b * d) / det]);
}
// Cylinder (enhet: y 0..1, radie 1) från a till b med radien r.
function segment(a, b, r, r2 = r) {
  const d = sub(b, a), l = len(d) || 1e-4, Y = mul(d, 1 / l);
  const ref = Math.abs(Y[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], X = norm(cross(ref, Y)), Z = cross(X, Y);
  return { m: basis(mul(X, r), d, mul(Z, r2), a) };
}
// Ellipsoid/låda (enhet: radie/halva sidan 1) i mitten c med axlarna X, Y, Z och halva storlekarna s.
const oriented = (c, X, Y, Z, s) => basis(mul(X, s[0]), mul(Y, s[1]), mul(Z, s[2]), c);

/* ---------- Enhetsformer ---------- */
function sphereGeo(seg = 18, rings = 12) {
  const pos = [], nor = [];
  const pt = (i, j) => { const th = (j / rings) * Math.PI, ph = (i / seg) * Math.PI * 2; return [Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph)]; };
  for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) {
    const a = pt(i, j), b = pt(i + 1, j), c = pt(i + 1, j + 1), d = pt(i, j + 1);
    for (const v of [a, c, b, a, d, c]) { pos.push(...v); nor.push(...v); }
  }
  return { pos, nor };
}
function cylGeo(seg = 14, caps = true) {
  const pos = [], nor = [];
  for (let i = 0; i < seg; i++) {
    const a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2, c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
    const q = [[c0, 0, s0], [c1, 0, s1], [c1, 1, s1], [c0, 1, s0]];
    for (const k of [0, 2, 1, 0, 3, 2]) { pos.push(...q[k]); nor.push(q[k][0], 0, q[k][2]); }
    if (caps) { pos.push(0, 1, 0, c1, 1, s1, c0, 1, s0); nor.push(0, 1, 0, 0, 1, 0, 0, 1, 0); pos.push(0, 0, 0, c0, 0, s0, c1, 0, s1); nor.push(0, -1, 0, 0, -1, 0, 0, -1, 0); }
  }
  return { pos, nor };
}
function cubeGeo() {
  const pos = [], nor = [];
  const F = [[[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]], [[0, 1, 0], [0, 0, 1], [1, 0, 0]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [0, 1, 0], [1, 0, 0]]];
  for (const [n, u, v] of F) {
    const c = (a, b) => add(n, add(mul(u, a), mul(v, b)));
    for (const q of [c(-1, -1), c(1, 1), c(1, -1), c(-1, -1), c(-1, 1), c(1, 1)]) { pos.push(...q); nor.push(...n); }
  }
  // vrid trianglarna så att framsidan pekar utåt (moturs sett utifrån)
  for (let i = 0; i < pos.length; i += 9) {
    const a = pos.slice(i, i + 3), b = pos.slice(i + 3, i + 6), c = pos.slice(i + 6, i + 9), n = nor.slice(i, i + 3);
    if (dot(cross(sub(b, a), sub(c, a)), n) < 0) for (let k = 0; k < 3; k++) { const t = pos[i + 3 + k]; pos[i + 3 + k] = pos[i + 6 + k]; pos[i + 6 + k] = t; }
  }
  return { pos, nor };
}
function torusGeo(seg = 28, tube = 8, r = 0.09) {   // ring i xy-planet runt z, storradie 1
  const pos = [], nor = [];
  const pt = (i, j) => { const a = (i / seg) * Math.PI * 2, b = (j / tube) * Math.PI * 2, cx = Math.cos(a), cy = Math.sin(a), n = [cx * Math.cos(b), cy * Math.cos(b), Math.sin(b)]; return { p: [cx + n[0] * r, cy + n[1] * r, n[2] * r], n }; };
  for (let i = 0; i < seg; i++) for (let j = 0; j < tube; j++) {
    const a = pt(i, j), b = pt(i + 1, j), c = pt(i + 1, j + 1), d = pt(i, j + 1);
    for (const v of [a, b, c, a, c, d]) { pos.push(...v.p); nor.push(...v.n); }
  }
  return { pos, nor };
}

/* ---------- Bygga meshar: position, normal, färg, uv (uv.y > 1.5 = publik som jublar, > 2.5 = lyser själv) ---------- */
class Mesh {
  constructor() { this.pos = []; this.nor = []; this.col = []; this.uv = []; }
  vert(p, n, c, uv = [0, 0]) { this.pos.push(...p); this.nor.push(...n); this.col.push(...c); this.uv.push(...uv); }
  // en form (pos/nor i enhetsstorlek) med matrisen m och färgen c
  shape(geo, m, c, uv = [0, 0]) {
    const nm = normalMat(m);
    for (let i = 0; i < geo.pos.length; i += 3) {
      const x = geo.pos[i], y = geo.pos[i + 1], z = geo.pos[i + 2], a = geo.nor[i], b = geo.nor[i + 1], d = geo.nor[i + 2];
      this.vert([m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]],
        norm([nm[0] * a + nm[3] * b + nm[6] * d, nm[1] * a + nm[4] * b + nm[7] * d, nm[2] * a + nm[5] * b + nm[8] * d]), c, uv);
    }
  }
  box(c, h, col, ry = 0, uv) { const ca = Math.cos(ry), sa = Math.sin(ry); this.shape(G.cube, basis([ca * h[0], 0, -sa * h[0]], [0, h[1], 0], [sa * h[2], 0, ca * h[2]], c), col, uv); }
  // fyrhörning a-b-c-d (moturs sett från framsidan), uv per hörn
  quad(a, b, c, d, col, uvs = [[0, 0], [1, 0], [1, 1], [0, 1]]) {
    const n = norm(cross(sub(b, a), sub(d, a)));
    for (const k of [0, 1, 2, 0, 2, 3]) this.vert([a, b, c, d][k], n, col, uvs[k]);
  }
  get count() { return this.pos.length / 3; }
}
const G = { sphere: sphereGeo(), sphereLo: sphereGeo(10, 7), cyl: cylGeo(), cylLo: cylGeo(8), cube: cubeGeo(), torus: torusGeo() };
function hexCol(hex) { const n = parseInt(hex.slice(1), 16); return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; }

/* ---------- Skuggare ---------- */
const VS = `#version 300 es
in vec3 aPos; in vec3 aNor; in vec3 aCol; in vec2 aUV;
uniform mat4 uVP, uM, uLVP; uniform mat3 uNM; uniform float uT, uCheer;
out vec3 vN, vCol, vW; out vec2 vUV; out vec4 vL; out float vEm;
void main() {
  vec3 p = aPos; vEm = 0.0;
  if (aUV.y > 2.5) vEm = 1.0;
  else if (aUV.y > 1.5) p.y += uCheer * max(0.0, sin(uT * 14.0 + aUV.x)) * 0.32;
  vec4 w = uM * vec4(p, 1.0);
  vW = w.xyz; vN = uNM * aNor; vCol = aCol; vUV = aUV; vL = uLVP * w;
  gl_Position = uVP * w;
}`;
const FS = `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 vN, vCol, vW; in vec2 vUV; in vec4 vL; in float vEm;
uniform sampler2D uTex; uniform sampler2DShadow uShadow;
uniform vec3 uColor, uLight, uEye; uniform float uAlpha, uEm, uSpec;
out vec4 o;
float shadowAt() {
  vec3 c = vL.xyz / vL.w * 0.5 + 0.5;
  if (c.x < 0.0 || c.x > 1.0 || c.y < 0.0 || c.y > 1.0 || c.z > 1.0) return 1.0;
  vec2 t = 1.0 / vec2(textureSize(uShadow, 0)); float s = 0.0;
  for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) s += texture(uShadow, vec3(c.xy + vec2(i, j) * t * 1.3, c.z - 0.0012));
  return s / 9.0;
}
vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
void main() {
  vec4 tx = texture(uTex, vUV.y > 1.5 ? vec2(0.5) : vUV);
  vec3 base = pow(vCol * uColor * tx.rgb, vec3(2.2));
  float a = tx.a * uAlpha;
  if (a < 0.02) discard;
  vec3 col;
  if (vEm > 0.5) col = base * 2.2;
  else {
    vec3 N = normalize(vN), V = normalize(uEye - vW);
    if (dot(N, V) < 0.0) N = -N;
    float sh = shadowAt(), d = max(dot(N, uLight), 0.0) * sh;
    vec3 L2 = normalize(vec3(-0.6, 0.5, -0.4));
    vec3 hemi = mix(vec3(0.22, 0.2, 0.19), vec3(0.5, 0.53, 0.62), N.y * 0.5 + 0.5);
    float sp = pow(max(dot(N, normalize(uLight + V)), 0.0), 40.0) * uSpec * sh;
    float rim = pow(1.0 - max(dot(N, V), 0.0), 3.0) * 0.18;
    col = base * (hemi * 0.48 + d * vec3(1.05, 1.0, 0.9) * 0.85 + max(dot(N, L2), 0.0) * vec3(0.55, 0.6, 0.75) * 0.22 + rim) + sp * vec3(1.0, 0.97, 0.9);
    col += base * uEm;
  }
  col = aces(col * 0.95);
  o = vec4(pow(col, vec3(1.0 / 2.2)), a);
}`;
const SVS = `#version 300 es
in vec3 aPos; uniform mat4 uLVP, uM; void main() { gl_Position = uLVP * uM * vec4(aPos, 1.0); }`;
const SFS = `#version 300 es
precision mediump float; void main() {}`;

/* ---------- Texturer som ritas i kod ---------- */
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
// Marken innanför väggarna: u = x från -XW till XW, v = z från ZB till ZN.
function groundTex(surf) {
  const W = 512, H = 1024, cv = canvas(W, H), x = cv.getContext('2d'), K = COURTS[surf] || COURTS.hard, r = rng(5);
  const X = (m) => ((m + XW) / (2 * XW)) * W, Z = (m) => ((m - ZB) / (ZN - ZB)) * H;
  x.fillStyle = K.out; x.fillRect(0, 0, W, H);
  if (surf === 'grass') for (let z = ZB, i = 0; z < ZN; z += 1.55, i++) if (i % 2) { x.fillStyle = K.out2; x.fillRect(0, Z(z), W, Z(z + 1.55) - Z(z)); }
  if (surf === 'hard') { x.fillStyle = '#2f62a6'; x.fillRect(X(-C.WD - 3.4), Z(-C.L - 5.2), X(C.WD + 3.4) - X(-C.WD - 3.4), Z(C.L + 5.2) - Z(-C.L - 5.2)); x.fillStyle = K.court; x.fillRect(X(-C.WD), Z(-C.L), X(C.WD) - X(-C.WD), Z(C.L) - Z(-C.L)); }
  if (surf === 'clay') { x.fillStyle = K.court; x.fillRect(X(-C.WD - 2), Z(-C.L - 4), X(C.WD + 2) - X(-C.WD - 2), Z(C.L + 4) - Z(-C.L - 4)); }
  // struktur: brus i två toner
  const img = x.getImageData(0, 0, W, H), d = img.data;
  for (let i = 0; i < d.length; i += 4) { const n = (r() - 0.5) * (surf === 'grass' ? 22 : surf === 'clay' ? 18 : 10); d[i] += n; d[i + 1] += n; d[i + 2] += n; }
  x.putImageData(img, 0, 0);
  // slitage vid baslinjerna och servelinjerna
  const wear = surf === 'grass' ? 'rgba(176,152,96,' : surf === 'clay' ? 'rgba(120,52,24,' : 'rgba(255,255,255,';
  for (const zs of [-1, 1]) {
    if (surf !== 'hard') for (let i = 0; i < 140; i++) {
      const mx = (r() - 0.5) * (1.6 + r() * 2.2), mz = zs * (C.L + 0.15 + r() * r() * 1.8), rr = 1 + r() * 3.5;
      x.fillStyle = wear + (0.04 + r() * 0.06).toFixed(3) + ')'; x.beginPath(); x.ellipse(X(mx), Z(mz), rr * 1.6, rr, 0, 0, Math.PI * 2); x.fill();
    }
    if (surf !== 'hard') for (let i = 0; i < 30; i++) { const mx = (r() - 0.5) * 1.4, mz = zs * (C.SV + (r() - 0.5) * 0.9), rr = 2 + r() * 4; x.fillStyle = wear + (surf === 'hard' ? 0.015 : 0.04).toFixed(3) + ')'; x.beginPath(); x.ellipse(X(mx), Z(mz), rr * 1.4, rr, 0, 0, Math.PI * 2); x.fill(); }
  }
  if (surf === 'clay') for (let i = 0; i < 7; i++) {   // sopade svängar
    x.strokeStyle = 'rgba(255,220,190,0.07)'; x.lineWidth = 3; x.beginPath();
    for (let m = -XW; m <= XW; m += 0.3) { const z = (i - 3) * 3.4 + Math.sin(m * 0.8 + i) * 0.4; if (m === -XW) x.moveTo(X(m), Z(z)); else x.lineTo(X(m), Z(z)); }
    x.stroke();
  }
  return cv;
}
// Skyltarna: en rad per namn i en atlas (8 rader).
function adTex() {
  const cv = canvas(1024, 1024), x = cv.getContext('2d');
  BRANDS.forEach((t, i) => {
    const y = i * 128, g = x.createLinearGradient(0, y, 0, y + 128); g.addColorStop(0, '#9a2630'); g.addColorStop(0.5, WALL); g.addColorStop(1, '#5c1218');
    x.fillStyle = g; x.fillRect(0, y, 1024, 128);
    x.fillStyle = 'rgba(255,255,255,0.12)'; x.fillRect(0, y + 6, 1024, 3); x.fillRect(0, y + 119, 1024, 3);
    x.font = 'italic 900 86px system-ui, -apple-system, "Segoe UI", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillStyle = 'rgba(0,0,0,0.3)'; x.fillText(t, 516, y + 68); x.fillStyle = '#fff2ec'; x.fillText(t, 512, y + 64);
  });
  return cv;
}
function netTex() {
  const cv = canvas(64, 64), x = cv.getContext('2d');
  x.clearRect(0, 0, 64, 64); x.strokeStyle = 'rgba(20,22,30,0.9)'; x.lineWidth = 4;
  x.beginPath(); x.moveTo(0, 2); x.lineTo(64, 2); x.moveTo(2, 0); x.lineTo(2, 64); x.stroke();
  return cv;
}

/* ---------- Den stillastående arenan ---------- */
const SKIN = ['#e8b890', '#d8a882', '#c98f66', '#8a5a3c', '#f0c8a0', '#a06a4a'];
const CROWD = ['#e8e4dc', '#d6d0c4', '#c9c2b4', '#8d96a8', '#5d6b85', '#b43a3a', '#2f4a7a', '#e0b84c', '#6e8f5a', '#3a3a40', '#f2f2f2', '#a06a4a', '#36d6e7', '#ff5fa2'];
function figure(m, x, z, face, col, pose, r) {   // enkel människa: sittande, på huk eller stående
  const sit = pose === 'sit', cr = pose === 'crouch', y0 = sit ? 0.45 : cr ? 0.32 : 0.86, sk = hexCol(SKIN[Math.floor(r() * SKIN.length)]);
  if (!cr) for (const s of [-0.1, 0.1]) {
    m.shape(G.cylLo, segment([x + s, y0, z], [x + s, sit ? y0 : 0.08, z + (sit ? face * 0.38 : 0)], 0.065).m, hexCol('#22263a'));
    if (sit) m.shape(G.cylLo, segment([x + s, y0, z + face * 0.38], [x + s, 0.05, z + face * 0.42], 0.055).m, hexCol('#22263a'));
  } else for (const s of [-0.13, 0.13]) m.shape(G.sphereLo, oriented([x + s, 0.18, z + face * 0.12], [1, 0, 0], [0, 1, 0], [0, 0, 1], [0.08, 0.16, 0.12]), hexCol('#22263a'));
  m.shape(G.sphere, oriented([x, y0 + 0.3, z], [1, 0, 0], [0, 1, 0], [0, 0, 1], [0.19, 0.3, 0.13]), hexCol(col));
  m.shape(G.sphere, oriented([x, y0 + 0.72, z], [1, 0, 0], [0, 1, 0], [0, 0, 1], [0.11, 0.12, 0.11]), sk);
  m.shape(G.sphereLo, oriented([x, y0 + 0.77, z - face * 0.015], [1, 0, 0], [0, 1, 0], [0, 0, 1], [0.115, 0.09, 0.115]), hexCol(r() < 0.5 ? '#2a1d14' : '#6b4a2a'));
}
function buildArena(gl, surf) {
  const r = rng(11), m = new Mesh(), crowd = new Mesh(), walls = new Mesh(), ground = new Mesh(), lines = new Mesh(), casters = new Mesh(), net = new Mesh(), glow = new Mesh();
  const K = COURTS[surf] || COURTS.hard;
  // marken (texturerad) och ytan utanför väggarna
  ground.quad([-XW, 0, ZN], [XW, 0, ZN], [XW, 0, ZB], [-XW, 0, ZB], [1, 1, 1], [[0, 1], [1, 1], [1, 0], [0, 0]]);
  m.quad([-40, -0.02, ZN + 20], [40, -0.02, ZN + 20], [40, -0.02, ZB - 30], [-40, -0.02, ZB - 30], hexCol('#2a2428'));
  // linjerna (geometri, skarpa på alla avstånd)
  const lw = C.LINE, L = C.L, W = C.W, D = C.WD, S = C.SV, wc = [0.97, 0.98, 1], y = 0.004;
  const hx = (z, x0, x1, ww = lw) => lines.quad([x0, y, z + ww / 2], [x1, y, z + ww / 2], [x1, y, z - ww / 2], [x0, y, z - ww / 2], wc);
  const vz = (x, z0, z1) => lines.quad([x - lw / 2, y, z1], [x + lw / 2, y, z1], [x + lw / 2, y, z0], [x - lw / 2, y, z0], wc);
  hx(-L, -D, D, 0.1); hx(L, -D, D, 0.1); hx(-S, -W, W); hx(S, -W, W);
  vz(-D, -L, L); vz(D, -L, L); vz(-W, -L, L); vz(W, -L, L); vz(0, -S, S); vz(0, -L, -L + 0.15); vz(0, L - 0.15, L);
  // väggarna med skyltar (atlasens rader), överkanten
  const row = (i) => { const v0 = 1 - ((i % BRANDS.length) * 128 + 120) / 1024, v1 = 1 - ((i % BRANDS.length) * 128 + 8) / 1024; return [v0, v1]; };
  const wallH = 1.15;
  for (let i = 0; i < 4; i++) { const x0 = -XW + i * (XW / 2), x1 = x0 + XW / 2, [v0, v1] = row(i); walls.quad([x0, 0, ZB], [x1, 0, ZB], [x1, wallH, ZB], [x0, wallH, ZB], [1, 1, 1], [[0, v0], [1, v0], [1, v1], [0, v1]]); }
  for (const sx of [-1, 1]) {
    const x = sx * XW, n = 5, sl = (ZN - ZB) / n;
    for (let i = 0; i < n; i++) {
      const z0 = ZB + i * sl, z1 = z0 + sl, [v0, v1] = row(i + (sx > 0 ? 2 : 0));
      if (sx < 0) walls.quad([x, 0, z1], [x, 0, z0], [x, wallH, z0], [x, wallH, z1], [1, 1, 1], [[0, v0], [1, v0], [1, v1], [0, v1]]);
      else walls.quad([x, 0, z0], [x, 0, z1], [x, wallH, z1], [x, wallH, z0], [1, 1, 1], [[0, v0], [1, v0], [1, v1], [0, v1]]);
    }
    casters.box([x + sx * 0.12, wallH / 2, (ZB + ZN) / 2], [0.12, wallH / 2, (ZN - ZB) / 2], hexCol(WALL));
    m.box([x + sx * 0.2, wallH + 0.06, (ZB + ZN) / 2], [0.25, 0.06, (ZN - ZB) / 2], hexCol('#a8323a'));
  }
  casters.box([0, wallH / 2, ZB - 0.12], [XW + 0.25, wallH / 2, 0.12], hexCol(WALL));
  m.box([0, wallH + 0.06, ZB - 0.2], [XW + 0.5, 0.06, 0.25], hexCol('#a8323a'));
  // bakre läktaren: trappsteg i betong, med publik
  const steps = 15, depth = 12, high = 11, cz0 = ZB - 0.45;
  for (let i = 0; i < steps; i++) {
    const z0 = cz0 - (i / steps) * depth, z1 = cz0 - ((i + 1) / steps) * depth, y0 = ST.base + (i / steps) * high, y1 = ST.base + ((i + 1) / steps) * high;
    m.box([0, (y1 - 0.4 + y0) / 2 - 0.2, (z0 + z1) / 2], [26, (y1 - y0) / 2 + 0.4, (z0 - z1) / 2], hexCol(i % 2 ? '#5b535a' : '#554d54'));
    for (let k = 0; k < 74; k++) {
      const x = -25 + (k + (i % 2) * 0.5 + r() * 0.25) * 0.68;
      if (Math.abs(Math.abs(x) - 6.2) < 0.55 || r() > 0.88) continue;
      person(crowd, [x, y1, (z0 + z1) / 2], r);
    }
  }
  for (const x of [-6.2, 6.2]) for (let i = 0; i < steps; i++) { const z0 = cz0 - (i / steps) * depth, y1 = ST.base + ((i + 1) / steps) * high; m.box([x, y1 + 0.01, z0 - depth / steps / 2], [0.45, 0.02, depth / steps / 2], hexCol('#6b6268')); }
  // sidoläktarna
  for (const sx of [-1, 1]) for (let i = 0; i < ST.rows; i++) {
    const xa = XW + 0.3 + i * ST.step, ya = ST.base + i * ST.rise, yb = ya + ST.rise;
    m.box([sx * (xa + ST.step / 2), yb / 2, (ZB + ZN) / 2 - 0.2], [ST.step / 2, yb / 2, (ZN - ZB) / 2 + 0.25], hexCol(i % 2 ? '#625960' : '#5a5258'));
    for (let z = ZN - 0.5; z > ZB; z -= 0.64) {
      if (r() > 0.86 || (i % 4 === 2 && (Math.abs(z + C.L - 1) < 0.55 || Math.abs(z - C.L + 3) < 0.55))) continue;
      person(crowd, [sx * (xa + ST.step * 0.55), yb, z + r() * 0.15], r);
    }
  }
  // taket med lampramper
  const rz = cz0 - depth, ry = ST.base + high + 1.4;
  m.box([0, ry + 1.2, rz - 1], [28, 1.2, 1.5], hexCol('#241e24'));
  for (let i = 0; i < 9; i++) glow.box([-16 + i * 4, ry + 0.6, rz + 0.55], [1.0, 0.22, 0.05], [1, 0.96, 0.86], 0, [0, 3]);
  for (const sx of [-1, 1]) { const xr = XW + 0.3 + ST.rows * ST.step + 0.4; m.box([sx * xr, ST.base + ST.rows * ST.rise + 2, (ZB + ZN) / 2], [0.4, 2, (ZN - ZB) / 2], hexCol('#2c252b')); for (let i = 0; i < 6; i++) glow.box([sx * (xr - 0.42), ST.base + ST.rows * ST.rise + 2.6, ZB + 3 + i * 6], [0.05, 0.22, 1.1], [1, 0.96, 0.86], 0, [0, 3]); }
  // nätet: stolpar, nät (genomskinligt), band och mittband
  const xp = C.WD + 0.914;
  for (const sx of [-1, 1]) { casters.shape(G.cyl, segment([sx * xp, 0, 0], [sx * xp, C.NETP + 0.04, 0], 0.045).m, hexCol('#c8f03c')); casters.shape(G.sphere, oriented([sx * xp, C.NETP + 0.05, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1], [0.05, 0.03, 0.05]), hexCol('#e6ff9a')); }
  const nh = (x) => C.NET + (C.NETP - C.NET) * Math.min(1, Math.abs(x) / C.WD), seg = 12;
  for (let i = 0; i < seg; i++) {
    const x0 = -xp + (i / seg) * 2 * xp, x1 = -xp + ((i + 1) / seg) * 2 * xp, t0 = nh(x0) - 0.04, t1 = nh(x1) - 0.04, k = 2 * xp / seg / 0.045;
    net.quad([x0, 0.02, 0], [x1, 0.02, 0], [x1, t1, 0], [x0, t0, 0], [1, 1, 1], [[i * k, 0], [(i + 1) * k, 0], [(i + 1) * k, t1 / 0.045], [i * k, t0 / 0.045]]);
    const a = [x0, nh(x0) - 0.03, 0], b = [x1, nh(x1) - 0.03, 0];
    casters.shape(G.cube, basis(mul(sub(b, a), 0.5), [0, 0.035, 0], [0, 0, 0.015], mul(add(a, b), 0.5)), [0.97, 0.97, 1]);
  }
  casters.box([0, C.NET / 2, 0], [0.025, C.NET / 2, 0.012], [0.97, 0.97, 1]);
  // domarstolen med domaren
  const cx = -(C.WD + 1.7), cy = 1.9;
  for (const [dx, dz] of [[-0.35, -0.35], [0.35, -0.35], [-0.35, 0.35], [0.35, 0.35]]) casters.shape(G.cylLo, segment([cx + dx, 0, dz], [cx + dx * 0.6, cy, dz * 0.6], 0.035).m, hexCol('#c9ced9'));
  casters.box([cx, cy, 0], [0.34, 0.05, 0.34], hexCol('#2a3170'));
  casters.box([cx - 0.3, cy + 0.35, 0], [0.04, 0.35, 0.3], hexCol('#2a3170'));
  casters.shape(G.sphere, oriented([cx, cy + 0.42, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1], [0.16, 0.28, 0.2]), hexCol('#23285c'));
  casters.shape(G.sphere, oriented([cx, cy + 0.86, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1], [0.11, 0.12, 0.11]), hexCol('#d8a882'));
  casters.shape(G.sphereLo, oriented([cx, cy + 0.92, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1], [0.12, 0.06, 0.12]), hexCol('#f4f6ff'));
  // bollkallar, linjedomare, bänkar med handdukar och kylbox, fotografer
  for (const sx of [-1, 1]) figure(casters, sx * (xp + 0.6), -0.5, 1, '#36d6e7', 'crouch', r);
  for (const x of [-C.WD - 2.2, -1.6, 1.6, C.WD + 2.2]) { casters.box([x, 0.42, -C.L - 5.8], [0.24, 0.03, 0.24], hexCol('#2a3170')); figure(casters, x, -C.L - 5.6, 1, '#ff5fa2', 'sit', r); }
  const bx = -(C.WD + 2.9);
  for (const dz of [-1.6, 1.6]) { casters.box([bx, 0.44, dz], [0.25, 0.04, 0.65], hexCol('#c8f03c')); casters.box([bx - 0.22, 0.72, dz], [0.03, 0.28, 0.65], hexCol('#9cc21f')); for (const s of [-0.5, 0.5]) casters.box([bx, 0.2, dz + s], [0.2, 0.2, 0.03], hexCol('#9cc21f')); casters.box([bx, 0.5, dz + 0.3], [0.18, 0.03, 0.22], hexCol('#f4f4f4')); }
  casters.box([bx + 0.1, 0.3, 0], [0.3, 0.3, 0.25], hexCol('#e8ecff')); casters.box([bx + 0.1, 0.63, 0], [0.32, 0.03, 0.27], hexCol('#36d6e7'));
  for (const [dz, c] of [[-0.9, '#7cf29a'], [-0.72, '#7cf29a'], [0.8, '#ffd23f']]) casters.shape(G.cylLo, segment([bx + 0.48, 0, dz], [bx + 0.48, 0.3, dz], 0.04).m, hexCol(c));
  for (const [x, z] of [[C.WD + 3.2, -C.L - 1.5], [C.WD + 3.4, -C.L + 1.2], [C.WD + 3.2, -C.L + 4]]) { figure(casters, x, z, -1, '#3b4170', 'sit', r); casters.shape(G.cylLo, segment([x - 0.15, 0.95, z], [x - 0.55, 0.95, z], 0.06).m, hexCol('#18181c')); casters.box([x - 0.1, 0.95, z], [0.1, 0.08, 0.08], hexCol('#18181c')); }
  return { m: upload(gl, m), crowd: upload(gl, crowd), walls: upload(gl, walls), ground: upload(gl, ground), lines: upload(gl, lines), casters: upload(gl, casters), net: upload(gl, net), glow: upload(gl, glow), K };
}
function person(m, at, r) {
  const c = hexCol(CROWD[Math.floor(r() * CROWD.length)]), ph = r() * 6.28, [x, y, z] = at;
  m.shape(G.cube, basis([0.17, 0, 0], [0, 0.24, 0], [0, 0, 0.12], [x, y + 0.28, z]), c, [ph, 2]);
  m.shape(G.sphereLo, oriented([x, y + 0.64, z], [1, 0, 0], [0, 1, 0], [0, 0, 1], [0.1, 0.11, 0.1]), hexCol(SKIN[Math.floor(r() * SKIN.length)]), [ph, 2]);
  m.shape(G.sphereLo, oriented([x, y + 0.69, z], [1, 0, 0], [0, 1, 0], [0, 0, 1], [0.105, 0.07, 0.105]), hexCol(r() < 0.5 ? '#2a1d14' : r() < 0.5 ? '#6b4a2a' : '#cfc6b0'), [ph, 2]);
}

/* ---------- GPU-buffertar ---------- */
let P = null;   // programmet och dess platser
function upload(gl, mesh) {
  const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
  const put = (data, loc, n) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, n, gl.FLOAT, false, 0, 0); return b; };
  const bufs = [put(mesh.pos, 0, 3), put(mesh.nor, 1, 3), put(mesh.col, 2, 3), put(mesh.uv, 3, 2)];
  gl.bindVertexArray(null);
  return { vao, n: mesh.count, bufs };
}
function geoMesh(gl, geo) { const m = new Mesh(); m.shape(geo, ID, [1, 1, 1]); return upload(gl, m); }
function program(gl, vs, fs) {
  const sh = (t, src) => { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs));
  for (const [i, n] of [[0, 'aPos'], [1, 'aNor'], [2, 'aCol'], [3, 'aUV']]) gl.bindAttribLocation(p, i, n);
  gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name] = gl.getUniformLocation(p, a.name); }
  return { p, u };
}
function texture(gl, src, o = {}) {
  const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  const wrap = o.repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE; gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  const an = gl.getExtension('EXT_texture_filter_anisotropic'); if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(an.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
  return t;
}

/* ---------- Spelarna: lederna räknas som i art.js och ritas med mjuka former ---------- */
function rig(p, W, i, look) {
  const { x, z, side } = p, pose = poseOf(p, W, i), k = pose.k;
  const sp = Math.hypot(p.vx || 0, p.vz || 0), mv = clamp(sp / 5, 0, 1), ph = (p.run || 0) * 2.6;
  const dir = sp > 0.1 ? [p.vx / sp, p.vz / sp] : [0, -side];
  const crouch = pose.stroke && pose.stroke !== 'serve' ? 0.07 : 0.02;
  const lean = [clamp((p.vx || 0) * 0.025, -0.14, 0.14), clamp((p.vz || 0) * 0.02, -0.1, 0.1)];
  const jump = pose.jump || 0, S = 1.25;   // lite större än verkligheten, så att spelarna syns på telefonen
  const L = (v, tw = 0, up = true) => {
    const c = Math.cos(tw), s = Math.sin(tw), a = (v[0] * c - v[2] * s) * S, f = (v[0] * s + v[2] * c) * S, lk = up ? clamp((v[1] - 0.9) / 0.8, 0, 1) : 0;
    return [x + a * side + lean[0] * lk, (v[1] - crouch) * S + jump, z - f * side + lean[1] * lk];
  };
  const axes = (tw) => { const c = Math.cos(tw), s = Math.sin(tw); return [[c * side, 0, -s * side], [0, 1, 0], [-s * side, 0, -c * side]]; };
  const parts = [], col = (h) => hexCol(h);
  const seg = (a, b, r, c, r2) => parts.push({ g: 'cyl', m: segment(a, b, r * S, (r2 || r) * S).m, c: col(c) });
  const ell = (c, ax, s, cl, g = 'sphere') => parts.push({ g, m: oriented(c, ax[0], ax[1], ax[2], s.map((v) => v * S)), c: col(cl) });
  const ball = (c, r, cl) => ell(c, [[1, 0, 0], [0, 1, 0], [0, 0, 1]], [r, r, r], cl);
  const tw = k.tw, twH = tw * 0.35, A0 = axes(twH), A1 = axes(tw * 0.7), A2 = axes(tw);
  // ben
  for (const s of [-1, 1]) {
    const st = Math.sin(ph + (s > 0 ? Math.PI : 0)) * 0.3 * mv, lift = Math.max(0, Math.cos(ph + (s > 0 ? Math.PI : 0))) * 0.16 * mv;
    const hip = L([s * 0.1, 0.86, 0], twH, false), foot = [x + s * 0.15 * side + dir[0] * st * S, 0.06 + lift + jump, z + dir[1] * st * S];
    const knee = [(hip[0] + foot[0]) / 2, (0.48 - crouch + lift * 0.5) * S + jump, (hip[2] + foot[2]) / 2 - side * 0.07];
    const ankle = [foot[0], foot[1] + 0.08, foot[2]];
    seg(hip, knee, 0.068, look.skin, 0.068); seg(knee, ankle, 0.052, look.skin); ball(knee, 0.056 * S, look.skin);
    seg(ankle, [ankle[0], ankle[1] + 0.11, ankle[2]], 0.054, '#f4f4f4');
    ell([foot[0], foot[1] - 0.005, foot[2] - side * 0.04], A0, [0.058, 0.045, 0.13], look.shoe);
    seg(hip, mix3(hip, knee, 0.45), 0.088, look.shorts, 0.08);
  }
  ell(L([0, 0.86, 0], twH, false), A0, [0.2, 0.13, 0.13], look.shorts);
  // överkropp, axlar, hals, huvud
  ell(L([0, 1.18, 0], tw * 0.7), A1, [0.19, 0.27, 0.125], look.shirt);
  ell(L([0, 1.37, 0], tw), A2, [0.215, 0.07, 0.11], look.shirt);
  const hc = L([0, 1.64, 0.02], tw * 0.5), A3 = axes(tw * 0.5), fw = A3[2], rt = A3[0], hr = 0.112;
  seg(L([0, 1.42, 0], tw), hc, 0.048, look.skin);
  ball(hc, hr * S, look.skin);
  const hair = add(add(hc, [0, 0.035 * S, 0]), mul(fw, -0.03 * S));
  if (look.cap) { ell(add(hc, [0, 0.05 * S, 0]), A3, [0.118, 0.075, 0.118], look.cap); parts.push({ g: 'cube', m: oriented(add(add(hc, [0, 0.045 * S, 0]), mul(fw, 0.13 * S)), A3[0], A3[1], A3[2], [0.08 * S, 0.008 * S, 0.06 * S]), c: col(look.cap) }); }
  else { ell(hair, A3, [0.117, 0.105, 0.117], look.hair); ell(add(hc, [0, 0.05 * S, 0]), A3, [0.121, 0.022, 0.121], look.shirt); }
  if (look.tail) ell(add(add(hc, [0, -0.02 * S, 0]), mul(fw, -0.14 * S)), A3, [0.045, 0.11, 0.045], look.hair);
  for (const s of [-1, 1]) ball(add(add(hc, mul(fw, 0.1 * S)), add(mul(rt, s * 0.04 * S), [0, 0.01 * S, 0])), 0.014 * S, '#1a1a1a');
  // armar och racket
  const sh = (s) => L([s * 0.23, 1.42, 0], tw), hand = L(k.h, 0), head = L(k.r, 0), free = L(k.f, 0);
  const arm = (s0, h0) => {
    const el = [(s0[0] + h0[0]) / 2, (s0[1] + h0[1]) / 2 - 0.08, (s0[2] + h0[2]) / 2];
    seg(s0, mix3(s0, el, 0.45), 0.062, look.shirt, 0.058); seg(s0, el, 0.048, look.skin); seg(el, h0, 0.042, look.skin); ball(el, 0.046 * S, look.skin); ball(h0, 0.045 * S, look.skin);
  };
  arm(sh(1), hand);
  if (pose.stroke === 'bh') arm(sh(-1), [hand[0] - 0.05 * side, hand[1] + 0.03, hand[2]]); else arm(sh(-1), free);
  const A = norm(sub(head, hand)), rl = len(sub(head, hand));
  let N = cross(A, [0, 1, 0]); if (len(N) < 0.2) N = cross(A, A2[2]); N = norm(N); const X = cross(N, A);
  seg(hand, add(hand, mul(A, rl * 0.42)), 0.017, '#2b2b33');
  const rc = add(hand, mul(A, rl * 0.8));
  for (const s of [-1, 1]) seg(add(hand, mul(A, rl * 0.42)), add(rc, add(mul(A, -0.15 * S), mul(X, s * 0.06 * S))), 0.01, look.frame);
  parts.push({ g: 'torus', m: basis(mul(X, 0.125 * S), mul(A, 0.165 * S), mul(N, 0.12 * S), rc), c: col(look.frame) });
  const strings = { g: 'sphere', m: basis(mul(X, 0.118 * S), mul(A, 0.158 * S), mul(N, 0.004), rc), c: [1, 1, 1] };
  return { parts, strings };
}

/* ---------- Kameran: samma projektion som art.js (camera/raw/P) ---------- */
function viewProj(cam, w, h) {
  const s = cam.s, c = cam.c, n = 0.4, f = 160, A = (f + n) / (f - n), B = -2 * f * n / (f - n);
  // världen → (x, u, d): u = (y-cy)c - (z-cz)s, d = -(y-cy)s - (z-cz)c
  const V = new Float32Array([1, 0, 0, 0, 0, c, -s, 0, 0, -s, -c, 0, 0, -cam.y * c + cam.z * s, cam.y * s + cam.z * c, 1]);
  const Pm = new Float32Array([2 * cam.F / w, 0, 0, 0, 0, 2 * cam.F / h, 0, 0, 2 * cam.cx / w - 1, 1 - 2 * cam.cy / h, A, 1, 0, 0, B, 0]);
  return mmul(Pm, V);
}
function lightVP() {
  const Ld = norm([0.35, 1, 0.55]), eye = mul(Ld, 40), Z = Ld, X = norm(cross([0, 0, -1], Z)), Y = cross(Z, X);
  const V = new Float32Array([X[0], Y[0], Z[0], 0, X[1], Y[1], Z[1], 0, X[2], Y[2], Z[2], 0, -dot(X, eye), -dot(Y, eye), -dot(Z, eye), 1]);
  const l = -16, r = 16, b = -22, t = 22, n = 5, f = 90;
  const O = new Float32Array([2 / (r - l), 0, 0, 0, 0, 2 / (t - b), 0, 0, 0, 0, -2 / (f - n), 0, -(r + l) / (r - l), -(t + b) / (t - b), -(f + n) / (f - n), 1]);
  return { m: mmul(O, V), dir: Ld };
}

/* ---------- Ritaren ---------- */
let R = null, failed = false;
export function gl3d() {
  if (R || failed) return R;
  try {
    const cv = document.createElement('canvas');
    const gl = cv.getContext('webgl2', { antialias: true, alpha: false, premultipliedAlpha: false, preserveDrawingBuffer: false, powerPreference: 'high-performance' });
    if (!gl) { failed = true; return null; }
    P = program(gl, VS, FS); const SP = program(gl, SVS, SFS);
    const prim = { sphere: geoMesh(gl, G.sphere), cyl: geoMesh(gl, G.cyl), cube: geoMesh(gl, G.cube), torus: geoMesh(gl, G.torus) };
    const white = texture(gl, (() => { const c = canvas(2, 2), x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 2, 2); return c; })());
    const ads = texture(gl, adTex()), netT = texture(gl, netTex(), { repeat: true });
    // skuggkartan
    const SM = 2048, depth = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, depth);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SM, SM);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    const fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0);
    gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('fbo');
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    const arenas = {}, grounds = {}, LV = lightVP();
    cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); failed = true; R = null; });

    const draw = (W, cam, w, h, dpr, cheer = 0) => {
      const surf = W.surf || 'hard';
      if (!arenas[surf]) { arenas[surf] = buildArena(gl, surf); grounds[surf] = texture(gl, groundTex(surf)); }
      const AR = arenas[surf], pw = Math.max(1, Math.round(w * dpr)), ph = Math.max(1, Math.round(h * dpr));
      if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; }
      const VP = viewProj(cam, w, h), eye = [0, cam.y, cam.z];
      // dynamiska delar: spelarna och bollen
      const dyn = [], glass = [];
      W.pl.forEach((p, i) => { const r = rig(p, W, i, (i === 1 && W.look) || LOOK[i]); dyn.push(...r.parts); glass.push(r.strings); });
      const b = W.ball, br = 0.075;
      if (!(W.phase === 'serve' && b.y < 0.5)) dyn.push({ g: 'sphere', m: basis([br, 0, 0], [0, br, 0], [0, 0, br], [b.x, b.y, b.z]), c: [0.86, 1, 0.3], em: 0.35, spec: 0.6 });
      gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK);
      // 1) skuggkartan
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, SM, SM); gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.useProgram(SP.p); gl.uniformMatrix4fv(SP.u.uLVP, false, LV.m); gl.disable(gl.CULL_FACE);
      gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(2, 4);
      gl.uniformMatrix4fv(SP.u.uM, false, ID); gl.bindVertexArray(AR.casters.vao); gl.drawArrays(gl.TRIANGLES, 0, AR.casters.n);
      for (const d of dyn) { gl.uniformMatrix4fv(SP.u.uM, false, d.m); const g = prim[d.g]; gl.bindVertexArray(g.vao); gl.drawArrays(gl.TRIANGLES, 0, g.n); }
      gl.disable(gl.POLYGON_OFFSET_FILL); gl.enable(gl.CULL_FACE);
      // 2) bilden
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, pw, ph);
      gl.clearColor(0.1, 0.08, 0.09, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.useProgram(P.p); const u = P.u;
      gl.uniformMatrix4fv(u.uVP, false, VP); gl.uniformMatrix4fv(u.uLVP, false, LV.m); gl.uniform3fv(u.uLight, LV.dir); gl.uniform3fv(u.uEye, eye);
      gl.uniform1f(u.uT, W.t); gl.uniform1f(u.uCheer, cheer);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, depth); gl.uniform1i(u.uShadow, 1);
      gl.activeTexture(gl.TEXTURE0); gl.uniform1i(u.uTex, 0);
      const put = (mesh, m, tex, c = [1, 1, 1], o = {}) => {
        gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniformMatrix4fv(u.uM, false, m); gl.uniformMatrix3fv(u.uNM, false, normalMat(m));
        gl.uniform3fv(u.uColor, c); gl.uniform1f(u.uAlpha, o.alpha ?? 1); gl.uniform1f(u.uEm, o.em || 0); gl.uniform1f(u.uSpec, o.spec ?? 0.25);
        gl.bindVertexArray(mesh.vao); gl.drawArrays(gl.TRIANGLES, 0, mesh.n);
      };
      gl.disable(gl.CULL_FACE);
      put(AR.ground, ID, grounds[surf], [1, 1, 1], { spec: 0.12 });
      put(AR.lines, ID, white, [1, 1, 1], { spec: 0.1 });
      put(AR.m, ID, white, [1, 1, 1], { spec: 0.08 });
      put(AR.walls, ID, ads, [1, 1, 1], { spec: 0.15 });
      put(AR.casters, ID, white);
      put(AR.crowd, ID, white, [1, 1, 1], { spec: 0.05 });
      put(AR.glow, ID, white);
      gl.enable(gl.CULL_FACE);
      for (const d of dyn) put(prim[d.g], d.m, white, d.c, { em: d.em, spec: d.spec ?? 0.3 });
      // 3) genomskinligt: nätet och strängarna
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.disable(gl.CULL_FACE);
      put(AR.net, ID, netT, [1, 1, 1], { spec: 0 });
      for (const d of glass) put(prim[d.g], d.m, white, d.c, { alpha: 0.32, spec: 0.1 });
      gl.depthMask(true); gl.disable(gl.BLEND);
      gl.bindVertexArray(null);
      return cv;
    };
    R = { draw, canvas: cv };
  } catch (e) { failed = true; R = null; }
  return R;
}

// Gemensam 3D-grund som Skruvskott (games/frispark/gl3d.js) också använder.
export { Mesh, G, hexCol, segment, oriented, basis, ID, normalMat, mmul, upload, program, texture, canvas, geoMesh, sphereGeo, VS, FS, SVS, SFS, SKIN, CROWD, sub, add, mul, dot, cross, len, norm, mix3 };
