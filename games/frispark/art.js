// games/frispark/art.js – Skruvskott: kameran (bakom bollen, mot målet), 2D-lagret ovanpå 3D-bilden (siktet med
// skruven, måltavlorna i 2D-reserven, bollens svans, texter, poäng, vind, fingerspåret) och en enkel 2D-reserv om WebGL2 saknas.
import { GOAL, R, BOX, path, crossing, launch, newBall } from './physics.js';
import { joints } from './rig.js';
import { spread, KICKS, BOARDS, BOARD_Z } from './engine.js';

const tr = (s) => (self.I18N && self.I18N.tr ? self.I18N.tr(s) : s);
const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = (k) => 1 - Math.pow(1 - clamp(k, 0, 1), 3);

/* ---------- Kameran ---------- */
// Ögat står bakom bollen, lite åt höger, och tittar mot målet. Lutning och brännvidd väljs så att bollen hamnar
// nederst och målet (med marginal) får plats i bredden.
const memo = new Map();
export function camera(W, w, h, o = {}) {
  const key = [W.n, W.seed, w, h, o.top | 0, o.bottom | 0].join();
  let base = memo.get(key);
  if (!base) {
    const S = W.ball0, f = W.f, rt = W.rt;
    const eye = [S.x - f[0] * 6.3 - rt[0] * 0.15, 2.4, S.z - f[1] * 6.3 - rt[1] * 0.15];
    const yaw = Math.atan2(-eye[0] * 0.95, -eye[2]);
    const Fh = [Math.sin(yaw), Math.cos(yaw)], dh = (x, z) => (x - eye[0]) * Fh[0] + (z - eye[2]) * Fh[1];
    const ab = Math.atan2(eye[1] - R, dh(S.x, S.z)), Dg = dh(0, 0), ag = Math.atan2(eye[1] - GOAL.h - 0.25, Dg);
    const top = o.top || 0, bot = o.bottom || 0, cy = h / 2;
    const yb = h - bot - h * 0.1, yg = top + (h - top - bot) * 0.3;
    let F = (yb - yg) / (ab - ag);
    const Fw = (w * 0.4) * Dg / (GOAL.hw + 1.4);
    if (F > Fw) F = Fw;
    const th = ab - Math.atan((yb - cy) / F);
    base = { eye, yaw, th, F, cx: w / 2, cy, w, h };
    if (memo.size > 8) memo.clear();
    memo.set(key, base);
  }
  // under skottet följer kameran bollen en bit
  const b = W.ball, k = W.kickT > 0 ? ease((W.t - W.kickT) / 0.9) * 0.2 : 0;
  // framåt högst 1,5 m (så att kameran inte går förbi skytten), i sidled mer
  const dx = b.x - W.ball0.x, dz = b.z - W.ball0.z, fw = Math.min(1.5, (dx * W.f[0] + dz * W.f[1]) * k), sd = (dx * W.rt[0] + dz * W.rt[1]) * k * 1.6;
  const eye = [base.eye[0] + W.f[0] * fw + W.rt[0] * sd, base.eye[1] + Math.max(0, b.y - 1) * k * 0.3, base.eye[2] + W.f[1] * fw + W.rt[1] * sd];
  return frameOf({ ...base, eye });
}
function frameOf(c) {
  const sy = Math.sin(c.yaw), cyw = Math.cos(c.yaw), st = Math.sin(c.th), ct = Math.cos(c.th);
  c.Fv = [sy * ct, -st, cyw * ct]; c.Rv = [-cyw, 0, sy]; c.Uv = [sy * st, ct, cyw * st];
  return c;
}
export function P(c, x, y, z) {
  const dx = x - c.eye[0], dy = y - c.eye[1], dz = z - c.eye[2];
  const d = dx * c.Fv[0] + dy * c.Fv[1] + dz * c.Fv[2], rx = dx * c.Rv[0] + dz * c.Rv[2], uy = dx * c.Uv[0] + dy * c.Uv[1] + dz * c.Uv[2];
  const dd = Math.max(0.05, d);
  return [c.cx + c.F * rx / dd, c.cy - c.F * uy / dd, d];
}
// Matriserna för WebGL (samma projektion som P).
export function glMatrices(c, near = 0.25, far = 260) {
  const e = c.eye, Rv = c.Rv, Uv = c.Uv, F = c.Fv, dt = (a) => a[0] * e[0] + a[1] * e[1] + a[2] * e[2];
  const V = new Float32Array([Rv[0], Uv[0], -F[0], 0, Rv[1], Uv[1], -F[1], 0, Rv[2], Uv[2], -F[2], 0, -dt(Rv), -dt(Uv), dt(F), 1]);
  const A = -(far + near) / (far - near), B = -2 * far * near / (far - near);
  const Pm = new Float32Array([2 * c.F / c.w, 0, 0, 0, 0, 2 * c.F / c.h, 0, 0, -(2 * c.cx / c.w - 1), -(1 - 2 * c.cy / c.h), A, -1, 0, 0, B, 0]);
  return { V, P: Pm };
}
// Svepets riktning på skärmen → x i målets plan: strålen från bollen på skärmen skär linjen mellan stolparna.
export function aimX(c, W, dx, dy) {
  const b = P(c, W.ball0.x, R, W.ball0.z), a = P(c, -GOAL.hw, 1.2, 0), q = P(c, GOAL.hw, 1.2, 0);
  const ex = q[0] - a[0], ey = q[1] - a[1], den = dx * ey - dy * ex;
  if (Math.abs(den) < 1e-6) return 0;
  const s = ((a[0] - b[0]) * dy - (a[1] - b[1]) * dx) / den;
  return -GOAL.hw + 2 * GOAL.hw * s;
}

