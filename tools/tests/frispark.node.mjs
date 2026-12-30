// frispark.node.mjs – Skruvskott: svepet blir rätt skott, skruven buktar åt samma håll som svepet, målvakt och mur
// spelar sin roll och måltavlorna går sönder och ger poäng.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { World, gesture, CURL, BOARDS } from '../../games/frispark/engine.js';
import { solve, launch, newBall, crossing, path } from '../../games/frispark/physics.js';

const aim = (dx, dy) => dx / Math.max(1, -dy) * 8;   // enkel ersättning för kameran
const g = (o) => gesture({ dx: 0, dy: -300, ms: 150, side: 0, h: 800, ...o }, aim);

test('svepet: uppåt krävs, längre = högre, snabbare = hårdare, böj = skruv', () => {
  assert.equal(g({ dy: 200 }).ok, false);
  assert.equal(g({ dx: 10, dy: -10 }).ok, false);
  assert.ok(g({ dy: -380 }).ty > g({ dy: -150 }).ty);
  assert.ok(g({ vmax: 3 }).speed > g({ vmax: 0.8 }).speed);
  assert.equal(g({ side: 0.02 }).curl + 0, 0);                   // liten böj räknas inte
  assert.ok(g({ side: 0.15 }).curl < 0 && g({ side: -0.15 }).curl > 0);
  assert.ok(g({ dx: 120 }).tx > 0 && g({ dx: -120 }).tx < 0);
});

test('solve träffar punkten i målet, med och utan skruv och vind', () => {
  for (const [x, z, tx, ty, sp, c, w] of [[0, 22, 3, 2.1, 25, 0, 0], [6, 20, -3.2, 2, 26, 5, 0], [-10, 24, 2.5, 0.5, 30, -4, 2]]) {
    const s = solve({ x, z }, tx, ty, sp, c, w), b = { ...newBall(x, z), ...launch({ x, z }, s.yaw, s.elev, sp), curl: c }, cr = crossing(b, w, 0);
    assert.ok(Math.hypot(cr.x - tx, cr.y - ty) < 0.1, `${x},${z} → ${cr.x.toFixed(2)},${cr.y.toFixed(2)}`);
  }
});

test('bollen buktar åt samma håll som svepet', () => {
  const W = new World({ seed: 5 }), sw = g({ side: 0.2 }), p = W.plan(sw);
  const b = { ...newBall(W.ball0.x, W.ball0.z), ...launch(W.ball0, p.yaw, p.elev, p.speed), curl: p.curl };
  const pts = path(b, 0, 3, 1), end = pts[pts.length - 1], a = [W.ball0.x, W.ball0.z];
  const side = (q) => ((q[0] - a[0]) * -(end[2] - a[1]) + (q[2] - a[1]) * (end[0] - a[0]));   // + = höger om linjen, sett mot målet
  const mid = pts[Math.floor(pts.length / 2)];
  assert.ok(side(mid) > 0, 'svep som buktar åt höger ska ge en båge åt höger');
});

test('måltavlan går sönder och ger poäng', () => {
  const W = new World({ lvl: 0, seed: 9 }), B = BOARDS[1];
  W.k.go = 1e9;   // målvakten står still
  W.swipe({ ok: true, tx: B.x, ty: B.y, pw: 0, speed: 24, curl: 0 });
  W.shot.yaw = W.plan({ tx: B.x, ty: B.y, speed: 24, curl: 0 }).yaw; W.shot.elev = W.plan({ tx: B.x, ty: B.y, speed: 24, curl: 0 }).elev; W.shot.speed = 24;
  W.wall.length = 0;
  for (let i = 0; i < 400 && !W.result; i++) W.update(1 / 60);
  assert.equal(W.result.kind, 'goal');
  assert.equal(W.boards & 2, 0);
  assert.ok(W.score >= 100 + B.pts);
  assert.ok(W.shards.length > 10);
});

test('en arkadomgång tar slut efter tio frisparkar', () => {
  const W = new World({ auto: true, seed: 3 });
  for (let i = 0; i < 60 * 80 && !W.over; i++) W.update(1 / 60);
  assert.ok(W.over); assert.equal(W.n, 10); assert.ok(W.stats.kicks === 10);
});
