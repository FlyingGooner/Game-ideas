// render.js – Canvas 2D: bakgrunden i menyn (stjärnfält och en roterande trådmodell), introt och brus i tomma fack.
// Egen stil: trådmodeller med glöd, hörnen avrundas till hela pixlar (som gamla 3D-spel) och allt ritas i låg upplösning.
const PHI = (1 + Math.sqrt(5)) / 2;
// Ikosaedern: 12 hörn, 30 kanter (hörn på avståndet 2 från varandra)
export const VERTS = [];
for (const a of [-1, 1]) for (const b of [-1, 1]) VERTS.push([0, a, b * PHI], [a, b * PHI, 0], [b * PHI, 0, a]);
export const EDGES = [];
for (let i = 0; i < VERTS.length; i++) for (let j = i + 1; j < VERTS.length; j++) {
  const [x, y, z] = VERTS[i], [u, v, w] = VERTS[j];
  if (Math.abs(Math.hypot(x - u, y - v, z - w) - 2) < 1e-6) EDGES.push([i, j]);
}

// Ett enkelt slumptal med frö, så att stjärnor och introts startpunkter blir likadana varje gång.
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32); }
const R = rng(7);
const STARS = Array.from({ length: 170 }, () => ({ x: R() * 2 - 1, y: R() * 2 - 1, z: R() }));
const SCATTER = VERTS.map(() => [R() * 8 - 4, R() * 8 - 4, R() * 6 - 3]);

function rot([x, y, z], ax, ay) {
  const cy = Math.cos(ay), sy = Math.sin(ay), cx = Math.cos(ax), sx = Math.sin(ax);
  const x1 = x * cy + z * sy, z1 = -x * sy + z * cy;
  return [x1, y * cx - z1 * sx, y * sx + z1 * cx];
}
// Perspektiv; hörnen avrundas till hela pixlar så att modellen "darrar" lite när den snurrar.
function proj([x, y, z], cx, cy, f) { const k = f / (z + 6); return [Math.round(cx + x * k), Math.round(cy + y * k), k]; }

function stars(ctx, w, h, t, speed = 0.05, alpha = 1) {
  for (const s of STARS) {
    const z = ((s.z - t * speed) % 1 + 1) % 1 || 1, k = 0.35 / z, x = Math.round(w / 2 + s.x * w * k), y = Math.round(h / 2 + s.y * h * k);
    if (x < 0 || y < 0 || x >= w || y >= h) continue;
    const b = Math.min(1, (1 - z) * 1.4) * alpha, sz = z < 0.25 ? 2 : 1;
    ctx.fillStyle = `rgba(220,235,255,${b.toFixed(2)})`; ctx.fillRect(x, y, sz, sz);
  }
}
function wire(ctx, pts, color, alpha = 1, width = 1) {
  ctx.save(); ctx.globalAlpha = alpha; ctx.strokeStyle = color; ctx.lineCap = 'round';
  ctx.lineWidth = width * 4; ctx.globalAlpha = alpha * 0.18; edges(ctx, pts);   // glöd
  ctx.lineWidth = width; ctx.globalAlpha = alpha; edges(ctx, pts);
  ctx.restore();
}
function edges(ctx, pts) { ctx.beginPath(); for (const [i, j] of EDGES) { ctx.moveTo(pts[i][0], pts[i][1]); ctx.lineTo(pts[j][0], pts[j][1]); } ctx.stroke(); }

