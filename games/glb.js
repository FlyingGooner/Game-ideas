// games/glb.js – inläsare och ritare för 3D-modeller i glTF 2.0 binär (.glb) (0.3.34, användarens specifikation
// "Implementera en högpresterande GLB-inläsare"). Modellerna är användarens egna; de ligger i appen som moduler
// (models/*.js, base64, gjorda med tools/glb2js.mjs) eftersom appen inte får hämta något (connect-src 'none').
// - parseGLB(buf): ren tolkning utan WebGL (testas i Node): JSON- och BIN-chunk, accessors, bufferViews, meshes,
//   primitives (POSITION, NORMAL, TANGENT, TEXCOORD_0, COLOR_0, index), material (PBR metallic-roughness: baseColor,
//   metallicRoughness, normal med normalScale, occlusion, emissive, alphaMode OPAQUE/MASK/BLEND, unlit), inbäddade
//   bilder och nodträdet. Allt bakas till modellens egna koordinater: centrerad, längsta axeln normerad till 1 och
//   vriden så att framåt är +Z (opts.yaw/opts.pitch rättar en modell som tittar åt annat håll). opts.pivot 'base':
//   foten på y = 0 (koraller, anemoner).
// - Ingen Draco- eller KTX2-avkodning (det kräver externa bibliotek); exportera okomprimerad GLB med PNG/JPEG.
// - glbModel(R, källa, opts): laddar upp till grafikkortet (kräver WebGL 2): en VAO per del, texturer när bilderna är
//   avkodade (vitt under tiden), avgränsning (AABB och sfär).
// - glbEntity([[modell, avstånd], …]): flera modeller (LOD) för samma sak, växlas efter avstånd till kameran.
// - glbDraw(R, entitet, instanser, o): ritar alla instanser med en ritning per del och LOD (drawElementsInstanced).
//   Instans = { m: matris (Float32Array 16), d: vec4 }. Instanser utanför synfältet sorteras bort (sfär mot synpyramiden).
//   o.swim { freq, amp, wave }: fisk (d = fas, fart, utslag, art) – S-kurva längs Z, huvudet stilla, stjärten slår.
//   o.coral { cur: [x, z], tip: [r, g, b, styrka] }: korall/anemon (d = fas, vaj (0 = stenkorall), takt, färgvariation).
//   o.sss [r, g, b, styrka] ljus genom fenorna, o.roughMin, o.water (ljusabsorption under vatten), o.t tiden.
//   Ljuset följer motorn: sol, omgivning, kaustik, dimma.

const CT = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const NC = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT2: 4, MAT3: 9, MAT4: 16 };
const NORM = { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 };
export const MAX_BYTES = 12 * 1024 * 1024;

export function b64ToBuf(s) {
  if (typeof atob === 'function') { const bin = atob(s), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u.buffer; }
  const b = Buffer.from(s, 'base64'); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
}

