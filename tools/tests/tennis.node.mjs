// tennis.node.mjs – Matchboll: fysiken (slag når sitt mål, nätet, förutsägelsen), poängräkningen och svepen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { C, newBall, solve, launch, step, predict, netH, inCourt, inBox, newScore, award, server, deuceSide, call, matchBall } from '../../games/tennis/physics.js';
import { World, gesture, timing } from '../../games/tennis/engine.js';

const seeded = (s) => () => ((s = (s * 16807) % 2147483647) / 2147483647);

test('ett slag landar där det siktar och går över nätet', () => {
  for (const spin of ['top', 'slice', 'lob', 'drop', 'power', 'serve']) {
    const b = newBall(), from = { x: 1, y: 1, z: 11 }, to = { x: -2.5, z: -9 };
    const v = solve(from, to, 22, spin, 0.2); launch(b, from, v, spin, 0);
    let ev = null, maxNet = null;
    for (let i = 0; i < 2000 && ev !== 'bounce'; i++) { const z0 = b.z; ev = step(b, 'hard'); if (z0 > 0 && b.z <= 0) maxNet = b.y; assert.notEqual(ev, 'net', spin); }
    assert.ok(Math.abs(b.x - to.x) < 0.25 && Math.abs(b.z - to.z) < 0.3, spin + ': ' + b.x.toFixed(2) + ',' + b.z.toFixed(2));
    assert.ok(maxNet >= netH(0) + 0.15, spin + ' över nätet');
  }
});
test('för lågt slag fastnar i nätet och faller tillbaka', () => {
  const b = newBall(), from = { x: 0, y: 0.5, z: 8 };
  launch(b, from, { vx: 0, vy: 0.5, vz: -25 }, 'flat', 0);
  let net = false; for (let i = 0; i < 400; i++) if (step(b, 'hard') === 'net') net = true;
  assert.ok(net); assert.ok(b.z > 0);
});
test('förutsägelsen stämmer med det som händer', () => {
  const b = newBall(), from = { x: -1, y: 0.9, z: -11 }; launch(b, from, solve(from, { x: 2, z: 8 }, 20, 'top'), 'top', 1);
  const pr = predict(b, 'clay'); let t = 0, first = null;
  for (let i = 0; i < 1000 && !first; i++) { if (step(b, 'clay') === 'bounce') first = { x: b.x, z: b.z }; t++; }
  assert.ok(Math.abs(first.x - pr.first.x) < 1e-9 && Math.abs(first.z - pr.first.z) < 1e-9);
});
test('underlagen: grus studsar högst, gräs lägst', () => {
  const h = {};
  for (const s of ['hard', 'clay', 'grass']) { const b = newBall(0, 2, 5); b.vz = -10; let top = 0, n = 0; for (let i = 0; i < 1000 && n < 2; i++) { if (step(b, s) === 'bounce') n++; if (n === 1) top = Math.max(top, b.y); } h[s] = top; }
  assert.ok(h.clay > h.hard && h.hard > h.grass, JSON.stringify(h));
});
test('linjer och serverutor', () => {
  assert.ok(inCourt(C.W, -C.L, -1)); assert.ok(!inCourt(C.W + 0.1, -5, -1)); assert.ok(!inCourt(0, 5, -1));
  assert.ok(inBox(-2, -6, -1, -1)); assert.ok(!inBox(2, -6, -1, -1)); assert.ok(!inBox(-2, -7, -1, -1));
});
test('poäng, game, lika och fördel', () => {
  const m = newScore(4, 0);
  award(m, 0); award(m, 0); award(m, 1); assert.deepEqual(call(m), { a: '30', b: '15' });
  award(m, 1); award(m, 0); award(m, 1); assert.deepEqual(call(m), { deuce: true });
  assert.ok(!deuceSide({ p: [1, 0] }) && deuceSide(m));
  award(m, 1); assert.deepEqual(call(m), { adv: 1 });
  assert.equal(award(m, 1), 'game'); assert.deepEqual(m.g, [0, 1]); assert.equal(m.srv, 1);
});
test('set: två games marginal och tiebreak till 7', () => {
  const m = newScore(2, 0), game = (w) => { let r; for (let i = 0; i < 4; i++) r = award(m, w); return r; };
  game(0); game(1); assert.equal(game(0), 'game'); assert.ok(!m.tb);   // 2–1
  game(1); assert.ok(m.tb); assert.deepEqual(m.g, [2, 2]);
  const first = m.tbs; assert.equal(server(m), first);
  award(m, 0); assert.equal(server(m), 1 - first); award(m, 0); assert.equal(server(m), 1 - first); award(m, 0); assert.equal(server(m), first);
  for (let i = 0; i < 3; i++) award(m, 0);
  assert.ok(matchBall(m, 0)); assert.equal(award(m, 0), 'match'); assert.equal(m.over, 0); assert.deepEqual(m.g, [3, 2]);
});
test('svepen blir rätt slag', () => {
  assert.equal(gesture({ dx: 0, dy: -4, ms: 80, bend: 0 }).kind, 'tap');
  const up = gesture({ dx: 120, dy: -240, ms: 160, bend: 0.02, h: 700 }); assert.equal(up.kind, 'top'); assert.ok(up.aim > 0.5 && up.pw > 0.4);
  assert.equal(gesture({ dx: -10, dy: -250, ms: 300, bend: 0.3, h: 700 }).kind, 'lob');
  assert.equal(gesture({ dx: 0, dy: 250, ms: 200, bend: 0, h: 700 }).kind, 'slice');
  assert.equal(gesture({ dx: 0, dy: 50, ms: 120, bend: 0, h: 700 }).kind, 'drop');
  assert.ok(gesture({ dx: -200, dy: -200, ms: 200, bend: 0, h: 700 }).aim < -0.9);
  assert.equal(timing(0.5), 1); assert.ok(timing(0.05) < 0.6); assert.ok(timing(2) >= 0.7 && timing(2) < 1);
});
test('datorn mot sig själv spelar klart en match utan fel', () => {
  for (const surf of ['hard', 'clay', 'grass']) {
    const w = new World({ auto: true, surf, len: 2, rnd: seeded(42) }); let t = 0;
    while (w.phase !== 'over' && t < 3000) { w.update(1 / 30); t += 1 / 30; w.events.length = 0; }
    assert.equal(w.phase, 'over', surf); assert.ok(w.m.over >= 0);
    assert.ok(Number.isFinite(w.ball.x) && Number.isFinite(w.ball.y));
  }
});
test('du servar och slår tillbaka med svep', () => {
  const w = new World({ surf: 'hard', lvl: 0, len: 2, rnd: seeded(7), score: newScore(2, 0) });
  assert.equal(w.phase, 'serve'); w.swipe(gesture({ dx: 0, dy: -3, ms: 80, bend: 0 })); assert.equal(w.phase, 'toss');
  let hits = 0, t = 0;
  while (t < 60 && hits < 6) {
    if (w.phase === 'serve' && server(w.m) === 0) w.swipe({ kind: 'tap', aim: 0, pw: 0.3 });
    if (w.phase === 'toss' && server(w.m) === 0 && Math.abs(w.ball.vy) < 0.6) w.swipe({ kind: 'top', aim: 0.2, pw: 0.6 });
    if (w.phase === 'rally' && w.ball.by === 1 && !w.queued && w.ball.z > -1) w.swipe({ kind: 'top', aim: -0.2, pw: 0.5 });
    w.update(1 / 30); t += 1 / 30;
    for (const e of w.events) if (e.k === 'hit' && e.who === 0) hits++;
    w.events.length = 0;
  }
  assert.ok(hits >= 3, 'slag: ' + hits);
});

