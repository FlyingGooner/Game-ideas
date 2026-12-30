// Enhetstester (T-API) för store.js, games/index.js och render.js. Körs: node tools/node-unit.mjs tools/tests/unit.test.js
import { validate, defaults, oldKeys, exportText, importText, plays } from '../../store.js';
import { GAMES, SLOTS, slots } from '../../games/index.js';
import { VERTS, EDGES } from '../../render.js';

T.test('store: trasigt eller okänt blir standardvärden', () => {
  T.eq(validate(null), defaults()); T.eq(validate('x'), defaults()); T.eq(validate([1]), defaults());
  const d = validate({ settings: { sound: false, crt: 'ja', evil: 1 }, sel: 999, other: true });
  T.eq(d.settings, { sound: false, intro: true, backup: { last: null, asked: null, remind: 'month' } });
  T.eq(d.sel, 99); T.ok(!('other' in d));
  T.eq(validate({ sel: -3 }).sel, 0); T.eq(validate({ sel: 2.6 }).sel, 3);
});
T.test('store: gamla nycklar från spelversionerna tas bort', () => {
  T.eq(oldKeys(['gi.data', 'gi.lang', 'gi.install', 'gi.pwd', 'gi.match', 'sb.data']), ['gi.match']);
  T.eq(validate({ settings: { gen: 'gen8', res: 'low' }, sel: 2, rec: { x: 1 }, opt: { teknik: { scene: 1 } } }).sel, 2);
});
T.test('store: Kungsdrags parti och resultat kontrolleras', () => {
  const d = validate({ cur: 'schack', chess: { game: { mode: 'x', lvl: 12, me: 1, clock: 3, flip: false, moves: ['e2e4', 'e7e5', 'ohno', 5, 'e7e8q'], t: [5000, -3, 9], started: true, over: { res: '1-0', why: 'evil' } },
    opt: { mode: 'two', lvl: -1, color: 7 }, stats: { 0: [1, 2, 3], 3: [4, 'x', 1e9], 9: [1, 1, 1], q: 1 } } });
  T.eq(d.cur, 'schack');
  T.eq(d.chess.game, { mode: 'ai', lvl: 7, me: 1, clock: 3, flip: false, moves: ['e2e4', 'e7e5', 'e7e8q'], t: [5000, 0], started: true, over: null });
  T.eq(d.chess.opt, { mode: 'two', lvl: 0, color: 2, clock: 0, flip: true });
  T.eq(d.chess.stats, { 0: [1, 2, 3], 3: [4, 0, 1e6] });
  T.eq(plays(d), 1000010);
  T.eq(validate({ cur: '../x' }).cur, null); T.eq(validate({ chess: { game: 'x' } }).chess.game, null);
});
T.test('store: Matchbolls val, resultat och ställning kontrolleras', () => {
  const d = validate({ cur: 'tennis', tennis: { opt: { surf: 'lava', lvl: 9, len: 5, mark: false }, stats: { 0: [2, 1], 2: [1e9, 'x'], 7: [1, 1] }, tips: 400,
    match: { surf: 'clay', lvl: 2, len: 6, m: { g: [3, 99], p: [2, -1], tb: 'ja', tbs: 1, srv: 4, over: -1 } } } });
  T.eq(d.cur, 'tennis');
  T.eq(d.tennis.opt, { surf: 'hard', lvl: 2, len: 4, mark: false, vib: true, mode: 'free' });
  T.eq(d.tennis.stats, { 0: [2, 1], 2: [1e6, 0] });
  T.eq(d.tennis.tips, 99);
  T.eq(d.tennis.match, { surf: 'clay', lvl: 2, len: 6, m: { len: 6, g: [3, 30], p: [2, 0], tb: false, tbs: 1, srv: 1, over: -1 }, rival: -1 });
  T.eq(validate({ tennis: { tour: { r: 9, best: 2, cups: -1 } } }).tennis.tour, { r: 3, best: 2, cups: 0 });
  T.eq(validate({}).tennis.tour, { r: 0, best: 0, cups: 0 });
  T.eq(validate({ tennis: { match: { m: { g: [6, 2], over: 0 } } } }).tennis.match, null);
  T.eq(validate({ tennis: { match: 'x' } }).tennis.match, null);
  // Skruvskott (0.6.0)
  const fk = validate({ frispark: { opt: { mode: 'x', lvl: 7, guide: false }, best: { arcade: [100, -5, 'x'], streak: [3] }, stats: { kicks: 4, goals: 2.6 }, run: { mode: 'arcade', lvl: 2, seed: 42, n: 4, score: 300, combo: 1, goals: 2, boards: 99 }, tips: 3 } }).frispark;
  T.eq(fk.opt, { mode: 'arcade', lvl: 2, guide: false, vib: true });
  T.eq(fk.best, { arcade: [100, 0, 0], streak: [3, 0, 0] });
  T.eq(fk.stats, { kicks: 4, goals: 3, runs: 0 });
  T.eq(fk.run, { mode: 'arcade', lvl: 2, seed: 42, n: 4, score: 300, combo: 1, goals: 2, boards: 15 });
  T.eq(validate({ frispark: { run: { n: 10 } } }).frispark.run, null);
  T.eq(validate({}).frispark.run, null);
  T.eq(plays(d), 1000003);
});
T.test('store: export och import (kuvertet)', () => {
  const d = validate({ sel: 1, chess: { stats: { 2: [3, 0, 1] } } });
  const r = importText(exportText(d, '2026-12-25')); T.eq(r.data, d); T.eq(r.exported, '2026-12-25');
  T.ok(importText('').error); T.ok(importText('{"app":"annan","format":1,"data":{}}').error); T.ok(importText('x'.repeat(3e5)).error);
});
T.test('facken: alltid minst SLOTS, tomma = null', () => {
  const s = slots(); T.ok(s.length >= SLOTS); T.eq(s.filter(Boolean).length, GAMES.length);
});
T.test('spelen följer gränssnittet', () => {
  for (const g of GAMES) for (const k of ['id', 'name', 'genre', 'blurb', 'preview', 'start']) T.ok(k in g, g.id + ': ' + k);
});
T.test('ikosaedern: 12 hörn och 30 kanter', () => { T.eq(VERTS.length, 12); T.eq(EDGES.length, 30); });
