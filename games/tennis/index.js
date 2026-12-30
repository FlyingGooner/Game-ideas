// games/tennis/index.js – Matchboll (fack 2): arkadtennis i en egen arena, sedd snett bakifrån. Spelaren springer
// själv till bollen; du väljer slaget med ett svep innan bollen kommer (se gesture() i engine.js). Mot datorn i tre
// nivåer, på hårdbana, grus eller gräs, kort match eller helt set med tiebreak. Ställningen sparas efter varje poäng
// och matchen fortsätter där du var. Lager ovanpå (ny match, meny, hjälp, paus, slut) är ett steg i Bakåt (S.gp).
import { el } from '../../ui.js';
import { World, gesture, LEVELS, SHOT_NAMES, RIVALS, STYLES } from './engine.js';
import { server } from './physics.js';
import { draw, makeFx, fxEvent } from './art.js';
import { gl3d } from './gl3d.js';

const SURFS = [['Hårdbana', 'hard'], ['Grus', 'clay'], ['Gräs', 'grass']];
const SURF_NAME = { hard: 'Hårdbana', clay: 'Grus', grass: 'Gräs' };
const MODES = [['Fri match', 'free'], ['Turnering', 'tour']];
const LENS = [['Snabb: 2 game', 2], ['Kort: 4 game', 4], ['Helt set: 6 game', 6]];
const FPS = 60;   // Matchboll: låst på 60 bilder/s (användaren 2026-12-29); resten av appen 30
const now = () => performance.now();

export const MATCHBOLL = {
  id: 'tennis', data: 'tennis', name: 'Matchboll', genre: 'Tennis', color: '#c8f03c',
  blurb: 'Arkadtennis med svep: uppåt för grundslag, i en båge för lobb, nedåt för slice. Tre underlag och tre nivåer mot datorn.',
  preview,
  start,
};