// 4×4-matriser i kolumnordning (som glTF och WebGL)
const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; };
const ident = () => { const m = new Float32Array(16); m[0] = m[5] = m[10] = m[15] = 1; return m; };
function trs(n) {
  if (n.matrix) return new Float32Array(n.matrix);
  const [x, y, z, w] = n.rotation || [0, 0, 0, 1], [sx, sy, sz] = n.scale || [1, 1, 1], [tx, ty, tz] = n.translation || [0, 0, 0];
  return new Float32Array([(1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0, 2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0, 2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0, tx, ty, tz, 1]);
}
const xf = (m, x, y, z, w) => [m[0] * x + m[4] * y + m[8] * z + m[12] * w, m[1] * x + m[5] * y + m[9] * z + m[13] * w, m[2] * x + m[6] * y + m[10] * z + m[14] * w];

// Läs en accessor som Float32Array (normerade heltal skalas till 0–1 / −1–1) eller som index (Uint16/Uint32).
function accessor(g, bin, i, asIndex) {
  const a = g.accessors[i]; if (!a) throw new Error('accessor saknas');
  if (a.sparse) throw new Error('glesa accessors stöds inte');
  const T = CT[a.componentType], nc = NC[a.type]; if (!T || !nc) throw new Error('okänd accessortyp');
  const out = asIndex ? (a.componentType === 5125 ? new Uint32Array(a.count) : new Uint16Array(a.count)) : new Float32Array(a.count * nc);
  if (a.bufferView == null) return out;
  const v = g.bufferViews[a.bufferView], es = T.BYTES_PER_ELEMENT, stride = v.byteStride || es * nc, off = (v.byteOffset || 0) + (a.byteOffset || 0);
  if (off + stride * (a.count - 1) + es * nc > bin.byteLength) throw new Error('accessor utanför bufferten');
  const dv = new DataView(bin.buffer, bin.byteOffset), rd = { 5120: 'getInt8', 5121: 'getUint8', 5122: 'getInt16', 5123: 'getUint16', 5125: 'getUint32', 5126: 'getFloat32' }[a.componentType];
  const k = !asIndex && a.normalized ? 1 / NORM[a.componentType] : 1;
  for (let e = 0; e < a.count; e++) for (let c = 0; c < nc; c++) { const val = dv[rd](off + e * stride + c * es, true); out[e * nc + c] = a.normalized && !asIndex ? Math.max(-1, val * k) : val; }
  return out;
}

export function parseGLB(buf, opts = {}) {
  const u8 = new Uint8Array(buf), dv = new DataView(buf);
  if (u8.byteLength < 20 || dv.getUint32(0, true) !== 0x46546c67) throw new Error('inte en GLB-fil');
  if (dv.getUint32(4, true) !== 2) throw new Error('bara glTF 2.0');
  if (u8.byteLength > MAX_BYTES) throw new Error('för stor modell');
  let p = 12, json = null, bin = new Uint8Array(0);
  while (p + 8 <= u8.byteLength) {
    const len = dv.getUint32(p, true), type = dv.getUint32(p + 4, true), body = u8.subarray(p + 8, p + 8 + len);
    if (type === 0x4e4f534a) json = JSON.parse(new TextDecoder().decode(body)); else if (type === 0x004e4942) bin = body;
    p += 8 + len;
  }
  if (!json) throw new Error('JSON-chunk saknas');
  const g = json; g.accessors = g.accessors || []; g.bufferViews = g.bufferViews || [];
  if ((g.extensionsRequired || []).some((e) => e !== 'KHR_materials_unlit' && e !== 'KHR_texture_transform')) throw new Error('modellen kräver ' + g.extensionsRequired.join(', ') + ' (exportera utan Draco/KTX2)');
  // material
  const tex = (t) => (t && g.textures && g.textures[t.index] ? g.textures[t.index].source : null);
  const materials = (g.materials || []).map((m) => { const pb = m.pbrMetallicRoughness || {}; return {
    base: pb.baseColorFactor || [1, 1, 1, 1], baseTex: tex(pb.baseColorTexture), metal: pb.metallicFactor ?? 1, rough: pb.roughnessFactor ?? 1, mrTex: tex(pb.metallicRoughnessTexture),
    normTex: tex(m.normalTexture), normScale: m.normalTexture ? m.normalTexture.scale ?? 1 : 1, occTex: tex(m.occlusionTexture), occK: m.occlusionTexture ? m.occlusionTexture.strength ?? 1 : 1,
    emis: m.emissiveFactor || [0, 0, 0], emisTex: tex(m.emissiveTexture), alpha: m.alphaMode || 'OPAQUE', cutoff: m.alphaCutoff ?? 0.5, two: !!m.doubleSided,
    unlit: !!(m.extensions && m.extensions.KHR_materials_unlit) }; });
  const images = (g.images || []).map((im) => { if (im.bufferView == null) return null; const v = g.bufferViews[im.bufferView]; return { mime: im.mimeType || 'image/png', bytes: bin.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength) }; });
  // nodträdet: varje mesh-nod med sin världsmatris
  const prims = [], scene = g.scenes ? g.scenes[g.scene || 0] : { nodes: (g.nodes || []).map((_, i) => i) };
  const walk = (ni, parent) => {
    const n = g.nodes[ni], M = mul(parent, trs(n));
    if (n.mesh != null) for (const pr of g.meshes[n.mesh].primitives) {
      if ((pr.mode ?? 4) !== 4) continue;   // bara trianglar
      if (pr.extensions && pr.extensions.KHR_draco_mesh_compression) throw new Error('Draco-komprimering stöds inte');
      const at = pr.attributes, pos = accessor(g, bin, at.POSITION), cnt = pos.length / 3;
      const nor = at.NORMAL != null ? accessor(g, bin, at.NORMAL) : null, uv = at.TEXCOORD_0 != null ? accessor(g, bin, at.TEXCOORD_0) : null;
      let col = at.COLOR_0 != null ? accessor(g, bin, at.COLOR_0) : null; if (col && g.accessors[at.COLOR_0].type === 'VEC3') { const c4 = new Float32Array(cnt * 4); for (let i = 0; i < cnt; i++) { c4.set(col.subarray(i * 3, i * 3 + 3), i * 4); c4[i * 4 + 3] = 1; } col = c4; }
      const tan = at.TANGENT != null ? accessor(g, bin, at.TANGENT) : null, idx = pr.indices != null ? accessor(g, bin, pr.indices, true) : null;
      // bakade positioner och normaler (normalmatris = invers transponat; här räcker matrisen och normering för likformig skala)
      for (let i = 0; i < cnt; i++) { const q = xf(M, pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2], 1); pos.set(q, i * 3); if (nor) { const nn = xf(M, nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2], 0), l = Math.hypot(...nn) || 1; nor.set([nn[0] / l, nn[1] / l, nn[2] / l], i * 3); } if (tan) { const tt = xf(M, tan[i * 4], tan[i * 4 + 1], tan[i * 4 + 2], 0), l = Math.hypot(...tt) || 1; tan.set([tt[0] / l, tt[1] / l, tt[2] / l], i * 4); } }
      prims.push({ pos, nor, uv, col, tan, idx, mat: pr.material ?? -1 });
    }
    for (const c of n.children || []) walk(c, M);
  };
  for (const ni of scene.nodes || []) walk(ni, ident());
  if (!prims.length) throw new Error('modellen har inga trianglar');
  // normera: rätta riktningen (yaw/pitch i radianer), centrera, längsta axeln = 1
  const cy = Math.cos(opts.yaw || 0), sy = Math.sin(opts.yaw || 0), cp = Math.cos(opts.pitch || 0), sp = Math.sin(opts.pitch || 0);
  const fix = (x, y, z) => { const x1 = x * cy + z * sy, z1 = -x * sy + z * cy; return [x1, y * cp - z1 * sp, y * sp + z1 * cp]; };
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const pr of prims) for (let i = 0; i < pr.pos.length; i += 3) { const q = fix(pr.pos[i], pr.pos[i + 1], pr.pos[i + 2]); pr.pos.set(q, i); for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], q[k]); hi[k] = Math.max(hi[k], q[k]); } if (pr.nor) pr.nor.set(fix(pr.nor[i], pr.nor[i + 1], pr.nor[i + 2]), i); }
  const c = [(lo[0] + hi[0]) / 2, opts.pivot === 'base' ? lo[1] : (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2], size = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) || 1, k = opts.keepScale ? 1 : 1 / size;
  let rad = 0;
  for (const pr of prims) { for (let i = 0; i < pr.pos.length; i += 3) { for (let j = 0; j < 3; j++) pr.pos[i + j] = (pr.pos[i + j] - c[j]) * k; rad = Math.max(rad, Math.hypot(pr.pos[i], pr.pos[i + 1], pr.pos[i + 2])); } if (pr.tan) for (let i = 0; i < pr.tan.length; i += 4) pr.tan.set(fix(pr.tan[i], pr.tan[i + 1], pr.tan[i + 2]), i); if (!pr.nor) pr.nor = flatNormals(pr.pos, pr.idx); }
  const box = { min: lo.map((v, j) => (v - c[j]) * k), max: hi.map((v, j) => (v - c[j]) * k) };
  const tris = prims.reduce((s, pr) => s + (pr.idx ? pr.idx.length : pr.pos.length / 3) / 3, 0);
  return { prims, materials, images, box, radius: rad, tris };
}
function flatNormals(pos, idx) {
  const n = new Float32Array(pos.length), N = idx ? idx.length : pos.length / 3;
  for (let t = 0; t < N; t += 3) { const ia = idx ? idx[t] : t, ib = idx ? idx[t + 1] : t + 1, ic = idx ? idx[t + 2] : t + 2, A = [pos[ia * 3], pos[ia * 3 + 1], pos[ia * 3 + 2]], B = [pos[ib * 3], pos[ib * 3 + 1], pos[ib * 3 + 2]], C = [pos[ic * 3], pos[ic * 3 + 1], pos[ic * 3 + 2]]; const u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], v = [C[0] - A[0], C[1] - A[1], C[2] - A[2]], cr = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; for (const i of [ia, ib, ic]) for (let j = 0; j < 3; j++) n[i * 3 + j] += cr[j]; }
  for (let i = 0; i < n.length; i += 3) { const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1; n[i] /= l; n[i + 1] /= l; n[i + 2] /= l; }
  return n;
}

