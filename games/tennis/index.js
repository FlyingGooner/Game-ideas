// games/tennis/index.js – Matchboll (fack 2): arkadtennis i en egen arena, sedd snett bakifrån. Spelaren springer
// själv till bollen; du väljer slaget med ett svep innan bollen kommer (se gesture() i engine.js). Mot datorn i tre
// nivåer, på hårdbana, grus eller gräs, kort match eller helt set med tiebreak. Ställningen sparas efter varje poäng
// och matchen fortsätter där du var. Lager ovanpå (ny match, meny, hjälp, paus, slut) är ett steg i Bakåt (S.gp).
import { el } from '../../ui.js';
import { World, gesture, LEVELS } from './engine.js';
import { server } from './physics.js';
import { draw, makeFx, fxEvent } from './art.js';

const SURFS = [['Hårdbana', 'hard'], ['Grus', 'clay'], ['Gräs', 'grass']];
const LENS = [['Snabb: 2 game', 2], ['Kort: 4 game', 4], ['Helt set: 6 game', 6]];
const FPS = 30;
const now = () => performance.now();

export const MATCHBOLL = {
  id: 'tennis', data: 'tennis', name: 'Matchboll', genre: 'Tennis', color: '#c8f03c',
  blurb: 'Arkadtennis med svep: uppåt för grundslag, i en båge för lobb, nedåt för slice. Tre underlag och tre nivåer mot datorn.',
  preview,
  start,
};

