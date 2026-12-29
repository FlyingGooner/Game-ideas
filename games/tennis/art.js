// games/tennis/art.js – Matchboll ritas i kod med Canvas 2D: en egen arena i lågpolygon-stil sedd snett bakifrån,
// spelare av plana ytor, bollen med skugga och svans i skruvens färg, texter och poängtavla.
import { C, call, server } from './physics.js';

const tr = (s) => (self.I18N && self.I18N.tr ? self.I18N.tr(s) : s);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const COURTS = {
  hard: { court: '#2c5ea8', court2: '#2c5ea8', out: '#2f7d5b', out2: '#2a7052', name: 'Hårdbana' },
  clay: { court: '#c2623a', court2: '#b9592f', out: '#b0532c', out2: '#a64d28', name: 'Grus' },
  grass: { court: '#3f8f3a', court2: '#4a9b43', out: '#367f32', out2: '#3f8b39', name: 'Gräs' },
};
const TRAIL = { top: '#ffd23f', slice: '#5fa8ff', lob: '#ffffff', drop: '#b49bff', power: '#ff4a3d', serve: '#ffffff', flat: '#ffffff' };
const LOOK = [{ shirt: '#36d6e7', dark: '#1f9fb0', shorts: '#16224d', hair: '#3a2614' }, { shirt: '#ff5fa2', dark: '#c73e7c', shorts: '#3a0f2c', hair: '#141414' }];

/* ---------- Kameran: höjd och vinkel efter skärmens form, skalan så att hela banan får plats ---------- */
export function camera(w, h, top = 0, bottom = 0) {
  const k = clamp((h / w - 0.75) / 1.0, 0, 1);
  const cam = { y: 6.5 + 6 * k, z: C.L + 9.5 - 1.5 * k, look: -1.5 + 0.5 * k, F: 1, cx: 0, cy: 0, w, h };
  const th = Math.atan2(cam.y, cam.z - cam.look); cam.s = Math.sin(th); cam.c = Math.cos(th);
  const pts = [[-5.9, 0, -C.L - 1], [5.9, 0, -C.L - 1], [-4.6, 0, C.L + 1.6], [4.6, 0, C.L + 1.6], [0, 2.0, -C.L - 0.8], [0, 2.1, C.L + 1], [0, 0, C.L + 2.8]];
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
function ellipse(ctx, cam, x, z, r, fill, stroke, lw) {
  const p = P(cam, x, 0, z), a = P(cam, x + r, 0, z), b = P(cam, x, 0, z - r);
  ctx.beginPath(); ctx.ellipse(p[0], p[1], Math.max(0.5, Math.abs(a[0] - p[0])), Math.max(0.5, Math.abs(b[1] - p[1])), 0, 0, Math.PI * 2);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 2; ctx.stroke(); }
}

