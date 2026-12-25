// games/index.js – spelen på skivan, i den ordning de visas i menyn. Tomma fack visar "Kommer snart".
// Ett spel är en ES-modul i games/ som exporterar ett objekt med namn (inte default, se docs/SPEC.md "Ett spel"):
//   { id, name, genre, blurb, color, preview(ctx, w, h, t), start(api) → { step(dt), draw(w, h, t, scale), stop() } }
// Lägg till det här (import + i GAMES), i ASSETS i sw.js och i docs/SPEC.md.
import { STALFRONT } from './stalfront/index.js';
import { BLIXTBANA } from './blixtbana/index.js';

export const GAMES = [STALFRONT, BLIXTBANA];
export const SLOTS = 6;   // så många fack visas alltid; tomma fack = "Kommer snart"
export function slots() { const out = GAMES.slice(); while (out.length < SLOTS) out.push(null); return out; }
