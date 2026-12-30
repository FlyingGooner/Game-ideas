// Ytterfot: fysiken räknar fram passningar och skott exakt (som Matchboll), och en hel match går att spela.
import test from 'node:test';
import assert from 'node:assert/strict';
import { newBall, step, groundPass, loft, shot, crossing, predict, R } from '../../games/fotboll/physics.js';
import { Match } from '../../games/fotboll/engine.js';

const run = (b, until) => { for (let i = 0; i < 2000 && !until(b); i++) step(b); return b; };

test('luftbollen landar där den ska, också med skruv', () => {
  for (const curl of [0, 4, -5]) {
    const from = { x: 0, y: R, z: 0 }, to = { x: 12, z: -25 }, v = loft(from, to, 1.6, curl);
    const b = run({ ...newBall(0, 0), ...v }, (q) => q.bounces > 0);
    assert.ok(Math.hypot(b.x - to.x, b.z - to.z) < 0.35, `curl ${curl}: ${b.x.toFixed(2)}, ${b.z.toFixed(2)}`);
  }
});
test('skruven böjer bollen åt rätt håll', () => {
  const v = loft({ x: 0, y: R, z: 0 }, { x: 0, z: -30 }, 1.5, 5), mid = predict({ ...newBall(0, 0), ...v }, 0.75).pop();
  assert.ok(mid.x < -0.5, 'curl + svänger mot höger, så bollen går först ut åt vänster');
});
test('markpassningen kommer fram till punkten', () => {
  const to = { x: -8, z: -18 }, v = groundPass({ x: 0, z: 0 }, to, 5), b = { ...newBall(0, 0), ...v };
  let best = 99; for (let i = 0; i < 600; i++) { step(b); best = Math.min(best, Math.hypot(b.x - to.x, b.z - to.z)); }
  assert.ok(best < 0.2);
});
test('skottet passerar mållinjen i punkten', () => {
  const from = { x: 5, y: R, z: -30 }, v = shot(from, -2.5, 1.8, -52.5, 26, -4), c = crossing({ ...newBall(5, -30), ...v }, -52.5);
  assert.ok(c && Math.abs(c.x + 2.5) < 0.15 && Math.abs(c.y - 1.8) < 0.15, JSON.stringify(c));
});
test('en hel match går att spela, med passningar och skott', () => {
  const W = new Match({ auto: true, lvl: 1, len: 3, seed: 11 });
  for (let i = 0; i < 60 * 60 * 4 && !W.over; i++) W.update(1 / 60);
  assert.ok(W.over); assert.ok(W.stats.passes[0] + W.stats.passes[1] > 50); assert.ok(W.stats.shots[0] + W.stats.shots[1] > 2);
});
test('ditt svep passar till lagkamraten i svepets riktning', () => {
  const W = new Match({ lvl: 1, seed: 2 });
  for (let i = 0; i < 90; i++) W.update(1 / 60);
  const o = W.owner; assert.ok(o && o.t === 0);
  const q = W.team(0).filter((p) => p !== o && p.role !== 'gk').sort((a, b) => Math.hypot(a.x - o.x, a.z - o.z) - Math.hypot(b.x - o.x, b.z - o.z))[0];
  const dx = q.x + q.vx * 0.5 - W.ball.x, dz = q.z + q.vz * 0.5 - 1.2 - W.ball.z, l = Math.hypot(dx, dz), pl = W.planUser({ dir: [dx / l, dz / l], len: (l - 8) / 70, pw: 0.3, side: 0 });
  assert.equal(pl.to, q);
});
test('svep innan du får bollen: mottagaren spelar den direkt', () => {
  const W = new Match({ lvl: 0, seed: 4 });
  for (let i = 0; i < 90; i++) W.update(1 / 60);
  const o = W.owner, q = W.team(0).find((p) => p.role === 'mid' && p !== o);
  W.passTo(o, q, q.x, q.z, false, 0);
  assert.equal(W.userAct({ dir: [0, -1], len: 0.2, pw: 0.4, side: 0 }), 'queue');
  let kicks = 0;
  for (let i = 0; i < 400 && kicks < 1; i++) { W.update(1 / 60); kicks += W.events.filter((e) => e.k === 'kick' && e.team === 0).length; W.events.length = 0; if (W.owner && W.owner.t === 1) break; }
  assert.ok(kicks === 1 || (W.owner && W.owner.t === 1), 'direktpassningen gick iväg (eller datorn bröt)');
});
test('tryck: på en lagkamrat passar, i försvar byter spelare', () => {
  const W = new Match({ lvl: 1, seed: 2 });
  for (let i = 0; i < 90; i++) W.update(1 / 60);
  const o = W.owner, q = W.team(0).find((p) => p.role === 'mid' && p !== o && Math.hypot(p.x - o.x, p.z - o.z) < 30);
  assert.ok(['pass', 'loft'].includes(W.userTap(q.x, q.z))); assert.equal(W.pass && W.pass.to, q);
  const V = new Match({ lvl: 1, seed: 3 });
  for (let i = 0; i < 2000 && !(V.owner && V.owner.t === 1 && V.state === 'play'); i++) V.update(1 / 60);
  const far = V.team(0).filter((p) => p.role !== 'gk').sort((a, b) => Math.hypot(b.x - V.ball.x, b.z - V.ball.z) - Math.hypot(a.x - V.ball.x, a.z - V.ball.z))[0];
  assert.equal(V.userTap(far.x, far.z), 'pick'); assert.equal(V.selected(), far);
});
test('svep vid lös boll: den som når bollen spelar den direkt', () => {
  const W = new Match({ lvl: 0, seed: 6 });
  for (let i = 0; i < 90; i++) W.update(1 / 60);
  const o = W.owner; W.owner = null; Object.assign(W.ball, { vx: 0, vz: -4, vy: 0 }); W.path = []; o.cool = 0.5;
  assert.equal(W.userAct({ dir: [0, -1], len: 0.2, pw: 0.4, side: 0 }), 'queue');
  let mine = 0;
  for (let i = 0; i < 300 && !mine; i++) { W.update(1 / 60); mine = W.events.filter((e) => e.k === 'kick' && e.team === 0).length; W.events.length = 0; if (W.owner && W.owner.t === 1) break; }
  assert.ok(mine || (W.owner && W.owner.t === 1));
});
test('håll och dra: din spelare dribblar dit du styr', () => {
  const W = new Match({ lvl: 0, seed: 2 });
  for (let i = 0; i < 90; i++) W.update(1 / 60);
  const o = W.owner, x0 = o.x;
  for (let i = 0; i < 60 && W.owner === o; i++) { W.userSteer(1, 0, 1); W.update(1 / 60); }
  assert.ok(o.x - x0 > 2, `x ${x0.toFixed(1)} → ${o.x.toFixed(1)}`);
});
