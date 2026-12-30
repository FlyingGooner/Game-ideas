// store.js – sparning i Game ideas (gi.data): inställningar, valt fack, spelet som pågick (cur), Kungsdrag (partiet, val,
// resultat per nivå) Matchboll (val, resultat, ställningen) och Skruvskott (val, rekord, omgången), export/import (U5). Ingen DOM; testas i Node. Allt som läses in går igenom validate().
export const KEY = 'gi.data';

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const int = (v, lo, hi, d = lo) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(Math.min(hi, Math.max(lo, v))) : d);
const day = (v) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
const pick = (v, list, d) => (list.includes(v) ? v : d);

export const LEVELS_N = 8, CLOCKS_N = 6, MAX_MOVES = 1000;
const UCI = /^[a-h][1-8][a-h][1-8][qrbn]?$/;
const RES = ['1-0', '0-1', '½-½'], WHY = ['mate', 'stalemate', 'fifty', 'rep', 'material', 'time', 'resign', 'agree'];
const chessOpt = (o) => ({ mode: pick(o.mode, ['ai', 'two'], 'ai'), lvl: int(o.lvl, 0, LEVELS_N - 1, 2), color: int(o.color, 0, 2, 0), clock: int(o.clock, 0, CLOCKS_N - 1, 0), flip: o.flip !== false });
function chessGame(g) {
  if (!isObj(g)) return null;
  const moves = Array.isArray(g.moves) ? g.moves.slice(0, MAX_MOVES).filter((m) => typeof m === 'string' && UCI.test(m)) : [];
  const t = Array.isArray(g.t) ? g.t : [];
  const over = isObj(g.over) && RES.includes(g.over.res) && WHY.includes(g.over.why) ? { res: g.over.res, why: g.over.why } : null;
  return { mode: pick(g.mode, ['ai', 'two'], 'ai'), lvl: int(g.lvl, 0, LEVELS_N - 1, 2), me: int(g.me, 0, 1, 0), clock: int(g.clock, 0, CLOCKS_N - 1, 0), flip: g.flip !== false,
    moves, t: [int(t[0], 0, 2 * 3600e3, 0), int(t[1], 0, 2 * 3600e3, 0)], started: g.started === true, over };
}
function chessStats(o) {
  const out = {}; if (!isObj(o)) return out;
  for (let i = 0; i < LEVELS_N; i++) { const r = o[i]; if (Array.isArray(r)) out[i] = [int(r[0], 0, 1e6, 0), int(r[1], 0, 1e6, 0), int(r[2], 0, 1e6, 0)]; }
  return out;
}
// Matchboll (tennis, 0.5.0): val, resultat per nivå [vinster, förluster], matchen som pågår (ställningen) och hur många
// matcher som startats (tipsen visas de första gångerna).
const SURFS = ['hard', 'clay', 'grass'], LENS = [2, 4, 6];
const tennisOpt = (o) => ({ surf: pick(o.surf, SURFS, 'hard'), lvl: int(o.lvl, 0, 2, 1), len: pick(o.len, LENS, 4), mark: o.mark !== false, vib: o.vib !== false, mode: o.mode === 'tour' ? 'tour' : 'free' });
function tennisScore(m, len) {
  if (!isObj(m)) return null;
  const g = Array.isArray(m.g) ? m.g : [], p = Array.isArray(m.p) ? m.p : [];
  const s = { len, g: [int(g[0], 0, 30, 0), int(g[1], 0, 30, 0)], p: [int(p[0], 0, 60, 0), int(p[1], 0, 60, 0)], tb: m.tb === true, tbs: int(m.tbs, 0, 1, 0), srv: int(m.srv, 0, 1, 0), over: -1 };
  return int(m.over, -1, 1, -1) >= 0 ? null : s;
}
function tennisMatch(o) {
  if (!isObj(o)) return null;
  const opt = tennisOpt(o), m = tennisScore(o.m, opt.len), rival = int(o.rival, -1, 3, -1);
  return m ? { surf: opt.surf, lvl: opt.lvl, len: opt.len, m, rival } : null;
}
// Turneringen (0.5.4): omgången du är på (0–3), bästa omgången du nått och hur många turneringar du vunnit.
const tennisTour = (o) => (isObj(o) ? { r: int(o.r, 0, 3, 0), best: int(o.best, 0, 4, 0), cups: int(o.cups, 0, 1e6, 0) } : { r: 0, best: 0, cups: 0 });
function tennisStats(o) {
  const out = {}; if (!isObj(o)) return out;
  for (let i = 0; i < 3; i++) { const r = o[i]; if (Array.isArray(r)) out[i] = [int(r[0], 0, 1e6, 0), int(r[1], 0, 1e6, 0)]; }
  return out;
}
// Skruvskott (frisparkar, 0.6.0): val, rekord per läge och nivå, antal skott/mål/omgångar, omgången som pågår.
const fkOpt = (o) => ({ mode: o.mode === 'streak' ? 'streak' : 'arcade', lvl: int(o.lvl, 0, 2, 1), guide: o.guide !== false, vib: o.vib !== false });
const fkBest = (a) => [0, 1, 2].map((i) => int(Array.isArray(a) ? a[i] : 0, 0, 1e7, 0));
function fkRun(o) {
  if (!isObj(o)) return null;
  const mode = o.mode === 'streak' ? 'streak' : 'arcade', n = int(o.n, 0, 9999, 0);
  if (mode === 'arcade' && n >= 10) return null;
  return { mode, lvl: int(o.lvl, 0, 2, 1), seed: int(o.seed, 1, 2e9, 1), n, score: int(o.score, 0, 1e7, 0), combo: int(o.combo, 0, 9999, 0), goals: int(o.goals, 0, 9999, 0), boards: int(o.boards, 0, 15, 15) };
}
function frispark(o) {
  const f = isObj(o) ? o : {}, b = isObj(f.best) ? f.best : {}, st = isObj(f.stats) ? f.stats : {};
  return { opt: fkOpt(isObj(f.opt) ? f.opt : {}), best: { arcade: fkBest(b.arcade), streak: fkBest(b.streak) },
    stats: { kicks: int(st.kicks, 0, 1e7, 0), goals: int(st.goals, 0, 1e7, 0), runs: int(st.runs, 0, 1e7, 0) }, run: fkRun(f.run), tips: int(f.tips, 0, 99, 0) };
}
export const defaults = () => ({ settings: { sound: true, intro: true, backup: { last: null, asked: null, remind: 'month' } }, sel: 0, cur: null,
  chess: { game: null, opt: chessOpt({}), stats: {} },
  tennis: { opt: tennisOpt({}), stats: {}, match: null, tips: 0, tour: tennisTour(null) },
  frispark: frispark(null) });
