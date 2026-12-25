// Enhetstester (T-API) för store.js, games/index.js och render.js. Körs: node tools/node-unit.mjs tools/tests/unit.test.js
import { validate, defaults, addResult, exportText, importText } from '../../store.js';
import * as G from '../../games/stalfront/sim.js';
import { Mesh, model, toScreen, mul, perspective, lookAt } from '../../games/engine.js';
import { GAMES, SLOTS, slots } from '../../games/index.js';
import { VERTS, EDGES } from '../../render.js';

T.test('store: trasigt eller okänt blir standardvärden', () => {
  T.eq(validate(null), defaults()); T.eq(validate('x'), defaults()); T.eq(validate([1]), defaults());
  const d = validate({ settings: { sound: false, crt: 'ja', evil: 1 }, sel: 999, other: true });
  T.eq(d.settings.sound, false); T.eq(d.settings.crt, true); T.eq(d.settings.fps, 30); T.eq(d.settings.res, 'low'); T.ok(!('evil' in d.settings));
  T.eq(validate({ settings: { fps: 60, res: 'high' } }).settings.fps, 60); T.eq(validate({ settings: { fps: 45, res: 'x' } }).settings.fps, 30);
  T.eq(validate({ settings: { pixel: false } }).settings.res, 'high', 'gamla Retropixlar av → hög');
  T.eq(d.sel, 99); T.ok(!('other' in d));
  T.eq(validate({ sel: -3 }).sel, 0); T.eq(validate({ sel: 2.6 }).sel, 3);
});
T.test('facken: alltid minst SLOTS, tomma = null', () => {
  const s = slots(); T.ok(s.length >= SLOTS); T.eq(s.filter(Boolean).length, GAMES.length);
});
T.test('spelen följer gränssnittet', () => {
  for (const g of GAMES) for (const k of ['id', 'name', 'genre', 'blurb', 'preview', 'start']) T.ok(k in g, g.id + ': ' + k);
});
T.test('ikosaedern: 12 hörn och 30 kanter', () => { T.eq(VERTS.length, 12); T.eq(EDGES.length, 30); });

T.test('store: rekord och val per spel städas', () => {
  const d = validate({ rec: { stalfront: { wins: 2.4, losses: -1, best: 'x' }, 'BAD id': { wins: 9 } }, opt: { stalfront: { diff: 7, evil: 'x' } } });
  T.eq(d.rec, { stalfront: { wins: 2, losses: 0, best: 0 } }); T.eq(d.opt.stalfront.diff, 7); T.eq(d.opt.stalfront.evil, 0);
  addResult(d, 'stalfront', { win: true, time: 400 }); addResult(d, 'stalfront', { win: true, time: 300 }); addResult(d, 'stalfront', { win: false, time: 100 });
  T.eq(d.rec.stalfront, { wins: 4, losses: 1, best: 300 });
  const r = importText(exportText(d, '2026-12-25')); T.eq(r.data.rec, d.rec); T.ok(importText('{"app":"x"}').error);
});
T.test('motorn: modeller och projektion', () => {
  T.eq(new Mesh().box(0, 0, 0, 1, 1, 1, '#ff0000').count, 36);
  const vp = mul(perspective(1, 1, 0.5, 100), lookAt([0, 10, 10], [0, 0, 0]));
  T.eq(toScreen(vp, 0, 0, 0, 100, 100).map(Math.round), [50, 50]);
  const m = model(1, 2, 3); T.eq([m[12], m[13], m[14]], [1, 2, 3]);
});
T.test('Stålfront: vägnätet når alla utposter och båda högkvarteren', () => {
  for (let i = 0; i < G.NODES.length; i++) T.ok(G.route(0, i).len < Infinity, 'nod ' + i);
  T.ok(G.buildings().length > 10, 'hus finns');
});
T.test('Stålfront: köp kostar krediter och har tak', () => {
  const s = G.create(); s.credits[0] = 1000;
  T.ok(G.buy(s, 0, 'tank')); T.eq(s.credits[0], 1000 - G.KINDS.tank.cost);
  T.ok(!G.buy(s, 0, 'nej')); s.credits[1] = 0; T.ok(!G.buy(s, 1, 'hover'));
  for (let i = 0; i < 20; i++) G.buy(s, 0, 'hover');
  T.eq(s.ents.filter((e) => e.team === 0 && G.UNITS.includes(e.kind)).length, G.CONFIG.maxUnits);
});
T.test('Stålfront: gående robot tar en utpost, svävande gör det inte', () => {
  const s = G.create({ ai: [false, false] }), p = s.posts[0], m = s.mech[0];
  m.x = p.x; m.z = p.z; m.mode = 'hover';
  for (let i = 0; i < 60; i++) G.step(s, 1 / 10, { mx: 0, mz: 0 });
  T.eq(p.owner, -1); T.eq(p.c, 0);
  m.mode = 'walk';
  for (let i = 0; i < 60 && p.owner < 0; i++) G.step(s, 1 / 10, { mx: 0, mz: 0 });
  T.eq(p.owner, 0, 'tagen'); T.eq(s.stats[0].caps, 1);
});
T.test('Stålfront: stridsvagnar kan inte skjuta flygare', () => {
  const s = G.create({ ai: [false, false] }); s.credits = [999, 999];
  G.buy(s, 0, 'tank'); G.buy(s, 1, 'flyer');
  const t = s.ents.find((e) => e.kind === 'tank'), f = s.ents.find((e) => e.kind === 'flyer');
  t.x = 20; t.z = 0; f.x = 21; f.z = 0; t.path = [2]; f.path = [2];
  for (let i = 0; i < 30; i++) { G.step(s, 1 / 30, { mx: 0, mz: 0 }); f.x = 21; f.z = 0; t.x = 20; t.z = 0; }
  T.eq(f.hp, f.max, 'flygaren oskadd'); T.ok(t.hp < t.max, 'stridsvagnen träffad');
});
T.test('Stålfront: förstört högkvarter avgör matchen; robot återuppstår', () => {
  const s = G.create({ ai: [false, false] }), m = s.mech[1];
  m.hp = 1; s.shots.push({ x: m.x, y: 1, z: m.z, tid: m.id, dmg: 99, team: 0 }); G.step(s, 1 / 30, {});
  T.ok(m.dead > 0, 'död'); T.eq(s.stats[0].kills, 1);
  for (let i = 0; i < 30 * (G.CONFIG.respawn + 0.5); i++) G.step(s, 1 / 30, {});
  T.ok(!(m.dead > 0) && m.hp === m.max, 'tillbaka');
  const hq = s.ents.find((e) => e.kind === 'hq' && e.team === 1); hq.hp = 1;
  s.shots.push({ x: hq.x, y: 1, z: hq.z, tid: hq.id, dmg: 99, team: 0 }); G.step(s, 1 / 30, {});
  T.eq(s.winner, 0);
});
T.test('Stålfront: datorn mot datorn tar slut inom 20 minuter', () => {
  const s = G.create({ ai: [true, true], seed: 3 });
  while (s.winner < 0 && s.t < 1200) { G.step(s, 1 / 20); s.events.length = 0; }
  T.ok(s.winner >= 0, 'någon vann efter ' + Math.round(s.t) + ' s');
});