/* ---------- Arenan: läktare, mark, bana och linjer. Ritas en gång per storlek och underlag ---------- */
let crowd = null;
function crowdDots() {
  if (crowd) return crowd;
  let s = 7; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const cols = ['#d9d4c8', '#36d6e7', '#ff5fa2', '#ffd23f', '#7cf29a', '#9d7bff', '#ff8a3d', '#8fa3c8'];
  crowd = [];
  for (let row = 0; row < 15; row++) for (let i = 0; i < 46; i++) if (r() < 0.86) crowd.push({ x: -15 + (i + (row % 2) * 0.5 + r() * 0.3) * 0.66, row, c: cols[Math.floor(r() * cols.length)], ph: r() * 6.28 });
  return crowd;
}
function arena(ctx, cam, surf) {
  const { w, h } = cam, K = COURTS[surf] || COURTS.hard;
  const g = ctx.createLinearGradient(0, 0, 0, h * 0.5); g.addColorStop(0, '#05061a'); g.addColorStop(1, '#141a44');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  // läktaren bakom datorns baslinje, och ett tak med lampor
  const zb = -C.L - 6.5;
  poly(ctx, cam, [[-16, 0, zb], [16, 0, zb], [16, 11, zb - 12], [-16, 11, zb - 12]], '#141938');
  poly(ctx, cam, [[-16, 11, zb - 12], [16, 11, zb - 12], [16, 11.6, zb - 12], [-16, 11.6, zb - 12]], '#2a3170');
  for (let x = -14; x <= 14; x += 4) { const p = P(cam, x, 11.3, zb - 12); ctx.fillStyle = '#fff6c8'; ctx.beginPath(); ctx.arc(p[0], p[1], Math.max(1.5, size(cam, 0.25, p[2])), 0, Math.PI * 2); ctx.fill(); }
  poly(ctx, cam, [[-16, 0, zb], [16, 0, zb], [16, 1.0, zb], [-16, 1.0, zb]], '#2a3170');
  ctx.globalAlpha = 0.7;
  for (const d of crowdDots()) {
    const t = d.row / 15, p = P(cam, d.x, 1.2 + t * 9.4, zb - 0.4 - t * 10.3), r = Math.max(0.8, size(cam, 0.15, p[2]));
    ctx.fillStyle = d.c; ctx.fillRect(p[0] - r, p[1] - r * 1.3, r * 2, r * 2.6);
  }
  ctx.globalAlpha = 1;
  // marken runt banan och banan
  poly(ctx, cam, [[-16, 0, zb], [16, 0, zb], [16, 0, C.L + 9], [-16, 0, C.L + 9]], K.out);
  poly(ctx, cam, [[-C.WD - 3.5, 0, -C.L - 6], [C.WD + 3.5, 0, -C.L - 6], [C.WD + 3.5, 0, C.L + 6], [-C.WD - 3.5, 0, C.L + 6]], K.out2);
  poly(ctx, cam, [[-C.WD, 0, -C.L], [C.WD, 0, -C.L], [C.WD, 0, C.L], [-C.WD, 0, C.L]], K.court);
  if (surf === 'grass') for (let i = 0; i < 12; i += 2) { const z0 = -C.L + i * (2 * C.L / 12), z1 = z0 + 2 * C.L / 12; poly(ctx, cam, [[-C.WD - 3.5, 0, z0], [C.WD + 3.5, 0, z0], [C.WD + 3.5, 0, z1], [-C.WD - 3.5, 0, z1]], K.court2); }
  if (surf === 'grass') poly(ctx, cam, [[-C.WD - 3.5, 0, -C.L - 6], [C.WD + 3.5, 0, -C.L - 6], [C.WD + 3.5, 0, -C.L], [-C.WD - 3.5, 0, -C.L]], K.out2);
  // linjerna
  const lw = C.LINE, L = C.L, W = C.W, D = C.WD, S = C.SV, col = 'rgba(245,248,255,0.92)';
  const hx = (z, x0, x1, ww = lw) => poly(ctx, cam, [[x0, 0, z - ww / 2], [x1, 0, z - ww / 2], [x1, 0, z + ww / 2], [x0, 0, z + ww / 2]], col);
  const vz = (x, z0, z1) => poly(ctx, cam, [[x - lw / 2, 0, z0], [x + lw / 2, 0, z0], [x + lw / 2, 0, z1], [x - lw / 2, 0, z1]], col);
  hx(-L, -D, D, 0.1); hx(L, -D, D, 0.1); hx(-S, -W, W); hx(S, -W, W);
  vz(-D, -L, L); vz(D, -L, L); vz(-W, -L, L); vz(W, -L, L); vz(0, -S, S); vz(0, -L, -L + 0.15); vz(0, L - 0.15, L);
}
function net(ctx, cam) {
  const xp = C.WD + 0.914;
  poly(ctx, cam, [[-xp, 0, 0], [xp, 0, 0], [xp, C.NETP, 0], [0, C.NET, 0], [-xp, C.NETP, 0]], 'rgba(8,10,24,0.5)');
  ctx.strokeStyle = 'rgba(200,210,240,0.16)'; ctx.lineWidth = 1; ctx.beginPath();
  for (let x = -xp; x <= xp; x += 0.45) { const top = C.NET + (C.NETP - C.NET) * Math.min(1, Math.abs(x) / C.WD), a = P(cam, x, 0, 0), b = P(cam, x, top, 0); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); }
  for (let y = 0.2; y < 0.9; y += 0.22) { const a = P(cam, -xp, y, 0), b = P(cam, xp, y, 0); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); }
  ctx.stroke();
  const a = P(cam, -xp, C.NETP, 0), m = P(cam, 0, C.NET, 0), b = P(cam, xp, C.NETP, 0);
  ctx.strokeStyle = '#f4f6ff'; ctx.lineWidth = Math.max(1.5, size(cam, 0.07, m[2])); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(m[0], m[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
  ctx.strokeStyle = '#1a1f3a'; ctx.lineWidth = Math.max(2, size(cam, 0.1, m[2]));
  for (const x of [-xp, xp]) { const p0 = P(cam, x, 0, 0), p1 = P(cam, x, C.NETP + 0.04, 0); ctx.beginPath(); ctx.moveTo(p0[0], p0[1]); ctx.lineTo(p1[0], p1[1]); ctx.stroke(); }
}

/* ---------- Spelarna: plana ytor, ben som springer och en racket som svingar ---------- */
function player(ctx, cam, p, look, wv, t) {
  const { x, z, side } = p, fwd = -side, rs = side;   // rs: racketsidan (höger hand) i x
  const ph = p.run * 2.4, stride = Math.min(0.28, Math.abs(Math.sin(ph)) * 0.3);
  const lw = (m, d) => Math.max(1, size(cam, m, d));
  // ben
  const hip = P(cam, x, 0.9, z), fl = P(cam, x - 0.13, 0, z + Math.sin(ph) * 0.26), fr = P(cam, x + 0.13, 0, z - Math.sin(ph) * 0.26);
  const hl = P(cam, x - 0.1, 0.88, z), hr = P(cam, x + 0.1, 0.88, z);
  ctx.lineCap = 'round'; ctx.strokeStyle = '#e2b48c'; ctx.lineWidth = lw(0.12, hip[2]);
  ctx.beginPath(); ctx.moveTo(hl[0], hl[1]); ctx.lineTo(fl[0], fl[1] - stride); ctx.moveTo(hr[0], hr[1]); ctx.lineTo(fr[0], fr[1]); ctx.stroke();
  ctx.fillStyle = '#f2f2f2'; for (const f of [fl, fr]) { const r = lw(0.09, f[2]); ctx.fillRect(f[0] - r, f[1] - r * 0.6, r * 2, r * 1.2); }
  // shorts och tröja (två plana halvor, den ena mörkare)
  poly(ctx, cam, [[x - 0.19, 0.7, z], [x + 0.19, 0.7, z], [x + 0.2, 0.98, z], [x - 0.2, 0.98, z]], look.shorts);
  const sh = 1.45;
  poly(ctx, cam, [[x - 0.2, 0.95, z], [x, 0.95, z], [x, sh, z], [x - 0.27, sh, z]], side > 0 ? look.dark : look.shirt);
  poly(ctx, cam, [[x, 0.95, z], [x + 0.2, 0.95, z], [x + 0.27, sh, z], [x, sh, z]], side > 0 ? look.shirt : look.dark);
  // huvud
  const hd = P(cam, x, 1.66, z), hrd = lw(0.13, hd[2]);
  ctx.fillStyle = '#e8b890'; ctx.beginPath(); ctx.arc(hd[0], hd[1], hrd, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = look.hair; ctx.beginPath(); ctx.arc(hd[0], hd[1] - hrd * 0.15, hrd * 1.02, Math.PI, side > 0 ? Math.PI * 3 : Math.PI * 2); ctx.fill();
  ctx.fillStyle = look.shirt; ctx.fillRect(hd[0] - hrd, hd[1] - hrd * 0.55, hrd * 2, hrd * 0.3);   // pannband
  // arm och racket: vinkeln phi i marken (0 = åt racketsidan, +90° = mot nätet)
  let phi = 0.35;
  if (p.swing >= 0) { const k = Math.min(1, p.swing / 0.3); phi = -1.3 + 3.2 * (1 - Math.pow(1 - k, 2)); }
  else if (wv.ready) phi = -1.25;
  const s = [x + 0.24 * rs, 1.4, z], dir = [rs * Math.cos(phi), fwd * Math.sin(phi)];
  const hand = [s[0] + dir[0] * 0.55, 1.05, s[2] + dir[1] * 0.55], head = [s[0] + dir[0] * 1.05, 1.15, s[2] + dir[1] * 1.05];
  const ps = P(cam, ...s), pa = P(cam, ...hand), pr = P(cam, ...head);
  ctx.strokeStyle = '#e2b48c'; ctx.lineWidth = lw(0.09, ps[2]); ctx.beginPath(); ctx.moveTo(ps[0], ps[1]); ctx.lineTo(pa[0], pa[1]); ctx.stroke();
  ctx.strokeStyle = '#2b2b33'; ctx.lineWidth = lw(0.04, pa[2]); ctx.beginPath(); ctx.moveTo(pa[0], pa[1]); ctx.lineTo(pr[0], pr[1]); ctx.stroke();
  const rr = lw(0.15, pr[2]);
  ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.strokeStyle = look.shirt; ctx.lineWidth = Math.max(1.2, rr * 0.28);
  ctx.beginPath(); ctx.ellipse(pr[0], pr[1], rr, rr * 0.8, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  if (p.swing >= 0 && p.swing < 0.22) {   // svepet syns som en båge
    ctx.strokeStyle = 'rgba(255,255,255,' + (0.5 * (1 - p.swing / 0.22)).toFixed(2) + ')'; ctx.lineWidth = rr * 0.8; ctx.beginPath();
    for (let a = -1.3, i = 0; a <= phi; a += 0.25, i++) { const q = P(cam, s[0] + rs * Math.cos(a) * 1.05, 1.15, s[2] + fwd * Math.sin(a) * 1.05); if (i) ctx.lineTo(q[0], q[1]); else ctx.moveTo(q[0], q[1]); }
    ctx.stroke();
  }
}

function ball(ctx, cam, W) {
  const b = W.ball;
  if (W.trail.length > 1) {
    const col = TRAIL[b.spin] || '#fff'; ctx.lineCap = 'round';
    for (let i = 1; i < W.trail.length; i++) {
      const a = P(cam, ...W.trail[i - 1]), c = P(cam, ...W.trail[i]), k = i / W.trail.length;
      ctx.strokeStyle = col; ctx.globalAlpha = k * 0.75; ctx.lineWidth = Math.max(1, size(cam, b.spin === 'power' ? 0.16 : 0.09, c[2]) * k);
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(c[0], c[1]); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  const p = P(cam, b.x, b.y, b.z), r = Math.max(2.2, size(cam, 0.075, p[2]));
  ctx.fillStyle = '#e9ff52'; ctx.strokeStyle = '#6d7a10'; ctx.lineWidth = Math.max(0.8, r * 0.25);
  ctx.beginPath(); ctx.arc(p[0], p[1], r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
}
function shadow(ctx, cam, b) { if (b.y < 8) ellipse(ctx, cam, b.x, b.z, 0.09 + b.y * 0.012, 'rgba(0,0,0,' + clamp(0.5 - b.y * 0.04, 0.15, 0.5).toFixed(2) + ')'); }

/* ---------- Effekter: dammoln på grus, ringar där bollen studsar ---------- */
export function makeFx() { return { list: [] }; }
export function fxBounce(fx, W, x, z) { fx.list.push({ k: W.surf === 'clay' ? 'dust' : 'ring', x, z, t0: W.t }); if (fx.list.length > 12) fx.list.shift(); }
function drawFx(ctx, cam, fx, W, far) {
  for (const f of fx.list) {
    if ((f.z < 0) !== far) continue;
    const k = (W.t - f.t0) / 0.6; if (k > 1 || k < 0) continue;
    if (f.k === 'ring') ellipse(ctx, cam, f.x, f.z, 0.1 + k * 0.5, null, 'rgba(255,255,255,' + (0.6 * (1 - k)).toFixed(2) + ')', 1.5);
    else for (let i = 0; i < 5; i++) { const a = i * 1.26 + f.x, r = 0.15 + k * 0.6; ellipse(ctx, cam, f.x + Math.cos(a) * r * 0.6, f.z + Math.sin(a) * r * 0.4, 0.12 + k * 0.25, 'rgba(232,170,120,' + (0.45 * (1 - k)).toFixed(2) + ')'); }
  }
}

/* ---------- Allt: o = { top, bottom (plats för knappar), mark (studspunkten), preview, names } ---------- */
let camKey = '', cam = null;
export function draw(ctx, w, h, W, fx, o = {}) {
  const key = [w, h, o.top | 0, o.bottom | 0].join();
  if (key !== camKey) { camKey = key; cam = camera(w, h, o.top || 0, o.bottom || 0); }
  arena(ctx, cam, W.surf);
  const b = W.ball, ballShown = W.phase !== 'serve' || true;
  const ready = [0, 1].map((i) => (i === 0 ? !!W.queued : !!(W.pl[i].plan && W.pl[i].plan.t && W.pl[i].plan.t - W.t < 0.45)));
  if (o.mark && W.hint && b.by === 1 && b.bounces === 0 && !b.net && W.phase === 'rally') {
    const k = (W.t * 3) % 1; ellipse(ctx, cam, W.hint.x, W.hint.z, 0.28 + 0.08 * k, null, 'rgba(255,255,255,0.55)', 1.5);
  }
  const items = W.pl.map((p, i) => ({ z: p.z, d: () => player(ctx, cam, p, LOOK[i], { ready: ready[i] }, W.t) }));
  if (ballShown) items.push({ z: b.z + 0.01, d: () => ball(ctx, cam, W) });
  items.sort((a, c) => a.z - c.z);
  // bortre halvan, nätet, närmre halvan
  drawFx(ctx, cam, fx, W, true);
  for (const p of W.pl) if (p.z < 0) ellipse(ctx, cam, p.x, p.z, 0.38, 'rgba(0,0,0,0.32)');
  if (b.z < 0) shadow(ctx, cam, b);
  for (const it of items) if (it.z < 0) it.d();
  net(ctx, cam);
  drawFx(ctx, cam, fx, W, false);
  for (const p of W.pl) if (p.z >= 0) ellipse(ctx, cam, p.x, p.z, 0.38, 'rgba(0,0,0,0.32)');
  if (b.z >= 0) shadow(ctx, cam, b);
  for (const it of items) if (it.z >= 0) it.d();
  texts(ctx, w, h, W, o);
  if (!o.preview) hud(ctx, w, h, W, o);
  return cam;
}

function texts(ctx, w, h, W, o) {
  const now = W.t, act = W.msgs.filter((m) => now >= m.t0);
  const big = act.filter((m) => m.big).slice(-1)[0], small = act.filter((m) => !m.big).slice(-1)[0];
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const m of [big, small]) {
    if (!m) continue;
    const k = (now - m.t0) / m.dur, pop = Math.min(1, (now - m.t0) / 0.14), a = k > 0.8 ? (1 - k) / 0.2 : 1;
    const fs = Math.round((m.big ? Math.min(w * 0.13, 64) : Math.min(w * 0.07, 30)) * (0.6 + 0.4 * pop) * (o.preview ? 0.8 : 1));
    const y = m.big ? h * 0.36 : h * (o.preview ? 0.62 : 0.48);
    ctx.globalAlpha = clamp(a, 0, 1);
    ctx.font = 'italic 900 ' + fs + 'px system-ui, -apple-system, "Segoe UI", sans-serif';
    const txt = tr(m.text);
    ctx.lineWidth = Math.max(3, fs * 0.16); ctx.strokeStyle = 'rgba(5,6,26,0.85)'; ctx.strokeText(txt, w / 2, y);
    ctx.fillStyle = m.color || (m.big ? '#ffffff' : '#36d6e7'); ctx.fillText(txt, w / 2, y);
    ctx.globalAlpha = 1;
  }
}

// Poängtavlan överst, servefarten, kraftmätaren och tips nederst.
function hud(ctx, w, h, W, o) {
  const m = W.m, c = call(m), srv = server(m), names = o.names || ['DU', 'DATORN'];
  const pts = c.deuce ? ['40', '40'] : c.adv != null ? (c.adv === 0 ? ['AD', ''] : ['', 'AD']) : [c.a, c.b];
  const fs = Math.round(clamp(w * 0.038, 12, 17)), rowH = fs * 1.55, bw = fs * 12.5, x0 = (w - bw) / 2, y0 = (o.top || 0) - rowH * 2 - 6;
  ctx.fillStyle = 'rgba(5,6,26,0.78)'; ctx.fillRect(x0, Math.max(4, y0), bw, rowH * 2);
  ctx.strokeStyle = 'rgba(54,214,231,0.55)'; ctx.lineWidth = 1; ctx.strokeRect(x0 + 0.5, Math.max(4, y0) + 0.5, bw - 1, rowH * 2 - 1);
  ctx.textBaseline = 'middle'; ctx.font = '700 ' + fs + 'px system-ui, -apple-system, "Segoe UI", sans-serif';
  for (const i of [0, 1]) {
    const y = Math.max(4, y0) + rowH * (i + 0.5);
    ctx.fillStyle = LOOK[i].shirt; ctx.fillRect(x0 + 6, y - fs * 0.45, 4, fs * 0.9);
    ctx.textAlign = 'left'; ctx.fillStyle = '#e8ecff'; ctx.fillText(tr(names[i]), x0 + 16, y);
    if (srv === i && m.over < 0) { ctx.fillStyle = '#e9ff52'; ctx.beginPath(); ctx.arc(x0 + bw * 0.56, y, fs * 0.28, 0, Math.PI * 2); ctx.fill(); }
    ctx.textAlign = 'center'; ctx.fillStyle = '#ffd23f'; ctx.fillText(String(m.g[i]), x0 + bw * 0.7, y);
    ctx.fillStyle = '#ffffff'; ctx.fillText(m.over < 0 ? pts[i] : '', x0 + bw * 0.88, y);
  }
  // fart på serven
  if (W.kmh && W.ball.serve && W.phase !== 'serve' && W.t - (W.pt || 0) < 2.2) {
    ctx.textAlign = 'right'; ctx.fillStyle = '#ffd23f'; ctx.font = '800 ' + fs + 'px system-ui, sans-serif';
    ctx.fillText(W.kmh + ' km/h', w - 12, Math.max(4, y0) + rowH * 2 + fs);
  }
  // kraftmätaren
  const mw = Math.min(w * 0.5, 240), mh = 8, mx = (w - mw) / 2, my = h - (o.bottom || 0) + 14;
  ctx.fillStyle = 'rgba(5,6,26,0.7)'; ctx.fillRect(mx - 2, my - 2, mw + 4, mh + 4);
  const full = W.meter >= 1, pulse = full ? 0.6 + 0.4 * Math.sin(W.t * 10) : 1;
  ctx.fillStyle = full ? 'rgba(255,74,61,' + pulse.toFixed(2) + ')' : '#36d6e7'; ctx.fillRect(mx, my, mw * W.meter, mh);
  ctx.font = '700 ' + Math.round(fs * 0.75) + 'px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = full ? '#ff8a7d' : '#9fb0d8';
  ctx.fillText(tr(full ? 'KRAFTSLAG: SVEP UPPÅT' : 'KRAFT'), w / 2, my + mh + fs * 0.9);
  if (o.tip) { ctx.font = '600 ' + Math.round(fs * 0.9) + 'px system-ui, sans-serif'; ctx.fillStyle = '#e8ecff'; ctx.fillText(tr(o.tip), w / 2, my - fs * 1.1); }
}
