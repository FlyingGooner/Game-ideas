import { MAPS } from './maps.js';
// games/stalfront/sim.js – Stålfront: ren simulering utan DOM (testas i Node). Två lag: 0 = du (nere, z > 0), 1 = fienden (uppe).
// Byggd efter användarens spelidé (action-strategi): styr din robot själv och köp stridsvagnar som kör längs två vägar mot fiendens bas
// och drönare som försvarar din egen. Vinst: en av dina stridsvagnar når fiendens bas. Tre neutrala torn i mitten tas genom att
// stå bredvid dem; fiendens torn kan skjutas sönder och blir då neutrala. Poäng tjänas mest genom att förstöra fiender.
// Gående robot: tar sig upp på plattan i mitten via ramperna men inte över floderna (bara broarna). Svävläge: snabb, glider,
// åker över vatten men kommer inte upp på plattan. Motståndaren är en flygande farkost som blir starkare varje gång den skjuts ner.

// Kartorna ligger i maps.js (fem stycken, valda före matchen). useMap(i) byter de delade variablerna nedan; create() och
// restore() gör det själva. Vägnätet är detsamma på alla kartor: 0 = din bas, 1 = fiendens bas, 2–4 västra vägen (söder → norr),
// 5–7 östra vägen, 8 = mitten. Tornen står på 3, 8 och 6.
export { MAPS };
export const ROADS = [[0, 2], [2, 3], [3, 4], [4, 1], [0, 5], [5, 6], [6, 7], [7, 1], [3, 8], [8, 6]];
export const LANES = [[0, 2, 3, 4, 1], [0, 5, 6, 7, 1]];   // stridsvagnarnas två vägar (från lag 0:s håll); lag 1 kör dem baklänges
// (Samma arrayer och objekt hela tiden – innehållet byts. Enfilsbygget kopierar exporterna en gång, så de får inte bytas ut.)
export const MAP = { hw: 0, hh: 0 }, HQ = [], NODES = [], POSTS = [], WATER = [], PLATS = [], STATIONS = [], HAZARDS = [];
let mapId = -1;
const fill = (arr, items) => { arr.length = 0; arr.push(...items); };
export function useMap(i) {
  i = Math.max(0, Math.min(MAPS.length - 1, Math.round(Number(i)) || 0));
  if (i === mapId) return i;
  const m = MAPS[i]; mapId = i;
  MAP.hw = m.hw; MAP.hh = m.hh; fill(HQ, m.HQ); fill(NODES, [HQ[0], HQ[1], ...m.nodes]); fill(POSTS, [NODES[3], NODES[8], NODES[6]]);
  fill(WATER, m.water); fill(PLATS, m.plats); fill(STATIONS, m.stations); fill(HAZARDS, m.hazards);
  return i;
}
useMap(0);

export const KINDS = {
  mech: { hp: 340, r: 0.9, range: 8, air: true, walk: { spd: 4.9, dmg: 13, rate: 0.3, turn: 2.6, grip: 12 }, hover: { spd: 10.5, dmg: 6, rate: 0.3, turn: 3.4, grip: 2.6 }, fly: { spd: 8, dmg: 9, rate: 0.32, turn: 3, grip: 4 } },
  tank: { hp: 240, r: 0.9, spd: 2.6, dmg: 18, rate: 1, range: 6.5, air: false, cost: 30 },
  drone: { hp: 70, r: 0.7, spd: 7.5, dmg: 7, rate: 0.45, range: 6, air: true, cost: 20, fly: true },
  hq: { hp: 1, r: 3.2, range: 13, dmg: 45, rate: 0.5, air: true },   // baskanonen: en ensam stridsvagn kommer inte igenom
  tower: { hp: 320, r: 1.4, range: 9, dmg: 10, rate: 0.6, air: true },
};
export const UNITS = ['tank', 'drone'];
// Robotens vapen: väljs före matchen, ett per fack. Kanonen skjuter själv på det roboten låst; tungt och special avfyras med
// knapparna och har ammunition som fylls på långsamt, snabbt vid egen bas och direkt vid en ammunitionsstation.
export const WEAPONS = {
  gun: [
    { id: 'puls', mul: 1, rate: 1, range: 8 },                  // pulskanon: jämn eld
    { id: 'sprid', mul: 0.5, rate: 1.35, range: 6.5, n: 3 },    // spridare: upp till tre mål samtidigt
    { id: 'blixt', mul: 0.8, rate: 1.1, range: 6.5, chain: 4 }, // blixtkanon: träffar direkt och hoppar vidare till en fiende till
  ],
  heavy: [
    { id: 'raket', dmg: 38, n: 2, range: 14, ammo: 12, cd: 1.2, spd: 17, regen: 7 },   // två målsökande raketer
    { id: 'slag', dmg: 105, n: 1, range: 12, ammo: 8, cd: 1.6, spd: 36, regen: 9 },    // slagkanon: en tung granat
  ],
  special: [
    { id: 'morsare', dmg: 75, r: 4.5, range: 16, ammo: 5, cd: 2.5, regen: 14 },   // mörsare: granat i båge över hinder
    { id: 'minor', dmg: 95, r: 3.5, ammo: 6, cd: 0.8, regen: 12, max: 6 },        // minor: läggs bakom roboten
    { id: 'stor', r: 8, stun: 3, ammo: 3, cd: 4, regen: 20 },                     // störpuls: fiender runt roboten stannar en stund
  ],
};
export const SLOTS = ['gun', 'heavy', 'special'];
export const CONFIG = {
  start: 30, income: 0.6, bounty: { tank: 10, drone: 6, mech: 25, tower: 12 }, cap: 3.6, capTime: 2.5, towerDown: 8,
  respawn: 6, heal: 30, healR: 9, breach: 4.6, maxUnits: { tank: 8, drone: 6 }, hoverTaken: 1.25, shotSpd: 26,
  lock: 0.7, station: 45, power: 15, maxLevel: 12, vent: { period: 8, on: 2.2, r: 2.3, dmg: 40 }, firstWave: 40, overtime: 480,
};
// Hjältens styrka efter nivå (motståndaren går upp en nivå varje gång den skjuts ner, och börjar högre ju fler matcher du vunnit).
export const levelMul = (lvl) => ({ hp: 1 + 0.15 * lvl, dmg: 1 + 0.12 * lvl });

// Slumptal i tillståndet (s.rs), så att en sparad match fortsätter likadant.
const rand = (s) => ((s.rs = (s.rs * 1664525 + 1013904223) >>> 0) / 2 ** 32);
export function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32); }
const d2 = (a, b) => (a.x - b.x) ** 2 + (a.z - b.z) ** 2;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const loadOf = (l) => SLOTS.map((k, i) => clamp(Math.round(Number(l && l[i]) || 0), 0, WEAPONS[k].length - 1));