T.test('Stålfront: en sparad match fortsätter likadant; trasig data avvisas', () => {
  const a = G.create({ ai: [true, true], seed: 5 });
  for (let i = 0; i < 600; i++) { G.step(a, 1 / 20); a.events.length = 0; }
  const snap = JSON.parse(JSON.stringify(G.snapshot(a))), b = G.restore(snap);
  T.ok(b, 'återställd'); b.ai = [true, true];
  T.eq(b.ents.length, a.ents.length); T.eq(b.credits, a.credits); T.eq(b.posts.map((p) => p.owner), a.posts.map((p) => p.owner));
  for (let i = 0; i < 200; i++) { G.step(a, 1 / 20); G.step(b, 1 / 20); a.events.length = 0; b.events.length = 0; }
  T.eq(b.ents.map((e) => Math.round(e.x * 100)), a.ents.map((e) => Math.round(e.x * 100)), 'samma förlopp');
  T.eq(G.restore(null), null); T.eq(G.restore({ ...snap, v: 2 }), null);
  T.eq(G.restore({ ...snap, ents: snap.ents.filter((e) => e.kind !== 'hq') }), null, 'HQ saknas');
  T.eq(G.restore({ ...snap, ents: [...snap.ents, { ...snap.ents[2], kind: 'nuke' }] }), null, 'okänd sort');
  T.eq(G.restore({ ...snap, credits: ['x', 1] }), null, 'inte tal');
  for (const kind of ['constructor', '__proto__', 'toString', ['tank'], 'post']) T.eq(G.restore({ ...snap, ents: [...snap.ents, { ...snap.ents.find((e) => e.kind === 'tank' || e.kind === 'hover' || e.kind === 'flyer') || snap.ents[0], id: 9999, kind }] }), null, 'sort ' + String(kind));
  T.eq(G.restore({ ...snap, ents: snap.ents.map((e) => (e.kind === 'mech' ? { ...e, hp: -50, dead: 0 } : e)) }), null, 'levande utan hp');
  const moved = G.restore({ ...snap, ents: snap.ents.map((e) => (e.kind === 'hq' ? { ...e, x: 10, z: 0 } : e)) });
  for (const h of moved.ents.filter((e) => e.kind === 'hq')) T.eq([h.x, h.z], [G.HQ[h.team].x, G.HQ[h.team].z], 'HQ på plats');
  const many = snap.ents.find((e) => e.team === 0 && e.kind !== 'hq' && e.kind !== 'mech') || { kind: 'tank', team: 0, x: 0, z: 0, hp: 50 };
  T.eq(G.restore({ ...snap, ents: [...snap.ents, ...Array.from({ length: 13 }, (_, i) => ({ ...many, id: 5000 + i }))] }), null, 'för många enheter');
  const big = G.restore({ ...snap, credits: [1e9, 5] }); T.eq(big.credits[0], 999, 'tak');
});

T.test('Stålfront: spelaren styr som en stridsvagn (svänga, fram, bak)', () => {
  const s = G.create({ seed: 3 }), m = s.mech[0];
  m.ry = Math.PI; const x0 = m.x, z0 = m.z;
  G.step(s, 0.5, { turn: 1, thrust: 0 });
  T.ok(m.ry < Math.PI - 1, 'svänger höger'); T.ok(Math.hypot(m.x - x0, m.z - z0) < 0.01, 'står still medan den svänger');
  m.ry = Math.PI; const z1 = m.z; G.step(s, 0.5, { turn: 0, thrust: 1 });
  T.ok(m.z < z1 - 1.5, 'kör framåt (mot fienden)');
  const z2 = m.z; G.step(s, 0.5, { turn: 0, thrust: -1 });
  T.ok(m.z > z2 + 0.8 && m.z - z2 < z1 - z2 + 0.01, 'backar långsammare');
});
