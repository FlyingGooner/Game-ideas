// games/teknik/index.js – Tekniklabbet (0.3.27, användaren: "spelet längst till höger ska vara en tech demo och benchmarks").
// Huvudscenen är soldaten som går genom en stad (soldier.js): dag/natt, grafiknivå och upplösning byts direkt, dra med ett
// finger för att vrida kameran och nyp med två för att zooma.
// Visar spelens scener i helskärm med bilder/s, ms per bild och 1 % sämsta i realtid. Grafiknivån byts direkt (påverkar
// inte inställningen). Benchmark: varje scen × varje nivå i 8 s (efter 2 s uppvärmning) utan gräns för bilder/s, alltid
// samma match/lopp, med omdöme om nivån räcker för 30 eller 60 bilder/s. Inget skickas någonstans; poängen sparas lokalt.
import { gfx, hasWebGL2 } from '../kit.js';
import { STALFRONT } from '../stalfront/index.js';
import { BLIXTBANA } from '../blixtbana/index.js';
import { el, rotated } from '../../ui.js';
import { ensure as ensureS, drawSoldier, walkAt } from './soldier.js';
import { ensureCity, drawCity, shotAt } from './metro.js';

const SOLDAT = { preview: null }, STAD = { preview: null };
const SCENES = [['Byn', SOLDAT], ['Storstaden', STAD], ['Neo-Tuna', BLIXTBANA], ['Stålfront', STALFRONT]];
const TODS = [[0, 'Sol'], [1, 'Solnedgång'], [3, 'Mulet'], [2, 'Natt']];   // Storstaden: tid på dygnet och väder (0.3.31)
const RES = [[0, 'Auto'], [0.5, '50 %'], [0.75, '75 %'], [1, '100 %']];
const NAME = { gen5: '5:e gen (PS1)', gen6: '6:e gen (PS2)', gen7: '7:e gen (PS3)', gen8: '8:e gen (PS4)', gen9: '9:e gen (PS5)' };
const WARM = 2, SECS = 6;
const gens = () => ['gen5', 'gen6', 'gen7', ...(hasWebGL2() ? ['gen8', 'gen9'] : [])];
const NOCTX = { fillRect() {}, drawImage() {}, set fillStyle(x) { void x; } };   // i helskärm ritar scenen direkt på spelets canvas

// statistik för en serie bildtider (ms): medel bilder/s och 1 % sämsta (bilder/s för 99:e percentilens bildtid)
export function stats(times) {
  if (!times.length) return { avg: 0, low: 0, ms: 0 };
  const s = times.slice().sort((a, b) => a - b), sum = times.reduce((a, b) => a + b, 0), p99 = s[Math.min(s.length - 1, Math.floor(s.length * 0.99))];
  return { avg: 1000 * times.length / sum, low: 1000 / p99, ms: sum / times.length };
}
export const verdict = (low) => (low >= 55 ? '60 bilder/s' : low >= 27 ? '30 bilder/s' : 'För tungt');

function preview(ctx, w, h, t, api) {
  if (!ensureS(api.canvas)) { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h); return; }
  const R = drawSoldier(w, h, { d: t * 1.45, t, night: Math.floor(t / 20) % 2 === 1, cam: { yaw: Math.sin(t * 0.15) * 0.9, pitch: 0.25, dist: 4.2 } }); void R;
  ctx.drawImage(api.canvas, 0, 0, w, h);
  ctx.fillStyle = 'rgba(5,6,26,.55)'; ctx.fillRect(0, h * 0.7, w, h * 0.3);
  ctx.fillStyle = '#36d6e7'; ctx.font = `900 ${Math.round(h * 0.09)}px ui-monospace, monospace`; ctx.fillText('TECH DEMO', w * 0.05, h * 0.84);
  ctx.fillStyle = '#ffffff'; ctx.font = `${Math.round(h * 0.05)}px ui-monospace, monospace`; ctx.fillText('BENCHMARK · FPS', w * 0.05, h * 0.93);
}

