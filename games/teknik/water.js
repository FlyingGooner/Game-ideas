// games/teknik/water.js – vattenytan i Revet (0.3.34, användarens water_surface.vert/.frag, instruktion 04).
// Ett rutnät runt kameran med fyra Gerstnervågor och fin krusning. Sett underifrån: Snells fönster – inom ca 48,6°
// från lodlinjen syns himlen och solskivan genom ytan (brytning 1,333), utanför speglas djupet (total inre reflektion).
// Ovanifrån: Fresnelspegling av himlen och solglitter. Kräver WebGL 2 (motorns ext-krok); annars ritar Revet sin enkla yta.

const VS = `#version 300 es
precision highp float;
layout(location = 0) in vec2 aG;
uniform mat4 uVP; uniform vec3 uO; uniform float uT;
out vec3 vW; out vec3 vN;
vec3 gw(vec2 dir, float st, float wl, vec3 p, inout vec3 T, inout vec3 B) {
  float k = 6.2831853 / wl, c = sqrt(9.8 / k); vec2 d = normalize(dir); float f = k * (dot(d, p.xz) - c * uT), a = st / k;
  T += vec3(-d.x * d.x * st * sin(f), d.x * st * cos(f), -d.x * d.y * st * sin(f));
  B += vec3(-d.x * d.y * st * sin(f), d.y * st * cos(f), -d.y * d.y * st * sin(f));
  return vec3(d.x * a * cos(f), a * sin(f), d.y * a * cos(f));
}
void main() {
  vec3 p = vec3(aG.x + uO.x, uO.y, aG.y + uO.z), T = vec3(1.0, 0.0, 0.0), B = vec3(0.0, 0.0, 1.0), d = vec3(0.0);
  d += gw(vec2(1.0, 0.35), 0.14, 9.0, p, T, B); d += gw(vec2(0.4, 0.9), 0.11, 5.2, p, T, B);
  d += gw(vec2(-0.7, 0.6), 0.08, 2.8, p, T, B); d += gw(vec2(0.2, -0.8), 0.05, 1.5, p, T, B);
  vW = p + d; vN = normalize(cross(B, T));
  gl_Position = uVP * vec4(vW, 1.0);
}`;
const FS = `#version 300 es
precision highp float;
in vec3 vW; in vec3 vN; out vec4 o;
uniform vec3 uEye; uniform vec3 uSun; uniform vec3 uSunC; uniform vec3 uZen; uniform vec3 uHor; uniform vec3 uFogC; uniform float uDens; uniform float uT; uniform float uG8;
vec3 micro(vec2 q, float t) { float r1 = sin(q.x * 3.7 + t * 2.1) * cos(q.y * 4.1 - t * 1.7), r2 = sin(q.x * 7.3 - t * 2.8 + q.y * 6.2); return vec3((r1 + r2) * 0.06, 1.0, (r1 - r2) * 0.06); }
void main() {
  vec3 V = normalize(uEye - vW), L = normalize(uSun), m = micro(vW.xz, uT), N = normalize(vN + vec3(m.x, 0.0, m.z) * 0.55);
  vec3 c; float a = 0.92;
  if (uEye.y < vW.y) {   // underifrån
    vec3 Nd = -N; float ct = max(dot(Nd, V), 0.0), edge = smoothstep(0.58, 0.72, ct);
    vec3 rd = refract(-V, Nd, 1.333); rd = dot(rd, rd) > 0.0 ? normalize(rd) : vec3(0.0, 1.0, 0.0);
    vec3 sky = mix(uHor, uZen, clamp(rd.y * 0.8 + 0.2, 0.0, 1.0));
    float sd = max(dot(rd, L), 0.0), spot = pow(sd, 180.0), halo = pow(sd, 16.0) * 0.35;
    vec3 win = sky + uSunC * (spot * 3.0 + halo), tir = uFogC * 1.35 + vec3(0.02, 0.08, 0.12) * (1.0 - ct);
    c = mix(tir, win, edge); a = mix(0.95, 0.82, edge);
  } else {   // ovanifrån
    float NV = max(dot(N, V), 0.0), fr = 0.02 + 0.98 * pow(1.0 - NV, 5.0); vec3 Rf = reflect(-V, N), H = normalize(V + L);
    c = mix(uFogC * 1.4, mix(uHor, uZen, clamp(Rf.y, 0.0, 1.0)), fr) + uSunC * pow(max(dot(N, H), 0.0), 260.0) * 2.8; a = mix(0.65, 0.98, fr);
  }
  float f = 1.0 - exp(-distance(uEye, vW) * uDens * 0.75); c = mix(c, uFogC, clamp(f, 0.0, 1.0));
  o = vec4(c, a);
}`;

// Skapa ytan (n × n rutor över size meter). Ger null utan WebGL 2.
export function waterSurface(R, n = 128, size = 120) {
  const X = R.ext; if (!X || !X.webgl2) return null;
  const gl = X.gl, p = X.link(VS, FS), U = {};
  for (const k of ['uVP', 'uO', 'uT', 'uEye', 'uSun', 'uSunC', 'uZen', 'uHor', 'uFogC', 'uDens', 'uG8']) U[k] = gl.getUniformLocation(p, k);
  const v = new Float32Array((n + 1) * (n + 1) * 2), s = size / n; let q = 0;
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { v[q++] = -size / 2 + i * s; v[q++] = -size / 2 + j * s; }
  const idx = new Uint32Array(n * n * 6); q = 0;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1; idx.set([a, c, b, b, c, d], q); q += 6; }
  const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
  const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  for (let k = 1; k < 10; k++) gl.disableVertexAttribArray(k);
  const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
  gl.bindVertexArray(null); X.restore();
  return { gl, p, U, vao, n: idx.length, step: s * 4 };
}

// Rita ytan på höjden y. o: { t, sun: [x, y, z], sunC, zen, hor (himlens färger), dens (dimmans täthet) }.
export function drawWater(R, W, y, o) {
  const { gl, p, U } = W, S = R.ext.state(); if (!S.vp) return;
  gl.useProgram(p); gl.uniformMatrix4fv(U.uVP, false, S.vp);
  const ox = Math.round(S.eye[0] / W.step) * W.step, oz = Math.round(S.eye[2] / W.step) * W.step;   // följer kameran i hela steg (vågorna står still i världen)
  gl.uniform3f(U.uO, ox, y, oz); gl.uniform1f(U.uT, o.t); gl.uniform3f(U.uEye, ...S.eye); gl.uniform3f(U.uSun, ...o.sun); gl.uniform3f(U.uSunC, ...o.sunC);
  gl.uniform3f(U.uZen, ...o.zen); gl.uniform3f(U.uHor, ...o.hor); gl.uniform3f(U.uFogC, ...S.fogC); gl.uniform1f(U.uDens, o.dens); gl.uniform1f(U.uG8, S.g8 ? 1 : 0);
  gl.disable(gl.CULL_FACE); gl.enable(gl.BLEND); gl.depthMask(false);
  gl.bindVertexArray(W.vao); gl.drawElements(gl.TRIANGLES, W.n, gl.UNSIGNED_INT, 0); gl.bindVertexArray(null);
  R.ext.restore();
}
