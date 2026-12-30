// Ytterfot: fysiken räknar fram passningar och skott exakt (som Matchboll), och en hel match går att spela.
import test from 'node:test';
import assert from 'node:assert/strict';
import { newBall, step, groundPass, loft, shot, crossing, predict, R, cd } from '../../games/fotboll/physics.js';
import { Match } from '../../games/fotboll/engine.js';
import { FreeKick, TRIES } from '../../games/fotboll/frispark.js';
import { makeNet, netStep } from '../../games/fotboll/net.js';
import { capsules, hitBody } from '../../games/fotboll/body.js';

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

// Frisparkarna (0.8.0)
const play = (W, max = 900) => { let out = null; for (let i = 0; i < max && !out; i++) { W.update(1 / 60); for (const e of W.events) { if (e.k === 'goal') out = 'goal'; if (e.k === 'tryEnd') out = e.why; } W.events.length = 0; } return out; };
test('frisparken: utanför straffområdet, muren på 9,15 m, skytten har bollen', () => {
  for (let seed = 1; seed <= 30; seed++) {
    const W = new FreeKick({ seed, lvl: seed % 3 }), b = W.ball;
    assert.ok(b.z > -52.5 + 16.5 || Math.abs(b.x) > 20.16, `boll ${b.x.toFixed(1)}, ${b.z.toFixed(1)}`);
    const wall = W.players.filter((p) => p.role === 'wall');
    assert.ok(wall.length >= 2 && wall.length <= 6);
    for (const p of wall) assert.ok(Math.abs(Math.hypot(p.x - b.x, p.z - b.z) - 9.15) < 1.7);
    assert.equal(W.owner.t, 0); assert.equal(W.state, 'kickoff'); assert.ok(W.keeper(1) && !W.keeper(0));
  }
});
test('frisparken: serien slutar efter tio försök', () => {
  const W = new FreeKick({ auto: true, seed: 5, lvl: 1 });
  for (let i = 0; i < 60 * 300 && !W.over; i++) { W.update(1 / 60); W.events.length = 0; }
  assert.ok(W.over); assert.equal(W.tryN, TRIES - 1); assert.ok(W.points >= 0 && W.points <= TRIES * 4);
});
test('frisparken: ett skruvat skott runt muren mot bortre hörnet går in ibland, ett hårt rakt i muren nästan aldrig', () => {
  let good = 0, bad = 0;
  for (let seed = 1; seed <= 30; seed++) {
    for (const k of ['good', 'bad']) {
      const W = new FreeKick({ seed, lvl: 1 }); W.update(0.3);
      const b = W.ball, sg = Math.sign(b.x || 1), wall = W.players.filter((p) => p.role === 'wall'), w = wall[wall.length >> 1];
      const tx = k === 'good' ? -sg * 3 : w.x, tz = k === 'good' ? -52.5 : w.z, dx = tx - b.x, dz = tz - b.z, l = Math.hypot(dx, dz);
      W.userAct(k === 'good' ? { dir: [dx / l, dz / l], len: 0.42, pw: 0.6, side: -0.8 * sg } : { dir: [dx / l, dz / l], len: 0.3, pw: 1, side: 0 });
      if (play(W) === 'goal') { if (k === 'good') good++; else bad++; }
    }
  }
  assert.ok(good >= 4, `bra skott ${good}/30`); assert.ok(bad <= 3, `skott i muren ${bad}/30`);
});
test('frisparken: bara skott – svep åt sidan, tryck och ett andra skott gör ingenting', () => {
  const W = new FreeKick({ seed: 3, lvl: 0 }); W.update(0.3);
  assert.equal(W.team(0).length, 1, 'bara skytten'); assert.ok(W.players.every((p) => p.t === 0 || p.role === 'gk' || p.role === 'wall'));
  assert.equal(W.userAct({ dir: [1, 0], len: 0.05, pw: 0.3, side: 0 }), null); assert.equal(W.state, 'kickoff');
  assert.equal(W.userTap(W.ball.x + 5, W.ball.z), null);
  const b = W.ball, dx = -b.x, dz = -52.5 - b.z, l = Math.hypot(dx, dz);
  assert.equal(W.userAct({ dir: [dx / l, dz / l], len: 0.3, pw: 0.6, side: 0 }), 'shot'); assert.equal(W.state, 'kickoff', 'ansatsen först');
  assert.equal(W.userAct({ dir: [dx / l, dz / l], len: 0.3, pw: 0.6, side: 0 }), null, 'inget andra skott under ansatsen');
  for (let i = 0; i < 30; i++) { W.update(1 / 60); W.events.length = 0; }
  assert.equal(W.state, 'play', 'skottet gick när foten träffade bollen');
  assert.equal(W.userAct({ dir: [dx / l, dz / l], len: 0.3, pw: 0.6, side: 0 }), null);
  for (let i = 0; i < 60 * 6 && W.tryN === 0; i++) { W.update(1 / 60); W.events.length = 0; }
  assert.equal(W.tryN, 1, 'nästa frispark inom några sekunder');
});

