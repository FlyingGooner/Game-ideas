// games/engine.js – den gemensamma 3D-motorn för alla spel (WebGL 1, inga bibliotek). PS1-stil: plana ytor med enkelt
// solljus per hörn, tät dimma, hörn som "darrar" (avrundas till skärmens låga upplösning), 15-bitars färger med
// rastrering, små pixeltexturer (32 px, närmaste pixel, affin mappning som ger PS1:s typiska "vågiga" texturer) och
// platta sprites mot kameran (explosioner i 8 bilder, rök, mynningsflammor). Texturerna ritas i koden (makeAtlas).
// Matematik och modellbygge fungerar utan DOM (testas i Node); bara createRenderer behöver en canvas.

/* ---------- Matriser (4×4, kolumnvis som WebGL) ---------- */
export function perspective(fovy, aspect, near, far) {
  const f = 1 / Math.tan(fovy / 2), nf = 1 / (near - far);
  return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0]);
}
export function lookAt(e, t, up = [0, 1, 0]) {
  let zx = e[0] - t[0], zy = e[1] - t[1], zz = e[2] - t[2]; let l = Math.hypot(zx, zy, zz) || 1; zx /= l; zy /= l; zz /= l;
  let xx = up[1] * zz - up[2] * zy, xy = up[2] * zx - up[0] * zz, xz = up[0] * zy - up[1] * zx; l = Math.hypot(xx, xy, xz) || 1; xx /= l; xy /= l; xz /= l;
  const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
  return new Float32Array([xx, yx, zx, 0, xy, yy, zy, 0, xz, yz, zz, 0, -(xx * e[0] + xy * e[1] + xz * e[2]), -(yx * e[0] + yy * e[1] + yz * e[2]), -(zx * e[0] + zy * e[1] + zz * e[2]), 1]);
}
export function mul(a, b) {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; }
  return o;
}
// Flytta, vrid runt y (ry), luta framåt (rx) och skala (s, eller [sx, sy, sz]).
export function model(x = 0, y = 0, z = 0, ry = 0, s = 1, rx = 0) {
  const [sx, sy, sz] = Array.isArray(s) ? s : [s, s, s], cy = Math.cos(ry), sny = Math.sin(ry), cx = Math.cos(rx), snx = Math.sin(rx);
  // R = Ry · Rx
  return new Float32Array([cy * sx, 0, -sny * sx, 0, sny * snx * sy, cx * sy, cy * snx * sy, 0, sny * cx * sz, -snx * sz, cy * cx * sz, 0, x, y, z, 1]);
}
// En punkt i världen → skärmen (px) med vy·projektion vp. null om den är bakom kameran.
export function toScreen(vp, x, y, z, w, h) {
  const X = vp[0] * x + vp[4] * y + vp[8] * z + vp[12], Y = vp[1] * x + vp[5] * y + vp[9] * z + vp[13], W = vp[3] * x + vp[7] * y + vp[11] * z + vp[15];
  if (W <= 0.01) return null;
  return [(X / W * 0.5 + 0.5) * w, (0.5 - Y / W * 0.5) * h];
}

