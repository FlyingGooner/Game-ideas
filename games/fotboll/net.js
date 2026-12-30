// games/fotboll/net.js – Ytterfot: målnätet som ett tyg (0.8.2). Nätet bakom målet du anfaller (z = −52,5) är ett
// gitter av punkter på bakstycket, taket och sidorna. Kanterna sitter fast i ramen och marken; de andra punkterna
// dras mot sin viloplats och mot grannarna (fjädrar) och dämpas. Bollen trycker undan punkterna och nätet bromsar
// bollen med samma kraft, så bollen fastnar i nätet och nätet svänger tillbaka. Ingen DOM; testas i Node.
// Formen är samma som gl3d.js ritar: djup back, taket till roof, bakre ribban på höjden top.
import { PITCH, GOAL, R } from './physics.js';

export const G2 = { back: GOAL.back, roof: 1.5, top: 2.3 };
const hw = GOAL.hw;
// ytorna i lokala mått: (u, v) 0–1 → [x, y, djup bakom mållinjen (negativt)]; us × vs rutor
export const SURFS = [
  { fn: (u, v) => [-hw + 2 * hw * u, G2.top * v, -G2.back + (G2.back - G2.roof) * v], us: 18, vs: 7, dir: [0, 0, 1] },      // bakstycket
  { fn: (u, v) => [-hw + 2 * hw * u, GOAL.h - (GOAL.h - G2.top) * v, -G2.roof * v], us: 18, vs: 4, dir: [0, 0.4, 0.6] },    // taket
  { fn: (u, v) => [-hw, v * (GOAL.h - (GOAL.h - G2.top) * u), -G2.back * u * (1 - v) - G2.roof * u * v], us: 6, vs: 6, dir: [-1, 0, 0] },   // vänster sida
  { fn: (u, v) => [hw, v * (GOAL.h - (GOAL.h - G2.top) * u), -G2.back * u * (1 - v) - G2.roof * u * v], us: 6, vs: 6, dir: [1, 0, 0] },     // höger sida
];
const K_REST = 55, K_NB = 260, DAMP = 5.5, K_BALL = 420, SLACK = R + 0.035;

// Nätet vid målet med mållinjen gz (−52,5): punkterna i världen.
export function makeNet(gz = -PITCH.hl) {
  const end = Math.sign(gz);
  const surfs = SURFS.map((S) => {
    const nu = S.us + 1, nv = S.vs + 1, n = nu * nv, p0 = new Float32Array(n * 3), fixed = new Uint8Array(n);
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const k = j * nu + i, q = S.fn(i / S.us, j / S.vs);
      p0[k * 3] = q[0]; p0[k * 3 + 1] = q[1]; p0[k * 3 + 2] = end * (PITCH.hl - q[2]);
      fixed[k] = i === 0 || j === 0 || i === S.us || j === S.vs ? 1 : 0;
    }
    const l = Math.hypot(...S.dir), nrm = [S.dir[0] / l, S.dir[1] / l, S.dir[2] / l * end];   // utåt från målet
    return { nu, nv, p0, p: Float32Array.from(p0), v: new Float32Array(n * 3), fixed, nrm };
  });
  return { gz, end, surfs, active: false, still: 0, touch: 0 };   // touch: hur många steg bollen har rört nätet (nollas vid nästa frispark)
}

// Ett tidssteg. b: bollen när den har gått in i målet (annars null). Returnerar true om bollen rör nätet.
// Kontakten: punkter nära bollen i sidled som bollen har nått eller passerat (längs nätets riktning utåt) flyttas
// med bollen – så också ett hårt skott, som flyttar sig mer än punkternas avstånd på ett steg, fastnar.
export function netStep(net, b, dt) {
  let touch = false, energy = 0;
  const near = !!b && Math.abs(b.z - net.gz) < G2.back + 1.5 && Math.abs(b.x) < hw + 1 && b.y < GOAL.h + 1;
  if (!net.active && !near) return false;
  let fx = 0, fy = 0, fz = 0;
  for (const s of net.surfs) {
    const { nu, nv, p0, p, v, fixed, nrm } = s;
    for (let j = 1; j < nv - 1; j++) for (let i = 1; i < nu - 1; i++) {
      const k = j * nu + i, a = k * 3;
      if (fixed[k]) continue;
      for (let c = 0; c < 3; c++) {
        const nb = (p[a - 3 + c] + p[a + 3 + c] + p[a - nu * 3 + c] + p[a + nu * 3 + c]) * 0.25;
        v[a + c] += (K_REST * (p0[a + c] - p[a + c]) + K_NB * (nb - p[a + c])) * dt;
        v[a + c] *= Math.exp(-DAMP * dt);
        p[a + c] += v[a + c] * dt;
      }
      if (near) {   // bollen trycker undan punkten; punkten drar bollen tillbaka mot viloplatsen
        const dx = b.x - p[a], dy = b.y - p[a + 1], dz = b.z - p[a + 2], along = dx * nrm[0] + dy * nrm[1] + dz * nrm[2];
        const lat = Math.hypot(dx - along * nrm[0], dy - along * nrm[1], dz - along * nrm[2]);
        if (lat < 0.32 && along > -SLACK && along < 1.2) {
          const pen = (along + SLACK) * (1 - lat / 0.32);
          p[a] += nrm[0] * pen; p[a + 1] += nrm[1] * pen; p[a + 2] += nrm[2] * pen;
          v[a] = b.vx * 0.5; v[a + 1] = b.vy * 0.5; v[a + 2] = b.vz * 0.5;
          fx += p0[a] - p[a]; fy += p0[a + 1] - p[a + 1]; fz += p0[a + 2] - p[a + 2]; touch = true;
        }
      }
      energy += Math.abs(p[a] - p0[a]) + Math.abs(p[a + 1] - p0[a + 1]) + Math.abs(p[a + 2] - p0[a + 2]) + (Math.abs(v[a]) + Math.abs(v[a + 1]) + Math.abs(v[a + 2])) * 0.05;
    }
  }
  if (touch) {
    const k0 = b.vx * fx + b.vy * fy + b.vz * fz < 0 ? 1 : 0.05;   // nätet bromsar bollen på väg ut men trycker knappt tillbaka (slappt tyg)
    b.vx += fx * K_BALL * k0 * dt; b.vy += fy * K_BALL * k0 * dt; b.vz += fz * K_BALL * k0 * dt;
    const k = Math.exp(-dt * 2); b.wx *= k; b.wy *= k; b.wz *= k;
    const dmp = Math.exp(-dt * 9); b.vx *= dmp; b.vy *= dmp; b.vz *= dmp;   // nätet tar upp energin: bollen faller ned i nätet i stället för att studsa ut
    net.touch++;
  }
  if (near && net.touch && (b.z - net.gz) * net.end > -0.2) { const k = Math.exp(-dt * 3.5); b.vx *= k; b.vz *= k; }   // nätet på marken bromsar bollen i målet
  net.active = touch || energy > 0.02;
  return touch;
}
// Punkten (i, j) på yta s, i världen.
export function netPoint(net, s, i, j) { const S = net.surfs[s], k = (j * S.nu + i) * 3; return [S.p[k], S.p[k + 1], S.p[k + 2]]; }
