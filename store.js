// store.js – sparning i Game ideas: bara inställningar och valt fack (gi.data). Ingen DOM; testas i Node.
// Allt som läses in går igenom validate(): okända fält tas bort, värden kontrolleras.
export const KEY = 'gi.data';

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const int = (v, lo, hi, d = lo) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(Math.min(hi, Math.max(lo, v))) : d);

export const defaults = () => ({ settings: { sound: true, intro: true, crt: true, pixel: true }, sel: 0 });
export function validate(o) {
  const d = defaults();
  if (!isObj(o)) return d;
  const s = isObj(o.settings) ? o.settings : {};
  d.settings = { sound: s.sound !== false, intro: s.intro !== false, crt: s.crt !== false, pixel: s.pixel !== false };
  d.sel = int(o.sel, 0, 99, 0);
  return d;
}
// Nycklar som 0.2–0.3.35 (spelen, backup) lämnade kvar: tas bort vid start (0.3.36, appen började om utan spel).
export const KEEP = ['gi.data', 'gi.lang', 'gi.install'];
export const oldKeys = (keys) => keys.filter((k) => k.startsWith('gi.') && !KEEP.includes(k));
export function dropOld() { try { for (const k of oldKeys(ownKeys())) localStorage.removeItem(k); } catch { /* blockerad */ } }
export function load() { dropOld(); try { return validate(JSON.parse(localStorage.getItem(KEY) || 'null')); } catch { return defaults(); } }
export function save(d) { try { localStorage.setItem(KEY, JSON.stringify(validate(d))); return true; } catch { return false; } }
export function ownKeys() { const out = []; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith('gi.')) out.push(k); } } catch { /* blockerad */ } return out; }
