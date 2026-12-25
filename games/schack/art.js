// games/schack/art.js – grafiken i Kungsdrag (0.4.0): brädet i valnöt och lönn med mässingsinläggning, och pjäserna
// (egna former) i buxbom och ebenholts med mässingskant. Allt ritas i kod och sparas som bilder per storlek.
import { P, N, B, R, Q, K } from './chess.js';

const mkCanvas = (w, h) => { const c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : document.createElement('canvas'); c.width = w; c.height = h; return c; };
const rng = (s) => () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };

/* ---------- Pjäserna (ritade i en ruta 100 × 100, mitten x = 50) ---------- */
const BASE = [[31, 93], [31, 87], [27, 84], [27, 80], [22, 77], [19, 74]];
const PROF = {
  [P]: [...BASE, [13, 70], [9, 57], [15, 54], [15, 50], [10, 48]],
  [R]: [...BASE, [17, 70], [15, 42], [20, 38], [20, 24]],
  [B]: [...BASE, [14, 70], [8, 54], [16, 51], [16, 47], [9, 45]],
  [Q]: [...BASE, [16, 70], [9, 51], [17, 49], [17, 45], [11, 43], [20, 30]],
  [K]: [...BASE, [17, 70], [10, 51], [18, 49], [18, 45], [12, 43], [17, 31], [17, 26]],
  [N]: [...BASE],
};
function smooth(c, pts) {
  c.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length - 1; i++) { const m = [(pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2]; c.quadraticCurveTo(pts[i][0], pts[i][1], m[0], m[1]); }
  c.lineTo(pts[pts.length - 1][0], pts[pts.length - 1][1]);
}
function lathe(c, prof) {
  const L = prof.map(([w, y]) => [50 - w, y]), Rr = prof.map(([w, y]) => [50 + w, y]).reverse();
  c.beginPath(); c.moveTo(L[0][0], L[0][1]);
  const pts = L.concat(Rr); smooth(c, pts); c.closePath();
}
function style(c, white) {
  const g = c.createLinearGradient(18, 0, 82, 0);
  if (white) [[0, '#8a6334'], [0.2, '#d4b080'], [0.42, '#f8ebcf'], [0.62, '#ead2a6'], [1, '#93693a']].forEach(([o, col]) => g.addColorStop(o, col));
  else [[0, '#070403'], [0.28, '#33241a'], [0.46, '#5b4533'], [0.64, '#2a1d15'], [1, '#050302']].forEach(([o, col]) => g.addColorStop(o, col));
  c.fillStyle = g; c.strokeStyle = white ? '#5e3f1c' : '#c09243'; c.lineWidth = white ? 1.7 : 1.5; c.lineJoin = 'round';
}
function part(c, white, draw) { style(c, white); c.beginPath(); draw(c); c.fill(); c.stroke(); }
function ball(c, white, x, y, r) { part(c, white, () => c.arc(x, y, r, 0, Math.PI * 2)); }