test('svep: snärt ger kraft, rakt fram inom dödzonen, båge = lobb, betyg', async () => {
  const { gesture, rating } = await import('../../games/tennis/engine.js');
  const slow = gesture({ dx: 0, dy: -200, ms: 500, bend: 0, h: 800 }), snap = gesture({ dx: 0, dy: -200, ms: 500, bend: 0, h: 800, vmax: 1.8 });
  assert.ok(snap.pw > slow.pw + 0.4, 'snärten i slutet ger mer kraft');
  assert.equal(gesture({ dx: 10, dy: -200, ms: 150, bend: 0, h: 800 }).aim, 0, 'nästan rakt = mitten');
  assert.ok(gesture({ dx: 150, dy: -200, ms: 150, bend: 0, h: 800 }).aim > 0.8);
  assert.equal(gesture({ dx: 40, dy: -200, ms: 200, bend: 0.3, h: 800 }).kind, 'lob');
  assert.equal(gesture({ dx: 4, dy: -20, ms: 200, bend: 0.5, h: 800 }).kind, 'top', 'kort skakigt svep blir inte lobb');
  assert.equal(rating(0.5, false), 'BRA'); assert.equal(rating(1.2, false), 'TIDIGT'); assert.equal(rating(0.1, false), 'SENT');
});

