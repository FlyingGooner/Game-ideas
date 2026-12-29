// games/tennis/art.js – Matchboll ritas i kod med Canvas 2D: en egen arena i lågpolygon-stil sedd snett bakifrån,
// med strålkastare, läktare med publik som jublar, skyltar och domarstol. Spelarna är byggda av lådor med platt
// skuggning (som konsolerna kring 1998), med forehand, tvåhandsfattad backhand, volley och serve. Bollen har skugga,
// glöd och svans i skruvens färg. Den stillastående delen av arenan ritas en gång per storlek i en egen canvas.
import { C, call, server } from './physics.js';
import { CURVE } from './engine.js';

const tr = (s) => (self.I18N && self.I18N.tr ? self.I18N.tr(s) : s);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, k) => a + (b - a) * k;
const ease = (k) => k * k * (3 - 2 * k);
export const COURTS = {
  hard: { court: '#2f62a6', court2: '#2f62a6', out: '#2d6b55', out2: '#2d6b55', grain: ['#3a6db2', '#28589c'], name: 'Hårdbana' },
  clay: { court: '#c0653c', court2: '#b85d34', out: '#b45d36', out2: '#ad5731', grain: ['#cb7349', '#a9552f'], name: 'Grus' },
  grass: { court: '#5c8f2f', court2: '#6a9d38', out: '#5c8f2f', out2: '#6a9d38', grain: ['#71a43c', '#527f29'], name: 'Gräs' },
};
const TRAIL = { top: '#ffd23f', slice: '#5fa8ff', lob: '#ffffff', drop: '#b49bff', power: '#ff4a3d', serve: '#ffffff', flat: '#ffffff' };
export const LOOK = [
  { shirt: '#36d6e7', shorts: '#16224d', hair: '#3a2614', skin: '#e8b890', shoe: '#f2f2f2', frame: '#36d6e7' },
  { shirt: '#ff5fa2', shorts: '#3a0f2c', hair: '#141414', skin: '#c98f66', shoe: '#2b2b33', frame: '#ffd23f' },
];
export const lookOf = (W, i) => (i === 1 && W.look) || LOOK[i];
const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/* ---------- Färger: platt skuggning ---------- */
const rgbMemo = new Map();
function rgb(hex) {
  let v = rgbMemo.get(hex); if (v) return v;
  const n = parseInt(hex.slice(1), 16); v = [(n >> 16) & 255, (n >> 8) & 255, n & 255]; rgbMemo.set(hex, v); return v;
}
const shadeMemo = new Map();
function shade(hex, k) {
  const key = hex + (k * 20 | 0); let v = shadeMemo.get(key); if (v) return v;
  const [r, g, b] = rgb(hex), q = Math.round(k * 20) / 20;
  v = 'rgb(' + Math.min(255, r * q | 0) + ',' + Math.min(255, g * q | 0) + ',' + Math.min(255, b * q | 0) + ')';
  shadeMemo.set(key, v); return v;
}
const LIGHT = (() => { const v = [0.35, 1, 0.55], n = Math.hypot(...v); return v.map((x) => x / n); })();

/* ---------- Kameran: höjd och vinkel efter skärmens form, skalan så att hela banan får plats ---------- */
export function camera(w, h, top = 0, bottom = 0) {
  const k = clamp((h / w - 0.75) / 1.0, 0, 1);
  const cam = { y: 7.6 + 5 * k, z: C.L + 8.6 - 1.5 * k, look: -2 + 0.5 * k, F: 1, cx: 0, cy: 0, w, h };
  const th = Math.atan2(cam.y, cam.z - cam.look); cam.s = Math.sin(th); cam.c = Math.cos(th);
  const pts = [[-7.4, 0, -C.L - 1], [7.4, 0, -C.L - 1], [-5.4, 0, C.L + 1.6], [5.4, 0, C.L + 1.6], [0, 2.0, -C.L - 0.8], [0, 2.1, C.L + 1], [0, 0, C.L + 2.8]];
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const [x, y, z] of pts) { const p = raw(cam, x, y, z); x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
  cam.F = Math.min((w * 0.98) / (x1 - x0), (h - top - bottom) / (y1 - y0));
  cam.cx = w / 2 - cam.F * (x0 + x1) / 2; cam.cy = top + ((h - top - bottom) - cam.F * (y1 - y0)) * 0.8 - cam.F * y0;   // banan lite lägre: läktaren fyller ovanför
  return cam;
}
function raw(cam, x, y, z) {
  const ry = y - cam.y, rz = z - cam.z, d = -ry * cam.s - rz * cam.c, u = ry * cam.c - rz * cam.s;
  return [x / d, -u / d, d];
}
const P = (cam, x, y, z) => { const r = raw(cam, x, y, z); return [cam.cx + cam.F * r[0], cam.cy + cam.F * r[1], r[2]]; };
const size = (cam, m, d) => (cam.F * m) / d;

function poly(ctx, cam, pts, fill) {
  ctx.beginPath();
  pts.forEach(([x, y, z], i) => { const p = P(cam, x, y, z); if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); });
  ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
}
function ellipse(ctx, cam, x, z, r, fill, stroke, lw, rz = r) {
  const p = P(cam, x, 0, z), a = P(cam, x + r, 0, z), b = P(cam, x, 0, z - rz);
  ctx.beginPath(); ctx.ellipse(p[0], p[1], Math.max(0.5, Math.abs(a[0] - p[0])), Math.max(0.5, Math.abs(b[1] - p[1])), 0, 0, Math.PI * 2);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 2; ctx.stroke(); }
}
function line(ctx, a, b, width, col) { ctx.strokeStyle = col; ctx.lineWidth = width; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); }

// Seedad slump: samma arena varje gång.
export function rng(seed) { let s = seed; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }

