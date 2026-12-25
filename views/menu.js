// views/menu.js – arken: Inställningar (grafik, ljud, språk, rekord, hjälp, Data, Alla mina appar, Om), paus och Radera all data.
import { S, el, btn } from '../ui.js';
import { save } from '../store.js';
import { HELP } from '../help.js';
import { dataCard } from './data.js';
import { GAMES } from '../games/index.js';
import { hasWebGL2 } from '../games/engine.js';

const chips = (label, act, cur, list) => el('div', { class: 'chips', role: 'group', 'aria-label': label }, el('span', { class: 'muted', text: label }),
  list.map(([v, l]) => el('button', { type: 'button', class: 'chip' + (cur === v ? ' on' : ''), 'data-act': act, 'data-v': String(v), 'aria-pressed': String(cur === v), text: l })));
const clock = (sec) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
function recordCard() {
  const rows = GAMES.filter((g) => !g.tool).map((g) => { const r = S.d.rec[g.id]; return el('p', {}, el('b', { text: g.name }), el('span', { class: 'muted', text: r ? ` · vinster ${r.wins} · förluster ${r.losses}` + (r.best ? ` · snabbaste seger ${clock(r.best)}` : '') : ' · inte spelat än' })); });
  return el('section', { class: 'card' }, el('h2', { text: 'Rekord' }), ...rows);
}
const sw = (act, on, label) => el('label', { class: 'check' }, el('input', { type: 'checkbox', role: 'switch', 'data-on': act, checked: on ? true : null }), el('span', { text: label }));

