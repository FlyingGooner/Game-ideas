// app.js – Game ideas: introt, titelskärmen, huvudmenyn med facken, arken, Bakåt och start.
// Huvudmenyn är som en egen demoskiva: välj ett fack, se en demo i rutan och tryck Spela. Spelen finns i games/.
import { save, addResult, isWiped } from './store.js';
import { S, el, btn, snackbar, rotated } from './ui.js';
import { topLayer, layerDepth, closeTop } from './nav.js';
import { SFX, unlock, loop, music } from './sound.js';
import { slots } from './games/index.js';
import { gfx, hasWebGL2 } from './games/engine.js';
import { drawBg, drawIntro, drawTitle, drawStatic } from './render.js';
import { sheetBody, ACTS as MENU_ACTS } from './views/menu.js';
import { initData, maybeAskBackup, ACTS as DATA_ACTS } from './views/data.js';

const CONFIG = {
  // upplösning: andel av skärmens CSS-pixlar (Låg = retro som PS1; Hög = telefonens alla punkter, högst 2×)
  res: { low: 0.5, mid: 1, high: 2 },
  swipe: 40,          // px i sidled för att byta fack med ett svep
  colors: ['#36d6e7', '#ff5fa2', '#ffd23f', '#7cf29a', '#9d7bff', '#ff8a3d'],   // tomma fack får färgerna i tur och ordning
};

const $ = (id) => document.getElementById(id);
const bg = $('bg'), bctx = bg.getContext('2d'), pv = $('preview'), pctx = pv.getContext('2d'), gl = $('gl');
let t0 = performance.now(), introT0 = 0, inst = null;
const scale = () => gfx.gen === 'gen7' || gfx.gen === 'gen8' || gfx.gen === 'gen9' ? Math.min(3, self.devicePixelRatio || 1) : Math.min(CONFIG.res[S.d.settings.res] || 0.5, Math.min(2, self.devicePixelRatio || 1));   // 7:e–8:e generationen: telefonens fulla upplösning (skarpt, 0.3.12)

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
    ? el('div', {}, el('p', { class: 'genre', text: g.genre }), el('h2', { text: g.name }), el('p', { text: g.blurb }))
    : el('div', {}, el('p', { class: 'genre', text: 'Fack ' + String(i + 1).padStart(2, '0') }), el('h2', { text: 'Tomt fack' }), el('p', { text: 'Här kommer ett nytt spel.' })));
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
  S.game = { id: g.id }; startGame(g); render();
}
/* ---------- Spelet som pågår (lagret S.game) ---------- */
// Spelet får ett api: sin rot i DOM, WebGL-ytan, ljud, paus, avsluta, rekord och egna val (t.ex. svårighet).
function api(g) {
  return {
    root: $('game-root'), canvas: gl,
    sfx: (name, v) => { if (S.d.settings.sound && SFX[name]) SFX[name](v); },
    // ljud som pågår (turbin) och musiken: anropas varje bild medan de ska höras, tystnar själva annars
    loop: (name, level, pitch) => { if (S.d.settings.sound) loop(name, level, pitch); },
    music: (style) => { if (S.d.settings.sound && S.d.settings.music) music(true, style); },
    unlock, tr: (x) => (self.I18N && self.I18N.tr ? self.I18N.tr(x) : x),
    pause: () => { if (!S.sheet) { saveNow(); S.sheet = { kind: 'pause' }; render(); } },
    exit: () => { if (S.game) { S.sheet = null; S.sheet2 = null; S.game = null; render(); } },
    record: (r) => { addResult(S.d, g.id, r); save(S.d); },
    best: () => S.d.rec[g.id] || null,
    // pågående match (gi.match): sparas av spelet, rensas när den är slut eller avslutas
    saveMatch: (data) => { if (isWiped()) return; try { localStorage.setItem(MATCH, JSON.stringify({ id: g.id, data })); } catch { /* full lagring: matchen sparas inte */ } },
    loadMatch: () => { const m = savedMatch(); return m && m.id === g.id ? m.data : null; },
    clearMatch,
    opt: (k, d) => ((S.d.opt[g.id] || {})[k] ?? d),
    setOpt: (k, v) => { (S.d.opt[g.id] || (S.d.opt[g.id] = {}))[k] = v; save(S.d); },
    // Tekniklabbet: utan gräns för bilder/s under benchmark, och ny storlek när grafiknivån byts
    uncap: (on) => { uncapped = !!on; }, resize: () => resize(),
  };
}
const MATCH = 'gi.match';
function savedMatch() { try { const m = JSON.parse(localStorage.getItem(MATCH) || 'null'); return m && typeof m === 'object' && typeof m.id === 'string' ? m : null; } catch { return null; } }
function clearMatch() { try { localStorage.removeItem(MATCH); } catch { /* blockerad */ } }
function startGame(g) {
  show('game');
  try { inst = g.start(api(g)); } catch (e) { inst = null; S.game = null; show('menu'); snackbar('Spelet kunde inte starta: ' + String((e && e.message) || e).slice(0, 120), null, null, 8000); }
}
const saveNow = () => { if (inst && inst.save) inst.save(); };
function stopGame() { uncapped = false; if (inst) { try { inst.stop(); } catch { /* stängs ändå */ } inst = null; } $('game-root').replaceChildren(); show('menu'); }

