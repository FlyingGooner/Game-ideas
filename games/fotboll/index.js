// games/fotboll/index.js – Ytterfot (fack 3): frisparkar mot mur och försvar (0.8.0), byggt som Matchboll. Tio
// frisparkar i en serie. Svep mot målet = skott (längre = högre, snabbare = hårdare, böjt = skruv), svep mot en
// skott mot mål (bara skott sedan 0.8.4). Siktet visar bollens bana medan du sveper.
// Lager ovanpå = S.gp.
import { el } from '../../ui.js';
import { LEVELS } from './engine.js';
import { FreeKick, TRIES } from './frispark.js';
import { draw, makeFx, fxEvent, ground, P } from './art.js';
import { gl3d } from './gl3d.js';

const FPS = 60;   // som Matchboll
const now = () => performance.now();
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export const YTTERFOT = {
  id: 'fotboll', data: 'fotboll', name: 'Ytterfot', genre: 'Frisparkar', color: '#3ddc84',
  blurb: 'Frisparkar mot mur och målvakt: skruva runt muren, lyft över den och krossa tavlorna i kryssen.',
  preview,
  start,
};

function start(api) {
  const D = api.data();   // { opt: { lvl, vib }, fk: { '0': [serier, rekord] … }, tips }
  const root = api.root;
  let W = null, fx = makeFx(), last = 0, murT = 0, hitStop = 0, rec = [], goalT = 0, prevState = null, replay = null, dirty = true, overAt = 0, asked = false, lastKind = null, cam = null, result = null;

  const cv = el('canvas', { class: 'tn-cv', 'aria-label': 'Fotbollsplanen. Svep mot målet för att skjuta.' });
  const ctx = cv.getContext('2d');
  const panel = el('div', { class: 'tn-panel fb', hidden: true });
  root.replaceChildren(el('div', { class: 'tn fb' }, cv,
    el('button', { type: 'button', class: 'tn-icon tn-exit', 'data-fb': 'exit', 'aria-label': 'Till menyn' }, '‹'),
    el('button', { type: 'button', class: 'tn-icon tn-more', 'data-fb': 'more', 'aria-label': 'Meny' }, '⋯'),
    el('button', { type: 'button', class: 'tn-icon fb-curl l', 'data-fb': 'curl', 'data-v': '1', 'aria-label': 'Skruv åt vänster', hidden: true }, '↶'),
    el('button', { type: 'button', class: 'tn-icon fb-curl r', 'data-fb': 'curl', 'data-v': '-1', 'aria-label': 'Skruv åt höger', hidden: true }, '↷')), panel);
  const curlBtns = [...root.querySelectorAll('.fb-curl')];
  // 3D-ytan läggs direkt i spelet under 2D-lagret (texter, siktet, poängen): ingen kopiering per bild, så att 60 bilder/s
  // håller på telefonen. Menyns demo kopierar fortfarande bilden (den ritas bara när inget spel är öppet).
  const glc = () => { const g = gl3d(); if (g && g.canvas && g.canvas.parentNode !== cv.parentNode) { g.canvas.className = 'tn-gl'; cv.parentNode.insertBefore(g.canvas, cv); } return g; };
  const GL_DPR = Math.min(1.6, self.devicePixelRatio || 1);   // 3D-ytans upplösning (2D-lagret ritas skarpt i full upplösning)
  let cw = 0, ch = 0;
  function resize() {
    const r = cv.getBoundingClientRect(), dpr = Math.min(2, self.devicePixelRatio || 1);
    cw = Math.max(1, Math.round(r.width)); ch = Math.max(1, Math.round(r.height));
    cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); dirty = true;
  }

  /* --- Matchen --- */
  function begin() {
    D.tips = Math.min(99, (D.tips || 0) + 1); api.save();
    W = new FreeKick({ lvl: D.opt.lvl }); fx = makeFx(); overAt = 0; dirty = true; result = null; rec = []; replay = null; prevState = null;
  }
  function finished() {
    const st = D.fk[W.lvl] || (D.fk[W.lvl] = [0, 0]), rec = W.points > st[1];
    st[0]++; if (rec) st[1] = W.points; api.save();
    result = { pts: W.points, goals: W.goals, direct: W.directs, corners: W.corners, rec, best: st[1] };
    overAt = now();
  }
  // Olika vibrationer (användaren: "olika vibrationer vid mål, stolpe ribba eller om man träffar tavlan"):
  // mål = tre jublande stötar, stolpe = en hård duns, ribba = två korta, tavlan = ett sprakande krasch och sedan målet.
  const BUZZ = { goal: [60, 50, 60, 50, 160], post: [90], bar: [35, 45, 35], target: [12, 18, 12, 18, 12, 18, 12, 60, 60, 50, 60, 50, 160] };
  function buzz(k) { if (D.opt.vib && navigator.vibrate) try { navigator.vibrate(BUZZ[k]); } catch { /* ok */ } }
  function events() {
    for (const e of W.events) {
      fxEvent(fx, W, e);
      if (e.k === 'kick') {
        api.sound(e.kind === 'shot' ? 'kick' : 'pass');
        if (e.team === 0 && e.kind === 'shot' && e.pw > 0.45) hitStop = now() + 40 + e.pw * 50;   // träffstopp: ett ögonblick stilla vid hårda skott
        if (e.team === 0 && D.opt.vib && navigator.vibrate) try { navigator.vibrate(e.kind === 'shot' ? [8, 20, 22] : 10); } catch { /* ok */ }
      }
      else if (e.k === 'control') { if (W.owner && W.owner.t === 0) api.sound('touch'); }
      else if (e.k === 'post') { api.sound('post'); api.sound('groan'); buzz(e.bar ? 'bar' : 'post'); }
      else if (e.k === 'target') { api.sound('shatter'); hitStop = now() + 90; }
      else if (e.k === 'near') api.sound('groan');
      else if (e.k === 'goal') { goalT = W.t; api.sound('netSwish'); api.sound(e.team === 0 ? 'cheer' : 'groan'); if (e.team === 0) buzz(e.target ? 'target' : 'goal'); }
      else if (e.k === 'save' || e.k === 'block' || e.k === 'tackle') { api.sound('block'); if (e.k === 'tackle' && e.team === 0) { hitStop = now() + 60; if (D.opt.vib && navigator.vibrate) try { navigator.vibrate(25); } catch { /* ok */ } } }
      else if (e.k === 'bounce' || e.k === 'catch' || e.k === 'slide') api.sound('thud');
      else if (e.k === 'whistle') api.sound('whistle');
      else if (e.k === 'over') finished();
    }
    W.events.length = 0;
  }
  function tip() {
    if (!W || (D.tips || 0) > 3 || W.tryN > 2) return null;
    if (W.state === 'kickoff') return W.tryN === 0 ? 'Svep mot målet – pilarna längst ned ger skruv runt muren' : W.tryN === 1 ? 'Längre svep går högre – över muren' : 'Sikta på tavlorna i kryssen – de ger 2 extra poäng';
    if (W.owner && W.owner.t === 0) return 'Svep mot målet för att skjuta';
    return null;
  }

  /* --- Svep --- */
  let sw = null, trail = null, live = null;
  // Skruvknapparna (användaren: "två små runda pil knappar där man ändrar vinkel istället så kan man svepa överallt"):
  // före skottet, längst ned till vänster och höger. Varje tryck = ett steg skruv åt det hållet (−3…3); pilen åt vänster
  // = bollen svänger åt vänster. En böj i svepet lägger till. Nollställs vid nästa frispark.
  let spin = { x: 0, key: null };
  const spinOn = () => W && W.fk && W.state === 'kickoff' && !W.auto && !api.panelKind();
  const at = (e) => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top, e.timeStamp || now()]; };
  function readSwipe(pts) {
    const [x0, y0, t0] = pts[0], [x1, y1, t1] = pts[pts.length - 1], dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1;
    if (L < 24 || !W || !cam) return null;
    let sd = 0;
    for (const [x, y] of pts) { const d = ((x - x0) * -dy + (y - y0) * dx) / L; if (Math.abs(d) > Math.abs(sd)) sd = d; }
    let vmax = 0;
    for (let i = pts.length - 1, j = i; i > 0 && t1 - pts[i][2] < 140; i--) {
      while (j > 0 && pts[i][2] - pts[j][2] < 24) j--;
      const dt = pts[i][2] - pts[j][2]; if (dt >= 24) vmax = Math.max(vmax, Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1]) / dt);
    }
    const v = vmax || L / Math.max(1, t1 - t0), pw = clamp((v * 1000 / ch - 1.1) / 3.4, 0, 1), s = sd / L;
    const bend = Math.abs(s) < 0.02 ? 0 : clamp((s - Math.sign(s) * 0.02) / 0.1, -1, 1);   // 0.8.5: en tydlig båge (12 % av svepet) = full skruv (förut 23 %)
    const side = clamp(bend * (spin.x ? 0.5 : 1) + spin.x, -1, 1);   // skruvrutan först, en böj i svepet lägger till
    // riktningen på planen: från bollen på skärmen i svepets riktning
    const b = P(cam, W.ball.x, 0, W.ball.z), g0 = ground(cam, b[0], b[1]), g1 = ground(cam, b[0] + dx, b[1] + dy);
    const ox = g1[0] - g0[0], oz = g1[1] - g0[1], ol = Math.hypot(ox, oz) || 1;
    return { dir: [ox / ol, oz / ol], len: L / ch, pw, side };
  }
  // Snärtet i slutet av ett styrdrag: de sista 160 ms, om de går fort nog.
  function flick(pts) {
    const tEnd = pts[pts.length - 1][2]; let i = pts.length - 1;
    while (i > 0 && tEnd - pts[i - 1][2] < 160) i--;
    const seg = pts.slice(i); if (seg.length < 3) return null;
    const a = seg[0], b = seg[seg.length - 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (L < 40 || L / Math.max(1, b[2] - a[2]) < 0.7) return null;
    const g = readSwipe(seg); if (g) g.n = seg.length; return g;
  }
  // Håll fingret stilla en kort stund = styrspak: spelaren springer dit du drar.
  function steerTick(t) {
    if (!sw || !W || !cam || api.panelKind()) return;
    const [x0, y0] = sw.pts[0], [x1, y1] = sw.pts[sw.pts.length - 1];
    if (!sw.steer) {
      const mine = W.state === 'play' && ((W.owner && W.owner.t === 0) || (W.owner && W.owner.t === 1));
      if (mine && t - sw.t0 > 200 && sw.pts.every((q) => Math.hypot(q[0] - x0, q[1] - y0) < 22)) { sw.steer = { x: x1, y: y1 }; trail = null; live = null; api.sound('touch'); }
      return;
    }
    const dx = x1 - sw.steer.x, dy = y1 - sw.steer.y, L = Math.hypot(dx, dy);
    if (L < 10) return;
    const b = P(cam, W.ball.x, 0, W.ball.z), g0 = ground(cam, b[0], b[1]), g1 = ground(cam, b[0] + dx / L * 60, b[1] + dy / L * 60);
    W.userSteer(g1[0] - g0[0], g1[1] - g0[1], (L - 10) / 70);
  }
  const label = (pl, g) => !pl ? (W && (W.state !== 'play' || W.fk || (W.owner && W.owner.t === 0) || (W.pass && W.pass.from.t === 0)) ? null : W && W.pass && W.pass.from.t === 1 ? 'BRYT' : 'TACKLA') : pl.kind === 'shot' ? (pl.ahead ? 'DIREKTSKOTT ' : 'SKOTT ') + Math.round(pl.speed * 3.6) + ' km/h' + ({ knuckle: ' · FLADDER', curl: ' · SKRUV', dip: ' · DYK', float: ' · LYFT' }[pl.spin] || '') : pl.ahead ? 'DIREKTPASS' : pl.kind === 'loft' ? (g.side ? 'LYFT MED SKRUV' : 'LYFT') : 'PASS';
  cv.addEventListener('pointerdown', (e) => {
    api.unlock(); if (replay) { replay = null; return; }   // tryck hoppar över reprisen
    if (sw) return;
    const q0 = at(e);
    sw = { id: e.pointerId, pts: [q0], t0: now(), steer: null }; trail = { pts: sw.pts, live: true };
    try { cv.setPointerCapture(e.pointerId); } catch { /* ok */ }
  });
  cv.addEventListener('pointermove', (e) => {
    if (!sw || e.pointerId !== sw.id || sw.pts.length > 400) return;
    for (const c of (e.getCoalescedEvents ? e.getCoalescedEvents() : null) || [e]) sw.pts.push(at(c));
    if (sw.steer) { const f = flick(sw.pts); live = f && W ? W.planUser(f) : null; trail = null; return; }
    const g = readSwipe(sw.pts), pl = g && W ? W.planUser(g) : null;
    live = pl; trail.label = g ? label(pl, g) : null; trail.pw = g && pl ? g.pw : null; trail.side = g && pl ? g.side : 0;
  });
  cv.addEventListener('pointerup', (e) => {
    if (!sw || e.pointerId !== sw.id) return;
    const s = sw; sw = null; s.pts.push(at(e)); live = null;
    if (!W || api.panelKind()) { trail = null; return; }
    if (s.steer) {   // styrspaken: ett snärt på slutet passar eller skjuter
      const f = flick(s.pts); trail = null;
      if (f) { trail = { pts: s.pts.slice(-f.n), live: false, label: label(W.planUser(f), f), end: now() }; W.userAct(f); }
      return;
    }
    const g = readSwipe(s.pts);
    trail = { pts: s.pts, live: false, label: g ? label(W.planUser(g), g) : null, pw: g ? g.pw : null, end: now() };
    if (g) W.userAct(g);
    else if (s.pts.length < 30 && cam) {   // tryck: passa till den du trycker på, eller byt försvarare
      const [x, y] = s.pts[0], q = ground(cam, x, y);
      if (q && W.userTap(q[0], q[1]) === 'pick') api.sound('thud');
    }
  });
  cv.addEventListener('pointercancel', () => { sw = null; trail = null; live = null; });
  function onKey(e) {   // tangentbord: S eller mellanslag skjuter
    if (!W || api.panelKind() || document.querySelector('dialog[open]') || e.type !== 'keydown' || e.repeat) return;
    const k = e.key.toLowerCase(); if (k !== ' ' && k !== 's') return;
    e.preventDefault(); api.unlock();
    const o = W.owner;
    if (o && o.t === 0) {
      if (k === 's' || k === ' ') { const dx = -o.x, dz = -52.5 - o.z, l = Math.hypot(dx, dz); W.userAct({ dir: [dx / l, dz / l], len: 0.25, pw: 0.6, side: 0 }); }
      else { const T = W.bestPass(o); if (T) { const dx = T.x - o.x, dz = T.z - o.z, l = Math.hypot(dx, dz); W.userAct({ dir: [dx / l, dz / l], len: (l - 8) / 70, pw: 0.4, side: 0 }); } }
    } else W.userAct({ dir: [0, -1], len: 0.2, pw: 0.5, side: 0 });
  }
  addEventListener('keydown', onKey);

  /* --- Lager --- */
  const btn = (a, text, cls = '') => el('button', { type: 'button', class: 'tn-btn ' + cls, 'data-fb': a, text });
  const item = (a, text, cls = '') => el('button', { type: 'button', class: 'tn-item ' + cls, 'data-fb': a, text });
  function sync() {
    const gp = api.panelKind(); panel.hidden = !gp;
    if (!gp) { panel.replaceChildren(); return; }
    const k = gp.kind, card = (...c) => el('div', { class: 'tn-card' }, ...c), o = D.opt, running = W && !W.over;
    if (k === 'setup') {
      const seg = (lab, key, list, cur) => el('div', { class: 'tn-field' }, el('p', { class: 'tn-label', text: lab }),
        el('div', { class: 'tn-seg' }, ...list.map(([t, v]) => el('button', { type: 'button', class: 'tn-chip' + (cur === v ? ' on' : ''), 'data-fb': 'opt', 'data-k': key, 'data-v': String(v), text: t }))));
      const st = D.fk[o.lvl] || [0, 0];
      panel.replaceChildren(card(el('h2', { text: 'Frisparkar' }),
        el('p', { class: 'muted', text: `${TRIES} frisparkar runt straffområdet. Mål ger 3 poäng, i krysset 1 extra och genom en tavla 2 extra.` }),
        seg('Motståndare', 'lvl', LEVELS.map((l, i) => [l.name, i]), o.lvl),
        el('p', { class: 'tn-stat', text: `Rekord ${st[1]} poäng · ${st[0]} serier` }),
        seg('Ljud', 'sound', [['På', 1], ['Av', 0]], api.soundOn() ? 1 : 0),
        navigator.vibrate ? seg('Vibration', 'vib', [['Ja', 1], ['Nej', 0]], o.vib ? 1 : 0) : null,
        el('div', { class: 'tn-row' }, running ? btn('close', 'Avbryt') : null, btn('help', 'Så spelar du'), btn('go', 'Starta', 'hi'))));
    } else if (k === 'more') {
      panel.replaceChildren(card(el('h2', { text: 'Meny' }),
        item('new', 'Ny serie'), item('sound', api.soundOn() ? 'Stäng av ljudet' : 'Sätt på ljudet'), item('help', 'Så spelar du'),
        running ? item('quitq', 'Avsluta serien', 'danger') : null,
        item('exit', 'Till menyn'),
        el('div', { class: 'tn-row' }, btn('close', 'Stäng'))));
    } else if (k === 'help') {
      const li = (a, b) => el('li', {}, el('b', { text: a }), el('span', { text: b }));
      panel.replaceChildren(card(el('h2', { text: 'Så spelar du' }),
        el('p', { class: 'muted', text: `Du spelar i rött och tar ${TRIES} frisparkar från olika platser. Datorn ställer upp en mur och en målvakt. Svep mot målet för att skjuta – ett skott per frispark.` }),
        el('ul', { class: 'tn-list' },
          li('Skjut', 'Svep mot målet. Längre svep går högre, snabbare svep hårdare men mindre exakt. Ringen visar ungefär var bollen tar.'),
          li('Skruv', 'Tryck på pilknapparna längst ned före skottet: varje tryck ger mer skruv åt det hållet (tre steg). Bollen svänger runt muren eller bort från målvakten. En böj i svepet lägger till.'),
          li('Muren', 'Muren hoppar när du skjuter. Ett hårt skott rakt på den fastnar; lyft bollen över med ett mjukare, längre svep eller skruva runt.'),
          li('Tavlorna', 'I kryssen hänger två tavlor. Skjuter du genom en går den sönder och du får 2 extra poäng. De sitter uppe igen till nästa frispark.'),
          li('Poäng', 'Mål ger 3 poäng, i krysset 1 extra och genom en tavla 2 extra. Rekordet sparas per nivå.'),
          li('Siktet', 'Medan du sveper visar prickar vart bollen tar vägen, som i Matchboll.')),
        el('p', { class: 'muted', text: 'Med tangentbord: S eller mellanslag skjuter.' }),
        el('div', { class: 'tn-row' }, btn('close', 'Stäng', 'hi'))));
    } else if (k === 'pause') {
      panel.replaceChildren(card(el('h2', { text: 'Paus' }),
        W ? el('p', { class: 'tn-big', text: `${W.points} poäng` }) : null,
        el('p', { class: 'muted', text: W ? `Frispark ${W.tryN + 1} av ${TRIES} · ${LEVELS[W.lvl].name}` : '' }),
        el('div', { class: 'tn-row' }, btn('sound', api.soundOn() ? 'Ljud av' : 'Ljud på'), btn('exit', 'Till menyn'), btn('close', 'Fortsätt', 'hi'))));
    } else if (k === 'quit') {
      panel.replaceChildren(card(el('h2', { text: 'Avsluta serien?' }), el('p', { class: 'muted', text: 'Serien räknas inte.' }),
        el('div', { class: 'tn-row' }, btn('close', 'Avbryt'), btn('quit', 'Avsluta', 'hi'))));
    } else if (k === 'end') {
      const r = result || { pts: 0, goals: 0, direct: 0, corners: 0, rec: false, best: 0 };
      panel.replaceChildren(card(el('p', { class: 'tn-trophy', 'aria-hidden': 'true', text: r.rec ? '🏆' : '⚽' }),
        el('h2', { class: 'tn-big', text: r.rec ? 'Nytt rekord!' : 'Serien är slut' }),
        el('p', { class: 'tn-big', text: `${r.pts} poäng` }),
        el('p', { class: 'muted', text: `Mål ${r.goals} av ${TRIES} · Direkt ${r.direct} · I krysset ${r.corners}` }),
        r.rec ? null : el('p', { class: 'muted', text: `Rekord ${r.best} poäng` }),
        el('div', { class: 'tn-row' }, btn('exit', 'Till menyn'), btn('again', 'En gång till', 'hi'))));
    }
  }
  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-fb]'); if (!b || !root.contains(b)) return;
    const a = b.dataset.fb; api.unlock();
    if (a === 'exit') api.exit();
    else if (a === 'more') api.panel({ kind: 'more' });
    else if (a === 'close') api.panel(null);
    else if (a === 'help') { if (api.panelKind()) api.panel(null); setTimeout(() => api.panel({ kind: 'help' }), 0); }
    else if (a === 'new') { if (api.panelKind()) api.panel(null); setTimeout(() => api.panel({ kind: 'setup' }), 0); }
    else if (a === 'curl') { if (spinOn()) { spin.x = clamp(Math.round(spin.x * 3) + Number(b.dataset.v), -3, 3) / 3; api.sound('touch'); dirty = true; } }
    else if (a === 'sound') { api.setSound(!api.soundOn()); sync(); }
    else if (a === 'opt' && b.dataset.k === 'sound') { api.setSound(b.dataset.v === '1'); sync(); }
    else if (a === 'opt') { const k = b.dataset.k, v = b.dataset.v; D.opt[k] = k === 'vib' ? v === '1' : Number(v); api.save(); sync(); }
    else if (a === 'go' || a === 'again') { begin(); api.panel(null); }
    else if (a === 'quitq') { api.panel(null); setTimeout(() => api.panel({ kind: 'quit' }), 0); }
    else if (a === 'quit') { api.panel(null); W = null; setTimeout(() => api.panel({ kind: 'setup' }), 0); }
  });

  setTimeout(() => api.panel({ kind: 'setup' }), 0);
  requestAnimationFrame(resize);

  return {
    draw() {
      const t = now();
      if (t - last < 1000 / FPS - 2) return;
      const dt = last ? Math.min(0.1, (t - last) / 1000) : 0; last = t;
      if (!cw) resize();
      const gp = api.panelKind(), k = gp ? gp.kind : null;
      if (k !== lastKind) { lastKind = k; dirty = true; }
      if (replay && !gp) {   // reprisen av målet, i slow motion
        const rt = replay.s0 + (t - replay.t0) / 1000 * 0.55, sn = replay.snaps, i = sn.findIndex((q) => q.t >= rt);
        if (i < 0) replay = null;
        else {
          const q = sn[i], R = replay.R;
          Object.assign(R, { t: q.t, ball: q.ball, netAt: q.netAt, players: q.pl, shotBy: q.shotBy, cheer: q.cheer, _poses: q.poses, net: W.net ? { end: W.net.end, active: true, surfs: W.net.surfs.map((s, k) => ({ nu: s.nu, p: q.net ? q.net[k] : s.p0 })) } : null });
          ctx.fillStyle = '#05061a'; ctx.fillRect(0, 0, cw, ch);
          cam = draw(ctx, cw, ch, R, replay.fx, { gl: glc(), layer: true, dpr: GL_DPR, top: 60, bottom: 24, tip: 'Tryck för att hoppa över' });
          return;
        }
      }
      if (W && spin.key !== W.tryN + ':' + W.stT && W.state === 'kickoff') spin = { x: 0, key: W.tryN + ':' + W.stT };
      { const on = !!spinOn(); for (const c of curlBtns) if (c.hidden === on) c.hidden = !on; }
      steerTick(t);
      if (W && !gp && W.state !== prevState) {   // efter målet: visa reprisen innan avsparken
        if (prevState === 'goal' && W.state === 'kickoff' && rec.length > 30) {
          const snaps = rec.filter((q) => q.t > goalT - 2.6 && q.t < goalT + 0.9);
          const R = Object.create(W); Object.assign(R, { auto: true, owner: null, pass: null, state: 'replay', runs: [null, null], _cam: null, _tr: [], poses() { return this._poses; },
            texts: [{ text: 'REPRIS', t0: -1e9, dur: 2e9, y: 0.2, color: '#ffffff' }] });
          if (snaps.length > 20) replay = { snaps, s0: snaps[0].t, t0: t, R, fx: makeFx() };
          rec = [];
        }
        prevState = W.state;
      }
      if (W && !gp && !replay && (W.state === 'play' || W.state === 'goal')) {   // spela in de senaste sekunderna för reprisen
        const b = W.ball; rec.push({ t: W.t, poses: W.poses(), ball: { x: b.x, y: b.y, z: b.z, vx: b.vx, vy: b.vy, vz: b.vz, rot: b.rot }, pl: W.players.map((p) => ({ t: p.t, x: p.x, z: p.z })), netAt: W.netAt, shotBy: W.shotBy, cheer: W.cheer, net: W.net && W.net.active ? W.net.surfs.map((s) => s.p.slice()) : null });
        while (rec.length && rec[0].t < W.t - 4.5) rec.shift();
      }
      if (replay) { dirty = true; }
      else if (W && !gp && t < hitStop) dirty = true;
      else if (W && !gp) { W.update(dt); events(); dirty = true; }   // alltid i verklig fart, som Matchboll (användaren 2026-12-30: "samma fart på bollen som i tennis appen")
      if (W && !gp && W.state === 'play' && t - murT > 2300) {   // publikens sorl, starkare när du närmar dig målet
        murT = t; api.sound(W.ball.z < -30 && W.last === 0 ? 'murmur2' : 'murmur');
      }
      if (overAt && t - overAt > 2600 && !gp) { overAt = 0; api.panel({ kind: 'end' }); }
      if (!dirty) return;
      dirty = false;
      if (!W) { ctx.fillStyle = '#05061a'; ctx.fillRect(0, 0, cw, ch); if (demoW) draw(ctx, cw, ch, demoW, demoFx, { gl: glc(), layer: true, dpr: GL_DPR, preview: true }); return; }
      if (trail && !trail.live && t - trail.end > 450) trail = null;
      cam = draw(ctx, cw, ch, W, fx, { gl: glc(), layer: true, dpr: GL_DPR, top: 60, bottom: 24, tip: tip(), guide: W.state === 'kickoff' && !sw && !W.auto && W.t - W.stT > 1.4 ? t / 1000 : null, spin: spinOn() ? spin.x : null, plan: live, stick: sw && sw.steer ? { x: sw.steer.x, y: sw.steer.y, px: sw.pts[sw.pts.length - 1][0], py: sw.pts[sw.pts.length - 1][1] } : null, swipe: trail && { ...trail, age: trail.live ? 0 : (t - trail.end) / 450 } });
    },
    sync() { if (!W && api.panelKind()) asked = true; if (!W && asked && !api.panelKind()) { api.exit(); return; } sync(); dirty = true; },
    hide() { if (W && !W.over && !api.panelKind()) api.panel({ kind: 'pause' }); api.save(); },
    resize() { resize(); },
    stop() { removeEventListener('keydown', onKey); const g = gl3d(); if (g && g.canvas && g.canvas.parentNode) { g.canvas.remove(); g.canvas.style.transform = ''; } },
    match: () => W,   // för testerna
  };
}

/* ---------- Demon i menyn: datorn spelar mot sig själv ---------- */
let demoW = null, demoFx = makeFx(), demoT = 0;
function preview(ctx, w, h, t) {
  if (!demoW || demoW.over) { demoW = new FreeKick({ auto: true, lvl: 1 }); demoFx = makeFx(); }
  const dt = demoT ? Math.min(0.1, Math.max(0, t - demoT)) : 0; demoT = t;
  demoW.update(dt);
  for (const e of demoW.events) fxEvent(demoFx, demoW, e);
  demoW.events.length = 0;
  draw(ctx, w, h, demoW, demoFx, { gl: gl3d(), preview: true });
}
