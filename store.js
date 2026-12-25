// store.js – sparning i Game ideas: inställningar, valt fack, rekord och val per spel (gi.data), export/import (U5). Ingen DOM; testas i Node.
// Allt som läses in går igenom validate(): okända fält tas bort, värden kontrolleras.
export const KEY = 'gi.data', FPS = [30, 60, 0], RES = ['low', 'mid', 'high'], GEN = ['gen5', 'gen6', 'gen7', 'gen8', 'gen9'];

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const int = (v, lo, hi, d = lo) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(Math.min(hi, Math.max(lo, v))) : d);

export const defaults = () => ({ settings: { sound: true, music: true, intro: true, crt: true, fps: 30, res: 'low', gen: 'gen6', meter: false, backup: { last: null, asked: null, remind: 'month' } }, sel: 0, rec: {}, opt: {} });
const ID = /^[a-z0-9-]{1,24}$/;
const day = (v) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
const pick = (v, list, d) => (typeof v === 'string' && list.includes(v) ? v : d);
// Ett objekt per spel-id (högst 30), varje värde städas av f.
function perGame(o, f) { const out = {}; if (!isObj(o)) return out; for (const k of Object.keys(o).slice(0, 30)) if (ID.test(k) && isObj(o[k])) out[k] = f(o[k]); return out; }
export function validate(o) {
  const d = defaults();
  if (!isObj(o)) return d;
  const s = isObj(o.settings) ? o.settings : {};
  const bk = isObj(s.backup) ? s.backup : {};
  // grafik: bildfrekvens 30, 60 eller 0 (obegränsad); upplösning låg (retro), mellan eller hög
  d.settings = { sound: s.sound !== false, music: s.music !== false, intro: s.intro !== false, crt: s.crt !== false, fps: FPS.includes(s.fps) ? s.fps : 30, res: pick(s.res, RES, s.pixel === false ? 'high' : 'low'), gen: pick(s.gen, GEN, 'gen6'), meter: s.meter === true,
    backup: { last: day(bk.last), asked: day(bk.asked), remind: pick(bk.remind, ['week', 'month', 'off'], 'month') } };
  d.sel = int(o.sel, 0, 99, 0);
  // rekord per spel: vinster, förluster, snabbaste seger (s, 0 = ingen)
  d.rec = perGame(o.rec, (r) => ({ wins: int(r.wins, 0, 1e6, 0), losses: int(r.losses, 0, 1e6, 0), best: int(r.best, 0, 1e6, 0) }));
  // spelens egna val (t.ex. svårighet): små heltal
  d.opt = perGame(o.opt, (r) => { const x = {}; for (const k of Object.keys(r).slice(0, 10)) if (ID.test(k)) x[k] = int(r[k], 0, 1e6, 0); return x; });   // heltal 0–1 000 000 (sedan 0.3.13; Blixtbana sparar bästa varv i hundradelar)
  return d;
}
export function load() { try { return validate(JSON.parse(localStorage.getItem(KEY) || 'null')); } catch { return defaults(); } }
// Efter Radera all data: inget får skrivas tillbaka (sidan skickar visibilitychange när den laddas om).
let wiped = false;
export function wipe() { wiped = true; for (const k of ownKeys()) try { localStorage.removeItem(k); } catch { /* blockerad */ } }
export const isWiped = () => wiped;
export function save(d) { if (wiped) return true; try { localStorage.setItem(KEY, JSON.stringify(validate(d))); return true; } catch { return false; } }
export function ownKeys() { const out = []; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith('gi.')) out.push(k); } } catch { /* blockerad */ } return out; }

// En avslutad match: {win, time}. Snabbaste seger sparas.
export function addResult(d, id, r) {
  const x = d.rec[id] || (d.rec[id] = { wins: 0, losses: 0, best: 0 });
  if (r.win) { x.wins++; const t = Math.max(1, Math.round(r.time)); if (!x.best || t < x.best) x.best = t; } else x.losses++;
  return x;
}
export const plays = (d) => Object.values(d.rec).reduce((n, r) => n + r.wins + r.losses, 0);

/* ---------- Export och import (U5): kuvertet {app, format, exported, data} ---------- */
export const APP = 'game-ideas', FORMAT = 1, MAX_CHARS = 2e5;
export function exportText(d, today) { return JSON.stringify({ app: APP, format: FORMAT, exported: today, data: validate(d) }); }
export function importText(text) {
  if (typeof text !== 'string' || !text.trim()) return { error: 'Filen är tom.' };
  if (text.length > MAX_CHARS) return { error: 'Filen är för stor för en backup.' };
  let o; try { o = JSON.parse(text); } catch { return { error: 'Filen är ingen backup från Game ideas.' }; }
  if (!isObj(o) || o.app !== APP || o.format !== FORMAT || !isObj(o.data)) return { error: 'Filen är ingen backup från Game ideas.' };
  return { data: validate(o.data), exported: day(o.exported) };
}
