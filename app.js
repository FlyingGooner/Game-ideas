// app.js – Game ideas: introt, titelskärmen, huvudmenyn med facken, arken, Bakåt och start.
// Huvudmenyn är som en egen demoskiva: välj ett fack, se en demo i rutan och tryck Spela. Spelen finns i games/.
import { save } from './store.js';
import { S, el, btn, snackbar } from './ui.js';
import { initData, maybeAskBackup, ACTS as DATA_ACTS } from './views/data.js';
import { topLayer, layerDepth, closeTop } from './nav.js';
import { SFX, unlock } from './sound.js';
import { slots } from './games/index.js';
import { drawBg, drawIntro, drawTitle, drawStatic } from './render.js';
import { sheetBody, ACTS as MENU_ACTS } from './views/menu.js';

const CONFIG = {
  fps: 30,            // som gamla konsoler; sparar batteri
  swipe: 40,          // px i sidled för att byta fack med ett svep
  colors: ['#36d6e7', '#ff5fa2', '#ffd23f', '#7cf29a', '#9d7bff', '#ff8a3d'],   // tomma fack får färgerna i tur och ordning
};

const $ = (id) => document.getElementById(id);
const bg = $('bg'), bctx = bg.getContext('2d'), pv = $('preview'), pctx = pv.getContext('2d');
let t0 = performance.now(), introT0 = 0;

/* ---------- Facken ---------- */
const all = () => slots();
const colorOf = (i) => { const g = all()[i]; return (g && g.color) || CONFIG.colors[i % CONFIG.colors.length]; };
function select(i, sound = true) {
  const n = all().length, j = ((i % n) + n) % n;
  if (j !== S.d.sel && sound && S.d.settings.sound) SFX.move();
  S.d.sel = j; save(S.d); menu();
}
function menu() {
  const list = all(), i = Math.min(S.d.sel, list.length - 1), g = list[i], c = colorOf(i);
  document.documentElement.style.setProperty('--accent', c);
  $('soon').hidden = !!g; $('demo-tag').hidden = !g;
  $('info').replaceChildren(g
    ? el('div', {}, el('p', { class: 'genre', text: g.genre }), el('h2', { 'data-no-tr': '', text: g.name }), el('p', { text: g.blurb }))
    : el('div', {}, el('p', { class: 'genre', 'data-no-tr': '', text: 'Fack ' + String(i + 1).padStart(2, '0') }), el('h2', { text: 'Tomt fack' }), el('p', { text: 'Här kommer ett nytt spel.' })));
  $('slots').replaceChildren(...list.map((s, k) => el('button', { type: 'button', role: 'option', class: 'slot' + (s ? '' : ' empty') + (k === i ? ' on' : ''), 'data-act': 'slot', 'data-i': k,
    'aria-selected': String(k === i), 'aria-label': s ? s.name : 'Tomt fack ' + (k + 1), 'data-c': colorOf(k) },
  el('b', { 'data-no-tr': '', text: String(k + 1).padStart(2, '0') }), el('span', { text: s ? s.genre : '—' }))));
  for (const b of $('slots').children) b.style.setProperty('--c', b.dataset.c);
  $('play').setAttribute('aria-disabled', String(!g));
}
function play() {
  const g = all()[S.d.sel];
  if (!g) {
    if (S.d.settings.sound) SFX.deny();
    const s = $('screen'); s.classList.remove('deny'); void s.offsetWidth; s.classList.add('deny');
    snackbar('Det här facket är tomt än så länge');
    return;
  }
  if (S.d.settings.sound) SFX.select();
  open(g);
}

/* ---------- Spelet som pågår (lagret game; dess egna lager i S.gp) ---------- */
// Spelet sparas i gi.data, och cur säger vilket spel som var öppet: appen öppnar det igen vid nästa start.
// Fel i ett spel som redan körs: visa felet en gång i stället för att spelet tyst står still.
function gameError(e) {
  if (!S.game || S.game.err) return;
  S.game.err = true;
  snackbar('Fel i spelet: ' + String((e && e.message) || e).slice(0, 120), null, null, 10000);
  try { console.error(e); } catch { /* ok */ }
}
addEventListener('error', (e) => { if (S.game && S.game.inst) gameError(e.error || e.message); });   // t.ex. ett tryck i spelets rutor
function open(g) {
  if (S.game) return;
  const root = $('game');
  const api = {
    root,
    data: () => S.d[g.data || g.id],
    save: () => save(S.d),
    sound: (n) => { if (S.d.settings.sound && SFX[n]) SFX[n](); },
    soundOn: () => S.d.settings.sound,   // Ljud på/av, samma inställning som under Inställningar
    setSound: (on) => { S.d.settings.sound = !!on; save(S.d); },
    unlock,
    panel: (p) => { S.gp = p; render(); },
    panelKind: () => S.gp,
    exit: () => { S.gp = null; closeGame(); render(); },
  };
  S.d.cur = g.id; save(S.d);
  S.game = { g, inst: null };
  show('game');
  try { S.game.inst = g.start(api); } catch (e) { S.game = null; S.d.cur = null; save(S.d); show('menu'); snackbar('Spelet kunde inte starta: ' + String((e && e.message) || e).slice(0, 120), null, null, 8000); }
  render();
}
function closeGame() {
  const G = S.game; if (!G) return;
  try { if (G.inst && G.inst.stop) G.inst.stop(); } catch { /* spelet stängs ändå */ }
  S.game = null; S.gp = null; S.d.cur = null; save(S.d);
  $('game').replaceChildren();
  show('menu');
}