/* ---------- Arenan (stillastående): himmel, strålkastare, läktare, skyltar, mark, bana, linjer, nätets skugga ---------- */
export const ZB = -C.L - 6.5;          // väggen bakom datorns baslinje
export const XW = C.WD + 4.7;          // väggarna längs sidorna
export const ZN = C.L + 8;             // så långt fram arenan ritas
export const ST = { rows: 13, step: 0.9, rise: 0.62, base: 1.35 };   // sidoläktarna
export const WALL = '#7a1c22', WALL_TOP = '#a8323a', WALL_TXT = 'rgba(255,240,236,0.92)';
export const BRANDS = ['MATCHBOLL', 'GAME IDEAS', 'KUNGSDRAG', 'SVEP', 'ACE'];
// Text på en vägg mellan a och b (golvpunkter), höjd y0–y1: följer väggens lutning på skärmen.
function wallText(ctx, cam, text, a, b, y0, y1) {
  const p0 = P(cam, a[0], (y0 + y1) / 2, a[1]), p1 = P(cam, b[0], (y0 + y1) / 2, b[1]), m = P(cam, (a[0] + b[0]) / 2, (y0 + y1) / 2, (a[1] + b[1]) / 2);
  const hgt = size(cam, (y1 - y0) * 0.62, m[2]), len = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
  if (hgt < 4 || len < 20) return;
  ctx.save(); ctx.translate(m[0], m[1]);
  let ang = Math.atan2(p1[1] - p0[1], p1[0] - p0[0]); if (Math.abs(ang) > Math.PI / 2) ang += Math.PI;
  ctx.rotate(ang); ctx.font = 'italic 800 ' + hgt.toFixed(1) + 'px ' + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const tw = ctx.measureText(text).width, sx = Math.min(1, (len * 0.8) / tw); ctx.scale(sx, 1);
  ctx.fillStyle = WALL_TXT; ctx.fillText(text, 0, 0); ctx.restore();
}
function arena(ctx, cam, surf) {
  const { w, h } = cam, K = COURTS[surf] || COURTS.hard, r = rng(11);
  const g = ctx.createLinearGradient(0, 0, 0, h * 0.5); g.addColorStop(0, '#1a1418'); g.addColorStop(1, '#3a3036');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  // bakre läktaren: trappsteg i betong
  const steps = 15, depth = 12, high = 11;
  for (let i = steps - 1; i >= 0; i--) {
    const z0 = ZB - 0.3 - (i / steps) * depth, z1 = ZB - 0.3 - ((i + 1) / steps) * depth, y0 = ST.base + (i / steps) * high, y1 = ST.base + ((i + 1) / steps) * high;
    poly(ctx, cam, [[-24, y1, z0], [24, y1, z0], [24, y1, z1], [-24, y1, z1]], '#4a434a');
    poly(ctx, cam, [[-24, y0, z0], [24, y0, z0], [24, y1, z0], [-24, y1, z0]], i % 2 ? '#5b535a' : '#554d54');
  }
  for (const x of [-6.2, 6.2]) poly(ctx, cam, [[x - 0.4, ST.base, ZB - 0.3], [x + 0.4, ST.base, ZB - 0.3], [x + 0.4, ST.base + high, ZB - 0.3 - depth], [x - 0.4, ST.base + high, ZB - 0.3 - depth]], '#6b6268');   // trappor
  // taket med lampramper över bakre läktaren
  const rz = ZB - 0.3 - depth, ry = ST.base + high + 1.2;
  poly(ctx, cam, [[-24, ry, rz], [24, ry, rz], [24, ry + 2.2, rz - 0.5], [-24, ry + 2.2, rz - 0.5]], '#241e24');
  for (let i = 0; i < 9; i++) {
    const lx = -16 + i * 4, c = P(cam, lx, ry + 0.6, rz + 0.05), lw = size(cam, 2.2, c[2]), lh = size(cam, 0.5, c[2]);
    const gl = ctx.createRadialGradient(c[0], c[1], 1, c[0], c[1], lw * 1.6);
    gl.addColorStop(0, 'rgba(255,246,220,0.5)'); gl.addColorStop(1, 'rgba(255,246,220,0)');
    ctx.fillStyle = gl; ctx.fillRect(c[0] - lw * 1.6, c[1] - lw * 1.6, lw * 3.2, lw * 3.2);
    ctx.fillStyle = '#fff6dc'; ctx.fillRect(c[0] - lw / 2, c[1] - lh / 2, lw, lh);
  }
  // sidoläktarna: steg som stiger utåt från väggarna, ritas utifrån och in
  for (const sx of [-1, 1]) for (let i = ST.rows - 1; i >= 0; i--) {
    const xa = sx * (XW + 0.3 + i * ST.step), xb = sx * (XW + 0.3 + (i + 1) * ST.step), ya = ST.base + i * ST.rise, yb = ya + ST.rise;
    poly(ctx, cam, [[xa, yb, ZB - 0.3], [xb, yb, ZB - 0.3], [xb, yb, ZN], [xa, yb, ZN]], sx < 0 ? '#51494f' : '#443d43');
    poly(ctx, cam, [[xa, ya, ZB - 0.3], [xa, yb, ZB - 0.3], [xa, yb, ZN], [xa, ya, ZN]], i % 2 ? '#625960' : '#5a5258');
    if (i % 4 === 2) for (const z of [-C.L + 1, C.L - 3]) poly(ctx, cam, [[xa, yb + 0.01, z - 0.4], [xb, yb + 0.01, z - 0.4], [xb, yb + 0.01, z + 0.4], [xa, yb + 0.01, z + 0.4]], '#7a7076');   // trappor
  }
  // marken innanför väggarna
  poly(ctx, cam, [[-XW, 0, ZB], [XW, 0, ZB], [XW, 0, ZN], [-XW, 0, ZN]], K.out);
  if (surf === 'grass') for (let z = ZB, i = 0; z < ZN; z += 1.55, i++) if (i % 2) poly(ctx, cam, [[-XW, 0, z], [XW, 0, z], [XW, 0, Math.min(ZN, z + 1.55)], [-XW, 0, Math.min(ZN, z + 1.55)]], K.out2);
  if (surf === 'hard') poly(ctx, cam, [[-C.WD - 3.4, 0, -C.L - 5.2], [C.WD + 3.4, 0, -C.L - 5.2], [C.WD + 3.4, 0, C.L + 5.2], [-C.WD - 3.4, 0, C.L + 5.2]], '#2f62a6');
  // väggarna med skyltar: bakom datorn och längs sidorna
  poly(ctx, cam, [[-XW, 0, ZB], [XW, 0, ZB], [XW, 1.15, ZB], [-XW, 1.15, ZB]], WALL);
  poly(ctx, cam, [[-24, 1.15, ZB], [24, 1.15, ZB], [24, ST.base, ZB - 0.3], [-24, ST.base, ZB - 0.3]], WALL_TOP);
  for (let i = 0; i < 4; i++) { const x0 = -XW + i * (2 * XW / 4), x1 = x0 + 2 * XW / 4; wallText(ctx, cam, BRANDS[i], [x0, ZB + 0.02], [x1, ZB + 0.02], 0.1, 1.05); }
  for (const sx of [-1, 1]) {
    const x = sx * XW;
    poly(ctx, cam, [[x, 0, ZB], [x, 0, ZN], [x, 1.15, ZN], [x, 1.15, ZB]], sx < 0 ? WALL : '#6a161c');
    poly(ctx, cam, [[x, 1.15, ZB], [x, 1.15, ZN], [x + sx * 0.3, ST.base, ZN], [x + sx * 0.3, ST.base, ZB]], WALL_TOP);
    const n = 5, len = (ZN - ZB) / n;
    for (let i = 0; i < n; i++) {
      const z0 = ZB + i * len, z1 = z0 + len;
      poly(ctx, cam, [[x - sx * 0.01, 1.0, z0 + 0.05], [x - sx * 0.01, 1.0, z1 - 0.05], [x - sx * 0.01, 1.04, z1 - 0.05], [x - sx * 0.01, 1.04, z0 + 0.05]], 'rgba(0,0,0,0.25)');
      wallText(ctx, cam, BRANDS[(i + (sx > 0 ? 2 : 0)) % BRANDS.length], [x - sx * 0.02, z0], [x - sx * 0.02, z1], 0.1, 1.0);
    }
  }
  // väggarnas skuggor på marken
  for (const sx of [-1, 1]) poly(ctx, cam, [[sx * XW, 0, ZB], [sx * XW, 0, ZN], [sx * (XW - 0.9), 0, ZN], [sx * (XW - 0.9), 0, ZB]], 'rgba(0,0,0,0.16)');
  poly(ctx, cam, [[-XW, 0, ZB], [XW, 0, ZB], [XW, 0, ZB + 0.8], [-XW, 0, ZB + 0.8]], 'rgba(0,0,0,0.14)');
  if (surf !== 'grass') poly(ctx, cam, [[-C.WD, 0, -C.L], [C.WD, 0, -C.L], [C.WD, 0, C.L], [-C.WD, 0, C.L]], K.court);
  if (surf === 'grass') {
    for (const zs of [-1, 1]) {   // nött gräs: stora fläckar bakom baslinjen och mindre vid servelinjen
      for (let i = 0; i < 60; i++) { const x = (r() - 0.5) * (2.2 + r() * 2.4), z = zs * (C.L + 0.1 + r() * r() * 2.2); ellipse(ctx, cam, x, z, 0.12 + r() * 0.3, 'rgba(176,156,96,' + (0.07 + r() * 0.07).toFixed(2) + ')', null, 0, 0.06 + r() * 0.12); }
      for (let i = 0; i < 6; i++) { const x = (r() - 0.5) * 1.2, z = zs * (C.SV + (r() - 0.5) * 0.8); ellipse(ctx, cam, x, z, 0.3 + r() * 0.4, 'rgba(178,160,98,' + (0.03 + r() * 0.04).toFixed(2) + ')', null, 0, 0.2 + r() * 0.2); }
    }
  }
  if (surf === 'clay') for (const zs of [-1, 1]) for (let i = 0; i < 14; i++) { const x = (r() - 0.5) * 3.6, z = zs * (C.L + (r() - 0.3) * 1.6); ellipse(ctx, cam, x, z, 0.4 + r() * 0.6, 'rgba(120,50,22,' + (0.025 + r() * 0.03).toFixed(2) + ')', null, 0, 0.15 + r() * 0.2); }
  // ytans struktur: små prickar i två toner
  for (let i = 0; i < 900; i++) {
    const x = (r() * 2 - 1) * (C.WD + 3), z = (r() * 2 - 1) * (C.L + 5), p = P(cam, x, 0, z), s = Math.max(0.6, size(cam, 0.05, p[2]));
    ctx.fillStyle = K.grain[i & 1]; ctx.globalAlpha = 0.5; ctx.fillRect(p[0], p[1], s * 1.6, s * 0.7);
  }
  ctx.globalAlpha = 1;
  if (surf === 'clay') for (let i = 0; i < 6; i++) {   // sopade svängar på gruset
    const z = (i - 2.5) * 3.6; ctx.strokeStyle = 'rgba(255,220,190,0.06)'; ctx.lineWidth = 2; ctx.beginPath();
    for (let x = -C.WD - 2; x <= C.WD + 2; x += 0.5) { const p = P(cam, x, 0, z + Math.sin(x * 0.8 + i) * 0.4); if (x === -C.WD - 2) ctx.moveTo(p[0], p[1]); else ctx.lineTo(p[0], p[1]); }
    ctx.stroke();
  }
  // linjerna
  const lw = C.LINE, L = C.L, W = C.W, D = C.WD, S = C.SV, col = 'rgba(245,248,255,0.94)';
  const hx = (z, x0, x1, ww = lw) => poly(ctx, cam, [[x0, 0, z - ww / 2], [x1, 0, z - ww / 2], [x1, 0, z + ww / 2], [x0, 0, z + ww / 2]], col);
  const vz = (x, z0, z1) => poly(ctx, cam, [[x - lw / 2, 0, z0], [x + lw / 2, 0, z0], [x + lw / 2, 0, z1], [x - lw / 2, 0, z1]], col);
  hx(-L, -D, D, 0.1); hx(L, -D, D, 0.1); hx(-S, -W, W); hx(S, -W, W);
  vz(-D, -L, L); vz(D, -L, L); vz(-W, -L, L); vz(W, -L, L); vz(0, -S, S); vz(0, -L, -L + 0.15); vz(0, L - 0.15, L);
  // livet runt banan: bollkallar vid nätstolparna, linjedomare, bänkar och kylbox, fotografer
  courtside(ctx, cam);
  // nätets skugga (ljuset kommer snett bakifrån)
  const xp = C.WD + 0.914;
  poly(ctx, cam, [[-xp, 0, 0], [xp, 0, 0], [xp + 0.3, 0, 0.75], [-xp + 0.3, 0, 0.65]], 'rgba(0,0,20,0.22)');
  // ljus i mitten, mörkare mot kanterna
  const c = P(cam, 0, 0, 0), R = Math.max(w, h) * 0.85, v = ctx.createRadialGradient(c[0], c[1], R * 0.25, c[0], c[1], R);
  v.addColorStop(0, 'rgba(255,250,230,0.06)'); v.addColorStop(0.55, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,12,0.5)');
  ctx.fillStyle = v; ctx.fillRect(0, 0, w, h);
}