export function drawPiece(c, type, white) {
  c.save();
  // skugga på brädet
  c.fillStyle = 'rgba(0,0,0,0.35)'; c.beginPath(); c.ellipse(52, 93, 33, 6, 0, 0, Math.PI * 2); c.fill();
  if (type === N) {
    part(c, white, () => { lathe(c, BASE); });
    part(c, white, () => {   // hästhuvudet i profil, mot vänster
      const H = [[31, 75], [32, 62], [40, 52], [28, 47], [22, 39], [23, 31], [35, 21], [41, 13], [46, 6], [52, 13], [60, 15], [67, 27], [71, 44], [70, 60], [69, 75]];
      c.moveTo(H[0][0], H[0][1]); smooth(c, H); c.closePath();
    });
    c.fillStyle = white ? '#3a2410' : '#d8ac58'; c.beginPath(); c.arc(38, 28, 2.3, 0, Math.PI * 2); c.fill();   // ögat
    c.beginPath(); c.arc(26, 35, 1.4, 0, Math.PI * 2); c.fill();   // näsborren
    c.strokeStyle = white ? 'rgba(80,50,20,0.55)' : 'rgba(200,150,70,0.6)'; c.lineWidth = 1.2;   // manen
    for (let i = 0; i < 5; i++) { c.beginPath(); c.moveTo(56 + i * 2.6, 17 + i * 9); c.quadraticCurveTo(63 + i * 2, 20 + i * 9, 61 + i * 2.6, 26 + i * 9); c.stroke(); }
  } else {
    part(c, white, () => lathe(c, PROF[type]));
    if (type === P) ball(c, white, 50, 37, 12.5);
    if (type === R) part(c, white, () => { const T = [[29, 25], [29, 13], [37, 13], [37, 19], [45, 19], [45, 13], [55, 13], [55, 19], [63, 19], [63, 13], [71, 13], [71, 25]]; c.moveTo(T[0][0], T[0][1]); for (const p of T.slice(1)) c.lineTo(p[0], p[1]); c.closePath(); });
    if (type === B) {
      part(c, white, () => { const M = [[41, 46], [37, 38], [38, 29], [44, 21], [50, 15], [56, 21], [62, 29], [63, 38], [59, 46]]; c.moveTo(M[0][0], M[0][1]); smooth(c, M); c.closePath(); });
      c.strokeStyle = white ? '#5e3f1c' : '#c09243'; c.lineWidth = 2; c.beginPath(); c.moveTo(54, 24); c.lineTo(45, 36); c.stroke();   // skåran
      ball(c, white, 50, 12, 4.5);
    }
    if (type === Q) {
      part(c, white, () => { const C = [[30, 32], [27, 19], [36, 27], [41, 15], [46, 26], [50, 12], [54, 26], [59, 15], [64, 27], [73, 19], [70, 32]]; c.moveTo(C[0][0], C[0][1]); for (const p of C.slice(1)) c.lineTo(p[0], p[1]); c.closePath(); });
      for (const [x, y] of [[27, 18], [41, 14], [59, 14], [73, 18]]) ball(c, white, x, y, 3);
      ball(c, white, 50, 10, 4.8);
    }
    if (type === K) {
      part(c, white, () => { c.moveTo(36, 27); c.quadraticCurveTo(38, 14, 50, 15); c.quadraticCurveTo(62, 14, 64, 27); c.closePath(); });
      part(c, white, () => { c.rect(46.5, 2, 7, 15); });
      part(c, white, () => { c.rect(41, 6, 18, 6); });
    }
  }
  // glans: ett mjukt ljus uppifrån vänster
  c.globalCompositeOperation = 'source-atop';
  const gl = c.createLinearGradient(20, 0, 60, 100); gl.addColorStop(0, 'rgba(255,255,255,0.16)'); gl.addColorStop(0.5, 'rgba(255,255,255,0)'); c.fillStyle = gl; c.fillRect(0, 0, 100, 100);
  c.restore();
}

const sprites = new Map();
// En pjäs som bild i storleken s px (fyrkant). code: pjäskod från chess.js (vit 1–6, svart 9–14).
export function sprite(code, s) {
  const k = code + ':' + s; let c = sprites.get(k); if (c) return c;
  if (sprites.size > 80) sprites.clear();
  c = mkCanvas(s, s); const x = c.getContext('2d'), z = 1.06; x.translate(-0.03 * s, -0.016 * s); x.scale(s / 100 * z, s / 100 * z); drawPiece(x, code & 7, code < 8); sprites.set(k, c);
  return c;
}