/* ---------- Faser: intro → titel → meny ---------- */
function show(phase) {
  S.phase = phase;
  $('title').hidden = phase !== 'title';
  $('menu').hidden = phase !== 'menu';
  $('game').hidden = phase !== 'game';
  document.body.classList.toggle('in-game', phase === 'game');
  if (phase === 'menu') menu();
}
function toMenu(fromTap) {
  if (S.phase === 'menu') return;
  if (fromTap) { unlock(); if (S.d.settings.sound) SFX.start(); }
  show('menu');
}
// Tryck under introt eller på titelskärmen startar menyn.
addEventListener('pointerdown', (e) => { if ((S.phase === 'intro' || S.phase === 'title') && !document.querySelector('dialog[open]') && !e.target.closest('.lang-dialog')) toMenu(true); });
addEventListener('keydown', (e) => {
  if (document.querySelector('dialog[open]')) return;
  if (S.phase !== 'menu') { if (e.key === 'Enter' || e.key === ' ') toMenu(true); return; }
  if (e.key === 'ArrowLeft') select(S.d.sel - 1); else if (e.key === 'ArrowRight') select(S.d.sel + 1); else if (e.key === 'Enter') play();
});

/* ---------- Svep i rutan byter fack ---------- */
let sw = null;
$('screen').addEventListener('pointerdown', (e) => { sw = { x: e.clientX, id: e.pointerId }; });
$('screen').addEventListener('pointerup', (e) => {
  if (!sw || e.pointerId !== sw.id) return;
  const dx = e.clientX - sw.x; sw = null;
  if (Math.abs(dx) > CONFIG.swipe) { unlock(); select(S.d.sel + (dx < 0 ? 1 : -1)); }
});
$('screen').addEventListener('pointercancel', () => { sw = null; });

/* ---------- Slingan (30 bilder/s, inget när appen är dold) ---------- */
let lastFrame = 0;
function frame(now) {
  requestAnimationFrame(frame);
  if (document.hidden) return;
  if (S.game) {   // spelet ritar bara när något ändras, och då i full takt
    try { if (S.game.inst) S.game.inst.draw(); } catch (e) { gameError(e); }
    return;
  }
  if (now - lastFrame < 1000 / CONFIG.fps - 2) return;
  lastFrame = now;
  const t = (now - t0) / 1000, w = bg.width, h = bg.height;
  if (S.phase === 'intro') { if (drawIntro(bctx, w, h, (now - introT0) / 1000)) show('title'); return; }
  if (S.phase === 'title') { drawTitle(bctx, w, h, (now - introT0) / 1000); return; }
  drawBg(bctx, w, h, t, colorOf(S.d.sel));
  const g = all()[S.d.sel];
  if (g && g.preview) g.preview(pctx, pv.width, pv.height, t); else drawStatic(pctx, pv.width, pv.height, t);
}
function resize() {
  const k = Math.min(2, self.devicePixelRatio || 1);
  bg.width = Math.max(1, Math.round(innerWidth * k)); bg.height = Math.max(1, Math.round(innerHeight * k));
  const r = pv.getBoundingClientRect();
  pv.width = Math.max(1, Math.round((r.width || 320) * k)); pv.height = Math.max(1, Math.round((r.height || 240) * k));
}
addEventListener('resize', () => { resize(); if (S.game && S.game.inst && S.game.inst.resize) S.game.inst.resize(); });
function look() {   // scanlines och retropixlar togs bort 0.4.0 (användaren)
  resize();
}