/* ---------- Modeller ---------- */
const hex = (c) => (typeof c === 'string' ? [parseInt(c.slice(1, 3), 16) / 255, parseInt(c.slice(3, 5), 16) / 255, parseInt(c.slice(5, 7), 16) / 255] : c);
// Bygger en modell av trianglar med en färg per yta. at() flyttar/vrider det som läggs till efteråt.
export class Mesh {
  constructor() { this.d = []; this.o = [0, 0, 0]; this.r = 0; this.mat = 0; }   // mat = textur (TEX), 0 = ingen
  at(x = 0, y = 0, z = 0, ry = 0) { this.o = [x, y, z]; this.r = ry; return this; }
  p([x, y, z]) { const c = Math.cos(this.r), s = Math.sin(this.r); return [x * c + z * s + this.o[0], y + this.o[1], -x * s + z * c + this.o[2]]; }
  tri(a, b, c, col, cb = col, cc = col) {
    a = this.p(a); b = this.p(b); c = this.p(c); col = hex(col); cb = hex(cb); cc = hex(cc);
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    [[a, col], [b, cb], [c, cc]].forEach(([v, k]) => this.d.push(v[0], v[1], v[2], nx, ny, nz, k[0], k[1], k[2], this.mat));
    return this;
  }
  // Fyrhörning; c2 = färg för c och d (övergång från a–b till c–d, t.ex. himlen).
  quad(a, b, c, d, col, c2 = col) { return this.tri(a, b, c, col, col, c2).tri(a, c, d, col, c2, c2); }
  // Låda med mitten av botten i (x, y, z). top = annan färg ovanpå. taper < 1 gör toppen smalare.
  box(x, y, z, w, h, d, col, top = col, taper = 1) {
    const a = w / 2, b = d / 2, ta = a * taper, tb = b * taper, Y = y + h;
    const p = [[x - a, y, z - b], [x + a, y, z - b], [x + a, y, z + b], [x - a, y, z + b], [x - ta, Y, z - tb], [x + ta, Y, z - tb], [x + ta, Y, z + tb], [x - ta, Y, z + tb]];
    this.quad(p[4], p[7], p[6], p[5], top);   // topp
    this.quad(p[3], p[2], p[6], p[7], col);   // fram (+z)
    this.quad(p[1], p[0], p[4], p[5], col);   // bak
    this.quad(p[2], p[1], p[5], p[6], col);   // höger
    this.quad(p[0], p[3], p[7], p[4], col);   // vänster
    this.quad(p[0], p[1], p[2], p[3], col);   // botten
    return this;
  }
  // Cylinder (n sidor) eller kon (r2 = 0) med botten i (x, y, z).
  cyl(x, y, z, r, h, col, n = 8, r2 = r, top = col) {
    for (let i = 0; i < n; i++) {
      const a0 = i / n * Math.PI * 2, a1 = (i + 1) / n * Math.PI * 2;
      const b0 = [x + Math.cos(a0) * r, y, z + Math.sin(a0) * r], b1 = [x + Math.cos(a1) * r, y, z + Math.sin(a1) * r];
      const t0 = [x + Math.cos(a0) * r2, y + h, z + Math.sin(a0) * r2], t1 = [x + Math.cos(a1) * r2, y + h, z + Math.sin(a1) * r2];
      if (r2 > 0) { this.quad(b0, t0, t1, b1, col); this.tri([x, y + h, z], t1, t0, top); } else this.tri(b0, t0, b1, col);
    }
    return this;
  }
  // Platt skiva på marken (för skuggor och ringar), ri > 0 ger en ring.
  disc(x, y, z, r, col, n = 12, ri = 0) {
    for (let i = 0; i < n; i++) {
      const a0 = i / n * Math.PI * 2, a1 = (i + 1) / n * Math.PI * 2;
      const o0 = [x + Math.cos(a0) * r, y, z + Math.sin(a0) * r], o1 = [x + Math.cos(a1) * r, y, z + Math.sin(a1) * r];
      if (ri > 0) this.quad([x + Math.cos(a0) * ri, y, z + Math.sin(a0) * ri], [x + Math.cos(a1) * ri, y, z + Math.sin(a1) * ri], o1, o0, col);
      else this.tri([x, y, z], o1, o0, col);
    }
    return this;
  }
  // Med en viss textur: m.with(TEX.metal, () => m.box(…))
  with(mat, f) { const o = this.mat; this.mat = mat; f(this); this.mat = o; return this; }
  get count() { return this.d.length / 10; }
}
// En fyrkant i xy-planet (−0,5…0,5) som ritas mot kameran med R.sprite().
export function spriteMesh() { const m = new Mesh(); m.mat = SPRITE; return m.quad([-0.5, -0.5, 0], [0.5, -0.5, 0], [0.5, 0.5, 0], [-0.5, 0.5, 0], '#ffffff'); }