/* ---------- Effekter ---------- */
export function makeFx() { return { parts: [], flash: 0, shake: null }; }
export function fxEvent(fx, W, e) {
  const b = W.ball, r = Math.random;
  if (e.k === 'kick') { for (let i = 0; i < 12; i++) fx.parts.push({ x: W.ball0.x, y: 0.05, z: W.ball0.z, vx: (r() - 0.5) * 2, vy: 1 + r() * 2, vz: (r() - 0.5) * 2, t: W.t, life: 0.5, c: r() < 0.5 ? '#5f9a32' : '#8cc45a', s: 0.04 }); if (e.pw > 0.8) fx.shake = { t: W.t, a: 5 }; }
  else if (e.k === 'post') { fx.shake = { t: W.t, a: 7 }; for (let i = 0; i < 14; i++) fx.parts.push({ x: b.x, y: b.y, z: b.z, vx: (r() - 0.5) * 5, vy: r() * 4, vz: (r() - 0.5) * 5, t: W.t, life: 0.4, c: '#ffffff', s: 0.025 }); }
  else if (e.k === 'wall' || e.k === 'save') { for (let i = 0; i < 10; i++) fx.parts.push({ x: b.x, y: b.y, z: b.z, vx: (r() - 0.5) * 4, vy: r() * 3, vz: (r() - 0.5) * 4, t: W.t, life: 0.35, c: '#ffffff', s: 0.03 }); }
  else if (e.k === 'result' && e.kind === 'goal') {
    fx.flash = W.t; fx.shake = { t: W.t, a: 6 };
    const cols = ['#ffd23f', '#36d6e7', '#ff5fa2', '#c8f03c', '#ffffff'];
    for (let i = 0; i < 70; i++) fx.parts.push({ x: (r() - 0.5) * 14, y: 4 + r() * 6, z: -2 - r() * 10, vx: (r() - 0.5) * 3, vy: 1 + r() * 4, vz: 2 + r() * 4, t: W.t, life: 2.2, c: cols[i % cols.length], s: 0.06, conf: true });
  }
}
function drawFx(ctx, c, fx, W) {
  fx.parts = fx.parts.filter((p) => W.t - p.t < p.life);
  for (const p of fx.parts) {
    const t = W.t - p.t, g = p.conf ? 2.5 : 9.8;
    const x = p.x + p.vx * t, y = Math.max(0.02, p.y + p.vy * t - 0.5 * g * t * t), z = p.z + p.vz * t, q = P(c, x, y, z);
    if (q[2] < 0.3) continue;
    const s = Math.max(1.2, c.F * p.s / q[2]);
    ctx.globalAlpha = clamp(1 - t / p.life, 0, 1); ctx.fillStyle = p.c;
    if (p.conf) { ctx.save(); ctx.translate(q[0], q[1]); ctx.rotate(t * 8 + p.x); ctx.fillRect(-s, -s * 0.5, s * 2, s); ctx.restore(); }
    else { ctx.beginPath(); ctx.arc(q[0], q[1], s, 0, Math.PI * 2); ctx.fill(); }
  }
  ctx.globalAlpha = 1;
}