/* ---------- Arken ---------- */
function sheets() {
  for (const [id, key] of [['sheet', 'sheet'], ['sheet2', 'sheet2']]) {
    const d = $(id), k = S[key] && S[key].kind;
    if (k) { d.replaceChildren(el('div', { class: 'sheet-body' }, ...sheetBody(k))); if (!d.open) d.showModal(); } else if (d.open) d.close();
  }
}
for (const id of ['sheet', 'sheet2']) {
  const d = $(id);
  d.addEventListener('cancel', (ev) => { ev.preventDefault(); back(); });
  d.addEventListener('click', (ev) => { if (ev.target === d) back(); });
}
function render() {
  if (!S.game && S.phase === 'game') show('menu');
  sheets(); if (S.phase === 'menu') menu(); look(); syncHistory();
  if (S.game && S.game.inst && S.game.inst.sync) S.game.inst.sync();
}

/* ---------- Bakåt: varje lager är ett steg i historiken ---------- */
let histDepth = 0, ownNav = false;
function syncHistory() {
  if (ownNav) return;
  const d = layerDepth(S);
  if (d > histDepth) { for (let i = histDepth + 1; i <= d; i++) history.pushState({ gi: 1, depth: i }, ''); histDepth = d; }
  else if (d < histDepth) { const k = histDepth - d; histDepth = d; ownNav = true; history.go(-k); }
}
addEventListener('popstate', (e) => {
  const target = (e.state && e.state.depth) || 0;
  if (ownNav) { ownNav = false; histDepth = target; syncHistory(); return; }
  while (layerDepth(S) > target) { if (topLayer(S) === 'game') { closeGame(); continue; } if (!closeTop(S)) break; }
  histDepth = layerDepth(S);
  render();
});
function back() { const l = topLayer(S); if (!l) return; if (l === 'game') closeGame(); else closeTop(S); render(); }

/* ---------- Knappar ---------- */
const ACTS = {
  settings: () => { if (S.d.settings.sound) SFX.open(); S.sheet = { kind: 'settings' }; render(); },
  close: () => back(),
  reload: () => location.reload(),
  prev: () => { unlock(); select(S.d.sel - 1); },
  next: () => { unlock(); select(S.d.sel + 1); },
  slot: (t) => { unlock(); const i = Number(t.dataset.i); if (i === S.d.sel) play(); else select(i); },
  play: () => { unlock(); play(); },
  ...MENU_ACTS,
  ...DATA_ACTS,
};
document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-act]'); if (!t) return;
  const f = ACTS[t.dataset.act]; if (f) { e.preventDefault(); f(t, ctxApi); }
});
document.addEventListener('change', (e) => {
  const t = e.target.closest('[data-on]'); if (!t) return;
  const f = ACTS[t.dataset.on]; if (f) f(t, ctxApi);
});
const ctxApi = { render, save: () => save(S.d) };

/* ---------- Start ---------- */
function start() {
  $('version').textContent = self.APP_VERSION || '';
  look();
  history.replaceState({ gi: 1, depth: 0 }, '');
  introT0 = performance.now();
  initData({ render, persist: () => save(S.d), onImported: () => { if (S.game) { closeGame(); } render(); } });
  // Var ett spel öppet när appen stängdes: öppna det direkt igen (utan intro).
  const last = S.d.cur && all().find((g) => g && g.id === S.d.cur);
  show(last || !S.d.settings.intro ? 'menu' : 'intro');
  resize();   // rutan har fått sin storlek när menyn visas
  if (last) open(last);
  requestAnimationFrame(frame);
  setTimeout(maybeAskBackup, 5000);
  if (self.I18N && self.I18N.ask) self.I18N.ask();
  registerSW();
}
// Dold app: spara, och låt spelet pausa (t.ex. schackklockan). Efter tryck på filfältet (backup) ritas inget om.
document.addEventListener('visibilitychange', () => { if (!document.hidden) return; if (S.game && S.game.inst && S.game.inst.hide) S.game.inst.hide(); save(S.d); });
// Service workern registreras via en Trusted Types-policy som bara släpper igenom sw.js (STANDARD 3).
function registerSW() {
  if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
  let url = 'sw.js';
  if (self.trustedTypes && self.trustedTypes.createPolicy) {
    try { url = self.trustedTypes.createPolicy('gi-sw', { createScriptURL: (u) => { if (u !== 'sw.js') throw new Error('sw'); return u; } }).createScriptURL('sw.js'); } catch { /* policyn finns redan */ }
  }
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register(url, { updateViaCache: 'none' }).then((reg) => {
    document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
  }).catch(() => { /* offline fungerar ändå när filerna redan finns */ });
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController) snackbar('Ny version finns', 'Ladda om', () => { save(S.d); location.reload(); }, 0); });
}
try { start(); } catch (e) {
  $('version').textContent = self.APP_VERSION || '?';
  show('menu');
  $('info').replaceChildren(el('h2', { text: 'Något gick fel' }), el('p', { text: String((e && e.message) || e).slice(0, 200) }), btn('Ladda om', 'reload', { class: 'btn' }));
}
// testkrokar (bara läsning) för UI-testerna
self.GI = { S, slots: all };