// Bollens fysik (0.8.1)
const flyTo = (b, z) => { for (let i = 0; i < 2400 && b.z > z; i++) step(b); return b; };
test('luftmotståndet bromsar ett hårt skott med ungefär en fjärdedel på 25 m', () => {
  const b = { ...newBall(0, 0), vx: 0, vy: 3, vz: -30 }; flyTo(b, -25);
  const v = Math.hypot(b.vx, b.vz); assert.ok(v > 20 && v < 25, `fart ${v.toFixed(1)}`);
  assert.ok(cd(30) < cd(8), 'luftmotståndet sjunker vid hög fart');
});
test('överskruv dyker, underskruv flyter (samma start)', () => {
  const peak = (wx) => { const b = { ...newBall(0, 0), vy: 7, vz: -22, wx }; let m = 0; for (let i = 0; i < 400; i++) { step(b); m = Math.max(m, b.y); if (b.bounces) break; } return m; };
  // bollen mot −z: överskruv är rotation runt −x (som när den rullar), underskruv runt +x
  assert.ok(peak(-40) < peak(0) - 0.3 && peak(40) > peak(0) + 0.3, `${peak(-40).toFixed(2)} ${peak(0).toFixed(2)} ${peak(40).toFixed(2)}`);
});
test('skjutmetoden: skottet når punkten i mållinjen också med överskruv och underskruv', () => {
  for (const top of [-0.5, 0, 0.8]) for (const curl of [-6, 0, 6]) {
    const from = { x: 8, y: R, z: -28 }, v = shot(from, -3, 2.1, -52.5, 24, curl, top), c = crossing({ ...newBall(8, -28), ...v }, -52.5);
    assert.ok(c && Math.abs(c.x + 3) < 0.05 && Math.abs(c.y - 2.1) < 0.05, `top ${top} curl ${curl}: ${JSON.stringify(c)}`);
  }
});
test('studsen: bollen med överskruv tar fart framåt, med underskruv inte', () => {
  const after = (wx) => { const b = { ...newBall(0, 0), y: R + 0.03, vy: -6, vz: -12, wx }; for (let i = 0; i < 200 && !b.bounces; i++) step(b); return -b.vz; };
  assert.ok(after(-60) > after(0) + 0.3 && after(60) < after(0) + 0.05, `${after(-60).toFixed(1)} ${after(0).toFixed(1)} ${after(60).toFixed(1)}`);
});
test('en rullande boll rullar (rotationen följer farten) och stannar till slut', () => {
  const b = { ...newBall(0, 0), vx: 6 }; for (let i = 0; i < 120; i++) step(b);
  assert.ok(Math.abs(b.vx + R * b.wz) < 0.05, 'kontaktpunkten står still');
  for (let i = 0; i < 2400; i++) step(b);
  assert.ok(Math.abs(b.vx) < 0.05);
});

