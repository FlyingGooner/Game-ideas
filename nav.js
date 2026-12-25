// nav.js – ren Bakåt-logik (samma mönster som Task buddy). Ingen DOM: testas i Node (tools/tests/nav.node.mjs).
// Lager, översta först: bekräftelse (sheet2), ark (sheet: inställningar), spel som pågår (game, när spel finns).
export function topLayer(S) {
  if (S.sheet2) return 'sheet2';
  if (S.sheet) return 'sheet';
  if (S.game) return 'game';
  return null;
}
export const layerDepth = (S) => (S.sheet2 ? 1 : 0) + (S.sheet ? 1 : 0) + (S.game ? 1 : 0);
export function closeTop(S) {
  const l = topLayer(S);
  if (l === 'sheet2') S.sheet2 = null;
  else if (l === 'sheet') S.sheet = null;
  else if (l === 'game') S.game = null;
  return l !== null;
}