/* ---------- Brädet ---------- */
const boards = new Map();
// Brädet med ram och koordinater, W px. Ger { img, fr (ramens bredd), sq (rutans storlek) }.
export function boardImage(W, flip) {
  const k = W + ':' + flip; let o = boards.get(k); if (o) return o;
  if (boards.size > 6) boards.clear();
  const c = mkCanvas(W, W), x = c.getContext('2d'), fr = Math.round(W * 0.055), sq = (W - 2 * fr) / 8, r = rng(7);
  // ramen: valnöt med ådring
  let g = x.createLinearGradient(0, 0, W, W); g.addColorStop(0, '#4a2d18'); g.addColorStop(0.5, '#2e1b0e'); g.addColorStop(1, '#1c1008'); x.fillStyle = g; x.fillRect(0, 0, W, W);
  x.lineWidth = Math.max(1, W / 500);
  for (let i = 0; i < 160; i++) { const y0 = r() * W, a = 2 + r() * 6; x.strokeStyle = r() < 0.5 ? `rgba(0,0,0,${0.08 + r() * 0.12})` : `rgba(255,200,140,${0.03 + r() * 0.05})`; x.beginPath(); for (let px = 0; px <= W; px += W / 40) { const y = y0 + Math.sin(px / W * 7 + i) * a; px ? x.lineTo(px, y) : x.moveTo(px, y); } x.stroke(); }
  // mässingslisten innanför ramen
  const brass = x.createLinearGradient(0, 0, W, W); brass.addColorStop(0, '#f3d98c'); brass.addColorStop(0.35, '#b88a35'); brass.addColorStop(0.6, '#e9c56c'); brass.addColorStop(1, '#8a6224');
  x.strokeStyle = brass; x.lineWidth = Math.max(2, fr * 0.14); x.strokeRect(fr * 0.55, fr * 0.55, W - fr * 1.1, W - fr * 1.1);
  x.strokeStyle = 'rgba(0,0,0,0.6)'; x.lineWidth = Math.max(1, fr * 0.06); x.strokeRect(fr - 1, fr - 1, W - 2 * fr + 2, W - 2 * fr + 2);
  // rutorna: lönn och valnöt, ådringen åt olika håll
  for (let rr = 0; rr < 8; rr++) for (let ff = 0; ff < 8; ff++) {
    const light = (rr + ff) % 2 === 0, X = fr + ff * sq, Y = fr + rr * sq, v = (r() - 0.5) * 10;
    x.fillStyle = light ? `rgb(${220 + v},${186 + v},${136 + v})` : `rgb(${112 + v},${70 + v * 0.7},${40 + v * 0.5})`;
    x.fillRect(X, Y, sq + 0.5, sq + 0.5);
    x.save(); x.beginPath(); x.rect(X, Y, sq, sq); x.clip();
    const hor = (rr + ff) % 2 === 0; x.lineWidth = Math.max(0.6, sq / 70);
    for (let i = 0; i < 9; i++) {
      const o = r() * sq, a = sq * (0.02 + r() * 0.04); x.strokeStyle = light ? `rgba(150,100,50,${0.08 + r() * 0.1})` : `rgba(20,10,4,${0.12 + r() * 0.14})`; x.beginPath();
      for (let t = 0; t <= 1.001; t += 0.1) { const p = t * sq, w = Math.sin(t * 5 + i * 2) * a; if (hor) { t ? x.lineTo(X + p, Y + o + w) : x.moveTo(X + p, Y + o + w); } else { t ? x.lineTo(X + o + w, Y + p) : x.moveTo(X + o + w, Y + p); } }
      x.stroke();
    }
    x.restore();
  }
  // fernissa: ljus uppifrån och mörka hörn
  g = x.createLinearGradient(0, 0, W * 0.7, W); g.addColorStop(0, 'rgba(255,240,210,0.10)'); g.addColorStop(0.5, 'rgba(255,240,210,0)'); x.fillStyle = g; x.fillRect(0, 0, W, W);
  g = x.createRadialGradient(W / 2, W / 2, W * 0.3, W / 2, W / 2, W * 0.75); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.35)'); x.fillStyle = g; x.fillRect(0, 0, W, W);
  // koordinaterna i mässing på ramen
  x.fillStyle = '#d9b25c'; x.font = `600 ${Math.round(fr * 0.5)}px Georgia, "Times New Roman", serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
  for (let i = 0; i < 8; i++) {
    const f = flip ? 7 - i : i, rk = flip ? i + 1 : 8 - i;
    x.fillText('abcdefgh'[f], fr + (i + 0.5) * sq, W - fr / 2); x.fillText(String(rk), fr / 2, fr + (i + 0.5) * sq);
  }
  o = { img: c, fr, sq }; boards.set(k, o);
  return o;
}