// Avstånd från punkten p till sträckan a–b
function segDist(p, a, b) {
  const dx = b.x - a.x, dz = b.z - a.z, t = clamp(((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz), 0, 1);
  return Math.hypot(p.x - a.x - dx * t, p.z - a.z - dz * t);
}
// Kortaste avståndet från ett hus (rektangel) till någon vägs mittlinje.
function roadGap(b) {
  let best = Infinity;
  for (const [i, j] of ROADS) {
    const a = NODES[i], c = NODES[j], dx = c.x - a.x, dz = c.z - a.z, t = clamp(((b.x - a.x) * dx + (b.z - a.z) * dz) / (dx * dx + dz * dz), 0, 1);
    const vx = b.x - a.x - dx * t, vz = b.z - a.z - dz * t, l = Math.hypot(vx, vz) || 1e-6;
    best = Math.min(best, l - (Math.abs(vx) / l * b.w + Math.abs(vz) / l * b.d) / 2);
  }
  return best;
}
export const nearRoad = (p, w) => ROADS.some(([i, j]) => segDist(p, NODES[i], NODES[j]) < w);
// Terrängen: vatten (inte vid broarna och inte under plattor), plattornas höjd (ramperna lutar).
export function inWater(x, z) { return WATER.some((r) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1) && !nearRoad({ x, z }, 2.2) && heightAt(x, z) <= 0; }
export function heightAt(x, z) {
  let h = 0;
  for (const p of PLATS) {
    const dx = x - p.x, dz = z - p.z;
    if (Math.abs(dx) <= p.w && Math.abs(dz) <= p.d) { h = Math.max(h, p.h); continue; }
    for (const r of p.ramps) {
      const hw = r.ax === 'x' ? p.w : p.d, u = (r.ax === 'x' ? dx : dz) * r.sg, v = (r.ax === 'x' ? dz : dx) - (r.o || 0);
      if (u > hw && u <= hw + r.len && Math.abs(v) <= r.rw) h = Math.max(h, p.h * (1 - (u - hw) / r.len));
    }
  }
  return h;
}
// Plattornas och rampernas yttre rektanglar [x0, z0, x1, z1] (för husen och ritningen).
export function platRects() {
  const out = [];
  for (const p of PLATS) {
    out.push([p.x - p.w, p.z - p.d, p.x + p.w, p.z + p.d]);
    for (const r of p.ramps) {
      const hw = r.ax === 'x' ? p.w : p.d, a = hw * r.sg, b = (hw + r.len) * r.sg, o = r.o || 0;
      out.push(r.ax === 'x' ? [p.x + Math.min(a, b), p.z + o - r.rw, p.x + Math.max(a, b), p.z + o + r.rw] : [p.x + o - r.rw, p.z + Math.min(a, b), p.x + o + r.rw, p.z + Math.max(a, b)]);
    }
  }
  return out;
}
// Gasventilerna flammar upp en stund varje period (fasen ph; speglade ventiler flammar samtidigt).
export const ventOn = (h, t) => ((t + h.ph) % CONFIG.vent.period + CONFIG.vent.period) % CONFIG.vent.period < CONFIG.vent.on;
// Hus: slumpas med frö, aldrig på vägar, floder, plattan, stationer eller nära baser; speglade (x, z) → (-x, -z) så att kartan är rättvis.
export function buildings() {
  const P = MAPS[mapId].bld, R = rng(P.seed), out = [], rects = platRects(), plaza = MAPS[mapId].plaza || 0;
  const hit = (b, r, m) => b.x + b.w / 2 + m > r[0] && b.x - b.w / 2 - m < r[2] && b.z + b.d / 2 + m > r[1] && b.z - b.d / 2 - m < r[3];
  for (const f of MAPS[mapId].fixed) out.push({ ...f });
  for (let z = -(MAP.hh - 2); z <= 0; z += P.step) for (let x = -(MAP.hw - 2); x <= MAP.hw - 2; x += P.step) {
    if (R() < P.skip) continue;
    const w = P.w + R() * P.wv, d = P.w + R() * P.wv, h = P.h + R() * R() * P.hv, b = { x: x + (R() - 0.5) * 1.5, z: z + (R() - 0.5) * 1.5, w, d, h };
    const pad = Math.hypot(w, d) / 2 + 2.6;
    if (Math.abs(b.z) < 2 && b.x > 0) continue;   // mittraden: bara ena halvan, speglas
    b.w = Math.min(w, 2 * (MAP.hw - 0.5 - Math.abs(b.x))); b.d = Math.min(d, 2 * (MAP.hh - 0.5 - Math.abs(b.z)));   // kanthusen krymps så att de får plats
    if (b.w < 1.6 || b.d < 1.6) continue;
    if (NODES.some((n, i) => Math.hypot(n.x - b.x, n.z - b.z) < pad + (i < 2 ? 5 : 1.5))) continue;   // fritt runt baserna och tornen
    if (roadGap(b) < 2.9) continue;
    if (WATER.some((r) => hit(b, [r.x0, r.z0, r.x1, r.z1], 1)) || rects.some((r) => hit(b, r, 1.5))) continue;
    if ([...STATIONS, ...HAZARDS].some((st) => Math.hypot(st.x - b.x, st.z - b.z) < pad + 1.5)) continue;
    if (Math.hypot(b.x, b.z) < plaza + pad - 2 || out.some((o) => o.style && hit(b, [o.x - o.w / 2, o.z - o.d / 2, o.x + o.w / 2, o.z + o.d / 2], 1.5))) continue;
    if (roadGap(b) < 6 || Math.abs(b.x) < 9) b.h = Math.min(b.h, 3 + R() * 1.5);   // låga hus vid vägarna och i mittstråket: fri sikt framåt (kartspecen)
    out.push(b, { ...b, x: -b.x, z: -b.z });
  }
  return out;
}
// Knuffa ut en cirkel ur husen (glider längs väggarna).
function collide(e, blds) {
  for (const b of blds) {
    const nx = clamp(e.x, b.x - b.w / 2, b.x + b.w / 2), nz = clamp(e.z, b.z - b.d / 2, b.z + b.d / 2), dx = e.x - nx, dz = e.z - nz, dd = dx * dx + dz * dz;
    if (dd < e.r * e.r) {
      if (dd > 1e-9) { const k = (e.r - Math.sqrt(dd)) / Math.sqrt(dd); e.x += dx * k; e.z += dz * k; }
      else { const ox = b.w / 2 - Math.abs(e.x - b.x), oz = b.d / 2 - Math.abs(e.z - b.z); if (ox < oz) e.x += Math.sign(e.x - b.x || 1) * (ox + e.r); else e.z += Math.sign(e.z - b.z || 1) * (oz + e.r); }
    }
  }
  e.x = clamp(e.x, -MAP.hw + e.r, MAP.hw - e.r); e.z = clamp(e.z, -MAP.hh + e.r, MAP.hh - e.r);
}
// Får hjälten stå här? Gående: inte i vatten, inte klättra mer än en ramp. Svävare: inte upp på plattan eller ramperna.
function passable(m, x, z) {
  if (m.fly) return true;
  if (m.mode === 'hover') return heightAt(x, z) < 0.05;
  return !inWater(x, z) && heightAt(x, z) - heightAt(m.x, m.z) <= 0.6;
}
function moveHero(s, m, dx, dz) {
  if (passable(m, m.x + dx, m.z + dz)) { m.x += dx; m.z += dz; }
  else if (passable(m, m.x + dx, m.z)) { m.x += dx; m.vz = 0; }
  else if (passable(m, m.x, m.z + dz)) { m.z += dz; m.vx = 0; }
  else { m.vx = 0; m.vz = 0; }
  if (!m.fly) { const x0 = m.x, z0 = m.z; collide(m, s.blds); if (!passable(m, m.x, m.z)) { m.x = x0; m.z = z0; } }
  else { m.x = clamp(m.x, -MAP.hw, MAP.hw); m.z = clamp(m.z, -MAP.hh, MAP.hh); }
  m.y = m.fly ? 3.4 : m.mode === 'walk' ? heightAt(m.x, m.z) : 0;
}

// Kortaste vägen i vägnätet (Dijkstra, nio noder)
const ADJ = NODES.map((_, i) => ROADS.flatMap(([a, b]) => (a === i ? [b] : b === i ? [a] : [])));
export function route(from, to) {
  const dist = NODES.map(() => Infinity), prev = NODES.map(() => -1), done = new Set(); dist[from] = 0;
  while (done.size < NODES.length) {
    let u = -1; for (let i = 0; i < NODES.length; i++) if (!done.has(i) && (u < 0 || dist[i] < dist[u])) u = i;
    if (dist[u] === Infinity) break; done.add(u);
    for (const v of ADJ[u]) { const nd = dist[u] + Math.sqrt(d2(NODES[u], NODES[v])); if (nd < dist[v]) { dist[v] = nd; prev[v] = u; } }
  }
  const path = []; for (let v = to; v >= 0 && v !== from; v = prev[v]) path.unshift(v);
  return { path, len: dist[to] };
}
const nearestNode = (p) => { let best = 0; for (let i = 1; i < NODES.length; i++) if (d2(p, NODES[i]) < d2(p, NODES[best])) best = i; return best; };
const laneOf = (team, lane) => (team ? LANES[lane].slice().reverse() : LANES[lane]).slice(1);
// Hur långt lagets längst komna stridsvagn har kommit mot fiendens bas (0–1), för mätarna.
export function progress(s, team) {
  const from = HQ[team], to = HQ[1 - team], L = Math.hypot(to.x - from.x, to.z - from.z);
  let best = 0;
  for (const e of s.ents) if (e.kind === 'tank' && e.team === team) best = Math.max(best, 1 - Math.hypot(e.x - to.x, e.z - to.z) / L);
  return clamp(best, 0, 1);
}

/* ---------- Ett nytt spel ---------- */
// opts: {level: motståndarens nivå 0–12, ai: [lag 0 styrs av datorn?, lag 1], seed, load: dina vapen, load1: datorns}
export function create(opts = {}) {
  const map = useMap(opts.map ?? 0);
  const s = {
    map, t: 0, id: 1, level: clamp(Math.round(opts.level ?? 0), 0, CONFIG.maxLevel), ai: opts.ai || [false, true], seed: opts.seed ?? 1, blds: buildings(),
    credits: [CONFIG.start, CONFIG.start], ents: [], shots: [], lobs: [], mines: [], events: [], winner: -1,
    stats: [{ built: 0, kills: 0, caps: 0, lost: 0 }, { built: 0, kills: 0, caps: 0, lost: 0 }], think: [0, 0.7], laneNext: [1, 0], laneT: [-99, -99],
  };
  s.rs = s.seed >>> 0 || 1;
  s.lvl = [s.ai[0] && s.ai[1] ? s.level : 0, s.level];
  s.posts = POSTS.map((p, i) => ({ id: s.id++, kind: 'tower', x: p.x, z: p.z, y: heightAt(p.x, p.z), r: KINDS.tower.r, team: -1, owner: -1, c: 0, hp: KINDS.tower.hp, max: KINDS.tower.hp, down: 0, cd: 0, i }));
  s.pickups = STATIONS.map((st) => ({ ...st, cd: 0 }));
  s.load = [loadOf(opts.load), loadOf(opts.load1 || [Math.floor(rand(s) * 3), Math.floor(rand(s) * 2), Math.floor(rand(s) * 2)])];
  s.ammo = s.load.map((l) => [WEAPONS.heavy[l[1]].ammo, WEAPONS.special[l[2]].ammo]);
  s.wcd = [[0, 0], [0, 0]]; s.regen = [[0, 0], [0, 0]];
  s.mech = [];
  for (const team of [0, 1]) {
    add(s, { kind: 'hq', team, x: HQ[team].x, z: HQ[team].z });
    const fly = team === 1, mul = levelMul(s.lvl[team]).hp;
    s.mech[team] = add(s, { kind: 'mech', team, fly, x: HQ[team].x + (team ? -4 : 4), z: HQ[team].z + (team ? 6 : -6), y: fly ? 3.4 : 0, mode: fly ? 'fly' : 'walk', aim: team ? 0 : Math.PI, mx: 0, mz: 0, vx: 0, vz: 0, dead: 0, power: 0, hp: KINDS.mech.hp * mul, max: KINDS.mech.hp * mul });
  }
  return s;
}
function add(s, e) {
  const k = KINDS[e.kind];
  const ent = { id: s.id++, hp: k.hp, max: k.hp, r: k.r, cd: 0, ry: e.team ? 0 : Math.PI, y: k.fly ? 3 : 0, hit: 0, ...e };
  s.ents.push(ent); return ent;
}
// Köp en enhet vid basen. Stridsvagnar turas om mellan vägarna. → true om det gick.
export function buy(s, team, kind) {
  const k = KINDS[kind];
  if (!UNITS.includes(kind) || s.winner >= 0 || s.credits[team] < k.cost) return false;
  if (s.ents.filter((e) => e.team === team && e.kind === kind).length >= CONFIG.maxUnits[kind]) return false;
  s.credits[team] -= k.cost;
  const h = HQ[team];
  if (kind === 'tank') {   // stridsvagnar som köps tätt (inom 4 s) kör ihop på samma väg; annars byts vägen
    if (s.t - (s.laneT[team] ?? -99) > 4) s.laneNext[team] = 1 - s.laneNext[team];
    s.laneT[team] = s.t;
    const lane = s.laneNext[team], n = s.ents.filter((e) => e.team === team && e.kind === 'tank' && e.wp === 0).length;
    add(s, { kind, team, x: h.x + (lane ? 3 : -3) + (n % 2 ? 1.2 : -1.2), z: h.z + (team ? 4.5 + n * 0.5 : -4.5 - n * 0.5), lane, wp: 0 });
  }
  else add(s, { kind, team, x: h.x + (rand(s) - 0.5) * 4, z: h.z + (team ? 3 : -3), orbit: rand(s) * Math.PI * 2 });
  s.stats[team].built++;
  s.events.push({ k: 'buy', team, kind, x: h.x, z: h.z });
  return true;
}
// Växla gående ⇄ svävande (inte farkosten, inte uppe på plattan som svävare, inte i vatten som gående).
export function transform(s, team) {
  const m = s.mech[team]; if (m.dead > 0 || m.fly) return false;
  const next = m.mode === 'walk' ? 'hover' : 'walk';
  if (next === 'hover' && heightAt(m.x, m.z) > 0.05) return false;
  if (next === 'walk' && inWater(m.x, m.z)) return false;
  m.mode = next; m.morph = 0.35;
  s.events.push({ k: 'morph', team, x: m.x, z: m.z });
  return true;
}
const alive = (e) => e.hp > 0 && !(e.dead > 0) && !(e.down > 0);
const isAir = (e) => e.kind === 'drone' || !!e.fly;
// Närmaste fiende inom räckvidd: enheter, hjälte och fiendeägda torn (inte baserna, som inte går att skada).
// cone: bara mål framför (vinkel ± cone runt ry), för spelarens låsning.
function findTarget(s, from, team, range, air, cone = 0, ry = 0) {
  let best = null, bd = range * range;
  const consider = (e) => {
    if (e.team === team || e.team < 0 || !alive(e) || e.kind === 'hq') return;
    if (isAir(e) && !air) return;
    const dd = d2(from, e) - (e.r * e.r);
    if (dd >= bd) return;
    if (cone) { const a = Math.atan2(e.x - from.x, e.z - from.z), d = Math.atan2(Math.sin(a - ry), Math.cos(a - ry)); if (Math.abs(d) > cone) return; }
    bd = dd; best = e;
  };
  for (const e of s.ents) consider(e);
  for (const p of s.posts) consider(p);
  return best;
}
const byId = (s, id) => s.ents.find((e) => e.id === id) || s.posts.find((p) => p.id === id);
function fire(s, from, target, dmg, team, kind, spd) {
  s.shots.push({ x: from.x, y: (from.y || 0) + 1.4, z: from.z, tid: target.id, dmg, team, kind, ...(spd ? { spd } : {}) });
  s.events.push({ k: 'shot', team, kind, x: from.x, z: from.z, y: from.y || 0, tid: target.id });
}

/* ---------- Ett steg ---------- */
// input: {turn (-1,6…1,6), thrust (-1…1)} för lag 0:s robot, när lag 0 inte styrs av datorn.
export function step(s, dt, input) {
  if (s.winner >= 0) { stepShots(s, dt); return; }
  s.t += dt;
  for (const team of [0, 1]) {
    const mult = s.ai[team] && !s.ai[1 - team] ? 0.85 + 0.05 * s.lvl[team] : 1;
    s.credits[team] = Math.min(999, s.credits[team] + CONFIG.income * mult * dt);
  }
  for (const team of [0, 1]) if (s.ai[team]) think(s, team, dt);
  stepAmmo(s, dt);
  for (const team of [0, 1]) if (s.ai[team]) aiWeapons(s, team);
  if (!s.ai[0] && input) { const m = s.mech[0]; m.tank = true; m.turn = clamp(Number(input.turn) || 0, -1.6, 1.6); m.thrust = clamp(Number(input.thrust) || 0, -1, 1); }
  for (const e of s.ents.slice()) {
    if (e.hit > 0) e.hit -= dt;
    if (e.kind === 'mech') stepMech(s, e, dt);
    else if (e.kind === 'hq') turret(s, e, { x: e.x, z: e.z, y: 3 }, KINDS.hq, dt);
    else if (e.kind === 'tank') stepTank(s, e, dt);
    else stepDrone(s, e, dt);
    if (s.winner >= 0) break;
  }
  separate(s);
  for (const p of s.posts) stepPost(s, p, dt);
  stepPickups(s, dt);
  stepVents(s, dt);
  stepShots(s, dt);
}
// Gasventilerna: allt på marken (stridsvagnar, gående och svävande robot) som står i lågan tar skada.
function stepVents(s, dt) {
  const V = CONFIG.vent;
  for (const h of HAZARDS) {
    if (!ventOn(h, s.t)) continue;
    if (!ventOn(h, s.t - dt)) s.events.push({ k: 'vent', x: h.x, z: h.z });
    for (const e of s.ents.slice()) if ((e.kind === 'tank' || (e.kind === 'mech' && !e.fly)) && d2(e, h) < (V.r + e.r * 0.5) ** 2) damage(s, e, V.dmg * dt, 1 - e.team);
  }
}
function turret(s, e, from, k, dt) {
  e.cd -= dt; if (e.cd > 0) return;
  // baskanonen skjuter först på stridsvagnar (det är de som kan ta basen), sedan på det som är närmast
  const tank = e.kind === 'hq' ? s.ents.filter((x) => x.kind === 'tank' && x.team !== e.team && alive(x) && d2(x, from) < k.range * k.range).sort((a, b) => d2(a, from) - d2(b, from))[0] : null;
  const t = tank || findTarget(s, from, e.team, k.range, k.air);
  // övertid: efter overtime s blir baskanonerna svagare (ner till 30 % på tio minuter) så att matchen avgörs
  const ot = e.kind === 'hq' ? Math.max(0.3, 1 - Math.max(0, s.t - CONFIG.overtime) / 600) : 1;
  if (t) { fire(s, from, t, k.dmg * ot, e.team, e.kind); e.cd = k.rate; e.aim = Math.atan2(t.x - from.x, t.z - from.z); }
}
function stepMech(s, m, dt) {
  if (m.dead > 0) {
    m.dead -= dt;
    if (m.dead <= 0) {
      const h = HQ[m.team], mul = levelMul(s.lvl[m.team]).hp;
      Object.assign(m, { dead: 0, max: KINDS.mech.hp * mul, hp: KINDS.mech.hp * mul, x: h.x + (m.team ? -4 : 4), z: h.z + (m.team ? 6 : -6), vx: 0, vz: 0, mode: m.fly ? 'fly' : 'walk', power: 0, stun: 0 });
      m.y = m.fly ? 3.4 : 0;
      s.events.push({ k: 'respawn', team: m.team, x: m.x, z: m.z, lvl: s.lvl[m.team] });
    }
    return;
  }
  if (m.morph > 0) m.morph -= dt;
  if (m.power > 0) m.power -= dt;
  if (m.stun > 0) { m.stun -= dt; m.moving = false; return; }
  const k = KINDS.mech[m.mode], slow = m.morph > 0 ? 0.3 : 1;
  // önskad fart: spelaren svänger och kör fram/bak, datorn styr med riktning (mx, mz)
  let wx = 0, wz = 0;
  if (m.tank) {
    m.ry -= m.turn * k.turn * dt;
    const sp = k.spd * m.thrust * (m.thrust < 0 ? 0.6 : 1) * slow;
    wx = Math.sin(m.ry) * sp; wz = Math.cos(m.ry) * sp;
    m.moving = Math.abs(m.thrust) > 0.05 || Math.abs(m.turn) > 0.05;
  } else {
    const len = Math.hypot(m.mx, m.mz);
    if (len > 0.05) {
      const sp = k.spd * Math.min(1, len) * slow; wx = m.mx / len * sp; wz = m.mz / len * sp;
      const want = Math.atan2(m.mx, m.mz); let d = want - m.ry; d = Math.atan2(Math.sin(d), Math.cos(d)); m.ry += d * Math.min(1, dt * 8);
    }
    m.moving = len > 0.05;
  }
  // svävaren glider (lite grepp), den gående står stadigt
  const g = Math.min(1, dt * k.grip);
  m.vx = (m.vx || 0) + (wx - (m.vx || 0)) * g; m.vz = (m.vz || 0) + (wz - (m.vz || 0)) * g;
  moveHero(s, m, m.vx * dt, m.vz * dt);
  if (Math.hypot(m.x - HQ[m.team].x, m.z - HQ[m.team].z) < CONFIG.healR) m.hp = Math.min(m.max, m.hp + CONFIG.heal * dt);
  // låsning: spelaren låser på det som är framför roboten, datorn på det som är närmast
  m.cd -= dt;
  const gw = WEAPONS.gun[s.load[m.team][0]], t = findTarget(s, m, m.team, gw.range, true, m.tank ? CONFIG.lock : 0, m.ry);
  m.tgt = t ? t.id : 0;
  if (!t) { m.aim = m.ry; return; }
  m.aim = Math.atan2(t.x - m.x, t.z - m.z);
  if (m.cd > 0 || m.morph > 0) return;
  const dmg = k.dmg * gw.mul * levelMul(s.lvl[m.team]).dmg * (m.power > 0 ? 2 : 1);
  if (gw.chain) {   // blixt: direkt träff, sedan närmaste fiende inom chain från målet
    const t2 = s.ents.find((e) => e !== t && e.team !== m.team && alive(e) && e.kind !== 'hq' && d2(e, t) < gw.chain ** 2);
    s.events.push({ k: 'zap', team: m.team, x: m.x, y: (m.y || 0) + 1.6, z: m.z, x1: t.x, y1: (t.y || 0) + 0.8, z1: t.z, x2: t2 ? t2.x : null, y2: t2 ? (t2.y || 0) + 0.8 : 0, z2: t2 ? t2.z : null });
    damage(s, t, dmg, m.team); if (t2) damage(s, t2, dmg * 0.6, m.team);
  } else if (gw.n) {   // spridare: närmaste n målen
    const list = [...s.ents, ...s.posts].filter((e) => e.team !== m.team && e.team >= 0 && alive(e) && e.kind !== 'hq' && d2(e, m) < gw.range ** 2).sort((a, b) => d2(a, m) - d2(b, m)).slice(0, gw.n);
    for (const e of list) fire(s, m, e, dmg, m.team, 'mech-' + m.mode);
  } else fire(s, m, t, dmg, m.team, 'mech-' + m.mode);
  m.cd = k.rate * gw.rate;
}
// Stridsvagn: kör sin väg mot fiendens bas, stannar och skjuter på markmål (kan inte skjuta på drönare eller farkosten).
function stepTank(s, e, dt) {
  if (e.stun > 0) { e.stun -= dt; return; }
  const k = KINDS.tank, path = laneOf(e.team, e.lane), base = HQ[1 - e.team];
  if (Math.hypot(e.x - base.x, e.z - base.z) < CONFIG.breach) {   // in i basen: vinst
    s.winner = e.team; s.events.push({ k: 'breach', team: e.team, x: e.x, z: e.z }, { k: 'win', team: e.team }); return;
  }
  e.cd -= dt;
  const t = findTarget(s, e, e.team, k.range, false);
  if (t) { e.aim = Math.atan2(t.x - e.x, t.z - e.z); if (e.cd <= 0) { fire(s, e, t, k.dmg, e.team, 'tank'); e.cd = k.rate; } return; }
  const n = NODES[path[Math.min(e.wp, path.length - 1)]], dx = n.x - e.x, dz = n.z - e.z, dist = Math.hypot(dx, dz);
  if (dist < 3 && e.wp < path.length - 1) { e.wp++; return; }   // (noderna i mitten står tornen på)
  const sp = k.spd * dt; e.x += dx / (dist || 1) * sp; e.z += dz / (dist || 1) * sp;
  e.ry = Math.atan2(dx, dz); e.aim = e.ry;
  collide(e, s.blds);
}
// Drönare: cirklar runt sin bas och anfaller fiender som kommer nära den.
function stepDrone(s, e, dt) {
  if (e.stun > 0) { e.stun -= dt; return; }
  const k = KINDS.drone, home = HQ[e.team];
  e.cd -= dt;
  let tx, tz;
  const intr = s.ents.filter((x) => x.team !== e.team && (x.kind === 'tank' || x.kind === 'mech') && alive(x) && Math.hypot(x.x - home.x, x.z - home.z) < HQ[0].z * 0.55).sort((a, b) => d2(a, home) - d2(b, home))[0];
  if (intr) {
    const d = Math.sqrt(d2(e, intr)) || 1; tx = intr.x - (intr.x - e.x) / d * 4; tz = intr.z - (intr.z - e.z) / d * 4;
    if (d < k.range && e.cd <= 0) { fire(s, e, intr, k.dmg, e.team, 'drone'); e.cd = k.rate; e.aim = Math.atan2(intr.x - e.x, intr.z - e.z); }
  } else {
    e.orbit = (e.orbit || 0) + dt * 0.45; tx = home.x + Math.cos(e.orbit) * 10; tz = home.z + (e.team ? 9 : -9) + Math.sin(e.orbit) * 6;
    const t = findTarget(s, e, e.team, k.range, true); if (t && e.cd <= 0) { fire(s, e, t, k.dmg, e.team, 'drone'); e.cd = k.rate; }
  }
  const dx = tx - e.x, dz = tz - e.z, dist = Math.hypot(dx, dz);
  if (dist > 0.3) { const sp = Math.min(dist, k.spd * dt); e.x += dx / dist * sp; e.z += dz / dist * sp; e.ry = Math.atan2(dx, dz); }
}
function separate(s) {
  const list = s.ents.filter((e) => e.kind !== 'hq' && !(e.dead > 0));
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const a = list[i], b = list[j]; if (isAir(a) !== isAir(b)) continue;
    const dx = b.x - a.x, dz = b.z - a.z, r = a.r + b.r, dd = dx * dx + dz * dz;
    if (dd < r * r && dd > 1e-6) {
      const d = Math.sqrt(dd), k = (r - d) / d * 0.5;
      for (const [e, sg] of [[a, -1], [b, 1]]) { const nx = e.x + sg * dx * k, nz = e.z + sg * dz * k; if (e.kind !== 'mech' || passable(e, nx, nz)) { e.x = nx; e.z = nz; } }
    }
  }
  // och ut ur baserna och tornen
  for (const h of [...s.ents.filter((e) => e.kind === 'hq'), ...s.posts]) for (const e of list) {
    if (isAir(e) || (h.kind === 'hq' && e.kind === 'tank' && e.team !== h.team)) continue;   // fiendens stridsvagnar får köra in
    const dx = e.x - h.x, dz = e.z - h.z, d = Math.hypot(dx, dz), r = h.r + e.r;
    if (d < r && d > 1e-6) { e.x = h.x + dx / d * r; e.z = h.z + dz / d * r; }
  }
}
// Tornet: ägt torn skjuter på fiender. Neutralt torn tas av en hjälte som står bredvid det ensam (c går mot +1 för lag 0, -1 för lag 1).
// Sönderskjutet torn ligger nere en stund och kommer tillbaka neutralt.
function stepPost(s, p, dt) {
  p.taking = false;
  if (p.down > 0) { p.down -= dt; if (p.down <= 0) Object.assign(p, { down: 0, hp: p.max, owner: -1, team: -1, c: 0 }); return; }
  if (p.owner >= 0) { turret(s, p, { x: p.x, z: p.z, y: p.y + 2.4, kind: 'tower' }, KINDS.tower, dt); return; }
  const near = [0, 1].map((t) => { const m = s.mech[t]; return alive(m) && d2(m, p) < CONFIG.cap ** 2 && Math.abs((m.y || 0) - p.y) < (m.fly ? 5 : 1); });
  const net = near[0] && !near[1] ? 1 : near[1] && !near[0] ? -1 : 0;
  if (net) {
    p.taking = true; p.c = clamp(p.c + net * dt / CONFIG.capTime, -1, 1);
    if (Math.abs(p.c) >= 1) { p.owner = p.team = p.c > 0 ? 0 : 1; p.cd = 0.5; s.stats[p.owner].caps++; s.events.push({ k: 'cap', team: p.owner, x: p.x, z: p.z }); }
  } else if (!near[0] && !near[1]) p.c -= Math.sign(p.c) * Math.min(Math.abs(p.c), dt / CONFIG.capTime / 2);
}
// Stationerna: den första hjälten som kommer fram får fyllningen; sedan dröjer det innan stationen är tillbaka.
function stepPickups(s, dt) {
  for (const st of s.pickups) {
    if (st.cd > 0) { st.cd -= dt; continue; }
    const m = s.mech.find((h) => alive(h) && d2(h, st) < 2.2 ** 2); if (!m) continue;
    if (st.type === 'ammo') s.ammo[m.team] = [WEAPONS.heavy[s.load[m.team][1]].ammo, WEAPONS.special[s.load[m.team][2]].ammo];
    else if (st.type === 'repair') m.hp = Math.min(m.max, m.hp + m.max * 0.6);
    else m.power = CONFIG.power;
    st.cd = CONFIG.station;
    s.events.push({ k: 'pickup', team: m.team, type: st.type, x: st.x, z: st.z });
  }
}
function stepShots(s, dt) {
  for (const sh of s.shots) {
    if (sh.free) {   // tungt vapen utan låsning: rakt fram, träffar första fienden i vägen
      const sp = (sh.spd || CONFIG.shotSpd) * dt; sh.x += sh.vx * sp; sh.z += sh.vz * sp; sh.left -= sp;
      const hit = [...s.ents, ...s.posts].find((e) => e.team !== sh.team && e.team >= 0 && alive(e) && e.kind !== 'hq' && d2(e, sh) < (e.r + 0.4) ** 2 && Math.abs((e.y || 0) + 0.8 - sh.y) < 2.5);
      if (hit) { sh.done = true; damage(s, hit, sh.dmg, sh.team); s.events.push({ k: 'blast', team: sh.team, x: sh.x, z: sh.z, r: 1.6 }); }
      else if (sh.left <= 0) sh.done = true;
      continue;
    }
    const t = byId(s, sh.tid);
    if (!t || !alive(t)) { sh.done = true; continue; }
    const ty = (t.y || 0) + 0.8, dx = t.x - sh.x, dy = ty - sh.y, dz = t.z - sh.z, d = Math.hypot(dx, dy, dz), sp = (sh.spd || CONFIG.shotSpd) * dt;
    if (d <= sp + 0.3) { sh.done = true; damage(s, t, sh.dmg, sh.team); continue; }
    sh.vx = dx / d; sh.vy = dy / d; sh.vz = dz / d;   // riktningen (för spåret)
    sh.x += dx / d * sp; sh.y += dy / d * sp; sh.z += dz / d * sp;
  }
  s.shots = s.shots.filter((x) => !x.done);
  // mörsargranater i båge
  for (const l of s.lobs) { l.t += dt; if (l.t >= l.T) { l.done = true; blast(s, l.x1, l.z1, l.r, l.dmg, l.team, true); } }
  s.lobs = s.lobs.filter((l) => !l.done);
  // minor: armeras efter en stund, smäller när en markfiende kommer nära
  for (const mi of s.mines) {
    if (mi.arm > 0) { mi.arm -= dt; continue; }
    if (s.ents.some((e) => e.team !== mi.team && alive(e) && e.kind !== 'hq' && !isAir(e) && !(e.kind === 'mech' && e.mode === 'hover') && d2(e, mi) < 1.8 ** 2)) { mi.done = true; blast(s, mi.x, mi.z, mi.r, mi.dmg, mi.team, false); }
  }
  s.mines = s.mines.filter((x) => !x.done);
}
// Skada runt en punkt (mindre längre ut). air: träffar även drönare och farkosten.
function blast(s, x, z, r, dmg, team, air) {
  s.events.push({ k: 'blast', team, x, z, r });
  for (const e of [...s.ents, ...s.posts]) {
    if (e.team === team || e.team < 0 || !alive(e) || e.kind === 'hq' || (!air && isAir(e))) continue;
    const d = Math.sqrt(d2(e, { x, z })) - (e.kind === 'tower' ? 1 : 0);
    if (d < r) damage(s, e, dmg * (1 - 0.5 * Math.max(0, d) / r), team);
  }
}
function damage(s, t, dmg, team) {
  if (s.winner >= 0 || t.kind === 'hq' || !alive(t)) return;
  t.hp -= dmg * (t.kind === 'mech' && t.mode === 'hover' ? CONFIG.hoverTaken : 1); t.hit = 0.12;
  s.events.push({ k: 'hit', team: t.team, kind: t.kind, x: t.x, z: t.z, y: t.y });
  if (t.hp > 0) return;
  s.events.push({ k: 'boom', team: t.team, kind: t.kind, x: t.x, z: t.z, y: t.y || 0 });
  s.credits[team] = Math.min(999, s.credits[team] + (CONFIG.bounty[t.kind] || 0));
  if (t.kind === 'tower') { s.events.push({ k: 'towerdown', team: t.owner, x: t.x, z: t.z }); Object.assign(t, { owner: -1, team: -1, c: 0, hp: 0, down: CONFIG.towerDown }); return; }
  s.stats[team].kills++; s.stats[t.team].lost++;
  if (t.kind === 'mech') {
    t.dead = CONFIG.respawn; t.hp = 0;
    if (s.ai[t.team]) s.lvl[t.team] = Math.min(CONFIG.maxLevel, s.lvl[t.team] + 1);   // datorns hjälte kommer tillbaka starkare
    return;
  }
  s.ents = s.ents.filter((e) => e !== t);
}
// Avfyra robotens tunga vapen (slot 1) eller special (slot 2). Svarar true om något avfyrades.
// Utan låsning går det tunga vapnet rakt fram och mörsaren slår ned framför roboten.
export function fireWeapon(s, team, slot) {
  const m = s.mech[team], i = slot - 1;
  if (s.winner >= 0 || m.dead > 0 || m.stun > 0 || m.morph > 0 || !(slot === 1 || slot === 2) || s.wcd[team][i] > 0 || s.ammo[team][i] < 1) return false;
  const w = slot === 1 ? WEAPONS.heavy[s.load[team][1]] : WEAPONS.special[s.load[team][2]], at = { x: m.x, z: m.z, y: m.y || 0 };
  const mul = levelMul(s.lvl[team]).dmg * (m.power > 0 ? 2 : 1);
  if (slot === 1) {
    const t = findTarget(s, m, team, w.range, true, m.tank ? CONFIG.lock : 0, m.ry);
    for (let n = 0; n < w.n; n++) {
      const from = { x: m.x + (w.n > 1 ? (n ? 0.6 : -0.6) : 0), z: m.z, y: m.y };
      if (t) fire(s, from, t, w.dmg * mul, team, w.id, w.spd);
      else s.shots.push({ free: 1, x: from.x, y: (m.y || 0) + 1.4, z: from.z, vx: Math.sin(m.ry), vy: 0, vz: Math.cos(m.ry), left: w.range, dmg: w.dmg * mul, team, kind: w.id, spd: w.spd });
    }
  } else if (w.id === 'morsare') {
    const t = findTarget(s, m, team, w.range, true, m.tank ? CONFIG.lock : 0, m.ry), x1 = t ? t.x : m.x + Math.sin(m.ry) * 11, z1 = t ? t.z : m.z + Math.cos(m.ry) * 11;
    s.lobs.push({ x0: m.x, z0: m.z, x1: clamp(x1, -MAP.hw, MAP.hw), z1: clamp(z1, -MAP.hh, MAP.hh), t: 0, T: 1.2, r: w.r, dmg: w.dmg * mul, team });
  } else if (w.id === 'minor') {
    s.mines.push({ x: m.x - Math.sin(m.ry) * 1.4, z: m.z - Math.cos(m.ry) * 1.4, team, arm: 0.8, r: w.r, dmg: w.dmg * mul });
    const mine = s.mines.filter((x) => x.team === team); if (mine.length > w.max) s.mines.splice(s.mines.indexOf(mine[0]), 1);
  } else {   // störpuls
    for (const e of s.ents) if (e.team !== team && e.kind !== 'hq' && alive(e) && d2(e, m) < w.r ** 2) e.stun = e.kind === 'mech' ? w.stun / 2 : w.stun;
  }
  s.events.push({ k: 'weapon', team, w: w.id, r: w.r, ...at });
  s.ammo[team][i]--; s.wcd[team][i] = w.cd;
  return true;
}
// Ammunitionen fylls på med tiden, sex gånger snabbare vid egen bas.
function stepAmmo(s, dt) {
  for (const team of [0, 1]) {
    const m = s.mech[team], home = !(m.dead > 0) && Math.hypot(m.x - HQ[team].x, m.z - HQ[team].z) < CONFIG.healR;
    [WEAPONS.heavy[s.load[team][1]], WEAPONS.special[s.load[team][2]]].forEach((w, i) => {
      s.wcd[team][i] = Math.max(0, s.wcd[team][i] - dt);
      if (s.ammo[team][i] >= w.ammo) { s.regen[team][i] = 0; return; }
      s.regen[team][i] += dt * (home ? 6 : 1);
      if (s.regen[team][i] >= w.regen) { s.regen[team][i] = 0; s.ammo[team][i]++; }
    });
  }
}

