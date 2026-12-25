// views/menu.js – arket Inställningar (utseende, ljud, språk, hjälp, Data, Alla mina appar, Om). Kortet Data finns i views/data.js.
import { S, el, btn } from '../ui.js';
import { save } from '../store.js';
import { dataCard } from './data.js';
import { HELP } from '../help.js';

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
    el('section', { class: 'card' }, el('h2', { text: 'Utseende och ljud' }),
      sw('sound', s.sound, 'Ljud'), sw('intro', s.intro, 'Intro vid start'),
      el('div', { class: 'row-btns' }, el('span', { text: 'Språk' }), btn('Svenska / English', 'lang', { class: 'btn small' }))),
    helpCard(),
    dataCard(),
    el('section', { class: 'card' }, el('h2', { text: 'Alla mina appar' }), self.appsRows ? self.appsRows('Game-ideas') : null),
    el('section', { class: 'card' }, el('h2', { text: 'Om' }), el('p', { class: 'muted', text: 'Game ideas ' + (self.APP_VERSION || '') + '. Flera egna spel på en skiva, med egen grafik som ritas i appen och ljud som skapas i koden. Ingen data lämnar enheten.' })),
    el('div', { class: 'dlg-actions' }, btn('Stäng', 'close', { class: 'btn primary' }))];
}
export function sheetBody() { return settings(); }
const flip = (k) => (t, api) => { S.d.settings[k] = t.checked; save(S.d); api.render(); };
export const ACTS = {
  sound: flip('sound'), intro: flip('intro'),
  lang: () => { if (self.I18N && self.I18N.setLang) self.I18N.setLang(self.I18N.lang() === 'en' ? 'sv' : 'en'); },
};