test('svep som pågår används när bollen kommer, siktet följer svepet', async () => {
  const { World, gesture } = await import('../../games/tennis/engine.js');
  let hits = 0;
  for (let seed = 1; seed <= 20; seed++) {
    let x = seed; const rnd = () => ((x = (x * 16807) % 2147483647) / 2147483647);
    const w = new World({ lvl: 0, len: 2, rnd });
    w.m.srv = 1; w.startPoint();
    for (let i = 0; i < 2400 && w.m.over < 0; i++) {
      const g = gesture({ dx: 60, dy: -220, ms: 160, bend: 0, h: 800 });
      if (w.phase === 'rally' && w.ball.by === 1) w.holding(g);
      const n = w.rally; w.update(1 / 30); if (w.rally > n && w.ball.by === 0) { hits++; break; }
      if (w.phase === 'dead') break;
    }
    const a = w.aimOf(gesture({ dx: 150, dy: -200, ms: 150, bend: 0, h: 800 }));
    assert.ok(a && a.x > 2.5 && a.z < 0, 'siktet åt höger på andra planhalvan');
  }
  assert.ok(hits >= 10, 'hållna svep slog tillbaka ' + hits + ' av 20');
});

test('skruv: böjt svep ger sidoskruv, bollen svänger men landar där den siktar', async () => {
  const { gesture } = await import('../../games/tennis/engine.js');
  const { newBall, solve, launch, predict } = await import('../../games/tennis/physics.js');
  const g = gesture({ dx: 20, dy: -220, ms: 160, bend: 0.12, side: 0.12, h: 800 });
  assert.equal(g.kind, 'top'); assert.ok(g.curve > 0.5);
  assert.equal(gesture({ dx: 20, dy: -220, ms: 160, bend: 0.02, side: 0.02, h: 800 }).curve, 0);
  const from = { x: 0, y: 1, z: 11 }, to = { x: 2, z: -9 };
  for (const ax of [-6, 0, 6]) {
    const b = newBall(); launch(b, from, solve(from, to, 22, 'top', 0.3, ax), 'top', 0);
    const pr = predict(b, 'hard');
    assert.ok(!pr.net && Math.abs(pr.first.x - to.x) < 0.15 && Math.abs(pr.first.z - to.z) < 0.3, 'landar vid målet ' + JSON.stringify(pr.first));
    const mid = pr.path[Math.floor(pr.path.findIndex((p) => p.z < -9) / 2)];
    if (ax) assert.ok(Math.sign(mid.x - 1) === -Math.sign(ax), 'svänger åt rätt håll');
  }
});
