// games/stalfront/index.js – Stålfront: eget strategispel i stående läge. Ta utposter med din robot, köp enheter och
// förstör fiendens högkvarter. Simuleringen finns i sim.js, modellerna i models.js, 3D-motorn i games/engine.js.
import { model, toScreen, SPR, mix, stage, look, drawRain, beamMesh, drawBeams, drawLampCones } from '../kit.js';   // mallen ovanpå motorn
import * as G from './sim.js';
import { buildModels, buildCity, buildDetail, TEAM, HORIZON } from './models.js';
import { el, rotated } from '../../ui.js';

const RGB = TEAM.map((c) => [parseInt(c.main.slice(1, 3), 16) / 255, parseInt(c.main.slice(3, 5), 16) / 255, parseInt(c.main.slice(5, 7), 16) / 255]);
const NEUTRAL = [0.35, 1, 0.45], FOG = HORIZON, LAMP = [0.9, 0.72, 0.42];   // neutrala torn lyser grönt
const SCOL = { repair: [0.36, 1, 0.54], ammo: [1, 0.82, 0.25], power: [0.95, 1, 0.72] };   // stationerna (gult på radarn)
const NAME = { tank: 'Stridsvagn', drone: 'Drönare' };
const ICON = { tank: '■', drone: '▲' };
// Motståndaren: en flygande farkost med egen pilot och egna repliker.
const FOE = 'Vråken';
const LINES = {
  start: ['Din bas ser bräcklig ut härifrån.', 'Välkommen till min stad.', 'Jag har väntat på dig.'],
  respawn: ['Där fick du tur. Nu blir det värre.', 'Jag kommer tillbaka – starkare.', 'Ny farkost, samma pilot.'],
  kill: ['Ner med dig.', 'Var det allt?', 'Jag såg dig komma på långt håll.'],
  cap: ['Det tornet är mitt nu.', 'Mitten tillhör mig.'],
  lost: ['Mitt torn! Det ska du få betala för.', 'Det där var inte schyst.'],
  win: ['Basen är min. Kom tillbaka när du har övat.'],
  lose: ['Det här är inte över. Nästa gång är jag bättre förberedd.'],
};
// Vapnen (samma ordning som G.WEAPONS): namn och vad de gör.
const WNAME = { puls: 'Pulskanon', sprid: 'Spridare', blixt: 'Blixtkanon', raket: 'Raketer', slag: 'Slagkanon', morsare: 'Mörsare', minor: 'Minor', stor: 'Störpuls' };
const WTEXT = {
  puls: 'Jämn eld på närmaste fiende.', sprid: 'Skjuter på upp till tre fiender samtidigt, kortare räckvidd.', blixt: 'Träffar direkt och hoppar vidare till en fiende till.',
  raket: 'Två målsökande raketer med lång räckvidd.', slag: 'En tung granat som slår hårt mot en fiende.',
  morsare: 'Granat i båge som skadar allt runt nedslaget.', minor: 'Läggs bakom roboten och smäller när fiender kör på dem.', stor: 'Fiender runt roboten stannar i några sekunder.',
};
const SLOTNAME = ['Kanon', 'Tungt', 'Special'];
// Små ikoner för vapnen, ritade i koden.
function wIcon(id, size = 36) {
  const cv = el('canvas', { class: 'sf-wico', width: size * 2, height: size * 2, 'aria-hidden': 'true' }), c = cv.getContext('2d'), S = size * 2;
  c.scale(S / 40, S / 40); c.lineJoin = 'round'; c.lineCap = 'round';
  const fill = (col, f) => { c.fillStyle = col; c.beginPath(); f(); c.fill(); }, stroke = (col, w, f) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); f(); c.stroke(); };
  if (id === 'puls') { stroke('#9fd0ff', 5, () => { c.moveTo(6, 20); c.lineTo(26, 20); }); fill('#e8f6ff', () => c.arc(31, 20, 5, 0, 7)); }
  else if (id === 'sprid') for (const a of [-0.45, 0, 0.45]) stroke('#ffd27a', 3.5, () => { c.moveTo(7, 20); c.lineTo(7 + Math.cos(a) * 26, 20 + Math.sin(a) * 26); });
  else if (id === 'blixt') stroke('#8ff3ff', 3.5, () => { c.moveTo(6, 8); c.lineTo(18, 18); c.lineTo(12, 22); c.lineTo(26, 32); c.lineTo(22, 24); c.lineTo(34, 30); });
  else if (id === 'raket') for (const y of [13, 27]) { fill('#d8dde6', () => { c.moveTo(8, y - 3); c.lineTo(28, y - 3); c.lineTo(34, y); c.lineTo(28, y + 3); c.lineTo(8, y + 3); }); fill('#ff8a3d', () => { c.moveTo(8, y - 3); c.lineTo(2, y); c.lineTo(8, y + 3); }); }
  else if (id === 'slag') { fill('#ff8a3d', () => c.arc(22, 20, 11, 0, 7)); fill('#fff1c2', () => c.arc(22, 20, 6, 0, 7)); stroke('#ffb35c', 3, () => { c.moveTo(4, 20); c.lineTo(10, 20); }); }
  else if (id === 'morsare') { stroke('#ffd23f', 3, () => { c.moveTo(5, 34); c.quadraticCurveTo(20, -6, 35, 34); }); fill('#ffd23f', () => c.arc(30, 22, 4.5, 0, 7)); }
  else if (id === 'minor') { fill('#8a919e', () => c.ellipse(20, 26, 14, 6, 0, 0, 7)); fill('#ff5b4a', () => c.arc(20, 21, 4, 0, 7)); }
  else if (id === 'stor') { for (const r of [6, 11, 16]) stroke(`rgba(120,230,255,${1.1 - r / 18})`, 3, () => c.arc(20, 20, r, 0, 7)); }
  return cv;
}

let R = null, M = null;
const CITY = [], DET = {};   // kartans stad byggs första gången kartan visas och sparas
const ST = stage((r) => ({ ...buildModels(r), cone: r.upload(beamMesh()), beams: [[-70, -90, 0, 0.21], [80, -60, 2, -0.17], [-60, 110, 4, 0.13], [90, 120, 1, -0.19]] }));   // strålkastare som sveper över staden
function ensure(canvas) { const ok = ST.ensure(canvas); R = ST.R; M = ST.M; return ok; }
// Välj matchens karta (sim.js delar kartdata mellan demon och spelet) och dess stad.
function useMap(s) {
  G.useMap(s.map);
  if (R && !CITY[s.map]) CITY[s.map] = buildCity(R, s.blds);
  if (R) Object.assign(M, CITY[s.map]);
  const dk = s.map + ':' + Math.max(0, R ? R.detail : 0);   // detaljlagret per karta och grafiknivå (0.3.29)
  if (R && !DET[dk]) DET[dk] = buildDetail(R, s.blds, Math.max(0, R.detail));
  if (R) { Object.assign(M, DET[dk]); M.fires = CITY[s.map].fires.concat(DET[dk].detFires); }
}