/* ---------- Faser: intro → titel → meny ---------- */
function show(phase) {
  S.phase = phase;
  $('title').hidden = phase !== 'title';
  $('menu').hidden = phase !== 'menu';
  $('game').hidden = phase !== 'game';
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
  if (S.phase === 'game') return;
  if (S.phase !== 'menu') { if (e.key === 'Enter' || e.key === ' ') toMenu(true); return; }
  if (e.key === 'ArrowLeft') select(S.d.sel - 1); else if (e.key === 'ArrowRight') select(S.d.sel + 1); else if (e.key === 'Enter') play();
});

/* ---------- Svep i rutan byter fack ---------- */
let sw = null;
$('screen').addEventListener('pointerdown', (e) => { sw = { x: rotated() ? e.clientY : e.clientX, id: e.pointerId }; });
$('screen').addEventListener('pointerup', (e) => {
  if (!sw || e.pointerId !== sw.id) return;
  const dx = (rotated() ? e.clientY : e.clientX) - sw.x; sw = null;
  if (Math.abs(dx) > CONFIG.swipe) { unlock(); select(S.d.sel + (dx < 0 ? 1 : -1)); }
});
$('screen').addEventListener('pointercancel', () => { sw = null; });

/* ---------- Slingan (30, 60 eller obegränsat bilder/s enligt inställningen; inget när appen är dold) ---------- */
let lastFrame = 0, lastStep = 0; const R_SIZE = { w: 0, h: 0 };
// Mätaren (Inställningar → Visa bilder/s): bilder/s och ms per bild det senaste halva sekunden, och upplösningen som ritas.
let uncapped = false;
const meter = { el: null, n: 0, t: 0, sum: 0, prev: 0 };
function tickMeter(now, w, h) {
  if (!S.d.settings.meter) { if (meter.el) { meter.el.remove(); meter.el = null; } return; }
  if (!meter.el) { meter.el = el('div', { class: 'meter', 'data-no-tr': '', 'aria-hidden': 'true' }); document.body.append(meter.el); meter.t = now; meter.n = 0; }
  meter.n++; if (meter.prev) meter.sum += now - meter.prev; meter.prev = now;
  if (now - meter.t >= 500) { const f = meter.n * 1000 / (now - meter.t), ms = meter.sum / Math.max(1, meter.n); meter.el.textContent = `${f.toFixed(0)} fps · ${ms.toFixed(1)} ms · ${GEN_TXT[gfx.gen]} · ${w}×${h}`; meter.t = now; meter.n = 0; meter.sum = 0; }
}
const GEN_TXT = { gen5: 'gen 5', gen6: 'gen 6', gen7: 'gen 7', gen8: 'gen 8', gen9: 'mobil max' };
// Benchmark: samma demomatch (Centrum, fast frö) i 12 s per generation, obegränsat bilder/s, i hela skärmen.
// De två första sekunderna räknas inte (uppvärmning). Resultatet (snitt och sämsta 1 %) visas under Inställningar → Grafik.
const BENCH = { secs: 12, warm: 2, gens: ['gen5', 'gen6', 'gen7', 'gen8', 'gen9'] };
function benchStart() {
  const g = all().find((x) => x && x.id === 'stalfront'); if (!g) return;
  BENCH.gens = ['gen5', 'gen6', 'gen7', ...(hasWebGL2() ? ['gen8', 'gen9'] : [])];
  S.bench = { g, i: 0, t0: 0, times: [], res: [], keep: S.d.settings.gen, run: Date.now() };
  S.sheet = null; S.sheet2 = null; document.body.classList.add('bench'); benchGen(); render();
}
function benchGen() { const b = S.bench; gfx.gen = BENCH.gens[b.i]; resize(); b.t0 = 0; b.times = []; b.last = 0; }
function benchFrame(now) {
  const b = S.bench, w = bg.width, h = bg.height;
  if (!b.t0) b.t0 = now;
  const el2 = (now - b.t0) / 1000;
  if (b.last && el2 > BENCH.warm) b.times.push(now - b.last);
  b.last = now;
  try { b.g.preview(bctx, w, h, el2, { canvas: gl, bench: b.run * 10 + b.i }); } catch (err) { console.error(err); }
  bctx.fillStyle = 'rgba(0,0,0,.6)'; bctx.fillRect(0, 0, w, 22 * scale() * 2);
  bctx.fillStyle = '#36d6e7'; bctx.font = `${Math.round(12 * scale() * 2)}px ui-monospace, monospace`; bctx.fillText(`BENCHMARK ${GEN_TXT[gfx.gen]} · ${Math.max(0, Math.ceil(BENCH.secs - el2))} s · ${w}×${h}`, 8, 16 * scale() * 2);
  if (el2 < BENCH.secs) return;
  const ts = b.times.slice().sort((x, y) => x - y), avg = ts.length * 1000 / Math.max(1, ts.reduce((x, y) => x + y, 0)), p99 = ts[Math.floor(ts.length * 0.99)] || 1000;
  b.res.push({ gen: BENCH.gens[b.i], avg, low: 1000 / p99, w, h });
  if (++b.i < BENCH.gens.length) { benchGen(); return; }
  S.benchRes = { res: b.res, ua: navigator.userAgent }; S.bench = null; gfx.gen = S.d.settings.gen; document.body.classList.remove('bench');
  S.sheet = { kind: 'settings' }; render(); look();
}
function frame(now) {
  requestAnimationFrame(frame);
  if (S.bench && !document.hidden) { benchFrame(now); return; }
  if (S.bench) return;
  const fps = uncapped ? 0 : S.d.settings.fps;
  if (document.hidden || (fps && now - lastFrame < 1000 / fps - 2)) return;
  lastFrame = now;
  const t = (now - t0) / 1000, w = bg.width, h = bg.height;
  tickMeter(now, S.phase === 'game' && R_SIZE.w ? R_SIZE.w : w, S.phase === 'game' && R_SIZE.h ? R_SIZE.h : h);
  if (S.phase === 'game') {
    const dt = Math.min(0.1, (now - (lastStep || now)) / 1000); lastStep = now;
    if (!inst) return;
    const g = $('game'), r = { width: g.clientWidth, height: g.clientHeight };   // sidans mått (även när den är vriden)
    try {
      if (topLayer(S) === 'game') inst.step(dt);
      if (topLayer(S) === 'game' || !S.paintedPause) { inst.draw(r.width, r.height, t, scale()); R_SIZE.w = Math.round(r.width * scale()); R_SIZE.h = Math.round(r.height * scale()); S.paintedPause = topLayer(S) !== 'game'; }
    } catch (err) {   // fel i spelet: ta bort matchen (annars kommer den tillbaka vid varje start) och gå till menyn
      console.error(err); clearMatch(); S.sheet = null; S.sheet2 = null; S.game = null; render(); snackbar('Spelet stötte på ett fel – matchen togs bort');
    }
    return;
  }
  lastStep = 0;
  if (S.phase === 'intro') { if (drawIntro(bctx, w, h, (now - introT0) / 1000)) show('title'); return; }
  if (S.phase === 'title') { drawTitle(bctx, w, h, (now - introT0) / 1000); return; }
  drawBg(bctx, w, h, t, colorOf(S.d.sel));
  const g = all()[S.d.sel];
  // menyns lilla demo ritas högst i 7:e generationen (skuggor och SSAO syns inte i rutan och gjorde menyn trög)
  if (g && g.preview) { const keep = gfx.gen; if (keep === 'gen8' || keep === 'gen9') gfx.gen = 'gen7'; try { g.preview(pctx, pv.width, pv.height, t, { canvas: gl }); } finally { gfx.gen = keep; } } else drawStatic(pctx, pv.width, pv.height, t);
}
// Står telefonen upp (rotationslås eller en installerad app med gammal inställning) vrids sidan 90°: lägg ner telefonen.
const portrait = matchMedia('(orientation: portrait) and (pointer: coarse)');
function setRot() { document.documentElement.classList.toggle('rot', portrait.matches); }
setRot();
function resize() {
  setRot();
  const px = S.d.settings.res === 'low' && gfx.gen === 'gen5', k = scale(), rot = rotated();
  bg.width = Math.max(1, Math.round((rot ? innerHeight : innerWidth) * k)); bg.height = Math.max(1, Math.round((rot ? innerWidth : innerHeight) * k));
  const r = { width: pv.clientWidth, height: pv.clientHeight };
  pv.width = Math.max(1, Math.round((r.width || 320) * k)); pv.height = Math.max(1, Math.round((r.height || 240) * k));
  bctx.imageSmoothingEnabled = !px; pctx.imageSmoothingEnabled = !px;
}
addEventListener('resize', resize); portrait.addEventListener?.('change', resize);
// Vriden sida (html.rot): webbläsaren scrollar då längs skärmens axel, inte sidans – så ark och paneler går inte att
// scrolla med fingret. Här scrollar vi själva: fingrets rörelse i skärmens x är sidans y (med lite glid efteråt).
const scroller = { el: null, x: 0, y: 0, moved: false, v: 0, t: 0, raf: 0 };
const canScroll = (n) => { for (; n && n !== document.body; n = n.parentElement) { if (n.matches?.('input[type=range], canvas')) return null; const st = getComputedStyle(n); if (/(auto|scroll)/.test(st.overflowY) && n.scrollHeight > n.clientHeight + 1) return n; } return null; };
document.addEventListener('touchstart', (e) => {
  cancelAnimationFrame(scroller.raf); scroller.el = rotated() && e.touches.length === 1 ? canScroll(e.target) : null;
  if (scroller.el) { const t = e.touches[0]; Object.assign(scroller, { x: t.clientX, y: t.clientY, moved: false, v: 0, t: performance.now() }); }
}, { passive: true });
document.addEventListener('touchmove', (e) => {
  const sc = scroller; if (!sc.el || !rotated()) return;
  const t = e.touches[0], dx = t.clientX - sc.x, now = performance.now();
  if (!sc.moved && Math.abs(dx) < 6 && Math.abs(t.clientY - sc.y) < 6) return;
  sc.moved = true; e.preventDefault();
  sc.el.scrollTop += dx; sc.v = dx / Math.max(1, now - sc.t); sc.x = t.clientX; sc.y = t.clientY; sc.t = now;
}, { passive: false });
document.addEventListener('touchend', () => {
  const sc = scroller; if (!sc.el || !sc.moved) { sc.el = null; return; }
  const el = sc.el; let v = sc.v * 16, last = performance.now(); sc.el = null;
  const glide = (now) => { const dt = Math.min(40, now - last) / 16; last = now; el.scrollTop += v * dt; v *= Math.pow(0.94, dt); if (Math.abs(v) > 0.3) scroller.raf = requestAnimationFrame(glide); };
  scroller.raf = requestAnimationFrame(glide);
});
function look() {   // scanlines och pixlar enligt inställningarna
  document.body.classList.toggle('crt-on', S.d.settings.crt && (S.d.settings.gen === 'gen5' || S.d.settings.gen === 'gen6'));   // scanlines bara i 5:e–6:e (i HD såg de ut som ett suddigt glas)
  document.body.classList.toggle('pixel', S.d.settings.res === 'low' && S.d.settings.gen === 'gen5');
  gfx.gen = S.d.settings.gen;
  resize();
}

