// games/frispark/index.js – Skruvskott (fack 3): frisparkar som arkad, sedda bakom bollen. Svep uppåt mot målet:
// riktningen väljer var bollen ska, längre svep = högre, snabbare svep = hårdare, ett böjt svep ger skruv runt muren.
// Arkad (10 frisparkar, poäng och bonusar) eller Mål i rad (tills du missar), tre nivåer på målvakt och mur.
// Omgången sparas efter varje skott och fortsätter med en paus. Lager ovanpå (ny omgång, meny, hjälp, paus, slut) = S.gp.
import { el } from '../../ui.js';
import { World, gesture, LEVELS, KICKS } from './engine.js';
import { draw, makeFx, fxEvent, aimX } from './art.js';
import { gl3d } from './gl3d.js';

const MODES = [['Arkad: 10 frisparkar', 'arcade'], ['Mål i rad', 'streak']];
const FPS = 60;   // som Matchboll: 60 bilder/s
const now = () => performance.now();

export const SKRUVSKOTT = {
  id: 'frispark', data: 'frispark', name: 'Skruvskott', genre: 'Frisparkar', color: '#ffb020',
  blurb: 'Frisparkar som arkad: svep mot målet, böj svepet för skruv runt muren och sätt den i krysset.',
  preview,
  start,
};