/* ---------- Texturer: en atlas 256 × 128 med rutor på 32 px, ritade i koden ---------- */
// Rad 1: ytor (gråskala runt 128 = färgen oförändrad). Rad 2: explosion i 8 bilder. Rad 3: rök i 8 bilder. Rad 4: blixt, gnista.
export const TEX = { dirt: 1, asphalt: 2, concrete: 3, metal: 4, facade: 5, brick: 6, hazard: 7, grate: 8 };
export const SPR = { boom: 8, smoke: 16, flash: 24, spark: 25 };
const SPRITE = 100, AW = 256, AH = 128, TS = 32;
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
export function makeAtlas(seed = 7) {
  const d = new Uint8Array(AW * AH * 4);
  let r = seed >>> 0 || 1; const rnd = () => { r ^= r << 13; r >>>= 0; r ^= r >> 17; r ^= r << 5; r >>>= 0; return r / 4294967296; };
  const hash = (x, y) => { let h = (x * 374761393 + y * 668265263) >>> 0; h = ((h ^ (h >>> 13)) * 1274126177) >>> 0; return (h >>> 8) / 16777216; };
  const put = (t, x, y, R, G = R, B = R, A = 255) => {
    if (x < 0 || y < 0 || x >= TS || y >= TS) return;
    const i = (((t >> 3) * TS + y) * AW + (t & 7) * TS + x) * 4; d[i] = R; d[i + 1] = G; d[i + 2] = B; d[i + 3] = A;
  };
  const cl = (v) => Math.max(0, Math.min(255, Math.round(v)));
  const each = (t, f) => { for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) put(t, x, y, cl(f(x, y))); };
  // ytorna (rutnummer = TEX − 1)
  each(0, (x, y) => 120 + (hash(x, y) - 0.5) * 50 + (hash(x >> 2, y >> 2) - 0.5) * 30);                       // jord
  each(1, (x, y) => 128 + (hash(x, y) - 0.5) * 26 + (hash(x * 7, y * 3) > 0.93 ? -30 : 0));                   // asfalt
  { let x = rnd() * TS, y = 0; while (y < TS) { put(1, x | 0, y | 0, 82); put(1, (x | 0) + 1, y | 0, 104); x += (rnd() - 0.5) * 3; y += 1; } }   // spricka
  each(2, (x, y) => (x % 16 === 0 || y % 16 === 0 ? 92 : x % 16 === 1 || y % 16 === 1 ? 150 : 132 + (hash(x, y) - 0.5) * 14 + (hash(x >> 3, y >> 3) > 0.7 ? -14 : 0)));   // betong
  each(3, (x, y) => { const u = x % 16, v = y % 16; if (u === 15 || v === 15) return 78; if (u === 0 || v === 0) return 168; if ((u === 2 || u === 13) && (v === 2 || v === 13)) return 190; if ((u === 2 || u === 13) && (v === 3 || v === 14)) return 90; return 136 + (hash(x, y) - 0.5) * 10 + (hash(x, y >> 2) > 0.96 ? 30 : 0); });   // metallplåt
  each(4, (x, y) => { const u = x % 8, v = y % 8; if (u >= 1 && u <= 5 && v >= 2 && v <= 5) return 58 + hash(x >> 3, y >> 3) * 30; if (v === 6 && u >= 1 && u <= 5) return 160; return 124 + (hash(x, y) - 0.5) * 16; });   // fasad med fönster
  each(5, (x, y) => { const row = y >> 2, off = row % 2 ? 4 : 0, b = ((x + off) >> 3); if (y % 4 === 3 || (x + off) % 8 === 7) return 150; return 104 + hash(b, row) * 36 + (hash(x, y) - 0.5) * 12; });   // tegel
  each(6, (x, y) => (((x + y) >> 3) % 2 ? 196 : 58) + (hash(x, y) - 0.5) * 16);                                  // varningsränder
  each(7, (x, y) => (x % 4 === 0 || y % 4 === 0 ? 150 + (hash(x, y) - 0.5) * 14 : 46));                         // galler
  // explosionen: eldklot som växer, svalnar och spricker upp (rastrerade gränser som PS1)
  const FIRE = [[70, 26, 18], [190, 48, 18], [255, 128, 28], [255, 214, 72], [255, 250, 222]];
  for (let f = 0; f < 8; f++) {
    const p = f / 7, R0 = 5 + p * 10;
    for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) {
      const dx = x - 15.5, dy = y - 15.5, dd = Math.hypot(dx, dy), n = hash(x >> 1, y >> 1) * 0.5 + hash(x, y) * 0.5, edge = R0 * (0.75 + 0.45 * n);
      if (dd >= edge) continue;
      let heat = 1 - (dd / edge) * (0.45 + p * 0.5) - p * 0.75 + (BAYER[(y & 3) * 4 + (x & 3)] / 16 - 0.5) * 0.22;
      if (p > 0.45 && dd < edge * (p - 0.35) * 1.2) heat -= 0.5;   // hålet i mitten när det slocknar
      if (heat <= 0) continue;
      const c = FIRE[Math.min(4, Math.floor(heat * 5))];
      put(SPR.boom + f, x, y, c[0], c[1], c[2], cl(Math.min(1, heat * 2.2) * 255));
    }
  }
  // röken: tuss som växer och tunnas ut, ljusare upptill
  for (let f = 0; f < 8; f++) {
    const p = f / 7, R0 = 5 + p * 10;
    for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) {
      const dx = x - 15.5, dy = y - 15.5, dd = Math.hypot(dx, dy), n = hash((x >> 2) + f, y >> 2), edge = R0 * (0.7 + 0.5 * n);
      if (dd >= edge) continue;
      const a = (1 - p * 0.75) * (1 - dd / edge * 0.4);
      if (a < BAYER[(y & 3) * 4 + (x & 3)] / 16 * 0.9) continue;   // rastrerad kant i stället för mjuk
      const g = cl(150 - dy * 3 + (hash(x, y) - 0.5) * 30);
      put(SPR.smoke + f, x, y, g, g, g, cl(a * 255));
    }
  }
  // mynningsflamma (stjärna) och gnista
  for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) {
    const dx = Math.abs(x - 15.5), dy = Math.abs(y - 15.5), star = Math.max(0, 1 - Math.min(dx, dy) / 2.5) * Math.max(0, 1 - Math.max(dx, dy) / 15) + Math.max(0, 1 - Math.hypot(dx, dy) / 7);
    if (star > 0.15) put(SPR.flash, x, y, 255, cl(200 + star * 55), cl(120 + star * 120), cl(Math.min(1, star) * 255));
    const sp = 1 - Math.hypot(dx, dy) / 5; if (sp > 0) put(SPR.spark, x, y, 255, 255, cl(160 + sp * 95), cl(sp * 255));
  }
  return { w: AW, h: AH, data: d };
}