/* ---------- Arken ---------- */
function sheets() {
  for (const [id, key] of [['sheet', 'sheet'], ['sheet2', 'sheet2']]) {
    const d = $(id), k = S[key] && S[key].kind;
    if (k) { d.replaceChildren(el('div', { class: 'sheet-body' }, ...sheetBody(k, S[key]))); if (!d.open) d.showModal(); } else if (d.open) d.close();
  }
}
for (const id of ['sheet', 'sheet2']) {
  const d = $(id);
  d.addEventListener('cancel', (ev) => { ev.preventDefault(); back(); });
  d.addEventListener('click', (ev) => { if (ev.target === d) back(); });
}
function render() {
  if (!S.game && inst) stopGame();
  if (topLayer(S) === 'game') S.paintedPause = false;
  sheets(); if (S.phase === 'menu') menu(); look(); syncHistory();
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
  // Bakåt mitt i en match pausar i stället för att avsluta (Avsluta finns i pausrutan).
  if (topLayer(S) === 'game' && target < layerDepth(S)) { saveNow(); S.sheet = { kind: 'pause' }; histDepth = target; render(); return; }
  while (layerDepth(S) > target && closeTop(S));
  histDepth = layerDepth(S);
  render();
});
function back() { if (!topLayer(S)) return; closeTop(S); render(); }

