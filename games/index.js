// games/index.js – spelen på skivan, i den ordning de visas i menyn. Fack 1: Kungsdrag (schack, 0.4.0), fack 2: Matchboll (tennis, 0.5.0), fack 3: Skruvskott (frisparkar, 0.6.0).
// Ett spel är en ES-modul i games/ som exporterar ett objekt (se docs/SPEC.md "Ett spel"):
//   { id, name, genre, blurb, color, preview(ctx, w, h, t), start(api) → { draw(), sync(), resize(), hide(), stop() } }
// api: root (spelets yta), data()/save() (spelets del av gi.data), sound(namn), unlock(), panel(lager | null), panelKind(), exit().
// Lägg till det här (import + i GAMES), i ASSETS i sw.js och i docs/SPEC.md.
import { KUNGSDRAG } from './schack/index.js';
import { MATCHBOLL } from './tennis/index.js';
import { SKRUVSKOTT } from './frispark/index.js';
export const GAMES = [KUNGSDRAG, MATCHBOLL, SKRUVSKOTT];
export const SLOTS = 6;   // så många fack visas alltid; tomma fack = "Kommer snart"
export function slots() { const out = GAMES.slice(); while (out.length < SLOTS) out.push(null); return out; }
