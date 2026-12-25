// games/kit.js – mallen ovanpå motorn (0.3.21, användaren: "utgå från en mall av motorer så jag kan använda det i nya spel").
// Ett spel importerar allt det behöver härifrån: motorn (engine.js) plus det som alla spel delar – start av ritaren,
// grafiknivån och spelets ljusstämning, punktljus, himmel, regn, strålkastare, ljusspår och partiklar.
// Nytt spel: kopiera games/_mall/ (se SPEC "Ett spel"). Allt ritas i kod; inga bilder, inga nätanrop.
import { renderer as eRenderer, Mesh as eMesh, model as eModel, toScreen as eToScreen, SPR as eSPR, TEX as eTEX, spriteMesh as eSpriteMesh, gfx as eGfx, hasWebGL2 as eHasWebGL2 } from './engine.js';
// motorn vidare, så att spelen bara importerar kit (enfilsbygget klarar inte "export … from")
export const renderer = eRenderer, Mesh = eMesh, model = eModel, toScreen = eToScreen, SPR = eSPR, TEX = eTEX, spriteMesh = eSpriteMesh, gfx = eGfx, hasWebGL2 = eHasWebGL2;

/* ---------- små hjälpare ---------- */
export const hex = (c) => [parseInt(c.slice(1, 3), 16) / 255, parseInt(c.slice(3, 5), 16) / 255, parseInt(c.slice(5, 7), 16) / 255];
export const rng = (seed) => { let r = seed >>> 0 || 1; return () => { r ^= r << 13; r >>>= 0; r ^= r >> 17; r ^= r << 5; r >>>= 0; return r / 4294967296; }; };
export const mix = (a, b, k) => a.map((x, i) => x + (b[i] - x) * k);
export const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

// Ritaren för spelets canvas, en gång. build(R) gör spelets modeller (körs bara om WebGL finns). Ger { get R, get M, ensure(canvas) }.
export function stage(build) {
  let R = null, M = null;
  return {
    get R() { return R; }, get M() { return M; },
    ensure(canvas) { if (R === null) { try { R = renderer(canvas); } catch { R = false; } if (R) M = build(R); } return R; },
  };
}

// Början på varje bild: grafiknivån från inställningarna och spelets ljusstämning.
// o: { sun (0–1, solens styrka i Hög/Mobil max), wet (0–1, blöta ytor), speed (0–1, färgfransar i fart) }
const SUN0 = [0.45, 0.8, 0.4];
export function look(R, o = {}) {
  R.setStyle(gfx.gen); R.setSun(o.sun ?? 1); R.setAmb(o.amb ?? 1); R.setSunDir(o.sunDir || SUN0); R.setWind(o.wind ? o.wind[0] : 0, o.wind ? o.wind[1] : 0); R.setWet(o.wet ?? 0.5); R.speedFx(o.speed ?? 0); R.setCaus(o.caus ? o.caus[0] : 0, o.caus ? o.caus[1] : 0);
}
// Punktljus [[x, y, z, räckvidd, r, g, b], …]: de närmaste punkten at väljs, så många som grafiknivån orkar (8/16/24).
export function lights(R, list, at) {
  const d = (l) => Math.hypot(l[0] - at[0], l[2] - at[2]) - l[3] * 0.5;
  R.lights(list.slice().sort((a, b) => d(a) - d(b)).slice(0, R.maxLights || 8));
}

/* ---------- himmel ---------- */
// Himmel som ett band runt kameran: bands = [[höjd, '#färg'], …] nerifrån och upp. Rita med { unlit: true, nofog: true } vid kameran.
export function skyDome(m, bands, rad = 280, segs = 32) {
  for (let i = 0; i < segs; i++) {
    const a0 = i / segs * Math.PI * 2, a1 = (i + 1) / segs * Math.PI * 2, p = (a, y) => [Math.cos(a) * rad, y, Math.sin(a) * rad];
    for (let k = 0; k < bands.length - 1; k++) m.quad(p(a1, bands[k][0]), p(a0, bands[k][0]), p(a0, bands[k + 1][0]), p(a1, bands[k + 1][0]), bands[k][1], bands[k + 1][1]);
  }
  return m;
}

