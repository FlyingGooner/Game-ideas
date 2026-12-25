// games/teknik/boids.js – fiskstim som Boids, art för art (0.3.34, användarens "species_presets" och instruktion 03).
// Ren simulering utan DOM och WebGL (testas i Node). Varje fisk: separation, riktning och sammanhållning mot fiskar av
// samma art (rutnät för grannarna, så det klarar hundratals fiskar), dragning mot hemmet (anemonen, revet), undviker
// botten och klippor (höjden från ground), ytan och kameran. Farten skrivs ut så att stjärten slår snabbare när fisken ökar.

// Arternas beteende (användarens species_presets.json). behavior: anemone_home (clownfisk), reef_school (palettkirurg),
// reef_grazer (gul kirurg) och school (småfisk i stort stim, egen).
export const BOIDS = {
  clownfish: { behavior: 'anemone_home', maxSpeed: 0.65, sep: 1.6, ali: 0.7, coh: 1.1, home: 2.2, homeR: 1.8 },
  blue_tang: { behavior: 'reef_school', maxSpeed: 1.45, sep: 1.4, ali: 1.8, coh: 1.5, home: 0.4, homeR: 12 },
  yellow_tang: { behavior: 'reef_grazer', maxSpeed: 1.15, sep: 1.5, ali: 1.4, coh: 1.3, home: 0.8, homeR: 8 },
  school: { behavior: 'school', maxSpeed: 1.6, sep: 0.7, ali: 2.2, coh: 2.2, home: 0.5, homeR: 9 },
};

// Ett stim: n fiskar av arten, hem = [[x, y, z], …] (fiskarna delas mellan hemmen), r = slump 0–1.
export function flock(kind, n, homes, r) {
  const P = BOIDS[kind], f = [];
  for (let i = 0; i < n; i++) {
    const h = homes[i % homes.length], rad = Math.min(Math.min(P.homeR, 3) * 0.6, 0.3 * Math.cbrt(n / homes.length)), a = r() * Math.PI * 2;
    f.push({ p: [h[0] + Math.cos(a) * rad * r(), h[1] + (r() - 0.5) * 0.6, h[2] + Math.sin(a) * rad * r()], v: [Math.cos(a) * P.maxSpeed * 0.5, 0, Math.sin(a) * P.maxSpeed * 0.5], h: i % homes.length, ph: r() * 6.28, sp: 1 });
  }
  return { kind, P, f, homes };
}

// Ett steg (dt sekunder). env: { ground(x, z), surf (ytans höjd), cam [x, y, z] eller null, t }.
export function step(F, dt, env) {
  const { P, f, homes } = F, pat = P.behavior === 'reef_school' || P.behavior === 'school', R = P.behavior === 'anemone_home' ? 0.5 : pat ? 1.8 : 1.1, cell = R, grid = new Map(), key = (x, y, z) => `${Math.floor(x / cell)},${Math.floor(y / cell)},${Math.floor(z / cell)}`;
  for (const b of f) { const k = key(...b.p); let c = grid.get(k); if (!c) grid.set(k, (c = [])); c.push(b); }
  F.time = (F.time || 0) + dt;
  // stora stim patrullerar: målet glider runt revet (radie 60 % av hemradien) och stimmet följer det tätt
  const tg = homes.map((h, i) => pat ? [h[0] + Math.cos(F.time * 0.09 * (i ? -1 : 1) + i * 2) * P.homeR * 0.6, h[1] + Math.sin(F.time * 0.21 + i) * 0.8, h[2] + Math.sin(F.time * 0.09 * (i ? -1 : 1) + i * 2) * P.homeR * 0.45] : h), hr = pat ? 1.5 : P.homeR;
  const minH = P.behavior === 'anemone_home' ? 0.12 : 0.45, top = env.surf - 0.6;
  for (const b of f) {
    const [x, y, z] = b.p, s = [0, 0, 0], al = [0, 0, 0], co = [0, 0, 0]; let n = 0;
    const cx = Math.floor(x / cell), cy = Math.floor(y / cell), cz = Math.floor(z / cell);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) {
      const c = grid.get(`${cx + i},${cy + j},${cz + k}`); if (!c) continue;
      for (const o of c) { if (o === b) continue; const dx = x - o.p[0], dy = y - o.p[1], dz = z - o.p[2], d2 = dx * dx + dy * dy + dz * dz; if (d2 > R * R || d2 < 1e-8) continue; const w = 1 / d2; s[0] += dx * w; s[1] += dy * w; s[2] += dz * w; for (let q = 0; q < 3; q++) { al[q] += o.v[q]; co[q] += o.p[q]; } n++; }
    }
    const a = [0, 0, 0];
    if (n) for (let q = 0; q < 3; q++) { a[q] += s[q] * P.sep * 0.06 + (al[q] / n - b.v[q]) * P.ali * 0.5 + (co[q] / n - b.p[q]) * P.coh * 0.35; }
    // hemmet: mjuk dragning som växer utanför radien
    const h = tg[b.h], hx = h[0] - x, hy = h[1] - y, hz = h[2] - z, hd = Math.hypot(hx, hy, hz) || 1, pull = (pat ? 1.2 : P.home) * (0.15 + Math.max(0, hd - hr) * 0.6) / hd;
    a[0] += hx * pull; a[1] += hy * pull * 0.6; a[2] += hz * pull;
    // botten, klippor och ytan
    const g = env.ground(x + b.v[0] * 0.6, z + b.v[2] * 0.6), above = y - g;
    if (above < minH + 0.4) a[1] += (minH + 0.4 - above) * 4;
    if (y > top) a[1] -= (y - top) * 3;
    // kameran: väj undan inom 2,5 m
    if (env.cam) { const ex = x - env.cam[0], ey = y - env.cam[1], ez = z - env.cam[2], ed = Math.hypot(ex, ey, ez); if (ed < 2.5 && ed > 1e-4) { const k = (2.5 - ed) * 2.5 / ed; a[0] += ex * k; a[1] += ey * k; a[2] += ez * k; } }
    for (let q = 0; q < 3; q++) b.v[q] += a[q] * dt;
    b.v[1] *= 0.94;   // fiskar simmar mest vågrätt
    const sp = Math.hypot(...b.v), mx = P.maxSpeed, mn = mx * 0.25;
    if (sp > mx) for (let q = 0; q < 3; q++) b.v[q] *= mx / sp; else if (sp < mn && sp > 1e-6) for (let q = 0; q < 3; q++) b.v[q] *= mn / sp;
    b.sp = Math.min(1.6, Math.max(0.35, Math.hypot(...b.v) / (mx * 0.6)));
  }
  for (const b of f) { for (let q = 0; q < 3; q++) b.p[q] += b.v[q] * dt; const g = env.ground(b.p[0], b.p[2]); if (b.p[1] < g + minH) b.p[1] = g + minH; if (b.p[1] > env.surf - 0.3) b.p[1] = env.surf - 0.3; b.ph += dt * 6 * b.sp; }
}

// Kör simuleringen fram till tiden t i fasta steg (samma bild oavsett bilder/s), högst max steg per anrop.
export function advance(F, t, env, max = 6) {
  const h = 1 / 30;
  if (F.t == null || t < F.t - 0.5 || t > F.t + 5) F.t = t;   // första gången, eller tiden hoppade (ny körning)
  let k = 0; while (F.t + h <= t && k < max) { step(F, h, env); F.t += h; k++; }
  if (k === max) F.t = t;
}
