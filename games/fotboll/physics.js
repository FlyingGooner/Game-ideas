// games/fotboll/physics.js – Ytterfot: planen och bollen. Samma fysik som Matchboll (games/tennis/physics.js): inget
// luftmotstånd, tyngdkraft, skruv som en jämn sidokraft fram till första studsen, studs mot underlaget – så att varje
// passning och skott kan räknas fram exakt och siktet visar samma bana som bollen sedan tar. Fotbollen rullar också:
// på marken bromsas den jämnt (rullmotstånd). Ingen DOM; testas i Node (tools/tests/fotboll.node.mjs).
// Koordinater i meter: x åt sidan (-34…34), y uppåt, z längs planen (-52,5…52,5). Ditt lag anfaller mot z = -52,5.
export const PITCH = { hw: 34, hl: 52.5 };
export const GOAL = { hw: 3.66, h: 2.44, post: 0.06, back: 2.0 };
export const BOX = { d: 16.5, hw: 20.16, sd: 5.5, shw: 9.16, spot: 11 };
export const R = 0.11, GRAV = 9.81, DT = 1 / 120;
export const GRASS = { e: 0.55, f: 0.82, roll: 1.4 };   // studs, fart kvar efter studs, rullmotstånd m/s²

export function newBall(x = 0, z = 0) { return { x, y: R, z, vx: 0, vy: 0, vz: 0, ax: 0, az: 0, rot: 0, bounces: 0 }; }

// Ett tidssteg. Returnerar 'bounce' eller null.
export function step(b, dt = DT) {
  const air = b.y > R + 0.001 || b.vy > 0;
  if (air) {
    b.vy -= GRAV * dt;
    if ((b.ax || b.az) && !b.bounces) { b.vx += b.ax * dt; b.vz += b.az * dt; }   // skruven: bollen svänger i luften fram till studsen
  }
  b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
  const v = Math.hypot(b.vx, b.vz);
  b.rot += Math.hypot(v, b.vy) * dt / R;
  if (b.y <= R && b.vy <= 0) {
    b.y = R;
    if (b.vy < -1.1) {
      b.vy = -b.vy * GRASS.e; b.vx *= GRASS.f; b.vz *= GRASS.f; b.bounces++; b.ax = b.az = 0;
      return 'bounce';
    }
    b.vy = 0; b.ax = b.az = 0;
    if (v > 0) { const k = Math.max(0, v - GRASS.roll * dt) / v; b.vx *= k; b.vz *= k; }   // rullar
  }
  return null;
}

// Bollens väg framåt: punkter var 1/30 s { t, x, y, z }.
export function predict(b0, T = 3) {
  const b = { ...b0 }, out = [];
  for (let i = 1, n = Math.round(T / DT); i <= n; i++) {
    step(b);
    if (i % 4 === 0) out.push({ t: i * DT, x: b.x, y: b.y, z: b.z });
    if (b.y <= R && Math.hypot(b.vx, b.vz) < 0.05) break;
  }
  return out;
}

// Markpass: rullar från (x, z) till punkten och kommer fram med farten va. Returnerar hastigheten och tiden.
export function groundPass(from, to, va = 5) {
  const dx = to.x - from.x, dz = to.z - from.z, d = Math.max(0.5, Math.hypot(dx, dz));
  const v0 = Math.min(26, Math.sqrt(va * va + 2 * GRASS.roll * d)), vaR = Math.sqrt(Math.max(0, v0 * v0 - 2 * GRASS.roll * d));
  return { vx: dx / d * v0, vy: 0, vz: dz / d * v0, ax: 0, az: 0, t: (v0 - vaR) / GRASS.roll || d / v0 };
}
// Luftboll som landar exakt i punkten efter tiden t, med skruv curl (m/s², + = åt höger sett i bollens riktning).
// Som solve() i Matchboll: sidokraften räknas bort ur starthastigheten, så bollen svänger men landar där den ska.
export function loft(from, to, t, curl = 0, y0 = R, y1 = R) {
  const dx = to.x - from.x, dz = to.z - from.z, d = Math.hypot(dx, dz) || 1, rx = -dz / d, rz = dx / d;
  const ax = rx * curl, az = rz * curl;
  return { vx: (dx - 0.5 * ax * t * t) / t, vy: (y1 - y0 + 0.5 * GRAV * t * t) / t, vz: (dz - 0.5 * az * t * t) / t, ax, az, t };
}
// Skott mot en punkt (tx, ty) i mållinjens plan z = gz, med fart (m/s) och skruv.
export function shot(from, tx, ty, gz, speed, curl = 0) {
  const d = Math.hypot(tx - from.x, gz - from.z), t = Math.max(0.25, d / speed);
  return loft(from, { x: tx, z: gz }, t, curl, from.y ?? R, ty);
}
// Var bollen passerar planet z = zp (null om den aldrig gör det inom T s).
export function crossing(b0, zp, T = 3) {
  const b = { ...b0 };
  for (let t = 0; t < T; t += DT) {
    const pz = b.z, px = b.x, py = b.y;
    step(b);
    if ((pz - zp) * (b.z - zp) <= 0 && pz !== b.z) { const k = (pz - zp) / (pz - b.z); return { x: px + (b.x - px) * k, y: py + (b.y - py) * k, t: t + DT * k }; }
    if (b.y <= R && Math.hypot(b.vx, b.vz) < 0.2) return null;
  }
  return null;
}
export const inGoal = (x, y) => Math.abs(x) < GOAL.hw && y < GOAL.h;
