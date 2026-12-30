// games/schack/index.js – Kungsdrag (0.4.0): schack i 2D, mörkt med trä och mässing. Mot datorn (åtta nivåer) eller två
// spelare på samma telefon, med eller utan schackklocka. Partiet sparas efter varje drag och öppnas igen där du var.
// Skärmen: motståndaren överst, brädet, du nederst, dragen i en rad och knappar (Ångra, Tips, Vänd, Mer). Lager ovanpå
// (inställningar för nytt parti, meny, förvandling, slut, analys, paus) är ett steg i Bakåt (S.gp i nav.js).
import { el } from '../../ui.js';
import { Pos, replay, think, LEVELS, SYM, MATE, mFrom, mTo, mPromo, sqName, sqOf, P, K, BLACK } from './chess.js';
import { boardImage, sprite } from './art.js';

export const CLOCKS = [null, [180, 2], [300, 0], [600, 0], [900, 10], [1800, 0]];
const CLOCK_TXT = ['Ingen', '3+2', '5+0', '10+0', '15+10', '30+0'];
const WHY = { mate: 'Schackmatt', stalemate: 'Patt', fifty: '50-dragsregeln', rep: 'Samma ställning tre gånger', material: 'För lite material', time: 'Tiden tog slut', resign: 'Gav upp', agree: 'Remi överenskommen' };
const VALS = [0, 1, 3, 3, 5, 9, 0];
const now = () => performance.now();
const ease = (x) => 1 - Math.pow(1 - x, 3);

/* ---------- Datorspelaren: i en Worker när det går, annars här (kortare tid) ---------- */
const WURL = 'games/schack/worker.js';
let policy = null;
function workerURL() {
  if (self.trustedTypes && self.trustedTypes.createPolicy) {
    try { policy = policy || self.trustedTypes.createPolicy('gi-chess', { createScriptURL: (u) => { if (u !== WURL) throw new Error('worker'); return u; } }); } catch { return null; }
    return policy.createScriptURL(WURL);
  }
  return WURL;
}
function engine() {
  let w = null, broken = location.protocol === 'file:' || typeof Worker === 'undefined', seq = 0, cur = null;
  const local = (q) => setTimeout(() => {
    if (cur !== q) return;
    if (q.analyze) {
      const pos = new Pos(); q.cb({ i: 0, score: 0 });
      q.analyze.forEach((u, i) => { const m = pos.parse(u); if (!m) return; pos.make(m); const st = pos.status(); const r = st ? null : think(pos, { depth: 3, exact: true }); q.cb({ i: i + 1, score: st ? (st.res === '1-0' ? MATE : st.res === '0-1' ? -MATE : 0) : pos.side ? -r.score : r.score }); });
      q.cb({ done: true }); cur = null; return;
    }
    const { pos } = replay(q.moves), o = { ...q.o, time: Math.min(q.o.time || 1000, 1500) }, r = think(pos, o);
    cur = null; q.cb({ uci: r.move ? pos.uci(r.move) : '', score: r.score });
  }, 40);
  function start() {
    if (w || broken) return w;
    try {
      const u = workerURL(); if (!u) { broken = true; return null; }
      w = new Worker(u, { type: 'module' });
      w.onmessage = (e) => { const q = cur; if (!q || e.data.id !== q.id) return; if (e.data.error) { broken = true; stop(); local((cur = q)); return; } if (e.data.done || e.data.uci !== undefined) { if (!q.analyze || e.data.done) cur = null; } q.cb(e.data); };
      w.onerror = () => { broken = true; const q = cur; stop(); if (q) { cur = q; local(q); } };
    } catch { broken = true; w = null; }
    return w;
  }
  function stop() { if (w) { w.terminate(); w = null; } cur = null; }
  return {
    ask(q) { if (cur) stop(); q.id = ++seq; cur = q; const ww = start(); if (ww) ww.postMessage({ id: q.id, moves: q.moves, o: q.o, analyze: q.analyze, ms: q.ms }); else local(q); },
    cancel() { if (cur) stop(); },
    busy: () => !!cur,
    stop,
  };
}

/* ---------- Spelet ---------- */
const defaultsOpt = () => ({ mode: 'ai', lvl: 2, color: 0, clock: 0, flip: true });

export const KUNGSDRAG = {
  id: 'schack', data: 'chess', name: 'Kungsdrag', genre: 'Schack', color: '#d4a24c',
  blurb: 'Schack i trä och mässing. Mot datorn i åtta nivåer eller två spelare på samma telefon, med schackklocka.',
  preview,
  start,
};