// Kroppar, nät och målvakt (0.8.2)
const stand = (x, z) => ({ x, z, yaw: 0, lean: 0.05, legs: [{ a: 0.05, b: 0.2 }, { a: 0.05, b: 0.2 }], arms: [{ s: 0.16 }, { s: 0.16 }] });
test('nätet: ett hårt skott fastnar i nätet och nätet blir stilla igen', () => {
  const net = makeNet(-52.5), b = { ...newBall(1, -50), y: 1.2, vz: -26, vx: -0.4 };
  let deepest = 0;
  for (let i = 0; i < 120 * 4; i++) { step(b); netStep(net, b, 1 / 120); deepest = Math.min(deepest, b.z); }
  assert.ok(deepest > -52.5 - 2.0 - 0.7, `djupast ${deepest.toFixed(2)}`); assert.ok(deepest < -53.3, 'nätet ger efter');
  assert.ok(!net.active, 'nätet har stannat');
});
test('kroppen: en boll i huvudhöjd studsar på huvudet, en låg boll går förbi en som hoppar', () => {
  const b = { ...newBall(0, 3), y: 1.8, vy: 1, vz: -15 }; let part = null;
  for (let i = 0; i < 60 && !part; i++) { step(b); part = hitBody(b, capsules(stand(0, 0))); }
  assert.equal(part, 'head'); assert.ok(b.vz > 0, 'bollen studsar tillbaka');
  const jump = { ...stand(0, 0), y: 0.5, ground: true }, c = { ...newBall(0, 3), y: 0.25, vz: -15 }; let hit = null;
  for (let i = 0; i < 60; i++) { step(c); hit = hit || hitBody(c, capsules(jump)); }
  assert.equal(hit, null);
});
test('målvakten: tar ett lösare skott på sig, når inte ett hårt skott i bortre krysset från nära håll', () => {
  let caught = 0, far = 0;
  for (let seed = 1; seed <= 20; seed++) {
    const W = new FreeKick({ seed, lvl: 1 }); W.players = W.players.filter((p) => p.t === 0 || p.role === 'gk'); W.update(0.3);
    const k = W.keeper(1), p = W.owner; W.kick(p, shot(W.foot(p), k.x, 1.2, -52.5, 17, 0, 0.3), 'shot', null, { x: k.x, z: -52.5 });
    for (let i = 0; i < 300 && W.state === 'play'; i++) { W.update(1 / 60); if (W.owner === k) caught++; W.events.length = 0; }
    const V = new FreeKick({ seed, lvl: 1 }); V.players = V.players.filter((p) => p.t === 0 || p.role === 'gk'); V.update(0.3);
    const kk = V.keeper(1), q = V.owner, sx = kk.x > 0 ? -1 : 1; V.kick(q, shot(V.foot(q), sx * 3.4, 2.2, -52.5, 30, 0, 0.3), 'shot', null, { x: sx * 3.4, z: -52.5 });
    for (let i = 0; i < 300 && V.state === 'play'; i++) { V.update(1 / 60); V.events.length = 0; }
    if (V.state === 'goal') far++;
  }
  assert.ok(caught >= 8, `fångade ${caught}/20`); assert.ok(far >= 10, `mål i bortre krysset ${far}/20`);
});
test('tavlorna: ett skott genom tavlan i krysset krossar den och ger 2 extra poäng; nästa frispark är den hel igen', async () => {
  const { TARGET } = await import('../../games/fotboll/frispark.js');
  let hits = 0;
  for (let seed = 1; seed <= 10; seed++) {
    const W = new FreeKick({ seed, lvl: 1 }); W.players = W.players.filter((p) => p.t === 0); W.update(0.3);
    const p = W.owner, sx = W.ball.x > 0 ? -1 : 1, ev = [];
    W.kick(p, shot(W.foot(p), sx * TARGET.x, TARGET.y, -52.5, 26, 0, 0), 'shot', null, { x: sx * TARGET.x, z: -52.5 });
    for (let i = 0; i < 300 && W.state === 'play'; i++) { W.update(1 / 60); ev.push(...W.events); W.events.length = 0; }
    const g = ev.find((e) => e.k === 'goal');
    if (ev.some((e) => e.k === 'target') && g && g.target) { hits++; assert.equal(g.pts, 3 + 1 + 2); assert.ok(W.targets.some((t) => t.broken)); }
    for (let i = 0; i < 300 && W.tryN === 0; i++) { W.update(1 / 60); W.events.length = 0; }
    assert.ok(W.targets.every((t) => !t.broken), 'hel igen');
  }
  assert.ok(hits >= 8, `träffar ${hits}/10`);
});