/* ---------- Knappar ---------- */
const ACTS = {
  bench: () => benchStart(),
  settings: () => { if (S.d.settings.sound) SFX.open(); S.sheet = { kind: 'settings' }; render(); },
  close: () => back(),
  reload: () => location.reload(),
  prev: () => { unlock(); select(S.d.sel - 1); },
  next: () => { unlock(); select(S.d.sel + 1); },
  slot: (t) => { unlock(); const i = Number(t.dataset.i); if (i === S.d.sel) play(); else select(i); },
  play: () => { unlock(); play(); },
  resume: () => back(),
  quit: () => { clearMatch(); S.sheet = null; S.sheet2 = null; S.game = null; render(); },
  ...MENU_ACTS, ...DATA_ACTS,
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
  initData({ render, persist: () => save(S.d), onImported: () => { render(); } });
  look();
  history.replaceState({ gi: 1, depth: 0 }, '');
  introT0 = performance.now();
  // en sparad match: rakt in i den (pausad), annars intro eller meny
  const m = savedMatch(), g = m && all().find((x) => x && x.id === m.id);
  if (m && !g) clearMatch();
  show(g || !S.d.settings.intro ? 'menu' : 'intro');
  if (g) { S.d.sel = all().indexOf(g); S.game = { id: g.id }; startGame(g); if (inst && inst.resumed) S.sheet = { kind: 'pause', resumed: true }; else if (!inst) S.game = null; render(); }
  resize();   // rutan har fått sin storlek när menyn visas
  requestAnimationFrame(frame);
  if (self.I18N && self.I18N.ask) self.I18N.ask();
  setTimeout(maybeAskBackup, 5000);
  registerSW();
}
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) return;
  save(S.d);
  saveNow();
  if (topLayer(S) === 'game') { S.sheet = { kind: 'pause' }; render(); }   // dold mitt i en match: paus
});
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
self.GI = { S, slots: all, get game() { return inst; } };