function start(api) {
  const D = api.data();   // { game, stats, opt } i gi.data
  const E = engine();
  let pos = new Pos(), G = null, sans = [], snaps = [], view = null, sel = -1, drag = null, hint = null, anims = [], fade = null, thinking = false, dirty = true, lastTick = 0, flipView = false, analysis = null, warned = false;
  const root = api.root;

  /* --- DOM --- */
  const cv = el('canvas', { class: 'ch-cv', 'aria-label': 'Schackbräde' });
  const plTop = row(), plBot = row();
  const strip = el('div', { class: 'ch-moves', 'data-no-tr': '' });
  const acts = el('div', { class: 'ch-acts' });
  const panel = el('div', { class: 'ch-panel', hidden: true });
  const title = el('div', { class: 'ch-title' });
  root.replaceChildren(el('div', { class: 'ch' },
    el('header', { class: 'ch-top' }, el('button', { type: 'button', class: 'ch-icon', 'data-ch': 'exit', 'aria-label': 'Till menyn' }, '‹'), title, el('button', { type: 'button', class: 'ch-icon', 'data-ch': 'more', 'aria-label': 'Mer' }, '⋯')),
    plTop.el, el('div', { class: 'ch-board' }, cv), plBot.el, strip, acts), panel);
  function row() {
    const av = el('span', { class: 'ch-av' }), name = el('span', { class: 'ch-name' }), cap = el('span', { class: 'ch-cap', 'data-no-tr': '' }), clock = el('span', { class: 'ch-clock', 'data-no-tr': '' }), think = el('span', { class: 'ch-think', text: 'Tänker…', hidden: true });
    return { el: el('div', { class: 'ch-pl' }, av, el('div', { class: 'ch-who' }, name, cap), think, clock), av, name, cap, clock, think };
  }

  /* --- Partiet --- */
  const me = () => (G && G.mode === 'ai' ? G.me : -1);
  const humanTurn = () => G && !G.over && (G.mode === 'two' || pos.side === G.me);
  const live = () => view == null;
  function snap() { let chk = -1; if (pos.inCheck()) chk = pos.kings[pos.side]; const last = pos.st.length ? pos.st[pos.st.length - 1][0] : 0; return { b: pos.b.slice(), last: last ? [mFrom(last), mTo(last)] : null, chk }; }
  function load(g) {
    G = g; const r = replay(G.moves);
    if (r.ok < G.moves.length) G.moves.length = r.ok;
    pos = new Pos(); sans = []; snaps = [snap()];
    for (const u of G.moves) { const m = pos.parse(u); sans.push(pos.san(m)); pos.make(m); snaps.push(snap()); }
    view = null; sel = -1; hint = null; anims = []; analysis = null;
    flipView = G.mode === 'ai' ? G.me === 1 : (G.flip ? pos.side === 1 : false);
    dirty = true; ui();
  }
  function newGame(o) {
    E.cancel(); thinking = false;
    const c = CLOCKS[o.clock];
    const g = { mode: o.mode, lvl: o.lvl, me: o.mode === 'ai' ? (o.color === 2 ? (Math.random() < 0.5 ? 0 : 1) : o.color) : 0, clock: o.clock, flip: o.flip, moves: [], t: c ? [c[0] * 1000, c[0] * 1000] : [0, 0], started: false, over: null };
    D.game = g; api.save(); load(g); next();
  }
  function finish(over) {
    G.over = over; thinking = false; E.cancel();
    if (G.mode === 'ai') {
      const st = D.stats[G.lvl] || (D.stats[G.lvl] = [0, 0, 0]), myRes = G.me === 0 ? '1-0' : '0-1';
      st[over.res === '½-½' ? 1 : over.res === myRes ? 0 : 2]++;
    }
    api.save(); api.sound('end'); ui(); dirty = true;
    setTimeout(() => { if (G && G.over === over && !api.panelKind()) api.panel({ kind: 'end' }); }, 650);
  }
  function play(u, animate = true) {
    const m = pos.parse(u); if (!m) return false;
    const f = mFrom(m), t = mTo(m), piece = pos.b[f], cap = pos.b[t] || ((piece & 7) === P && (f & 7) !== (t & 7) ? 1 : 0), san = pos.san(m);
    if (animate) {
      const t0 = now(); anims = [{ p: mPromo(m) ? piece : piece, from: f, to: t, t0, dur: 190 }];
      if ((piece & 7) === K && Math.abs(t - f) === 2) { const rf = t > f ? t + 1 : t - 2, rt = t > f ? t - 1 : t + 1; anims.push({ p: pos.b[rf], from: rf, to: rt, t0, dur: 190 }); }
      if (pos.b[t]) fade = { p: pos.b[t], at: t, t0 };
    }
    const mover = pos.side; pos.make(m); G.moves.push(u); sans.push(san); snaps.push(snap());
    if (CLOCKS[G.clock]) { if (G.started) G.t[mover] += CLOCKS[G.clock][1] * 1000; if (mover === 0 || G.moves.length > 1) G.started = true; lastTick = now(); }
    sel = -1; hint = null; view = null; dirty = true;
    api.sound(pos.inCheck() ? 'check' : cap ? 'capture' : 'place');
    const st = pos.status(); if (st) { finish(st); return true; }
    api.save(); ui();
    if (G.mode === 'two' && G.flip) setTimeout(() => { if (G && !G.over) { flipView = pos.side === 1; dirty = true; ui(); } }, 420);
    next();
    return true;
  }
  function next() {
    if (!G || G.over || G.mode !== 'ai' || pos.side === G.me || api.panelKind() === 'pause') return;
    const L = LEVELS[G.lvl], c = CLOCKS[G.clock], o = { ...L };
    if (c && G.started) o.time = Math.max(120, Math.min(L.time || 1500, G.t[pos.side] / 30 + c[1] * 800));
    else if (c) o.time = Math.min(L.time || 1500, 1500);
    thinking = true; ui();
    const moves = G.moves.slice(), t0 = now();
    E.ask({ moves, o, cb: (r) => {
      const wait = Math.max(0, 450 - (now() - t0));   // en kort paus: datorn ska inte kännas stressad
      setTimeout(() => { if (!G || G.over || G.moves.length !== moves.length) return; thinking = false; if (r.uci) play(r.uci); else ui(); }, wait);
    } });
  }
  function undo() {
    if (!G || CLOCKS[G.clock] || !G.moves.length) return;
    E.cancel(); thinking = false;
    let n = 1; if (G.mode === 'ai') { n = pos.side === G.me ? 2 : 1; if (G.moves.length < n) n = G.moves.length; }
    if (G.over) G.over = null;
    G.moves.length -= n; load(G); api.save(); next();
  }
  function getHint() {
    if (!G || G.over || !humanTurn() || CLOCKS[G.clock]) return;
    E.ask({ moves: G.moves.slice(), o: { time: 900, exact: true }, cb: (r) => { if (r.uci && live()) { hint = [sqOf(r.uci.slice(0, 2)), sqOf(r.uci.slice(2, 4))]; dirty = true; ui(); } } });
    thinking = false; ui();
  }

  /* --- Brädet: storlek och rutor --- */
  let W = 0, dpr = 1, img = null;
  function layout() {
    const box = cv.parentElement.getBoundingClientRect(), size = Math.floor(Math.min(box.width, box.height));
    dpr = Math.min(2.5, self.devicePixelRatio || 1);
    const px = Math.max(64, Math.round(size * dpr));
    if (px !== W) { W = px; cv.width = W; cv.height = W; img = null; }
    cv.style.setProperty('width', size + 'px'); cv.style.setProperty('height', size + 'px');
    if (!img || img.flip !== flipView) { img = { ...boardImage(W, flipView), flip: flipView }; }
  }
  const xy = (s) => { const f = s & 7, r = s >> 4, c = flipView ? 7 - f : f, rr = flipView ? r : 7 - r; return [img.fr + c * img.sq, img.fr + rr * img.sq]; };
  function sqAt(cx, cy) {
    const r = cv.getBoundingClientRect(), x = (cx - r.left) * (W / r.width) - img.fr, y = (cy - r.top) * (W / r.height) - img.fr;
    if (x < 0 || y < 0 || x >= img.sq * 8 || y >= img.sq * 8) return -1;
    const c = Math.floor(x / img.sq), rr = Math.floor(y / img.sq), f = flipView ? 7 - c : c, rank = flipView ? rr : 7 - rr;
    return rank * 16 + f;
  }

  /* --- Rita --- */
  function drawBoard() {
    layout();
    const x = cv.getContext('2d'), sq = img.sq, S = view == null ? snaps[snaps.length - 1] : snaps[view], tnow = now();
    x.drawImage(img.img, 0, 0);
    const fill = (s, col) => { const [X, Y] = xy(s); x.fillStyle = col; x.fillRect(X, Y, sq, sq); };
    if (S.last) { fill(S.last[0], 'rgba(236,196,96,0.30)'); fill(S.last[1], 'rgba(236,196,96,0.42)'); }
    if (S.chk >= 0) { const [X, Y] = xy(S.chk), g = x.createRadialGradient(X + sq / 2, Y + sq / 2, sq * 0.1, X + sq / 2, Y + sq / 2, sq * 0.7); g.addColorStop(0, 'rgba(255,60,40,0.85)'); g.addColorStop(1, 'rgba(255,60,40,0)'); x.fillStyle = g; x.fillRect(X - sq * 0.2, Y - sq * 0.2, sq * 1.4, sq * 1.4); }
    const targets = sel >= 0 && live() ? pos.legal().filter((m) => mFrom(m) === sel).map(mTo) : [];
    if (sel >= 0 && live()) { fill(sel, 'rgba(255,214,120,0.40)'); }
    const animTo = new Set(), animOn = [];
    for (const a of anims) { const k = (tnow - a.t0) / a.dur; if (k < 1) { animTo.add(a.to); animOn.push([a, ease(Math.max(0, k))]); } }
    if (!animOn.length) anims = [];
    for (let s = 0; s < 128; s++) {
      if (s & 0x88) { s += 7; continue; }
      const p = S.b[s]; if (!p || animTo.has(s) || (drag && drag.moved && s === drag.sq)) continue;
      const [X, Y] = xy(s); x.drawImage(sprite(p, Math.round(sq)), X, Y, sq, sq);
    }
    if (fade) { const k = (tnow - fade.t0) / 220; if (k < 1) { const [X, Y] = xy(fade.at); x.globalAlpha = 1 - k; x.drawImage(sprite(fade.p, Math.round(sq)), X, Y, sq, sq); x.globalAlpha = 1; } else fade = null; }
    for (const [a, k] of animOn) { const [x0, y0] = xy(a.from), [x1, y1] = xy(a.to); x.drawImage(sprite(a.p, Math.round(sq)), x0 + (x1 - x0) * k, y0 + (y1 - y0) * k, sq, sq); }
    for (const t of targets) {   // möjliga drag: prick, eller ring runt en pjäs som kan slås
      const [X, Y] = xy(t); x.beginPath();
      if (pos.b[t] || (t === pos.ep && (pos.b[sel] & 7) === P)) { x.strokeStyle = 'rgba(30,18,8,0.45)'; x.lineWidth = sq * 0.08; x.arc(X + sq / 2, Y + sq / 2, sq * 0.44, 0, Math.PI * 2); x.stroke(); }
      else { x.fillStyle = 'rgba(30,18,8,0.38)'; x.arc(X + sq / 2, Y + sq / 2, sq * 0.15, 0, Math.PI * 2); x.fill(); }
    }
    if (hint && live()) arrow(x, hint[0], hint[1], sq);
    if (drag && drag.moved) { const r = cv.getBoundingClientRect(), k = W / r.width, s2 = sq * 1.18; x.drawImage(sprite(S.b[drag.sq], Math.round(s2)), (drag.x - r.left) * k - s2 / 2, (drag.y - r.top) * k - s2 * 0.75, s2, s2); }
    dirty = animOn.length > 0 || !!fade;
  }
  function arrow(x, a, b, sq) {
    const [ax, ay] = xy(a), [bx, by] = xy(b), x0 = ax + sq / 2, y0 = ay + sq / 2, x1 = bx + sq / 2, y1 = by + sq / 2, ang = Math.atan2(y1 - y0, x1 - x0), L = Math.hypot(x1 - x0, y1 - y0);
    x.save(); x.translate(x0, y0); x.rotate(ang); x.fillStyle = 'rgba(232,186,84,0.8)'; x.strokeStyle = 'rgba(60,36,10,0.6)'; x.lineWidth = sq * 0.03;
    const w = sq * 0.12, hw = sq * 0.3, hl = sq * 0.38; x.beginPath(); x.moveTo(0, -w / 2); x.lineTo(L - hl, -w / 2); x.lineTo(L - hl, -hw); x.lineTo(L - sq * 0.1, 0); x.lineTo(L - hl, hw); x.lineTo(L - hl, w / 2); x.lineTo(0, w / 2); x.closePath(); x.fill(); x.stroke(); x.restore();
  }

  /* --- Texter, klockor och knappar --- */
  const fmt = (ms) => { ms = Math.max(0, ms); const s = ms / 1000; if (s < 20) return s.toFixed(1); const m = Math.floor(s / 60), r = Math.floor(s % 60); return m + ':' + String(r).padStart(2, '0'); };
  function captured(side) {   // pjäser som side har slagit, och materialskillnaden
    const S = view == null ? snaps[snaps.length - 1] : snaps[view], cnt = [0, 0, 0, 0, 0, 0, 0], start = [0, 8, 2, 2, 2, 1, 0], opp = side ? 0 : BLACK;
    let mat = [0, 0];
    for (let s = 0; s < 128; s++) { if (s & 0x88) { s += 7; continue; } const p = S.b[s]; if (!p) continue; if ((p & BLACK) === opp) cnt[p & 7]++; mat[p >> 3] += VALS[p & 7]; }
    const sym = side ? ['', '♙', '♘', '♗', '♖', '♕'] : ['', '♟', '♞', '♝', '♜', '♛'];
    let txt = ''; for (const t of [5, 4, 3, 2, 1]) for (let i = cnt[t]; i < start[t]; i++) txt += sym[t];
    const d = mat[side] - mat[side ^ 1]; return txt + (d > 0 ? ' +' + d : '');
  }
  function who(side) {
    if (!G) return side ? 'Svart' : 'Vit';
    if (G.mode === 'two') return side ? 'Svart' : 'Vit';
    return side === G.me ? 'Du' : 'Datorn · ' + LEVELS[G.lvl].name;
  }
  function ui() {
    if (!G) return;
    title.replaceChildren(el('b', { 'data-no-tr': '', text: 'Kungsdrag' }), el('span', { text: G.mode === 'ai' ? 'Mot datorn · ' + LEVELS[G.lvl].name : 'Två spelare' }));
    const bot = flipView ? 1 : 0;
    for (const [r, side] of [[plTop, bot ^ 1], [plBot, bot]]) {
      r.av.className = 'ch-av ' + (side ? 'b' : 'w'); r.av.textContent = side ? '♚' : '♔';
      r.name.textContent = who(side); r.cap.textContent = captured(side);
      const turn = !G.over && pos.side === side && live();
      r.el.classList.toggle('turn', turn);
      r.think.hidden = !(thinking && turn && G.mode === 'ai' && side !== G.me);
      r.clock.hidden = !CLOCKS[G.clock]; r.clock.classList.toggle('run', turn && G.started);
      r.clock.classList.toggle('low', CLOCKS[G.clock] && G.t[side] < 20000);
    }
    clocks();
    // dragen
    const items = [];
    sans.forEach((s, i) => { if (i % 2 === 0) items.push(el('span', { class: 'n', text: i / 2 + 1 + '.' })); items.push(el('button', { type: 'button', class: 'mv' + ((view == null ? sans.length - 1 : view - 1) === i ? ' on' : ''), 'data-ch': 'view', 'data-i': i + 1, text: s })); });
    if (G.over) items.push(el('span', { class: 'res', text: G.over.res }));
    strip.replaceChildren(...items);
    const on = strip.querySelector('.on'); if (on) on.scrollIntoView({ block: 'nearest', inline: 'center' });
    // knappar
    const clock = !!CLOCKS[G.clock];
    if (view != null) acts.replaceChildren(btn('◀', 'prev', 'Föregående'), btn('▶', 'next', 'Nästa'), btn('Till partiet', 'live', null, 'wide'));
    else acts.replaceChildren(btn('↶ Ångra', 'undo', null, '', clock || !G.moves.length), btn('💡 Tips', 'hint', null, '', clock || G.over || !humanTurn() || thinking), btn('⇅ Vänd', 'flip'), G.over ? btn('Nytt parti', 'new', null, 'gold') : btn('Mer', 'more'));
  }
  const btn = (text, act, label, cls = '', dis = false) => el('button', { type: 'button', class: 'ch-btn ' + cls, 'data-ch': act, 'aria-label': label, disabled: dis ? true : null }, text);
  function clocks() {
    if (!G || !CLOCKS[G.clock]) return;
    const bot = flipView ? 1 : 0; plTop.clock.textContent = fmt(G.t[bot ^ 1]); plBot.clock.textContent = fmt(G.t[bot]);
  }
  function tickClock() {
    if (!G || G.over || !CLOCKS[G.clock] || !G.started || api.panelKind() === 'pause') { lastTick = now(); return; }
    const t = now(), dt = Math.min(250, t - (lastTick || t)); lastTick = t;
    const s = pos.side; const before = G.t[s]; G.t[s] -= dt;
    if (before > 10000 && G.t[s] <= 10000 && !warned) { warned = true; api.sound('tick'); }
    if (G.t[s] <= 0) {
      G.t[s] = 0; const winner = s ^ 1, mats = pos.material()[winner];
      const can = mats.some(([tp]) => tp !== 2 && tp !== 3) || mats.length >= 2;   // kan vinnaren alls göra matt?
      finish({ res: can ? (winner ? '0-1' : '1-0') : '½-½', why: 'time' });
    }
    clocks();
  }

  /* --- Lager (paneler) --- */
  function sync() {
    const gp = api.panelKind(); panel.hidden = !gp;
    if (!gp) { panel.replaceChildren(); return; }
    const k = gp.kind, card = (...c) => el('div', { class: 'ch-card' }, ...c);
    const opt = D.opt;
    if (k === 'setup') {
      const seg = (label, key, list, cur) => el('div', { class: 'ch-field' }, el('p', { class: 'ch-label', text: label }), el('div', { class: 'ch-seg' }, ...list.map(([t, v]) => el('button', { type: 'button', class: 'ch-chip' + (cur === v ? ' on' : ''), 'data-ch': 'opt', 'data-k': key, 'data-v': v, text: t }))));
      const st = D.stats[opt.lvl] || [0, 0, 0];
      panel.replaceChildren(card(el('h2', { text: 'Nytt parti' }),
        seg('Motståndare', 'mode', [['Datorn', 'ai'], ['Två spelare', 'two']], opt.mode),
        opt.mode === 'ai' ? seg('Nivå', 'lvl', LEVELS.map((l, i) => [l.name, i]), opt.lvl) : null,
        opt.mode === 'ai' ? el('p', { class: 'ch-stat', text: `Mot den här nivån: ${st[0]} vinster, ${st[1]} remier, ${st[2]} förluster` }) : null,
        opt.mode === 'ai' ? seg('Du spelar', 'color', [['Vit', 0], ['Svart', 1], ['Slump', 2]], opt.color) : null,
        seg('Schackklocka', 'clock', CLOCK_TXT.map((t, i) => [t, i]), opt.clock),
        opt.mode === 'two' ? seg('Vänd brädet efter varje drag', 'flip', [['Ja', 1], ['Nej', 0]], opt.flip ? 1 : 0) : null,
        seg('Ljud', 'sound', [['På', 1], ['Av', 0]], api.soundOn() ? 1 : 0),
        el('div', { class: 'ch-row' }, G && !G.over && G.moves.length ? el('button', { type: 'button', class: 'ch-btn', 'data-ch': 'close', text: 'Avbryt' }) : null, el('button', { type: 'button', class: 'ch-btn gold', 'data-ch': 'go', text: 'Starta' }))));
    } else if (k === 'more') {
      const l = G && !G.over;
      panel.replaceChildren(card(el('h2', { text: 'Meny' }),
        el('button', { type: 'button', class: 'ch-item', 'data-ch': 'new', text: 'Nytt parti' }),
        G && G.moves.length > 1 ? el('button', { type: 'button', class: 'ch-item', 'data-ch': 'analyze', text: 'Analysera partiet' }) : null,
        l && G.mode === 'two' ? el('button', { type: 'button', class: 'ch-item', 'data-ch': 'drawq', text: 'Remi' }) : null,
        l && G.moves.length ? el('button', { type: 'button', class: 'ch-item danger', 'data-ch': 'resignq', text: 'Ge upp' }) : null,
        el('button', { type: 'button', class: 'ch-item', 'data-ch': 'sound', text: api.soundOn() ? 'Stäng av ljudet' : 'Sätt på ljudet' }),
        el('button', { type: 'button', class: 'ch-item', 'data-ch': 'exit', text: 'Till menyn' }),
        el('div', { class: 'ch-row' }, el('button', { type: 'button', class: 'ch-btn', 'data-ch': 'close', text: 'Stäng' }))));
    } else if (k === 'confirm') {
      panel.replaceChildren(card(el('h2', { text: gp.q === 'resign' ? 'Ge upp partiet?' : 'Remi?' }),
        el('p', { class: 'muted', text: gp.q === 'resign' ? (G.mode === 'two' ? (pos.side ? 'Svart' : 'Vit') + ' ger upp.' : 'Datorn vinner partiet.') : 'Båda spelarna är överens om remi.' }),
        el('div', { class: 'ch-row' }, el('button', { type: 'button', class: 'ch-btn', 'data-ch': 'close', text: 'Avbryt' }), el('button', { type: 'button', class: 'ch-btn gold', 'data-ch': gp.q === 'resign' ? 'resign' : 'draw', text: gp.q === 'resign' ? 'Ge upp' : 'Remi' }))));
    } else if (k === 'promo') {
      const side = pos.side, s = 56;
      panel.replaceChildren(card(el('h2', { text: 'Förvandla bonden' }), el('div', { class: 'ch-promo' }, ...[5, 4, 3, 2].map((t) => {
        const c = el('canvas', { width: s * 2, height: s * 2 }); c.getContext('2d').drawImage(sprite(t + (side ? BLACK : 0), s * 2), 0, 0);
        return el('button', { type: 'button', class: 'ch-pc', 'data-ch': 'promo', 'data-v': 'qrbn'[5 - t], 'aria-label': ['Dam', 'Torn', 'Löpare', 'Springare'][5 - t] }, c);
      }))));
    } else if (k === 'end') {
      const o = G.over, win = o.res === '½-½' ? null : o.res === '1-0' ? 0 : 1;
      let head = win == null ? 'Remi' : G.mode === 'ai' ? (win === G.me ? 'Du vann!' : 'Datorn vann') : (win ? 'Svart vinner' : 'Vit vinner');
      panel.replaceChildren(card(el('p', { class: 'ch-crown', 'data-no-tr': '', text: win == null ? '½' : '♔' }), el('h2', { class: 'ch-big', text: head }), el('p', { class: 'muted', text: WHY[o.why] || '' }),
        el('div', { class: 'ch-row' }, G.moves.length > 1 ? el('button', { type: 'button', class: 'ch-btn', 'data-ch': 'analyze', text: 'Analysera' }) : null, el('button', { type: 'button', class: 'ch-btn', 'data-ch': 'close', text: 'Visa brädet' }), el('button', { type: 'button', class: 'ch-btn gold', 'data-ch': 'new', text: 'Nytt parti' }))));
    } else if (k === 'pause') {
      panel.replaceChildren(card(el('h2', { text: 'Partiet är pausat' }), el('p', { class: 'muted', text: 'Klockan står still tills du fortsätter.' }), el('div', { class: 'ch-row' }, el('button', { type: 'button', class: 'ch-btn gold', 'data-ch': 'close', text: 'Fortsätt' }))));
    } else if (k === 'analysis') {
      const gcv = el('canvas', { class: 'ch-graph' }), list = el('div', { class: 'ch-mist' });
      panel.replaceChildren(card(el('h2', { text: 'Analys' }), el('p', { class: 'muted', text: 'Ställningens värde efter varje drag. Uppåt är bra för vit, nedåt för svart. Tryck i kurvan eller på ett drag för att se ställningen.' }), gcv, list,
        el('div', { class: 'ch-row' }, el('button', { type: 'button', class: 'ch-btn gold', 'data-ch': 'close', text: 'Stäng' }))));
      drawAnalysis(gcv, list);
    }
  }
  function drawAnalysis(gcv, list) {
    const A = analysis; if (!A) return;
    const w = gcv.clientWidth || 300, h = 120, k = Math.min(2, self.devicePixelRatio || 1); gcv.width = w * k; gcv.height = h * k;
    const x = gcv.getContext('2d'); x.scale(k, k);
    x.fillStyle = '#20150d'; x.fillRect(0, 0, w, h); x.strokeStyle = 'rgba(216,178,92,0.35)'; x.beginPath(); x.moveTo(0, h / 2); x.lineTo(w, h / 2); x.stroke();
    const n = G.moves.length, cl = (v) => Math.max(-1, Math.min(1, v / 600)), px = (i) => (i / Math.max(1, n)) * w, py = (v) => h / 2 - cl(v) * (h / 2 - 6);
    const S = A.scores;
    x.beginPath(); x.moveTo(0, h / 2); S.forEach((v, i) => { if (v != null) x.lineTo(px(i), py(v)); }); x.lineTo(px(S.length - 1), h / 2); x.closePath();
    const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(248,235,207,0.55)'); g.addColorStop(0.5, 'rgba(248,235,207,0.08)'); g.addColorStop(0.5, 'rgba(10,6,4,0.2)'); g.addColorStop(1, 'rgba(10,6,4,0.6)'); x.fillStyle = g; x.fill();
    x.strokeStyle = '#e3bd63'; x.lineWidth = 2; x.beginPath(); S.forEach((v, i) => { if (v != null) (i ? x.lineTo(px(i), py(v)) : x.moveTo(px(i), py(v))); }); x.stroke();
    if (view != null) { x.strokeStyle = '#fff'; x.lineWidth = 1; x.beginPath(); x.moveTo(px(view), 0); x.lineTo(px(view), h); x.stroke(); }
    if (!A.done) { x.fillStyle = 'rgba(243,230,204,0.8)'; x.font = '12px system-ui'; x.fillText(Math.round(S.filter((v) => v != null).length / (n + 1) * 100) + ' %', 8, 16); }
    gcv.onpointerdown = (e) => { const r = gcv.getBoundingClientRect(); view = Math.max(0, Math.min(n, Math.round((e.clientX - r.left) / r.width * n))); dirty = true; ui(); drawAnalysis(gcv, list); };
    // misstag: värdet föll mycket för den som drog
    const items = [];
    for (let i = 1; i < S.length; i++) {
      if (S[i] == null || S[i - 1] == null) continue;
      const mover = (i - 1) % 2, a = Math.max(-1500, Math.min(1500, S[i - 1])), b = Math.max(-1500, Math.min(1500, S[i])), drop = mover ? b - a : a - b;
      if (drop >= 120) items.push(el('button', { type: 'button', class: 'ch-item', 'data-ch': 'view', 'data-i': i },
        el('span', { 'data-no-tr': '', text: Math.ceil(i / 2) + (mover ? '… ' : '. ') + sans[i - 1] + '  ' }), el('span', { class: drop >= 300 ? 'bad' : 'warn', text: drop >= 300 ? 'Grovt misstag' : 'Misstag' })));
    }
    list.replaceChildren(...(A.done ? (items.length ? items : [el('p', { class: 'muted', text: 'Inga stora misstag.' })]) : [el('p', { class: 'muted', text: 'Analyserar…' })]));
  }
  function analyze() {
    if (analysis && analysis.n === G.moves.length) { api.panel({ kind: 'analysis' }); return; }
    analysis = { n: G.moves.length, scores: new Array(G.moves.length + 1).fill(null), done: false };
    const A = analysis; thinking = false; E.cancel();
    E.ask({ analyze: G.moves.slice(), ms: 160, cb: (r) => {
      if (analysis !== A) return;
      if (r.done) A.done = true; else if (r.i != null) A.scores[r.i] = r.score;
      if (api.panelKind() && api.panelKind().kind === 'analysis') { const c = panel.querySelector('.ch-graph'), l = panel.querySelector('.ch-mist'); if (c) drawAnalysis(c, l); }
    } });
    api.panel({ kind: 'analysis' });
  }

  /* --- Tryck och dra --- */
  cv.addEventListener('pointerdown', (e) => {
    api.unlock(); if (!G || !img) return;
    const s = sqAt(e.clientX, e.clientY); if (s < 0) return;
    if (!live()) { view = null; dirty = true; ui(); return; }
    if (!humanTurn() || thinking) return;
    const p = pos.b[s];
    if (sel >= 0 && s !== sel && tryMove(sel, s)) return;
    if (p && (p >> 3) === pos.side) { sel = s; drag = { sq: s, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, moved: false, id: e.pointerId, again: sel === s && drag == null }; try { cv.setPointerCapture(e.pointerId); } catch { /* ok */ } }
    else sel = -1;
    dirty = true;
  });
  cv.addEventListener('pointermove', (e) => { if (!drag || e.pointerId !== drag.id) return; drag.x = e.clientX; drag.y = e.clientY; if (Math.hypot(drag.x - drag.x0, drag.y - drag.y0) > 8) drag.moved = true; dirty = true; });
  const up = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag; drag = null; dirty = true;
    if (d.moved) { const s = sqAt(e.clientX, e.clientY); if (s >= 0 && s !== d.sq) tryMove(d.sq, s, false); }
  };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', (e) => { if (drag && e.pointerId === drag.id) { drag = null; dirty = true; } });
  let pendingPromo = null;
  function tryMove(f, t, animate = true) {
    const ms = pos.legal().filter((m) => mFrom(m) === f && mTo(m) === t); if (!ms.length) return false;
    if (ms.length > 1 && mPromo(ms[0])) { pendingPromo = sqName(f) + sqName(t); api.panel({ kind: 'promo' }); return true; }
    play(pos.uci(ms[0]), animate); return true;
  }

  /* --- Knappar --- */
  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-ch]'); if (!b || b.disabled) return;
    api.unlock(); const a = b.dataset.ch;
    if (a === 'exit') api.exit();
    else if (a === 'more') api.panel({ kind: 'more' });
    else if (a === 'close') api.panel(null);
    else if (a === 'new') { if (api.panelKind()) api.panel(null); setTimeout(() => api.panel({ kind: 'setup' }), 0); }
    else if (a === 'sound') { api.setSound(!api.soundOn()); sync(); }
    else if (a === 'opt' && b.dataset.k === 'sound') { api.setSound(b.dataset.v === '1'); sync(); }
    else if (a === 'opt') { const k = b.dataset.k, v = b.dataset.v; D.opt[k] = k === 'mode' ? v : k === 'flip' ? v === '1' : Number(v); api.save(); sync(); }
    else if (a === 'go') { newGame(D.opt); api.panel(null); }
    else if (a === 'undo') undo();
    else if (a === 'hint') getHint();
    else if (a === 'flip') { flipView = !flipView; dirty = true; ui(); }
    else if (a === 'view') { view = Number(b.dataset.i); if (view >= sans.length) view = null; dirty = true; ui(); if (api.panelKind() && api.panelKind().kind === 'analysis') { const c = panel.querySelector('.ch-graph'); if (c) drawAnalysis(c, panel.querySelector('.ch-mist')); } }
    else if (a === 'prev') { view = Math.max(0, (view == null ? sans.length : view) - 1); dirty = true; ui(); }
    else if (a === 'next') { view = view == null ? null : view + 1; if (view != null && view >= sans.length) view = null; dirty = true; ui(); }
    else if (a === 'live') { view = null; dirty = true; ui(); }
    else if (a === 'promo') { const u = pendingPromo + b.dataset.v; pendingPromo = null; api.panel(null); play(u, false); }
    else if (a === 'resignq') { api.panel(null); setTimeout(() => api.panel({ kind: 'confirm', q: 'resign' }), 0); }
    else if (a === 'drawq') { api.panel(null); setTimeout(() => api.panel({ kind: 'confirm', q: 'draw' }), 0); }
    else if (a === 'resign') { api.panel(null); const loser = G.mode === 'ai' ? G.me : pos.side; finish({ res: loser ? '1-0' : '0-1', why: 'resign' }); }
    else if (a === 'draw') { api.panel(null); finish({ res: '½-½', why: 'agree' }); }
    else if (a === 'analyze') { if (api.panelKind()) api.panel(null); setTimeout(analyze, 0); }
  });

  /* --- Start: fortsätt det sparade partiet, annars välj ett nytt --- */
  if (D.game) { load(D.game); if (CLOCKS[G.clock] && G.started && !G.over) setTimeout(() => api.panel({ kind: 'pause' }), 0); else next(); }
  else { load({ mode: 'two', lvl: 0, me: 0, clock: 0, flip: false, moves: [], t: [0, 0], started: false, over: null }); G = null; D.game = null; setTimeout(() => api.panel({ kind: 'setup' }), 0); dirty = true; }
  let lastKind = null, asked = false;   // asked: rutan Nytt parti har visats (stängs den utan parti går vi till menyn)
  return {
    draw() {
      if (G) tickClock();
      if (dirty || anims.length || fade || (drag && drag.moved)) drawBoard();
      const gp = api.panelKind(), k = gp ? gp.kind : null;
      if (k !== lastKind) { const was = lastKind; lastKind = k; if (was === 'pause' && !k) { lastTick = now(); next(); } }
    },
    sync() { if (!G && api.panelKind()) asked = true; if (!G && asked && !api.panelKind()) { api.exit(); return; } sync(); if (!api.panelKind()) { lastTick = now(); } dirty = true; },
    hide() { if (G && !G.over && CLOCKS[G.clock] && G.started && !api.panelKind()) api.panel({ kind: 'pause' }); api.save(); },
    resize() { dirty = true; img = null; },
    stop() { E.stop(); },
  };
}

