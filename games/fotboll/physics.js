// games/fotboll/physics.js – Ytterfot: planen och bollen (0.8.1). Bollen har luftmotstånd (som sjunker över ungefär
// 13 m/s, så hårda skott håller farten), en rotation ω (rad/s) som ger magnuskraft (sidskruv svänger, överskruv dyker,
// underskruv flyter), ett flytande skott utan rotation som fladdrar, och studs och rullning där rotationen och
// friktionen mot gräset hänger ihop. Passningar och skott räknas fram med skjutmetoden: banan simuleras med samma
// steg som bollen och starthastigheten rättas tills bollen når punkten i tid – så siktet visar exakt den bana bollen
// tar. Ingen DOM; testas i Node (tools/tests/fotboll.node.mjs).
// Koordinater i meter: x åt sidan (-34…34), y uppåt, z längs planen (-52,5…52,5). Ditt lag anfaller mot z = -52,5.
export const PITCH = { hw: 34, hl: 52.5 };
export const GOAL = { hw: 3.66, h: 2.44, post: 0.06, back: 2.0 };
export const BOX = { d: 16.5, hw: 20.16, sd: 5.5, shw: 9.16, spot: 11 };
export const R = 0.11, GRAV = 9.81, DT = 1 / 120;
export const GRASS = { e: 0.55, mu: 0.3, slide: 0.4, roll: 1.1 };   // studs, friktion i studsen, glidfriktion, rullmotstånd m/s²
const KA = 0.5 * 1.2 * Math.PI * R * R / 0.43;   // ½·ρ·A/m
export const cd = (v) => 0.22 + 0.23 / (1 + Math.exp((v - 13) / 1.6));   // luftmotståndet sjunker vid hög fart
const cl = (S) => Math.min(0.35, 1.1 * S);   // lyftkraft av rotationen, S = R·|ω|/v
export const SPIN = 6.5;   // rad/s sidskruv per m/s² "curl" (samma skala som förut: 6 = fullt böjt svep)

export function newBall(x = 0, z = 0) { return { x, y: R, z, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0, ax: 0, az: 0, rot: 0, bounces: 0, kt: 0, kn: 0 }; }

// Krafterna i luften under ett tidssteg (samma i bollen och i skjutmetoden).
function air(b, dt) {
  const v = Math.hypot(b.vx, b.vy, b.vz);
  let ax = 0, ay = -GRAV, az = 0;
  if (v > 0.01) {
    const d = KA * cd(v) * v; ax -= d * b.vx; ay -= d * b.vy; az -= d * b.vz;
    const w = Math.hypot(b.wx || 0, b.wy || 0, b.wz || 0);
    if (w > 0.01) {   // magnus: k·Cl·v²·(ω̂ × v̂)
      const m = KA * cl(R * w / v) * v / w;
      ax += m * (b.wy * b.vz - b.wz * b.vy); ay += m * (b.wz * b.vx - b.wx * b.vz); az += m * (b.wx * b.vy - b.wy * b.vx);
      const k = Math.exp(-dt * 0.06); b.wx *= k; b.wy *= k; b.wz *= k;
    } else if (b.kn && v > 16) {   // flytande skott: små sidokrafter som byter håll
      const hv = Math.hypot(b.vx, b.vz) || 1, rx = -b.vz / hv, rz = b.vx / hv, f = 2.4 * Math.min(1, (v - 16) / 8);
      const s1 = Math.sin(b.kn + b.kt * 7.3) + 0.5 * Math.sin(b.kn * 1.7 + b.kt * 12.1), s2 = Math.cos(b.kn * 2.3 + b.kt * 5.9);
      ax += rx * f * s1; az += rz * f * s1; ay += f * 0.5 * s2;
    }
  }
  b.vx += ax * dt; b.vy += ay * dt; b.vz += az * dt; b.kt = (b.kt || 0) + dt;
}
// Marken: friktionen mellan kontaktpunkten och gräset (v + ω × r, r = (0, −R, 0)) ändrar fart och rotation;
// när kontaktpunkten står still rullar bollen och bromsas av rullmotstånd och luft.
function friction(b, dv) {   // dv: hur mycket glidningen får minska (m/s)
  const cx = b.vx + R * (b.wz || 0), cz = b.vz - R * (b.wx || 0), c = Math.hypot(cx, cz);
  if (c < 1e-4) return 0;
  const k = Math.min(dv, 0.4 * c) / c, dx = -cx * k, dz = -cz * k;   // ihålig sfär: rullning efter 2/5 av glidningen
  b.vx += dx; b.vz += dz; b.wx = (b.wx || 0) - 1.5 * dz / R; b.wz = (b.wz || 0) + 1.5 * dx / R;
  return c;
}
const rollDec = (v) => GRASS.roll + KA * cd(v) * v * v;