/* ---------- Effekter och ritning (delas av demon och spelet) ---------- */
// Effekterna: gnistor/skrot (spark), eldklot (fire), tryckvåg (ring), rök (smoke), mynningsflamma (flash), brännmärken (scorch).
function newView() { return { parts: [], fx: [], scorch: [], anim: new Map(), cam: null, shake: 0, smokeT: 0 }; }
function effects(v, s) {
  for (const e of s.events) {
    if (e.k === 'boom') explode(v, e, e.kind === 'tower' ? 2.4 : e.kind === 'mech' ? 1.8 : 1);
    else if (e.k === 'breach') explode(v, e, 3);
    else if (e.k === 'blast') explode(v, { x: e.x, z: e.z }, e.r / 2.6);
    else if (e.k === 'zap') v.fx.push({ k: 'zap', pts: [[e.x, e.y, e.z], [e.x1, e.y1, e.z1], ...(e.x2 != null ? [[e.x2, e.y2, e.z2]] : [])], life: 0.14, max: 0.14, seed: Math.random() * 99 });
    else if (e.k === 'weapon' && e.w === 'stor') { v.fx.push({ k: 'ring', x: e.x, y: 0, z: e.z, life: 0.6, max: 0.6, size: e.r / 6.6, col: [0.4, 0.9, 1] }); v.fx.push({ k: 'flash', x: e.x, y: 1.6, z: e.z, life: 0.2, max: 0.2, size: 2.5, col: [0.5, 0.9, 1] }); }
    else if (e.k === 'hit') for (let i = 0; i < 2; i++) v.parts.push(spark(e, 3, [1, 0.85, 0.4], 0.15));
    else if (e.k === 'shot') {
      const t = s.ents.find((x) => x.id === e.tid);
      const big = e.kind === 'tank' || e.kind === 'hq', y = e.kind === 'mech-walk' ? 1.6 : big ? 1.1 : 0.8;
      v.fx.push({ k: 'flash', x: e.x + (e.ax || 0), y: (e.y || 0) + y, z: e.z + (e.az || 0), life: 0.07, max: 0.07, size: big ? 0.9 : 0.55, col: e.team === 0 ? [0.6, 0.85, 1] : [1, 0.7, 0.45] });
    }
    else if (e.k === 'cap' || e.k === 'morph') for (let i = 0; i < 10; i++) v.parts.push(spark(e, 3, e.team >= 0 ? RGB[e.team] : NEUTRAL, 0.18, 0.4));
  }
}
function explode(v, e, big) {
  const y = (e.y || 0) + 0.8;
  for (let i = 0; i < 10 * big; i++) v.parts.push(spark(e, 6 * big, i % 3 ? [1, 0.6, 0.15] : [0.25, 0.25, 0.28], 0.25 + Math.random() * 0.3));
  v.fx.push({ k: 'fire', x: e.x, y, z: e.z, life: 0.6, max: 0.6, size: 1.6 * big });
  if (big >= 1.8) v.fx.push({ k: 'fire', x: e.x + 0.8, y: y + 0.6, z: e.z - 0.5, life: 0.75, max: 0.75, size: 1.1 * big });   // en andra smäll för stora
  v.fx.push({ k: 'ring', x: e.x, y: 0, z: e.z, life: 0.5, max: 0.5, size: 1.2 * big });
  for (let i = 0; i < 4 * big; i++) v.fx.push(puff(e.x, y, e.z, 1.2 * big));
  if (!e.y) { v.scorch.push({ x: e.x, z: e.z, r: 1.3 * big, life: 25 }); if (v.scorch.length > 40) v.scorch.shift(); }
  if (v.cam && Math.hypot(e.x - v.cam.tgt[0], e.z - v.cam.tgt[2]) < 18) v.shake = Math.max(v.shake, 0.18 * big);
}
const puff = (x, y, z, k) => ({ k: 'smoke', x: x + (Math.random() - 0.5) * k, y: y + Math.random() * k * 0.5, z: z + (Math.random() - 0.5) * k, vy: 0.8 + Math.random(), life: 1.6 + Math.random(), max: 2.6, size: 0.5 * k + Math.random() * 0.4 });
function spark(e, sp, col, size, up = 1) {
  const a = Math.random() * Math.PI * 2, f = Math.random() * sp;
  return { x: e.x, y: (e.y || 0) + 0.8, z: e.z, vx: Math.cos(a) * f, vy: (2 + Math.random() * sp) * up, vz: Math.sin(a) * f, life: 0.6 + Math.random() * 0.5, size, col };
}
function stepView(v, s, dt) {
  for (const p of v.parts) { p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vy -= 14 * dt; if (p.y < 0.1) { p.y = 0.1; p.vy *= -0.4; p.vx *= 0.7; p.vz *= 0.7; } p.life -= dt; }
  v.parts = v.parts.filter((p) => p.life > 0).slice(-300);
  for (const f of v.fx) { f.life -= dt; if (f.k === 'smoke') { f.y += f.vy * dt; f.x += 0.4 * dt; } }
  v.fx = v.fx.filter((f) => f.life > 0).slice(-260);
  for (const c of v.scorch) c.life -= dt;
  v.scorch = v.scorch.filter((c) => c.life > 0);
  v.shake = Math.max(0, v.shake - dt);
  for (const sh of s.shots) if (sh.kind === 'raket' && Math.random() < 0.7) v.fx.push({ k: 'smoke', x: sh.x, y: sh.y, z: sh.z, vy: 0.3, life: 0.7, max: 0.9, size: 0.25 });
  // bränder i staden: svarta rökpelare och gnistor som stiger (bara nära kameran)
  v.fireT = (v.fireT || 0) - dt;
  if (v.fireT <= 0 && M && M.fires && v.cam) {
    v.fireT = 0.12; const c = v.cam.tgt, near = M.fires.filter((f) => Math.hypot(f[0] - c[0], f[2] - c[2]) < 55);
    if (near.length) { const f = near[Math.floor(Math.random() * near.length)]; v.fx.push({ k: 'smoke', dark: 1, x: f[0] + (Math.random() - 0.5) * 0.6, y: f[1] + 0.8, z: f[2] + (Math.random() - 0.5) * 0.6, vy: 1.1 + Math.random() * 0.6, life: 3.5, max: 3.8, size: 0.7 * f[3] + Math.random() * 0.4 }); if (Math.random() < 0.5) v.parts.push({ ...spark({ x: f[0], y: f[1], z: f[2] }, 1, [1, 0.5, 0.15], 0.08, 0.6), vy: 3 + Math.random() * 2, life: 1.2 }); }
  }
  // rök från skadade enheter och högkvarter
  v.smokeT -= dt;
  if (v.smokeT <= 0) { v.smokeT = 0.18; for (const e of [...s.ents, ...s.posts]) if (!(e.dead > 0) && !(e.down > 0) && e.owner !== -1 && e.kind !== 'hq' && e.hp < e.max * 0.45 && Math.random() < (e.hp < e.max * 0.2 ? 0.9 : 0.5)) v.fx.push(puff(e.x, (e.y || 0) + (e.kind === 'tower' ? 3 : 1.2), e.z, e.kind === 'tower' ? 1.2 : 0.7)); }
  for (const e of s.ents) {   // gångcykel efter hur långt roboten gått
    if (e.kind !== 'mech') continue;
    const a = v.anim.get(e.id) || { ph: 0, x: e.x, z: e.z }; a.ph += Math.hypot(e.x - a.x, e.z - a.z) * 1.6; a.x = e.x; a.z = e.z; v.anim.set(e.id, a);
  }
}
// Punktljusen (gen 6–7): bränder, eld, mynningsflammor, robotarnas strålkastare och gatlampor – de 8 närmaste kameran.
function pointLights(v, s, t) {
  const c = v.cam.tgt, L = [];
  for (const f of M.fires || []) L.push([f[0], f[1] + 0.6, f[2], 7 * f[3], 1.6 * (0.85 + 0.15 * Math.sin(t * 13 + f[0])), 0.6, 0.18]);
  for (const f of v.fx) {
    const a = f.life / f.max;
    if (f.k === 'fire') L.push([f.x, f.y + 0.8, f.z, 9 * f.size, 2.4 * a, 1.1 * a, 0.3 * a]);
    else if (f.k === 'flash') L.push([f.x, f.y, f.z, 6, ...f.col.map((x) => x * 1.6)]);
  }
  for (const e of s.ents) if (e.kind === 'mech' && !(e.dead > 0)) L.push([e.x, 2, e.z, 6, ...RGB[e.team].map((x) => x * 0.7)]);
  for (const [x, z] of M.lampPos) L.push([x, 3.2, z, 6, LAMP[0] * 0.9, LAMP[1] * 0.9, LAMP[2] * 0.9]);
  const dd = (l) => Math.hypot(l[0] - c[0], l[2] - c[2]) - l[3] * 0.5;
  return L.filter((l) => dd(l) < 40).sort((a, b) => dd(a) - dd(b)).slice(0, R.maxLights || 8);
}
function drawWorld(v, s, w, h, t) {
  useMap(s);
  v.wide = w > h * 1.2;
  const k = v.camK ?? 0.4, sh = v.shake * 1.5, cam = sh ? { ...v.cam, eye: v.cam.eye.map((c) => c + (Math.random() - 0.5) * sh) } : v.cam;
  look(R, { sun: 1, wet: 0.45 });
  const vp = R.frame(w, h, cam, FOG, [36 + 26 * k, 125 + 60 * k]);   // tät, mörk dimma (men så att staden känns stor)
  R.lights(pointLights(v, s, t));   // Retro: per hörn, annars per pixel
  R.draw(M.sky, model(v.cam.eye[0], 0, v.cam.eye[2]), { unlit: true, nofog: true });
  R.draw(M.ground, model());
  R.draw(M.lights, model(), { unlit: true });
  if (M.detG) R.draw(M.detG, model());
  if (M.detL) R.draw(M.detL, model(), { unlit: true });
  for (const [x, y, z] of M.blink || []) if ((t * 1.2 + x * 0.3) % 1 < 0.5) R.sprite(M.spr, x, y, z, 0.9, SPR.flash, { add: true, tint: [1, 0.15, 0.1, 1] });   // varningslampor blinkar
  R.draw(M.glint, model(0, 0, (t * 0.6) % 3 - 1.5), { unlit: true, alpha: 0.18 + 0.1 * Math.sin(t * 1.7), add: true });   // glitter på vattnet
  // ljuspölar: gatlyktor, utposter, högkvarter (läggs på marken som ljus)
  for (const c of v.scorch) R.draw(M.scorch, model(c.x, 0, c.z, c.x, c.r), { alpha: 0.5 * Math.min(1, c.life / 5) });
  for (const [x, z] of M.lampPos) R.draw(M.pool, model(x, 0, z, 0, 2.3), { tint: [...LAMP, 1], unlit: true, alpha: 0.08, add: true });
  for (const p of s.posts) if (!(p.down > 0)) R.draw(M.pool, model(p.x, p.y, p.z, 0, 4.6), { tint: [...(p.owner >= 0 ? RGB[p.owner] : NEUTRAL), 1], unlit: true, alpha: p.owner >= 0 ? 0.2 : 0.12, add: true });
  // stationer: svävande symbol som snurrar; grå och stilla när den är tom
  for (const st of s.pickups) {
    const on = st.cd <= 0;
    if (on) R.draw(M.pool, model(st.x, 0, st.z, 0, 2.2), { tint: [...SCOL[st.type], 1], unlit: true, alpha: 0.22, add: true });
    R.draw(M.cap, model(st.x, 0, st.z, 0, [2.2, 0.35, 2.2]), { tint: [0.3, 0.32, 0.36, 1] });
    R.draw(M.station[st.type], model(st.x, 1.3 + (on ? Math.sin(t * 3 + st.x) * 0.15 : -0.5), st.z, on ? t * 1.8 : 0, on ? 1 : 0.6), on ? { unlit: true } : { tint: [0.35, 0.35, 0.38, 1] });
  }
  // bränder (ruiner och utbrända bilar): flackande lågor och ett orange sken på marken
  for (const f of M.fires || []) {
    if (Math.hypot(f[0] - v.cam.tgt[0], f[2] - v.cam.tgt[2]) > 70) continue;
    R.draw(M.pool, model(f[0], 0, f[2], 0, 3 * f[3]), { tint: [1, 0.45, 0.15, 1], unlit: true, alpha: 0.16 + 0.05 * Math.sin(t * 11 + f[0]), add: true });
    for (let k = 0; k < 3; k++) R.sprite(M.spr, f[0] + Math.sin(t * 2 + k * 2) * 0.25 * f[3], f[1] + 0.3 + k * 0.45 * f[3], f[2], (1.5 - k * 0.3) * f[3], SPR.boom + ((t * 12 + k * 3 + f[2]) | 0) % 5, { add: true });
  }
  // sökarljus från baserna: kalla strålar som sveper över himlen
  for (const hq of G.HQ) for (const k of [0, 1]) R.draw(M.beam, model(hq.x + (k ? 5 : -5), 1, hq.z, t * (k ? 0.35 : -0.27) + k * 2, [1.3, 70, 1.3], 0.55 + 0.15 * Math.sin(t * 0.4 + k)), { tint: [0.85, 0.9, 1, 1], unlit: true, alpha: 0.075, add: true });
  // gasventiler: varnar (blinkar) en sekund innan de flammar upp
  for (const h of G.HAZARDS) {
    const on = G.ventOn(h, s.t), warn = !on && G.ventOn(h, s.t + 1);
    if (warn) R.draw(M.pool, model(h.x, 0, h.z, 0, 2.6), { tint: [1, 0.45, 0.1, 1], unlit: true, alpha: 0.25 * Math.abs(Math.sin(t * 14)), add: true });
    if (!on) continue;
    R.draw(M.pool, model(h.x, 0, h.z, 0, 4.2), { tint: [1, 0.55, 0.15, 1], unlit: true, alpha: 0.35, add: true });
    for (let k = 0; k < 5; k++) { const a = k * 1.9 + t * 3, r = k ? 0.8 : 0; R.sprite(M.spr, h.x + Math.cos(a) * r, 0.7 + k * 0.55 + Math.sin(t * 9 + k) * 0.15, h.z + Math.sin(a) * r, 2.2 - k * 0.2, SPR.boom + ((t * 14 + k * 3) | 0) % 5, { add: true }); }
  }
  for (const e of s.ents) if (e.kind === 'hq') R.draw(M.pool, model(e.x, 0, e.z, 0, 8), { tint: [...RGB[e.team], 1], unlit: true, alpha: 0.06, add: true });
  const shadows = [];
  // utposter: lock och ring i ägarens färg, blinkar när de tas
  // torn: huvud i ägarens färg (neutralt = grönt) som vrider sig mot målet; skrot när det ligger nere
  for (const p of s.posts) {
    if (p.down > 0) { R.draw(M.rubble, model(p.x, p.y + 0.3, p.z)); continue; }
    const col = p.owner >= 0 ? RGB[p.owner] : p.c > 0.02 ? mix(NEUTRAL, RGB[0], p.c) : p.c < -0.02 ? mix(NEUTRAL, RGB[1], -p.c) : NEUTRAL, hit = p.hit > 0 ? [1, 0.95, 0.62, 0.55] : null;
    R.draw(M.towerHead, model(p.x, p.y + 1.9, p.z, p.owner >= 0 ? (p.aim ?? t * 0.3) : t * 0.4), { tint: [...(hit ? mix(col, [1, 1, 1], 0.5) : col), 1] });
    R.draw(M.dish, model(p.x, p.y + 3.2, p.z, t * (p.owner >= 0 ? 1.6 : 0.4) + p.z));
    if (p.taking) R.draw(M.beam, model(p.x, p.y + 0.3, p.z, t, [1.4, 14, 1.4]), { tint: [...(p.c > 0 ? RGB[0] : RGB[1]), 1], unlit: true, alpha: 0.18 + 0.08 * Math.sin(t * 10), add: true });   // ljuspelare medan det tas
    R.draw(M.ring, model(p.x, p.y, p.z, t * 0.3, 0.9), { tint: [...col, 1], unlit: true, alpha: p.owner < 0 ? 0.4 + 0.3 * Math.abs(Math.sin(t * 3)) : 0.55 });
  }
  for (const e of s.ents) {
    if (e.dead > 0) continue;
    const tm = e.team, hit = e.hit > 0 ? { tint: [1, 0.95, 0.62, 0.55] } : e.stun > 0 ? { tint: [0.45, 0.85, 1, 0.45 + 0.2 * Math.sin(t * 20)] } : {};
    if (e.kind === 'hq') {
      const rot = tm ? 0 : Math.PI;   // porten mot slagfältet
      R.draw(M.hq[tm], model(e.x, 0, e.z, rot), hit); R.draw(M.hqGlow[tm], model(e.x, 0, e.z, rot), { unlit: true });
      R.draw(M.dish, model(e.x + 2.6, 2.7, e.z + 2.6, t * 0.9)); R.draw(M.dish, model(e.x - 2.6, 2.7, e.z - 2.6, -t * 0.7));
      if (Math.sin(t * 4) > 0) R.draw(M.beacon, model(e.x, 6.5, e.z), { tint: [1, 0.25, 0.2, 1], unlit: true });
      continue;
    }
    if (e.kind === 'mech' && e.fly) {   // motståndarens farkost: lutar i farten, motorerna glöder
      const y = e.y + Math.sin(t * 2.5) * 0.25;
      R.draw(M.gunship[tm], model(e.x, y, e.z, e.aim ?? e.ry, 1, 0.08), hit); R.draw(M.gunshipGlow, model(e.x, y, e.z, e.aim ?? e.ry), { unlit: true });
      R.draw(M.pool, model(e.x, 0, e.z, 0, 2.6), { tint: [...RGB[tm], 1], unlit: true, alpha: 0.25, add: true });
      shadows.push([e.x, e.z, 1.6]); continue;
    }
    if (e.kind === 'mech') {
      const morph = e.morph > 0 ? 1 - Math.abs(e.morph / 0.35 - 0.5) * 2 : 0, sq = [1 + morph * 0.3, 1 - morph * 0.5, 1 + morph * 0.3];
      if (e.mode === 'walk') {
        const a = v.anim.get(e.id), sw = e.moving ? Math.sin(a ? a.ph : 0) * 0.55 : 0, bob = e.moving ? Math.abs(Math.cos(a ? a.ph : 0)) * 0.08 : 0;
        const c = Math.cos(e.ry), sn = Math.sin(e.ry);
        const y0 = e.y || 0;
        for (const sd of [-1, 1]) R.draw(M.leg[tm], model(e.x + c * 0.45 * sd, y0 + 1.45 + bob, e.z - sn * 0.45 * sd, e.ry, sq, sw * sd), hit);
        R.draw(M.torso[tm], model(e.x, y0 + 1.4 + bob, e.z, e.aim ?? e.ry, sq), hit);
        R.draw(M.walkerGlow, model(e.x, y0 + 1.4 + bob, e.z, e.aim ?? e.ry, sq), { unlit: true });
      } else {
        const hy = 0.35 + Math.sin(t * 6) * 0.08;
        R.draw(M.hoverMech[tm], model(e.x, hy, e.z, e.ry, sq), hit); R.draw(M.hoverGlow, model(e.x, hy, e.z, e.ry, sq), { unlit: true });
      }
      shadows.push([e.x, e.z, 1.3]);
    } else if (e.kind === 'tank') {
      R.draw(M.tankHull[tm], model(e.x, 0, e.z, e.ry), hit);
      R.draw(M.tankTurret[tm], model(e.x, 0.8, e.z, e.aim ?? e.ry), hit);
      shadows.push([e.x, e.z, 1.2]);
    } else if (e.kind === 'drone') { R.draw(M.flyer[tm], model(e.x, e.y + Math.sin(t * 3 + e.id) * 0.2, e.z, e.ry, 1, 0), hit); shadows.push([e.x, e.z, 0.8]); }
  }
  // skotten: avlånga spår i flygriktningen med glöd runt
  for (const sh of s.shots) {
    const ry = Math.atan2(sh.vx || 0, sh.vz || 1), rx = -Math.asin(Math.max(-1, Math.min(1, sh.vy || 0)));
    if (sh.kind === 'raket') {   // raket: kropp, flamma bak
      R.draw(M.cube, model(sh.x, sh.y, sh.z, ry, [0.18, 0.18, 0.8], rx), { tint: [0.85, 0.87, 0.9, 1], unlit: true });
      R.draw(M.ball, model(sh.x - (sh.vx || 0) * 0.5, sh.y - (sh.vy || 0) * 0.5, sh.z - (sh.vz || 0) * 0.5, t * 9, 0.4), { tint: [1, 0.6, 0.2, 1], unlit: true, alpha: 0.9, add: true });
      continue;
    }
    if (sh.kind === 'slag') { R.draw(M.ball, model(sh.x, sh.y, sh.z, t * 6, 0.45), { tint: [1, 0.95, 0.7, 1], unlit: true }); R.draw(M.ball, model(sh.x, sh.y, sh.z, ry, 0.95), { tint: [1, 0.6, 0.2, 1], unlit: true, alpha: 0.55, add: true }); continue; }
    const big = sh.kind === 'tank' || sh.kind === 'hq' || sh.kind === 'tower', col = mix(RGB[sh.team], [1, 1, 1], 0.6);
    R.draw(M.cube, model(sh.x, sh.y, sh.z, ry, big ? [0.22, 0.22, 1.1] : [0.12, 0.12, 0.9], rx), { tint: [...col, 1], unlit: true });
    R.draw(M.ball, model(sh.x, sh.y, sh.z, ry, big ? 0.55 : 0.35), { tint: [...RGB[sh.team], 1], unlit: true, alpha: 0.5, add: true });
  }
  // mörsargranater i båge (med en ring där de slår ned) och minor
  for (const l of s.lobs || []) {
    const u = l.t / l.T, x = l.x0 + (l.x1 - l.x0) * u, z = l.z0 + (l.z1 - l.z0) * u, y = 1.6 + 9 * u * (1 - u);
    R.draw(M.ball, model(x, y, z, t * 8, 0.42), { tint: [1, 0.85, 0.3, 1], unlit: true });
    R.draw(M.ball, model(x, y, z, 0, 0.9), { tint: [1, 0.5, 0.15, 1], unlit: true, alpha: 0.5, add: true });
    R.draw(M.ring, model(l.x1, 0, l.z1, t * 2, l.r / 4 * (1.1 - u * 0.3)), { tint: [1, 0.35, 0.2, 1], unlit: true, alpha: 0.6, add: true });
    shadows.push([x, z, 0.5]);
  }
  for (const mi of s.mines || []) {
    R.draw(M.mine, model(mi.x, 0, mi.z, mi.x));
    if (mi.arm <= 0 && Math.sin(t * 6 + mi.x) > 0.3) R.draw(M.beacon, model(mi.x, 0.42, mi.z, 0, 0.5), { tint: [...RGB[mi.team], 1], unlit: true });
  }
  for (const p of v.parts) R.draw(M.cube, model(p.x, p.y, p.z, p.life * 5, p.size * Math.min(1, p.life * 2.5)), { tint: [...p.col, 1], unlit: true });
  for (const [x, z, r] of shadows) R.draw(M.shadow, model(x, 0, z, 0, r), { alpha: 0.35 });
  // rök (mörk, halvgenomskinlig), sedan eld, tryckvågor och mynningsflammor som ljus
  // rök: pixelsprites i 8 bilder (mörk, vanlig blandning); eld och blixtar: sprites som läggs på som ljus
  for (const f of v.fx) if (f.k === 'smoke') { const a = f.life / f.max; R.sprite(M.spr, f.x, f.y, f.z, f.size * (f.dark ? 3.4 : 2.6), SPR.smoke + Math.min(7, Math.floor((1 - a) * 8)), { tint: f.dark ? [0.16, 0.14, 0.13, 1] : [0.42, 0.4, 0.4, 1], alpha: f.dark ? 0.75 : 0.85 }); }
  for (const f of v.fx) {
    const a = f.life / f.max;
    if (f.k === 'fire') R.sprite(M.spr, f.x, f.y + f.size * 0.4, f.z, f.size * 3.4, SPR.boom + Math.min(7, Math.floor((1 - a) * 8)), { add: true });
    else if (f.k === 'ring') R.draw(M.ring, model(f.x, 0, f.z, 0, f.size * (2.2 - a * 1.6) / 4 * 3), { tint: [...(f.col || [1, 0.75, 0.4]), 1], unlit: true, alpha: a * 0.8, add: true });
    else if (f.k === 'flash') R.sprite(M.spr, f.x, f.y, f.z, f.size * 2.4, SPR.flash, { tint: [...mix(f.col, [1, 1, 1], 0.4), 1], add: true });
  }
  // regn runt kameran: två lager som faller med olika fart (lådan upprepas var 16:e meter i höjd)
  if (M.rain) drawRain(R, M.rain, v.cam.tgt, t, { cell: 40, height: 16, y0: 14, layers: [[14, 0], [11, 8]], alpha: 0.16, around: [[-1, -1], [0, -1], [1, -1], [-1, 0], [0, 0], [1, 0], [-1, 1], [0, 1], [1, 1]] });   // regn runt kameran: två lager
  if (R.style !== 'gen5') { drawBeams(R, M.cone, M.beams, t, { alpha: 0.045, tint: [0.85, 0.9, 1, 1] }); drawLampCones(R, M.cone, M.lampPos.map(([x, z]) => [x, 3.4, z]), { s: [0.26, 0.021, 0.26], alpha: 0.05, tint: [...LAMP, 1] }); }   // strålkastare i diset och ljuskäglor under lyktorna
  for (const e of s.ents) if (e.kind === 'mech' && !(e.dead > 0)) R.draw(M.pool, model(e.x, 0, e.z, 0, 2.4), { tint: [...RGB[e.team], 1], unlit: true, alpha: 0.28, add: true });
  R.finish();
  return vp;
}
// Kameran: k = 0 rakt ovanifrån och nära, k = 1 lågt bakom roboten och långt fram (ser längre).
// Jaktkamera högt bakom och snett ovanför: roboten långt ner i bilden, vägen framåt syns (k 0 = brant, 1 = låg).
const CAM = { up: [24, 6], back: [15, 22], ahead: [5, 14] };
const lerp = (a, k) => a[0] + (a[1] - a[0]) * k;
// Kameran bakom (yaw = robotens riktning; π = mot fiendens bas, som i demon).
function follow(v, x, z, dt, camK, yaw = Math.PI) {
  v.camK = v.camK == null ? camK : v.camK + (camK - v.camK) * Math.min(1, dt * 8);
  if (v.yaw == null || !v.cam) v.yaw = yaw;
  else { const d = Math.atan2(Math.sin(yaw - v.yaw), Math.cos(yaw - v.yaw)); v.yaw += d * Math.min(1, dt * 3); }   // svänger in bakom med lite eftersläp
  // vågrätt (bredare än hög) står kameran närmare och lägre med smalare synfält, så att roboten inte blir liten
  const near = v.wide ? 0.82 : 1, k = v.camK, up = lerp(CAM.up, k) * near, back = lerp(CAM.back, k) * near, ahead = lerp(CAM.ahead, k), fx = Math.sin(v.yaw + (v.look || 0)), fz = Math.cos(v.yaw + (v.look || 0));   // look: svep åt sidan (se runt)
  const tx = x + fx * ahead, tz = z + fz * ahead;
  if (!v.cam) v.cam = { tgt: [tx, 0, tz], eye: [tx, up, tz], fov: 0.95 };
  v.cam.fov = v.wide ? 0.86 : 0.95;
  const f = Math.min(1, dt * 5), T = v.cam.tgt;
  T[0] += (tx - T[0]) * f; T[2] += (tz - T[2]) * f;
  v.cam.eye = [T[0] - fx * (back + ahead), up, T[2] - fz * (back + ahead)];   // back = avstånd bakom roboten
}