// Publiken: prickar på läktarens rader. Skärmpositionerna räknas en gång per kamera; jubel får dem att hoppa.
function crowdOf(cam) {
  const r = rng(7), cols = ['#e8e4dc', '#d6d0c4', '#c9c2b4', '#8d96a8', '#5d6b85', '#b43a3a', '#2f4a7a', '#e0b84c', '#6e8f5a', '#3a3a40', '#f2f2f2', '#a06a4a'], out = [];
  const steps = 15, depth = 12, high = 11;
  const add = (x, y, z) => { const p = P(cam, x, y, z); if (p[2] < 1 || p[0] < -20 || p[0] > cam.w + 20 || p[1] < -20 || p[1] > cam.h) return; out.push({ x: p[0], y: p[1], s: Math.max(0.9, size(cam, 0.17, p[2])), c: cols[Math.floor(r() * cols.length)], ph: r() * 6.28, head: r() < 0.92, hair: r() < 0.5 ? '#2a1d14' : r() < 0.5 ? '#6b4a2a' : '#cfc6b0' }); };
  for (let row = steps - 1; row >= 0; row--) for (let i = 0; i < 70; i++) {
    if (r() > 0.86) continue;
    const x = -23.5 + (i + (row % 2) * 0.5 + r() * 0.3) * 0.68;
    if (Math.abs(Math.abs(x) - 6.2) < 0.5) continue;   // trapporna
    add(x, ST.base + ((row + 1) / steps) * high + 0.3, ZB - 0.3 - ((row + 0.5) / steps) * depth);
  }
  for (const sx of [-1, 1]) for (let row = ST.rows - 1; row >= 0; row--) for (let z = ZN - 0.5; z > ZB; z -= 0.62) {
    if (r() > 0.84 || (row % 4 === 2 && (Math.abs(z + C.L - 1) < 0.5 || Math.abs(z - C.L + 3) < 0.5))) continue;
    add(sx * (XW + 0.3 + (row + 0.55) * ST.step), ST.base + (row + 1) * ST.rise + 0.3, z + r() * 0.2);
  }
  return out;
}
function drawCrowd(ctx, list, t, cheer) {
  const k = cheer == null ? 0 : clamp(1 - (t - cheer) / 1.8, 0, 1);
  for (const d of list) {
    const jump = k ? Math.max(0, Math.sin(t * 14 + d.ph)) * d.s * 2.4 * k : 0;
    ctx.fillStyle = d.c; ctx.fillRect(d.x - d.s, d.y - d.s * 1.4 - jump, d.s * 2, d.s * 2.2);
    if (d.head) { ctx.fillStyle = '#d8a882'; ctx.fillRect(d.x - d.s * 0.6, d.y - d.s * 2.5 - jump, d.s * 1.2, d.s * 1.1); ctx.fillStyle = d.hair; ctx.fillRect(d.x - d.s * 0.6, d.y - d.s * 2.6 - jump, d.s * 1.2, d.s * 0.4); }
    if (k > 0.5 && d.head && Math.sin(t * 9 + d.ph * 3) > 0.96) { ctx.fillStyle = '#ffffff'; ctx.fillRect(d.x - d.s * 1.5, d.y - d.s * 4 - jump, d.s * 3, d.s * 3); }   // kamerablixtar
  }
}

// Enkla figurer runt banan (stillastående): kropp av en låda och ett huvud. pose: 'sit', 'crouch' eller 'stand'.
function figure(ctx, cam, x, z, face, col, pose) {
  const sit = pose === 'sit', cr = pose === 'crouch', y0 = sit ? 0.45 : cr ? 0.3 : 0.85;
  if (!cr) for (const s of [-1, 1]) line(ctx, P(cam, x + s * 0.1, y0, z), P(cam, x + s * 0.1 + (sit ? 0 : 0), 0, z + (sit ? -face * 0.35 : 0)), Math.max(1, size(cam, 0.1, P(cam, x, 0, z)[2])), '#1c2040');
  box(ctx, cam, [x, y0 + 0.28, z], 0.2, 0.28, 0.12, 0, face, 0, col);
  const hd = P(cam, x, y0 + 0.72, z), r = Math.max(1.2, size(cam, 0.12, hd[2]));
  ctx.fillStyle = '#d8a882'; ctx.beginPath(); ctx.arc(hd[0], hd[1], r, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#2a1d14'; ctx.beginPath(); ctx.arc(hd[0], hd[1] - r * 0.25, r * 1.02, Math.PI, Math.PI * 2); ctx.fill();
}
function courtside(ctx, cam) {
  const xp = C.WD + 0.914, by = -C.L - 5.6;
  // bollkallar på huk vid nätstolparna, linjedomare på stolar vid bortre baslinjen
  for (const s of [-1, 1]) figure(ctx, cam, s * (xp + 0.6), -0.5, -1, '#36d6e7', 'crouch');
  for (const x of [-C.WD - 2.2, -1.6, 1.6, C.WD + 2.2]) { box(ctx, cam, [x, 0.42, by - 0.2], 0.22, 0.03, 0.22, 0, -1, 0, '#2a3170'); figure(ctx, cam, x, by, -1, '#ff5fa2', 'sit'); }
  // bänkar, handdukar och kylbox bredvid domarstolen
  const bx = -(C.WD + 2.9);
  for (const dz of [-1.6, 1.6]) { box(ctx, cam, [bx, 0.42, dz], 0.25, 0.04, 0.6, 0, -1, 0, '#c8f03c'); box(ctx, cam, [bx - 0.22, 0.7, dz], 0.03, 0.28, 0.6, 0, -1, 0, '#9cc21f'); }
  box(ctx, cam, [bx + 0.1, 0.3, 0], 0.3, 0.3, 0.25, 0, -1, 0, '#e8ecff');
  box(ctx, cam, [bx + 0.1, 0.62, 0], 0.32, 0.03, 0.27, 0, -1, 0, '#36d6e7');
  for (const dz of [-0.9, -0.75, 0.8]) { const b0 = P(cam, bx + 0.45, 0, dz), b1 = P(cam, bx + 0.45, 0.32, dz); line(ctx, b0, b1, Math.max(1.5, size(cam, 0.09, b0[2])), dz > 0 ? '#ffd23f' : '#7cf29a'); }
  // fotografer längs högra sidan nära bortre hörnet
  for (const [x, z] of [[C.WD + 3.2, -C.L - 1.5], [C.WD + 3.4, -C.L + 1.2], [C.WD + 3.2, -C.L + 4]]) {
    figure(ctx, cam, x, z, -1, '#3b4170', 'sit');
    const c = P(cam, x - 0.25, 1.0, z + 0.1), r = Math.max(1.5, size(cam, 0.12, c[2]));
    ctx.fillStyle = '#111'; ctx.fillRect(c[0] - r * 1.5, c[1] - r, r * 3, r * 2); ctx.fillStyle = '#7d8bb8'; ctx.beginPath(); ctx.arc(c[0] - r * 1.6, c[1], r * 0.8, 0, Math.PI * 2); ctx.fill();
  }
}

/* ---------- Nätet och domarstolen (ritas mellan bortre och närmre halvan) ---------- */
function net(ctx, cam) {
  const xp = C.WD + 0.914;
  poly(ctx, cam, [[-xp, 0, 0], [xp, 0, 0], [xp, C.NETP, 0], [0, C.NET, 0], [-xp, C.NETP, 0]], 'rgba(8,10,24,0.45)');
  ctx.strokeStyle = 'rgba(210,220,250,0.2)'; ctx.lineWidth = 1; ctx.beginPath();
  for (let x = -xp; x <= xp; x += 0.3) { const top = C.NET + (C.NETP - C.NET) * Math.min(1, Math.abs(x) / C.WD), a = P(cam, x, 0, 0), b = P(cam, x, top, 0); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); }
  for (let y = 0.12; y < 0.9; y += 0.15) { const a = P(cam, -xp, y, 0), b = P(cam, xp, y, 0); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); }
  ctx.stroke();
  const a = P(cam, -xp, C.NETP, 0), m = P(cam, 0, C.NET, 0), b = P(cam, xp, C.NETP, 0), tw = Math.max(1.5, size(cam, 0.07, m[2]));
  ctx.strokeStyle = '#f4f6ff'; ctx.lineWidth = tw; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(m[0], m[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
  line(ctx, P(cam, 0, 0, 0), m, Math.max(1, tw * 0.8), '#f4f6ff');   // mittbandet
  for (const x of [-xp, xp]) { const p0 = P(cam, x, 0, 0), p1 = P(cam, x, C.NETP + 0.05, 0), wd = Math.max(2, size(cam, 0.1, p0[2])); line(ctx, p0, p1, wd, '#c8f03c'); line(ctx, [p1[0], p1[1]], [p1[0], p1[1] - wd * 0.6], wd * 1.2, '#e6ff9a'); }
}
function chair(ctx, cam, t) {
  const x = -(C.WD + 1.7), y = 1.9;
  for (const [dx, dz] of [[-0.35, -0.35], [0.35, -0.35], [-0.35, 0.35], [0.35, 0.35]]) line(ctx, P(cam, x + dx, 0, dz), P(cam, x + dx * 0.6, y, dz * 0.6), Math.max(1, size(cam, 0.06, P(cam, x, y, 0)[2])), '#c9ced9');
  box(ctx, cam, [x, y + 0.05, 0], 0.32, 0.05, 0.32, 0, 1, 0, '#2a3170');
  box(ctx, cam, [x, y + 0.45, 0.02], 0.18, 0.3, 0.12, 0, 1, Math.sin(t * 0.7) * 0.1, '#23285c');   // domaren tittar åt bollen
  const hd = P(cam, x, y + 0.88, 0), r = Math.max(1.5, size(cam, 0.12, hd[2]));
  ctx.fillStyle = '#d8a882'; ctx.beginPath(); ctx.arc(hd[0], hd[1], r, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f4f6ff'; ctx.beginPath(); ctx.arc(hd[0], hd[1] - r * 0.3, r * 1.05, Math.PI, Math.PI * 2); ctx.fill();
}

/* ---------- Lådor med platt skuggning: c = mitt, hx/hy/hz = halva storleken i spelarens höger/upp/framåt ---------- */
// side: +1 tittar mot -z (du), -1 mot +z (datorn); tw = vridning runt lodlinjen.
function box(ctx, cam, c, hx, hy, hz, tw, side, extra, col) {
  const a = tw + (extra || 0), ca = Math.cos(a), sa = Math.sin(a);
  const R = [ca * side, 0, -sa * side], F = [-sa * side, 0, -ca * side];   // höger och framåt i världen
  const v = (i, j, k) => [c[0] + R[0] * hx * i + F[0] * hz * k, c[1] + hy * j, c[2] + R[2] * hx * i + F[2] * hz * k];
  const faces = [
    [[1, -1, -1], [1, -1, 1], [1, 1, 1], [1, 1, -1], [R[0], 0, R[2]]],
    [[-1, -1, 1], [-1, -1, -1], [-1, 1, -1], [-1, 1, 1], [-R[0], 0, -R[2]]],
    [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1], [F[0], 0, F[2]]],
    [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1], [-F[0], 0, -F[2]]],
    [[-1, 1, -1], [1, 1, -1], [1, 1, 1], [-1, 1, 1], [0, 1, 0]],
  ];
  for (const f of faces) {
    const n = f[4], ctr = v(0, 0, 0), fc = [ctr[0] + n[0] * hx, ctr[1] + n[1] * hy, ctr[2] + n[2] * hz];
    const toCam = [0 - fc[0], cam.y - fc[1], cam.z - fc[2]];
    if (n[0] * toCam[0] + n[1] * toCam[1] + n[2] * toCam[2] <= 0) continue;
    const lit = 0.58 + 0.5 * Math.max(0, n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2]);
    poly(ctx, cam, f.slice(0, 4).map(([i, j, k]) => v(i, j, k)), shade(col, lit));
  }
}