function start(api) {
  const D = api.data();   // { opt, best, stats, run, tips } i gi.data
  const root = api.root;
  let W = null, fx = makeFx(), last = 0, freeze = 0, dirty = true, overAt = 0, asked = false, lastKind = null, cam = null, result = null;

  const cv = el('canvas', { class: 'tn-cv', 'aria-label': 'Frisparken. Svep mot målet för att skjuta.' });
  const ctx = cv.getContext('2d');
  const panel = el('div', { class: 'tn-panel fk', hidden: true });
  root.replaceChildren(el('div', { class: 'tn fk' }, cv,
    el('button', { type: 'button', class: 'tn-icon tn-exit', 'data-fk': 'exit', 'aria-label': 'Till menyn' }, '‹'),
    el('button', { type: 'button', class: 'tn-icon tn-more', 'data-fk': 'more', 'aria-label': 'Meny' }, '⋯')), panel);
  let cw = 0, ch = 0;
  function resize() {
    const r = cv.getBoundingClientRect(), dpr = Math.min(2, self.devicePixelRatio || 1);
    cw = Math.max(1, Math.round(r.width)); ch = Math.max(1, Math.round(r.height));
    cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); dirty = true;
  }

  /* --- Omgången --- */
  const bestOf = (mode, lvl) => (D.best[mode] || [0, 0, 0])[lvl] || 0;
  function begin(o) {
    W = new World(o); fx = makeFx(); overAt = 0; dirty = true; result = null;
    if (o.n) W.say('OMGÅNGEN FORTSÄTTER', { dur: 1.5, color: '#ffb020', y: 0.24 });
    saveRun();
  }
  function saveRun() { if (W && !W.over) D.run = { mode: W.mode, lvl: W.lvl, seed: W.seed, n: W.n, score: W.score, combo: W.combo, goals: W.goals, boards: W.boards }; api.save(); }
  function newRun() { D.tips = Math.min(99, (D.tips || 0) + 1); D.stats.runs++; begin({ mode: D.opt.mode, lvl: D.opt.lvl, seed: (Math.random() * 1e9) | 0 }); }
  function finished() {
    if (!W) return;
    const val = W.mode === 'arcade' ? W.score : W.goals, arr = D.best[W.mode], rec = val > (arr[W.lvl] || 0);
    if (rec) arr[W.lvl] = val;
    result = { mode: W.mode, val, rec, goals: W.goals, kicks: W.stats.kicks, top: W.stats.top };
    D.run = null; api.save(); overAt = now();
  }
  function events() {
    for (const e of W.events) {
      fxEvent(fx, W, e);
      if (e.k === 'kick') {
        api.sound('kick');
        if (D.opt.vib && navigator.vibrate) try { navigator.vibrate(e.pw > 0.8 ? [16, 30, 16] : 14); } catch { /* ok */ }
        if (e.pw > 0.8) freeze = now() + 60;
      } else if (e.k === 'post') api.sound('post');
      else if (e.k === 'net') api.sound('netSwish');
      else if (e.k === 'save' || e.k === 'wall') api.sound('block');
      else if (e.k === 'bounce') api.sound('thud');
      else if (e.k === 'board') api.sound('shatter');
      else if (e.k === 'result') {
        D.stats.kicks++; if (e.kind === 'goal') D.stats.goals++;
        api.sound(e.kind === 'goal' ? 'cheer' : 'groan');
        if (W.mode === 'arcade' ? W.n + 1 < KICKS : e.kind === 'goal') D.run = { mode: W.mode, lvl: W.lvl, seed: W.seed, n: W.n + 1, score: W.score, combo: W.combo, goals: W.goals, boards: W.boards || 15 };
        else D.run = null;
        api.save();
      } else if (e.k === 'over') { api.sound('whistle'); finished(); }
    }
    W.events.length = 0;
  }
  function tip() {
    if (!W || W.phase !== 'aim' || (D.tips || 0) > 3) return null;
    if (W.n === 0) return 'Svep uppåt mot målet – längre svep går högre';
    if (W.n === 1) return 'Snabbare svep går hårdare men mindre exakt';
    if (W.n === 2) return 'Böj svepet för skruv runt muren';
    return null;
  }

  /* --- Svep --- */
  let sw = null, trail = null, live = null;
  const at = (e) => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top, e.timeStamp || now()]; };
  function readSwipe(pts) {
    const [x0, y0, t0] = pts[0], [x1, y1, t1] = pts[pts.length - 1], dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1;
    let dev = 0, sd = 0;
    for (const [x, y] of pts) { const d = ((x - x0) * -dy + (y - y0) * dx) / L; if (Math.abs(d) > dev) { dev = Math.abs(d); sd = d * Math.sign(-dy || 1); } }
    let vmax = 0;
    for (let i = pts.length - 1, j = i; i > 0 && t1 - pts[i][2] < 140; i--) {
      while (j > 0 && pts[i][2] - pts[j][2] < 24) j--;
      const dt = pts[i][2] - pts[j][2]; if (dt >= 24) vmax = Math.max(vmax, Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1]) / dt);
    }
    return gesture({ dx, dy, ms: Math.max(1, t1 - t0), side: sd / L, h: ch, vmax: vmax || undefined }, (a, b) => (cam && W ? aimX(cam, W, a, b) : 0));
  }
  const label = (g) => Math.round(g.speed * 3.6) + ' km/h' + (g.curl > 1 ? ' · ' + 'SKRUV' + ' →' : g.curl < -1 ? ' · ← ' + 'SKRUV' : '');
  cv.addEventListener('pointerdown', (e) => {
    api.unlock(); if (sw) return;
    sw = { id: e.pointerId, pts: [at(e)] }; trail = { pts: sw.pts, live: true };
    try { cv.setPointerCapture(e.pointerId); } catch { /* ok */ }
  });
  cv.addEventListener('pointermove', (e) => {
    if (!sw || e.pointerId !== sw.id || sw.pts.length > 400) return;
    for (const c of (e.getCoalescedEvents ? e.getCoalescedEvents() : null) || [e]) sw.pts.push(at(c));
    const g = readSwipe(sw.pts); live = g.ok ? g : null; trail.label = live ? label(live) : null;
  });
  cv.addEventListener('pointerup', (e) => {
    if (!sw || e.pointerId !== sw.id) return;
    const s = sw; sw = null; s.pts.push(at(e)); live = null;
    if (!W || api.panelKind()) { trail = null; return; }
    const g = readSwipe(s.pts);
    trail = { pts: s.pts, live: false, label: g.ok ? label(g) : null, end: now() };
    if (g.ok) W.swipe(g);
  });
  cv.addEventListener('pointercancel', () => { sw = null; trail = null; live = null; });
  function onKey(e) {   // tangentbord: pilar väljer hörn, mellanslag skjuter
    if (!W || api.panelKind() || document.querySelector('dialog[open]') || e.type !== 'keydown' || e.repeat) return;
    const k = e.key, map = { ArrowUp: [0, 2.1], ArrowLeft: [-2.9, 1.9], ArrowRight: [2.9, 1.9], ArrowDown: [0, 0.4], ' ': [-W.k.x * 4.5, 2.0] }[k];
    if (!map) return;
    e.preventDefault(); api.unlock();
    W.swipe({ ok: true, tx: map[0], ty: map[1], pw: 0.5, speed: 25, curl: -Math.sign(map[0]) * 4 });
  }
  addEventListener('keydown', onKey);

  /* --- Lager --- */
  const btn = (a, text, cls = '') => el('button', { type: 'button', class: 'tn-btn ' + cls, 'data-fk': a, text });
  const item = (a, text, cls = '') => el('button', { type: 'button', class: 'tn-item ' + cls, 'data-fk': a, text });
  function sync() {
    const gp = api.panelKind(); panel.hidden = !gp;
    if (!gp) { panel.replaceChildren(); return; }
    const k = gp.kind, card = (...c) => el('div', { class: 'tn-card' }, ...c), o = D.opt, running = W && !W.over;
    if (k === 'setup') {
      const seg = (lab, key, list, cur) => el('div', { class: 'tn-field' }, el('p', { class: 'tn-label', text: lab }),
        el('div', { class: 'tn-seg' }, ...list.map(([t, v]) => el('button', { type: 'button', class: 'tn-chip' + (cur === v ? ' on' : ''), 'data-fk': 'opt', 'data-k': key, 'data-v': String(v), text: t }))));
      const b = bestOf(o.mode, o.lvl);
      panel.replaceChildren(card(el('h2', { text: 'Ny omgång' }),
        seg('Läge', 'mode', MODES, o.mode),
        el('p', { class: 'muted', text: o.mode === 'arcade' ? 'Tio frisparkar som blir svårare och längre bort. Mål i rad ger dubbla och tredubbla poäng.' : 'Skjut tills du missar. Hur många mål i rad klarar du?' }),
        seg('Målvakt och mur', 'lvl', LEVELS.map((l, i) => [l.name, i]), o.lvl),
        el('p', { class: 'tn-stat', text: o.mode === 'arcade' ? `Rekord: ${b} poäng` : `Rekord: ${b} mål i rad` }),
        seg('Visa siktet medan du sveper', 'guide', [['Ja', 1], ['Nej', 0]], o.guide ? 1 : 0),
        navigator.vibrate ? seg('Vibration vid skott', 'vib', [['Ja', 1], ['Nej', 0]], o.vib ? 1 : 0) : null,
        el('div', { class: 'tn-row' }, running ? btn('close', 'Avbryt') : null, btn('help', 'Så spelar du'), btn('go', 'Starta', 'hi'))));
    } else if (k === 'more') {
      panel.replaceChildren(card(el('h2', { text: 'Meny' }),
        item('new', 'Ny omgång'), item('help', 'Så spelar du'),
        running ? item('quitq', 'Avsluta omgången', 'danger') : null,
        item('exit', 'Till menyn'),
        el('div', { class: 'tn-row' }, btn('close', 'Stäng'))));
    } else if (k === 'help') {
      const li = (a, b) => el('li', {}, el('b', { text: a }), el('span', { text: b }));
      panel.replaceChildren(card(el('h2', { text: 'Så spelar du' }),
        el('p', { class: 'muted', text: 'Du står bakom bollen. Svep uppåt var som helst på skärmen – bollen går dit svepet pekar.' }),
        el('ul', { class: 'tn-list' },
          li('Riktning', 'Svep mot den del av målet du vill träffa.'),
          li('Höjd', 'Ett längre svep går högre. Ett kort svep blir ett lågt skott.'),
          li('Kraft', 'Ett snabbare svep går hårdare, men blir mindre exakt.'),
          li('Skruv', 'Böj svepet. Bollen går ut åt det håll svepet buktar och skruvar tillbaka – runt muren.'),
          li('Muren och målvakten', 'Muren hoppar när du skjuter, så ett lågt skott kan gå under. Målvakten har svårt för skruv och hårda skott i hörnen.'),
          li('Måltavlor', 'Fyra tavlor sitter i målets hörn. Träffa en så går den sönder: 200 poäng uppe i krysset, 150 nere. Alla fyra i samma omgång ger +500 och nya tavlor.'),
          li('Poäng', 'Mål 100. Krysset +100, under muren +100, skruv +50, över 100 km/h +50, stolpe in +50. Mål i rad ger ×2 och ×3.')),
        el('p', { class: 'muted', text: 'Med tangentbord: pilarna väljer hörn, mellanslag skjuter mot den sida målvakten lämnar.' }),
        el('div', { class: 'tn-row' }, btn('close', 'Stäng', 'hi'))));
    } else if (k === 'pause') {
      panel.replaceChildren(card(el('h2', { text: 'Paus' }),
        W ? el('p', { class: 'tn-big', 'data-no-tr': '', text: W.mode === 'arcade' ? String(W.score) : String(W.goals) }) : null,
        el('p', { class: 'muted', text: W ? (W.mode === 'arcade' ? `Frispark ${Math.min(W.n + 1, KICKS)} av ${KICKS}` : `${W.goals} mål i rad`) + ' · ' + LEVELS[W.lvl].name : '' }),
        el('div', { class: 'tn-row' }, btn('exit', 'Till menyn'), btn('close', 'Fortsätt', 'hi'))));
    } else if (k === 'quit') {
      panel.replaceChildren(card(el('h2', { text: 'Avsluta omgången?' }), el('p', { class: 'muted', text: 'Poängen räknas inte.' }),
        el('div', { class: 'tn-row' }, btn('close', 'Avbryt'), btn('quit', 'Avsluta', 'hi'))));
    } else if (k === 'end') {
      const r = result || { mode: 'arcade', val: 0, goals: 0, kicks: 0, top: 0 };
      panel.replaceChildren(card(el('p', { class: 'tn-trophy', 'aria-hidden': 'true', text: r.rec ? '🏆' : '⚽' }),
        el('h2', { class: 'tn-big', text: r.rec ? 'Nytt rekord!' : r.mode === 'arcade' ? 'Slutpoäng' : 'Mål i rad' }),
        el('p', { class: 'tn-big', 'data-no-tr': '', text: String(r.val) }),
        el('p', { class: 'muted', text: r.mode === 'arcade' ? `Mål: ${r.goals} av ${r.kicks} · Bästa skott: ${r.top} poäng` : `Rekord: ${bestOf(r.mode, W ? W.lvl : 0)} mål i rad` }),
        el('div', { class: 'tn-row' }, btn('exit', 'Till menyn'), btn('again', 'Spela igen', 'hi'))));
    }
  }
  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-fk]'); if (!b || !root.contains(b)) return;
    const a = b.dataset.fk; api.unlock();
    if (a === 'exit') api.exit();
    else if (a === 'more') api.panel({ kind: 'more' });
    else if (a === 'close') api.panel(null);
    else if (a === 'help') { if (api.panelKind()) api.panel(null); setTimeout(() => api.panel({ kind: 'help' }), 0); }
    else if (a === 'new') { if (api.panelKind()) api.panel(null); setTimeout(() => api.panel({ kind: 'setup' }), 0); }
    else if (a === 'opt') { const k = b.dataset.k, v = b.dataset.v; D.opt[k] = k === 'mode' ? v : k === 'guide' || k === 'vib' ? v === '1' : Number(v); api.save(); sync(); }
    else if (a === 'go' || a === 'again') { newRun(); api.panel(null); }
    else if (a === 'quitq') { api.panel(null); setTimeout(() => api.panel({ kind: 'quit' }), 0); }
    else if (a === 'quit') { api.panel(null); D.run = null; api.save(); W = null; setTimeout(() => api.panel({ kind: 'setup' }), 0); }
  });

  if (D.run) { begin(D.run); setTimeout(() => api.panel({ kind: 'pause' }), 0); }
  else setTimeout(() => api.panel({ kind: 'setup' }), 0);
  requestAnimationFrame(resize);

  return {
    draw() {
      const t = now();
      if (t - last < 1000 / FPS - 2) return;
      const dt = last ? Math.min(0.1, (t - last) / 1000) : 0; last = t;
      if (!cw) resize();
      const gp = api.panelKind(), k = gp ? gp.kind : null;
      if (k !== lastKind) { lastKind = k; dirty = true; }
      if (W && !gp && t >= freeze) { W.update(dt); events(); }
      if (W && !gp) dirty = true;
      if (overAt && t - overAt > 1800 && !gp) { overAt = 0; api.panel({ kind: 'end' }); }
      if (!dirty) return;
      dirty = false;
      if (!W) { ctx.fillStyle = '#05061a'; ctx.fillRect(0, 0, cw, ch); if (demoW) draw(ctx, cw, ch, demoW, demoFx, { gl: gl3d(), preview: true, bottom: 40 }); return; }
      if (trail && !trail.live && t - trail.end > 450) trail = null;
      cam = draw(ctx, cw, ch, W, fx, { gl: gl3d(), top: 60, bottom: 24, tip: tip(), best: bestOf(W.mode, W.lvl), aim: D.opt.guide && live ? live : null, swipe: trail && { ...trail, age: trail.live ? 0 : (t - trail.end) / 450 } });
    },
    sync() { if (!W && api.panelKind()) asked = true; if (!W && asked && !api.panelKind()) { api.exit(); return; } sync(); dirty = true; },
    hide() { if (W && !W.over && !api.panelKind()) api.panel({ kind: 'pause' }); api.save(); },
    resize() { resize(); },
    stop() { removeEventListener('keydown', onKey); },
  };
}

/* ---------- Demon i menyn: datorn skjuter frisparkar ---------- */
let demoW = null, demoFx = makeFx(), demoT = 0;
function preview(ctx, w, h, t) {
  if (!demoW || demoW.over) { demoW = new World({ auto: true, lvl: 1, mode: 'arcade' }); demoFx = makeFx(); }
  const dt = demoT ? Math.min(0.1, Math.max(0, t - demoT)) : 0; demoT = t;
  demoW.update(dt);
  for (const e of demoW.events) fxEvent(demoFx, demoW, e);
  demoW.events.length = 0;
  draw(ctx, w, h, demoW, demoFx, { gl: gl3d(), preview: true });
}