/* ---------- Demon i menyns ruta: datorn mot datorn ---------- */
let demo = null;
function preview(ctx, w, h, t, api) {
  if (!ensure(api.canvas)) { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h); return; }
  if (api.bench && (!demo || demo.bench !== api.bench)) demo = { s: G.create({ ai: [true, true], map: 0, seed: 4242 }), v: newView(), last: t, focus: null, ft: 0, end: 0, bench: api.bench };   // benchmark: alltid samma match
  else if (!api.bench && demo && demo.bench) demo = null;
  if (!demo || (demo.s.winner >= 0 && t - demo.end > 3)) demo = { s: G.create({ ai: [true, true], map: Math.floor(Math.random() * G.MAPS.length), seed: (Math.random() * 1e9) >>> 0 }), v: newView(), last: t, focus: null, ft: 0, end: 0 };
  const d = demo, dt = Math.min(0.1, t - d.last); d.last = t;
  G.useMap(d.s.map);
  for (let i = 0; i < 2; i++) { d.s.events.length = 0; G.step(d.s, dt * 0.9); effects(d.v, d.s); }
  if (d.s.winner >= 0 && !d.end) d.end = t;
  stepView(d.v, d.s, dt);
  // kameran följer något som händer och byter var sjätte sekund
  d.ft -= dt;
  if (d.ft <= 0 || !d.s.ents.includes(d.focus)) { const list = d.s.ents.filter((e) => e.kind !== 'hq' && !(e.dead > 0)); d.focus = list[Math.floor(Math.random() * list.length)] || d.s.mech[0]; d.ft = 6; }
  follow(d.v, d.focus.x, d.focus.z + 3, dt * 0.5, 0.55);
  drawWorld(d.v, d.s, w, h, t);
  ctx.drawImage(R.canvas, 0, 0, w, h);
}

