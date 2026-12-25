// Fiskstimmen (games/teknik/boids.js): fiskarna håller sig nära hemmet, över botten, under ytan och undan kameran.
import test from 'node:test';
import assert from 'node:assert/strict';
import { flock, step, advance, BOIDS } from '../../games/teknik/boids.js';

const rnd = (s = 1) => () => ((s = (s * 16807) % 2147483647) / 2147483647);
const env = { ground: (x, z) => (Math.hypot(x, z) < 2 ? 1.5 : 0), surf: 14, cam: null };

test('Boids: alla arter stannar nära hemmet och mellan botten och ytan', () => {
  for (const kind of Object.keys(BOIDS)) {
    const F = flock(kind, 40, [[3, 2, 0]], rnd(7));
    for (let i = 0; i < 900; i++) step(F, 1 / 30, env);   // 30 sekunder
    for (const b of F.f) {
      assert.ok(b.p[1] >= env.ground(b.p[0], b.p[2]) && b.p[1] <= 13.7, `${kind}: höjd ${b.p[1]}`);
      assert.ok(Math.hypot(b.p[0] - 3, b.p[2]) < BOIDS[kind].homeR + 6, `${kind}: för långt från hemmet`);
      assert.ok(Math.hypot(...b.v) <= BOIDS[kind].maxSpeed + 1e-9, `${kind}: för fort`);
    }
  }
});
test('Boids: clownfiskar håller sig vid sin anemon', () => {
  const F = flock('clownfish', 4, [[0, 0.4, 0], [6, 0.4, 0]], rnd(3)), e = { ...env, ground: () => 0 };
  for (let i = 0; i < 1800; i++) step(F, 1 / 30, e);
  for (const b of F.f) assert.ok(Math.hypot(b.p[0] - (b.h ? 6 : 0), b.p[2]) < 3.5);
});
test('Boids: fiskarna väjer för kameran och samma tid ger samma bild', () => {
  const a = flock('school', 30, [[0, 3, 0]], rnd(5)), b = flock('school', 30, [[0, 3, 0]], rnd(5)), cam = [0, 3, 0];
  for (let t = 0; t <= 20; t += 1 / 30) advance(a, t, { ...env, cam });
  for (let t = 0; t <= 20; t += 1 / 7) advance(b, t, { ...env, cam });   // färre bilder/s
  const near = a.f.filter((f) => Math.hypot(f.p[0] - cam[0], f.p[1] - cam[1], f.p[2] - cam[2]) < 1).length;
  assert.ok(near <= 3, `för många nära kameran: ${near}`);
  assert.ok(Math.abs(a.f[0].p[0] - b.f[0].p[0]) < 0.6, 'olika bilder/s ska ge nästan samma rörelse');
});
