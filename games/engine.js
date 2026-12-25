// games/engine.js – den gemensamma 3D-motorn för alla spel (WebGL 1, inga bibliotek). Två stilar: PS2 (förval, se Ritaren)
// och PS1: plana ytor med enkelt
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
  // Mjuka normaler (0.3.31): hörn på samma plats får medelvärdet av ytornas normaler när vinkeln mellan dem är mindre än deg
  // grader – cylindrar och klot blir runda i ljuset, lådornas kanter förblir skarpa. Anropas efter att modellen byggts.
  smooth(deg = 50) {
    const d = this.d, n = d.length / 10, ct = Math.cos(deg * Math.PI / 180), map = new Map(), out = new Float32Array(n * 3);
    const key = (i) => `${Math.round(d[i * 10] * 500)},${Math.round(d[i * 10 + 1] * 500)},${Math.round(d[i * 10 + 2] * 500)}`;
    for (let i = 0; i < n; i++) { const k = key(i); const a = map.get(k); if (a) a.push(i); else map.set(k, [i]); }
    for (const g of map.values()) for (const i of g) {
      let x = 0, y = 0, z = 0; const ax = d[i * 10 + 3], ay = d[i * 10 + 4], az = d[i * 10 + 5];
      for (const j of g) { const bx = d[j * 10 + 3], by = d[j * 10 + 4], bz = d[j * 10 + 5]; if (ax * bx + ay * by + az * bz >= ct) { x += bx; y += by; z += bz; } }
      const l = Math.hypot(x, y, z) || 1; out[i * 3] = x / l; out[i * 3 + 1] = y / l; out[i * 3 + 2] = z / l;
    }
    for (let i = 0; i < n; i++) { d[i * 10 + 3] = out[i * 3]; d[i * 10 + 4] = out[i * 3 + 1]; d[i * 10 + 5] = out[i * 3 + 2]; }
    return this;
  }
  // Grässtrå som böjer sig i vinden (R.setWind): bas a–b, topp c; färg från roten till toppen. Normalen pekar uppåt (mjukt ljus).
  // Rita med { two: true, noshadow: true }. Hörnens aT 40–60 = hur mycket vinden får flytta dem.
  blade(a, b, c, col, top, k = 1) {
    a = this.p(a); b = this.p(b); c = this.p(c); col = hex(col); top = hex(top);
    this.d.push(a[0], a[1], a[2], 0, 1, 0, col[0], col[1], col[2], 40, b[0], b[1], b[2], 0, 1, 0, col[0], col[1], col[2], 40, c[0], c[1], c[2], 0, 1, 0, top[0], top[1], top[2], 40 + 20 * k);
    return this;
  }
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
  // Elliptisk cylinder (0.3.31): radie rx × rz nertill, k × det upptill – för bålar och lemmar som inte är runda.
  ell(x, y, z, rx, rz, h, col, n = 12, k = 1, top = col) {
    for (let i = 0; i < n; i++) {
      const a0 = i / n * Math.PI * 2, a1 = (i + 1) / n * Math.PI * 2, P = (a, kk, yy) => [x + Math.cos(a) * rx * kk, yy, z + Math.sin(a) * rz * kk];
      this.quad(P(a0, 1, y), P(a0, k, y + h), P(a1, k, y + h), P(a1, 1, y), col); this.tri([x, y + h, z], P(a1, k, y + h), P(a0, k, y + h), top); this.tri([x, y, z], P(a0, 1, y), P(a1, 1, y), col);
    }
    return this;
  }
  // Klot eller ellipsoid (0.3.31): mitt x, y, z och radier; seg = antal led runt om.
  ball(x, y, z, rx, ry, rz, col, seg = 10, col2 = col) {
    const st = Math.max(3, seg >> 1), P = (i, j) => { const th = j / st * Math.PI, ph = i / seg * Math.PI * 2; return [x + Math.sin(th) * Math.cos(ph) * rx, y + Math.cos(th) * ry, z + Math.sin(th) * Math.sin(ph) * rz]; };
    for (let j = 0; j < st; j++) for (let i = 0; i < seg; i++) { const c = j < st / 2 ? col2 : col; if (j > 0) this.tri(P(i, j), P(i + 1, j), P(i + 1, j + 1), c); if (j < st - 1) this.tri(P(i, j), P(i + 1, j + 1), P(i, j + 1), c); }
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
// Högupplöst atlas för HD och uppåt (0.3.31, användaren: "närmast fotorealistiskt, inte Minecraft"): samma rutor och
// mönster som makeAtlas men 128 × 128 per ruta med mjuk brusstruktur (fbm), avrundade fogar och korn; spriterna förstoras mjukt.
export function makeAtlasHi(lo) {
  const K = 4, T = TS * K, W = AW * K, H = AH * K, d = new Uint8Array(W * H * 4);
  const hh = (x, y, s = 0) => { let h = (x * 374761393 + y * 668265263 + s * 2147483647) >>> 0; h = ((h ^ (h >>> 13)) * 1274126177) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const vn = (x, y, s) => { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), P = T / 8;   // brus som går runt rutan (sömlöst)
    const w = (a, b) => hh(((a % P) + P) % P, ((b % P) + P) % P, s); return (w(xi, yi) * (1 - u) + w(xi + 1, yi) * u) * (1 - v) + (w(xi, yi + 1) * (1 - u) + w(xi + 1, yi + 1) * u) * v; };
  const fbm = (x, y, s = 0) => { let a = 0, k = 0.5, f = 1; for (let o = 0; o < 4; o++) { const P = T / 8 * f; a += k * vn((x / 8) * f % P, (y / 8) * f % P, s + o); k *= 0.5; f *= 2; } return a; };
  const cl = (v) => Math.max(0, Math.min(255, Math.round(v)));
  const each = (t, f) => { for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) { const v = cl(f(x, y)), i = (((t >> 3) * T + y) * W + (t & 7) * T + x) * 4; d[i] = v; d[i + 1] = v; d[i + 2] = v; d[i + 3] = 255; } };
  const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  // spriterna (och allt utom ytorna): mjuk förstoring av den vanliga atlasen
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const gx = Math.min(AW - 1.001, Math.max(0, (x + 0.5) / K - 0.5)), gy = Math.min(AH - 1.001, Math.max(0, (y + 0.5) / K - 0.5)), x0 = Math.floor(gx), y0 = Math.floor(gy), fx = gx - x0, fy = gy - y0;
    const tx0 = Math.floor(x0 / TS), tx1 = Math.floor((x0 + 1) / TS), ty0 = Math.floor(y0 / TS), ty1 = Math.floor((y0 + 1) / TS), x1 = tx1 === tx0 ? x0 + 1 : x0, y1 = ty1 === ty0 ? y0 + 1 : y0;   // inte över rutkanten
    for (let c = 0; c < 4; c++) { const g = (a, b) => lo.data[(b * AW + a) * 4 + c]; d[(y * W + x) * 4 + c] = Math.round((g(x0, y0) * (1 - fx) + g(x1, y0) * fx) * (1 - fy) + (g(x0, y1) * (1 - fx) + g(x1, y1) * fx) * fy); }
  }
  each(0, (x, y) => 122 + (fbm(x, y, 1) - 0.5) * 70 + (hh(x, y) - 0.5) * 22 + (hh(x >> 3, y >> 3, 5) > 0.92 ? 28 * sm(0.92, 1, hh(x >> 3, y >> 3, 5)) : 0));   // jord: mjuka fläckar, korn och småsten
  each(1, (x, y) => { const g = hh(x, y, 2), agg = g > 0.86 ? 26 : g < 0.08 ? -22 : 0; return 126 + (fbm(x, y, 3) - 0.5) * 34 + agg + (hh(x, y, 9) - 0.5) * 12; });   // asfalt: ballast och slitage
  each(2, (x, y) => { const u = x % 64, v = y % 64, e = Math.min(u, v, 63 - u, 63 - v), seam = e < 1.5 ? -46 : e < 3 ? 14 * (1 - (e - 1.5) / 1.5) : 0; return 134 + seam + (fbm(x, y, 4) - 0.5) * 30 + (hh(x, y, 4) - 0.5) * 10; });   // betong: plattor med mjuka fogar
  each(3, (x, y) => { const u = x % 64, v = y % 64, e = Math.min(u, v, 63 - u, 63 - v), riv = [[8, 8], [55, 8], [8, 55], [55, 55]].some(([a, b]) => Math.hypot(u - a, v - b) < 2.6); return (e < 1.2 ? 80 : e < 3 ? 160 : 128) + (riv ? 50 : 0) + (fbm(x * 0.5, y * 4, 6) - 0.5) * 22 + (hh(x, y, 6) - 0.5) * 6; });   // metall: borstad, plåtar med nitar
  each(4, (x, y) => { const u = x % 32, v = y % 32; const inW = u >= 5 && u <= 26 && v >= 6 && v <= 23; if (inW) return 60 + hh(x >> 5, y >> 5, 7) * 40 + (v < 9 ? 20 : 0) + (u === 15 || u === 16 ? 40 : 0); if (v >= 24 && v <= 26 && u >= 3 && u <= 28) return 165; return 126 + (fbm(x, y, 8) - 0.5) * 22 + (hh(x, y, 8) - 0.5) * 8; });   // fasad: fönster med karm, bänk och mittpost
  each(5, (x, y) => { const row = Math.floor(y / 16), off = row % 2 ? 16 : 0, bx = Math.floor((x + off) / 32), u = (x + off) % 32, v = y % 16, e = Math.min(u, 31 - u, v * 2, (15 - v) * 2); const mortar = sm(0, 3.5, e);
    return mortar * (100 + hh(bx, row, 10) * 44 + (fbm(x, y, 11) - 0.5) * 26 + (hh(x, y, 12) - 0.5) * 14 - (v < 2 ? 0 : v > 13 ? 10 : 0)) + (1 - mortar) * (150 + (hh(x, y, 13) - 0.5) * 20); });   // tegel: rundade fogar, olika stenar, korn
  each(6, (x, y) => (sm(0.45, 0.55, (((x + y) / 64) % 2) / 2 + 0.25) > 0.5 ? 196 : 58) + (fbm(x, y, 14) - 0.5) * 24);   // varningsränder (slitna)
  each(7, (x, y) => { const u = x % 16, v = y % 16, e = Math.min(u, v); return e < 2.5 ? 150 + (fbm(x, y, 15) - 0.5) * 30 : 40 + (hh(x, y, 15) - 0.5) * 8; });   // galler
  return { w: W, h: H, data: d };
}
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
// Grafikgenerationen som användaren valt (Inställningar → Grafik); appen sätter gfx.gen, spelen läser den varje bild.
export const gfx = { gen: 'gen6' };
// Stilar (setStyle): 'gen5' = PS1-stil, 'gen6'/'gen7' = PS2-stil och 'gen8' = WebGL 2 (skuggor, PBR, SSAO, FXAA; 0.3.11) (förval gen6 sedan 0.3.10, användaren: "höja grafiken till
// PS2-nivå" och "välja konsolgeneration på grafiken").
// PS1: solljus per hörn, hörn som darrar, affina texturer med närmaste pixel, 15-bitars färger med raster.
// PS2: ljus per pixel med upp till 8 punktljus (bränder, explosioner …), högdagrar på metall och våt asfalt,
// perspektivriktiga och mjukt filtrerade texturer med finare detalj, dimma per pixel och ett glödpass (bloom) efteråt.
// Texturkoordinaterna räknas från modellens egna koordinater (plant efter ytans riktning), så att inga uv behövs.
// Nivåerna som använder WebGL 2-kedjan (0.3.22, användaren: "maximera alla nivåer på ett realistiskt sätt vid 30 fps"):
// HD = 7:e generationens tricks (skuggkarta, SSAO, 2 × MSAA, Blinn-Phong), Hög = Tensor G1 i 30 bilder/s, Mobil max = Snapdragon 8 Gen 5 i 30 bilder/s.
// shadow = skuggkartans sida, E = halva lådan (m), pcf = prov, ao = prov och upplösning (1 = halv, 2 = fjärdedel), ssr = steg (0 = av),
// ssrRes 0 = full upplösning, msaa = prov, bloom 1 = halv upplösning, lights = punktljus.
const TIER = {
  gen7: { pbr: 0, shadow: 1024, E: 48, pcf: 8, ao: 8, aoRes: 2, ssr: 0, ssrG: 1, ssrRes: 1, msaa: 2, bloom: 2, lights: 12 },
  gen8: { pbr: 1, shadow: 2048, E: 56, pcf: 16, ao: 12, aoRes: 1, ssr: 28, ssrG: 1.11, ssrRes: 1, msaa: 4, bloom: 2, lights: 16 },
  gen9: { pbr: 1, shadow: 4096, E: 80, pcf: 32, ao: 20, aoRes: 1, ssr: 64, ssrG: 1.05, ssrRes: 0, msaa: 4, bloom: 1, lights: 24 },
};
const NL = 24;   // punktljus (spelen skickar högst R.maxLights: 24 i Mobil max, 16 i gen 8, annars 8)
const VS = `attribute vec3 aP; attribute vec3 aN; attribute vec3 aC; attribute float aT;
uniform mat4 uVP; uniform mat4 uM; uniform vec2 uSnap; uniform vec3 uSun; uniform vec3 uEye; uniform vec2 uFog; uniform float uUnlit; uniform vec4 uTint; uniform float uTS; uniform float uFrame; uniform float uPS2; uniform float uAmbV; uniform vec2 uWind;
uniform vec4 uLP[${NL}]; uniform vec3 uLC[${NL}];
varying vec3 vC; varying float vF; varying vec3 vUV; varying float vT; varying vec3 vW; varying vec3 vN; varying vec4 vTint; varying float vUnlit;
void main() {
  vec4 w = uM * vec4(aP, 1.0);
  if (aT > 39.5 && aT < 60.5) { float k = (aT - 40.0) / 20.0; k *= k; w.x += (sin(uWind.x * 1.6 + w.x * 0.31 + w.z * 0.17) + 0.4 * sin(uWind.x * 3.7 + w.z * 0.9)) * uWind.y * k; w.z += cos(uWind.x * 1.3 + w.z * 0.27 + w.x * 0.11) * uWind.y * 0.6 * k; }   // gräs och löv i vinden (Mesh.blade, 0.3.28)
  vec4 p = uVP * w;
  if (uPS2 < 0.5) p.xy = floor(p.xy / p.w * uSnap + 0.5) / uSnap * p.w;
  gl_Position = p;
  vec3 n = normalize((uM * vec4(aN, 0.0)).xyz);
  vW = w.xyz; vN = n; vTint = uTint; vUnlit = uUnlit;
  float l = mix((0.42 + 0.78 * max(dot(n, uSun), 0.0)) * uAmbV, 1.0, uUnlit);   // uAmbV: dag/natt (setAmb)
  vec3 pl = vec3(0.0);   // Retro: färgade punktljus per hörn, som PS1-spelen (0.3.22; de 8 närmaste)
  if (uPS2 < 0.5 && uUnlit < 0.5) for (int i = 0; i < 8; i++) { vec3 L = uLP[i].xyz - w.xyz; float d = length(L), r = uLP[i].w; if (r <= 0.0 || d >= r) continue; float at = 1.0 - d / r; pl += uLC[i] * at * at * (max(dot(n, L / d), 0.0) * 0.8 + 0.2); }
  vC = uPS2 > 0.5 ? aC : mix(aC * (l + pl * 1.2), uTint.rgb, uTint.a);
  vF = clamp((distance(w.xyz, uEye) - uFog.x) / (uFog.y - uFog.x), 0.0, 1.0);
  vec2 uv = vec2(0.0); vT = 0.0;
  if (aT > 99.5) { uv = vec2(aP.x + 0.5, 0.5 - aP.y); vT = uFrame + 1.0; }
  else if (aT > 0.5 && (aT < 39.5 || aT > 60.5)) {
    vec3 a = abs(aN); vT = aT;
    uv = (a.y > a.x && a.y > a.z ? aP.xz : a.x > a.z ? vec2(aP.z, -aP.y) : vec2(aP.x, -aP.y)) * uTS;
  }
  vUV = uPS2 > 0.5 ? vec3(uv, 1.0) : vec3(uv * p.w, p.w);
}`;
const FS = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec3 vC; varying float vF; varying vec3 vUV; varying float vT; varying vec3 vW; varying vec3 vN; varying vec4 vTint; varying float vUnlit;
uniform vec3 uFogC; uniform float uA; uniform float uAdd; uniform float uSpr; uniform sampler2D uTex; uniform float uQ;
uniform vec3 uSunF; uniform vec3 uCam; uniform vec2 uFogF; uniform vec4 uLP[${NL}]; uniform vec3 uLC[${NL}]; uniform vec3 uAmb;
uniform float uG8; uniform float uPBR; uniform float uPCF; uniform float uSSR; uniform sampler2D uShadow; uniform mat4 uLVP; uniform float uSTexel; uniform float uWet; uniform float uSunI; uniform float uGloss; uniform float uMat; uniform vec2 uCaus;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + 1.0), f.x), f.y); }
void main() {
  vec3 c = vC; float a = uA, shiny = 0.0, rough = 0.55, metal = 0.1, refl = 0.0;
  if (vT > 0.5) {
    float t = floor(vT + 0.5) - 1.0;
    vec2 f = clamp(fract(vUV.xy / vUV.z), 0.5 / 32.0, 31.5 / 32.0);
    vec4 tx = texture2D(uTex, (vec2(mod(t, 8.0), floor(t / 8.0)) + f) / vec2(8.0, 4.0));
    if (uSpr > 0.5) { c = vC * tx.rgb; a *= tx.a; if (a < 0.04) discard; }
    else {
      c = vC * tx.rgb * 2.0;
      if (uQ > 0.5) {
        c *= 0.94 + 0.12 * vnoise(vUV.xy * 96.0);   // finare detalj än texturen (PS2)
        shiny = t < 1.5 ? 0.15 : t < 2.5 ? 0.7 * (1.0 - tx.r) + 0.35 : t < 3.5 ? 0.2 : t < 4.5 ? 0.9 : t > 6.5 ? 0.6 : 0.1;   // våt asfalt, metall och galler glänser
        rough = t < 1.5 ? 0.9 : t < 2.5 ? mix(0.18, 0.7, tx.r) : t < 3.5 ? 0.8 : t < 4.5 ? 0.35 : t > 6.5 ? 0.45 : 0.75;   // gen 8: grovhet och metall per material
        metal = t > 2.5 && t < 4.5 ? 0.85 : t > 6.5 ? 0.7 : 0.0; if (t > 2.5 && t < 3.5) metal = 0.0;
      }
    }
  }
  if (uQ > 0.5 && uSpr < 0.5) {
    if (vUnlit < 0.5) {
      vec3 n = normalize(vN), V = normalize(uCam - vW), base = c;
      if (n.y > 0.7) { float wet = smoothstep(0.38, 0.62, vnoise(vW.xz * 0.11) * 0.7 + vnoise(vW.xz * 0.5) * 0.3); rough = mix(rough, mix(0.32, 0.06, wet), uWet); shiny = max(shiny, (1.0 - rough) * uWet); }   // våta ytor: pölar 0,05–0,35 i grovhet
      if (uGloss > 0.0) { rough = mix(rough, 0.03, uGloss); metal = 0.0; shiny = max(shiny, uGloss); }   // o.gloss: vatten, svart glas
      // o.mat (0.3.32): 1 hud, 2 tyg, 3 hår, 4 billack (klarlack), 5 öga
      if (uMat > 0.5) { metal = 0.0; rough = uMat < 1.5 ? 0.48 : uMat < 2.5 ? 0.88 : uMat < 3.5 ? 0.42 : uMat < 4.5 ? 0.3 : 0.04; shiny = uMat > 3.5 ? 0.8 : 0.15; }
      float lit = 1.0;   // skugga från solen (HD, Hög, Mobil max): Poisson-skiva med 8–32 prov
      if (uG8 > 0.5) {
        vec4 lp = uLVP * vec4(vW + n * 0.06, 1.0); vec3 sp = lp.xyz / lp.w * 0.5 + 0.5;
        if (sp.x > 0.0 && sp.x < 1.0 && sp.y > 0.0 && sp.y < 1.0 && sp.z < 1.0) {
          vec2 PD[16]; PD[0] = vec2(-0.94, -0.40); PD[1] = vec2(0.95, -0.77); PD[2] = vec2(-0.09, -0.93); PD[3] = vec2(0.34, 0.29); PD[4] = vec2(-0.92, 0.46); PD[5] = vec2(-0.82, -0.88); PD[6] = vec2(-0.38, 0.28); PD[7] = vec2(0.97, 0.75); PD[8] = vec2(0.44, -0.28); PD[9] = vec2(0.53, 0.76); PD[10] = vec2(-0.25, -0.40); PD[11] = vec2(0.80, 0.15); PD[12] = vec2(-0.81, 0.02); PD[13] = vec2(0.20, -0.62); PD[14] = vec2(-0.26, 0.82); PD[15] = vec2(0.04, 0.02);
          float sh = 0.0, np = 0.0;
          for (int i = 0; i < 32; i++) {
            if (float(i) >= uPCF) break;
            vec2 o = i < 16 ? PD[i] : vec2(PD[i - 16].x - PD[i - 16].y, PD[i - 16].x + PD[i - 16].y) * 0.42;   // andra varvet: vriden och mindre
            sh += sp.z - 0.0012 > texture2D(uShadow, sp.xy + o * 1.8 * uSTexel).r ? 1.0 : 0.0; np += 1.0;
          }
          lit = 1.0 - sh / max(np, 1.0) * smoothstep(1.0, 0.85, max(abs(sp.x - 0.5), abs(sp.y - 0.5)) * 2.0);
        }
      }
      if (uPBR > 0.5) {   // Hög och Mobil max: PBR (GGX, Schlick, Smith)
        vec3 F0 = mix(vec3(0.04), base, metal);
        refl = clamp((1.0 - rough) * (1.0 - rough) * (n.y > 0.5 ? 1.0 : 0.45) + metal * 0.15, 0.0, 1.0);
        float a2 = max(0.03, rough * rough); a2 *= a2; float NV = max(dot(n, V), 0.001), k = (rough + 1.0) * (rough + 1.0) / 8.0;
        vec3 rv = reflect(-V, n), env = mix(uFogC * 0.35, mix(uFogC * 1.25, uFogC * 1.6 + vec3(0.02, 0.05, 0.12), smoothstep(0.05, 0.7, rv.y)), smoothstep(-0.25, 0.05, rv.y));   // miljön som en enkel ljuskarta (IBL): mark, horisont, himmel
        vec3 Fe = F0 + (max(vec3(1.0 - rough), F0) - F0) * pow(1.0 - max(dot(n, V), 0.0), 5.0);
        vec3 col = base * mix(1.0, 0.6, metal) * mix(uAmb * 1.05, uAmb * 1.4, n.y * 0.5 + 0.5) + Fe * env * (1.0 - rough) * (uMat > 3.5 ? 1.4 : 0.9) + F0 * 0.06;
        for (int i = 0; i <= ${NL}; i++) {
          vec3 L, Lc; float att = 1.0;
          if (i == ${NL}) { L = uSunF; Lc = vec3(0.7, 0.62, 0.56) * lit * uSunI; }
          else { L = uLP[i].xyz - vW; float d = length(L), r = uLP[i].w; if (r <= 0.0 || d >= r) continue; L /= d; att = 1.0 - d / r; att *= att; Lc = uLC[i] * 1.2; }
          float nl = dot(n, L), NL2 = max(nl, 0.0), wr = max((nl + 0.45) / 1.45, 0.0); if (wr <= 0.0) continue;
          vec3 H = normalize(L + V);
          if (uMat > 0.5 && uMat < 1.5) col += base * vec3(1.0, 0.42, 0.3) * (wr - NL2) * Lc * att * 0.9;   // hud: ljuset tränger in och sprids (SSS-approximation), varm kant vid skuggan
          if (uMat > 1.5 && uMat < 2.5) col += sqrt(base) * pow(1.0 - max(dot(n, V), 0.0), 3.0) * wr * Lc * att * 0.35;   // tyg: lyster i kanten (sheen)
          if (uMat > 2.5 && uMat < 3.5) { vec3 Th = normalize(vec3(0.0, 1.0, 0.0) - n * n.y + vec3(0.0001)); float th = dot(Th, H); col += (vec3(0.22) * pow(sqrt(max(0.0, 1.0 - th * th)), 90.0) + base * 0.6 * pow(sqrt(max(0.0, 1.0 - (th - 0.15) * (th - 0.15))), 24.0)) * Lc * att * NL2; }   // hår: glansband längs stråna (Kajiya-Kay)
          if (uMat > 3.5 && uMat < 4.5) col += vec3(0.9) * pow(max(dot(n, H), 0.0), 220.0) * Lc * att * NL2;   // billackens klarlack
          if (NL2 <= 0.0) continue; float NH = max(dot(n, H), 0.0), dd = NH * NH * (a2 - 1.0) + 1.0, D = a2 / (3.14159 * dd * dd);
          float G = NV / (NV * (1.0 - k) + k) * NL2 / (NL2 * (1.0 - k) + k); vec3 F = F0 + (1.0 - F0) * pow(1.0 - max(dot(H, V), 0.0), 5.0);
          vec3 spec = D * G * F / (4.0 * NV * NL2 + 0.001);
          col += ((1.0 - F) * mix(1.0, 0.35, metal) * base + spec) * Lc * (i == ${NL} ? NL2 : NL2 * 0.85 + 0.15) * att;
        }
        c = col;
      } else {   // Klassisk och HD: Blinn-Phong per pixel, glans och en fejkad spegling av himlen/diset på blanka ytor
        float sd = uMat > 0.5 && uMat < 1.5 ? max((dot(n, uSunF) + 0.4) / 1.4, 0.0) : max(dot(n, uSunF), 0.0);   // hud: mjukare övergång
        vec3 light = uAmb + vec3(0.62, 0.56, 0.52) * sd * mix(0.45, 1.0, lit) * uSunI, spec = vec3(0.0);
        for (int i = 0; i < ${NL}; i++) {
          vec3 L = uLP[i].xyz - vW; float d = length(L), r = uLP[i].w;
          if (r <= 0.0 || d >= r) continue;
          L /= d; float att = 1.0 - d / r; att *= att;
          light += uLC[i] * att * (max(dot(n, L), 0.0) * 0.85 + 0.15);
          spec += uLC[i] * att * pow(max(dot(n, normalize(L + V)), 0.0), mix(12.0, 90.0, 1.0 - rough));
        }
        spec += vec3(0.25, 0.22, 0.2) * pow(max(dot(n, normalize(uSunF + V)), 0.0), 40.0) * lit * uSunI;
        vec3 rv = reflect(-V, n); float fr = 0.2 + 0.8 * pow(1.0 - max(dot(n, V), 0.0), 3.0);
        vec3 env = mix(uFogC * 1.3, uFogC * 2.2 + vec3(0.04, 0.05, 0.08), smoothstep(-0.1, 0.6, rv.y));   // miljöspegling (PS2-trick)
        c = base * light + spec * shiny * 1.6 + env * shiny * fr * 0.5;
      }
      if (uCaus.x > 0.0) {   // kaustik (0.3.34): ljusmönstret från vattenytan på allt som vetter uppåt under vatten
        vec2 cp = vW.xz * 0.55 + vec2(vnoise(vW.xz * 0.35 + uCaus.y * 0.21), vnoise(vW.xz * 0.35 - uCaus.y * 0.17)) * 2.2;
        float cv = 1.0 - abs(vnoise(cp + uCaus.y * 0.3) * 2.0 - 1.0), cw = 1.0 - abs(vnoise(cp * 1.9 - uCaus.y * 0.23) * 2.0 - 1.0);
        c += base * vec3(0.75, 1.0, 0.95) * (pow(cv, 7.0) + pow(cw, 9.0) * 0.6) * uCaus.x * smoothstep(-0.3, 0.9, n.y) * mix(0.35, 1.0, lit);
      }
    }
    c = mix(c, vTint.rgb, vTint.a);
    float fz = clamp((distance(vW, uCam) - uFogF.x) / (uFogF.y - uFogF.x), 0.0, 1.0); fz = fz * fz * (3.0 - 2.0 * fz);
    c = uAdd > 0.5 ? c * (1.0 - fz) : mix(c, uFogC, fz);
    gl_FragColor = vec4(c, uSSR > 0.5 && uA > 0.99 && uAdd < 0.5 ? refl * (1.0 - fz) : a);   // gen 8: alfa = hur blank ytan är (för speglingarna)
    return;
  }
  float ff = uQ > 0.5 ? clamp((distance(vW, uCam) - uFogF.x) / (uFogF.y - uFogF.x), 0.0, 1.0) : vF;
  c = uAdd > 0.5 ? c * (1.0 - ff) : mix(c, uFogC, ff);
  if (uQ > 0.5) { gl_FragColor = vec4(c, a); return; }
  vec2 q = mod(floor(gl_FragCoord.xy), 2.0);
  float d = (q.x * 2.0 + q.y * 3.0 - mod(q.x + q.y, 2.0) * 2.0) / 4.0 - 0.375;
  gl_FragColor = vec4(floor(c * 31.0 + d + 0.5) / 31.0, a);
}`;
// Glödpasset: ljusa delar av bilden ner till en fjärdedel, suddas i två steg och läggs på bilden.
const PVS = `attribute vec2 aQ; varying vec2 vQ; void main() { vQ = aQ * 0.5 + 0.5; gl_Position = vec4(aQ, 0.0, 1.0); }`;
const PFS = `precision mediump float; varying vec2 vQ; uniform sampler2D uS; uniform sampler2D uB; uniform vec2 uDir; uniform float uMode;
void main() {
  if (uMode < 0.5) { vec3 c = texture2D(uS, vQ).rgb; float b = max(max(c.r, c.g), c.b); gl_FragColor = vec4(c * smoothstep(0.55, 1.0, b), 1.0); }
  else if (uMode < 1.5) { vec3 c = texture2D(uS, vQ).rgb * 0.227; c += (texture2D(uS, vQ + uDir * 1.38).rgb + texture2D(uS, vQ - uDir * 1.38).rgb) * 0.316; c += (texture2D(uS, vQ + uDir * 3.23).rgb + texture2D(uS, vQ - uDir * 3.23).rgb) * 0.07; gl_FragColor = vec4(c, 1.0); }
  else { vec3 c = texture2D(uS, vQ).rgb + texture2D(uB, vQ).rgb * 0.75; vec2 v = vQ - 0.5; c *= 1.0 - dot(v, v) * 0.55; float L = dot(c, vec3(0.299, 0.587, 0.114)); c = mix(vec3(L), c, 1.1); c = mix(c, clamp(c, 0.0, 1.0) * clamp(c, 0.0, 1.0) * (3.0 - 2.0 * clamp(c, 0.0, 1.0)), 0.15); gl_FragColor = vec4(c, 1.0); }   // bild + glöd, lätt vinjett, färgsättning (0.3.29)
}`;
// Gen 8 (WebGL 2, "Max" sedan 0.3.18 – det högsta som passar en Tensor G1 i 30 bilder/s): skuggkarta 2048² med mjuka kanter, 16 punktljus, våta ytor, 4 × MSAA, SSAO och speglingar i halv upplösning, slutbild (AO, speglingar, glöd, färgfransar, vinjett, filmkurva). GLSL ES 3.00.
const SVS = `attribute vec3 aP; uniform mat4 uLVP; uniform mat4 uM; void main() { gl_Position = uLVP * uM * vec4(aP, 1.0); }`;
const SFS = `precision mediump float; void main() { gl_FragColor = vec4(1.0); }`;
const PVS3 = `#version 300 es
in vec2 aQ; out vec2 vQ; void main() { vQ = aQ * 0.5 + 0.5; gl_Position = vec4(aQ, 0.0, 1.0); }`;
const AOFS = `#version 300 es
precision highp float; in vec2 vQ; out vec4 o; uniform sampler2D uD; uniform vec2 uPx; uniform vec2 uNF; uniform vec2 uTan; uniform int uAN;
vec3 P(vec2 uv) { float d = texture(uD, uv).r * 2.0 - 1.0, z = 2.0 * uNF.x * uNF.y / (uNF.y + uNF.x - d * (uNF.y - uNF.x)); return vec3((uv * 2.0 - 1.0) * uTan * z, -z); }
void main() {
  vec3 p = P(vQ); float z = -p.z;
  if (z > 110.0) { o = vec4(1.0); return; }
  vec3 n = normalize(cross(P(vQ + vec2(uPx.x, 0.0)) - p, P(vQ + vec2(0.0, uPx.y)) - p)); if (n.z < 0.0) n = -n;
  vec2 rr = vec2(0.8) / (z * uTan) * 0.5; float ao = 0.0, ang = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) * 6.2832;
  float AN = float(uAN);
  for (int i = 0; i < 24; i++) {
    if (i >= uAN) break; float f = (float(i) + 0.5) / AN, a = ang + float(i) * 2.39996; vec3 v = P(vQ + vec2(cos(a), sin(a)) * f * rr) - p; float vv = dot(v, v);
    ao += max(0.0, dot(v, n) - 0.002 * z) / (vv + 0.02) * (1.0 - smoothstep(0.6, 2.6, vv));
  }
  ao = clamp(1.0 - ao * 0.9 / AN, 0.6, 1.0);
  o = vec4(vec3(mix(ao, 1.0, smoothstep(45.0, 105.0, z))), 1.0);
}`;
// Speglingar i skärmen (SSR, 0.3.18): strålen speglas i ytan och följs i djupet; träff = färgen där. Alfa i bilden = blankhet.
const SRFS = `#version 300 es
precision highp float; in vec2 vQ; out vec4 o; uniform sampler2D uD; uniform sampler2D uS; uniform vec2 uPx; uniform vec2 uNF; uniform vec2 uTan; uniform int uN; uniform float uG;
vec3 P(vec2 uv) { float d = texture(uD, uv).r * 2.0 - 1.0, z = 2.0 * uNF.x * uNF.y / (uNF.y + uNF.x - d * (uNF.y - uNF.x)); return vec3((uv * 2.0 - 1.0) * uTan * z, -z); }
vec2 UV(vec3 p) { return p.xy / (-p.z) / uTan * 0.5 + 0.5; }
void main() {
  float bl = texture(uS, vQ).a; o = vec4(0.0); if (bl < 0.05) return;
  vec3 p = P(vQ); float z = -p.z; if (z > 160.0) return;
  vec3 n = normalize(cross(P(vQ + vec2(uPx.x, 0.0)) - p, P(vQ + vec2(0.0, uPx.y)) - p)); if (n.z < 0.0) n = -n;
  vec3 v = normalize(p), r = reflect(v, n); float fade = clamp(0.6 - r.z * 2.0, 0.0, 1.0); if (fade <= 0.0) return;
  float st = 0.3 + z * 0.025, j = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453); vec3 q = p + n * 0.05 + r * st * j; vec2 hit = vec2(-1.0);
  for (int i = 0; i < 64; i++) {
    if (i >= uN) break; q += r * st; st *= uG;   // gen 8: 28 steg, Mobil max: 48 finare steg if (q.z > -0.85) break;
    vec2 uv = UV(q); if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) break;
    float dz = -q.z + P(uv).z;
    if (dz > 0.0 && dz < st * 1.6 + 0.4) { vec3 a = q - r * st, b = q; for (int k = 0; k < 5; k++) { vec3 m = (a + b) * 0.5; if (-m.z > -P(UV(m)).z) b = m; else a = m; } hit = UV(b); break; }
  }
  if (hit.x < 0.0) return;
  vec2 e = smoothstep(0.0, 0.08, hit) * smoothstep(1.0, 0.92, hit); float fr = 0.25 + 0.75 * pow(1.0 - max(dot(-v, n), 0.0), 4.0);
  o = vec4(texture(uS, hit).rgb, bl * fade * e.x * e.y * fr);
}`;
const BLFS = `#version 300 es
precision mediump float; in vec2 vQ; out vec4 o; uniform sampler2D uS; uniform vec2 uDir;
void main() { o = vec4(texture(uS, vQ).rgb * 0.4 + (texture(uS, vQ + uDir).rgb + texture(uS, vQ - uDir).rgb) * 0.3, 1.0); }`;
const CFS = `#version 300 es
precision highp float; in vec2 vQ; out vec4 o; uniform sampler2D uS; uniform sampler2D uB; uniform sampler2D uAO; uniform sampler2D uR; uniform vec2 uPx; uniform float uCA;
float lu(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
vec3 T(vec2 uv) { return texture(uS, uv).rgb; }
void main() {
  vec3 c = T(vQ); c += (c - (T(vQ + vec2(uPx.x, 0.0)) + T(vQ - vec2(uPx.x, 0.0)) + T(vQ + vec2(0.0, uPx.y)) + T(vQ - vec2(0.0, uPx.y))) * 0.25) * 0.3;   // lätt skärpning (0.3.29: tydligare detaljer)
  // ingen FXAA (0.3.12: den suddade – användaren vill ha skarp bild; full upplösning räcker)
  vec2 cv = vQ - 0.5; float ca = uCA * dot(cv, cv);   // färgfransar ytterst i bilden i hög fart (0.3.18, svag, ingen oskärpa)
  if (ca > 0.0001) { c.r = T(vQ + cv * ca * 0.025).r; c.b = T(vQ - cv * ca * 0.025).b; }
  c *= texture(uAO, vQ).r;
  vec4 rf = texture(uR, vQ); c = c * (1.0 - rf.a * 0.3) + rf.rgb * rf.a * 0.85;   // speglingar (våt asfalt, glas)
  c += texture(uB, vQ).rgb * 0.6;
  c *= 1.42; c = clamp(c * (2.51 * c + 0.03) / (c * (2.43 * c + 0.59) + 0.14), 0.0, 1.0);   // exponering och ACES-filmkurva (0.3.32): starkt ljus bränner inte ut
  float L = lu(c); c = mix(vec3(L), c, 1.12);   // färgsättning (0.3.29): lite mer mättnad, varma högdagrar och kyliga skuggor, mjuk S-kurva
  c += vec3(0.025, 0.01, -0.02) * smoothstep(0.45, 1.0, L) + vec3(-0.012, 0.0, 0.02) * (1.0 - smoothstep(0.0, 0.35, L));
  c = mix(c, c * c * (3.0 - 2.0 * c), 0.18);
  vec2 v = vQ - 0.5; c *= 1.0 - dot(v, v) * 0.35;
  o = vec4(c, 1.0);
}`;
let gl2Cache = null;
// Finns WebGL 2 i den här webbläsaren? (för Inställningar; skapar en liten canvas en gång)
export function hasWebGL2() {
  if (gl2Cache == null) { try { gl2Cache = typeof document !== 'undefined' && !!document.createElement('canvas').getContext('webgl2'); } catch { gl2Cache = false; } }
  return gl2Cache;
}
export function ortho(l, r, b, t, n, f) { return new Float32Array([2 / (r - l), 0, 0, 0, 0, 2 / (t - b), 0, 0, 0, 0, -2 / (f - n), 0, -(r + l) / (r - l), -(t + b) / (t - b), -(f + n) / (f - n), 1]); }
// En ritare per canvas, delad mellan spelen (WebGL-tillståndet – aktivt program m.m. – får inte delas av två ritare).
export function renderer(canvas) { if (!canvas.__R) canvas.__R = createRenderer(canvas) || false; return canvas.__R; }
export function createRenderer(canvas) {
  const opts = { antialias: false, alpha: false, depth: true, preserveDrawingBuffer: true, powerPreference: 'low-power' };
  let gl = null; try { gl = canvas.getContext('webgl2', opts); } catch { gl = null; }   // WebGL 2 om det finns (gen 8), annars WebGL 1
  const isGL2 = !!gl; if (!gl) gl = canvas.getContext('webgl', opts);
  if (!gl) return null;
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const link = (vs, fs, bind) => { const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs)); if (bind) bind.forEach((n, i) => gl.bindAttribLocation(p, i, n)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); return p; };
  const prog = link(VS, FS, ['aP', 'aN', 'aC', 'aT']);
  gl.useProgram(prog);
  const U = {}; for (const n of ['uVP', 'uM', 'uSnap', 'uSun', 'uEye', 'uFog', 'uUnlit', 'uTint', 'uFogC', 'uA', 'uTS', 'uFrame', 'uAdd', 'uSpr', 'uTex', 'uPS2', 'uQ', 'uSunF', 'uCam', 'uFogF', 'uLP', 'uLC', 'uAmb', 'uG8', 'uShadow', 'uLVP', 'uSTexel', 'uWet', 'uSunI', 'uGloss', 'uPBR', 'uPCF', 'uSSR', 'uAmbV', 'uWind', 'uMat', 'uCaus']) U[n] = gl.getUniformLocation(prog, n);
  const A = ['aP', 'aN', 'aC', 'aT'].map((n) => gl.getAttribLocation(prog, n));
  const atlas = makeAtlas(), tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, atlas.w, atlas.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, atlas.data);
  // skarp atlas för gen 6–8: rutorna förstoras 4 × med närmaste pixel och filtreras linjärt – klara texlar med mjuka kanter
  const sharp = (() => { const k = 4, W = atlas.w * k, H = atlas.h * k, d = new Uint8Array(W * H * 4); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = ((y >> 2) * atlas.w + (x >> 2)) * 4, o = (y * W + x) * 4; d[o] = atlas.data[i]; d[o + 1] = atlas.data[i + 1]; d[o + 2] = atlas.data[i + 2]; d[o + 3] = atlas.data[i + 3]; } return { w: W, h: H, data: d }; })();
  let hiA = null, texMode = '';
  // f: 'near' (Retro), 'sharp' (Klassisk: förstorade texlar), 'hi' (HD och uppåt: högupplöst och mjuk, med mipmap i WebGL 2)
  const texFilter = (f) => {
    if (f === gl.NEAREST) f = 'near'; else if (f === gl.LINEAR) f = 'sharp';
    if (f === texMode) return; texMode = f;
    gl.bindTexture(gl.TEXTURE_2D, tex); if (f === 'hi' && !hiA) hiA = makeAtlasHi(atlas);
    const a = f === 'hi' ? hiA : f === 'sharp' ? sharp : atlas; gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, a.w, a.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, a.data);
    const mip = f === 'hi' && isGL2, mn = f === 'near' ? gl.NEAREST : mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR, mg = f === 'near' ? gl.NEAREST : gl.LINEAR;
    if (mip) { gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, 2); gl.generateMipmap(gl.TEXTURE_2D); } else if (isGL2) gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, 0);
    for (const [k, val] of [[gl.TEXTURE_MIN_FILTER, mn], [gl.TEXTURE_MAG_FILTER, mg], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, val);
  };
  texFilter(gl.NEAREST);
  gl.uniform1i(U.uTex, 0); gl.uniform1i(U.uShadow, 2);
  A.forEach((a) => gl.enableVertexAttribArray(a));
  gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK); gl.frontFace(gl.CCW);
  gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);   // alfa i bilden lämnas (gen 8: blankhet)
  gl.uniform1f(U.uWet, 0.5); gl.uniform1f(U.uSunI, 1);
  const sun = [0.45, 0.8, 0.4]; let sl = Math.hypot(...sun); gl.uniform3f(U.uSun, sun[0] / sl, sun[1] / sl, sun[2] / sl); gl.uniform3f(U.uSunF, sun[0] / sl, sun[1] / sl, sun[2] / sl);
  gl.uniform3f(U.uAmb, 0.36, 0.3, 0.3); gl.uniform1f(U.uAmbV, 1);
  let vp = null, bound = null, fogNow = [30, 70], camR = [1, 0, 0], camU = [0, 1, 0], camF = [0, 0, 1], ps2 = false, hd = false, g8 = false, q = null, camNow = null, fovNow = 0.9;
  // glödpasset: program, en fyrkant över hela skärmen och tre bildbuffertar (bilden, två små för suddet)
  let post = null, fb = null;
  const initPost = () => {
    if (post) return true;
    try {
      const p = link(PVS, PFS), q = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, q); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
      post = { p, q, aQ: gl.getAttribLocation(p, 'aQ'), uS: gl.getUniformLocation(p, 'uS'), uB: gl.getUniformLocation(p, 'uB'), uDir: gl.getUniformLocation(p, 'uDir'), uMode: gl.getUniformLocation(p, 'uMode') };
      bound = null; gl.useProgram(prog); return true;
    } catch { post = false; return false; }
  };
  const target = (w, h, depth, dtex) => {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, isGL2 ? gl.RGBA8 : gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (const [k, val] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, val);
    const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    let rb = null, dt = null;
    if (dtex) { dt = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, dt); gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, w, h, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null); for (const [k, val] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, val); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, dt, 0); }
    else if (depth) { rb = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, rb); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb); }
    const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { t, f, rb, dt, w, h, ok };
  };
  const freeFb = () => { if (!fb) return; for (const x of [fb.scene, fb.a, fb.b, fb.ao, fb.ao2, fb.ssr]) { if (!x) continue; gl.deleteTexture(x.t); gl.deleteFramebuffer(x.f); if (x.rb) gl.deleteRenderbuffer(x.rb); if (x.dt) gl.deleteTexture(x.dt); } if (fb.ms) { gl.deleteFramebuffer(fb.ms.f); gl.deleteRenderbuffer(fb.ms.c); gl.deleteRenderbuffer(fb.ms.d); } fb = null; };
  const ensureFb = (w, h) => {
    if (fb && fb.w === w && fb.h === h && fb.g8 === g8 && fb.q === q) return fb.ok;
    freeFb(); const bs = q ? q.bloom : 2, sw = Math.max(1, w >> bs), shh = Math.max(1, h >> bs);   // glöden i halv upplösning i Mobil max (mjukare, bredare)
    fb = { w, h, g8, q, scene: target(w, h, true, g8), a: target(sw, shh), b: target(sw, shh) };
    if (g8) {   // SSAO och speglingar i halv upplösning; scenen ritas med 4 × MSAA (skarpa kanter utan oskärpa) och löses upp i scene
      const ar = q.aoRes, sr = q.ssr ? q.ssrRes : 3; fb.ao = target(Math.max(1, w >> ar), Math.max(1, h >> ar)); fb.ao2 = target(Math.max(1, w >> ar), Math.max(1, h >> ar)); fb.ssr = target(Math.max(1, w >> sr), Math.max(1, h >> sr));   // Mobil max: speglingar i full upplösning
      const ns = Math.min(q.msaa, gl.getParameter(gl.MAX_SAMPLES) || 0);
      if (ns > 1) {
        const f = gl.createFramebuffer(), c = gl.createRenderbuffer(), d = gl.createRenderbuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f);
        gl.bindRenderbuffer(gl.RENDERBUFFER, c); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, ns, gl.RGBA8, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, c);
        gl.bindRenderbuffer(gl.RENDERBUFFER, d); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, ns, gl.DEPTH_COMPONENT24, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d);
        const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE; gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        if (ok) fb.ms = { f, c, d, n: ns }; else { gl.deleteFramebuffer(f); gl.deleteRenderbuffer(c); gl.deleteRenderbuffer(d); }
      }
    }
    fb.ok = fb.scene.ok && fb.a.ok && fb.b.ok && (!g8 || (fb.ao.ok && fb.ao2.ok && fb.ssr.ok));
    gl.bindTexture(gl.TEXTURE_2D, tex);
    return fb.ok;
  };
  let glowOn = false, caNow = 0, tier = 'gen5', ambK = 1, sunI = 1, fogCNow = [0.1, 0.09, 0.2]; const causV = [0, 0];
  const ambSet = () => { gl.uniform3f(U.uAmb, (hd ? 0.4 : 0.36) * ambK, (hd ? 0.33 : 0.3) * ambK, (hd ? 0.32 : 0.3) * ambK); gl.uniform1f(U.uAmbV, Math.min(1.35, 0.55 + ambK * 0.45)); };
  // gen 8: skuggkartan (2048², djup), program för skugga, SSAO, sudd och slutbild; kastare sparas från förra bilden
  let G8 = null; const casters = [];
  const initG8 = () => {
    if (G8) return true; if (!isGL2 || G8 === false) return false;
    try {
      const S = 2048, st = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, st); gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, S, S, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
      for (const [k, val] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, val);
      const sf = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, sf); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, st, 0);
      gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
      const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE; gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      if (!ok) throw new Error('skuggkarta');
      const sp = link(SVS, SFS, ['aP', 'aN', 'aC', 'aT']), ao = link(PVS3, AOFS), sr = link(PVS3, SRFS), bl = link(PVS3, BLFS), co = link(PVS3, CFS);
      const u = (p, n) => gl.getUniformLocation(p, n);
      G8 = { S, st, sf, sp, sLVP: u(sp, 'uLVP'), sM: u(sp, 'uM'), ao, aoD: u(ao, 'uD'), aoPx: u(ao, 'uPx'), aoNF: u(ao, 'uNF'), aoTan: u(ao, 'uTan'), aoQ: gl.getAttribLocation(ao, 'aQ'),
        bl, blS: u(bl, 'uS'), blDir: u(bl, 'uDir'), blQ: gl.getAttribLocation(bl, 'aQ'), co, coS: u(co, 'uS'), coB: u(co, 'uB'), coAO: u(co, 'uAO'), coR: u(co, 'uR'), coCA: u(co, 'uCA'), coPx: u(co, 'uPx'), coQ: gl.getAttribLocation(co, 'aQ'),
        sr, srD: u(sr, 'uD'), srS: u(sr, 'uS'), srPx: u(sr, 'uPx'), srNF: u(sr, 'uNF'), srTan: u(sr, 'uTan'), srN: u(sr, 'uN'), srG: u(sr, 'uG'), aoN: u(ao, 'uAN'), srQ: gl.getAttribLocation(sr, 'aQ') };
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, st); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.useProgram(prog); return true;
    } catch (e) { console.warn('gen8 unavailable', e); G8 = false; gl.useProgram(prog); gl.bindFramebuffer(gl.FRAMEBUFFER, null); return false; }
  };
  // skuggpasset: solens vy i en låda (±46 m) runt kameran, med förra bildens kastare
  const shadowPass = (cam) => {
    const t = cam.tgt, f = [cam.tgt[0] - cam.eye[0], 0, cam.tgt[2] - cam.eye[2]], fl = Math.hypot(f[0], f[2]) || 1, E = q ? q.E : 56;
    const c = [t[0] + f[0] / fl * 18, 0, t[2] + f[2] / fl * 18], tx = 2 * E / G8.S; c[0] = Math.round(c[0] / tx) * tx; c[2] = Math.round(c[2] / tx) * tx;
    const sd = [sun[0] / sl, sun[1] / sl, sun[2] / sl], lv = lookAt([c[0] + sd[0] * 90, sd[1] * 90, c[2] + sd[2] * 90], c), lvp = mul(ortho(-E, E, -E, E, 10, 200), lv);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, null); gl.activeTexture(gl.TEXTURE0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, G8.sf); gl.viewport(0, 0, G8.S, G8.S); gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.useProgram(G8.sp); gl.uniformMatrix4fv(G8.sLVP, false, lvp); gl.cullFace(gl.FRONT);
    let b = null;
    for (const [m, M] of casters) {
      if (b !== m.buf) { gl.bindBuffer(gl.ARRAY_BUFFER, m.buf); b = m.buf; gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 40, 0); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 40, 12); gl.vertexAttribPointer(2, 3, gl.FLOAT, false, 40, 24); gl.vertexAttribPointer(3, 1, gl.FLOAT, false, 40, 36); }
      gl.uniformMatrix4fv(G8.sM, false, M); gl.drawArrays(gl.TRIANGLES, 0, m.n);
    }
    casters.length = 0; bound = null; gl.cullFace(gl.BACK);
    gl.useProgram(prog); gl.uniformMatrix4fv(U.uLVP, false, lvp); gl.uniform1f(U.uSTexel, 1 / G8.S);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, G8.st); gl.activeTexture(gl.TEXTURE0);
  };
  const R = {
    get webgl2() { return isGL2; },
    gl, canvas,
    // grafikgeneration: 'gen5' (32-bit, PS1-stil), 'gen6' (128-bit, PS2-stil) eller 'gen7' (HD: som gen6, ljusare skuggor; spelet ritar i högre upplösning)
    setStyle(st) {
      const want8 = TIER[st] && initG8() ? TIER[st] : null;   // HD, Hög och Mobil max: WebGL 2-kedjan (finns den inte blir HD som förut)
      if (want8 !== q) {
        q = want8; freeFb();
        if (q) {
          const S = q.shadow; if (G8.S !== S) { G8.S = S; gl.bindTexture(gl.TEXTURE_2D, G8.st); gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, S, S, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null); gl.bindTexture(gl.TEXTURE_2D, tex); }
          gl.uniform1f(U.uPBR, q.pbr); gl.uniform1f(U.uPCF, q.pcf); gl.uniform1f(U.uSSR, q.ssr ? 1 : 0);
        } else { gl.uniform1f(U.uPBR, 0); gl.uniform1f(U.uSSR, 0); }
        g8 = !!q; gl.uniform1f(U.uG8, g8 ? 1 : 0);
      }
      hd = st === 'gen7' || st === 'gen8' || st === 'gen9'; ambSet();
      tier = TIER[st] && !q ? 'gen7' : st;   // utan WebGL 2 blir Hög och Mobil max som HD
      const want = st === 'gen6' || hd;
      texFilter(hd ? 'hi' : want ? 'sharp' : 'near');
      if (want === ps2) return;
      ps2 = want; gl.uniform1f(U.uPS2, ps2 ? 1 : 0); gl.uniform1f(U.uQ, ps2 ? 1 : 0);
      if (!ps2) freeFb();
    },
    get maxLights() { return q ? q.lights : 8; },
    // Detaljnivå 0–4 (Retro … Mobil max): spelen kan bygga tätare städer, mer regn och trafik på högre nivåer.
    get detail() { return ['gen5', 'gen6', 'gen7', 'gen8', 'gen9'].indexOf(tier); },
    // Våta ytor (gen 8): 0 = torrt, 1 = blankt efter regn. Solens styrka 0–1 (Blixtbana: mulen natt, inget hårt solljus).
    setWet(x) { gl.uniform1f(U.uWet, Math.max(0, Math.min(1, x))); },
    setSun(x) { sunI = Math.max(0, Math.min(1, x)); gl.uniform1f(U.uSunI, sunI); },
    // Omgivningsljusets styrka (Tekniklabbet: dag ≈ 1,7, natt ≈ 0,45; spelen 1). Gäller alla nivåer, även Retro.
    // Solens riktning (mot solen, normaliseras); skuggorna följer med. Spelen: [0.45, 0.8, 0.4]. Tekniklabbet: låg höstsol.
    setSunDir(v) { if (v[0] === sun[0] && v[1] === sun[1] && v[2] === sun[2]) return; sun[0] = v[0]; sun[1] = v[1]; sun[2] = v[2]; sl = Math.hypot(...sun); gl.uniform3f(U.uSun, sun[0] / sl, sun[1] / sl, sun[2] / sl); gl.uniform3f(U.uSunF, sun[0] / sl, sun[1] / sl, sun[2] / sl); },
    // Vind för gräs och löv: tid (s) och styrka (m vid toppen). Spelen: ingen vind.
    setWind(t, k) { gl.uniform2f(U.uWind, t, k); },
    setCaus(k, t) { causV[0] = k; causV[1] = t; gl.uniform2f(U.uCaus, k, t); },
    setAmb(k) { k = Math.max(0.1, Math.min(3, k)); if (k !== ambK) { ambK = k; ambSet(); } },
    // Färgfransar ytterst i bilden (gen 8), 0–1: spelet skalar med farten och boost.
    speedFx(x) { caNow = Math.max(0, Math.min(1, x)); },
    get style() { return tier; },
    // Punktljusen för bilden (PS2): [[x, y, z, räckvidd, r, g, b], …], högst 8 (de närmaste väljs av spelet).
    lights(list) {
      const P = new Float32Array(NL * 4), C = new Float32Array(NL * 3);
      list.slice(0, NL).forEach((l, i) => { P.set([l[0], l[1], l[2], l[3]], i * 4); C.set([l[4], l[5], l[6]], i * 3); });
      gl.uniform4fv(U.uLP, P); gl.uniform3fv(U.uLC, C);
    },
    upload(mesh) {
      const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(mesh.d), gl.STATIC_DRAW);
      bound = null;
      return { buf, n: mesh.count };
    },
    // Ny bild: storlek i pixlar, kamera {eye, tgt, fov}, dimmans färg och avstånd. Ger vy·projektion (för toScreen).
    // I PS2-stil ritas bilden först i en buffert; finish() lägger på glöden och visar den.
    frame(w, h, cam, fogC = [0.1, 0.09, 0.2], fog = [30, 70]) {
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      glowOn = ps2 && initPost() && ensureFb(w, h);
      if (g8 && glowOn) shadowPass(cam); else casters.length = 0;
      camNow = cam; fovNow = cam.fov || 0.9;
      gl.bindFramebuffer(gl.FRAMEBUFFER, glowOn ? (fb.ms ? fb.ms.f : fb.scene.f) : null);
      gl.viewport(0, 0, w, h); gl.clearColor(fogC[0], fogC[1], fogC[2], g8 ? 0 : 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      const view = lookAt(cam.eye, cam.tgt); vp = mul(perspective(cam.fov || 0.9, w / h, ps2 ? 0.8 : 2, 320), view);
      camR = [view[0], view[4], view[8]]; camU = [view[1], view[5], view[9]]; camF = [view[2], view[6], view[10]];   // kamerans axlar (för sprites)
      gl.uniformMatrix4fv(U.uVP, false, vp); gl.uniform2f(U.uSnap, w / 2, h / 2); gl.uniform3f(U.uEye, ...cam.eye); gl.uniform3f(U.uCam, ...cam.eye);
      if (hd) fog = [fog[0] * 1.5, fog[1] * 1.35];   // gen 7–8: klarare sikt
      fogNow = fog; fogCNow = fogC; gl.uniform2f(U.uFog, fog[0], fog[1]); gl.uniform2f(U.uFogF, fog[0], fog[1]); gl.uniform3f(U.uFogC, ...fogC);
      return vp;
    },
    // Avsluta bilden: i PS2-stil glödpasset (ljusa delar suddas och läggs på) – annars ingenting.
    finish() {
      if (!glowOn) return;
      if (fb.ms) { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fb.ms.f); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, fb.scene.f); gl.blitFramebuffer(0, 0, fb.w, fb.h, 0, 0, fb.w, fb.h, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null); }
      const P = post; gl.useProgram(P.p); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
      gl.bindBuffer(gl.ARRAY_BUFFER, P.q); for (const a of A) if (a !== P.aQ) gl.disableVertexAttribArray(a); gl.enableVertexAttribArray(P.aQ); gl.vertexAttribPointer(P.aQ, 2, gl.FLOAT, false, 0, 0); bound = null;
      gl.uniform1i(P.uS, 0); gl.uniform1i(P.uB, 1);
      const pass = (dst, src, mode, dx, dy) => { gl.bindFramebuffer(gl.FRAMEBUFFER, dst ? dst.f : null); gl.viewport(0, 0, dst ? dst.w : fb.w, dst ? dst.h : fb.h); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, src.t); gl.uniform1f(P.uMode, mode); gl.uniform2f(P.uDir, dx, dy); gl.drawArrays(gl.TRIANGLES, 0, 6); };
      pass(fb.a, fb.scene, 0, 0, 0);
      pass(fb.b, fb.a, 1, 1 / fb.a.w, 0); pass(fb.a, fb.b, 1, 0, 1 / fb.a.h);
      pass(fb.b, fb.a, 1, 2 / fb.a.w, 0); pass(fb.a, fb.b, 1, 0, 2 / fb.a.h);
      if (g8) {   // SSAO från djupet (halv upplösning), sudd, sedan slutbilden med FXAA, AO och glöd
        const g = G8, quad = (q) => { gl.enableVertexAttribArray(q); gl.vertexAttribPointer(q, 2, gl.FLOAT, false, 0, 0); }, to = (dst) => { gl.bindFramebuffer(gl.FRAMEBUFFER, dst ? dst.f : null); gl.viewport(0, 0, dst ? dst.w : fb.w, dst ? dst.h : fb.h); };
        gl.useProgram(g.ao); quad(g.aoQ); to(fb.ao); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, fb.scene.dt);
        const ty = Math.tan(fovNow / 2); gl.uniform1i(g.aoD, 0); gl.uniform2f(g.aoPx, 1 / fb.ao.w, 1 / fb.ao.h); gl.uniform2f(g.aoNF, 0.8, 320); gl.uniform2f(g.aoTan, ty * fb.w / fb.h, ty); gl.uniform1i(g.aoN, q.ao);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
        gl.useProgram(g.bl); quad(g.blQ); gl.uniform1i(g.blS, 0);
        to(fb.ao2); gl.bindTexture(gl.TEXTURE_2D, fb.ao.t); gl.uniform2f(g.blDir, 1.5 / fb.ao.w, 0); gl.drawArrays(gl.TRIANGLES, 0, 6);
        to(fb.ao); gl.bindTexture(gl.TEXTURE_2D, fb.ao2.t); gl.uniform2f(g.blDir, 0, 1.5 / fb.ao.h); gl.drawArrays(gl.TRIANGLES, 0, 6);
        gl.useProgram(g.sr); quad(g.srQ); to(fb.ssr); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, fb.scene.t); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, fb.scene.dt);
        gl.uniform1i(g.srD, 0); gl.uniform1i(g.srS, 1); gl.uniform2f(g.srPx, 1 / fb.ssr.w, 1 / fb.ssr.h); gl.uniform2f(g.srNF, 0.8, 320); gl.uniform2f(g.srTan, ty * fb.w / fb.h, ty); gl.uniform1i(g.srN, q.ssr); gl.uniform1f(g.srG, q.ssrG); if (q.ssr) gl.drawArrays(gl.TRIANGLES, 0, 6); else { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }
        gl.useProgram(g.co); quad(g.coQ); to(null);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, fb.scene.t); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, fb.a.t); gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, fb.ao.t); gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, fb.ssr.t);
        gl.uniform1i(g.coS, 0); gl.uniform1i(g.coB, 1); gl.uniform1i(g.coAO, 3); gl.uniform1i(g.coR, 4); gl.uniform1f(g.coCA, caNow); gl.uniform2f(g.coPx, 1 / fb.w, 1 / fb.h);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
        gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, null); gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, null);
        for (const q of [g.aoQ, g.blQ, g.coQ, g.srQ]) if (q >= 0 && !A.includes(q)) gl.disableVertexAttribArray(q);
      } else {
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, fb.a.t);
        pass(null, fb.scene, 2, 0, 0);
      }
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, null); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.useProgram(prog); for (const a of A) gl.enableVertexAttribArray(a); if (P.aQ >= 0 && !A.includes(P.aQ)) gl.disableVertexAttribArray(P.aQ);
      gl.enable(gl.DEPTH_TEST);
    },
    // Krok för egna ritprogram (glb.js, 0.3.34): WebGL-kontexten, länkning och bildens läge (kamera, dimma, sol, ljus).
    // restore() återställer motorns program och tillstånd efter egna anrop (egna anrop använder VAO, så motorns attribut rörs inte).
    ext: {
      get gl() { return gl; }, get webgl2() { return isGL2; }, link,
      state() { const k = ambK; return { vp, eye: camNow ? camNow.eye : [0, 0, 0], fog: fogNow, fogC: fogCNow, sun: [sun[0] / sl, sun[1] / sl, sun[2] / sl], sunI, amb: [(hd ? 0.4 : 0.36) * k, (hd ? 0.33 : 0.3) * k, (hd ? 0.32 : 0.3) * k], caus: causV, g8, hd, tier }; },
      restore() { if (isGL2) gl.bindVertexArray(null); gl.useProgram(prog); bound = null; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex); gl.disable(gl.BLEND); gl.depthMask(true); gl.enable(gl.CULL_FACE); gl.enable(gl.DEPTH_TEST); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); },
    },
    // Rita en uppladdad modell. o: {tint: [r,g,b,a], unlit, alpha, add (ljus som lyser upp), nofog (himlen), gloss (0–1, gen 8: blankt som vatten)}
    draw(m, M, o = {}) {
      if (g8 && !o.noshadow && !o.unlit && !o.add && o.frame == null && !o.nofog && (o.alpha == null || o.alpha >= 1) && casters.length < 4000) casters.push([m, M]);
      if (bound !== m.buf) {
        gl.bindBuffer(gl.ARRAY_BUFFER, m.buf); bound = m.buf;
        gl.vertexAttribPointer(A[0], 3, gl.FLOAT, false, 40, 0); gl.vertexAttribPointer(A[1], 3, gl.FLOAT, false, 40, 12); gl.vertexAttribPointer(A[2], 3, gl.FLOAT, false, 40, 24); gl.vertexAttribPointer(A[3], 1, gl.FLOAT, false, 40, 36);
      }
      gl.uniformMatrix4fv(U.uM, false, M);
      const t = o.tint || [0, 0, 0, 0]; gl.uniform4f(U.uTint, t[0], t[1], t[2], t[3]);
      gl.uniform1f(U.uUnlit, o.unlit ? 1 : 0); gl.uniform1f(U.uGloss, o.gloss || 0); gl.uniform1f(U.uMat, o.mat || 0); gl.uniform1f(U.uTS, o.ts || 1 / 3); gl.uniform1f(U.uFrame, o.frame || 0); gl.uniform1f(U.uAdd, o.add ? 1 : 0); gl.uniform1f(U.uSpr, o.frame != null ? 1 : 0);
      const a = o.alpha == null ? 1 : o.alpha; gl.uniform1f(U.uA, a);
      if (a < 1 || o.add || o.frame != null) { gl.enable(gl.BLEND); gl.depthMask(false); if (o.add) gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE, gl.ZERO, gl.ONE); }
      if (o.nofog) { gl.uniform2f(U.uFog, 1e5, 2e5); gl.uniform2f(U.uFogF, 1e5, 2e5); }
      if (o.two) gl.disable(gl.CULL_FACE);
      gl.drawArrays(gl.TRIANGLES, 0, m.n);
      if (o.two) gl.enable(gl.CULL_FACE);
      if (o.nofog) { gl.uniform2f(U.uFog, fogNow[0], fogNow[1]); gl.uniform2f(U.uFogF, fogNow[0], fogNow[1]); }
      if (a < 1 || o.add || o.frame != null) { gl.disable(gl.BLEND); gl.depthMask(true); if (o.add) gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); }
    },
    // En sprite (spriteMesh) mot kameran i (x, y, z), storlek s, bild frame i atlasen (SPR). o som draw.
    sprite(m, x, y, z, s, frame, o = {}) {
      const M = new Float32Array([camR[0] * s, camR[1] * s, camR[2] * s, 0, camU[0] * s, camU[1] * s, camU[2] * s, 0, camF[0], camF[1], camF[2], 0, x, y, z, 1]);
      R.draw(m, M, { unlit: true, ...o, frame });
    },
  };
  return R;
}