/* ---------- Spelet ---------- */
function start(api) {
  const root = api.root, canvas = api.canvas;
  if (!ensure(canvas)) { root.replaceChildren(el('div', { class: 'sf-panel' }, el('h2', { text: 'Kan inte visa 3D' }), el('p', { text: 'Den här webbläsaren har inte WebGL, som spelet behöver.' }), el('button', { type: 'button', class: 'btn primary', 'data-sf': 'quit', text: 'Till menyn' }))); bindQuit(); return { step() {}, draw() {}, stop() {} }; }
  let camK = api.opt('cam', 4) / 9, pinch = null, sens = Math.max(1, Math.min(10, api.opt('sens', 4) + 1));   // sparas 0–9 (store tillåter 0–9)
  // Styrkänslighet 1–10 (5 = normal): snabbare sväng ju högre.
  const sensK = () => 0.45 + sens * 0.11;
  // motståndarens nivå: börjar högre ju fler matcher du vunnit (vinster minus förluster)
  const rec = api.best() || {}, level = Math.max(0, Math.min(G.CONFIG.maxLevel, (rec.wins || 0) - (rec.losses || 0)));
  let endTimer = 0, s = null, v = newView(), phase = 'brief', msgT = 0, alarmT = 0, joy = null, keys = new Set(), lastShot = 0, endShown = false;
  const ov = el('canvas', { class: 'sf-ov' }), mini = el('canvas', { class: 'sf-mini', width: 64, height: 64, 'aria-hidden': 'true' });   // liten upplösning, förstoras med skarpa pixlar
  const hpFill = el('i');
  const knob = el('i', { class: 'sf-knob' }), dpad = el('div', { class: 'sf-joy', role: 'group', 'aria-label': 'Joystick' }, knob);
  const afford = G.UNITS.map((k) => el('i', { 'data-k': k, 'data-no-tr': '', text: ICON[k] }));   // tänds när du har råd
  const credits = el('b', { 'data-no-tr': '', text: '0' }), bars = [el('i'), el('i')], msg = el('div', { class: 'sf-msg', role: 'status', 'aria-live': 'polite' });
  const buyBtns = G.UNITS.map((k) => el('button', { type: 'button', class: 'sf-buy', 'data-sf': 'buy', 'data-k': k },
    el('span', { class: 'sf-ico', 'data-no-tr': '', text: ICON[k] }), el('span', { text: NAME[k] }), el('b', { 'data-no-tr': '', text: '◆' + G.KINDS[k].cost })));
  const morph = el('button', { type: 'button', class: 'sf-morph', 'data-sf': 'morph', 'aria-label': 'Förvandla' }, el('span', { 'data-no-tr': '', text: '⇄' }), el('small', { text: 'Sväv' }));
  const panel = el('div', { class: 'sf-panel' });
  // tungt vapen och special: knappar ovanför ⇄ med ikon och antal skott kvar
  let load = G.SLOTS.map((k, i) => Math.min(G.WEAPONS[k].length - 1, api.opt('w' + i, 0)));
  let mapI = Math.min(G.MAPS.length - 1, api.opt('map', 0));
  const fireBtns = [1, 2].map((slot) => el('button', { type: 'button', class: 'sf-fire', 'data-sf': 'fire', 'data-slot': slot }, el('span', { class: 'ico' }), el('b', { 'data-no-tr': '', text: '0' }), el('i', { class: 'cd' })));
  function setFireIcons() { const l = s ? s.load[0] : load; fireBtns.forEach((b, i) => { const w = G.WEAPONS[G.SLOTS[i + 1]][l[i + 1]]; b.firstChild.replaceChildren(wIcon(w.id, 26)); b.setAttribute('aria-label', WNAME[w.id]); }); }
  // Kameran: svep på skärmen – upp/ner ändrar vinkeln (sparas), åt sidan ser du dig omkring (glider tillbaka bakom roboten). Även mushjulet.
  const setCam = (k) => { camK = Math.max(0, Math.min(1, k)); api.setOpt('cam', Math.round(camK * 9)); };
  root.replaceChildren(ov,
    el('div', { class: 'sf-top' }, el('button', { type: 'button', class: 'sf-pause', 'data-sf': 'pause', 'aria-label': 'Paus' }, '❚❚'),
      el('span', { class: 'sf-cred' }, el('span', { class: 'sf-cred-n' }, el('span', { 'data-no-tr': '', text: '◆' }), credits), el('span', { class: 'sf-aff', 'aria-hidden': 'true' }, ...afford)),
      el('div', { class: 'sf-bars' }, el('span', { class: 'sf-bar foe' }, el('small', { text: 'Fiendens anfall' }), el('span', { class: 'track' }, bars[1])), el('span', { class: 'sf-bar me' }, el('small', { text: 'Ditt anfall' }), el('span', { class: 'track' }, bars[0])))),
    el('div', { class: 'sf-hp', 'aria-hidden': 'true' }, hpFill), dpad,
    mini, msg, ...fireBtns, morph, el('div', { class: 'sf-bottom' }, ...buyBtns), panel);
  const say = (text, cls = '') => { msg.replaceChildren(el('span', { class: cls, text })); msg.classList.remove('show'); void msg.offsetWidth; msg.classList.add('show'); msgT = 2.6; };

  function briefing() {
    if (!s || s.map !== mapI) { s = G.create({ level, map: mapI, seed: (Math.random() * 1e9) >>> 0 }); v = newView(); }
    follow(v, G.HQ[0].x, G.HQ[0].z - 10, 1, camK);
    phase = 'brief';
    const best = api.best() || {};
    panel.hidden = false;
    panel.replaceChildren(...[el('h2', { class: 'sf-logo', text: 'STÅLFRONT' }),
      el('details', { class: 'sf-how' }, el('summary', { text: 'Så spelar du' }), el('ul', { class: 'sf-rules' },
        el('li', { text: 'Joysticken till vänster: roboten går dit du drar – höger går åt höger, upp går uppåt på skärmen. Kameran står still. Roboten skjuter själv.' }),
        el('li', { text: 'Svep på skärmen: upp och ner ändrar kamerans vinkel, åt sidan ser du dig omkring.' }),
        el('li', { text: 'Du vinner när en av dina stridsvagnar kör in i fiendens bas uppe på kartan.' }),
        el('li', { text: 'Köp stridsvagnar (kör längs vägarna mot fienden) och drönare (vaktar din bas). Poäng får du genom att förstöra fiender.' }),
        el('li', { text: 'Stå bredvid ett grönt torn en stund för att ta det. Fiendens torn kan skjutas sönder.' }),
        el('li', { text: '⇄ växlar mellan gående (tar sig upp på plattan, inte över vatten) och svävande (snabb, över vatten, inte upp på plattan).' }),
        el('li', { text: 'Stationer: gul fyller på ammunition, grön lagar roboten, vit ger dubbel skada en stund.' }))),
      el('h3', { class: 'sf-h3', text: 'Karta' }),
      el('div', { class: 'chips sf-maps', role: 'group', 'aria-label': 'Karta' }, G.MAPS.map((m, j) => el('button', { type: 'button', class: 'chip' + (j === mapI ? ' on' : ''), 'data-sf': 'map', 'data-v': j, 'aria-pressed': String(j === mapI), text: m.name }))),
      el('p', { class: 'muted small', text: G.MAPS[mapI].text }),
      el('h3', { class: 'sf-h3', text: 'Vapen' }),
      ...G.SLOTS.map((k, i) => {
        const w = G.WEAPONS[k][load[i]];
        return el('div', { class: 'sf-slot' },
          el('div', { class: 'sf-slot-head' }, el('small', { text: SLOTNAME[i] }), el('div', { class: 'chips', role: 'group', 'aria-label': SLOTNAME[i] }, G.WEAPONS[k].map((x, j) => el('button', { type: 'button', class: 'chip' + (j === load[i] ? ' on' : ''), 'data-sf': 'weapon', 'data-i': i, 'data-v': j, 'aria-pressed': String(j === load[i]) }, wIcon(x.id, 14), el('span', { text: WNAME[x.id] }))))),
          el('p', { class: 'muted small', text: WTEXT[w.id] + (w.ammo ? ' ' + w.ammo + ' skott.' : '') }));
      }),
      el('label', { class: 'sf-sens' }, el('span', { text: 'Styrkänslighet' }), el('input', { type: 'range', min: '1', max: '10', step: '1', value: String(sens), 'data-sf': 'sens', 'aria-label': 'Styrkänslighet' }), el('b', { 'data-no-tr': '', text: String(sens) })),
      el('p', { class: 'sf-foe' }, el('span', { text: 'Motståndare' }), el('b', { 'data-no-tr': '', text: ' ' + FOE + ' ' }), el('span', { text: 'nivå ' + (level + 1) })),
      best.wins || best.losses ? el('p', { class: 'muted small', text: `Vinster ${best.wins || 0} · förluster ${best.losses || 0}` + (best.best ? ` · snabbaste seger ${clock(best.best)}` : '') }) : null,
      el('div', { class: 'dlg-actions' }, el('button', { type: 'button', class: 'btn', 'data-sf': 'quit', text: 'Till menyn' }), el('button', { type: 'button', class: 'btn primary', 'data-sf': 'go', text: '▶ Starta' }))].filter(Boolean));
  }
  function go() { s = G.create({ level, map: mapI, seed: (Math.random() * 1e9) >>> 0, load }); setFireIcons(); v = newView(); phase = 'play'; endShown = false; panel.hidden = true; api.sfx('start'); foeSays('start'); save(); }
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  // Repliker: texten på skärmen och en radioröst (motståndaren mörk, din ledning ljusare) med lika många stavelser.
  const syl = (x) => Math.round(String(x).split(/\s+/).length * 1.6);
  function foeSays(k) { const l = pick(LINES[k]); say(FOE + ': ' + l, 'foe'); api.sfx('radio'); api.sfx('voiceFoe', syl(l)); }
  function hqSays(text, cls) { say(text, cls); api.sfx('voiceHq', syl(text)); }
  // Matchen sparas (var 5:e sekund, vid paus och när appen göms) och fortsätter när appen öppnas igen.
  let saveT = 5;
  const save = () => { if (phase === 'play' && s && s.winner < 0) api.saveMatch(G.snapshot(s)); };
  function resume(o) {
    const r = G.restore(o); if (!r) { api.clearMatch(); return false; }
    s = r; v = newView(); phase = 'play'; setFireIcons(); endShown = false; panel.hidden = true;
    const m = s.mech[0].dead > 0 ? G.HQ[0] : s.mech[0]; v.cam = null; follow(v, m.x, m.z, 1, camK, Math.PI);
    return true;
  }
  function end() {
    endShown = true; phase = 'end';
    const win = s.winner === 0, st = s.stats[0];
    api.record({ win, time: Math.round(s.t), diff: s.level }); api.clearMatch();
    api.sfx(win ? 'win' : 'lose');
    panel.hidden = false;
    panel.replaceChildren(el('h2', { class: 'sf-logo ' + (win ? 'good' : 'bad'), text: win ? 'SEGER' : 'FÖRLUST' }),
      el('div', { class: 'sf-stats' }, stat('Tid', clock(s.t)), stat('Torn tagna', String(st.caps)), stat('Enheter köpta', String(st.built)), stat('Fiender förstörda', String(st.kills))),
      el('p', { class: 'muted small', text: FOE + ': ' + pick(LINES[win ? 'lose' : 'win']) }),
      el('div', { class: 'dlg-actions' }, el('button', { type: 'button', class: 'btn', 'data-sf': 'quit', text: 'Till menyn' }), el('button', { type: 'button', class: 'btn', 'data-sf': 'brief', text: 'Byt karta' }), el('button', { type: 'button', class: 'btn primary', 'data-sf': 'go', text: 'Spela igen' })));
  }
  const stat = (l, val) => el('div', { class: 'stat' }, el('b', { 'data-no-tr': '', text: val }), el('span', { class: 'muted small', text: l }));

  /* --- knappar --- */
  function onClick(e) {
    const b = e.target.closest('[data-sf]'); if (!b || !root.contains(b)) return;
    e.preventDefault(); api.unlock();
    const a = b.dataset.sf;
    if (a === 'buy' && phase === 'play') { if (G.buy(s, 0, b.dataset.k)) api.sfx('buy'); else { api.sfx('deny'); say(s.credits[0] < G.KINDS[b.dataset.k].cost ? 'För få krediter' : 'Max antal enheter'); } }
    else if (a === 'morph' && phase === 'play') { if (G.transform(s, 0)) api.sfx('morph'); }
    else if (a === 'pause') api.pause();
    else if (a === 'fire' && phase === 'play') shoot(Number(b.dataset.slot));
    else if (a === 'weapon') { const i = Number(b.dataset.i); load[i] = Number(b.dataset.v); api.setOpt('w' + i, load[i]); api.sfx('select'); briefing(); }
    else if (a === 'map') { mapI = Number(b.dataset.v); api.setOpt('map', mapI); api.sfx('select'); briefing(); }
    else if (a === 'brief') { s = null; briefing(); }
    else if (a === 'go') go();
    else if (a === 'quit') api.exit();
  }
  function bindQuit() { root.addEventListener('click', (e) => { if (e.target.closest('[data-sf=quit]')) api.exit(); }); }
  root.addEventListener('click', onClick);
  // svep på planen (ett finger): upp = se längre fram, ner = mer uppifrån; åt sidan = se runt
  // (vriden sida: skärmens y är sidans x och skärmens −x sidans y)
  const page = (e) => (rotated() ? [e.clientY, -e.clientX] : [e.clientX, e.clientY]);
  ov.addEventListener('pointerdown', (e) => { if (pinch || phase !== 'play') return; const [x, y] = page(e); pinch = { id: e.pointerId, x, y, k: camK, look: v.look || 0 }; try { ov.setPointerCapture(e.pointerId); } catch { /* syntetisk */ } });
  ov.addEventListener('pointermove', (e) => {
    if (!pinch || e.pointerId !== pinch.id) return;
    const [x, y] = page(e); setCam(pinch.k + (pinch.y - y) / 220);
    v.look = Math.max(-Math.PI, Math.min(Math.PI, pinch.look - (x - pinch.x) / 140)); v.lookHold = 1.2;
  });
  const drop = (e) => { if (pinch && e.pointerId === pinch.id) pinch = null; };
  ov.addEventListener('pointerup', drop); ov.addEventListener('pointercancel', drop); ov.addEventListener('lostpointercapture', drop);
  root.addEventListener('input', (e) => { const t = e.target; if (t.dataset && t.dataset.sf === 'sens') { sens = Math.max(1, Math.min(10, Number(t.value) || 5)); api.setOpt('sens', sens - 1); t.nextSibling.textContent = String(sens); } });
  ov.addEventListener('wheel', (e) => { e.preventDefault(); setCam(camK - Math.sign(e.deltaY) / 9); }, { passive: false });
  /* --- joysticken (vänster tumme): åt sidan svänger, upp kör fram och ner backar – steglöst, ju längre ut desto mer --- */
  const padAt = (e) => {
    const r = dpad.getBoundingClientRect(), rot = rotated();   // vriden sida: skärmens y är sidans x och tvärtom
    let dx = rot ? (e.clientY - r.top) / r.height * 2 - 1 : (e.clientX - r.left) / r.width * 2 - 1, dy = rot ? (r.right - e.clientX) / r.width * 2 - 1 : (e.clientY - r.top) / r.height * 2 - 1;
    const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; }
    const dz = (u) => (Math.abs(u) < 0.15 ? 0 : Math.sign(u) * (Math.abs(u) - 0.15) / 0.85);   // död zon i mitten
    return { dx: dz(dx), dy: dz(dy), kx: dx, ky: dy };
  };
  const padShow = () => { dpad.classList.toggle('on', !!joy); knob.style.transform = joy ? `translate(${(joy.kx * 50).toFixed(1)}%, ${(joy.ky * 50).toFixed(1)}%)` : ''; };
  dpad.addEventListener('pointerdown', (e) => { e.preventDefault(); if (phase !== 'play') return; api.unlock(); joy = { id: e.pointerId, ...padAt(e) }; try { dpad.setPointerCapture(e.pointerId); } catch { /* syntetisk */ } padShow(); });
  dpad.addEventListener('pointermove', (e) => { if (!joy || e.pointerId !== joy.id) return; Object.assign(joy, padAt(e)); padShow(); });
  const lift = (e) => { if (joy && e.pointerId === joy.id) { joy = null; padShow(); } };
  dpad.addEventListener('pointerup', lift); dpad.addEventListener('pointercancel', lift); dpad.addEventListener('lostpointercapture', lift);
  const kd = (e) => {
    if (document.querySelector('dialog[open]')) return;
    keys.add(e.key.toLowerCase());
    if (phase !== 'play') return;
    if (e.key === ' ') { e.preventDefault(); if (G.transform(s, 0)) api.sfx('morph'); }
    const i = ['1', '2', '3'].indexOf(e.key); if (i >= 0 && G.buy(s, 0, G.UNITS[i])) api.sfx('buy');
    if (e.key.toLowerCase() === 'q') shoot(1); if (e.key.toLowerCase() === 'e') shoot(2);
  };
  const ku = (e) => keys.delete(e.key.toLowerCase());
  addEventListener('keydown', kd); addEventListener('keyup', ku);
  function input() {
    // styrkorset och tangentbordet; styrkänsligheten avgör hur snabbt roboten svänger
    const k = sensK();
    let turn = 0, thrust = 0;
    // joysticken styr dit man drar, sett från kameran (som i början): höger = roboten går åt höger på skärmen.
    // Roboten vänder sig mot riktningen och går när den pekar ditåt; kameran vrider sig inte (0.3.22, användaren).
    if (joy && s && !(s.mech[0].dead > 0)) {
      const yaw = (v.yaw ?? Math.PI) + (v.look || 0), fx = Math.sin(yaw), fz = Math.cos(yaw), mag = Math.min(1, Math.hypot(joy.dx, joy.dy));
      if (mag > 0.05) {
        const wx = -fz * joy.dx - fx * joy.dy, wz = fx * joy.dx - fz * joy.dy, m = s.mech[0];
        const diff = Math.atan2(Math.sin(Math.atan2(wx, wz) - m.ry), Math.cos(Math.atan2(wx, wz) - m.ry));
        return { turn: Math.max(-1.6, Math.min(1.6, -diff * 4 * k)), thrust: mag * Math.max(0, Math.cos(diff)) ** 2 };
      }
    }
    if (keys.has('a') || keys.has('arrowleft')) turn -= 1; if (keys.has('d') || keys.has('arrowright')) turn += 1;
    turn = Math.max(-1, Math.min(1, turn)) * k;
    if (keys.has('w') || keys.has('arrowup')) thrust += 1; if (keys.has('s') || keys.has('arrowdown')) thrust -= 1;
    return { turn, thrust };
  }
  /* --- ljud och meddelanden från händelserna --- */
  function shoot(slot) {
    if (G.fireWeapon(s, 0, slot)) return;
    api.sfx('deny');
    const i = slot - 1;
    say(s.ammo[0][i] < 1 ? 'Slut – fylls på med tiden och snabbt vid ditt HQ' : slot === 1 && !(s.wcd[0][i] > 0) ? 'Inget mål inom räckhåll' : 'Laddar…');
  }
  function react(t) {
    const me = s.mech[0];
    for (const e of s.events) {
      const near = Math.hypot(e.x - me.x, e.z - me.z) < 22;
      if (e.k === 'shot' && near && t - lastShot > 0.07) { lastShot = t; api.sfx(e.kind === 'tank' || e.kind === 'hq' ? 'cannon' : 'zap', e.team === 0 ? 1 : 0.7); }
      else if (e.k === 'weapon' && near) api.sfx(e.w === 'minor' ? 'select' : e.w === 'stor' ? 'morph' : 'cannon', e.team === 0 ? 1 : 0.7);
      else if (e.k === 'zap' && near && t - lastShot > 0.07) { lastShot = t; api.sfx('zap', e.team === 0 ? 1 : 0.7); }
      else if (e.k === 'blast' && near) api.sfx('boom');
      else if (e.k === 'vent' && near) api.sfx('flame');
      else if (e.k === 'boom' && (near || e.kind === 'hq')) api.sfx(e.kind === 'mech' || e.kind === 'hq' ? 'bigboom' : 'boom');
      else if (e.k === 'cap') { api.sfx(e.team === 0 ? 'cap' : 'lost'); if (e.team === 0) hqSays('Torn taget!', 'good'); else foeSays('cap'); }
      else if (e.k === 'towerdown') { if (e.team === 0) hqSays('Ditt torn är sönderskjutet', 'bad'); else if (e.team === 1) foeSays('lost'); }
      else if (e.k === 'boom' && e.kind === 'mech') { if (e.team === 0) { say('Roboten förstörd – tillbaka om 6 s', 'bad'); setTimeout(() => phase === 'play' && foeSays('kill'), 1400); } else say(FOE + ' nedskjuten!', 'good'); }
      else if (e.k === 'respawn') { if (e.team === 0) say('Roboten är tillbaka'); else foeSays('respawn'); }
      else if (e.k === 'pickup' && e.team === 0) { api.sfx('buy'); say(e.type === 'ammo' ? 'Ammunition påfylld' : e.type === 'repair' ? 'Roboten lagad' : 'Dubbel skada i 15 s', 'good'); }
      else if (e.k === 'buy' && e.team === 0) hqSays(e.kind === 'tank' ? 'Stridsvagn på väg' : 'Drönare vaktar basen');
      else if (e.k === 'shot' && e.team === 1 && e.kind === 'tank' && t - alarmT > 12 && Math.hypot(e.x - G.HQ[0].x, e.z - G.HQ[0].z) < 20) { alarmT = t; api.sfx('alarm'); hqSays('Fiendens stridsvagnar vid din bas!', 'bad'); }
    }
  }
  /* --- toppraden, knapparna och kartan --- */
  function hud() {
    credits.textContent = String(Math.floor(s.credits[0]));
    for (const tm of [0, 1]) bars[tm].style.width = (G.progress(s, tm) * 100).toFixed(1) + '%';
    const me0 = s.mech[0], hpk = me0.dead > 0 ? 0 : Math.max(0, me0.hp / me0.max);
    hpFill.style.width = (hpk * 100).toFixed(1) + '%'; hpFill.parentNode.classList.toggle('low', hpk < 0.3);
    for (const b of buyBtns) b.classList.toggle('poor', s.credits[0] < G.KINDS[b.dataset.k].cost);
    for (const a of afford) a.classList.toggle('ok', s.credits[0] >= G.KINDS[a.dataset.k].cost);
    bars[1].parentNode.parentNode.classList.toggle('crit', G.progress(s, 1) > 0.75);
    const m = s.mech[0];
    fireBtns.forEach((b, i) => {
      const w = G.WEAPONS[G.SLOTS[i + 1]][s.load[0][i + 1]], n = s.ammo[0][i];
      if (b.children[1].textContent !== String(n)) b.children[1].textContent = String(n);
      b.classList.toggle('empty', n < 1); b.style.setProperty('--cd', String(s.wcd[0][i] / w.cd));
    });
    morph.classList.toggle('hover', m.mode === 'hover'); morph.lastChild.textContent = m.mode === 'walk' ? 'Sväv' : 'Gå';
    // Fyrkantig radar (64 px, förstoras med skarpa pixlar) som vrids med kameran: du i mitten, framåt uppåt.
    // Röd = fiender (blinkar), blå = dina, grön = neutrala torn, gul = stationer. Det som är utanför hamnar på kanten.
    const c = mini.getContext('2d'), W = mini.width, R0 = W / 2, sc = R0 / (G.MAP.hh * 0.95), me = m.dead > 0 ? G.HQ[0] : m, yaw = (v.yaw ?? Math.PI) + (v.look || 0), fs = Math.sin(yaw), fc = Math.cos(yaw);
    const blink = (performance.now() / 260 | 0) % 2;
    const P = (x, z, edge) => { const dx = x - me.x, dz = z - me.z; let rx = (dx * -fc + dz * fs) * sc, ry = -(dx * fs + dz * fc) * sc; const mx = R0 - 3; if (edge) { const k = Math.max(Math.abs(rx), Math.abs(ry)); if (k > mx) { rx *= mx / k; ry *= mx / k; } } return [Math.round(R0 + rx), Math.round(R0 + ry)]; };
    c.clearRect(0, 0, W, W); c.fillStyle = 'rgba(6,9,12,.72)'; c.fillRect(0, 0, W, W);
    c.fillStyle = 'rgba(120,150,140,.14)'; for (let i = 8; i < W; i += 8) { c.fillRect(i, 0, 1, W); c.fillRect(0, i, W, 1); }   // rutnät
    c.fillStyle = 'rgba(40,90,150,.45)';   // vattnet
    for (const r of G.WATER) { c.beginPath(); for (const [x, z] of [[r.x0, r.z0], [r.x1, r.z0], [r.x1, r.z1], [r.x0, r.z1]]) c.lineTo(...P(Math.max(-G.MAP.hw, Math.min(G.MAP.hw, x)), Math.max(-G.MAP.hh, Math.min(G.MAP.hh, z)))); c.fill(); }
    c.strokeStyle = 'rgba(150,160,150,.35)'; c.lineWidth = 2; c.beginPath();
    for (const [i, j] of G.ROADS) { c.moveTo(...P(G.NODES[i].x, G.NODES[i].z)); c.lineTo(...P(G.NODES[j].x, G.NODES[j].z)); } c.stroke();
    const dot = (x, y, r, col) => { c.fillStyle = col; c.fillRect(x - r, y - r, r * 2, r * 2); };
    for (const st of s.pickups) if (st.cd <= 0) { const [x, y] = P(st.x, st.z, true); dot(x, y, 1.5, '#ffd23f'); }
    for (const h of G.HAZARDS) { const [x, y] = P(h.x, h.z); dot(x, y, 1, G.ventOn(h, s.t) ? '#ff7a1a' : '#7a4a2a'); }
    for (const p of s.posts) { if (p.down > 0) continue; const [x, y] = P(p.x, p.z, true); dot(x, y, 2.5, p.owner < 0 ? '#45ff6a' : p.owner === 0 ? '#3d8bff' : '#ff3b2e'); }
    for (const e of s.ents) {
      if (e.dead > 0 || e === m) continue;
      const foe = e.team === 1; if (foe && blink && e.kind !== 'hq') continue;
      const r = e.kind === 'hq' ? 3 : e.kind === 'mech' ? 2.5 : 1, [x, y] = P(e.x, e.z, e.kind === 'hq' || e.kind === 'mech');
      dot(x, y, r, foe ? '#ff3b2e' : '#3d8bff');
    }
    c.fillStyle = '#e8fff0'; c.fillRect(R0 - 1, R0 - 4, 2, 2); c.fillRect(R0 - 2, R0 - 2, 4, 2); c.fillRect(R0 - 3, R0, 6, 2);   // du (pil i pixlar)
    c.strokeStyle = 'rgba(160,180,170,.7)'; c.lineWidth = 1; c.strokeRect(0.5, 0.5, W - 1, W - 1);
  }
  // Mätare ovanför enheter, ringen som visar hur långt en utpost tagits, styrspaken.
  function overlay(vp, w, h, t) {
    const dpr = Math.min(2, self.devicePixelRatio || 1);
    if (ov.width !== Math.round(w * dpr)) { ov.width = Math.round(w * dpr); ov.height = Math.round(h * dpr); }
    const c = ov.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, h);
    for (const e of [...s.ents, ...s.posts]) {
      if (e.dead > 0 || e.down > 0 || e.kind === 'hq' || e.owner === -1 || (e.hp >= e.max && e.kind !== 'mech')) continue;
      const p = toScreen(vp, e.x, (e.y || 0) + (e.kind === 'tower' ? 4.2 : e.kind === 'mech' ? (e.fly ? 1.8 : 3.4) : 2), e.z, w, h); if (!p) continue;
      const bw = e.kind === 'tower' ? 50 : e.kind === 'mech' ? 40 : 24;
      c.fillStyle = 'rgba(0,0,0,.6)'; c.fillRect(p[0] - bw / 2 - 1, p[1] - 1, bw + 2, 6);
      c.fillStyle = e.team === 0 ? '#6fb0ff' : '#ff7a6b'; c.fillRect(p[0] - bw / 2, p[1], bw * Math.max(0, e.hp / e.max), 4);
    }
    for (const p of s.posts) {
      if (Math.abs(p.c) < 0.01 || Math.abs(p.c) >= 1) continue;
      const q = toScreen(vp, p.x, p.y + 4.2, p.z, w, h); if (!q) continue;
      c.lineWidth = 4; c.strokeStyle = 'rgba(0,0,0,.55)'; c.beginPath(); c.arc(q[0], q[1], 14, 0, 7); c.stroke();
      c.strokeStyle = p.c > 0 ? '#6fb0ff' : '#ff7a6b'; c.beginPath(); c.arc(q[0], q[1], 14, -Math.PI / 2, -Math.PI / 2 + Math.abs(p.c) * Math.PI * 2); c.stroke();
    }
    // blixtar (blixtkanonen): sicksackande linjer mellan punkterna
    for (const f of v.fx) if (f.k === 'zap') {
      const P = f.pts.map(([x, y, z]) => toScreen(vp, x, y, z, w, h)); if (P.some((p) => !p)) continue;
      let r = f.seed; const rnd = () => ((r = (r * 9301 + 49297) % 233280) / 233280 - 0.5);
      for (const [lw, col] of [[6, 'rgba(80,200,255,.35)'], [2.5, 'rgba(230,250,255,.95)']]) {
        c.strokeStyle = col; c.lineWidth = lw; c.beginPath(); r = f.seed; c.moveTo(P[0][0], P[0][1]);
        for (let i = 1; i < P.length; i++) { const [ax, ay] = P[i - 1], [bx, by] = P[i]; for (let k = 1; k <= 5; k++) { const u = k / 5, j = k < 5 ? 14 : 0; c.lineTo(ax + (bx - ax) * u + rnd() * j, ay + (by - ay) * u + rnd() * j); } }
        c.stroke();
      }
    }
    const me = s.mech[0];
    // siktet: hörn runt det roboten skjuter på
    const tg = me.tgt && !(me.dead > 0) && (s.ents.find((e) => e.id === me.tgt) || s.posts.find((p) => p.id === me.tgt));
    if (tg) {
      // låsningens laser: blinkande linje från roboten till målet
      const a = toScreen(vp, me.x, (me.y || 0) + 1.8, me.z, w, h), b = toScreen(vp, tg.x, (tg.y || 0) + 0.9, tg.z, w, h);
      if (a && b && Math.sin(t * 30) > -0.3) { c.strokeStyle = 'rgba(255,60,60,.75)'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke(); }
      const p = toScreen(vp, tg.x, (tg.y || 0) + (tg.kind === 'tower' ? 2 : 0.9), tg.z, w, h);
      if (p) {
        const r = (tg.kind === 'tower' ? 24 : 15) + Math.sin(t * 8) * 1.5, k = r * 0.45;
        c.strokeStyle = 'rgba(190,255,120,.9)'; c.lineWidth = 2; c.beginPath();
        for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const x = p[0] + sx * r, y = p[1] + sy * r; c.moveTo(x, y - sy * k); c.lineTo(x, y); c.lineTo(x - sx * k, y); }
        c.stroke();
      }
    }
    if (me.dead > 0) { c.fillStyle = 'rgba(0,0,0,.45)'; c.fillRect(0, h * 0.42, w, 44); c.fillStyle = '#fff'; c.font = '800 18px system-ui'; c.textAlign = 'center'; c.fillText(api.tr('Tillbaka om') + ' ' + Math.ceil(me.dead) + ' s', w / 2, h * 0.42 + 28); }
  }
  const saved = api.loadMatch();
  if (!(saved && resume(saved))) briefing();
  let simT = 0, stepN = null;
  // Ljud som hör till din robot: tunga steg när den går (två per gångcykel), turbinen när den svävar, och musiken.
  function sounds() {
    api.music();
    const m = s.mech[0]; if (m.dead > 0) return;
    if (m.mode === 'walk') {
      const a = v.anim.get(m.id), n = a ? Math.floor(a.ph / Math.PI) : 0;
      if (stepN !== null && n !== stepN && m.moving) api.sfx('step', 0.8 + Math.random() * 0.3);
      stepN = n;
    } else { const sp = Math.min(1, Math.hypot(m.vx || 0, m.vz || 0) / G.KINDS.mech.hover.spd); api.loop('hover', 0.5 + sp * 0.5, sp); }
  }
  return {
    step(dt) {
      if (s) G.useMap(s.map);
      if (phase === 'play') {
        s.events.length = 0; G.step(s, dt, input()); effects(v, s); react(simT += dt);
        if (s.winner >= 0 && !endShown && !endTimer) { const m = s; endTimer = setTimeout(() => { endTimer = 0; if (!endShown && s === m) end(); }, 1800); }   // en timer (förr en per bildruta)
        if ((saveT -= dt) <= 0) { saveT = 5; save(); }
        sounds();
      } else if (phase === 'end') { s.events.length = 0; G.step(s, dt); effects(v, s); }
      stepView(v, s, dt);
      if (msgT > 0 && (msgT -= dt) <= 0) msg.classList.remove('show');
      const m = s.mech[0], at = m.dead > 0 ? G.HQ[0] : m;
      if (!pinch && v.look) { v.lookHold = (v.lookHold || 0) - dt; if (v.lookHold <= 0) { v.look *= Math.max(0, 1 - dt * 2.5); if (Math.abs(v.look) < 0.01) v.look = 0; } }   // glider tillbaka bakom roboten
      follow(v, at.x, at.z, dt, camK, Math.PI);   // kameran står still i riktning mot fienden (joysticken styr i skärmens riktningar)
    },
    draw(w, h, t, px) {
      const vp = drawWorld(v, s, Math.max(1, Math.round(w * px)), Math.max(1, Math.round(h * px)), t);
      overlay(vp, w, h, t); hud();
    },
    save, resumed: !!(saved && phase === 'play'),
    stop() { removeEventListener('keydown', kd); removeEventListener('keyup', ku); root.removeEventListener('click', onClick); },
    get state() { return s; }, get view() { return v; }, get phase() { return phase; },
  };
}
const clock = (sec) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;

export const STALFRONT = {
  id: 'stalfront', name: 'Stålfront', genre: 'Strategi · robot', color: '#e0482c',
  blurb: 'Kör din robot, ta utposter, köp enheter och förstör fiendens högkvarter.',
  preview, start,
};