/* ---------- Ritningen ---------- */
// o: { gl (3D-ritaren), top, bottom, preview, swipe (fingerspår), aim (skottet som svepet visar), tip, best }
export function draw(ctx, w, h, W, fx, o = {}) {
  const c = camera(W, w, h, o);
  ctx.save();
  if (fx.shake) { const k = (W.t - fx.shake.t) / 0.35; if (k < 1 && k >= 0) { const a = fx.shake.a * (1 - k); ctx.translate((Math.random() - 0.5) * a, (Math.random() - 0.5) * a); } else fx.shake = null; }
  const img = o.gl ? o.gl.draw(W, c, w, h, ctx.getTransform ? ctx.getTransform().a || 1 : 1) : null;
  if (img) ctx.drawImage(img, 0, 0, w, h); else flat(ctx, w, h, W, c);
  if (!img) { boards2d(ctx, c, W); shards2d(ctx, c, W); }
  trail(ctx, c, W);
  drawFx(ctx, c, fx, W);
  if (o.aim && W.phase === 'aim') aimGuide(ctx, c, W, o.aim);
  ctx.restore();
  if (fx.flash && W.t - fx.flash < 0.25) { ctx.fillStyle = 'rgba(255,255,240,' + (0.35 * (1 - (W.t - fx.flash) / 0.25)).toFixed(3) + ')'; ctx.fillRect(0, 0, w, h); }
  texts(ctx, w, h, W, o);
  if (!o.preview) { hud(ctx, w, h, W, o); swipeOverlay(ctx, w, h, o); }
  return c;
}

