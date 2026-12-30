// games/fotboll/body.js – Ytterfot: spelarnas kroppar som bollen kan träffa (0.8.2). Kroppen är kapslar mellan
// lederna från rig.js: underben, lår, bål, huvud, överarmar och underarmar. Bollen studsar mot kapseln den träffar
// (mjukare mot kroppen än mot stolpen) och tappar en del av farten och rotationen längs ytan. Ingen DOM; testas i Node.
import { joints } from './rig.js';
import { R } from './physics.js';

// Kapslarna { a, b, r, part } för ställningen P.
export function capsules(P) {
  const J = joints(P), c = [];
  for (const L of J.legs) { c.push({ a: L.knee, b: L.ankle, r: 0.065, part: 'leg' }, { a: L.hip, b: L.knee, r: 0.085, part: 'leg' }); }
  c.push({ a: J.pelvis, b: J.neck, r: 0.16, part: 'body' }, { a: J.head, b: J.head, r: 0.115, part: 'head' });
  for (const A of J.arms) { c.push({ a: A.sh, b: A.el, r: 0.05, part: 'arm' }, { a: A.el, b: A.ha, r: 0.045, part: 'arm' }); }
  return c;
}
const E = { leg: 0.5, body: 0.42, head: 0.55, arm: 0.35 };
// Bollen mot kapslarna: flyttar ut bollen, studsar den och returnerar kroppsdelen som träffades (eller null).
export function hitBody(b, caps) {
  let best = null;   // den kapsel bollen går djupast in i
  for (const k of caps) {
    const ax = k.a[0], ay = k.a[1], az = k.a[2], vx = k.b[0] - ax, vy = k.b[1] - ay, vz = k.b[2] - az, l = vx * vx + vy * vy + vz * vz;
    const t = l ? Math.max(0, Math.min(1, ((b.x - ax) * vx + (b.y - ay) * vy + (b.z - az) * vz) / l)) : 0;
    const cx = ax + vx * t, cy = ay + vy * t, cz = az + vz * t, d = Math.hypot(b.x - cx, b.y - cy, b.z - cz), pen = R + k.r - d;
    if (pen > 0 && d > 1e-6 && (!best || pen > best.pen)) best = { k, cx, cy, cz, d, pen };
  }
  if (!best) return null;
  const { k, d, pen } = best, nx = (b.x - best.cx) / d, ny = (b.y - best.cy) / d, nz = (b.z - best.cz) / d, vn = b.vx * nx + b.vy * ny + b.vz * nz;
  b.x += nx * pen; b.y += ny * pen; b.z += nz * pen;
  if (vn >= 0) return null;
  const e = E[k.part], tx = b.vx - vn * nx, ty = b.vy - vn * ny, tz = b.vz - vn * nz;   // längs ytan
  b.vx = tx * 0.7 - e * vn * nx; b.vy = ty * 0.7 - e * vn * ny; b.vz = tz * 0.7 - e * vn * nz;
  b.wx *= 0.3; b.wy *= 0.3; b.wz *= 0.3; b.kn = 0; b.ax = b.az = 0;
  return k.part;
}