// Ett tidssteg. Returnerar 'bounce' eller null.
export function step(b, dt = DT) {
  const inAir = b.y > R + 0.001 || b.vy > 0;
  if (inAir) air(b, dt);
  b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
  const v = Math.hypot(b.vx, b.vz);
  b.rot += Math.hypot(v, b.vy) * dt / R;
  if (b.y <= R && b.vy <= 0) {
    b.y = R;
    if (b.vy < -1.1) {
      const vin = -b.vy; b.vy = vin * GRASS.e;
      friction(b, GRASS.mu * (1 + GRASS.e) * vin); b.wy = (b.wy || 0) * 0.6;
      b.bounces++; b.kn = 0; return 'bounce';
    }
    b.vy = 0; b.kn = 0; b.wy = (b.wy || 0) * Math.exp(-dt * 3);
    const c = friction(b, GRASS.slide * GRAV * dt);
    if (c < 0.3 && v > 0) {   // rullar: rullmotstånd och luft, rotationen följer farten
      const k = Math.max(0, v - rollDec(v) * dt) / v; b.vx *= k; b.vz *= k; b.wx = b.vz / R; b.wz = -b.vx / R;
    }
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

// Markpass: rullar från (x, z) till punkten och kommer fram med farten va. Returnerar hastigheten (med rullande
// rotation) och tiden. Farten tas fram genom att rullningen simuleras (rullmotstånd och luft).
function rollTo(v0, d) { let x = 0, v = v0, n = 0; while (x < d && v > 0 && n < 2400) { x += v * DT; v = Math.max(0, v - rollDec(v) * DT); n++; } return { v: x >= d ? v : -1, t: n * DT }; }
export function groundPass(from, to, va = 5) {
  const dx = to.x - from.x, dz = to.z - from.z, d = Math.max(0.5, Math.hypot(dx, dz));
  let lo = va, hi = 30;
  for (let i = 0; i < 26; i++) { const m = (lo + hi) / 2; if (rollTo(m, d).v < va) lo = m; else hi = m; }
  const v0 = hi, r = rollTo(v0, d), vx = dx / d * v0, vz = dz / d * v0;
  return { vx, vy: 0, vz, wx: vz / R, wy: 0, wz: -vx / R, ax: 0, az: 0, t: r.t };
}
// Luftboll som når punkten (to.x, y1, to.z) efter tiden t, med skruv curl (m/s² som förut, + = svänger åt höger sett i
// bollens riktning) och top (−1…1: + = överskruv som dyker, − = underskruv som flyter). Skjutmetoden: gissa, simulera
// med samma steg som bollen, rätta starthastigheten med felet, igen tills bollen når punkten.
export function loft(from, to, t, curl = 0, y0 = R, y1 = R, top = 0) {
  const dx = to.x - from.x, dz = to.z - from.z, d = Math.hypot(dx, dz) || 1, rx = -dz / d, rz = dx / d;
  const n = Math.max(6, Math.round(t / DT)), T = n * DT, tg = { x: to.x, y: y1, z: to.z };
  const w = { wx: -rx * top * 45, wy: -curl * SPIN, wz: -rz * top * 45 };
  const v = { vx: dx / T, vy: (y1 - y0 + 0.5 * GRAV * T * T) / T, vz: dz / T };
  for (let it = 0; it < 10; it++) {
    const b = { x: from.x, y: y0, z: from.z, ...v, ...w, kt: 0, kn: 0 };
    for (let i = 0; i < n; i++) { air(b, DT); b.x += b.vx * DT; b.y += b.vy * DT; b.z += b.vz * DT; }
    const ex = tg.x - b.x, ey = tg.y - b.y, ez = tg.z - b.z;
    if (Math.hypot(ex, ey, ez) < 0.004) break;
    v.vx += ex / T * 1.15; v.vy += ey / T * 1.15; v.vz += ez / T * 1.15;
  }
  return { ...v, ...w, ax: 0, az: 0, t: T };
}
// Skott mot en punkt (tx, ty) i mållinjens plan z = gz, med fart (m/s, ungefärlig snittfart) och skruv.
export function shot(from, tx, ty, gz, speed, curl = 0, top = 0) {
  const d = Math.hypot(tx - from.x, gz - from.z), t = Math.max(0.25, d / speed);
  return loft(from, { x: tx, z: gz }, t, curl, from.y ?? R, ty, top);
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
