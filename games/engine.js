// games/engine.js – den gemensamma 3D-motorn för alla spel (WebGL 1, inga bibliotek). PS1-stil: plana ytor med enkelt
// solljus, dimma, hörn som "darrar" (avrundas till skärmens låga upplösning), 15-bitars färger med rastrering.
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
  constructor() { this.d = []; this.o = [0, 0, 0]; this.r = 0; }
  at(x = 0, y = 0, z = 0, ry = 0) { this.o = [x, y, z]; this.r = ry; return this; }
  p([x, y, z]) { const c = Math.cos(this.r), s = Math.sin(this.r); return [x * c + z * s + this.o[0], y + this.o[1], -x * s + z * c + this.o[2]]; }
  tri(a, b, c, col, cb = col, cc = col) {
    a = this.p(a); b = this.p(b); c = this.p(c); col = hex(col); cb = hex(cb); cc = hex(cc);
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    [[a, col], [b, cb], [c, cc]].forEach(([v, k]) => this.d.push(v[0], v[1], v[2], nx, ny, nz, k[0], k[1], k[2]));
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
  get count() { return this.d.length / 9; }
}

/* ---------- Ritaren ---------- */
const VS = `attribute vec3 aP; attribute vec3 aN; attribute vec3 aC;
uniform mat4 uVP; uniform mat4 uM; uniform vec2 uSnap; uniform vec3 uSun; uniform vec3 uEye; uniform vec2 uFog; uniform float uUnlit; uniform vec4 uTint;
varying vec3 vC; varying float vF;
void main() {
  vec4 w = uM * vec4(aP, 1.0); vec4 p = uVP * w;
  p.xy = floor(p.xy / p.w * uSnap + 0.5) / uSnap * p.w;
  gl_Position = p;
  vec3 n = normalize((uM * vec4(aN, 0.0)).xyz);
  float l = mix(0.42 + 0.78 * max(dot(n, uSun), 0.0), 1.0, uUnlit);
  vC = mix(aC * l, uTint.rgb, uTint.a);
  vF = clamp((distance(w.xyz, uEye) - uFog.x) / (uFog.y - uFog.x), 0.0, 1.0);
}`;
const FS = `precision mediump float; varying vec3 vC; varying float vF; uniform vec3 uFogC; uniform float uA;
void main() {
  vec3 c = mix(vC, uFogC, vF);
  vec2 q = mod(floor(gl_FragCoord.xy), 2.0);
  float d = (q.x * 2.0 + q.y * 3.0 - mod(q.x + q.y, 2.0) * 2.0) / 4.0 - 0.375;
  gl_FragColor = vec4(floor(c * 31.0 + d + 0.5) / 31.0, uA);
}`;
export function createRenderer(canvas) {
  const gl = canvas.getContext('webgl', { antialias: false, alpha: false, depth: true, preserveDrawingBuffer: true, powerPreference: 'low-power' });
  if (!gl) return null;
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
  gl.useProgram(prog);
  const U = {}; for (const n of ['uVP', 'uM', 'uSnap', 'uSun', 'uEye', 'uFog', 'uUnlit', 'uTint', 'uFogC', 'uA']) U[n] = gl.getUniformLocation(prog, n);
  const A = ['aP', 'aN', 'aC'].map((n) => gl.getAttribLocation(prog, n));
  A.forEach((a) => gl.enableVertexAttribArray(a));
  gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK); gl.frontFace(gl.CCW);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  const sun = [0.45, 0.8, 0.4], sl = Math.hypot(...sun); gl.uniform3f(U.uSun, sun[0] / sl, sun[1] / sl, sun[2] / sl);
  let vp = null, bound = null, fogNow = [30, 70];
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
      vp = mul(perspective(cam.fov || 0.9, w / h, 2, 260), lookAt(cam.eye, cam.tgt));
      gl.uniformMatrix4fv(U.uVP, false, vp); gl.uniform2f(U.uSnap, w / 2, h / 2); gl.uniform3f(U.uEye, ...cam.eye);
      fogNow = fog; gl.uniform2f(U.uFog, fog[0], fog[1]); gl.uniform3f(U.uFogC, ...fogC);
      return vp;
    },
    // Rita en uppladdad modell. o: {tint: [r,g,b,a], unlit, alpha, add (ljus som lyser upp), nofog (himlen)}
    draw(m, M, o = {}) {
      if (bound !== m.buf) {
        gl.bindBuffer(gl.ARRAY_BUFFER, m.buf); bound = m.buf;
        gl.vertexAttribPointer(A[0], 3, gl.FLOAT, false, 36, 0); gl.vertexAttribPointer(A[1], 3, gl.FLOAT, false, 36, 12); gl.vertexAttribPointer(A[2], 3, gl.FLOAT, false, 36, 24);
      }
      gl.uniformMatrix4fv(U.uM, false, M);
      const t = o.tint || [0, 0, 0, 0]; gl.uniform4f(U.uTint, t[0], t[1], t[2], t[3]);
      gl.uniform1f(U.uUnlit, o.unlit ? 1 : 0);
      const a = o.alpha == null ? 1 : o.alpha; gl.uniform1f(U.uA, a);
      if (a < 1 || o.add) { gl.enable(gl.BLEND); gl.depthMask(false); if (o.add) gl.blendFunc(gl.SRC_ALPHA, gl.ONE); }
      if (o.nofog) gl.uniform2f(U.uFog, 1e5, 2e5);
      gl.drawArrays(gl.TRIANGLES, 0, m.n);
      if (o.nofog) gl.uniform2f(U.uFog, fogNow[0], fogNow[1]);
      if (a < 1 || o.add) { gl.disable(gl.BLEND); gl.depthMask(true); if (o.add) gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); }
    },
  };
  return R;
}
