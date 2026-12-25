// Node-tester (node:test) för nav.js – ren Bakåt-logik.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { topLayer, layerDepth, closeTop } from '../../nav.js';

test('bakåt: bekräftelse överst, sedan arket, sedan spelet', () => {
  assert.equal(topLayer({ sheet2: {}, sheet: {}, game: {} }), 'sheet2');
  assert.equal(topLayer({ sheet: {}, game: {} }), 'sheet');
  assert.equal(topLayer({ game: {} }), 'game');
  assert.equal(topLayer({}), null);
});
test('bakåt: ett lager i taget, sedan inget mer', () => {
  const S = { sheet2: { kind: 'wipe' }, sheet: { kind: 'settings' }, game: null };
  assert.equal(layerDepth(S), 2);
  assert.equal(closeTop(S), true); assert.equal(S.sheet2, null);
  assert.equal(closeTop(S), true); assert.equal(S.sheet, null);
  assert.equal(closeTop(S), false); assert.equal(layerDepth(S), 0);
});
test('bakåt: lagret i spelet (gp) stängs före spelet', () => {
  const S = { sheet: { kind: 'settings' }, gp: { kind: 'more' }, game: { g: {} } };
  assert.equal(topLayer(S), 'sheet'); assert.equal(layerDepth(S), 3);
  closeTop(S); assert.equal(topLayer(S), 'gp');
  closeTop(S); assert.equal(S.gp, null); assert.equal(topLayer(S), 'game');
  closeTop(S); assert.equal(S.game, null); assert.equal(layerDepth(S), 0);
});