/* ---------- Demon i menyn: datorn spelar mot sig själv på brädet ---------- */
let demo = null;
function preview(ctx, w, h, t) {
  if (!demo || demo.pos.status() || demo.pos.full > 60) demo = { pos: new Pos(), next: t + 1, anim: null };
  const D = demo;
  if (t >= D.next && !D.anim) {
    const r = think(D.pos, { depth: 1, noise: 60 }); if (r.move) { const f = mFrom(r.move), to = mTo(r.move); D.anim = { p: D.pos.b[f], f, to, t0: t, m: r.move }; }
    D.next = t + 1.3;
  }
  ctx.fillStyle = '#140d08'; ctx.fillRect(0, 0, w, h);
  const W = Math.floor(Math.min(w, h) * 0.98), o = boardImage(W, false), X0 = (w - W) / 2, Y0 = (h - W) / 2, sq = o.sq;
  ctx.drawImage(o.img, X0, Y0);
  const at = (s) => [X0 + o.fr + (s & 7) * sq, Y0 + o.fr + (7 - (s >> 4)) * sq];
  let k = 0; if (D.anim) { k = Math.min(1, (t - D.anim.t0) / 0.35); }
  for (let s = 0; s < 128; s++) { if (s & 0x88) { s += 7; continue; } const p = D.pos.b[s]; if (!p || (D.anim && (s === D.anim.f || s === D.anim.to))) continue; const [x, y] = at(s); ctx.drawImage(sprite(p, Math.round(sq)), x, y, sq, sq); }
  if (D.anim) {
    const [x0, y0] = at(D.anim.f), [x1, y1] = at(D.anim.to), e = ease(k);
    if (D.pos.b[D.anim.to] && k < 1) { const [x, y] = at(D.anim.to); ctx.globalAlpha = 1 - k; ctx.drawImage(sprite(D.pos.b[D.anim.to], Math.round(sq)), x, y, sq, sq); ctx.globalAlpha = 1; }
    ctx.drawImage(sprite(D.anim.p, Math.round(sq)), x0 + (x1 - x0) * e, y0 + (y1 - y0) * e, sq, sq);
    if (k >= 1) { D.pos.make(D.anim.m); D.anim = null; }
  }
}
export { SYM, defaultsOpt };
