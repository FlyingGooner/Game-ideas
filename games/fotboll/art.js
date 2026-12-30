// games/fotboll/art.js – Ytterfot: kameran (högt bakom ditt lag, följer bollen, du anfaller uppåt), 2D-lagret
// ovanpå 3D-bilden (ringar under spelarna, siktet med bollens bana, bollens svans, texter, resultattavla, minikarta,
// fingerspåret) och en enkel 2D-reserv om WebGL2 saknas.
import { PITCH, GOAL, BOX, R, predict } from './physics.js';
import { joints } from './rig.js';

const tr = (s) => (self.I18N && self.I18N.tr ? self.I18N.tr(s) : s);
const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = (k) => 1 - Math.pow(1 - clamp(k, 0, 1), 3);
const TEAM_COL = ['#ff5a6e', '#6fa0ff'];

/* ---------- Kameran ---------- */
// Följer bollen mjukt; tittar längs planen mot motståndarnas mål (−z). Brännvidden väljs efter bredden.
let VIG = null;
export function camera(W, w, h, o = {}) {
  if (W.fk) return fkCamera(W, w, h, o);
  const b = W.ball, cs = W._cam || (W._cam = { x: b.x, z: b.z, t: W.t });
  const dt = clamp(W.t - cs.t, 0, 0.1); cs.t = W.t;
  const sc = W.state === 'goal' && W.t - W.stT > 0.7 && W.scorer, lead = W.state === 'play' ? 0.38 : 0, fz = sc ? sc.z : b.z + clamp(b.vz * lead, -7, 7), fx = sc ? sc.x : b.x + clamp(b.vx * lead, -5, 5);   // kameran ligger lite före bollen   // först nätet, sedan målskytten   // vid mål: kameran följer målskytten
  const tx = clamp(fx * (sc ? 1 : 0.75), -PITCH.hw + 12, PITCH.hw - 12), tz = clamp(fz, -PITCH.hl + (W.state === 'goal' ? 8 : 13), PITCH.hl - (W.state === 'goal' ? 8 : -4)), k = dt ? 1 - Math.exp(-dt * (sc ? 5 : 3.2)) : 1;
  cs.x += (tx - cs.x) * k; cs.z += (tz - cs.z) * k;
  const end = clamp((-28 - cs.z) / 12, 0, 1), look = [cs.x, 0, cs.z - (sc ? 3 : 7) + end * 2], hi0 = (o.preview ? 15 : 11.5) + end * 4, back0 = (o.preview ? 18 : 13.5) - end * 1.5;
  const gz = W.state === 'goal' ? Math.min(1, (W.t - W.stT) / 0.6) * Math.min(1, Math.max(0, 3.2 - (W.t - W.stT)) / 0.8) : 0, zm = 1 - 0.38 * gz * gz * (3 - 2 * gz), wide = (cs.w = (cs.w || 1) + (1 + Math.min(0.14, Math.max(0, Math.hypot(b.vx, b.vz) - 9) / 90) - (cs.w || 1)) * k * 0.6), hi = hi0 * zm * wide, back = back0 * zm * wide;   // snabb boll: lite bredare bild   // zoom in vid mål   // nära målet: högre och brantare, så att målet syns och inte läktaren
  const eye = [look[0], hi, look[2] + back];
  const th = Math.atan2(hi, back);
  const c = { eye, yaw: Math.PI, th, F: Math.min(w * 1.25, h * 0.68), cx: w / 2, cy: h * (o.preview ? 0.5 : 0.46), w, h };
  return frameOf(c);
}
// Frisparkarna: bakom bollen med blicken mot målet, lågt när frisparken ska tas, högre när spelet är igång.
function fkCamera(W, w, h, o) {
  const b = W.ball, set = W.state === 'kickoff', cs = W._cam || (W._cam = { x: b.x, z: b.z, t: W.t, hi: 5, back: 15, ah: 8, yaw: Math.PI });
  const dt = clamp(W.t - cs.t, 0, 0.1); cs.t = W.t;
  const snap = cs.try !== W.tryN; cs.try = W.tryN;
  const sc = W.state === 'goal' && W.t - W.stT > 0.7 && W.scorer;
  const fx = sc ? sc.x : b.x + (W.state === 'play' ? clamp(b.vx * 0.3, -5, 5) : 0), fz = sc ? sc.z : b.z + (W.state === 'play' ? clamp(b.vz * 0.3, -6, 6) : 0);
  const k = snap || !dt ? 1 : 1 - Math.exp(-dt * (set ? 4 : 2.6));
  cs.x += (clamp(fx, -PITCH.hw + 6, PITCH.hw - 6) - cs.x) * k; cs.z += (clamp(fz, -PITCH.hl + 6, PITCH.hl) - cs.z) * k;
  const gx = -cs.x, gz = -PITCH.hl - cs.z, dist = Math.hypot(gx, gz);
  let yaw = Math.atan2(gx, gz); yaw = Math.PI + clamp(((yaw - Math.PI + 3 * Math.PI) % (2 * Math.PI)) - Math.PI, -0.55, 0.55) * clamp((dist - 4) / 10, 0, 1);
  let dy = yaw - cs.yaw; while (dy > Math.PI) dy -= 2 * Math.PI; while (dy < -Math.PI) dy += 2 * Math.PI; cs.yaw += dy * (snap ? 1 : k * 0.8);
  const gzm = W.state === 'goal' ? Math.min(1, (W.t - W.stT) / 0.6) * Math.min(1, Math.max(0, 3 - (W.t - W.stT)) / 0.8) : 0;
  const T = set ? { hi: 4.4, back: 8, ah: 11 } : { hi: 8.5 - gzm * 2.5, back: 11.5 - gzm * 3, ah: 6 };
  for (const q of ['hi', 'back', 'ah']) cs[q] += (T[q] - cs[q]) * (snap ? 1 : k * 0.7);
  const fv = [Math.sin(cs.yaw), Math.cos(cs.yaw)], look = [cs.x + fv[0] * cs.ah, 0, cs.z + fv[1] * cs.ah];
  const eye = [look[0] - fv[0] * (cs.back + cs.ah), cs.hi, look[2] - fv[1] * (cs.back + cs.ah)];
  const c = { eye, yaw: cs.yaw, th: Math.atan2(cs.hi, cs.back + cs.ah), F: Math.min(w * 1.25, h * 0.68), cx: w / 2, cy: h * (o.preview ? 0.5 : 0.5), w, h };
  return frameOf(c);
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
// Punkten på planen under skärmpunkten (sx, sy).
export function ground(c, sx, sy) {
  const a = (sx - c.cx) / c.F, u = (c.cy - sy) / c.F;
  const d = [c.Fv[0] + c.Rv[0] * a + c.Uv[0] * u, c.Fv[1] + c.Rv[1] * a + c.Uv[1] * u, c.Fv[2] + c.Rv[2] * a + c.Uv[2] * u];
  if (d[1] > -0.01) d[1] = -0.01;
  const t = -c.eye[1] / d[1];
  return [c.eye[0] + d[0] * t, c.eye[2] + d[2] * t];
}
export function glMatrices(c, near = 0.5, far = 400) {
  const e = c.eye, Rv = c.Rv, Uv = c.Uv, F = c.Fv, dt = (a) => a[0] * e[0] + a[1] * e[1] + a[2] * e[2];
  const V = new Float32Array([Rv[0], Uv[0], -F[0], 0, Rv[1], Uv[1], -F[1], 0, Rv[2], Uv[2], -F[2], 0, -dt(Rv), -dt(Uv), dt(F), 1]);
  const A = -(far + near) / (far - near), B = -2 * far * near / (far - near);
  const Pm = new Float32Array([2 * c.F / c.w, 0, 0, 0, 0, 2 * c.F / c.h, 0, 0, -(2 * c.cx / c.w - 1), -(1 - 2 * c.cy / c.h), A, -1, 0, 0, B, 0]);
  return { V, P: Pm };
}

/* ---------- Effekter ---------- */
export function makeFx() { return { parts: [], flash: 0, shake: null }; }
export function fxEvent(fx, W, e) {
  const b = W.ball, r = Math.random;
  if (e.k === 'kick') { for (let i = 0; i < 8; i++) fx.parts.push({ x: b.x, y: 0.05, z: b.z, vx: (r() - 0.5) * 2, vy: 1 + r() * 1.5, vz: (r() - 0.5) * 2, t: W.t, life: 0.45, c: r() < 0.5 ? '#5f9a32' : '#8cc45a', s: 0.05 }); if (e.kind === 'shot' && e.pw > 0.7) fx.shake = { t: W.t, a: 4 }; }
  else if (e.k === 'post') { fx.shake = { t: W.t, a: 6 }; for (let i = 0; i < 12; i++) fx.parts.push({ x: b.x, y: b.y, z: b.z, vx: (r() - 0.5) * 5, vy: r() * 4, vz: (r() - 0.5) * 5, t: W.t, life: 0.4, c: '#ffffff', s: 0.04 }); }
  else if (e.k === 'target') {   // tavlan i krysset går sönder: skärvor i tavlans färger
    fx.shake = { t: W.t, a: 9 }; fx.flash = W.t;
    const cols = ['#ffffff', '#e8344a', '#ffd23f', '#1c2238'];
    for (let i = 0; i < 46; i++) fx.parts.push({ x: e.x + (r() - 0.5) * 0.7, y: e.y + (r() - 0.5) * 0.7, z: e.z, vx: (r() - 0.5) * 6 + b.vx * 0.12, vy: 1 + r() * 4, vz: (r() - 0.3) * 4 + b.vz * 0.1, t: W.t, life: 1.6, c: cols[i % cols.length], s: 0.1 + r() * 0.12, conf: true });
  }
  else if (e.k === 'tackle' || e.k === 'block') { for (let i = 0; i < 8; i++) fx.parts.push({ x: b.x, y: 0.1, z: b.z, vx: (r() - 0.5) * 3, vy: r() * 2, vz: (r() - 0.5) * 3, t: W.t, life: 0.4, c: '#8cc45a', s: 0.05 }); }
  else if (e.k === 'goal') {
    fx.flash = W.t; fx.shake = { t: W.t, a: 6 };
    const cols = e.team === 0 ? ['#ffd23f', '#ff5a6e', '#ffffff', '#c8f03c'] : ['#6fa0ff', '#ffffff', '#9fb8ff'], zs = Math.sign(b.z) * PITCH.hl;
    for (let i = 0; i < 80; i++) fx.parts.push({ x: (r() - 0.5) * 30, y: 5 + r() * 8, z: zs + Math.sign(zs) * (2 + r() * 10), vx: (r() - 0.5) * 3, vy: 1 + r() * 4, vz: -Math.sign(zs) * (2 + r() * 4), t: W.t, life: 2.5, c: cols[i % cols.length], s: 0.12, conf: true });
  }
}
function drawFx(ctx, c, fx, W) {
  fx.parts = fx.parts.filter((p) => W.t - p.t < p.life && W.t >= p.t);
  for (const p of fx.parts) {
    const t = W.t - p.t, g = p.conf ? 2.5 : 9.8;
    const x = p.x + p.vx * t, y = Math.max(0.02, p.y + p.vy * t - 0.5 * g * t * t), z = p.z + p.vz * t, q = P(c, x, y, z);
    if (q[2] < 0.5) continue;
    const s = Math.max(1.2, c.F * p.s / q[2]);
    ctx.globalAlpha = clamp(1 - t / p.life, 0, 1); ctx.fillStyle = p.c;
    if (p.conf) { ctx.save(); ctx.translate(q[0], q[1]); ctx.rotate(t * 8 + p.x); ctx.fillRect(-s, -s * 0.5, s * 2, s); ctx.restore(); }
    else { ctx.beginPath(); ctx.arc(q[0], q[1], s, 0, Math.PI * 2); ctx.fill(); }
  }
  ctx.globalAlpha = 1;
}

/* ---------- Ritningen ---------- */
// o: { gl, top, bottom, preview, plan (passningen eller skottet svepet visar), swipe, tip }
export function draw(ctx, w, h, W, fx, o = {}) {
  const c = camera(W, w, h, o);
  ctx.save();
  if (fx.shake) { const k = (W.t - fx.shake.t) / 0.35; if (k < 1 && k >= 0) { const a = fx.shake.a * (1 - k); ctx.translate((Math.random() - 0.5) * a, (Math.random() - 0.5) * a); } else fx.shake = null; }
  const img = o.gl ? o.gl.draw(W, c, w, h, o.dpr || (ctx.getTransform ? ctx.getTransform().a || 1 : 1)) : null;
  if (img) {
    // o.layer: 3D-ytan ligger redan på skärmen under den här (spelet); annars kopieras bilden hit (menyns demo)
    if (o.layer && img.parentNode) { ctx.clearRect(-50, -50, w + 100, h + 100); const m = ctx.getTransform(); const tx = m.e / (m.a || 1), ty = m.f / (m.d || 1), tf = tx || ty ? `translate(${tx.toFixed(1)}px, ${ty.toFixed(1)}px)` : ''; if (img.style.transform !== tf) img.style.transform = tf; }   // skakningen flyttar 3D-ytan med
    else ctx.drawImage(img, 0, 0, w, h);
    if (!VIG || VIG.w !== w || VIG.h !== h) { const g = ctx.createRadialGradient(w / 2, h * 0.5, Math.min(w, h) * 0.45, w / 2, h * 0.5, Math.hypot(w, h) * 0.62); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(2,4,18,0.42)'); VIG = { w, h, g }; }
    ctx.save(); ctx.globalCompositeOperation = 'lighter';   // sken runt strålkastarna
    for (const lx of [-54, 54]) for (const lz of [-70.5, 70.5]) {
      const q = P(c, lx, 35, lz); if (q[2] < 1 || q[0] < -80 || q[0] > w + 80 || q[1] < -80 || q[1] > h * 0.6) continue;
      const r = clamp(c.F * 9 / q[2], 14, 90), g = ctx.createRadialGradient(q[0], q[1], 0, q[0], q[1], r);
      g.addColorStop(0, 'rgba(255,250,230,0.55)'); g.addColorStop(0.25, 'rgba(255,240,200,0.18)'); g.addColorStop(1, 'rgba(255,240,200,0)');
      ctx.fillStyle = g; ctx.fillRect(q[0] - r, q[1] - r, r * 2, r * 2);
    }
    ctx.restore();
    ctx.fillStyle = VIG.g; ctx.fillRect(0, 0, w, h);   // vinjett, som en tv-bild
  } else flat(ctx, w, h, W, c);
  if (!o.preview) markers(ctx, c, W);
  trail(ctx, c, W);
  drawFx(ctx, c, fx, W);
  if (o.plan) aimGuide(ctx, c, W, o.plan);
  if (o.stick) {   // styrspaken
    const k = o.stick, dx = k.px - k.x, dy = k.py - k.y, L = Math.hypot(dx, dy), R0 = 70, m = Math.min(1, L / R0), nx = k.x + (L ? dx / L : 0) * R0 * m, ny = k.y + (L ? dy / L : 0) * R0 * m;
    ctx.fillStyle = 'rgba(5,6,26,0.22)'; ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(k.x, k.y, R0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = m > 0.85 ? 'rgba(255,210,63,0.85)' : 'rgba(124,242,154,0.8)'; ctx.beginPath(); ctx.arc(nx, ny, 22, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  if (fx.flash && W.t - fx.flash < 0.25) { ctx.fillStyle = 'rgba(255,255,240,' + (0.3 * (1 - (W.t - fx.flash) / 0.25)).toFixed(3) + ')'; ctx.fillRect(0, 0, w, h); }
  texts(ctx, w, h, W, o);
  if (!o.preview) { hud(ctx, w, h, W, o); if (!W.fk) mini(ctx, w, h, W, o); if (o.spin != null) spinPanel(ctx, w, h, o.spin); if (o.guide != null) guide(ctx, w, h, o.guide); swipeOverlay(ctx, w, h, o); }
  return c;
}
function ring(ctx, c, x, z, r, col, lw = 2, fill = null) {
  const n = 24; ctx.beginPath();
  for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2, q = P(c, x + Math.cos(a) * r, 0.02, z + Math.sin(a) * r); if (i) ctx.lineTo(q[0], q[1]); else ctx.moveTo(q[0], q[1]); }
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (col) { ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.stroke(); }
}
// Ringen under din valda spelare (gul), den som ska ta emot passningen och var datorns passning är på väg.
function markers(ctx, c, W) {
  const sel = W.auto ? null : W.selected(), t = W.t;
  if (sel) { const pul = 0.75 + 0.12 * Math.sin(t * 8); ring(ctx, c, sel.x, sel.z, pul, '#ffd23f', 3, 'rgba(255,210,63,0.18)'); }
  if (W.pass && !W.owner) {
    const pz = W.pass, mine = pz.from.t === 0, col = mine ? 'rgba(124,242,154,0.9)' : 'rgba(255,120,110,0.9)';
    ring(ctx, c, pz.x, pz.z, 0.6 + 0.25 * ((t * 2) % 1), col, 2);
    if (!mine && !W.auto) { const p = W.selected(); if (p && p.boost > t) ring(ctx, c, p.x, p.z, 1.1, '#7cf29a', 2); }
  }
  if (W.owner && W.owner.t === 1 && !W.auto) ring(ctx, c, W.owner.x, W.owner.z, 0.8, 'rgba(111,160,255,0.85)', 2);
  // din djupledslöpare: en streckad pil dit han springer
  const rn = W.runs && W.runs[0];
  if (!W.auto && rn && rn.until > t && W.owner && W.owner.t === 0 && rn.p !== W.owner) {
    const a = P(c, rn.p.x, 0.05, rn.p.z), e = P(c, rn.x, 0.05, rn.z);
    if (a[2] > 0.5 && e[2] > 0.5) {
      const al = Math.min(1, (rn.until - t) / 0.6);
      ctx.save(); ctx.strokeStyle = 'rgba(124,242,154,' + (0.75 * al).toFixed(3) + ')'; ctx.lineWidth = 2.5; ctx.setLineDash([7, 6]); ctx.lineDashOffset = -t * 30;
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(e[0], e[1]); ctx.stroke(); ctx.setLineDash([]);
      const ang = Math.atan2(e[1] - a[1], e[0] - a[0]); ctx.translate(e[0], e[1]); ctx.rotate(ang); ctx.fillStyle = ctx.strokeStyle;
      ctx.beginPath(); ctx.moveTo(8, 0); ctx.lineTo(-6, -6); ctx.lineTo(-6, 6); ctx.closePath(); ctx.fill(); ctx.restore();
    }
  }
  // lagkamrater utanför bild: en liten pil i kanten åt det hållet (när du har bollen)
  if (!W.auto && W.owner && W.owner.t === 0) {
    const m = 14, top = 70, bot = c.h - 70, cx = c.w / 2, cy = c.h / 2;
    for (const p of W.team(0)) {
      if (p === W.owner || p.role === 'gk' || p.z > W.owner.z + 6) continue;   // inte backarna långt bakom
      const q = P(c, p.x, 1, p.z);
      if (q[2] > 0.5 && q[0] > -4 && q[0] < c.w + 4 && q[1] > top - 30 && q[1] < c.h + 4) continue;
      let dx = q[0] - cx, dy = q[1] - cy; if (q[2] <= 0.5) { dx = -dx; dy = Math.abs(dy) + 1e3; }
      const k = Math.min((cx - m) / Math.max(1e-3, Math.abs(dx)), ((dy > 0 ? bot - cy : cy - top)) / Math.max(1e-3, Math.abs(dy))), x = cx + dx * k, y = cy + dy * k, a = Math.atan2(dy, dx);
      ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.fillStyle = 'rgba(232,52,74,0.85)'; ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(7, 0); ctx.lineTo(-5, -6); ctx.lineTo(-5, 6); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
    }
  }
}
// Siktet som i Matchboll: prickar längs bollens bana (samma fysik) och en pulserande ring där den landar/når målet.
function aimGuide(ctx, c, W, pl) {
  const b = pl.from ? { ...W.ball, ...pl.from } : W.ball, b0 = { ...b, ...pl.v, bounces: 0 }, pts = predict(b0, pl.kind === 'shot' ? 1.6 : 2.6);
  const col = pl.kind === 'shot' ? '255,210,63' : pl.kind === 'loft' ? '54,214,231' : '124,242,154';
  let end = pts.length;
  if (pl.kind === 'shot') end = pts.findIndex((q) => q.z < -PITCH.hl) + 1 || pts.length;
  else { const T = pl.v.t || 2; end = pts.findIndex((q) => q.t >= T) + 1 || pts.length; }
  for (let i = 1; i < end; i++) {
    const q = P(c, pts[i].x, pts[i].y, pts[i].z); if (q[2] < 0.5) continue;
    const k = i / end, r = Math.max(1.6, c.F * 0.1 / q[2]) * (1 + 0.25 * Math.sin(W.t * 12 - i * 0.6));
    ctx.fillStyle = 'rgba(' + col + ',' + (0.9 * (0.35 + 0.65 * k)).toFixed(3) + ')'; ctx.beginPath(); ctx.arc(q[0], q[1], r, 0, Math.PI * 2); ctx.fill();
  }
  const pul = (W.t * 1.5) % 1;
  if (pl.kind === 'shot') {
    const q = P(c, pl.tx, pl.ty, -PITCH.hl), r0 = Math.max(6, c.F * 0.45 / q[2]), inG = Math.abs(pl.tx) < GOAL.hw && pl.ty < GOAL.h;
    ctx.strokeStyle = inG ? 'rgba(' + col + ',0.95)' : 'rgba(255,90,80,0.95)'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.arc(q[0], q[1], r0, 0, Math.PI * 2); ctx.stroke();
    ctx.globalAlpha = 1 - pul; ctx.beginPath(); ctx.arc(q[0], q[1], r0 * (1 + pul * 1.3), 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1;
  } else {
    ring(ctx, c, pl.target.x, pl.target.z, 0.9, 'rgba(' + col + ',0.95)', 2.2, 'rgba(' + col + ',0.16)');
    ctx.globalAlpha = 1 - pul; ring(ctx, c, pl.target.x, pl.target.z, 0.9 + pul * 1.4, 'rgba(' + col + ',0.9)', 1.5); ctx.globalAlpha = 1;
    if (pl.to) ring(ctx, c, pl.to.x, pl.to.z, 0.85, 'rgba(' + col + ',0.95)', 3);
  }
}
function trail(ctx, c, W) {
  const b = W.ball, sp = Math.hypot(b.vx, b.vy, b.vz);
  if (W.owner || sp < 12) { W._tr = []; return; }
  const shot = W.shotBy != null, n = shot ? 20 : 12, col = shot ? (W.shotBy === 0 ? '255,210,63' : '159,184,255') : '255,255,255';
  const tr0 = W._tr || (W._tr = []); tr0.push([b.x, b.y, b.z]); while (tr0.length > n) tr0.shift();
  ctx.lineCap = 'round';
  for (const [wk, al] of shot ? [[3.2, 0.16], [1, 0.55]] : [[1, 0.4]]) for (let i = 1; i < tr0.length; i++) {   // skott: ett sken runt spåret
    const a = P(c, ...tr0[i - 1]), q = P(c, ...tr0[i]), k = i / tr0.length; if (q[2] < 0.5) continue;
    ctx.strokeStyle = 'rgba(' + (wk > 1 ? col : '255,255,255') + ',' + (al * k).toFixed(3) + ')'; ctx.lineWidth = Math.max(1, c.F * 0.16 * k * wk / q[2]);
    ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(q[0], q[1]); ctx.stroke();
  }
}

/* ---------- Texter, tavla, minikarta, fingerspår ---------- */
function fitFont(ctx, txt, fs, max, style) {
  ctx.font = style + fs + 'px ' + FONT; const tw = ctx.measureText(txt).width;
  if (tw > max) { fs = Math.max(9, Math.floor(fs * max / tw)); ctx.font = style + fs + 'px ' + FONT; }
  return fs;
}
function texts(ctx, w, h, W, o) {
  const now = W.t, act = W.texts.filter((m) => now >= m.t0 && now - m.t0 < m.dur);
  const big = act.filter((m) => m.big).slice(-1)[0], small = act.filter((m) => !m.big).slice(-2);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  let row = 0;
  for (const m of [big, ...small]) {
    if (!m) continue;
    const dy = m.big ? 0 : row++ * 0.055;   // små texter staplas
    const k = (now - m.t0) / m.dur, pop = Math.min(1, (now - m.t0) / 0.16), out = k > 0.8 ? (1 - k) / 0.2 : 1;
    const fs = Math.round((m.big ? Math.min(w * 0.13, 64) : Math.min(w * 0.06, 24)) * (o.preview ? 0.8 : 1));
    const y = h * (m.y + dy), txt = tr(m.text);
    ctx.globalAlpha = clamp(out, 0, 1);
    const fit = fitFont(ctx, txt, fs, w * (m.big ? 0.88 : 0.84), 'italic 900 ');
    if (m.big) {
      const slide = (1 - ease(pop)) * w, bh = fit * 1.35;
      ctx.save(); ctx.translate(slide, 0);
      const g = ctx.createLinearGradient(0, 0, w, 0); g.addColorStop(0, 'rgba(5,6,26,0)'); g.addColorStop(0.2, 'rgba(5,6,26,0.72)'); g.addColorStop(0.8, 'rgba(5,6,26,0.72)'); g.addColorStop(1, 'rgba(5,6,26,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, y - bh / 2 + 6); ctx.lineTo(w, y - bh / 2 - 6); ctx.lineTo(w, y + bh / 2 - 6); ctx.lineTo(0, y + bh / 2 + 6); ctx.closePath(); ctx.fill();
      const tg = ctx.createLinearGradient(0, y - fit / 2, 0, y + fit / 2); tg.addColorStop(0, '#ffffff'); tg.addColorStop(1, m.color);
      ctx.lineWidth = Math.max(3, fit * 0.14); ctx.strokeStyle = 'rgba(5,6,26,0.9)'; ctx.strokeText(txt, w / 2, y);
      ctx.fillStyle = tg; ctx.fillText(txt, w / 2, y); ctx.restore();
    } else {
      const s = 0.6 + 0.4 * ease(pop); ctx.save(); ctx.translate(w / 2, y); ctx.scale(s, s);
      ctx.lineWidth = Math.max(3, fit * 0.16); ctx.strokeStyle = 'rgba(5,6,26,0.85)'; ctx.strokeText(txt, 0, 0);
      ctx.fillStyle = m.color; ctx.fillText(txt, 0, 0); ctx.restore();
    }
    ctx.globalAlpha = 1;
  }
}
function rrect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
function hud(ctx, w, h, W, o) {
  const fs = Math.round(clamp(w * 0.04, 12, 17)), bw = Math.min(w - 112, fs * 14), x0 = (w - bw) / 2, y0 = 8, bh = fs * 2.7;
  const g = ctx.createLinearGradient(0, y0, 0, y0 + bh); g.addColorStop(0, 'rgba(22,28,74,0.92)'); g.addColorStop(1, 'rgba(5,6,26,0.92)');
  rrect(ctx, x0, y0, bw, bh, 9); ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = 'rgba(124,242,154,0.6)'; ctx.lineWidth = 1; ctx.stroke();
  ctx.textBaseline = 'middle'; const cy = y0 + bh * 0.42;
  ctx.font = '800 ' + Math.round(fs * 0.82) + 'px ' + FONT;
  if (W.fk) {   // frisparkarna: poäng i mitten, vilken frispark till höger, avståndet under
    ctx.textAlign = 'left'; ctx.fillStyle = TEAM_COL[0]; ctx.fillText(tr('POÄNG'), x0 + 12, cy, bw * 0.28);
    ctx.textAlign = 'right'; ctx.fillStyle = '#a9b3d8'; ctx.fillText((W.tryN + 1) + ' / ' + W.tries, x0 + bw - 12, cy, bw * 0.3);
    ctx.textAlign = 'center'; ctx.font = 'italic 900 ' + Math.round(fs * 1.4) + 'px ' + FONT; ctx.fillStyle = '#ffffff';
    ctx.fillText(String(W.points), w / 2, cy);
    ctx.font = '700 ' + Math.round(fs * 0.72) + 'px ' + FONT; ctx.fillStyle = '#a9b3d8';
    ctx.fillText(W.fkDist + ' m', w / 2, y0 + bh * 0.84);
  } else {
  ctx.textAlign = 'left'; ctx.fillStyle = TEAM_COL[0]; ctx.fillText(tr('DU'), x0 + 12, cy, bw * 0.25);
  ctx.textAlign = 'right'; ctx.fillStyle = TEAM_COL[1]; ctx.fillText(tr('DATORN'), x0 + bw - 12, cy, bw * 0.3);
  ctx.textAlign = 'center'; ctx.font = 'italic 900 ' + Math.round(fs * 1.4) + 'px ' + FONT; ctx.fillStyle = '#ffffff';
  ctx.fillText(W.score[0] + ' – ' + W.score[1], w / 2, cy);
  ctx.font = '700 ' + Math.round(fs * 0.72) + 'px ' + FONT; ctx.fillStyle = '#a9b3d8';
  ctx.fillText(W.minute + "'", w / 2, y0 + bh * 0.84);
  }
  if (o.tip) {
    ctx.font = '700 ' + fs + 'px ' + FONT; ctx.textAlign = 'center';
    const tw = Math.min(w - 24, ctx.measureText(tr(o.tip)).width + 26), th = fs * 2.1, ty = h - (o.bottom || 0) - th - 10;
    rrect(ctx, (w - tw) / 2, ty, tw, th, th / 2); ctx.fillStyle = 'rgba(5,6,26,0.78)'; ctx.fill(); ctx.strokeStyle = 'rgba(124,242,154,0.5)'; ctx.stroke();
    ctx.fillStyle = '#eaffef'; ctx.fillText(tr(o.tip), w / 2, ty + th / 2, tw - 18);
  }
}
// Minikartan nere till vänster: hela planen med alla 22 och bollen.
function mini(ctx, w, h, W, o) {
  const mh = clamp(h * 0.12, 70, 110), mw = mh * (PITCH.hw * 2) / (PITCH.hl * 2), x0 = 10, y0 = h - (o.bottom || 0) - mh - 10 - (o.tip ? 46 : 0);
  rrect(ctx, x0 - 3, y0 - 3, mw + 6, mh + 6, 6); ctx.fillStyle = 'rgba(5,6,26,0.32)'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 1; ctx.strokeRect(x0, y0, mw, mh);
  ctx.beginPath(); ctx.moveTo(x0, y0 + mh / 2); ctx.lineTo(x0 + mw, y0 + mh / 2); ctx.stroke();
  const X = (x) => x0 + (x + PITCH.hw) / (PITCH.hw * 2) * mw, Z = (z) => y0 + (z + PITCH.hl) / (PITCH.hl * 2) * mh;
  for (const p of W.players) { ctx.fillStyle = TEAM_COL[p.t]; ctx.beginPath(); ctx.arc(X(p.x), Z(p.z), 1.7, 0, Math.PI * 2); ctx.fill(); }
  ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(X(W.ball.x), Z(W.ball.z), 2.4, 0, Math.PI * 2); ctx.fill();
}
function swipeOverlay(ctx, w, h, o) {
  const s = o.swipe; if (!s || s.pts.length < 2) return;
  const a = s.live ? 1 : clamp(1 - s.age, 0, 1); if (a <= 0) return;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const [lw, col] of [[14, 'rgba(124,242,154,' + (0.22 * a) + ')'], [5, 'rgba(255,255,255,' + (0.9 * a) + ')']]) {
    ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.beginPath();
    s.pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.stroke();
  }
  if (s.label) {
    const p = s.pts[s.pts.length - 1], fs = Math.round(clamp(w * 0.04, 12, 17));
    ctx.font = 'italic 900 ' + fs + 'px ' + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom'; ctx.globalAlpha = a;
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(5,6,26,0.85)'; ctx.strokeText(tr(s.label), clamp(p[0], 70, w - 70), p[1] - 14);
    ctx.fillStyle = '#ffd23f'; ctx.fillText(tr(s.label), clamp(p[0], 70, w - 70), p[1] - 14);
    if (s.side) {   // skruven: åt vilket håll och hur mycket svepet böjer
      const k = Math.abs(s.side), n = Math.ceil(k * 3 - 0.01), x = clamp(p[0], 70, w - 70), y = p[1] - 14 - fs - 6, sg = -Math.sign(s.side);   // åt det håll bollen svänger
      ctx.fillStyle = '#7cf29a'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(5,6,26,0.85)';
      for (let i = 0; i < n; i++) { const cx = x + sg * (8 + i * 11); ctx.beginPath(); ctx.moveTo(cx + sg * 6, y); ctx.lineTo(cx - sg * 4, y - 6); ctx.lineTo(cx - sg * 4, y + 6); ctx.closePath(); ctx.stroke(); ctx.fill(); }
    }
    if (s.pw != null) {   // kraften: hur snabbt du snärtar
      const bw = 64, bx = clamp(p[0], 70, w - 70) - bw / 2, by = p[1] - 10, k = clamp(s.pw, 0, 1);
      ctx.fillStyle = 'rgba(5,6,26,0.7)'; ctx.fillRect(bx - 1, by - 1, bw + 2, 7);
      ctx.fillStyle = k > 0.85 ? '#ff5a4e' : k > 0.55 ? '#ffd23f' : '#7cf29a'; ctx.fillRect(bx, by, bw * k, 5);
    }
    ctx.globalAlpha = 1;
  }
}

// Före skottet: en genomskinlig hand visar svepet – uppåt mot målet var som helst på skärmen, varannan gång rakt och
// varannan med båge (skruv) åt ena eller andra hållet. t: sekunder.
function guide(ctx, w, h, t) {
  const cyc = 2.4, k = (t % cyc) / cyc, n = Math.floor(t / cyc) % 3, bend = [0, 1, -1][n];
  if (k > 0.82) return;
  const e = clamp(k / 0.6, 0, 1), ease = 1 - Math.pow(1 - e, 2), fade = k < 0.06 ? k / 0.06 : k > 0.7 ? (0.82 - k) / 0.12 : 1;
  const x0 = w * 0.5, y0 = h * 0.76, x1 = w * 0.5, y1 = h * 0.5, cx = x0 + bend * w * 0.16, cy = (y0 + y1) / 2;
  const at = (u) => [(1 - u) * (1 - u) * x0 + 2 * (1 - u) * u * cx + u * u * x1, (1 - u) * (1 - u) * y0 + 2 * (1 - u) * u * cy + u * u * y1];
  ctx.save(); ctx.globalAlpha = 0.75 * fade; ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 3; ctx.setLineDash([2, 9]); ctx.beginPath();
  for (let i = 0; i <= 24; i++) { const [x, y] = at(i / 24); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } ctx.stroke(); ctx.setLineDash([]);
  ctx.strokeStyle = 'rgba(124,242,154,0.9)'; ctx.lineWidth = 6; ctx.beginPath();
  for (let i = 0; i <= 20; i++) { const [x, y] = at(ease * i / 20); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } ctx.stroke();
  const [fx, fy] = at(ease); ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(fx, fy, 13, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(5,6,26,0.6)'; ctx.lineWidth = 2; ctx.stroke();
  const fs = Math.round(clamp(w * 0.036, 12, 15)); ctx.font = '800 ' + fs + 'px ' + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  const txt = tr(bend ? 'Pilarna ger skruv – eller böj svepet' : 'Svep uppåt mot målet – var som helst');
  ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(5,6,26,0.8)'; ctx.strokeText(txt, w / 2, y0 + 18); ctx.fillStyle = '#ffffff'; ctx.fillText(txt, w / 2, y0 + 18);
  ctx.restore();
}

// Skruven före skottet, mellan skruvknapparna längst ned: pilar åt det håll bollen svänger (0–3) eller RAKT. x: −1…1
function spinPanel(ctx, w, h, x) {
  const n = Math.round(Math.abs(x) * 3), dir = x > 0 ? -1 : 1, cy = h - 22 - 27, fs = Math.round(clamp(w * 0.034, 11, 14));
  const txt = n ? tr(dir < 0 ? 'SKRUV VÄNSTER' : 'SKRUV HÖGER') : tr('RAKT'), pw = Math.min(w - 170, 190), px = w / 2 - pw / 2;
  ctx.save();
  ctx.fillStyle = 'rgba(5,6,26,0.6)'; ctx.strokeStyle = 'rgba(61,220,132,0.55)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.roundRect ? ctx.roundRect(px, cy - 22, pw, 44, 22) : ctx.rect(px, cy - 22, pw, 44); ctx.fill(); ctx.stroke();
  ctx.font = '900 ' + fs + 'px ' + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = n ? '#ffd23f' : '#eaffef'; ctx.fillText(txt, w / 2, cy - 8);
  for (let i = -3; i <= 3; i++) {   // sju prickar: mitten = rakt
    const on = i === 0 ? !n : Math.sign(i) === dir && Math.abs(i) <= n;
    ctx.fillStyle = on ? (i ? '#ffd23f' : '#7cf29a') : 'rgba(255,255,255,0.22)'; ctx.beginPath(); ctx.arc(w / 2 + i * 15, cy + 10, i ? 4 : 5, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

/* ---------- 2D-reserv (utan WebGL2) ---------- */
function poly(ctx, c, pts) {   // klipp mot planet framför kameran
  const cam = pts.map((p) => [p, (p[0] - c.eye[0]) * c.Fv[0] + (p[1] - c.eye[1]) * c.Fv[1] + (p[2] - c.eye[2]) * c.Fv[2]]), out = [], NEAR = 0.5;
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
  const sky = ctx.createLinearGradient(0, 0, 0, h * 0.4); sky.addColorStop(0, '#05061a'); sky.addColorStop(1, '#1b1f45');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);
  if (poly(ctx, c, [[-70, 0, -PITCH.hl - 4], [70, 0, -PITCH.hl - 4], [70, 16, -PITCH.hl - 24], [-70, 16, -PITCH.hl - 24]])) { ctx.fillStyle = '#2a2430'; ctx.fill(); }
  if (poly(ctx, c, [[-50, 0, -60], [50, 0, -60], [50, 0, 60], [-50, 0, 60]])) { ctx.fillStyle = '#2f5f22'; ctx.fill(); }
  for (let i = 0; i < 14; i++) { const z0 = -PITCH.hl + i * 7.5; if (poly(ctx, c, [[-PITCH.hw, 0, z0], [PITCH.hw, 0, z0], [PITCH.hw, 0, z0 + 7.5], [-PITCH.hw, 0, z0 + 7.5]])) { ctx.fillStyle = i % 2 ? '#3f7d2a' : '#468a2f'; ctx.fill(); } }
  const lw = 'rgba(255,255,255,0.85)', X = PITCH.hw, Z = PITCH.hl;
  for (const [a, b] of [[[-X, 0, -Z], [X, 0, -Z]], [[-X, 0, Z], [X, 0, Z]], [[-X, 0, -Z], [-X, 0, Z]], [[X, 0, -Z], [X, 0, Z]], [[-X, 0, 0], [X, 0, 0]]]) line3(ctx, c, a, b, 1.5, lw);
  for (const e of [-1, 1]) {
    const zl = e * Z, zb = zl - e * BOX.d, zs = zl - e * BOX.sd;
    for (const [a, b] of [[[-BOX.hw, 0, zl], [-BOX.hw, 0, zb]], [[BOX.hw, 0, zl], [BOX.hw, 0, zb]], [[-BOX.hw, 0, zb], [BOX.hw, 0, zb]], [[-BOX.shw, 0, zl], [-BOX.shw, 0, zs]], [[BOX.shw, 0, zl], [BOX.shw, 0, zs]], [[-BOX.shw, 0, zs], [BOX.shw, 0, zs]]]) line3(ctx, c, a, b, 1.5, lw);
    const g = GOAL.hw + 0.06;
    line3(ctx, c, [-g, 0, zl], [-g, GOAL.h, zl], 3, '#f4f4f4'); line3(ctx, c, [g, 0, zl], [g, GOAL.h, zl], 3, '#f4f4f4'); line3(ctx, c, [-g, GOAL.h, zl], [g, GOAL.h, zl], 3, '#f4f4f4');
    for (let i = 0; i <= 8; i++) { const x = -GOAL.hw + i * GOAL.hw / 4; line3(ctx, c, [x, GOAL.h, zl], [x, 0, zl + e * GOAL.back], 1, 'rgba(255,255,255,0.3)'); }
  }
  const ppl = W.poses().map((p) => ({ ...p, J: joints(p.P) })).sort((a, b) => P(c, ...b.J.pelvis)[2] - P(c, ...a.J.pelvis)[2]);
  const b = W.ball, bq = P(c, b.x, b.y, b.z), bd = bq[2];
  let ballDrawn = false;
  const ball = () => {
    const sq = P(c, b.x, 0.01, b.z); if (sq[2] < 0.5 || bd < 0.5) return;
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.ellipse(sq[0], sq[1], c.F * R / sq[2], c.F * R * 0.4 / sq[2], 0, 0, Math.PI * 2); ctx.fill();
    const r = Math.max(2.5, c.F * R * 1.3 / bd); ctx.fillStyle = '#f6f6f6'; ctx.beginPath(); ctx.arc(bq[0], bq[1], r, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = '#333'; ctx.lineWidth = 1; ctx.stroke();
    ballDrawn = true;
  };
  for (const p of ppl) { if (!ballDrawn && P(c, ...p.J.pelvis)[2] < bd) ball(); stick(ctx, c, p); }
  if (!ballDrawn) ball();
}
function stick(ctx, c, p) {
  const J = p.J, K = p.kit, seg = (a, b, r, col) => { const q = P(c, ...a), s = P(c, ...b); if (q[2] < 0.5 || s[2] < 0.5) return; ctx.strokeStyle = col; ctx.lineWidth = Math.max(1.5, c.F * r * 2 / ((q[2] + s[2]) / 2)); ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(q[0], q[1]); ctx.lineTo(s[0], s[1]); ctx.stroke(); };
  const sq = P(c, J.pelvis[0], 0.01, J.pelvis[2]);
  if (sq[2] > 0.5) { ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.ellipse(sq[0], sq[1], c.F * 0.35 / sq[2], c.F * 0.15 / sq[2], 0, 0, Math.PI * 2); ctx.fill(); }
  for (const L of J.legs) { seg(L.hip, L.knee, 0.08, p.skin); seg(L.knee, L.ankle, 0.065, K.socks); seg(L.ankle, L.toe, 0.055, K.shoe); }
  seg(J.pelvis, J.chest, 0.19, K.shirt); seg(J.legs[0].hip, J.legs[1].hip, 0.11, K.shorts);
  for (const A of J.arms) { seg(A.sh, A.el, 0.06, K.sleeve); seg(A.el, A.ha, 0.05, K.gloves ? K.gloves : p.skin); }
  seg(J.neck, J.head, 0.12, p.skin); seg(J.head, [J.head[0], J.head[1] + 0.06, J.head[2]], 0.11, p.hair);
}