function helpCard() {
  const en = !!(self.I18N && self.I18N.lang && self.I18N.lang() === 'en'), secs = HELP[en ? 'en' : 'sv'];
  const body = (items) => { const out = []; let ul = null;
    for (const [k, t] of items) { if (k === 'li') { if (!ul) out.push((ul = el('ul', { class: 'help-list' }))); ul.append(el('li', { 'data-no-tr': '', text: t })); } else { ul = null; out.push(el('p', { 'data-no-tr': '', text: t })); } }
    return out; };
  return el('section', { class: 'card' }, el('h2', { text: 'Hjälp' }), ...secs.map(([h, items]) => (h ? el('details', {}, el('summary', { 'data-no-tr': '', text: h }), ...body(items)) : body(items))));
}
function settings() {
  const s = S.d.settings;
  return [el('h2', { class: 'sheet-title', text: 'Inställningar' }),
    el('section', { class: 'card' }, el('h2', { text: 'Grafik' }),
      // Tydliga grafiknivåer (0.3.20, användaren): namn, vad den är gjord för och bara den valda beskrivs
      chips('Konsolgeneration', 'gen', s.gen, [['gen5', '5:e gen (PS1)'], ['gen6', '6:e gen (PS2)'], ['gen7', '7:e gen (PS3)'], ...(hasWebGL2() ? [['gen8', '8:e gen (PS4)'], ['gen9', '9:e gen (PS5)']] : [])]),
      el('p', { class: 'muted small', text: GEN_INFO[s.gen] || GEN_INFO.gen6 }),
      hasWebGL2() ? null : el('p', { class: 'muted small', text: '8:e och 9:e generationen kräver WebGL 2, som den här webbläsaren saknar.' }),
      chips('Bilder/s', 'fps', s.fps, [[30, '30'], [60, '60'], [0, 'Obegränsad']]),
      chips('Upplösning', 'res', s.res, [['low', 'Låg (retro)'], ['mid', 'Mellan'], ['high', 'Hög']]),
      el('p', { class: 'muted small', text: 'Bilder/s gäller alla grafiknivåer. 30 och Låg upplösning sparar mest batteri; Obegränsad = så snabbt telefonen och skärmen hinner (60, 90 eller 120 Hz).' }),
      sw('crt', s.crt, 'Scanlines (gammal tv, bara 5:e och 6:e)'),
      sw('meter', s.meter, 'Visa bilder/s'),
      S.game ? null : el('div', { class: 'row-btns' }, el('span', { text: 'Benchmark (48 s)' }), btn('Kör benchmark', 'bench', { class: 'btn small' })),
      el('p', { class: 'muted small', text: 'Samma demomatch i 12 s per generation, så fort telefonen hinner. Skärmen sätter taket (ofta 60 eller 120 bilder/s).' }),
      S.benchRes ? el('div', { class: 'bench-res' }, S.benchRes.res.map((r) => el('p', {}, el('b', { 'data-no-tr': '', text: GEN_NAME[r.gen] || r.gen }), el('span', { 'data-no-tr': '', text: ` ${r.avg.toFixed(0)} fps · 1 % low ${r.low.toFixed(0)} · ${r.w}×${r.h}` })))) : null),
    el('section', { class: 'card' }, el('h2', { text: 'Ljud och start' }),
      sw('sound', s.sound, 'Ljud'), sw('music', s.music, 'Musik i spelen'), sw('intro', s.intro, 'Intro vid start'),
      el('div', { class: 'row-btns' }, el('span', { text: 'Språk' }), btn('Svenska / English', 'lang', { class: 'btn small' }))),
    recordCard(),
    helpCard(),
    dataCard(),
    el('section', { class: 'card' }, el('h2', { text: 'Alla mina appar' }), self.appsRows ? self.appsRows('Game-ideas') : null),
    el('section', { class: 'card' }, el('h2', { text: 'Om' }), el('p', { class: 'muted', text: 'Game ideas ' + (self.APP_VERSION || '') + '. Flera egna spel på en skiva, med egen grafik som ritas i appen och ljud som skapas i koden. Ingen data lämnar enheten.' })),
    el('div', { class: 'dlg-actions' }, btn('Stäng', 'close', { class: 'btn primary' }))];
}
function pause(k) {
  return [el('h2', { class: 'sheet-title', text: k.resumed ? 'Matchen fortsätter' : 'Paus' }),
    el('p', { class: 'muted small', text: 'Matchen sparas hela tiden – du kan stänga appen och fortsätta senare.' }),
    el('div', { class: 'row-btns col' }, btn('▶ Fortsätt', 'resume', { class: 'btn primary' }), btn('⚙ Inställningar', 'settings2', { class: 'btn' }), btn('Avsluta matchen', 'quit', { class: 'btn danger' })),
    el('p', { class: 'muted small', text: 'Avslutar du räknas matchen inte.' })];
}
const GEN_NAME = { gen5: '5:e gen (PS1)', gen6: '6:e gen (PS2)', gen7: '7:e gen (PS3)', gen8: '8:e gen (PS4)', gen9: '9:e gen (PS5)' };   // nivåerna motsvarar konsolgenerationer (0.3.31, användaren)
const GEN_INFO = {   // varje nivå motsvarar en konsolgeneration (0.3.31): kör Tekniklabbets benchmark för att se vilken din telefon klarar i 60 bilder/s
  gen5: '5:e generationen (som PS1): kantiga pixlar, darrande hörn, 15-bitars färger och färgade ljus per hörn. Lättast – går på alla telefoner.',
  gen6: '6:e generationen (som PS2): ljus per pixel från bränder och lampor, glans, speglande blöta ytor och glöd.',
  gen7: '7:e generationen (som PS3): HD-upplösning, högupplösta mjuka texturer, skuggor från ljuset, skuggning i hörn (SSAO), kantutjämning och längre sikt.',
  gen8: '8:e generationen (som PS4): fysikaliska material (PBR), mjuka skuggor, 16 ljus, speglingar, MSAA och SSAO.',
  gen9: '9:e generationen (som PS5): skuggkarta 4096² med 32 prov, 24 ljus, speglingar i full upplösning, SSAO med 20 prov, bredare glöd och tätare städer.',
};
export function sheetBody(kind, k = {}) { return kind === 'pause' ? pause(k) : settings(); }
const flip = (k) => (t, api) => { S.d.settings[k] = t.checked; save(S.d); api.render(); };
export const ACTS = {
  sound: flip('sound'), music: flip('music'), intro: flip('intro'), crt: flip('crt'), meter: flip('meter'),
  fps: (t, api) => { S.d.settings.fps = Number(t.dataset.v); save(S.d); api.render(); },
  gen: (t, api) => { S.d.settings.gen = t.dataset.v; save(S.d); api.render(); },   // bilder/s väljs fritt på alla nivåer (0.3.23, användaren) – nivån ändrar den inte
  res: (t, api) => { S.d.settings.res = t.dataset.v; save(S.d); api.render(); },
  settings2: (t, api) => { S.sheet2 = { kind: 'settings' }; api.render(); },
  lang: () => { if (self.I18N && self.I18N.setLang) self.I18N.setLang(self.I18N.lang() === 'en' ? 'sv' : 'en'); },
};