// Menyns bakgrund: mörk himmel, stjärnor, golvrutnät som rör sig och en ikosaeder som snurrar i fackets färg.
export function drawBg(ctx, w, h, t, color) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#05061a'); g.addColorStop(0.6, '#0b0e24'); g.addColorStop(1, '#1a0f33');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  stars(ctx, w, h, t);
  // golvet: linjer som kommer mot betraktaren
  const hz = Math.round(h * 0.72);
  ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = 1;
  for (let i = 0; i < 9; i++) { const z = ((i - (t * 0.6) % 1) / 9), y = Math.round(hz + (h - hz) * z * z); ctx.globalAlpha = 0.08 + z * 0.3; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
  ctx.globalAlpha = 0.18;
  for (let i = -6; i <= 6; i++) { ctx.beginPath(); ctx.moveTo(Math.round(w / 2 + i * w * 0.05), hz); ctx.lineTo(Math.round(w / 2 + i * w * 0.4), h); ctx.stroke(); }
  ctx.restore();
  const f = Math.min(w, h) * 0.55, cx = w / 2, cy = h * 0.165;
  const pts = VERTS.map((v) => proj(rot(v, t * 0.37, t * 0.53), cx, cy, f));
  wire(ctx, pts, color, 0.55, Math.max(1, Math.round(w / 260)));
  // små satelliter som kretsar runt
  for (let i = 0; i < 5; i++) {
    const a = t * 0.8 + i * 1.2566, p = proj([Math.cos(a) * 3.2, Math.sin(a * 1.3) * 0.6, Math.sin(a) * 3.2], cx, cy, f);
    ctx.fillStyle = color; ctx.globalAlpha = 0.5 + 0.5 * Math.sin(t * 3 + i); const s = Math.max(1, Math.round(p[2] * 0.08));
    ctx.fillRect(p[0] - s, p[1] - s, s * 2, s * 2); ctx.globalAlpha = 1;
  }
}

// Introt (ca 2,4 s): punkter flyger ihop till en ikosaeder, kanterna tänds och det blixtrar. Klart → true.
export const INTRO_LEN = 2.4;
const ease = (x) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);
export function drawIntro(ctx, w, h, t) {
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h);
  stars(ctx, w, h, t, 0.25, Math.min(1, t / 1.2));
  const k = ease(t / 1.5), f = Math.min(w, h) * (0.9 + 0.4 * k), cx = w / 2, cy = h * 0.36, spin = t * 0.9 + (1 - k) * 3;
  const pts = VERTS.map((v, i) => proj(rot(v.map((c, j) => SCATTER[i][j] + (c - SCATTER[i][j]) * k), 0.4 + spin * 0.6, spin), cx, cy, f));
  ctx.fillStyle = '#bff6ff';
  for (const p of pts) { const s = Math.max(1, Math.round(p[2] * 0.06)); ctx.fillRect(p[0] - s, p[1] - s, s * 2, s * 2); }
  if (t > 1.1) wire(ctx, pts, '#36d6e7', Math.min(1, (t - 1.1) / 0.6), Math.max(1, Math.round(w / 220)));
  if (t > 1.7 && t < 2.3) { ctx.fillStyle = `rgba(255,255,255,${(1 - (t - 1.7) / 0.6) * 0.8})`; ctx.fillRect(0, 0, w, h); }
  return t >= INTRO_LEN;
}
// Efter introt: modellen snurrar vidare medan "Tryck för att starta" blinkar.
export function drawTitle(ctx, w, h, t) {
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h);
  stars(ctx, w, h, t, 0.25);
  const f = Math.min(w, h) * 1.3, pts = VERTS.map((v) => proj(rot(v, 0.4 + (t * 0.9) * 0.6, t * 0.9), w / 2, h * 0.36, f));
  wire(ctx, pts, '#36d6e7', 1, Math.max(1, Math.round(w / 220)));
}

// Brus i ett tomt fack (som en tv utan signal), med ett ljust band som rullar.
let noise = null;
export function drawStatic(ctx, w, h, t) {
  const nw = 80, nh = 60;
  if (!noise && typeof OffscreenCanvas === 'function') noise = new OffscreenCanvas(nw, nh);
  if (!noise && typeof document !== 'undefined') { noise = document.createElement('canvas'); noise.width = nw; noise.height = nh; }
  const n = noise.getContext('2d'), img = n.createImageData(nw, nh), d = img.data, band = ((t * 0.35) % 1.4 - 0.2) * nh;
  for (let y = 0; y < nh; y++) {
    const lift = Math.max(0, 1 - Math.abs(y - band) / 6) * 60;
    for (let x = 0; x < nw; x++) { const v = Math.min(255, (Math.random() * 150 + lift) | 0), i = (y * nw + x) * 4; d[i] = v * 0.85; d[i + 1] = v * 0.9; d[i + 2] = v; d[i + 3] = 255; }
  }
  n.putImageData(img, 0, 0);
  ctx.imageSmoothingEnabled = false; ctx.drawImage(noise, 0, 0, w, h);
}