function start(api) {
  const D = api.data();   // { opt, stats, match, tips } i gi.data
  const root = api.root;
  let W = null, fx = makeFx(), last = 0, dirty = true, overAt = 0, asked = false, lastKind = null;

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
    W = new World({ surf: o.surf, lvl: o.lvl, len: o.len, score });
    fx = makeFx(); overAt = 0; dirty = true;
    const sname = { hard: 'HÅRDBANA', clay: 'GRUS', grass: 'GRÄS' }[o.surf] || '';
    W.say(score ? 'MATCHEN FORTSÄTTER' : sname, { dur: 1.6, color: '#c8f03c' });
    if (!score) W.say(LEVELS[o.lvl].name.toUpperCase() + ' · ' + o.len + ' GAME', { dur: 1.6, big: false, delay: 0.1 });
    D.match = { surf: o.surf, lvl: o.lvl, len: o.len, m: W.m };
    api.save();
  }
  function newMatch() { D.tips = Math.min(99, (D.tips || 0) + 1); begin(D.opt, null); }
  function finished() {
    if (!W || !D.match) return;
    const st = D.stats[W.lvl] || (D.stats[W.lvl] = [0, 0]);
    st[W.m.over === 0 ? 0 : 1]++;
    D.match = null; api.save(); overAt = now();
  }
  function events() {
    for (const e of W.events) {
      fxEvent(fx, W, e);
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
  let sw = null;
  cv.addEventListener('pointerdown', (e) => { api.unlock(); sw = { id: e.pointerId, pts: [[e.clientX, e.clientY]], t: now() }; try { cv.setPointerCapture(e.pointerId); } catch { /* ok */ } });
  cv.addEventListener('pointermove', (e) => { if (sw && e.pointerId === sw.id && sw.pts.length < 400) sw.pts.push([e.clientX, e.clientY]); });
  cv.addEventListener('pointerup', (e) => {
    if (!sw || e.pointerId !== sw.id) return;
    const s = sw; sw = null; s.pts.push([e.clientX, e.clientY]);
    if (!W || api.panelKind()) return;
    const [x0, y0] = s.pts[0], [x1, y1] = s.pts[s.pts.length - 1], dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1;
    let dev = 0; for (const [x, y] of s.pts) dev = Math.max(dev, Math.abs((x - x0) * dy - (y - y0) * dx) / L);
    W.swipe(gesture({ dx, dy, ms: now() - s.t, bend: dev / L, h: ch }));
  });
  cv.addEventListener('pointercancel', () => { sw = null; });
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
      const st = D.stats[o.lvl] || [0, 0];
      panel.replaceChildren(card(el('h2', { text: 'Ny match' }),
        seg('Underlag', 'surf', SURFS, o.surf),
        seg('Motståndare', 'lvl', LEVELS.map((l, i) => [l.name, i]), o.lvl),
        el('p', { class: 'tn-stat', text: `Mot den här nivån: ${st[0]} vinster, ${st[1]} förluster` }),
        seg('Längd', 'len', LENS, o.len),
        seg('Visa var bollen studsar', 'mark', [['Ja', 1], ['Nej', 0]], o.mark ? 1 : 0),
        el('div', { class: 'tn-row' }, running ? btn('close', 'Avbryt') : null, btn('help', 'Så spelar du'), btn('go', 'Starta', 'hi'))));
    } else if (k === 'more') {
      panel.replaceChildren(card(el('h2', { text: 'Meny' }),
        item('new', 'Ny match'), item('help', 'Så spelar du'),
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
          li('Kraft', 'Perfekta slag fyller mätaren. När den är full blir nästa svep uppåt ett kraftslag.')),
        el('p', { class: 'muted', text: 'Med tangentbord: pil upp grundslag, pil ner slice, Q lobb, E stoppboll, mellanslag säkert slag; håll vänster eller höger för riktning.' }),
        el('div', { class: 'tn-row' }, btn('close', 'Stäng', 'hi'))));
    } else if (k === 'pause') {
      panel.replaceChildren(card(el('h2', { text: 'Paus' }),
        W ? el('p', { class: 'tn-big', 'data-no-tr': '', text: W.m.g[0] + '–' + W.m.g[1] }) : null,
        el('p', { class: 'muted', text: W ? (W.m.tb ? 'Tiebreak' : 'Game') + ' · ' + LEVELS[W.lvl].name : '' }),
        el('div', { class: 'tn-row' }, btn('exit', 'Till menyn'), btn('close', 'Fortsätt', 'hi'))));
    } else if (k === 'quit') {
      panel.replaceChildren(card(el('h2', { text: 'Ge upp matchen?' }), el('p', { class: 'muted', text: 'Datorn vinner matchen.' }),
        el('div', { class: 'tn-row' }, btn('close', 'Avbryt'), btn('quit', 'Ge upp', 'hi'))));
    } else if (k === 'end') {
      const won = W && W.m.over === 0, st = W ? W.stats : { aces: 0, perfect: 0, rally: 0 };
      panel.replaceChildren(card(el('p', { class: 'tn-trophy', 'aria-hidden': 'true', text: won ? '🏆' : '🎾' }),
        el('h2', { class: 'tn-big', text: won ? 'Du vann matchen!' : 'Datorn vann matchen' }),
        W ? el('p', { class: 'tn-big', 'data-no-tr': '', text: W.m.g[0] + '–' + W.m.g[1] }) : null,
        el('p', { class: 'muted', text: `Ess: ${st.aces} · Perfekta slag: ${st.perfect} · Längsta bollduell: ${st.rally} slag` }),
        el('div', { class: 'tn-row' }, btn('exit', 'Till menyn'), btn('new', 'Ny match', 'hi'))));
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
    else if (a === 'opt') { const k = b.dataset.k, v = b.dataset.v; D.opt[k] = k === 'surf' ? v : k === 'mark' ? v === '1' : Number(v); api.save(); sync(); }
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
      if (W && !gp) { W.update(dt); events(); dirty = true; }
      if (overAt && t - overAt > 2600 && !gp) { overAt = 0; api.panel({ kind: 'end' }); }
      if (!dirty) return;
      dirty = false;
      if (!W) { ctx.fillStyle = '#05061a'; ctx.fillRect(0, 0, cw, ch); if (demoW) draw(ctx, cw, ch, demoW, demoFx, { top: 60, bottom: 40, preview: true }); return; }
      const fs = Math.round(Math.max(12, Math.min(cw * 0.038, 17)));
      draw(ctx, cw, ch, W, fx, { top: 54 + fs * 3.2, bottom: 64, mark: D.opt.mark, tip: tip() });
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
  draw(ctx, w, h, demoW, demoFx, { preview: true });
}