/* ---------- Spelarna ---------- */
// Lokala nyckelbilder för racketen (hand och racketens huvud: [höger, höjd, framåt]), vridning och fria handen.
const K = {
  rest: { h: [0.32, 1.0, 0.3], r: [0.35, 1.45, 0.72], f: [-0.3, 1.0, 0.2], tw: 0 },
  fh: [
    { u: -0.16, h: [0.42, 1.1, -0.3], r: [0.75, 1.2, -0.78], f: [-0.3, 1.2, 0.35], tw: -0.75 },
    { u: 0, h: [0.5, 1.0, 0.38], r: [0.98, 1.02, 0.62], f: [-0.42, 1.15, 0.05], tw: 0 },
    { u: 0.14, h: [-0.05, 1.45, 0.45], r: [-0.42, 1.82, 0.3], f: [-0.38, 1.1, -0.2], tw: 0.75 },
    { u: 0.4, h: [-0.22, 1.5, 0.12], r: [-0.42, 1.85, -0.35], f: [-0.3, 1.05, -0.1], tw: 0.55 },
  ],
  volley: [
    { u: -0.12, h: [0.38, 1.25, 0.1], r: [0.62, 1.6, 0.05], f: [-0.3, 1.2, 0.35], tw: -0.3 },
    { u: 0, h: [0.4, 1.2, 0.5], r: [0.55, 1.45, 1.0], f: [-0.32, 1.15, 0.25], tw: 0 },
    { u: 0.3, h: [0.35, 1.15, 0.4], r: [0.45, 1.45, 0.88], f: [-0.3, 1.05, 0.15], tw: 0.1 },
  ],
  serve: [
    { u: -0.2, h: [0.35, 1.5, -0.15], r: [0.38, 0.95, -0.42], f: [-0.12, 2.15, 0.12], tw: -0.5 },
    { u: 0, h: [0.2, 2.05, 0.22], r: [0.22, 2.68, 0.4], f: [-0.25, 1.4, 0.15], tw: 0.1 },
    { u: 0.16, h: [-0.08, 1.2, 0.5], r: [-0.38, 0.85, 0.82], f: [-0.3, 1.0, 0.1], tw: 0.6 },
    { u: 0.4, h: [-0.28, 1.05, 0.2], r: [-0.5, 0.65, 0.2], f: [-0.3, 1.0, 0.0], tw: 0.4 },
  ],
};
function keyAt(list, u) {
  if (u <= list[0].u) return list[0];
  for (let i = 1; i < list.length; i++) if (u <= list[i].u) {
    const a = list[i - 1], b = list[i], k = ease((u - a.u) / (b.u - a.u)), m = (x, y) => x.map((v, j) => lerp(v, y[j], k));
    return { h: m(a.h, b.h), r: m(a.r, b.r), f: m(a.f, b.f), tw: lerp(a.tw, b.tw, k) };
  }
  return list[list.length - 1];
}
const mirror = (k) => ({ h: [-k.h[0], k.h[1], k.h[2]], r: [-k.r[0], k.r[1], k.r[2]], f: [-k.h[0] + 0.12, k.h[1] + 0.05, k.h[2] - 0.05], tw: -k.tw });   // tvåhandsfattad backhand