function start(api) {
  const root = api.root, keep = gfx.gen;
  ensureS(api.canvas);
  let dir = api.opt('dir', 0) === 1, tod = api.opt('tod', api.opt('night', 0) === 1 ? 2 : 0), resK = api.opt('res', 0) / 100, d0 = 0, cam = { yaw: 0.35, pitch: 0.08, dist: 3.4 }, camH = null, lastT = 0;
  let scene = Math.min(SCENES.length - 1, api.opt('scene', 0)), gen = gens().includes(keep) ? keep : 'gen6', times = [], tPrev = 0, hudT = 0, run = null, results = null, size = [0, 0];
  const lt = el('div', { class: 'td-lt' }, el('b', { 'data-no-tr': '', text: 'Alex Berg' }), el('span', { text: 'På väg till jobbet' })), bug = el('div', { class: 'td-bug', 'data-no-tr': '', text: 'TEKNIKLABBET' });
  const touch = el('div', { class: 'td-touch' }), hud = el('div', { class: 'td-hud', 'data-no-tr': '' }), panel = el('div', { class: 'td-bar' }), res = el('div', { class: 'bl-panel td-res' });
  res.hidden = true; root.replaceChildren(touch, lt, bug, hud, panel, res);
  const chip = (act, v, label, on) => el('button', { type: 'button', class: 'chip' + (on ? ' on' : ''), 'data-td': act, 'data-v': String(v), 'aria-pressed': String(!!on), text: label });
  // knapparna i grupper med rubrik (0.3.28, användaren: "kategoriseras så man förstår vad 50 och 100 % betyder"); kan döljas
  let barOff = false;
  const grp = (label, ...kids) => el('div', { class: 'td-grp' }, el('span', { class: 'td-lbl', text: label }), el('div', { class: 'td-chips' }, ...kids));
  function bar() {
    root.classList.toggle('td-baron', !barOff);
    if (barOff) { panel.replaceChildren(el('button', { type: 'button', class: 'chip td-show', 'data-td': 'show', text: 'Visa inställningar' })); panel.hidden = !!run; return; }
    panel.replaceChildren(
      grp('Scen', ...SCENES.map(([n], i) => chip('scene', i, n, i === scene))),
      ...(scene <= 1 ? [grp('Tid på dygnet', ...(scene === 0 ? [[0, 'Dag'], [2, 'Natt']] : TODS).map(([k, l]) => chip('tod', k, l, scene === 0 ? (k === 2) === (tod === 2) : k === tod)))] : []),
      ...(scene === 1 ? [grp('Kamera', chip('dir', 0, 'Följ', !dir), chip('dir', 1, 'Regi', dir))] : []),
      grp('Konsolgeneration', ...gens().map((g) => chip('gen', g, NAME[g], g === gen))),
      grp('Upplösning (andel av skärmens pixlar)', ...RES.map(([k, l]) => chip('res', k, l, k === resK))),
      grp('Mer', el('button', { type: 'button', class: 'chip td-run', 'data-td': 'bench', text: 'Kör benchmark' }), el('button', { type: 'button', class: 'chip', 'data-td': 'hide', text: 'Dölj' }), el('button', { type: 'button', class: 'chip', 'data-td': 'exit', text: 'Till menyn' })));
    panel.hidden = !!run;
  }
  function showRes() {
    const best = api.opt('score', 0), score = Math.round(results.reduce((a, r) => a + r.avg, 0) / results.length * 10);
    if (score > best) api.setOpt('score', Math.min(1e6, score));
    const okAll = (g) => results.filter((r) => r.gen === g).every((r) => r.low >= 55), top60 = gens().filter(okAll).pop();
    const txt = (top60 ? `60 fps: ${NAME[top60]}\n` : '') + results.map((r) => `${r.scene} · ${NAME[r.gen]}: ${r.avg.toFixed(1)} fps, 1 % ${r.low.toFixed(1)} fps, ${r.w}×${r.h} → ${api.tr(verdict(r.low))}`).join('\n');
    res.replaceChildren(
      el('h2', { text: 'Resultat' }),
      el('p', {}, el('span', { text: 'Poäng' }), el('b', { 'data-no-tr': '', text: `: ${score}` }), el('span', { class: 'muted', 'data-no-tr': '', text: best ? `  (${api.tr('bäst')} ${Math.max(best, score)})` : '' })),
      el('p', {}, el('span', { text: 'Högsta generation i 60 bilder/s' }), el('b', { 'data-no-tr': '', text: ': ' + (top60 ? api.tr(NAME[top60]) : '–') })),
      el('p', { class: 'muted small', text: 'Medel bilder/s, 1 % sämsta och vad nivån räcker till på den här telefonen. Inget skickas någonstans.' }),
      ...results.map((r) => el('p', { class: 'td-row' }, el('b', { 'data-no-tr': '', text: `${r.scene.split(' · ').map((x) => api.tr(x)).join(' · ')} · ${api.tr(NAME[r.gen])}` }), el('span', { 'data-no-tr': '', text: ` ${r.avg.toFixed(1)} fps · 1 % ${r.low.toFixed(1)} · ${r.w}×${r.h} · ` }), el('span', { class: r.low >= 27 ? 'td-ok' : 'td-bad', text: verdict(r.low) }))),
      el('p', { class: 'muted small', 'data-no-tr': '', text: navigator.userAgent.slice(0, 160) }),
      el('div', { class: 'row' }, el('button', { type: 'button', class: 'chip', 'data-td': 'copy', text: 'Kopiera resultat' }), el('button', { type: 'button', class: 'chip on', 'data-td': 'close', text: 'Stäng' })));
    res.dataset.txt = txt; res.hidden = false;
  }
  function setGen(g) { gen = g; gfx.gen = g; document.body.classList.toggle('td-nocrt', g !== 'gen5' && g !== 'gen6'); api.resize && api.resize(); times = []; }
  function benchNext() {
    const list = gens(), n = list.length;
    if (run.i >= SCENES.length * n) { api.uncap(false); results = run.out; run = null; setGen(run0.gen); scene = run0.scene; bar(); showRes(); return; }
    scene = Math.floor(run.i / n); setGen(list[run.i % n]); run.t0 = 0; run.times = [];
  }
  let run0 = null;
  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-td]'); if (!b) return; const a = b.dataset.td;
    if (a === 'exit') api.exit();
    else if (a === 'scene') { scene = Number(b.dataset.v); api.setOpt('scene', scene); times = []; bar(); }
    else if (a === 'gen') { setGen(b.dataset.v); bar(); }
    else if (a === 'dir') { dir = b.dataset.v === '1'; api.setOpt('dir', dir ? 1 : 0); bar(); }
    else if (a === 'tod') { tod = Number(b.dataset.v); api.setOpt('tod', tod); times = []; bar(); }
    else if (a === 'res') { resK = Number(b.dataset.v); api.setOpt('res', Math.round(resK * 100)); times = []; bar(); }
    else if (a === 'bench') { run0 = { gen, scene }; cam = { yaw: 0.35, pitch: 0.08, dist: 3.4 }; run = { i: 0, out: [], id: Date.now() % 1e6 }; res.hidden = true; api.uncap(true); benchNext(); bar(); }
    else if (a === 'close') res.hidden = true;
    else if (a === 'hide' || a === 'show') { barOff = a === 'hide'; bar(); }
    else if (a === 'copy') { try { navigator.clipboard.writeText(res.dataset.txt || '').catch(() => {}); } catch { /* inget urklipp */ } b.textContent = api.tr('Kopierat'); }
  });
  // kameran: dra med ett finger = vrid runt soldaten, två fingrar = nyp för att zooma (och vrid med mitten); hjul zoomar
  const pts = new Map(); let g0 = null;
  const gest = () => { const a = [...pts.values()]; if (!a.length) return null; const mx = a.reduce((s, p) => s + p.x, 0) / a.length, my = a.reduce((s, p) => s + p.y, 0) / a.length; return { mx, my, d: a.length > 1 ? Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) : 0, n: a.length }; };
  const pos = (e) => (rotated() ? { x: e.clientY, y: innerWidth - e.clientX } : { x: e.clientX, y: e.clientY });
  touch.addEventListener('pointerdown', (e) => { pts.set(e.pointerId, pos(e)); try { touch.setPointerCapture(e.pointerId); } catch { /* ok */ } g0 = { ...gest(), cam: { ...cam } }; });
  touch.addEventListener('pointermove', (e) => {
    if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, pos(e)); const g = gest(); if (!g || !g0 || g.n !== g0.n) { g0 = g && { ...g, cam: { ...cam } }; return; }
    cam.yaw = g0.cam.yaw - (g.mx - g0.mx) / 160; cam.pitch = Math.max(-0.05, Math.min(1.35, g0.cam.pitch + (g.my - g0.my) / 200));
    if (g.n > 1 && g0.d > 10 && g.d > 10) cam.dist = Math.max(1.4, Math.min(30, g0.cam.dist * g0.d / g.d));
  });
  const up = (e) => { pts.delete(e.pointerId); const g = gest(); g0 = g && { ...g, cam: { ...cam } }; };
  touch.addEventListener('pointerup', up); touch.addEventListener('pointercancel', up);
  touch.addEventListener('wheel', (e) => { e.preventDefault(); cam.dist = Math.max(1.4, Math.min(30, cam.dist * Math.exp(e.deltaY * 0.001))); }, { passive: false });
  setGen(gen); bar();
  return {
    step() {},
    draw(w, h, t, px) {
      const k = resK ? resK * Math.min(3, self.devicePixelRatio || 1) : px, now = performance.now(), W = Math.max(1, Math.round(w * k)), Hh = Math.max(1, Math.round(h * k)), H0 = () => Hh; size = [W, Hh];
      if (tPrev) { const d = now - tPrev; times.push(d); if (times.length > 300) times.shift(); if (run && run.t0 && t - run.t0 > WARM) run.times.push(d); }
      tPrev = now;
      if (run && !run.t0) run.t0 = t;
      const dt = lastT ? Math.min(0.1, t - lastT) : 0; lastT = t; d0 += dt * 1.45;
      if (scene === 0) {
        const bd = run ? (t - run.t0) * 1.45 : d0, H = walkAt(bd).h;   // benchmark: alltid samma sträcka
        camH = camH == null ? H : camH + Math.atan2(Math.sin(H - camH), Math.cos(H - camH)) * Math.min(1, dt * 2.5);
        drawSoldier(W, H0(), { d: bd, t, night: tod === 2, cam, camH });
      } else if (scene === 1) {
        if (ensureCity(api.canvas)) drawCity(W, H0(), { d: run ? (t - run.t0) * 1.45 : d0, t, tod, cam, dir: dir && !run });
      } else SCENES[scene][1].preview(NOCTX, W, H0(), t, { canvas: api.canvas, bench: run ? run.id * 10 + run.i : 0 });
      const shot = scene === 1 && dir && !run ? shotAt(t) : null, onLt = !!shot && (shot.i === 1 || shot.i === 2) && shot.u > 0.12 && shot.u < 0.8;
      if (lt.classList.contains('on') !== onLt) lt.classList.toggle('on', onLt); bug.hidden = !(scene === 1 && dir && !run);
      if (run && t - run.t0 >= WARM + SECS) { const s = stats(run.times); run.out.push({ scene: SCENES[scene][0] + (scene <= 1 ? ' · ' + (scene === 0 ? (tod === 2 ? 'natt' : 'dag') : TODS.find(([k]) => k === tod)[1].toLowerCase()) : ''), gen, avg: s.avg, low: s.low, w: W, h: Hh }); run.i++; benchNext(); }
      if (now - hudT > 250) {
        hudT = now; const s = stats(times.slice(-90));
        hud.textContent = (run ? `BENCHMARK ${run.i + 1}/${SCENES.length * gens().length} · ${Math.max(0, Math.ceil(WARM + SECS - (t - run.t0)))} s\n` : '')
          + `${s.avg.toFixed(0)} fps · ${s.ms.toFixed(1)} ms · 1 % ${s.low.toFixed(0)} fps\n${api.tr(NAME[gen])} · ${size[0]}×${size[1]} · ${SCENES[scene][0]}`;
      }
    },
    stop() { document.body.classList.remove('td-nocrt'); api.uncap(false); gfx.gen = keep; api.resize && api.resize(); },
  };
}

export const TEKNIK = {
  id: 'teknik', name: 'Tekniklabbet', genre: 'Tech demo · benchmark', color: '#36d6e7', slot: 5, tool: true,
  blurb: 'En knekt går genom en medeltida by, eller en person genom en storstad, dag eller natt. Byt grafiknivå och upplösning direkt, se bilder/s och kör benchmark.',
  preview, start,
};