export function validate(o) {
  const d = defaults();
  if (!isObj(o)) return d;
  const s = isObj(o.settings) ? o.settings : {}, bk = isObj(s.backup) ? s.backup : {};
  d.settings = { sound: s.sound !== false, intro: s.intro !== false,
    backup: { last: day(bk.last), asked: day(bk.asked), remind: pick(bk.remind, ['week', 'month', 'off'], 'month') } };
  d.sel = int(o.sel, 0, 99, 0);
  d.cur = typeof o.cur === 'string' && /^[a-z0-9-]{1,24}$/.test(o.cur) ? o.cur : null;
  const c = isObj(o.chess) ? o.chess : {};
  d.chess = { game: chessGame(c.game), opt: chessOpt(isObj(c.opt) ? c.opt : {}), stats: chessStats(c.stats) };
  const tn = isObj(o.tennis) ? o.tennis : {};
  d.tennis = { opt: tennisOpt(isObj(tn.opt) ? tn.opt : {}), stats: tennisStats(tn.stats), match: tennisMatch(tn.match), tips: int(tn.tips, 0, 99, 0), tour: tennisTour(tn.tour) };
  d.frispark = frispark(o.frispark);
  return d;
}
// Spelade partier och matcher mot datorn (för backup-påminnelsen och importrutan).
export const plays = (d) => Object.values(d.chess.stats).reduce((n, r) => n + r[0] + r[1] + r[2], 0)
  + Object.values(d.tennis.stats).reduce((n, r) => n + r[0] + r[1], 0) + d.frispark.stats.runs;

// Nycklar som 0.2–0.3.35 lämnade kvar: tas bort vid start (0.3.36, appen började om utan spel). gi.pwd = koden till backup-filerna (0.4.0).
export const KEEP = ['gi.data', 'gi.lang', 'gi.install', 'gi.pwd'];
export const oldKeys = (keys) => keys.filter((k) => k.startsWith('gi.') && !KEEP.includes(k));
export function dropOld() { try { for (const k of oldKeys(ownKeys())) localStorage.removeItem(k); } catch { /* blockerad */ } }
export function load() { dropOld(); try { return validate(JSON.parse(localStorage.getItem(KEY) || 'null')); } catch { return defaults(); } }
// Efter Radera all data: inget får skrivas tillbaka (sidan skickar visibilitychange när den laddas om).
let wiped = false;
export function wipe() { wiped = true; for (const k of ownKeys()) try { localStorage.removeItem(k); } catch { /* blockerad */ } }
export const isWiped = () => wiped;
export function save(d) { if (wiped) return true; try { localStorage.setItem(KEY, JSON.stringify(validate(d))); return true; } catch { return false; } }
export function ownKeys() { const out = []; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith('gi.')) out.push(k); } } catch { /* blockerad */ } return out; }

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