/* ---------- regn ---------- */
// En låda med regnstreck (size × size m, height m hög). Ritas upprepad runt kameran med drawRain.
export function rainMesh(o = {}) {
  const { seed = 9, n = 260, size = 60, height = 30, len = 1.4, col = '#9fb8d8' } = o, m = new Mesh(), r = rng(seed);
  for (let i = 0; i < n; i++) { const x = (r() - 0.5) * size, z = (r() - 0.5) * size, y = r() * height, a = r() * Math.PI; m.quad([x, y, z], [x + Math.cos(a) * 0.03, y, z + Math.sin(a) * 0.03], [x + Math.cos(a) * 0.03, y + len, z + Math.sin(a) * 0.03], [x, y + len, z], col); }
  return m;
}
// at = punkt att regna runt, cell = lådans storlek, layers = [[fart, förskjutning], …], y0 = lådans botten
export function drawRain(R, mesh, at, t, o = {}) {
  const { cell = 60, height = 30, layers = [[22, 0]], alpha = 0.18, y0 = 0, around = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]] } = o;
  const cx = Math.round(at[0] / cell) * cell, cz = Math.round(at[2] / cell) * cell;
  for (const [sp, off] of layers) for (const [dx, dz] of around) R.draw(mesh, model(cx + dx * cell, y0 - ((t * sp + off) % height), cz + dz * cell), { unlit: true, alpha, add: true });
}

/* ---------- strålkastare och ljuskäglor ---------- */
// En kägla (lång, smal nertill och bred upptill) som lyser additivt. Med drawBeams sveper den långsamt.
export function beamMesh(len = 160, r0 = 0.6, r1 = 9) { const m = new Mesh(); m.cyl(0, 0, 0, r0, len, '#ffffff', 10, r1); return m; }
// list = [[x, z, fas, fart], …]; o: { y, tilt (lutning från lodrätt), alpha, tint }
export function drawBeams(R, cone, list, t, o = {}) {
  const { y = -2, tilt = 0.42, alpha = 0.05, tint = [0.75, 0.85, 1, 1] } = o;
  for (const [x, z, ph, sp] of list) R.draw(cone, model(x, y, z, t * sp + ph, 1, tilt + 0.12 * Math.sin(t * 0.3 + ph)), { unlit: true, alpha, add: true, tint });
}
// Ljuskäglor nedåt från lampor (syns i regn och dimma): list = [[x, y, z], …], storlek s (meter).
export function drawLampCones(R, cone, list, o = {}) {
  const { s = 0.05, alpha = 0.06, tint = [1, 0.8, 0.5, 1] } = o;
  for (const [x, y, z] of list) R.draw(cone, model(x, y, z, 0, s, Math.PI), { unlit: true, alpha, add: true, tint });
}

/* ---------- ljusspår (t.ex. bakom farkoster) ---------- */
// Spara en punkt per bild i hist (högst n), rita som allt mindre glödande prickar.
export function trailPush(hist, p, n = 14) { hist.unshift(p); if (hist.length > n) hist.length = n; }
export function drawTrail(R, spr, hist, col, o = {}) {
  const { size = 0.9, alpha = 0.7 } = o;
  for (let i = 1; i < hist.length; i++) for (let j = 0; j < 3; j++) {   // tre prickar per steg, så att spåret blir sammanhängande även i hög fart
    const f = j / 3, a = hist[i - 1], b = hist[i], k = 1 - (i - 1 + f) / hist.length;
    R.sprite(spr, a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f, size * (0.35 + 0.65 * k), SPR.spark, { tint: [...col, 1], add: true, alpha: alpha * k * 0.6 });
  }
}

/* ---------- partiklar ---------- */
// p = { x, y, z, vx, vy, vz, life, col }. step flyttar och tar bort döda (högst max), draw ritar dem som små glödande kuber.
export function stepParts(parts, dt, g = 16, max = 240) {
  for (const p of parts) { p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vy -= g * dt; p.life -= dt; }
  let j = 0; for (const p of parts) if (p.life > 0) parts[j++] = p; parts.length = j; if (parts.length > max) parts.splice(0, parts.length - max);
  return parts;
}
export function drawParts(R, cube, parts, size = 0.12) {
  for (const p of parts) R.draw(cube, model(p.x, p.y, p.z, p.life * 6, size * Math.min(1, p.life * 3)), { tint: [...p.col, 1], unlit: true });
}