/* ---------- Datorn ---------- */
function think(s, team, dt) {
  const m = s.mech[team];
  if (m.fly) flyerAi(s, team, m); else walkerAi(s, team, m);
  s.think[team] -= dt; if (s.think[team] > 0) return;
  s.think[team] = Math.max(0.8, 1.8 - s.lvl[team] * 0.08) * (0.7 + rand(s) * 0.6);
  // köp: drönare om fiendens stridsvagnar närmar sig basen, annars stridsvagnar
  const home = HQ[team], threat = s.ents.filter((e) => e.team !== team && e.kind === 'tank' && Math.hypot(e.x - home.x, e.z - home.z) < HQ[0].z * 0.75).length;
  const drones = s.ents.filter((e) => e.team === team && e.kind === 'drone').length;
  const want = threat > drones || (drones === 0 && s.t > 40 && rand(s) < 0.3) ? 'drone' : 'tank';
  // stridsvagnar i grupp (en ensam stoppas av baskanonen): spara tills det räcker till flera
  const wave = Math.min(4, 2 + Math.floor(s.lvl[team] / 4));
  if (want === 'drone') { if (s.credits[team] >= KINDS.drone.cost) buy(s, team, 'drone'); }
  else if (s.t >= CONFIG.firstWave && s.credits[team] >= KINDS.tank.cost * wave) for (let i = 0; i < wave; i++) buy(s, team, 'tank');   // första vågen tidigast efter firstWave s
}
// Vad hjälten (dator) vill: hem och laga sig, slåss mot fiendens hjälte, stoppa stridsvagnar nära basen, ta eller skjuta torn.
function heroGoal(s, team, m) {
  const foe = s.mech[1 - team], home = HQ[team];
  if (m.retreat || m.hp < m.max * 0.35) { m.retreat = m.hp < m.max * 0.92; return home; }
  if (alive(foe) && d2(m, foe) < 14 * 14 && m.hp > foe.hp * 0.8 && (m.fly || !foe.fly)) return { x: foe.x, z: foe.z, stop: 5 };
  const tank = s.ents.filter((e) => e.team !== team && e.kind === 'tank' && Math.hypot(e.x - home.x, e.z - home.z) < HQ[0].z * 0.85).sort((a, b) => d2(a, home) - d2(b, home))[0];
  if (tank) return { x: tank.x, z: tank.z, stop: 5 };
  let best = null, bd = Infinity;
  for (const p of s.posts) if (p.owner !== team && !(p.down > 0) && (m.fly || Math.abs(p.y) < 0.1 || m.mode === 'walk')) { const dd = d2(m, p); if (dd < bd) { bd = dd; best = p; } }
  if (best) return { x: best.x, z: best.z, stop: best.owner < 0 ? 1.2 : 6 };
  const st = s.pickups.find((p) => p.cd <= 0 && (p.type === 'power' || (p.type === 'ammo' && s.ammo[team][0] < 3)));
  if (st) return st;
  const fwd = s.ents.filter((e) => e.team === team && e.kind === 'tank').sort((a, b) => d2(a, HQ[1 - team]) - d2(b, HQ[1 - team]))[0];
  return fwd ? { x: fwd.x, z: fwd.z, stop: 4 } : { x: 0, z: (team ? -1 : 1) * HQ[0].z * 0.37, stop: 2 };
}
// Farkosten flyger rakt mot målet (över hus och vatten).
function flyerAi(s, team, m) {
  if (m.dead > 0) return;
  const g = heroGoal(s, team, m), dx = g.x - m.x, dz = g.z - m.z, d = Math.hypot(dx, dz);
  if (d <= (g.stop || 1)) { m.mx = 0; m.mz = 0; return; }
  m.mx = dx / d; m.mz = dz / d;
}
// Den gående datorhjälten (bara i demon): längs vägnätet när målet är långt bort.
function walkerAi(s, team, m) {
  if (m.dead > 0) return;
  if (m.mode !== 'walk' && !(m.morph > 0)) transform(s, team);
  const g = heroGoal(s, team, m);
  if (Math.sqrt(d2(m, g)) <= (g.stop || 1)) { m.mx = 0; m.mz = 0; return; }
  let tgt = g;
  const a = nearestNode(m), b = nearestNode(g);
  if (a !== b && d2(m, g) > 10 * 10) {
    // nästa vägpunkt: först närmaste nod om roboten är långt från den – utom när roboten redan är närmare nästa nod än
    // noden själv är (annars pendlar den fram och tillbaka vid gränsen, som vid basen före 0.3.5)
    const r = route(a, b).path, nx = NODES[r[0] ?? b], A = NODES[a];
    const far = d2(m, A) > (a < 2 || POSTS.some((p) => p.x === A.x && p.z === A.z) ? 36 : 4);
    tgt = far && d2(m, nx) > d2(A, nx) ? A : nx;
  }
  const dx = tgt.x - m.x, dz = tgt.z - m.z, l = Math.hypot(dx, dz) || 1;
  m.mx = dx / l; m.mz = dz / l;
}
// Datorns robot använder sina vapen när det lönar sig.
function aiWeapons(s, team) {
  const m = s.mech[team]; if (m.dead > 0) return;
  const foes = s.ents.filter((e) => e.team !== team && alive(e) && e.kind !== 'hq');
  const near = (r) => foes.filter((e) => d2(e, m) < r * r).length;
  if (findTarget(s, m, team, WEAPONS.heavy[s.load[team][1]].range, true) && rand(s) < 0.04) fireWeapon(s, team, 1);
  const sp = WEAPONS.special[s.load[team][2]].id;
  if (sp === 'morsare' && near(14) >= 2 && rand(s) < 0.03) fireWeapon(s, team, 2);
  else if (sp === 'minor' && (m.retreat || near(8) >= 1) && rand(s) < 0.02) fireWeapon(s, team, 2);
  else if (sp === 'stor' && near(7) >= 3) fireWeapon(s, team, 2);
}