// Måltavlorna (bara i 2D-reserven; i 3D är de modeller) och splittret när en går sönder (båda lägena).
function boards2d(ctx, c, W) {
  BOARDS.forEach((B, i) => {
    if (!(W.boards >> i & 1)) return;
    const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => P(c, B.x + a * B.s, B.y + b * B.s, BOARD_Z));
    ctx.beginPath(); q.forEach((p, k) => (k ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath();
    ctx.fillStyle = 'rgba(230,40,60,0.85)'; ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
    const m = P(c, B.x, B.y, BOARD_Z); ctx.fillStyle = '#fff'; ctx.font = '900 ' + Math.round(clamp(c.F * 0.3 / m[2], 8, 14)) + 'px ' + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('+' + B.pts, m[0], m[1]);
  });
}
function shards2d(ctx, c, W) {
  const cols = ['#e8344a', '#ffffff', '#ffd23f'];
  for (const p of W.shards) {
    const q = P(c, p.x, p.y, p.z); if (q[2] < 0.3) continue;
    const s = Math.max(1.5, c.F * p.s / q[2]); ctx.save(); ctx.translate(q[0], q[1]); ctx.rotate(p.a); ctx.fillStyle = cols[p.c]; ctx.fillRect(-s / 2, -s / 2, s, s * 0.6); ctx.restore();
  }
}
// Siktet: början av banan (med skruven) och ett ungefärligt område i målets plan.
function aimGuide(ctx, c, W, g) {
  const p = W.plan(g), b0 = { ...newBall(W.ball0.x, W.ball0.z), ...launch(W.ball0, p.yaw, p.elev, p.speed), curl: p.curl };
  const pts = path(b0, W.wind, 3, 2), cr = crossing(b0, W.wind, 0), n = Math.max(2, Math.floor(pts.length * 0.62));
  ctx.lineCap = 'round';
  for (let i = 1; i < n; i += 2) {
    const a = P(c, ...pts[i - 1]), q = P(c, ...pts[i]), k = 1 - i / n;
    ctx.strokeStyle = 'rgba(255,255,255,' + (0.85 * k).toFixed(3) + ')'; ctx.lineWidth = Math.max(1.5, c.F * 0.06 / q[2]);
    ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(q[0], q[1]); ctx.stroke();
  }
  if (cr) {
    const sp = spread(g), D = W.D, rx = Math.max(0.25, D * sp.yaw * 1.8), ry = Math.max(0.2, D * sp.elev * 1.8);
    const q = P(c, cr.x, cr.y, 0), sx = c.F * rx / q[2], sy = c.F * ry / q[2];
    const gr = ctx.createRadialGradient(q[0], q[1], 0, q[0], q[1], Math.max(sx, sy));
    gr.addColorStop(0, 'rgba(255,255,255,0.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.save(); ctx.translate(q[0], q[1]); ctx.scale(1, sy / Math.max(sx, sy)); ctx.translate(-q[0], -q[1]);
    ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(q[0], q[1], Math.max(sx, sy), 0, Math.PI * 2); ctx.fill(); ctx.restore();
  }
}
function trail(ctx, c, W) {
  const tr0 = W.trail; if (!tr0 || tr0.length < 2 || W.held) return;
  const sp = Math.hypot(W.ball.vx, W.ball.vy, W.ball.vz); if (sp < 6) return;
  ctx.lineCap = 'round';
  for (let i = 1; i < tr0.length; i++) {
    const a = P(c, tr0[i - 1][0], tr0[i - 1][1], tr0[i - 1][2]), q = P(c, tr0[i][0], tr0[i][1], tr0[i][2]), k = i / tr0.length;
    if (q[2] < 0.5) continue;
    ctx.strokeStyle = Math.abs(W.ball.curl) > 3 ? 'rgba(54,214,231,' + (0.5 * k).toFixed(3) + ')' : 'rgba(255,255,255,' + (0.45 * k).toFixed(3) + ')';
    ctx.lineWidth = Math.max(1, c.F * 0.12 * k / q[2]); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(q[0], q[1]); ctx.stroke();
  }
}

/* ---------- Texter, poäng, vind och fingerspår ---------- */
function fitFont(ctx, txt, fs, max, style) {
  ctx.font = style + fs + 'px ' + FONT; const tw = ctx.measureText(txt).width;
  if (tw > max) { fs = Math.max(9, Math.floor(fs * max / tw)); ctx.font = style + fs + 'px ' + FONT; }
  return fs;
}
function texts(ctx, w, h, W, o) {
  const now = W.t, act = W.texts.filter((m) => now >= m.t0);
  const big = act.filter((m) => m.big).slice(-1)[0], small = act.filter((m) => !m.big);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const m of [big, ...small.slice(-4)]) {
    if (!m) continue;
    const k = (now - m.t0) / m.dur, pop = Math.min(1, (now - m.t0) / 0.16), out = k > 0.8 ? (1 - k) / 0.2 : 1;
    const fs = Math.round((m.big ? Math.min(w * 0.14, 70) : Math.min(w * 0.06, 26)) * (o.preview ? 0.8 : 1));
    const y = h * m.y, txt = tr(m.text), col = m.color;
    ctx.globalAlpha = clamp(out, 0, 1);
    const fit = fitFont(ctx, txt, fs, w * (m.big ? 0.88 : 0.84), 'italic 900 ');
    if (m.big) {
      const slide = (1 - ease(pop)) * w, bh = fit * 1.35;
      ctx.save(); ctx.translate(slide, 0);
      const g = ctx.createLinearGradient(0, 0, w, 0); g.addColorStop(0, 'rgba(5,6,26,0)'); g.addColorStop(0.2, 'rgba(5,6,26,0.72)'); g.addColorStop(0.8, 'rgba(5,6,26,0.72)'); g.addColorStop(1, 'rgba(5,6,26,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, y - bh / 2 + 6); ctx.lineTo(w, y - bh / 2 - 6); ctx.lineTo(w, y + bh / 2 - 6); ctx.lineTo(0, y + bh / 2 + 6); ctx.closePath(); ctx.fill();
      const tg = ctx.createLinearGradient(0, y - fit / 2, 0, y + fit / 2); tg.addColorStop(0, '#ffffff'); tg.addColorStop(1, col);
      ctx.lineWidth = Math.max(3, fit * 0.14); ctx.strokeStyle = 'rgba(5,6,26,0.9)'; ctx.strokeText(txt, w / 2, y);
      ctx.fillStyle = tg; ctx.fillText(txt, w / 2, y); ctx.restore();
    } else {
      const s = 0.6 + 0.4 * ease(pop); ctx.save(); ctx.translate(w / 2, y); ctx.scale(s, s);
      ctx.lineWidth = Math.max(3, fit * 0.16); ctx.strokeStyle = 'rgba(5,6,26,0.85)'; ctx.strokeText(txt, 0, 0);
      ctx.fillStyle = col; ctx.fillText(txt, 0, 0); ctx.restore();
    }
    ctx.globalAlpha = 1;
  }
}
function rrect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
function hud(ctx, w, h, W, o) {
  const fs = Math.round(clamp(w * 0.038, 12, 17)), bw = Math.min(w - 112, fs * 15), x0 = (w - bw) / 2, y0 = 8, bh = fs * 3.1;
  const g = ctx.createLinearGradient(0, y0, 0, y0 + bh); g.addColorStop(0, 'rgba(22,28,74,0.92)'); g.addColorStop(1, 'rgba(5,6,26,0.92)');
  rrect(ctx, x0, y0, bw, bh, 9); ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = 'rgba(255,176,32,0.65)'; ctx.lineWidth = 1; ctx.stroke();
  ctx.textBaseline = 'middle';
  const l1 = W.mode === 'arcade' ? tr('Frispark') + ' ' + Math.min(W.n + 1, KICKS) + '/' + KICKS : tr('Mål i rad') + ' ' + W.goals;
  ctx.textAlign = 'left'; ctx.font = '700 ' + Math.round(fs * 0.82) + 'px ' + FONT; ctx.fillStyle = '#a9b3d8'; ctx.fillText(l1, x0 + 12, y0 + bh * 0.3, bw * 0.6);
  ctx.font = 'italic 900 ' + Math.round(fs * 1.35) + 'px ' + FONT; ctx.fillStyle = '#ffffff'; ctx.fillText(String(W.mode === 'arcade' ? W.score : W.goals), x0 + 12, y0 + bh * 0.68, bw * 0.5);
  ctx.textAlign = 'right';
  if (W.combo > 0 && W.mode === 'arcade') { ctx.font = 'italic 900 ' + Math.round(fs * 1.2) + 'px ' + FONT; ctx.fillStyle = '#ffd23f'; ctx.fillText('×' + Math.min(3, 1 + W.combo), x0 + bw - 12, y0 + bh * 0.66); }
  if (o.best != null) { ctx.font = '700 ' + Math.round(fs * 0.78) + 'px ' + FONT; ctx.fillStyle = '#a9b3d8'; ctx.fillText(tr('Rekord') + ' ' + o.best, x0 + bw - 12, y0 + bh * 0.3, bw * 0.45); }
  // vind och fart under tavlan
  let y = y0 + bh + 8;
  const pill = (txt, col) => { ctx.font = '800 ' + Math.round(fs * 0.85) + 'px ' + FONT; const tw = ctx.measureText(txt).width + 18; rrect(ctx, w - tw - 8, y, tw, fs * 1.6, fs * 0.8); ctx.fillStyle = 'rgba(5,6,26,0.75)'; ctx.fill(); ctx.textAlign = 'center'; ctx.fillStyle = col; ctx.fillText(txt, w - tw / 2 - 8, y + fs * 0.8); y += fs * 1.6 + 5; };
  if (W.wind) pill((W.wind < 0 ? '← ' : '') + tr('Vind') + ' ' + Math.abs(W.wind).toFixed(1) + ' m/s' + (W.wind > 0 ? ' →' : ''), '#9fe8ff');
  if (W.kickT > 0 && W.phase !== 'aim') pill(W.kmh + ' km/h', '#ffd23f');
  if (o.tip) {
    ctx.font = '700 ' + fs + 'px ' + FONT; ctx.textAlign = 'center';
    const tw = Math.min(w - 24, ctx.measureText(tr(o.tip)).width + 26), th = fs * 2.1, ty = h - (o.bottom || 0) - th - 10;
    rrect(ctx, (w - tw) / 2, ty, tw, th, th / 2); ctx.fillStyle = 'rgba(5,6,26,0.78)'; ctx.fill(); ctx.strokeStyle = 'rgba(255,176,32,0.5)'; ctx.stroke();
    ctx.fillStyle = '#fff3d6'; ctx.fillText(tr(o.tip), w / 2, ty + th / 2, tw - 18);
  }
}
function swipeOverlay(ctx, w, h, o) {
  const s = o.swipe; if (!s || s.pts.length < 2) return;
  const a = s.live ? 1 : clamp(1 - s.age, 0, 1); if (a <= 0) return;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const [lw, col] of [[14, 'rgba(255,176,32,' + (0.25 * a) + ')'], [5, 'rgba(255,255,255,' + (0.9 * a) + ')']]) {
    ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.beginPath();
    s.pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.stroke();
  }
  if (s.label) {
    const p = s.pts[s.pts.length - 1], fs = Math.round(clamp(w * 0.04, 12, 17));
    ctx.font = 'italic 900 ' + fs + 'px ' + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom'; ctx.globalAlpha = a;
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(5,6,26,0.85)'; ctx.strokeText(tr(s.label), clamp(p[0], 60, w - 60), p[1] - 14);
    ctx.fillStyle = '#ffd23f'; ctx.fillText(tr(s.label), clamp(p[0], 60, w - 60), p[1] - 14); ctx.globalAlpha = 1;
  }
}

/* ---------- 2D-reserv (utan WebGL2): planen, målet, spelarna och bollen ritas med enkel projektion ---------- */
function poly(ctx, c, pts) {   // klipp mot planet framför kameran
  const cam = pts.map((p) => [p, (p[0] - c.eye[0]) * c.Fv[0] + (p[1] - c.eye[1]) * c.Fv[1] + (p[2] - c.eye[2]) * c.Fv[2]]), out = [], NEAR = 0.3;
  for (let i = 0; i < cam.length; i++) {
    const [a, da] = cam[i], [b, db] = cam[(i + 1) % cam.length];
    if (da >= NEAR) out.push(a);
    if ((da >= NEAR) !== (db >= NEAR)) { const k = (NEAR - da) / (db - da); out.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]); }
  }
  if (out.length < 3) return false;
  ctx.beginPath(); out.forEach((p, i) => { const q = P(c, ...p); if (i) ctx.lineTo(q[0], q[1]); else ctx.moveTo(q[0], q[1]); }); ctx.closePath();
  return true;
}
function line3(ctx, c, a, b, wd, col) { if (poly(ctx, c, [a, b, b])) { ctx.strokeStyle = col; ctx.lineWidth = wd; ctx.stroke(); } }
function flat(ctx, w, h, W, c) {
  const sky = ctx.createLinearGradient(0, 0, 0, h * 0.5); sky.addColorStop(0, '#05061a'); sky.addColorStop(1, '#1b1f45');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);
  if (poly(ctx, c, [[-60, 0, -5], [60, 0, -5], [60, 14, -22], [-60, 14, -22]])) { ctx.fillStyle = '#2a2430'; ctx.fill(); }
  for (let i = 0; i < 260; i++) { const x = ((i * 37) % 120) - 60, k = ((i * 53) % 100) / 100, q = P(c, x, 1 + k * 12, -6 - k * 15); if (q[2] > 1) { ctx.fillStyle = ['#e8e4dc', '#b43a3a', '#2f4a7a', '#e0b84c', '#36d6e7'][i % 5]; ctx.fillRect(q[0], q[1], 2, 2); } }
  for (let i = -2; i < 14; i++) { if (poly(ctx, c, [[-60, 0, i * 5], [60, 0, i * 5], [60, 0, i * 5 + 5], [-60, 0, i * 5 + 5]])) { ctx.fillStyle = i % 2 ? '#3f7d2a' : '#468a2f'; ctx.fill(); } }
  if (poly(ctx, c, [[-40, 0.9, -3.8], [40, 0.9, -3.8], [40, 0, -3.8], [-40, 0, -3.8]])) { ctx.fillStyle = '#7a1620'; ctx.fill(); }
  const lw = 'rgba(255,255,255,0.85)';
  for (const [a, b] of [[[-40, 0, 0], [40, 0, 0]], [[-BOX.hw, 0, 0], [-BOX.hw, 0, BOX.d]], [[BOX.hw, 0, 0], [BOX.hw, 0, BOX.d]], [[-BOX.hw, 0, BOX.d], [BOX.hw, 0, BOX.d]], [[-BOX.shw, 0, 0], [-BOX.shw, 0, BOX.sd]], [[BOX.shw, 0, 0], [BOX.shw, 0, BOX.sd]], [[-BOX.shw, 0, BOX.sd], [BOX.shw, 0, BOX.sd]]]) line3(ctx, c, a, b, 1.5, lw);
  // nätet och ramen
  ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 1;
  for (let i = 0; i <= 12; i++) { const x = -GOAL.hw + i * GOAL.hw / 6; line3(ctx, c, [x, 0, -GOAL.back], [x, GOAL.h, -GOAL.back], 1, 'rgba(255,255,255,0.25)'); }
  for (let i = 0; i <= 5; i++) { const y = i * GOAL.h / 5; line3(ctx, c, [-GOAL.hw, y, -GOAL.back], [GOAL.hw, y, -GOAL.back], 1, 'rgba(255,255,255,0.25)'); }
  const pw = Math.max(2, c.F * 0.12 / Math.max(1, W.D + 4));
  line3(ctx, c, [-GOAL.hw - 0.06, 0, 0], [-GOAL.hw - 0.06, GOAL.h + 0.06, 0], pw, '#f4f4f4'); line3(ctx, c, [GOAL.hw + 0.06, 0, 0], [GOAL.hw + 0.06, GOAL.h + 0.06, 0], pw, '#f4f4f4');
  line3(ctx, c, [-GOAL.hw - 0.06, GOAL.h + 0.06, 0], [GOAL.hw + 0.06, GOAL.h + 0.06, 0], pw, '#f4f4f4');
  // spelarna längst bort först
  const ppl = W.poses().map((p) => ({ ...p, J: joints(p.P) })).sort((a, b) => P(c, ...b.J.pelvis)[2] - P(c, ...a.J.pelvis)[2]);
  const b = W.ball, bq = P(c, b.x, b.y, b.z), bd = bq[2];
  let ballDrawn = false;
  const ball = () => {
    const sq = P(c, b.x, 0.01, b.z); if (sq[2] < 0.3 || bd < 0.3) return;
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.ellipse(sq[0], sq[1], c.F * R / sq[2], c.F * R * 0.35 / sq[2], 0, 0, Math.PI * 2); ctx.fill();
    const r = Math.max(2, c.F * R / bd); ctx.fillStyle = '#f6f6f6'; ctx.beginPath(); ctx.arc(bq[0], bq[1], r, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = '#333'; ctx.lineWidth = 1; ctx.stroke();
    ballDrawn = true;
  };
  for (const p of ppl) {
    if (!ballDrawn && P(c, ...p.J.pelvis)[2] < bd) ball();
    stick(ctx, c, p);
  }
  if (!ballDrawn) ball();
}
function stick(ctx, c, p) {
  const J = p.J, K = p.kit, seg = (a, b, r, col) => { const q = P(c, ...a), s = P(c, ...b); if (q[2] < 0.3 || s[2] < 0.3) return; ctx.strokeStyle = col; ctx.lineWidth = Math.max(1.5, c.F * r * 2 / ((q[2] + s[2]) / 2)); ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(q[0], q[1]); ctx.lineTo(s[0], s[1]); ctx.stroke(); };
  const sq = P(c, J.pelvis[0], 0.01, J.pelvis[2]);
  if (sq[2] > 0.3) { ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.ellipse(sq[0], sq[1], c.F * 0.35 / sq[2], c.F * 0.12 / sq[2], 0, 0, Math.PI * 2); ctx.fill(); }
  for (const L of J.legs) { seg(L.hip, L.knee, 0.075, p.skin); seg(L.knee, L.ankle, 0.06, K.socks); seg(L.ankle, L.toe, 0.05, K.shoe); }
  seg(J.pelvis, J.chest, 0.17, K.shirt); seg(J.legs[0].hip, J.legs[1].hip, 0.1, K.shorts);
  for (const A of J.arms) { seg(A.sh, A.el, 0.055, K.sleeve); seg(A.el, A.ha, 0.045, K.gloves && p.who === 'keeper' ? K.sleeve : p.skin); if (K.gloves) seg(A.ha, A.ha, 0.07, K.gloves); }
  seg(J.neck, J.head, 0.11, p.skin); seg(J.head, [J.head[0], J.head[1] + 0.05, J.head[2]], 0.1, p.hair);
}
