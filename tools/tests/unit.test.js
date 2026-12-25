// Enhetstester (T-API) för store.js, games/index.js och render.js. Körs: node tools/node-unit.mjs tools/tests/unit.test.js
import { validate, defaults, oldKeys } from '../../store.js';
import { GAMES, SLOTS, slots } from '../../games/index.js';
import { VERTS, EDGES } from '../../render.js';

T.test('store: trasigt eller okänt blir standardvärden', () => {
  T.eq(validate(null), defaults()); T.eq(validate('x'), defaults()); T.eq(validate([1]), defaults());
  const d = validate({ settings: { sound: false, crt: 'ja', evil: 1 }, sel: 999, other: true });
  T.eq(d.settings, { sound: false, intro: true, crt: true, pixel: true });
  T.eq(d.sel, 99); T.ok(!('other' in d));
  T.eq(validate({ sel: -3 }).sel, 0); T.eq(validate({ sel: 2.6 }).sel, 3);
});
T.test('store: gamla nycklar från spelversionerna tas bort', () => {
  T.eq(oldKeys(['gi.data', 'gi.lang', 'gi.install', 'gi.pwd', 'gi.match', 'sb.data']), ['gi.pwd', 'gi.match']);
  T.eq(validate({ settings: { gen: 'gen8', res: 'low' }, sel: 2, rec: { x: 1 }, opt: { teknik: { scene: 1 } } }).sel, 2);
});
T.test('facken: alltid minst SLOTS, tomma = null', () => {
  const s = slots(); T.ok(s.length >= SLOTS); T.eq(s.filter(Boolean).length, GAMES.length);
});
T.test('spelen följer gränssnittet', () => {
  for (const g of GAMES) for (const k of ['id', 'name', 'genre', 'blurb', 'preview', 'start']) T.ok(k in g, g.id + ': ' + k);
});
T.test('ikosaedern: 12 hörn och 30 kanter', () => { T.eq(VERTS.length, 12); T.eq(EDGES.length, 30); });
