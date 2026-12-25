// games/index.js – spelen på skivan, i den ordning de visas i menyn. Inga spel är klara än: alla fack är tomma.
// Ett spel är en ES-modul i games/ som exporterar ett objekt (se docs/SPEC.md "Ett spel"):
//   { id, name, genre, blurb, color, preview(ctx, w, h, t), start(api) → { step(dt), draw(ctx, w, h, t), down/move/up(x, y), stop() } }
// Lägg till det här (import + i GAMES), i ASSETS i sw.js och i docs/SPEC.md.
export const GAMES = [];
export const SLOTS = 6;   // så många fack visas alltid; tomma fack = "Kommer snart"
export function slots() { const out = GAMES.slice(); while (out.length < SLOTS) out.push(null); return out; }
