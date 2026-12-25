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