// Animationerna (0.8.6)
test('animationerna: ställningarna är rimliga, glider mjukt och fötterna står på marken', async () => {
  const A = await import('../../games/fotboll/anim.js');
  const { joints } = await import('../../games/fotboll/rig.js');
  for (const P of [A.run(0.7, 1), A.run(2, 0.4, 1, 2), A.run(0, 0, 3, 1), A.kick(0.1), A.kick(A.RU), A.kick(A.RU + 0.1), A.wall(0, 1, 0.4), A.keeperReady(0), A.shuffle(1, 1, 1), A.celebrate(0.5, 1, 0), A.dejected(0, 0)]) {
    const v = A.toV(P); assert.equal(v.length, A.CH.length); assert.ok(v.every(Number.isFinite));
    const J = joints({ x: 0, z: 0, yaw: 0, ...P }), lo = Math.min(...J.legs.map((L) => Math.min(L.ankle[1], L.toe[1])));
    assert.ok(lo > -0.05 && lo < 0.6, 'fötterna nära marken ' + lo.toFixed(2)); assert.ok(J.head[1] > J.pelvis[1], 'huvudet över bäckenet');
  }
  // utjämningen: inget hopp i ställningen mellan två bilder
  let cur = null; const a = A.toV(A.run(0, 0)), b = A.toV(A.kick(A.RU));
  cur = A.smooth(cur, a, 1 / 60, 10); const before = cur.slice(); A.smooth(cur, b, 1 / 60, 10);
  assert.ok(cur.every((x, i) => Math.abs(x - before[i]) < 0.25));
  // huvudet tittar mot bollen
  const L = A.look(5, 1.65, 0, 0, 0, 0, 0); assert.ok(Math.abs(Math.abs(L.hy) - Math.PI / 2) < 0.4 || Math.abs(L.hy) === 1.25);
});
test('animationerna: skytten tar ansats och sparkar när foten når bollen; en hel serie animeras utan fel', () => {
  const W = new FreeKick({ seed: 2, lvl: 1 }); W.update(0.3);
  const k = W.owner, b = W.ball, d0 = Math.hypot(k.x - b.x, k.z - b.z), dx = -b.x, dz = -52.5 - b.z, l = Math.hypot(dx, dz);
  W.userAct({ dir: [dx / l, dz / l], len: 0.3, pw: 0.6, side: 0.5 });
  for (let i = 0; i < 20; i++) W.update(1 / 60);
  assert.ok(Math.hypot(k.x - b.x, k.z - b.z) < d0, 'skytten närmar sig bollen'); assert.equal(W.state, 'kickoff');
  for (let i = 0; i < 15; i++) W.update(1 / 60);
  assert.equal(W.state, 'play'); assert.ok(Math.hypot(k.x - b.x, k.z - b.z) > 0.3);
  const V = new FreeKick({ auto: true, seed: 9, lvl: 1 });
  for (let i = 0; i < 60 * 120 && !V.over; i++) { V.update(1 / 60); V.events.length = 0; for (const p of V.poses()) assert.ok(Number.isFinite(p.P.lean) && Number.isFinite(p.P.legs[0].b)); }
  assert.ok(V.over);
});