/* ---------- Spara och fortsätta en match ---------- */
// Bara vanliga värden (inga funktioner). Husen räknas fram igen ur fröet.
const ENT_KEYS = ['stun', 'id', 'kind', 'team', 'x', 'z', 'y', 'hp', 'max', 'r', 'cd', 'ry', 'aim', 'mode', 'dead', 'morph', 'retreat', 'lane', 'wp', 'orbit', 'power', 'vx', 'vz'];
export function snapshot(s) {
  return { v: 2, map: s.map, t: s.t, id: s.id, level: s.level, lvl: s.lvl, seed: s.seed, rs: s.rs, credits: s.credits, think: s.think, laneNext: s.laneNext, laneT: s.laneT, winner: s.winner, stats: s.stats,
    posts: s.posts.map((p) => ({ c: p.c, owner: p.owner, hp: p.hp, down: p.down, cd: p.cd })),
    pickups: s.pickups.map((p) => p.cd),
    ents: s.ents.map((e) => { const o = {}; for (const k of ENT_KEYS) if (e[k] !== undefined) o[k] = e[k]; return o; }),
    shots: s.shots.map((x) => ({ x: x.x, y: x.y, z: x.z, tid: x.tid, dmg: x.dmg, team: x.team, kind: x.kind, spd: x.spd, free: x.free, vx: x.vx, vz: x.vz, left: x.left })),
    load: s.load, ammo: s.ammo, wcd: s.wcd, regen: s.regen, lobs: s.lobs, mines: s.mines };
}
const RESTORE_KINDS = ['mech', 'hq', ...UNITS];
// Läser en sparad match och kontrollerar allt (trasigt, gammalt format eller okänt → null).
export function restore(o) {
  const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
  const num = (v, lo, hi) => { if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error('tal'); return clamp(v, lo, hi); };
  const int = (v, lo, hi) => Math.round(num(v, lo, hi));
  const T = (v) => (v === 1 ? 1 : 0);
  try {
    if (!isObj(o) || o.v !== 2 || !Array.isArray(o.ents) || !Array.isArray(o.posts) || o.posts.length !== POSTS.length || o.ents.length > 40) return null;
    const pair = (a) => (Array.isArray(a) && a.length === 2 ? a : [[], []]);
    const s = create({ map: int(o.map ?? 0, 0, MAPS.length - 1), level: int(o.level, 0, CONFIG.maxLevel), ai: [false, true], seed: int(o.seed, 0, 2 ** 32 - 1), load: pair(o.load)[0], load1: pair(o.load)[1] });
    s.t = num(o.t, 0, 1e6); s.rs = int(o.rs, 1, 2 ** 32 - 1); s.winner = o.winner === 0 || o.winner === 1 ? o.winner : -1;
    s.lvl = [0, int(pair(o.lvl)[1], 0, CONFIG.maxLevel)];
    s.credits = [0, 1].map((i) => num(o.credits[i], 0, 999)); s.think = [0, 1].map((i) => num(o.think[i], -10, 10));
    s.laneNext = [0, 1].map((i) => T(pair(o.laneNext)[i]));
    s.laneT = [0, 1].map((i) => num(pair(o.laneT)[i] ?? -99, -99, 1e6));
    s.stats = [0, 1].map((i) => { const x = isObj(o.stats[i]) ? o.stats[i] : {}; return { built: int(x.built ?? 0, 0, 1e6), kills: int(x.kills ?? 0, 0, 1e6), caps: int(x.caps ?? 0, 0, 1e6), lost: int(x.lost ?? 0, 0, 1e6) }; });
    s.posts.forEach((p, i) => { const q = o.posts[i]; if (!isObj(q)) throw new Error('torn'); p.owner = q.owner === 0 || q.owner === 1 ? q.owner : -1; p.team = p.owner; p.c = num(q.c, -1, 1); p.hp = num(q.hp, 0, p.max); p.down = num(q.down, 0, CONFIG.towerDown); p.cd = num(q.cd, -10, 10); if (!(p.hp > 0) && !(p.down > 0)) p.hp = p.max; });
    if (Array.isArray(o.pickups)) s.pickups.forEach((p, i) => { if (o.pickups[i] != null) p.cd = num(o.pickups[i], 0, CONFIG.station); });
    [0, 1].forEach((t) => [0, 1].forEach((i) => {
      const w = i ? WEAPONS.special[s.load[t][2]] : WEAPONS.heavy[s.load[t][1]], g = (a, d) => (Array.isArray(pair(a)[t]) && pair(a)[t][i] != null ? pair(a)[t][i] : d);
      s.ammo[t][i] = int(g(o.ammo, w.ammo), 0, w.ammo); s.wcd[t][i] = num(g(o.wcd, 0), 0, 10); s.regen[t][i] = num(g(o.regen, 0), 0, 60);
    }));
    s.lobs = Array.isArray(o.lobs) ? o.lobs.slice(0, 20).filter(isObj).map((l) => ({ x0: num(l.x0, -MAP.hw, MAP.hw), z0: num(l.z0, -MAP.hh, MAP.hh), x1: num(l.x1, -MAP.hw, MAP.hw), z1: num(l.z1, -MAP.hh, MAP.hh), t: num(l.t, 0, 2), T: num(l.T, 0.1, 2), r: num(l.r, 0, 6), dmg: num(l.dmg, 0, 400), team: T(l.team) })) : [];
    s.mines = Array.isArray(o.mines) ? o.mines.slice(0, 12).filter(isObj).map((x) => ({ x: num(x.x, -MAP.hw, MAP.hw), z: num(x.z, -MAP.hh, MAP.hh), team: T(x.team), arm: num(x.arm, 0, 1), r: num(x.r, 0, 6), dmg: num(x.dmg, 0, 400) })) : [];
    const ents = [];
    for (const e of o.ents) {
      if (!isObj(e) || !RESTORE_KINDS.includes(e.kind) || (e.team !== 0 && e.team !== 1)) return null;   // bara kända sorter (inte namn från Object.prototype)
      const k = KINDS[e.kind], maxHp = e.kind === 'mech' ? KINDS.mech.hp * levelMul(CONFIG.maxLevel).hp : k.hp;
      const x = { id: int(e.id, 1, 1e9), kind: e.kind, team: e.team, x: num(e.x, -MAP.hw, MAP.hw), z: num(e.z, -MAP.hh, MAP.hh), y: num(e.y ?? 0, 0, 10),
        max: e.kind === 'mech' ? num(e.max ?? k.hp, 1, maxHp) : k.hp, hp: num(e.hp, -1e4, maxHp), r: k.r, cd: num(e.cd ?? 0, -10, 10), ry: num(e.ry ?? 0, -100, 100), hit: 0 };
      x.hp = Math.min(x.hp, x.max);
      if (e.aim != null) x.aim = num(e.aim, -100, 100);
      if (e.stun != null) x.stun = num(e.stun, 0, 5);
      if (e.kind === 'hq') Object.assign(x, HQ[x.team], { hp: 1, max: 1 });   // basen står alltid på sin plats
      if (e.kind === 'tank') Object.assign(x, { lane: T(e.lane), wp: int(e.wp ?? 0, 0, 3) });
      if (e.kind === 'drone') x.orbit = num(e.orbit ?? 0, -1e4, 1e4);
      if (e.kind === 'mech') {
        const fly = x.team === 1;
        Object.assign(x, { fly, mode: fly ? 'fly' : e.mode === 'hover' ? 'hover' : 'walk', dead: num(e.dead ?? 0, 0, CONFIG.respawn), morph: num(e.morph ?? 0, 0, 1), retreat: !!e.retreat, power: num(e.power ?? 0, 0, CONFIG.power), vx: num(e.vx ?? 0, -20, 20), vz: num(e.vz ?? 0, -20, 20), mx: 0, mz: 0 });
        if (fly) x.y = 3.4;
      }
      if (!(x.hp > 0) && !(x.dead > 0)) return null;   // levande med slut på hp: orimligt läge
      ents.push(x);
    }
    if ([0, 1].some((t) => UNITS.some((u) => ents.filter((e) => e.team === t && e.kind === u).length > CONFIG.maxUnits[u]))) return null;
    const one = (kind, team) => ents.filter((e) => e.kind === kind && e.team === team);
    if ([0, 1].some((t) => one('hq', t).length !== 1 || one('mech', t).length !== 1)) return null;
    if (new Set([...ents.map((e) => e.id), ...s.posts.map((p) => p.id)]).size !== ents.length + s.posts.length) return null;
    s.ents = ents; s.mech = [one('mech', 0)[0], one('mech', 1)[0]];
    s.id = Math.max(int(o.id, 1, 1e9), ...ents.map((e) => e.id + 1));
    s.shots = Array.isArray(o.shots) ? o.shots.slice(0, 300).filter(isObj).map((x) => {
      const sh = { x: num(x.x, -200, 200), y: num(x.y, -10, 50), z: num(x.z, -200, 200), dmg: num(x.dmg, 0, 400), team: T(x.team), kind: String(x.kind || '').slice(0, 12) };
      if (x.spd != null) sh.spd = num(x.spd, 1, 60);
      if (x.free) Object.assign(sh, { free: 1, vx: num(x.vx, -1, 1), vy: 0, vz: num(x.vz, -1, 1), left: num(x.left, 0, 20) }); else sh.tid = int(x.tid, 0, 1e9);
      return sh;
    }) : [];
    return s;
  } catch { return null; }
}
