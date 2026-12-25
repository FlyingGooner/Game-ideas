// games/index.js – spelen på skivan, i den ordning de visas i menyn. Tomma fack visar "Kommer snart".
// Ett spel är en ES-modul i games/ som exporterar ett objekt med namn (inte default, se docs/SPEC.md "Ett spel"):
//   { id, name, genre, blurb, color, preview(ctx, w, h, t), start(api) → { step(dt), draw(w, h, t, scale), stop() } }
// Lägg till det här (import + i GAMES), i ASSETS i sw.js och i docs/SPEC.md.
import { STALFRONT } from './stalfront/index.js';
import { BLIXTBANA } from './blixtbana/index.js';
import { TEKNIK } from './teknik/index.js';

export const GAMES = [STALFRONT, BLIXTBANA, TEKNIK];   // slot: fast fack (Tekniklabbet längst till höger)
export const SLOTS = 6;   // så många fack visas alltid; tomma fack = "Kommer snart"
export function slots() {
  const out = Array(SLOTS).fill(null); let i = 0;
  for (const g of GAMES) if (g.slot != null) out[g.slot] = g;
  for (const g of GAMES) if (g.slot == null) { while (out[i]) i++; out[i] = g; }
  return out;
}