/* ---------- Ritaren ---------- */
// Texturkoordinaterna räknas från modellens egna koordinater (plant efter ytans riktning), så att inga uv behövs.
// Affin mappning: uv·w interpoleras och delas med w i pixeln – texturen följer skärmen, inte perspektivet (som PS1).
const VS = `attribute vec3 aP; attribute vec3 aN; attribute vec3 aC; attribute float aT;
uniform mat4 uVP; uniform mat4 uM; uniform vec2 uSnap; uniform vec3 uSun; uniform vec3 uEye; uniform vec2 uFog; uniform float uUnlit; uniform vec4 uTint; uniform float uTS; uniform float uFrame;
varying vec3 vC; varying float vF; varying vec3 vUV; varying float vT;
void main() {
  vec4 w = uM * vec4(aP, 1.0); vec4 p = uVP * w;
  p.xy = floor(p.xy / p.w * uSnap + 0.5) / uSnap * p.w;
  gl_Position = p;
  vec3 n = normalize((uM * vec4(aN, 0.0)).xyz);
  float l = mix(0.42 + 0.78 * max(dot(n, uSun), 0.0), 1.0, uUnlit);
  vC = mix(aC * l, uTint.rgb, uTint.a);
  vF = clamp((distance(w.xyz, uEye) - uFog.x) / (uFog.y - uFog.x), 0.0, 1.0);
  vec2 uv = vec2(0.0); vT = 0.0;
  if (aT > 99.5) { uv = vec2(aP.x + 0.5, 0.5 - aP.y); vT = uFrame + 1.0; }
  else if (aT > 0.5) {
    vec3 a = abs(aN); vT = aT;
    uv = (a.y > a.x && a.y > a.z ? aP.xz : a.x > a.z ? vec2(aP.z, -aP.y) : vec2(aP.x, -aP.y)) * uTS;
  }
  vUV = vec3(uv * p.w, p.w);
}`;
const FS = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec3 vC; varying float vF; varying vec3 vUV; varying float vT; uniform vec3 uFogC; uniform float uA; uniform float uAdd; uniform float uSpr; uniform sampler2D uTex;
void main() {
  vec3 c = vC; float a = uA;
  if (vT > 0.5) {
    float t = floor(vT + 0.5) - 1.0;
    vec2 f = clamp(fract(vUV.xy / vUV.z), 0.5 / 32.0, 31.5 / 32.0);
    vec4 tx = texture2D(uTex, (vec2(mod(t, 8.0), floor(t / 8.0)) + f) / vec2(8.0, 4.0));
    if (uSpr > 0.5) { c = vC * tx.rgb; a *= tx.a; if (a < 0.04) discard; } else c = vC * tx.rgb * 2.0;
  }
  c = uAdd > 0.5 ? c * (1.0 - vF) : mix(c, uFogC, vF);
  vec2 q = mod(floor(gl_FragCoord.xy), 2.0);
  float d = (q.x * 2.0 + q.y * 3.0 - mod(q.x + q.y, 2.0) * 2.0) / 4.0 - 0.375;
  gl_FragColor = vec4(floor(c * 31.0 + d + 0.5) / 31.0, a);
}`;
export function createRenderer(canvas) {
  const gl = canvas.getContext('webgl', { antialias: false, alpha: false, depth: true, preserveDrawingBuffer: true, powerPreference: 'low-power' });
  if (!gl) return null;
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
  gl.useProgram(prog);
  const U = {}; for (const n of ['uVP', 'uM', 'uSnap', 'uSun', 'uEye', 'uFog', 'uUnlit', 'uTint', 'uFogC', 'uA', 'uTS', 'uFrame', 'uAdd', 'uSpr', 'uTex']) U[n] = gl.getUniformLocation(prog, n);
  const A = ['aP', 'aN', 'aC', 'aT'].map((n) => gl.getAttribLocation(prog, n));
  // texturatlasen: närmaste pixel, ingen mipmap (skarpa, stora pixlar på avstånd också)
  const atlas = makeAtlas(), tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, atlas.w, atlas.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, atlas.data);
  for (const [k, val] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, val);
  gl.uniform1i(U.uTex, 0);
  A.forEach((a) => gl.enableVertexAttribArray(a));
  gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK); gl.frontFace(gl.CCW);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  const sun = [0.45, 0.8, 0.4], sl = Math.hypot(...sun); gl.uniform3f(U.uSun, sun[0] / sl, sun[1] / sl, sun[2] / sl);
  let vp = null, bound = null, fogNow = [30, 70], camR = [1, 0, 0], camU = [0, 1, 0], camF = [0, 0, 1];
  const R = {
    gl, canvas,
    upload(mesh) {
      const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(mesh.d), gl.STATIC_DRAW);
      return { buf, n: mesh.count };
    },
    // Ny bild: storlek i pixlar, kamera {eye, tgt, fov}, dimmans färg och avstånd. Ger vy·projektion (för toScreen).
    frame(w, h, cam, fogC = [0.1, 0.09, 0.2], fog = [30, 70]) {
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      gl.viewport(0, 0, w, h); gl.clearColor(fogC[0], fogC[1], fogC[2], 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      const view = lookAt(cam.eye, cam.tgt); vp = mul(perspective(cam.fov || 0.9, w / h, 2, 320), view);
      camR = [view[0], view[4], view[8]]; camU = [view[1], view[5], view[9]]; camF = [view[2], view[6], view[10]];   // kamerans axlar (för sprites)
      gl.uniformMatrix4fv(U.uVP, false, vp); gl.uniform2f(U.uSnap, w / 2, h / 2); gl.uniform3f(U.uEye, ...cam.eye);
      fogNow = fog; gl.uniform2f(U.uFog, fog[0], fog[1]); gl.uniform3f(U.uFogC, ...fogC);
      return vp;
    },
    // Rita en uppladdad modell. o: {tint: [r,g,b,a], unlit, alpha, add (ljus som lyser upp), nofog (himlen)}
    draw(m, M, o = {}) {
      if (bound !== m.buf) {
        gl.bindBuffer(gl.ARRAY_BUFFER, m.buf); bound = m.buf;
        gl.vertexAttribPointer(A[0], 3, gl.FLOAT, false, 40, 0); gl.vertexAttribPointer(A[1], 3, gl.FLOAT, false, 40, 12); gl.vertexAttribPointer(A[2], 3, gl.FLOAT, false, 40, 24); gl.vertexAttribPointer(A[3], 1, gl.FLOAT, false, 40, 36);
      }
      gl.uniformMatrix4fv(U.uM, false, M);
      const t = o.tint || [0, 0, 0, 0]; gl.uniform4f(U.uTint, t[0], t[1], t[2], t[3]);
      gl.uniform1f(U.uUnlit, o.unlit ? 1 : 0); gl.uniform1f(U.uTS, o.ts || 1 / 3); gl.uniform1f(U.uFrame, o.frame || 0); gl.uniform1f(U.uAdd, o.add ? 1 : 0); gl.uniform1f(U.uSpr, o.frame != null ? 1 : 0);
      const a = o.alpha == null ? 1 : o.alpha; gl.uniform1f(U.uA, a);
      if (a < 1 || o.add || o.frame != null) { gl.enable(gl.BLEND); gl.depthMask(false); if (o.add) gl.blendFunc(gl.SRC_ALPHA, gl.ONE); }
      if (o.nofog) gl.uniform2f(U.uFog, 1e5, 2e5);
      gl.drawArrays(gl.TRIANGLES, 0, m.n);
      if (o.nofog) gl.uniform2f(U.uFog, fogNow[0], fogNow[1]);
      if (a < 1 || o.add || o.frame != null) { gl.disable(gl.BLEND); gl.depthMask(true); if (o.add) gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); }
    },
    // En sprite (spriteMesh) mot kameran i (x, y, z), storlek s, bild frame i atlasen (SPR). o som draw.
    sprite(m, x, y, z, s, frame, o = {}) {
      const M = new Float32Array([camR[0] * s, camR[1] * s, camR[2] * s, 0, camU[0] * s, camU[1] * s, camU[2] * s, 0, camF[0], camF[1], camF[2], 0, x, y, z, 1]);
      R.draw(m, M, { unlit: true, ...o, frame });
    },
  };
  return R;
}