function start(api) {
  const D = api.data();   // { opt, stats, match, tips, tour } i gi.data
  if (!D.tour) D.tour = { r: 0, best: 0, cups: 0 };
  const root = api.root;
  let W = null, fx = makeFx(), last = 0, freeze = 0, dirty = true, overAt = 0, asked = false, lastKind = null;

  /* --- DOM --- */
  const cv = el('canvas', { class: 'tn-cv', 'aria-label': 'Tennisbanan. Svep för att slå.' });
  const ctx = cv.getContext('2d');
  const panel = el('div', { class: 'tn-panel', hidden: true });
  root.replaceChildren(el('div', { class: 'tn' }, cv,
    el('button', { type: 'button', class: 'tn-icon tn-exit', 'data-tn': 'exit', 'aria-label': 'Till menyn' }, '‹'),
    el('button', { type: 'button', class: 'tn-icon tn-more', 'data-tn': 'more', 'aria-label': 'Meny' }, '⋯')), panel);
  let cw = 0, ch = 0;
  function resize() {
    const r = cv.getBoundingClientRect(), dpr = Math.min(2, self.devicePixelRatio || 1);
    cw = Math.max(1, Math.round(r.width)); ch = Math.max(1, Math.round(r.height));
    cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); dirty = true;
  }

  /* --- Matchen --- */
  function begin(o, score) {
    const R = o.rival >= 0 ? RIVALS[o.rival] : null;
    W = new World({ surf: o.surf, lvl: o.lvl, len: o.len, score, style: R ? R.style : 'base', name: R ? R.name : 'DATORN', look: R ? R.look : null });
    fx = makeFx(); overAt = 0; dirty = true;
    const sname = { hard: 'HÅRDBANA', clay: 'GRUS', grass: 'GRÄS' }[o.surf] || '';
    if (score) W.say('MATCHEN FORTSÄTTER', { dur: 1.6, color: '#c8f03c' });
    else if (R) { W.say(R.round.toUpperCase(), { dur: 1.8, color: '#ffd23f' }); W.say('MOT ' + R.name, { dur: 1.7, big: false, delay: 0.1 }); }
    else { W.say(sname, { dur: 1.6, color: '#c8f03c' }); W.say(LEVELS[o.lvl].name.toUpperCase() + ' · ' + o.len + ' GAME', { dur: 1.6, big: false, delay: 0.1 }); }
    D.match = { surf: o.surf, lvl: o.lvl, len: o.len, m: W.m, rival: R ? o.rival : -1 };
    api.save();
  }
  function newMatch() {
    D.tips = Math.min(99, (D.tips || 0) + 1);
    if (D.opt.mode === 'tour') { const r = D.tour.r, R = RIVALS[r]; begin({ surf: R.surf, lvl: R.lvl, len: D.opt.len, rival: r }, null); }
    else begin({ ...D.opt, rival: -1 }, null);
  }
  let result = null;   // hur matchen slutade, för slutrutan: { won, rival, cup, out }
  function finished() {
    if (!W || !D.match) return;
    const won = W.m.over === 0, rival = D.match.rival;
    const st = D.stats[W.lvl] || (D.stats[W.lvl] = [0, 0]);
    st[won ? 0 : 1]++;
    result = { won, rival, cup: false };
    if (rival >= 0) {
      if (won && rival === 3) { D.tour.cups++; D.tour.best = 4; D.tour.r = 0; result.cup = true; }
      else if (won) { D.tour.r = rival + 1; D.tour.best = Math.max(D.tour.best, rival + 1); }
      else D.tour.r = 0;
    }
    D.match = null; api.save(); overAt = now();
  }
  function events() {
    for (const e of W.events) {
      fxEvent(fx, W, e);
      if (e.k === 'hit' && e.who === 0) {
        if (D.opt.vib && navigator.vibrate) try { navigator.vibrate(e.kind === 'power' || e.max ? [18, 40, 18] : e.perfect ? 22 : 10); } catch { /* ok */ }
        freeze = now() + (e.kind === 'power' || e.max ? 90 : e.perfect ? 55 : 0);   // träffstopp: ett ögonblick stilla
      }
      if (e.k === 'hit') api.sound(e.kind === 'power' || e.max ? 'smash' : e.power > 0.75 ? 'hitHard' : 'hit');
      else if (e.k === 'toss') api.sound('toss');
      else if (e.k === 'bounce') { api.sound(W.surf === 'clay' ? 'bounceSoft' : 'bounce'); }
      else if (e.k === 'net') api.sound('netHit');
      else if (e.k === 'fault') api.sound('fault');
      else if (e.k === 'point') { if (D.match) { D.match.m = W.m; api.save(); } api.sound(e.res === 'match' ? 'end' : e.w === 0 ? 'cheer' : 'groan'); }
      else if (e.k === 'over') finished();
    }
    W.events.length = 0;
  }
  function tip() {
    if (!W || (D.tips || 0) > 3 || W.m.over >= 0) return null;
    if (server(W.m) === 0 && W.phase === 'serve') return 'Tryck för att kasta upp bollen, svep uppåt för att serva';
    if (server(W.m) === 0 && W.phase === 'toss') return 'Svep uppåt när bollen är högst upp!';
    if (W.phase === 'rally' && W.ball.by === 1 && !W.queued && (D.tips || 0) <= 1) return 'Svep innan bollen kommer – snett för riktning';
    return null;
  }

  /* --- Svep och tangenter --- */
  // Svepet läses medan fingret rör sig: spåret ritas, slaget och siktet visas direkt, och kommer bollen innan
  // fingret släpper används svepet som det är (W.holding). Kraften tas ur snärten i slutet av svepet.
  let sw = null, trail = null;
  const at = (e) => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top, e.timeStamp || now()]; };
  function readSwipe(pts) {
    const [x0, y0, t0] = pts[0], [x1, y1, t1] = pts[pts.length - 1], dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1;
    let dev = 0, sd = 0;   // största avvikelse, och den med tecken: + = bågen buktar åt höger på skärmen
    for (const [x, y] of pts) { const d = ((x - x0) * -dy + (y - y0) * dx) / L; if (Math.abs(d) > dev) { dev = Math.abs(d); sd = d * Math.sign(-dy || 1); } }
    let vmax = 0;
    for (let i = pts.length - 1, j = i; i > 0 && t1 - pts[i][2] < 140; i--) {   // fart över minst 24 ms, de sista 140 ms
      while (j > 0 && pts[i][2] - pts[j][2] < 24) j--;
      const dt = pts[i][2] - pts[j][2]; if (dt >= 24) vmax = Math.max(vmax, Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1]) / dt);
    }
    return gesture({ dx, dy, ms: Math.max(1, t1 - t0), bend: dev / L, side: sd / L, h: ch, vmax: vmax || undefined });
  }
  const label = (g) => SHOT_NAMES[g.kind === 'top' && W && W.meter >= 1 ? 'power' : g.kind];
  cv.addEventListener('pointerdown', (e) => {
    api.unlock(); if (sw) return;
    sw = { id: e.pointerId, pts: [at(e)] }; trail = { pts: sw.pts, live: true, g: null };
    try { cv.setPointerCapture(e.pointerId); } catch { /* ok */ }
  });
  cv.addEventListener('pointermove', (e) => {
    if (!sw || e.pointerId !== sw.id || sw.pts.length > 400) return;
    for (const c of (e.getCoalescedEvents ? e.getCoalescedEvents() : null) || [e]) sw.pts.push(at(c));
    const g = readSwipe(sw.pts); trail.g = g.len >= 14 ? g : null; trail.name = trail.g ? label(g) : null;
    if (W && !api.panelKind() && g.len >= 30) W.holding(g);
  });
  cv.addEventListener('pointerup', (e) => {
    if (!sw || e.pointerId !== sw.id) return;
    const s = sw; sw = null; s.pts.push(at(e));
    if (!W || api.panelKind()) { trail = null; if (W) W.release(); return; }
    const g = readSwipe(s.pts);
    trail = { pts: s.pts, live: false, g, name: label(g), end: now() };
    W.swipe(g);
  });
  cv.addEventListener('pointercancel', () => { sw = null; trail = null; if (W) W.release(); });
  const keyAim = { l: 0, r: 0 };
  function onKey(e) {
    if (!W || api.panelKind() || document.querySelector('dialog[open]')) return;
    const k = e.key.toLowerCase(), down = e.type === 'keydown';
    if (k === 'arrowleft' || k === 'a') { keyAim.l = down ? 1 : 0; return; }
    if (k === 'arrowright' || k === 'd') { keyAim.r = down ? 1 : 0; return; }
    if (!down || e.repeat) return;
    const aim = (keyAim.r - keyAim.l) * 0.8, kind = { arrowup: 'top', w: 'top', arrowdown: 'slice', s: 'slice', q: 'lob', e: 'drop', ' ': 'tap', enter: 'tap' }[k];
    if (!kind) return;
    e.preventDefault(); api.unlock();
    W.swipe({ kind, aim: kind === 'tap' ? 0 : aim, pw: 0.7 });
  }
  addEventListener('keydown', onKey); addEventListener('keyup', onKey);

  /* --- Lager (paneler) --- */
  const btn = (a, text, cls = '') => el('button', { type: 'button', class: 'tn-btn ' + cls, 'data-tn': a, text });
  const item = (a, text, cls = '') => el('button', { type: 'button', class: 'tn-item ' + cls, 'data-tn': a, text });
  function sync() {
    const gp = api.panelKind(); panel.hidden = !gp;
    if (!gp) { panel.replaceChildren(); return; }
    const k = gp.kind, card = (...c) => el('div', { class: 'tn-card' }, ...c), o = D.opt, running = W && W.m.over < 0;
    if (k === 'setup') {
      const seg = (label, key, list, cur) => el('div', { class: 'tn-field' }, el('p', { class: 'tn-label', text: label }),
        el('div', { class: 'tn-seg' }, ...list.map(([t, v]) => el('button', { type: 'button', class: 'tn-chip' + (cur === v ? ' on' : ''), 'data-tn': 'opt', 'data-k': key, 'data-v': String(v), text: t }))));
      const st = D.stats[o.lvl] || [0, 0], tour = o.mode === 'tour';
      const dot = (c) => { const d = el('span', { class: 'tn-dot', 'aria-hidden': 'true' }); d.style.background = c; return d; };
      const ladder = () => el('ol', { class: 'tn-ladder' }, ...RIVALS.map((R, i) => el('li', { class: i < D.tour.r ? 'done' : i === D.tour.r ? 'next' : '' },
        dot(R.look.shirt),
        el('span', { class: 'tn-who' }, el('b', { 'data-no-tr': '', text: R.name }), el('small', { text: STYLES[R.style].name + ' · ' + SURF_NAME[R.surf] + ' · ' + LEVELS[R.lvl].name })),
        el('span', { class: 'tn-rnd', text: i < D.tour.r ? '✓' : R.round }))));
      panel.replaceChildren(card(el('h2', { text: 'Ny match' }),
        seg('Läge', 'mode', MODES, o.mode),
        ...(tour ? [
          el('p', { class: 'muted', text: 'Fyra motståndare i rad, var och en med egen spelstil. Förlorar du börjar turneringen om.' }),
          ladder(),
          D.tour.cups ? el('p', { class: 'tn-stat', text: `Vunna turneringar: ${D.tour.cups}` }) : null,
        ] : [
          seg('Underlag', 'surf', SURFS, o.surf),
          seg('Motståndare', 'lvl', LEVELS.map((l, i) => [l.name, i]), o.lvl),
          el('p', { class: 'tn-stat', text: `Mot den här nivån: ${st[0]} vinster, ${st[1]} förluster` }),
        ]),
        seg('Längd', 'len', LENS, o.len),
        seg('Visa var bollen studsar', 'mark', [['Ja', 1], ['Nej', 0]], o.mark ? 1 : 0),
        seg('Ljud', 'sound', [['På', 1], ['Av', 0]], api.soundOn() ? 1 : 0),
        navigator.vibrate ? seg('Vibration vid träff', 'vib', [['Ja', 1], ['Nej', 0]], o.vib ? 1 : 0) : null,
        el('div', { class: 'tn-row' }, running ? btn('close', 'Avbryt') : null, btn('help', 'Så spelar du'), btn('go', tour ? 'Spela ' + RIVALS[D.tour.r].round.toLowerCase() : 'Starta', 'hi'))));
    } else if (k === 'more') {
      panel.replaceChildren(card(el('h2', { text: 'Meny' }),
        item('new', 'Ny match'), item('sound', api.soundOn() ? 'Stäng av ljudet' : 'Sätt på ljudet'), item('help', 'Så spelar du'),
        running ? item('quitq', 'Ge upp matchen', 'danger') : null,
        item('exit', 'Till menyn'),
        el('div', { class: 'tn-row' }, btn('close', 'Stäng'))));
    } else if (k === 'help') {
      const li = (a, b) => el('li', {}, el('b', { text: a }), el('span', { text: b }));
      panel.replaceChildren(card(el('h2', { text: 'Så spelar du' }),
        el('p', { class: 'muted', text: 'Din spelare springer själv till bollen. Du väljer slaget med ett svep var som helst på skärmen – helst när bollen passerar nätet på väg mot dig. Rätt tajming och bra plats ger ett bättre slag.' }),
        el('ul', { class: 'tn-list' },
          li('Svep uppåt', 'Grundslag med överskruv. Snett åt vänster eller höger styr riktningen, ett snabbt och långt svep slår hårdare och djupare.'),
          li('Svep uppåt i en båge', 'Lobb – högt över en motståndare vid nätet.'),
          li('Svep nedåt', 'Slice med underskruv: lägre och långsammare.'),
          li('Kort svep nedåt', 'Stoppboll precis över nätet.'),
          li('Tryck', 'Ett säkert slag mot mitten.'),
          li('Serve', 'Tryck för att kasta upp bollen och svep uppåt när den är högst upp. Snett svep väljer hörn i rutan.'),
          li('Kraft', 'Perfekta slag fyller mätaren. När den är full blir nästa svep uppåt ett kraftslag.'),
          li('Turnering', 'Fyra motståndare i rad med egen spelstil. Vinn alla fyra för att ta pokalen.')),
        el('p', { class: 'muted', text: 'Med tangentbord: pil upp grundslag, pil ner slice, Q lobb, E stoppboll, mellanslag säkert slag; håll vänster eller höger för riktning.' }),
        el('div', { class: 'tn-row' }, btn('close', 'Stäng', 'hi'))));
    } else if (k === 'pause') {
      panel.replaceChildren(card(el('h2', { text: 'Paus' }),
        W ? el('p', { class: 'tn-big', 'data-no-tr': '', text: W.m.g[0] + '–' + W.m.g[1] }) : null,
        el('p', { class: 'muted', text: W ? (W.m.tb ? 'Tiebreak' : 'Game') + ' · ' + (D.match && D.match.rival >= 0 ? RIVALS[D.match.rival].round + ' mot ' + W.name : LEVELS[W.lvl].name) : '' }),
        el('div', { class: 'tn-row' }, btn('sound', api.soundOn() ? 'Ljud av' : 'Ljud på'), btn('exit', 'Till menyn'), btn('close', 'Fortsätt', 'hi'))));
    } else if (k === 'quit') {
      panel.replaceChildren(card(el('h2', { text: 'Ge upp matchen?' }), el('p', { class: 'muted', text: W && W.name !== 'DATORN' ? 'Du förlorar matchen och turneringen börjar om.' : 'Datorn vinner matchen.' }),
        el('div', { class: 'tn-row' }, btn('close', 'Avbryt'), btn('quit', 'Ge upp', 'hi'))));
    } else if (k === 'end') {
      const won = W && W.m.over === 0, st = W ? W.stats : { aces: 0, perfect: 0, rally: 0 }, res = result || {}, R = res.rival >= 0 ? RIVALS[res.rival] : null;
      const title = res.cup ? 'Du vann turneringen!' : won ? 'Du vann matchen!' : R ? 'Utslagen i ' + R.round.toLowerCase() : 'Datorn vann matchen';
      const next = R && won && !res.cup ? RIVALS[res.rival + 1] : null;
      panel.replaceChildren(card(el('p', { class: 'tn-trophy', 'aria-hidden': 'true', text: res.cup ? '🏆' : won ? '🥇' : '🎾' }),
        el('h2', { class: 'tn-big', text: title }),
        W ? el('p', { class: 'tn-big', 'data-no-tr': '', text: W.m.g[0] + '–' + W.m.g[1] }) : null,
        el('p', { class: 'muted', text: `Ess: ${st.aces} · Perfekta slag: ${st.perfect} · Längsta bollduell: ${st.rally} slag` }),
        next ? el('p', { class: 'muted', text: next.round + ': ' + next.name + ', ' + STYLES[next.style].name.toLowerCase() + ' på ' + SURF_NAME[next.surf].toLowerCase() }) : null,
        el('div', { class: 'tn-row' }, btn('exit', 'Till menyn'), next ? btn('go', 'Nästa match', 'hi') : btn('new', R ? 'Ny turnering' : 'Ny match', 'hi'))));
    }
  }
  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-tn]'); if (!b || !root.contains(b)) return;
    const a = b.dataset.tn; api.unlock();
    if (a === 'exit') api.exit();
    else if (a === 'more') api.panel({ kind: 'more' });
    else if (a === 'close') api.panel(null);
    else if (a === 'help') { if (api.panelKind()) api.panel(null); setTimeout(() => api.panel({ kind: 'help' }), 0); }
    else if (a === 'new') { if (api.panelKind()) api.panel(null); setTimeout(() => api.panel({ kind: 'setup' }), 0); }
    else if (a === 'sound') { api.setSound(!api.soundOn()); sync(); }
    else if (a === 'opt' && b.dataset.k === 'sound') { api.setSound(b.dataset.v === '1'); sync(); }
    else if (a === 'opt') { const k = b.dataset.k, v = b.dataset.v; D.opt[k] = k === 'surf' || k === 'mode' ? v : k === 'mark' || k === 'vib' ? v === '1' : Number(v); api.save(); sync(); }
    else if (a === 'go') { newMatch(); api.panel(null); }
    else if (a === 'quitq') { api.panel(null); setTimeout(() => api.panel({ kind: 'quit' }), 0); }
    else if (a === 'quit') { api.panel(null); if (W && W.m.over < 0) { W.m.over = 1; W.phase = 'over'; finished(); api.panel({ kind: 'end' }); } }
  });

  /* --- Start: fortsätt den sparade matchen (med paus), annars välj en ny --- */
  if (D.match) { begin(D.match, D.match.m); setTimeout(() => api.panel({ kind: 'pause' }), 0); }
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
      if (overAt && t - overAt > 2600 && !gp) { overAt = 0; api.panel({ kind: 'end' }); }
      if (!dirty) return;
      dirty = false;
      if (!W) { ctx.fillStyle = '#05061a'; ctx.fillRect(0, 0, cw, ch); if (demoW) draw(ctx, cw, ch, demoW, demoFx, { gl: gl3d(), top: 60, bottom: 40, preview: true }); return; }
      const fs = Math.round(Math.max(12, Math.min(cw * 0.038, 17)));
      if (trail && !trail.live && t - trail.end > 450) trail = null;
      draw(ctx, cw, ch, W, fx, { gl: gl3d(), top: 54 + fs * 3.2, bottom: 64, names: ['DU', W.name], mark: D.opt.mark, tip: tip(), swipe: trail && { ...trail, age: trail.live ? 0 : (t - trail.end) / 450 } });
    },
    sync() { if (!W && api.panelKind()) asked = true; if (!W && asked && !api.panelKind()) { api.exit(); return; } sync(); dirty = true; },
    hide() { if (W && W.m.over < 0 && !api.panelKind()) api.panel({ kind: 'pause' }); if (W && D.match) D.match.m = W.m; api.save(); },
    resize() { resize(); },
    stop() { removeEventListener('keydown', onKey); removeEventListener('keyup', onKey); },
  };
}

/* ---------- Demon i menyn: datorn mot sig själv, underlaget byts varje match ---------- */
let demoW = null, demoFx = makeFx(), demoT = 0, demoN = 0;
function preview(ctx, w, h, t) {
  if (!demoW || demoW.phase === 'over') { demoW = new World({ auto: true, surf: ['hard', 'clay', 'grass'][demoN++ % 3], lvl: 1, len: 1 }); demoFx = makeFx(); }
  const dt = demoT ? Math.min(0.1, Math.max(0, t - demoT)) : 0; demoT = t;
  demoW.update(dt);
  for (const e of demoW.events) fxEvent(demoFx, demoW, e);
  demoW.events.length = 0;
  draw(ctx, w, h, demoW, demoFx, { gl: gl3d(), preview: true });
}