/* ---------- grafikkortet (WebGL 2) ---------- */
const VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aP; layout(location = 1) in vec3 aN; layout(location = 2) in vec2 aUV; layout(location = 3) in vec4 aC; layout(location = 4) in vec4 aTan;
layout(location = 5) in vec4 iM0; layout(location = 6) in vec4 iM1; layout(location = 7) in vec4 iM2; layout(location = 8) in vec4 iM3; layout(location = 9) in vec4 iD;
uniform mat4 uVP; uniform float uT; uniform float uMode;   // 0 stilla, 1 fisk, 2 korall/anemon
uniform vec3 uSwim; uniform vec2 uZB;                      // fisk: frekvens, utslag, våglängd; modellens z min (stjärt) och max (huvud)
uniform vec2 uCur; uniform float uMaxH;                    // korall: strömmens riktning (xz), modellens höjd
out vec3 vW; out vec3 vN; out vec2 vUV; out vec4 vC; out vec4 vTan; out float vTail; out float vH; out float vTint;
void main() {
  vec3 p = aP, n = aN; vTail = 0.0; vH = 0.0; vTint = iD.w;
  if (uMode > 0.5 && uMode < 1.5) {   // fisk (iD: fas, fart, utslag, art): S-kurva i sidled, huvudet stilla, stjärten slår
    float tail = clamp((uZB.y - p.z) / max(uZB.y - uZB.x, 0.001), 0.0, 1.0), bend = pow(tail, 1.65);
    float ph = uT * max(iD.y, 0.25) * uSwim.x + tail * uSwim.z * 6.28318 + iD.x, amp = uSwim.y * iD.z;
    p.x += sin(ph) * amp * bend + cos(ph - 1.2) * amp * 0.12 * (1.0 - tail);
    n.x -= cos(ph) * amp * bend * uSwim.z * 3.0 * 0.45; n = normalize(n); vTail = tail;
  } else if (uMode > 1.5) {   // korall (iD: fas, vaj, takt, färg): stenkoraller står still, anemoner vajar med strömmen
    float h = clamp(p.y / max(uMaxH, 0.001), 0.0, 1.0), flex = h * h; vH = h;
    if (iD.y > 0.001) {
      float ph = uT * max(iD.z, 0.6) + iD.x, w1 = sin(ph + p.x * 2.5 + p.z * 2.5), w2 = cos(ph * 1.45 - p.y * 3.0) * 0.45;
      vec2 o = (uCur * w1 + vec2(-uCur.y, uCur.x) * w2) * iD.y * flex;
      p.x += o.x; p.z += o.y; p.y -= dot(o, o) * 0.35; n.x -= o.x * 1.5; n.z -= o.y * 1.5; n = normalize(n);
    }
  }
  mat4 M = mat4(iM0, iM1, iM2, iM3); vec4 w = M * vec4(p, 1.0);
  vW = w.xyz; vN = normalize(mat3(M) * n); vUV = aUV; vC = aC; vTan = vec4(normalize(mat3(M) * aTan.xyz), aTan.w);
  gl_Position = uVP * w;
}`;
const FS = `#version 300 es
precision highp float;
in vec3 vW; in vec3 vN; in vec2 vUV; in vec4 vC; in vec4 vTan; in float vTail; in float vH; in float vTint; out vec4 o;
uniform sampler2D uBase; uniform sampler2D uMR; uniform sampler2D uNorm; uniform sampler2D uOcc; uniform sampler2D uEmis;
uniform vec4 uBaseF; uniform vec2 uMRF; uniform vec3 uEmisF; uniform vec4 uFlags;   // normalskala, ocklusion, alfaläge (0/1/2), alfagräns
uniform float uUnlit; uniform float uHasTan; uniform float uMode; uniform float uRoughMin; uniform vec4 uSss; uniform vec4 uTip; uniform float uWater;
uniform vec3 uEye; uniform vec3 uSun; uniform float uSunI; uniform vec3 uAmb; uniform vec3 uFogC; uniform vec2 uFog; uniform vec2 uCaus; uniform float uG8;
float h2(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), f.x), mix(h2(i + vec2(0.0, 1.0)), h2(i + 1.0), f.x), f.y); }
void main() {
  vec4 base = uBaseF * texture(uBase, vUV) * vC;
  if (uFlags.z > 0.5 && uFlags.z < 1.5 && base.a < uFlags.w) discard;
  vec3 c = base.rgb;
  if (uMode > 1.5) c *= mix(vec3(1.0), vec3(0.92, 1.05, 1.08), vTint);   // korallerna: lite olika färg så att revet inte ser klonat ut
  if (uUnlit < 0.5) {
    vec3 n = normalize(vN), V = normalize(uEye - vW);
    if (!gl_FrontFacing) n = -n;
    vec3 tn = texture(uNorm, vUV).xyz * 2.0 - 1.0; tn.xy *= uFlags.x;
    if (uFlags.x > 0.0 && dot(tn, tn) > 0.01) {   // normalkarta: tangent från modellen eller härledd per pixel
      vec3 T, B;
      if (uHasTan > 0.5) { T = normalize(vTan.xyz - n * dot(n, vTan.xyz)); B = cross(n, T) * vTan.w; }
      else { vec3 dp1 = dFdx(vW), dp2 = dFdy(vW); vec2 du1 = dFdx(vUV), du2 = dFdy(vUV); vec3 a = cross(dp2, n), b = cross(n, dp1); T = a * du1.x + b * du2.x; B = a * du1.y + b * du2.y; float im = inversesqrt(max(dot(T, T), dot(B, B)) + 1e-12); T *= im; B *= im; }
      n = normalize(T * tn.x + B * tn.y + n * tn.z);
    }
    vec4 mr = texture(uMR, vUV); float rough = clamp(max(uMRF.y * mr.g, uRoughMin), 0.08, 1.0), metal = clamp(uMRF.x * mr.b, 0.0, 1.0), occ = mix(1.0, texture(uOcc, vUV).r, uFlags.y);
    if (uMode > 1.5) { rough = clamp(rough, 0.35, 0.95); occ *= mix(0.45, 1.0, smoothstep(0.0, 0.55, vH)); }   // korallpolyper är matta; mörkare nere vid foten
    vec3 L = uSun, H = normalize(L + V); float NL = max(dot(n, L), 0.0), NV = max(dot(n, V), 0.001), NH = max(dot(n, H), 0.0);
    vec3 F0 = mix(vec3(0.04), c, metal), F = F0 + (1.0 - F0) * pow(1.0 - max(dot(H, V), 0.0), 5.0);
    float a2 = rough * rough; a2 *= a2; float dd = NH * NH * (a2 - 1.0) + 1.0, D = a2 / (3.14159 * dd * dd), k = (rough + 1.0) * (rough + 1.0) / 8.0, G = NV / (NV * (1.0 - k) + k) * NL / (NL * (1.0 - k) + k);
    vec3 sunC = vec3(0.7, 0.62, 0.56) * uSunI * 1.25;
    if (uCaus.x > 0.0) { vec2 cp = vW.xz * 0.55 + vec2(vn(vW.xz * 0.35 + uCaus.y * 0.21), vn(vW.xz * 0.35 - uCaus.y * 0.17)) * 2.2; float cv = 1.0 - abs(vn(cp + uCaus.y * 0.3) * 2.0 - 1.0); sunC *= 1.0 + pow(cv, 7.0) * 2.0 * uCaus.x * smoothstep(-0.15, 0.85, n.y); }
    vec3 rv = reflect(-V, n), env = mix(uFogC * 0.35, mix(uFogC * 1.25, uFogC * 1.6 + vec3(0.02, 0.05, 0.12), smoothstep(0.05, 0.7, rv.y)), smoothstep(-0.25, 0.05, rv.y));
    vec3 Fe = F0 + (max(vec3(1.0 - rough), F0) - F0) * pow(1.0 - NV, 5.0);
    vec3 col = c * (1.0 - metal) * mix(uAmb * 0.85, uAmb * 1.4, n.y * 0.5 + 0.5) * occ + Fe * env * (1.0 - rough) * occ;
    col += ((1.0 - F) * (1.0 - metal) * c + D * G * F / (4.0 * NV * NL + 0.001)) * sunC * NL;
    float back = max(dot(-n, L), 0.0);
    col += uSss.rgb * pow(back, 2.5) * uSss.w * mix(0.5, 1.35, vTail) * (1.0 - metal) * uSunI;   // fenor och stjärt lyser igenom mot ljuset
    if (uMode > 1.5) col += uTip.rgb * (pow(back, 2.0) * 0.4 + pow(1.0 - NV, 3.0) * 0.35) * smoothstep(0.35, 1.0, vH) * uTip.w;   // korallens toppar: fluorescens
    col += uFogC * 1.4 * pow(1.0 - NV, 3.8) * 0.45;   // kantljus från vattnet runt om
    c = col;
  }
  c += uEmisF * texture(uEmis, vUV).rgb;
  float dist = distance(vW, uEye);
  if (uWater > 0.5) c *= mix(vec3(1.0), exp(-dist * vec3(0.14, 0.045, 0.022)), 0.5);   // under vatten: rött försvinner först (Beer-Lambert)
  float fz = clamp((dist - uFog.x) / (uFog.y - uFog.x), 0.0, 1.0); fz = fz * fz * (3.0 - 2.0 * fz);
  c = mix(c, uFogC, fz);
  o = vec4(c, uFlags.z > 1.5 ? base.a : (uG8 > 0.5 ? 0.0 : 1.0));
}`;
const UNI = ['uVP', 'uT', 'uMode', 'uSwim', 'uZB', 'uCur', 'uMaxH', 'uRoughMin', 'uSss', 'uTip', 'uWater', 'uBase', 'uMR', 'uNorm', 'uOcc', 'uEmis', 'uBaseF', 'uMRF', 'uEmisF', 'uFlags', 'uUnlit', 'uHasTan', 'uEye', 'uSun', 'uSunI', 'uAmb', 'uFogC', 'uFog', 'uCaus', 'uG8'];
const TU = 5;   // texturenheter 5–9 (motorn använder 0–4)

function gpu(R) {
  const X = R.ext; if (!X || !X.webgl2) return null;
  if (X.__glb) return X.__glb;
  const gl = X.gl, p = X.link(VS, FS), U = {}; for (const n of UNI) U[n] = gl.getUniformLocation(p, n);
  const px = (rgba) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(rgba)); return t; };
  gl.activeTexture(gl.TEXTURE0 + TU);
  const W = { white: px([255, 255, 255, 255]), flat: px([128, 128, 255, 255]), black: px([0, 0, 0, 255]) };
  X.restore();
  return (X.__glb = { gl, p, U, W });
}

// Ladda upp en modell. src: ArrayBuffer, base64-sträng eller färdig parseGLB-utdata. Ger null utan WebGL 2.
export function glbModel(R, src, opts = {}) {
  const G = gpu(R); if (!G) return null;
  const { gl } = G, P = src && src.prims ? src : parseGLB(typeof src === 'string' ? b64ToBuf(src) : src, opts);
  const texs = P.images.map(() => null);
  P.images.forEach((im, i) => {   // bilderna avkodas i bakgrunden; vit/platt textur tills de är klara
    if (!im || typeof createImageBitmap !== 'function') return;
    createImageBitmap(new Blob([im.bytes], { type: im.mime })).then((bmp) => {
      const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + TU); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bmp);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.generateMipmap(gl.TEXTURE_2D);
      gl.activeTexture(gl.TEXTURE0); texs[i] = t; if (bmp.close) bmp.close();
    }).catch((e) => { console.warn('GLB-bild', e && e.message); });   // trasig bild: vit textur
  });
  const inst = gl.createBuffer();
  const parts = P.prims.map((pr) => {
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    const defs = [];   // konstanta värden för attribut som saknas (sätts vid varje ritning: de hör inte till VAO:n)
    const attr = (loc, data, n, def) => { if (data) { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, n, gl.FLOAT, false, 0, 0); } else { gl.disableVertexAttribArray(loc); defs.push([loc, def]); } };
    attr(0, pr.pos, 3); attr(1, pr.nor, 3); attr(2, pr.uv, 2, [0, 0, 0, 0]); attr(3, pr.col, 4, [1, 1, 1, 1]); attr(4, pr.tan, 4, [1, 0, 0, 1]);
    gl.bindBuffer(gl.ARRAY_BUFFER, inst);
    for (let k = 0; k < 5; k++) { gl.enableVertexAttribArray(5 + k); gl.vertexAttribPointer(5 + k, 4, gl.FLOAT, false, 80, k * 16); gl.vertexAttribDivisor(5 + k, 1); }
    let n = pr.pos.length / 3, type = 0;
    if (pr.idx) { const b = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, pr.idx, gl.STATIC_DRAW); n = pr.idx.length; type = pr.idx instanceof Uint32Array ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT; }
    gl.bindVertexArray(null);
    return { vao, n, type, defs, mat: P.materials[pr.mat] || { base: [1, 1, 1, 1], metal: 0, rough: 0.6, emis: [0, 0, 0], alpha: 'OPAQUE', cutoff: 0.5, normScale: 1, occK: 1 }, hasTan: !!pr.tan };
  });
  R.ext.restore();
  return { parts, texs, inst, cap: 0, box: P.box, radius: P.radius, tris: P.tris };
}

// Flera modeller för samma sak (LOD): [[modell, upp till avstånd], …] från närmast; den sista gäller längst bort.
export const glbEntity = (lods) => ({ lods: lods.filter(([m]) => m) });

// Synpyramidens sex plan ur vy·projektion (kolumnordning).
function frustum(m) {
  const r = (i) => [m[i], m[4 + i], m[8 + i], m[12 + i]], R3 = r(3), out = [];
  for (const [i, s] of [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]]) { const a = r(i), pl = [R3[0] + s * a[0], R3[1] + s * a[1], R3[2] + s * a[2], R3[3] + s * a[3]], l = Math.hypot(pl[0], pl[1], pl[2]); out.push(pl.map((v) => v / l)); }
  return out;
}

// Rita instanserna. inst: [{ m, d }]; o: { t, swim: { freq, amp, wave } }. Ger antalet ritade instanser.
export function glbDraw(R, ent, inst, o = {}) {
  const G = gpu(R); if (!G || !ent || !ent.lods.length) return 0;
  const { gl, p, U, W } = G, S = R.ext.state(); if (!S.vp) return 0;
  const F = frustum(S.vp), groups = ent.lods.map(() => []);
  for (const it of inst) {
    const m = it.m, sc = Math.max(Math.hypot(m[0], m[1], m[2]), Math.hypot(m[4], m[5], m[6]), Math.hypot(m[8], m[9], m[10])), rr = (ent.lods[0][0].radius || 1) * sc * 1.2, x = m[12], y = m[13], z = m[14];
    if (F.some((pl) => pl[0] * x + pl[1] * y + pl[2] * z + pl[3] < -rr)) continue;   // utanför synfältet
    const d = Math.hypot(x - S.eye[0], y - S.eye[1], z - S.eye[2]); let li = ent.lods.findIndex(([, dist]) => d <= dist); if (li < 0) li = ent.lods.length - 1;
    groups[li].push(it);
  }
  gl.useProgram(p);
  const M0 = ent.lods[0][0], sw = o.swim, co = o.coral;
  gl.uniformMatrix4fv(U.uVP, false, S.vp); gl.uniform1f(U.uT, o.t || 0); gl.uniform1f(U.uMode, sw ? 1 : co ? 2 : 0);
  gl.uniform3f(U.uSwim, sw ? sw.freq : 0, sw ? sw.amp : 0, sw ? sw.wave : 0); gl.uniform2f(U.uZB, M0.box.min[2], M0.box.max[2]);
  const cur = (co && co.cur) || [1, 0.35], cl = Math.hypot(cur[0], cur[1]) || 1; gl.uniform2f(U.uCur, cur[0] / cl, cur[1] / cl); gl.uniform1f(U.uMaxH, M0.box.max[1] - M0.box.min[1]);
  gl.uniform1f(U.uRoughMin, o.roughMin || 0); gl.uniform4f(U.uSss, ...(o.sss || [1, 0.45, 0.25, 0.3])); gl.uniform4f(U.uTip, ...((co && co.tip) || [0, 0, 0, 0])); gl.uniform1f(U.uWater, o.water ? 1 : 0);
  gl.uniform3f(U.uEye, ...S.eye); gl.uniform3f(U.uSun, ...S.sun); gl.uniform1f(U.uSunI, S.sunI); gl.uniform3f(U.uAmb, ...S.amb); gl.uniform3f(U.uFogC, ...S.fogC); gl.uniform2f(U.uFog, S.fog[0], S.fog[1]); gl.uniform2f(U.uCaus, S.caus[0], S.caus[1]); gl.uniform1f(U.uG8, S.g8 ? 1 : 0);
  ['uBase', 'uMR', 'uNorm', 'uOcc', 'uEmis'].forEach((n, i) => gl.uniform1i(U[n], TU + i));
  let drawn = 0;
  const blend = [];
  ent.lods.forEach(([M], li) => {
    const list = groups[li]; if (!list.length) return;
    const data = new Float32Array(list.length * 20); list.forEach((it, i) => { data.set(it.m, i * 20); data.set(it.d || [0, 1, 1, 0], i * 20 + 16); });
    gl.bindBuffer(gl.ARRAY_BUFFER, M.inst); if (data.byteLength > M.cap) { gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW); M.cap = data.byteLength; } else gl.bufferSubData(gl.ARRAY_BUFFER, 0, data);
    for (const pt of M.parts) { if (pt.mat.alpha === 'BLEND') blend.push([M, pt, list.length]); else drawPart(G, M, pt, list.length); }
    drawn += list.length;
  });
  if (blend.length) { gl.enable(gl.BLEND); gl.depthMask(false); for (const [M, pt, n] of blend) { gl.bindBuffer(gl.ARRAY_BUFFER, M.inst); drawPart(G, M, pt, n); } }
  R.ext.restore();
  void W;
  return drawn;
}
function drawPart(G, M, pt, n) {
  const { gl, U, W } = G, m = pt.mat, T = (i, def) => (i != null && M.texs[i] ? M.texs[i] : def);
  [[T(m.baseTex, W.white)], [T(m.mrTex, W.white)], [T(m.normTex, W.flat)], [T(m.occTex, W.white)], [T(m.emisTex, W.white)]].forEach(([t], i) => { gl.activeTexture(gl.TEXTURE0 + TU + i); gl.bindTexture(gl.TEXTURE_2D, t); });
  gl.uniform4f(U.uBaseF, ...m.base); gl.uniform2f(U.uMRF, m.metal, m.rough); gl.uniform3f(U.uEmisF, ...m.emis);
  gl.uniform4f(U.uFlags, m.normTex != null ? m.normScale : 0, m.occTex != null ? m.occK : 0, m.alpha === 'MASK' ? 1 : m.alpha === 'BLEND' ? 2 : 0, m.cutoff); gl.uniform1f(U.uUnlit, m.unlit ? 1 : 0); gl.uniform1f(U.uHasTan, pt.hasTan ? 1 : 0);
  if (m.two) gl.disable(gl.CULL_FACE); else gl.enable(gl.CULL_FACE);
  gl.bindVertexArray(pt.vao); for (const [loc, d] of pt.defs) gl.vertexAttrib4f(loc, ...d);
  if (pt.type) gl.drawElementsInstanced(gl.TRIANGLES, pt.n, pt.type, 0, n); else gl.drawArraysInstanced(gl.TRIANGLES, 0, pt.n, n);
  gl.bindVertexArray(null);
}
