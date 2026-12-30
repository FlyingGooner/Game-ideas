// games/frispark/physics.js – Skruvskott: bollens flykt utan DOM. Målet står på z = 0 (x = -3,66…3,66, upp till 2,44),
// planen ligger mot +z. Fasta tidssteg 1/120 s: tyngdkraft, luftmotstånd, skruv (Magnus, åt sidan i förhållande till
// farten), vind och studs mot gräset. solve() räknar fram riktning och höjd så att bollen med vald fart och skruv
// når en punkt i målets plan – svepet säger alltså vart bollen ska, och skruven syns som en båge dit.
export const GOAL = { hw: 3.66, h: 2.44, post: 0.06, back: 2.0, roof: 1.5 };
export const R = 0.11, GRAV = 9.81, DRAG = 0.0105, DT = 1 / 120, WALL_D = 9.15;
export const BOX = { d: 16.5, hw: 20.16, sd: 5.5, shw: 9.16, spot: 11 };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function newBall(x, z) { return { x, y: R, z, vx: 0, vy: 0, vz: 0, curl: 0, rot: 0, spinAxis: [1, 0, 0], live: false, bounces: 0 }; }

// Acceleration: luftmotstånd, skruv (curl m/s² vid 25 m/s, + = åt höger för den som skjuter mot målet) och vind (m/s i x).
export function accel(b, wind = 0) {
  const v = Math.hypot(b.vx, b.vy, b.vz) || 1e-6, vh = Math.hypot(b.vx, b.vz) || 1e-6, k = DRAG * v;
  let ax = -k * b.vx + wind * 0.11, ay = -GRAV - k * b.vy, az = -k * b.vz;
  if (b.curl && b.y > R + 0.02) { const m = b.curl * (v / 25); ax += m * (-b.vz / vh); az += m * (b.vx / vh); }
  return [ax, ay, az];
}
// Ett steg. Studs mot marken (lägre och tröttare på gräs); skruven dör ut när bollen rullar.
export function step(b, dt = DT, wind = 0) {
  const [ax, ay, az] = accel(b, wind);
  b.vx += ax * dt; b.vy += ay * dt; b.vz += az * dt;
  b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
  const v = Math.hypot(b.vx, b.vy, b.vz);
  b.rot += v * dt / R;
  if (b.y < R) {
    b.y = R;
    if (b.vy < -1.2) { b.vy = -b.vy * 0.52; b.vx *= 0.8; b.vz *= 0.8; b.bounces++; b.curl *= 0.4; return 'bounce'; }
    b.vy = 0; b.vx *= 1 - 1.4 * dt; b.vz *= 1 - 1.4 * dt; b.curl = 0;
  }
  return null;
}
// Var bollen passerar planet z = zp (utan mur och målvakt). null om den aldrig når dit.
export function crossing(b0, wind = 0, zp = 0, maxT = 4) {
  const b = { ...b0 };
  for (let t = 0; t < maxT; t += DT) {
    const pz = b.z, px = b.x, py = b.y;
    step(b, DT, wind);
    if (b.z <= zp && pz > zp) { const k = (pz - zp) / (pz - b.z || 1); return { x: px + (b.x - px) * k, y: py + (b.y - py) * k, t: t + DT * k, v: Math.hypot(b.vx, b.vy, b.vz) }; }
    if (Math.hypot(b.vx, b.vz) < 0.3 && b.y <= R + 0.001) return null;
  }
  return null;
}
// Banan som punkter (för siktet och demon).
export function path(b0, wind = 0, maxT = 3, every = 3) {
  const b = { ...b0 }, out = [[b.x, b.y, b.z]];
  for (let i = 1; i < maxT / DT; i++) { step(b, DT, wind); if (i % every === 0) out.push([b.x, b.y, b.z]); if (b.z < -0.3) break; }
  return out;
}
// Riktningen (vinkel åt sidan mot målets mitt och höjdvinkel) blir en starthastighet.
export function launch(from, yaw, elev, speed) {
  const fx = -from.x, fz = -from.z, L = Math.hypot(fx, fz) || 1, f = [fx / L, fz / L], r = [-f[1], f[0]];
  const c = Math.cos(yaw), s = Math.sin(yaw), dx = f[0] * c + r[0] * s, dz = f[1] * c + r[1] * s;
  return { vx: dx * Math.cos(elev) * speed, vy: Math.sin(elev) * speed, vz: dz * Math.cos(elev) * speed };
}
// Hitta yaw och elev så att bollen (fart, skruv, vind) passerar (tx, ty) i målets plan. Får inte bollen höjden blir den så hög det går.
export function solve(from, tx, ty, speed, curl, wind = 0) {
  const D = Math.hypot(from.x, from.z);
  let elev = Math.atan((ty - R) / D + 0.5 * GRAV * D / (speed * speed));
  // starta med vinkeln mot punkten, sett från bollen
  const fwd = [-from.x / D, -from.z / D], rt = [-fwd[1], fwd[0]], rel = [tx - from.x, -from.z];
  let yaw = Math.atan2(rel[0] * rt[0] + rel[1] * rt[1], rel[0] * fwd[0] + rel[1] * fwd[1]);
  let best = null;
  for (let i = 0; i < 10; i++) {
    const v = launch(from, yaw, elev, speed), b = { ...newBall(from.x, from.z), ...v, curl };
    const c = crossing(b, wind, 0);
    if (!c) { elev += 0.06; continue; }
    const ex = tx - c.x, ey = ty - c.y, err = Math.hypot(ex, ey);
    if (!best || err < best.err) best = { yaw, elev, err, t: c.t };
    if (err < 0.02) break;
    yaw += (ex / D) * (from.z / D);
    elev = clamp(elev + (ey / D) * 0.95, -0.05, 0.75);
  }
  return best || { yaw, elev, err: 9, t: 1 };
}
// Avstånd från punkten p till sträckan a–b (2D eller 3D).
export function segDist(p, a, b) {
  const n = p.length, d = [], w = [];
  for (let i = 0; i < n; i++) { d.push(b[i] - a[i]); w.push(p[i] - a[i]); }
  let dd = 0, wd = 0; for (let i = 0; i < n; i++) { dd += d[i] * d[i]; wd += w[i] * d[i]; }
  const t = clamp(dd ? wd / dd : 0, 0, 1); let s = 0;
  for (let i = 0; i < n; i++) { const e = a[i] + d[i] * t - p[i]; s += e * e; }
  return Math.sqrt(s);
}
// Studs mot stolpar och ribba (cylindrar med radien GOAL.post). Returnerar 'post'/'bar' eller null.
export function frame(b) {
  if (Math.abs(b.z) > R + GOAL.post + 0.05) return null;
  const rr = R + GOAL.post;
  for (const sx of [-1, 1]) {   // stolparna: lodräta
    const px = sx * (GOAL.hw + GOAL.post), dx = b.x - px, dz = b.z, d = Math.hypot(dx, dz);
    if (d < rr && b.y < GOAL.h + GOAL.post) { const nx = dx / (d || 1), nz = dz / (d || 1); bounceOff(b, [nx, 0, nz], rr - d); return 'post'; }
  }
  const dy = b.y - (GOAL.h + GOAL.post), dz = b.z, d = Math.hypot(dy, dz);   // ribban: längs x
  if (d < rr && Math.abs(b.x) < GOAL.hw + GOAL.post) { bounceOff(b, [0, dy / (d || 1), dz / (d || 1)], rr - d); return 'bar'; }
  return null;
}
function bounceOff(b, n, pen) {
  const vn = b.vx * n[0] + b.vy * n[1] + b.vz * n[2];
  b.x += n[0] * pen; b.y += n[1] * pen; b.z += n[2] * pen;
  if (vn < 0) { const k = 1.72; b.vx -= k * vn * n[0]; b.vy -= k * vn * n[1]; b.vz -= k * vn * n[2]; b.curl *= 0.3; }
}
// Är bollen helt över mållinjen innanför ramen?
export const inGoal = (b) => b.z < -R && Math.abs(b.x) < GOAL.hw && b.y < GOAL.h;