// Pose: vilket slag, och tiden u (< 0 före träffen, 0 träffen, > 0 efter). null = viloläge.
const CHEER = { h: [0.3, 2.1, 0.05], r: [0.42, 2.6, -0.05], f: [-0.3, 2.1, 0.05], tw: 0 }, SAD = { h: [0.2, 0.85, 0.15], r: [0.25, 0.4, 0.45], f: [-0.2, 0.85, 0.1], tw: 0 };
export function poseOf(p, W, i) {
  const b = W.ball;
  if (W.m.over >= 0 && (W.phase === 'over' || W.t - (W.pt || 0) > 0.8)) return W.m.over === i ? { k: CHEER, u: 1, stroke: null, jump: Math.abs(Math.sin(W.t * 7)) * 0.25 } : { k: SAD, u: 1, stroke: null };
  if (p.swing >= 0 && p.stroke) {
    const list = p.stroke === 'serve' ? K.serve : p.stroke === 'volley' ? K.volley : K.fh;
    const k = keyAt(list, p.swing);
    return { k: p.stroke === 'bh' ? mirror(k) : k, u: p.swing, stroke: p.stroke };
  }
  if (W.phase === 'toss' && server(W.m) === i) { const k = keyAt(K.serve, -0.2); return { k, u: -1, stroke: 'serve', toss: true }; }
  const ready = (i === 0 && W.queued) || (p.plan && p.plan.t && p.plan.t - W.t < 0.55 && b.by !== i && W.phase === 'rally');
  if (ready) {
    const st = Math.abs(p.z) < 7 && b.bounces === 0 ? 'volley' : (b.x - p.x) * p.side >= 0 ? 'fh' : 'bh';
    const lead = p.plan && p.plan.t ? p.plan.t - W.t : 0.5, u = -Math.min(0.16, Math.max(0, lead * 0.6));
    const k = keyAt(st === 'volley' ? K.volley : K.fh, lead > 0.3 ? -0.16 : u);
    return { k: st === 'bh' ? mirror(k) : k, u, stroke: st };
  }
  return { k: K.rest, u: 1, stroke: null };
}
function player(ctx, cam, p, look, W, i) {
  const { x, z, side } = p, pose = poseOf(p, W, i), k = pose.k;
  const sp = Math.hypot(p.vx || 0, p.vz || 0), mv = clamp(sp / 5, 0, 1), ph = p.run * 2.6;
  const dir = sp > 0.1 ? [p.vx / sp, p.vz / sp] : [0, -side];
  const crouch = pose.stroke && pose.stroke !== 'serve' ? 0.06 : 0;
  // lokalt → världen (med vridning tw för överkroppen och lutning när spelaren springer)
  const lean = [clamp((p.vx || 0) * 0.025, -0.14, 0.14), clamp((p.vz || 0) * 0.02, -0.1, 0.1)];
  const jump = pose.jump || 0, S = 1.18;   // lite större än verkligheten, så att spelarna syns på telefonen
  const L = (v, tw = 0, up = true) => {
    const c = Math.cos(tw), s = Math.sin(tw), a = (v[0] * c - v[2] * s) * S, f = (v[0] * s + v[2] * c) * S, lk = up ? clamp((v[1] - 0.9) / 0.8, 0, 1) : 0;
    return [x + a * side + lean[0] * lk, (v[1] - crouch) * S + jump, z - f * side + lean[1] * lk];
  };
  const bx = (c, hx, hy, hz, t, col) => box(ctx, cam, c, hx * S, hy * S, hz * S, t, side, 0, col);
  const tw = k.tw, twH = tw * 0.35;
  // skugga
  // skuggor: en från varje strålkastarbank och en mörkare under fötterna
  for (const sx of [-1, 1]) ellipse(ctx, cam, x + sx * 0.5, z + 0.35, 0.55, 'rgba(0,0,10,0.13)', null, 0, 0.22);
  ellipse(ctx, cam, x, z + 0.05, 0.34, 'rgba(0,0,10,0.28)', null, 0, 0.2);
  // ben: höft, knä, fot; skor
  const lwOf = (m, pnt) => Math.max(1, size(cam, m * S, pnt[2]));
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const s of [-1, 1]) {
    const st = Math.sin(ph + (s > 0 ? Math.PI : 0)) * 0.3 * mv, lift = Math.max(0, Math.cos(ph + (s > 0 ? Math.PI : 0))) * 0.16 * mv;
    const hip = L([s * 0.11, 0.86, 0], twH, false), foot = [x + s * 0.15 * side + dir[0] * st * S, 0.05 + lift + jump, z + dir[1] * st * S];
    const knee = [(hip[0] + foot[0]) / 2, (0.47 - crouch + lift * 0.5) * S + jump, (hip[2] + foot[2]) / 2 - side * 0.08];
    const ph0 = P(cam, ...hip), pk = P(cam, ...knee), pf = P(cam, ...foot);
    ctx.strokeStyle = look.skin; ctx.lineWidth = lwOf(0.12, pk); ctx.beginPath(); ctx.moveTo(ph0[0], ph0[1]); ctx.lineTo(pk[0], pk[1]); ctx.lineTo(pf[0], pf[1]); ctx.stroke();
    ctx.strokeStyle = '#f4f4f4'; ctx.lineWidth = lwOf(0.1, pf); const sock = P(cam, foot[0], foot[1] + 0.12, foot[2]); ctx.beginPath(); ctx.moveTo(sock[0], sock[1]); ctx.lineTo(pf[0], pf[1]); ctx.stroke();
    bx([foot[0], foot[1] + 0.03, foot[2] - side * 0.04], 0.06, 0.04, 0.13, 0, look.shoe);
  }
  // shorts och överkropp
  bx(L([0, 0.84, 0], twH, false), 0.2, 0.13, 0.12, twH, look.shorts);
  const torso = L([0, 1.2, 0], tw * 0.7), dT = P(cam, ...torso)[2];
  const sh = (s) => L([s * 0.23, 1.43, 0], tw), sR = sh(1), sL = sh(-1);
  const hand = L(k.h, 0), head = L(k.r, 0), free = L(k.f, 0);
  const arm = (s0, h0, col) => {
    const el = [(s0[0] + h0[0]) / 2, (s0[1] + h0[1]) / 2 - 0.08, (s0[2] + h0[2]) / 2];
    const a = P(cam, ...s0), e = P(cam, ...el), b = P(cam, ...h0);
    ctx.strokeStyle = col; ctx.lineWidth = lwOf(0.095, e); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(e[0], e[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
    ctx.strokeStyle = look.shirt; ctx.lineWidth = lwOf(0.11, a); const sl = P(cam, lerp(s0[0], el[0], 0.4), lerp(s0[1], el[1], 0.4), lerp(s0[2], el[2], 0.4)); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(sl[0], sl[1]); ctx.stroke();
  };
  const racket = () => {
    const ph = P(cam, ...hand), pr = P(cam, ...head), dx = pr[0] - ph[0], dy = pr[1] - ph[1], len = Math.hypot(dx, dy) || 1, ang = Math.atan2(dy, dx);
    const rr = Math.max(2, size(cam, 0.16 * S, pr[2])), neck = [ph[0] + dx * 0.55, ph[1] + dy * 0.55];
    line(ctx, ph, neck, Math.max(1.2, size(cam, 0.035, ph[2])), '#2b2b33');
    const cx = ph[0] + dx * 0.8, cy = ph[1] + dy * 0.8;
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(ang);
    ctx.fillStyle = 'rgba(255,255,255,0.22)'; ctx.beginPath(); ctx.ellipse(0, 0, Math.max(rr * 1.1, len * 0.28), rr * 0.82, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 0.7; ctx.beginPath();
    for (let j = -2; j <= 2; j++) { ctx.moveTo(-rr, j * rr * 0.3); ctx.lineTo(rr, j * rr * 0.3); ctx.moveTo(j * rr * 0.35, -rr * 0.75); ctx.lineTo(j * rr * 0.35, rr * 0.75); }
    ctx.stroke();
    ctx.strokeStyle = look.frame; ctx.lineWidth = Math.max(1.2, rr * 0.25); ctx.beginPath(); ctx.ellipse(0, 0, Math.max(rr * 1.1, len * 0.28), rr * 0.82, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  };
  // svepets båge (rörelseoskärpa) strax efter träffen
  const swoosh = () => {
    if (!pose.stroke || pose.u < 0 || pose.u > 0.18) return;
    const list = pose.stroke === 'serve' ? K.serve : pose.stroke === 'volley' ? K.volley : K.fh, a = clamp(1 - pose.u / 0.18, 0, 1);
    ctx.strokeStyle = 'rgba(255,255,255,' + (0.45 * a).toFixed(2) + ')'; ctx.lineWidth = Math.max(2, size(cam, 0.22, dT)); ctx.beginPath();
    for (let j = 0; j <= 8; j++) { let kk = keyAt(list, lerp(-0.16, pose.u, j / 8)); if (pose.stroke === 'bh') kk = mirror(kk); const q = P(cam, ...L(kk.r, 0)); if (j) ctx.lineTo(q[0], q[1]); else ctx.moveTo(q[0], q[1]); }
    ctx.stroke();
  };
  const behind = (pnt) => P(cam, ...pnt)[2] > dT + 0.05;   // längre bort från kameran än kroppen
  const twoHand = pose.stroke === 'bh';
  const drawArms = (back) => {
    if (behind(hand) === back) { arm(sR, hand, look.skin); racket(); }
    if (behind(free) === back && !twoHand) arm(sL, free, look.skin);
    if (twoHand && behind(hand) === back) arm(sL, [hand[0] - 0.05 * side, hand[1] + 0.03, hand[2]], look.skin);
  };
  swoosh();
  drawArms(true);
  bx(torso, 0.22, 0.27, 0.12, tw * 0.7, look.shirt);
  bx(L([0, 1.46, 0], tw), 0.25, 0.035, 0.13, tw, look.shirt);   // axlarna
  // huvud: ansiktet syns på datorn (vänd mot kameran), nacken och håret på dig
  const hc = L([0, 1.66, 0.02], tw * 0.5), hd = P(cam, ...hc), hr = Math.max(1.5, size(cam, 0.125 * S, hd[2]));
  ctx.fillStyle = look.skin; ctx.beginPath(); ctx.arc(hd[0], hd[1], hr, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = look.hair; ctx.beginPath();
  if (side > 0) ctx.arc(hd[0], hd[1] - hr * 0.08, hr * 1.04, Math.PI * 0.92, Math.PI * 2.08);
  else ctx.arc(hd[0], hd[1] - hr * 0.3, hr * 1.04, Math.PI * 1.05, Math.PI * 1.95);
  ctx.fill();
  if (look.tail) { ctx.fillStyle = look.hair; ctx.beginPath(); ctx.ellipse(hd[0] + hr * 0.15, hd[1] + (side > 0 ? hr * 0.9 : -hr * 0.6), hr * 0.38, hr * 0.75, 0.2, 0, Math.PI * 2); ctx.fill(); }   // hästsvans
  if (look.cap) {   // keps med skärm
    ctx.fillStyle = look.cap; ctx.beginPath(); ctx.arc(hd[0], hd[1] - hr * 0.25, hr * 1.06, Math.PI, Math.PI * 2); ctx.fill();
    if (side < 0) ctx.fillRect(hd[0] - hr * 0.9, hd[1] - hr * 0.32, hr * 1.8, hr * 0.3);
  } else { ctx.fillStyle = look.shirt; ctx.fillRect(hd[0] - hr * 1.02, hd[1] - hr * 0.62, hr * 2.04, hr * 0.32); }   // pannband
  if (side < 0 && hr > 3) { ctx.fillStyle = '#1a1a1a'; ctx.fillRect(hd[0] - hr * 0.45, hd[1] - hr * 0.05, hr * 0.22, hr * 0.22); ctx.fillRect(hd[0] + hr * 0.23, hd[1] - hr * 0.05, hr * 0.22, hr * 0.22); }
  drawArms(false);
}

/* ---------- Bollen ---------- */
function ball(ctx, cam, W) {
  const b = W.ball, sp = Math.hypot(b.vx, b.vy, b.vz);
  if (W.trail.length > 1 && W.phase !== 'serve') {
    const col = TRAIL[b.spin] || '#fff'; ctx.lineCap = 'round';
    for (let i = 1; i < W.trail.length; i++) {
      const a = P(cam, ...W.trail[i - 1]), c = P(cam, ...W.trail[i]), k = i / W.trail.length;
      ctx.strokeStyle = col; ctx.globalAlpha = k * 0.7; ctx.lineWidth = Math.max(1, size(cam, b.spin === 'power' ? 0.2 : 0.1, c[2]) * k);
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(c[0], c[1]); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  const p = P(cam, b.x, b.y, b.z), r = Math.max(2.4, size(cam, 0.08, p[2]));
  if (sp > 14 && W.phase === 'rally') {   // glöd runt en snabb boll
    const g = ctx.createRadialGradient(p[0], p[1], r * 0.5, p[0], p[1], r * 3.2);
    g.addColorStop(0, b.spin === 'power' ? 'rgba(255,90,60,0.6)' : 'rgba(240,255,120,0.45)'); g.addColorStop(1, 'rgba(240,255,120,0)');
    ctx.fillStyle = g; ctx.fillRect(p[0] - r * 3.2, p[1] - r * 3.2, r * 6.4, r * 6.4);
  }
  ctx.fillStyle = '#e9ff52'; ctx.strokeStyle = '#6d7a10'; ctx.lineWidth = Math.max(0.8, r * 0.22);
  ctx.beginPath(); ctx.arc(p[0], p[1], r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.beginPath(); ctx.arc(p[0] - r * 0.35, p[1] - r * 0.35, r * 0.32, 0, Math.PI * 2); ctx.fill();
}
function shadow(ctx, cam, b) { if (b.y < 9) ellipse(ctx, cam, b.x + b.y * 0.12, b.z + b.y * 0.18, 0.08 + b.y * 0.012, 'rgba(0,0,10,' + clamp(0.5 - b.y * 0.04, 0.14, 0.5).toFixed(2) + ')'); }

/* ---------- Effekter: ringar och damm där bollen studsar, märken på grus, blixt vid träff, eld, skak, jubel ---------- */
export function makeFx() { return { list: [], marks: [], parts: [], cheer: null, kick: null }; }
export function fxBounce(fx, W, x, z) {
  fx.list.push({ k: W.surf === 'clay' ? 'dust' : W.surf === 'grass' ? 'grass' : 'ring', x, z, t0: W.t }); if (fx.list.length > 14) fx.list.shift();
  if (W.surf === 'clay') { fx.marks.push({ x, z, a: Math.atan2(W.ball.vx, W.ball.vz) }); if (fx.marks.length > 8) fx.marks.shift(); }
}
// Alla händelser från matchen: träff (blixt, skak vid kraftslag), studs, poäng (jubel).
export function fxEvent(fx, W, e) {
  const b = W.ball;
  if (e.k === 'bounce') fxBounce(fx, W, e.x, e.z);
  else if (e.k === 'hit') {
    fx.list.push({ k: 'flash', x: b.x, y: b.y, z: b.z, t0: W.t, big: e.kind === 'power' || e.max }); if (fx.list.length > 14) fx.list.shift();
    if (e.kind === 'power' || e.max) fx.kick = { t0: W.t, amp: e.kind === 'power' ? 7 : 5 };
  } else if (e.k === 'point') fx.cheer = e.why === 'net' || e.why === 'double' ? null : W.t;
  else if (e.k === 'fault' || e.k === 'net') fx.cheer = null;
}
function drawFx(ctx, cam, fx, W, far) {
  for (const m of fx.marks) if ((m.z < 0) === far) ellipse(ctx, cam, m.x, m.z, 0.07, 'rgba(120,48,20,0.35)', null, 0, 0.16);
  for (const f of fx.list) {
    if ((f.z < 0) !== far) continue;
    const dur = f.k === 'flash' ? 0.18 : 0.6, k = (W.t - f.t0) / dur; if (k > 1 || k < 0) continue;
    if (f.k === 'ring') ellipse(ctx, cam, f.x, f.z, 0.1 + k * 0.55, null, 'rgba(255,255,255,' + (0.6 * (1 - k)).toFixed(2) + ')', 1.5);
    else if (f.k === 'grass') for (let i = 0; i < 6; i++) { const a = i * 1.05 + f.x * 3, r = 0.1 + k * 0.4, q = P(cam, f.x + Math.cos(a) * r, 0.05 + Math.sin(k * Math.PI) * 0.25, f.z + Math.sin(a) * r); ctx.fillStyle = 'rgba(150,220,120,' + (0.8 * (1 - k)).toFixed(2) + ')'; ctx.fillRect(q[0], q[1], 2, 2); }
    else if (f.k === 'dust') for (let i = 0; i < 6; i++) { const a = i * 1.05 + f.x, r = 0.12 + k * 0.7; ellipse(ctx, cam, f.x + Math.cos(a) * r * 0.6, f.z + Math.sin(a) * r * 0.4, 0.12 + k * 0.3, 'rgba(236,176,126,' + (0.42 * (1 - k)).toFixed(2) + ')'); }
    else if (f.k === 'flash') {
      const p = P(cam, f.x, f.y, f.z), R = Math.max(6, size(cam, f.big ? 1.1 : 0.6, p[2])) * (0.5 + k);
      ctx.strokeStyle = 'rgba(255,255,230,' + (0.9 * (1 - k)).toFixed(2) + ')'; ctx.lineWidth = f.big ? 3 : 2; ctx.beginPath();
      for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + f.t0, r0 = R * 0.35, r1 = R * (i % 2 ? 0.7 : 1); ctx.moveTo(p[0] + Math.cos(a) * r0, p[1] + Math.sin(a) * r0); ctx.lineTo(p[0] + Math.cos(a) * r1, p[1] + Math.sin(a) * r1); }
      ctx.stroke();
    }
  }
}
// Eld efter ett kraftslag: gnistor som stiger och slocknar.
function fire(ctx, cam, fx, W) {
  const b = W.ball;
  if (b.spin === 'power' && W.phase === 'rally' && b.bounces < 1) for (let i = 0; i < 3; i++) fx.parts.push({ x: b.x, y: b.y, z: b.z, vx: (Math.random() - 0.5) * 1.2, vy: Math.random() * 1.5, vz: (Math.random() - 0.5) * 1.2, t0: W.t });
  if (fx.parts.length > 90) fx.parts.splice(0, fx.parts.length - 90);
  fx.parts = fx.parts.filter((q) => W.t - q.t0 < 0.45);
  for (const q of fx.parts) {
    const k = (W.t - q.t0) / 0.45, p = P(cam, q.x + q.vx * k, q.y + q.vy * k, q.z + q.vz * k), r = Math.max(1, size(cam, 0.09 * (1 - k), p[2]));
    ctx.fillStyle = k < 0.3 ? '#fff1a8' : k < 0.6 ? '#ff9b3d' : '#ff4a3d'; ctx.globalAlpha = 1 - k; ctx.fillRect(p[0] - r, p[1] - r, r * 2, r * 2);
  }
  ctx.globalAlpha = 1;
}

/* ---------- Svepen: fingrets spår, slagets namn och kraft, bågen till målet, tajmingring och servemätare ---------- */
const SHOT_COL = { top: '#ffd23f', slice: '#5fa8ff', lob: '#ffffff', drop: '#c4b0ff', power: '#ff4a3d', tap: '#e8ecff', serve: '#ffffff' };
const ARC_H = { top: 2.3, slice: 1.7, lob: 6.5, drop: 2.0, power: 1.5, tap: 2.2, serve: 1.2 };
// Bågen från din spelare dit slaget siktar: riktningen från svepets vinkel, kraften (svepets fart) som tjocklek och fyllnad.
function aimGuide(ctx, cam, W, o) {
  const live = o.swipe && o.swipe.live && o.swipe.g, g = live || (W.queued && W.queued.g) || W.queuedServe;
  if (!g || W.auto || !W.aimOf) return;
  const a = W.aimOf(g), P = W.pl[0], serving = a.kind === 'serve';
  if (!serving && (W.phase !== 'rally' || W.ball.by === 0)) return;
  const col = SHOT_COL[a.kind] || '#fff', H = ARC_H[a.kind] || 2, alpha = live ? 0.95 : 0.6, pw = a.pw || 0;
  const x0 = serving ? W.ball.x : P.x, y0 = serving ? 2.6 : 1.1, z0 = P.z - 0.4;
  const T = { lob: 1.6, slice: 1.1, power: 0.7, serve: 0.6, drop: 0.95 }[a.kind] || 1.05 - 0.25 * pw, bulge = 0.125 * CURVE * (a.curve || 0) * T * T;   // samma sväng som bollen får
  const n = 22; ctx.fillStyle = col;
  for (let i = 1; i < n; i++) {
    const k = i / n, x = lerp(x0, a.x, k) + bulge * 4 * k * (1 - k), z = lerp(z0, a.z, k), y = lerp(y0, 0, k) + 4 * H * k * (1 - k) * (serving ? 0.4 : 1);
    const p = P_(cam, x, y, z), r = Math.max(1.2, size(cam, 0.05 + 0.06 * pw, p[2])) * (1 + 0.25 * Math.sin(W.t * 12 - i * 0.7));
    ctx.globalAlpha = alpha * (0.35 + 0.65 * k) * (k > 0.75 ? (1 - k) / 0.25 : 1); ctx.beginPath(); ctx.arc(p[0], p[1], r, 0, Math.PI * 2); ctx.fill();
  }
  // Målet är ungefärligt: ett mjukt område som växer med kraft och vinkel (samma risk som slaget har).
  const spread = serving ? 0.5 + 0.4 * pw : 0.45 + 0.45 * pw * pw + 0.25 * Math.abs(g.aim || 0) + (a.kind === 'power' ? 0.2 : 0);
  for (let j = 3; j >= 1; j--) ellipse(ctx, cam, a.x, a.z, spread * j / 2.2, col + (j === 1 ? '40' : j === 2 ? '24' : '14'), null, 0, spread * j / 2.2 * 1.3);
  const pul = (W.t * 1.5) % 1;
  ctx.globalAlpha = alpha * (1 - pul);
  ellipse(ctx, cam, a.x, a.z, spread * (0.6 + 0.8 * pul), null, col, 1.5, spread * (0.6 + 0.8 * pul) * 1.3);
  ctx.globalAlpha = 1;
}
const P_ = (cam, x, y, z) => P(cam, x, y, z);
// Ringen runt din spelare krymper när bollen närmar sig: grön = svep nu (0,2–0,8 s kvar), röd = sent.
function timingRing(ctx, cam, W) {
  const lead = W.lead && W.lead(); if (lead == null || W.queued) return;
  const P = W.pl[0], r = 0.5 + clamp(lead - 0.2, 0, 1.3) * 0.7, now = lead >= 0.2 && lead <= 0.8;
  const col = lead > 0.8 ? 'rgba(160,176,216,0.55)' : now ? 'rgba(124,242,154,0.95)' : 'rgba(255,138,125,0.9)';
  if (now) ellipse(ctx, cam, P.x, P.z, 0.5, 'rgba(124,242,154,0.18)', null, 0, 0.5);
  ellipse(ctx, cam, P.x, P.z, 0.5, null, 'rgba(255,255,255,0.35)', 1);
  ellipse(ctx, cam, P.x, P.z, r, null, col, now ? 3 : 2);
}
// Mätaren vid uppkastet: fylls när bollen stiger, full (MAX) högst upp.
function serveMeter(ctx, cam, W) {
  if (W.auto || W.phase !== 'toss' || server(W.m) !== 0) return;
  const P = W.pl[0], b = W.ball, q = clamp(1 - Math.abs(b.vy) / 5.4, 0, 1), p = P_(cam, P.x + 0.9, 1.2, P.z), hgt = Math.max(60, size(cam, 1.8, p[2])), wd = Math.max(10, hgt * 0.16);
  const x = p[0], y = p[1] - hgt;
  rrect(ctx, x - 3, y - 3, wd + 6, hgt + 6, 5); ctx.fillStyle = 'rgba(5,6,26,0.8)'; ctx.fill();
  ctx.fillStyle = 'rgba(255,74,61,0.35)'; ctx.fillRect(x, y, wd, hgt * 0.1);
  const g = ctx.createLinearGradient(0, y + hgt, 0, y); g.addColorStop(0, '#36d6e7'); g.addColorStop(0.75, '#7cf29a'); g.addColorStop(1, '#ffd23f');
  ctx.fillStyle = q > 0.9 ? '#ff4a3d' : g; ctx.fillRect(x, y + hgt * (1 - q), wd, hgt * q);
  ctx.font = '900 ' + Math.round(wd * 0.9) + 'px ' + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom'; ctx.fillStyle = q > 0.9 ? '#ff8a7d' : '#e8ecff';
  ctx.fillText('MAX', x + wd / 2, y - 4);
}
// Fingrets spår i slagets färg med en pil, och slagets namn med kraften (svepets fart) i en liten mätare.
function swipeOverlay(ctx, w, h, W, o) {
  const s = o.swipe; if (!s || s.pts.length < 2) return;
  const g = s.g, a = g && W.aimOf ? W.aimOf(g) : null, kind = a ? a.kind : 'tap', col = SHOT_COL[kind] || '#fff', pw = g ? g.pw : 0, fade = 1 - (s.age || 0);
  const pts = s.pts.length > 60 ? s.pts.filter((_, i) => i % Math.ceil(s.pts.length / 60) === 0 || i === s.pts.length - 1) : s.pts;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (let i = 1; i < pts.length; i++) {
    const k = i / pts.length; ctx.globalAlpha = fade * (0.25 + 0.65 * k);
    ctx.strokeStyle = col; ctx.lineWidth = (3 + 11 * pw) * (0.4 + 0.6 * k);
    ctx.beginPath(); ctx.moveTo(pts[i - 1][0], pts[i - 1][1]); ctx.lineTo(pts[i][0], pts[i][1]); ctx.stroke();
  }
  const e = pts[pts.length - 1], b = pts[Math.max(0, pts.length - 6)], ang = Math.atan2(e[1] - b[1], e[0] - b[0]), ah = 10 + 10 * pw;
  if (g && g.kind !== 'tap') { ctx.globalAlpha = fade; ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(e[0] + Math.cos(ang) * ah, e[1] + Math.sin(ang) * ah); ctx.lineTo(e[0] + Math.cos(ang + 2.5) * ah, e[1] + Math.sin(ang + 2.5) * ah); ctx.lineTo(e[0] + Math.cos(ang - 2.5) * ah, e[1] + Math.sin(ang - 2.5) * ah); ctx.closePath(); ctx.fill(); }
  if (s.name) {
    const st0 = pts[0], fs = Math.round(clamp(w * 0.042, 13, 18)), tx = clamp(st0[0], 70, w - 70), ty = clamp(st0[1] + (g && g.kind !== 'tap' && st0[1] > e[1] ? 34 : -40), 70, h - 30);
    ctx.globalAlpha = fade; ctx.font = 'italic 900 ' + fs + 'px ' + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const name = tr(s.name); ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(5,6,26,0.85)'; ctx.strokeText(name, tx, ty); ctx.fillStyle = col; ctx.fillText(name, tx, ty);
    if (g && g.kind !== 'tap' && kind !== 'power') {
      const bw = fs * 5, bx = tx - bw / 2, by = ty + fs * 0.75, n = 10, sw = (bw - (n - 1) * 2) / n;
      rrect(ctx, bx - 3, by - 3, bw + 6, 10, 4); ctx.fillStyle = 'rgba(5,6,26,0.8)'; ctx.fill();
      for (let i = 0; i < n; i++) { ctx.fillStyle = i < Math.round(pw * n) ? (i < 4 ? '#36d6e7' : i < 8 ? '#7cf29a' : '#ff8a3d') : 'rgba(255,255,255,0.12)'; ctx.fillRect(bx + i * (sw + 2), by, sw, 4); }
    }
  }
  ctx.globalAlpha = 1;
}

/* ---------- Allt: o = { top, bottom (plats för knappar), mark (studspunkten), preview, names, tip } ---------- */
const cache = new Map();
function staticOf(ctx, w, h, o, surf) {
  const dpr = ctx.getTransform ? ctx.getTransform().a || 1 : 1;
  const key = [w, h, o.top | 0, o.bottom | 0, surf, dpr].join();
  let c = cache.get(key);
  if (c) return c;
  const cam = camera(w, h, o.top || 0, o.bottom || 0);
  const cv = document.createElement('canvas'); cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
  const x = cv.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0); arena(x, cam, surf);
  c = { cam, cv, crowd: crowdOf(cam) };
  drawCrowd(x, c.crowd, 0, null);   // publiken i vila ritas en gång; bara jublet ritas varje bild
  if (cache.size > 4) cache.delete(cache.keys().next().value);
  cache.set(key, c); return c;
}
// o.gl: 3D-ritaren från gl3d.js (WebGL2). Då ritas arenan, spelarna och bollen i 3D och resten i 2D ovanpå.
const camMemo = new Map();
function camOf(w, h, o) { const k = [w, h, o.top | 0, o.bottom | 0].join(); let c = camMemo.get(k); if (!c) { c = camera(w, h, o.top || 0, o.bottom || 0); if (camMemo.size > 6) camMemo.clear(); camMemo.set(k, c); } return c; }
export function draw(ctx, w, h, W, fx, o = {}) {
  if (o.gl) {
    const cam = camOf(w, h, o), dpr = ctx.getTransform ? ctx.getTransform().a || 1 : 1;
    const cheer = fx.cheer == null ? 0 : clamp(1 - (W.t - fx.cheer) / 1.8, 0, 1);
    const img = o.gl.draw(W, cam, w, h, dpr, cheer);
    if (img) return draw3d(ctx, w, h, W, fx, o, cam, img);
  }
  const st = staticOf(ctx, w, h, o, W.surf), cam = st.cam, b = W.ball;
  ctx.save();
  if (fx.kick) {   // skak och lite zoom vid kraftslag och MAX-serve
    const k = (W.t - fx.kick.t0) / 0.4;
    if (k >= 0 && k < 1) { const a = fx.kick.amp * (1 - k), z = 1 + 0.05 * Math.sin(k * Math.PI); ctx.translate(w / 2, h / 2); ctx.scale(z, z); ctx.translate(-w / 2 + (Math.random() - 0.5) * a, -h / 2 + (Math.random() - 0.5) * a); }
    else fx.kick = null;
  }
  ctx.drawImage(st.cv, 0, 0, w, h);
  if (fx.cheer != null && W.t - fx.cheer < 1.8) drawCrowd(ctx, st.crowd, W.t, fx.cheer);
  if (o.mark && W.hint && b.by === 1 && b.bounces === 0 && !b.net && W.phase === 'rally') {
    const k = (W.t * 2.5) % 1;
    ellipse(ctx, cam, W.hint.x, W.hint.z, 0.22, 'rgba(255,255,255,0.12)', 'rgba(255,255,255,0.7)', 1.5);
    ellipse(ctx, cam, W.hint.x, W.hint.z, 0.22 + 0.25 * k, null, 'rgba(255,255,255,' + (0.5 * (1 - k)).toFixed(2) + ')', 1.2);
  }
  const items = W.pl.map((p, i) => ({ z: p.z, d: () => player(ctx, cam, p, lookOf(W, i), W, i) }));
  items.push({ z: b.z + 0.01, d: () => ball(ctx, cam, W) });
  items.sort((a, c) => a.z - c.z);
  // bortre halvan, nätet och domarstolen, närmre halvan
  drawFx(ctx, cam, fx, W, true);
  if (b.z < 0) shadow(ctx, cam, b);
  for (const it of items) if (it.z < 0) it.d();
  chair(ctx, cam, W.t);
  net(ctx, cam);
  drawFx(ctx, cam, fx, W, false);
  if (!o.preview) timingRing(ctx, cam, W);
  if (b.z >= 0) shadow(ctx, cam, b);
  for (const it of items) if (it.z >= 0) it.d();
  fire(ctx, cam, fx, W);
  if (!o.preview) { aimGuide(ctx, cam, W, o); serveMeter(ctx, cam, W); }
  ctx.restore();
  texts(ctx, w, h, W, o);
  if (!o.preview) { hud(ctx, w, h, W, o); swipeOverlay(ctx, w, h, W, o); }
  return cam;
}

// 3D-bilden och sedan allt som ritas i 2D ovanpå: studspunkten, ringar och damm, bollens svans, tajmingring, sikte, texter.
function draw3d(ctx, w, h, W, fx, o, cam, img) {
  const b = W.ball;
  ctx.save();
  if (fx.kick) {
    const k = (W.t - fx.kick.t0) / 0.4;
    if (k >= 0 && k < 1) { const a = fx.kick.amp * (1 - k), z = 1 + 0.05 * Math.sin(k * Math.PI); ctx.translate(w / 2, h / 2); ctx.scale(z, z); ctx.translate(-w / 2 + (Math.random() - 0.5) * a, -h / 2 + (Math.random() - 0.5) * a); }
    else fx.kick = null;
  }
  ctx.drawImage(img, 0, 0, w, h);
  if (o.mark && W.hint && b.by === 1 && b.bounces === 0 && !b.net && W.phase === 'rally') {
    const k = (W.t * 2.5) % 1;
    ellipse(ctx, cam, W.hint.x, W.hint.z, 0.22, 'rgba(255,255,255,0.12)', 'rgba(255,255,255,0.7)', 1.5);
    ellipse(ctx, cam, W.hint.x, W.hint.z, 0.22 + 0.25 * k, null, 'rgba(255,255,255,' + (0.5 * (1 - k)).toFixed(2) + ')', 1.2);
  }
  drawFx(ctx, cam, fx, W, true); drawFx(ctx, cam, fx, W, false);
  if (!o.preview) timingRing(ctx, cam, W);
  trail(ctx, cam, W);
  fire(ctx, cam, fx, W);
  if (!o.preview) { aimGuide(ctx, cam, W, o); serveMeter(ctx, cam, W); }
  ctx.restore();
  texts(ctx, w, h, W, o);
  if (!o.preview) { hud(ctx, w, h, W, o); swipeOverlay(ctx, w, h, W, o); }
  return cam;
}
// Bollens svans (och glöd när den är snabb) utan själva bollen.
function trail(ctx, cam, W) {
  const b = W.ball, sp = Math.hypot(b.vx, b.vy, b.vz);
  if (W.trail.length > 1 && W.phase !== 'serve') {
    const col = TRAIL[b.spin] || '#fff'; ctx.lineCap = 'round';
    for (let i = 1; i < W.trail.length; i++) {
      const a = P(cam, ...W.trail[i - 1]), c = P(cam, ...W.trail[i]), k = i / W.trail.length;
      ctx.strokeStyle = col; ctx.globalAlpha = k * 0.55; ctx.lineWidth = Math.max(1, size(cam, b.spin === 'power' ? 0.18 : 0.09, c[2]) * k);
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(c[0], c[1]); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  if (sp > 16 && W.phase === 'rally') {
    const p = P(cam, b.x, b.y, b.z), r = Math.max(2.4, size(cam, 0.08, p[2])), g = ctx.createRadialGradient(p[0], p[1], r * 0.6, p[0], p[1], r * 3);
    g.addColorStop(0, b.spin === 'power' ? 'rgba(255,90,60,0.45)' : 'rgba(240,255,120,0.3)'); g.addColorStop(1, 'rgba(240,255,120,0)');
    ctx.fillStyle = g; ctx.fillRect(p[0] - r * 3, p[1] - r * 3, r * 6, r * 6);
  }
}

/* ---------- Texter: stora arkadtexter på ett snett band, mindre texter under ---------- */
// Sätter typsnittet och krymper det tills texten får plats i bredden max. Returnerar storleken.
function fitFont(ctx, txt, fs, max, style) {
  ctx.font = style + fs + 'px ' + FONT; const tw = ctx.measureText(txt).width;
  if (tw > max) { fs = Math.max(9, Math.floor(fs * max / tw)); ctx.font = style + fs + 'px ' + FONT; }
  return fs;
}
// Delar en text i rader som får plats i bredden max (med det typsnitt som är satt).
function wrap(ctx, txt, max) {
  const out = []; let line = '';
  for (const word of txt.split(' ')) { const t = line ? line + ' ' + word : word; if (line && ctx.measureText(t).width > max) { out.push(line); line = word; } else line = t; }
  if (line) out.push(line); return out;
}
function texts(ctx, w, h, W, o) {
  const now = W.t, act = W.msgs.filter((m) => now >= m.t0);
  const big = act.filter((m) => m.big).slice(-1)[0], small = act.filter((m) => !m.big).slice(-1)[0];
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const m of [big, small]) {
    if (!m) continue;
    const k = (now - m.t0) / m.dur, pop = Math.min(1, (now - m.t0) / 0.16), out = k > 0.82 ? (1 - k) / 0.18 : 1;
    const fs = Math.round((m.big ? Math.min(w * 0.13, 64) : Math.min(w * 0.065, 28)) * (o.preview ? 0.8 : 1));
    const y = m.big ? h * 0.36 : h * (o.preview ? 0.62 : 0.48), txt = tr(m.text), col = m.color || (m.big ? '#ffffff' : '#36d6e7');
    ctx.globalAlpha = clamp(out, 0, 1);
    const fit = fitFont(ctx, txt, fs, w * (m.big ? 0.88 : 0.84), 'italic 900 ');
    if (m.big) {   // bandet glider in från sidan
      const slide = (1 - ease(pop)) * w, bh = fit * 1.35, tw = ctx.measureText(txt).width;
      ctx.save(); ctx.translate(slide, 0);
      const g = ctx.createLinearGradient(0, 0, w, 0); g.addColorStop(0, 'rgba(5,6,26,0)'); g.addColorStop(0.2, 'rgba(5,6,26,0.78)'); g.addColorStop(0.8, 'rgba(5,6,26,0.78)'); g.addColorStop(1, 'rgba(5,6,26,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, y - bh / 2 + 6); ctx.lineTo(w, y - bh / 2 - 6); ctx.lineTo(w, y + bh / 2 - 6); ctx.lineTo(0, y + bh / 2 + 6); ctx.closePath(); ctx.fill();
      ctx.fillStyle = col; ctx.globalAlpha *= 0.9;
      ctx.fillRect(w / 2 - tw / 2 - fit * 0.4, y + bh / 2 - 6 - 3, tw + fit * 0.8, 3); ctx.globalAlpha = clamp(out, 0, 1);
      const tg = ctx.createLinearGradient(0, y - fit / 2, 0, y + fit / 2); tg.addColorStop(0, '#ffffff'); tg.addColorStop(1, col);
      ctx.lineWidth = Math.max(3, fit * 0.14); ctx.strokeStyle = 'rgba(5,6,26,0.9)'; ctx.strokeText(txt, w / 2, y);
      ctx.fillStyle = tg; ctx.fillText(txt, w / 2, y);
      ctx.restore();
    } else {
      const s = 0.6 + 0.4 * ease(pop); ctx.save(); ctx.translate(w / 2, y); ctx.scale(s, s);
      ctx.lineWidth = Math.max(3, fit * 0.16); ctx.strokeStyle = 'rgba(5,6,26,0.85)'; ctx.strokeText(txt, 0, 0);
      ctx.fillStyle = col; ctx.fillText(txt, 0, 0); ctx.restore();
    }
    ctx.globalAlpha = 1;
  }
}

function rrect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }

// Poängtavlan överst, servefarten, kraftmätaren och tips nederst.
function hud(ctx, w, h, W, o) {
  const m = W.m, c = call(m), srv = server(m), names = o.names || ['DU', 'DATORN'];
  const pts = c.deuce ? ['40', '40'] : c.adv != null ? (c.adv === 0 ? ['AD', ''] : ['', 'AD']) : [c.a, c.b];
  const fs = Math.round(clamp(w * 0.038, 12, 17)), rowH = fs * 1.6, bw = fs * 13, x0 = (w - bw) / 2, y0 = Math.max(4, (o.top || 0) - rowH * 2 - 6);
  const g = ctx.createLinearGradient(0, y0, 0, y0 + rowH * 2); g.addColorStop(0, 'rgba(22,28,74,0.92)'); g.addColorStop(1, 'rgba(5,6,26,0.92)');
  rrect(ctx, x0, y0, bw, rowH * 2, 8); ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = 'rgba(200,240,60,0.6)'; ctx.lineWidth = 1; ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.fillRect(x0 + 6, y0 + rowH, bw - 12, 1);
  // kolumnen för game och poäng
  ctx.fillStyle = 'rgba(255,210,63,0.12)'; ctx.fillRect(x0 + bw * 0.64, y0 + 3, bw * 0.13, rowH * 2 - 6);
  ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.fillRect(x0 + bw * 0.79, y0 + 3, bw * 0.17, rowH * 2 - 6);
  ctx.textBaseline = 'middle';
  for (const i of [0, 1]) {
    const y = y0 + rowH * (i + 0.5), lead = m.g[i] > m.g[1 - i];
    ctx.fillStyle = lookOf(W, i).shirt; ctx.fillRect(x0 + 7, y - fs * 0.45, 4, fs * 0.9);
    ctx.font = '800 ' + fs + 'px ' + FONT; ctx.textAlign = 'left'; ctx.fillStyle = '#e8ecff'; ctx.fillText(i === 0 || names[i] === 'DATORN' ? tr(names[i]) : names[i], x0 + 17, y, bw * 0.52 - 17);   // namnen översätts inte
    if (srv === i && m.over < 0) { ctx.fillStyle = '#e9ff52'; ctx.beginPath(); ctx.arc(x0 + bw * 0.57, y, fs * 0.27, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = '#6d7a10'; ctx.lineWidth = 1; ctx.stroke(); }
    ctx.textAlign = 'center'; ctx.fillStyle = lead ? '#ffd23f' : '#d8c070'; ctx.fillText(String(m.g[i]), x0 + bw * 0.705, y);
    ctx.fillStyle = '#ffffff'; ctx.fillText(m.over < 0 ? pts[i] : '', x0 + bw * 0.875, y);
  }
  if (m.tb && m.over < 0) { ctx.font = '800 ' + Math.round(fs * 0.62) + 'px ' + FONT; ctx.fillStyle = '#ff8a7d'; ctx.textAlign = 'center'; ctx.fillText(tr('TIEBREAK'), x0 + bw / 2, y0 + rowH * 2 + fs * 0.55); }
  // fart på serven
  if (W.kmh && W.ball.serve && W.phase !== 'serve' && W.t - (W.pt || 0) < 2.2) {
    const t = W.kmh + ' km/h'; ctx.font = 'italic 900 ' + fs + 'px ' + FONT; const tw = ctx.measureText(t).width + fs;
    rrect(ctx, w - tw - 10, y0 + rowH * 2 + 8, tw, fs * 1.6, fs * 0.8); ctx.fillStyle = 'rgba(5,6,26,0.8)'; ctx.fill(); ctx.strokeStyle = '#ffd23f'; ctx.stroke();
    ctx.fillStyle = '#ffd23f'; ctx.textAlign = 'center'; ctx.fillText(t, w - tw / 2 - 10, y0 + rowH * 2 + 8 + fs * 0.82);
  }
  // kraftmätaren i tio delar
  const mw = Math.min(w * 0.5, 240), mh = 9, mx = (w - mw) / 2, my = h - (o.bottom || 0) + 14, full = W.meter >= 1, n = 10, gap = 2, sw = (mw - gap * (n - 1)) / n;
  rrect(ctx, mx - 4, my - 4, mw + 8, mh + 8, 6); ctx.fillStyle = 'rgba(5,6,26,0.75)'; ctx.fill();
  for (let i = 0; i < n; i++) {
    const on = W.meter * n - i, x = mx + i * (sw + gap);
    ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.fillRect(x, my, sw, mh);
    if (on > 0) { ctx.fillStyle = full ? (Math.sin(W.t * 12) > 0 ? '#ff4a3d' : '#ffb36b') : i < 4 ? '#36d6e7' : i < 8 ? '#7cf29a' : '#ffd23f'; ctx.fillRect(x, my, sw * Math.min(1, on), mh); }
  }
  if (full) { ctx.shadowColor = '#ff4a3d'; ctx.shadowBlur = 12; ctx.strokeStyle = '#ff4a3d'; ctx.lineWidth = 1.5; rrect(ctx, mx - 4, my - 4, mw + 8, mh + 8, 6); ctx.stroke(); ctx.shadowBlur = 0; }
  ctx.font = '800 ' + Math.round(fs * 0.75) + 'px ' + FONT; ctx.textAlign = 'center'; ctx.fillStyle = full ? '#ff8a7d' : '#9fb0d8';
  ctx.fillText(tr(full ? 'KRAFTSLAG: SVEP UPPÅT' : 'KRAFT'), w / 2, my + mh + fs * 0.95, w - 20);
  if (o.tip) {
    const t = tr(o.tip), tf = Math.round(fs * 0.88); ctx.font = '600 ' + tf + 'px ' + FONT;
    const lines = wrap(ctx, t, w - 44), lh = tf * 1.3, tw = Math.min(w - 16, Math.max(...lines.map((l) => ctx.measureText(l).width)) + fs * 1.4), th = lines.length * lh + tf * 0.5, ty = my - 12 - th;
    rrect(ctx, (w - tw) / 2, ty, tw, th, Math.min(fs * 0.8, th / 2)); ctx.fillStyle = 'rgba(5,6,26,0.75)'; ctx.fill();
    ctx.fillStyle = '#e8ecff'; lines.forEach((l, j) => ctx.fillText(l, w / 2, ty + tf * 0.25 + lh * (j + 0.5), w - 30));
  }
}
