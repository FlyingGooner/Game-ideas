// games/stalfront/sim.js – Stålfront: ren simulering utan DOM (testas i Node). Två lag: 0 = du (nere, z > 0), 1 = fienden (uppe).
// Ta utposter med roboten (gående) eller enheter, köp enheter för krediter och förstör fiendens högkvarter.
// Sten–sax–påse: stridsvagn slår svävare, svävare slår flygare (luftvärn), flygare slår stridsvagn (som inte kan skjuta uppåt).

export const MAP = { hw: 26, hh: 48 };   // x ∈ [-hw, hw], z ∈ [-hh, hh]
export const HQ = [{ x: 0, z: 40 }, { x: 0, z: -40 }];
export const POSTS = [{ x: 0, z: 0 }, { x: -16, z: 19 }, { x: 16, z: -19 }, { x: 16, z: 19 }, { x: -16, z: -19 }];
// Vägnätet: 0 = ditt HQ, 1 = fiendens HQ, 2… = utposterna. Enheter går längs vägarna.
export const NODES = [HQ[0], HQ[1], ...POSTS];
export const ROADS = [[0, 3], [0, 5], [0, 2], [3, 2], [5, 2], [3, 6], [5, 4], [2, 1], [2, 4], [2, 6], [6, 1], [4, 1]];

export const KINDS = {
  mech: { hp: 340, r: 0.9, range: 8, air: true, walk: { spd: 4.3, dmg: 13, rate: 0.3, turn: 2.6 }, hover: { spd: 9, dmg: 6, rate: 0.3, turn: 3.2 } },
  tank: { hp: 170, r: 0.9, spd: 2.7, dmg: 20, rate: 1.1, range: 6.5, air: false, cost: 35, cap: 0.5 },
  hover: { hp: 80, r: 0.7, spd: 5.3, dmg: 6, rate: 0.45, range: 5.5, air: true, cost: 20, cap: 0.5 },
  flyer: { hp: 80, r: 0.7, spd: 6, dmg: 15, rate: 0.9, range: 6, air: false, cost: 45, cap: 0, fly: true },
  hq: { hp: 1100, r: 3.2, range: 10, dmg: 16, rate: 0.7, air: true },
  post: { range: 8, dmg: 9, rate: 0.6, air: true },
};
export const UNITS = ['hover', 'tank', 'flyer'];
export const CONFIG = {
  start: 40, income: 1.2, postIncome: 0.9, bounty: 6, mechBounty: 20, cap: 4, capRate: 0.28, respawn: 6, heal: 30, healR: 9,
  maxUnits: 12, hoverTaken: 1.25, shotSpd: 26,
  diff: [{ ai: 0.75, think: 2.4 }, { ai: 1, think: 1.5 }, { ai: 1.3, think: 0.9 }],   // lätt, normal, svår
};

// Slumptal i tillståndet (s.rs), så att en sparad match fortsätter likadant.
const rand = (s) => ((s.rs = (s.rs * 1664525 + 1013904223) >>> 0) / 2 ** 32);
export function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32); }
const d2 = (a, b) => (a.x - b.x) ** 2 + (a.z - b.z) ** 2;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// Avstånd från punkten p till sträckan a–b
function segDist(p, a, b) {
  const dx = b.x - a.x, dz = b.z - a.z, t = clamp(((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz), 0, 1);
  return Math.hypot(p.x - a.x - dx * t, p.z - a.z - dz * t);
}
// Hus: slumpas med frö, aldrig på vägar eller nära baser, speglade (x, z) → (-x, -z) så att kartan är rättvis.
export function buildings(seed = 11) {
  const R = rng(seed), out = [];
  for (let z = -46; z <= 0; z += 5.5) for (let x = -24; x <= 24; x += 5.5) {
    if (R() < 0.35) continue;
    const w = 2 + R() * 2.6, d = 2 + R() * 2.6, h = 2 + R() * R() * 9, b = { x: x + (R() - 0.5) * 1.5, z: z + (R() - 0.5) * 1.5, w, d, h };
    const pad = Math.hypot(w, d) / 2 + 2.6;
    if (z === 0 && x > 0) continue;   // mittraden: bara ena halvan, speglas
    if (Math.abs(b.x) + w / 2 > MAP.hw - 0.5 || Math.abs(b.z) + d / 2 > MAP.hh - 0.5) continue;
    if (NODES.some((n) => Math.hypot(n.x - b.x, n.z - b.z) < pad + 4.5)) continue;
    if (ROADS.some(([i, j]) => segDist(b, NODES[i], NODES[j]) < pad)) continue;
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

// Kortaste vägen i vägnätet (Dijkstra, sju noder)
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

/* ---------- Ett nytt spel ---------- */
// opts: {diff: 0–2, ai: [lag 0 styrs av datorn?, lag 1], seed}
export function create(opts = {}) {
  const s = {
    t: 0, id: 1, diff: opts.diff ?? 1, ai: opts.ai || [false, true], seed: opts.seed ?? 1, blds: buildings(),
    credits: [CONFIG.start, CONFIG.start], posts: POSTS.map((p) => ({ x: p.x, z: p.z, c: 0, owner: -1, cd: 0 })),
    ents: [], shots: [], events: [], winner: -1, stats: [{ built: 0, kills: 0, caps: 0, lost: 0 }, { built: 0, kills: 0, caps: 0, lost: 0 }], think: [0, 0.7],
  };
  s.rs = s.seed >>> 0 || 1;
  for (const team of [0, 1]) {
    add(s, { kind: 'hq', team, x: HQ[team].x, z: HQ[team].z });
    s.mech = s.mech || []; s.mech[team] = add(s, { kind: 'mech', team, x: HQ[team].x + (team ? -4 : 4), z: HQ[team].z + (team ? 5 : -5), mode: 'walk', aim: team ? 0 : Math.PI, mx: 0, mz: 0, dead: 0 });
  }
  return s;
}
function add(s, e) {
  const k = KINDS[e.kind];
  const ent = { id: s.id++, hp: k.hp, max: k.hp, r: k.r, cd: 0, ry: e.team ? 0 : Math.PI, y: k.fly ? 3.2 : 0, path: [], hit: 0, ...e };
  s.ents.push(ent); return ent;
}
// Köp en enhet vid HQ. → true om det gick.
export function buy(s, team, kind) {
  const k = KINDS[kind];
  if (!k || !k.cost || s.winner >= 0 || s.credits[team] < k.cost) return false;
  if (s.ents.filter((e) => e.team === team && UNITS.includes(e.kind)).length >= CONFIG.maxUnits) return false;
  s.credits[team] -= k.cost;
  const h = HQ[team], sx = (rand(s) - 0.5) * 4;
  add(s, { kind, team, x: h.x + sx, z: h.z + (team ? 4.5 : -4.5), node: team });
  s.stats[team].built++;
  s.events.push({ k: 'buy', team, kind, x: h.x, z: h.z });
  return true;
}
export function transform(s, team) {
  const m = s.mech[team]; if (m.dead > 0) return false;
  m.mode = m.mode === 'walk' ? 'hover' : 'walk'; m.morph = 0.35;
  s.events.push({ k: 'morph', team, x: m.x, z: m.z });
  return true;
}
const enemyHQ = (s, team) => s.ents.find((e) => e.kind === 'hq' && e.team !== team);
const canHit = (shooter, target) => !(KINDS[target.kind].fly && !shooter.air);
function findTarget(s, from, team, range, air) {
  let best = null, bd = range * range;
  for (const e of s.ents) {
    if (e.team === team || e.hp <= 0 || e.dead > 0) continue;
    if (KINDS[e.kind].fly && !air) continue;
    const dd = d2(from, e) - (e.r * e.r);
    if (dd < bd) { bd = dd; best = e; }
  }
  return best;
}
function fire(s, from, target, dmg, team, kind) {
  s.shots.push({ x: from.x, y: (from.y || 0) + 1.4, z: from.z, tid: target.id, dmg, team, kind });
  s.events.push({ k: 'shot', team, kind, x: from.x, z: from.z, y: from.y || 0, tid: target.id });
}

/* ---------- Ett steg ---------- */
// input: {mx, mz} för lag 0:s robot (-1…1), används när lag 0 inte styrs av datorn.
export function step(s, dt, input) {
  if (s.winner >= 0) { stepShots(s, dt); return; }
  s.t += dt;
  // krediter
  for (const team of [0, 1]) {
    const owned = s.posts.filter((p) => p.owner === team).length, mult = s.ai[team] && !s.ai[1 - team] ? CONFIG.diff[s.diff].ai : 1;
    s.credits[team] = Math.min(999, s.credits[team] + (CONFIG.income + owned * CONFIG.postIncome) * mult * dt);
  }
  for (const team of [0, 1]) if (s.ai[team]) think(s, team, dt);
  // spelaren styr som en stridsvagn: turn (-1 vänster … 1 höger), thrust (-1 bakåt … 1 framåt)
  if (!s.ai[0] && input) { const m = s.mech[0]; if ('turn' in input || 'thrust' in input) { m.tank = true; m.turn = clamp(input.turn || 0, -1, 1); m.thrust = clamp(input.thrust || 0, -1, 1); } else { m.tank = false; m.mx = input.mx || 0; m.mz = input.mz || 0; } }
  for (const e of s.ents.slice()) {
    if (e.hit > 0) e.hit -= dt;
    if (e.kind === 'mech') stepMech(s, e, dt);
    else if (e.kind === 'hq') turret(s, e, e, KINDS.hq, dt);
    else stepUnit(s, e, dt);
  }
  separate(s);
  for (const p of s.posts) stepPost(s, p, dt);
  stepShots(s, dt);
}
function turret(s, e, from, k, dt) {
  e.cd -= dt; if (e.cd > 0) return;
  const t = findTarget(s, from, e.team ?? e.owner, k.range, k.air);
  if (t) { fire(s, from, t, k.dmg, e.team ?? e.owner, from.kind || 'post'); e.cd = k.rate; e.aim = Math.atan2(t.x - from.x, t.z - from.z); }
}
function stepMech(s, m, dt) {
  if (m.dead > 0) {
    m.dead -= dt;
    if (m.dead <= 0) { const h = HQ[m.team]; Object.assign(m, { dead: 0, hp: m.max, x: h.x + (m.team ? -4 : 4), z: h.z + (m.team ? 5 : -5), mode: 'walk' }); s.events.push({ k: 'respawn', team: m.team, x: m.x, z: m.z }); }
    return;
  }
  if (m.morph > 0) m.morph -= dt;
  const k = KINDS.mech[m.mode], slow = m.morph > 0 ? 0.3 : 1;
  if (m.tank) {   // svänga på stället, köra fram och bak i den riktning roboten pekar (bakåt går långsammare)
    m.ry -= m.turn * k.turn * dt;
    const sp = k.spd * m.thrust * (m.thrust < 0 ? 0.6 : 1) * slow;
    m.x += Math.sin(m.ry) * sp * dt; m.z += Math.cos(m.ry) * sp * dt;
    m.moving = Math.abs(m.thrust) > 0.05 || Math.abs(m.turn) > 0.05;
  } else if (Math.hypot(m.mx, m.mz) > 0.05) {
    const len = Math.hypot(m.mx, m.mz), sp = k.spd * Math.min(1, len) * slow;
    m.x += m.mx / len * sp * dt; m.z += m.mz / len * sp * dt;
    const want = Math.atan2(m.mx, m.mz); let d = want - m.ry; d = Math.atan2(Math.sin(d), Math.cos(d)); m.ry += d * Math.min(1, dt * 10);
    m.moving = true;
  } else m.moving = false;
  collide(m, s.blds);
  if (Math.hypot(m.x - HQ[m.team].x, m.z - HQ[m.team].z) < CONFIG.healR) m.hp = Math.min(m.max, m.hp + CONFIG.heal * dt);
  m.cd -= dt;
  const t = findTarget(s, m, m.team, KINDS.mech.range, true);
  m.tgt = t ? t.id : 0;   // för siktet på skärmen
  if (t) { m.aim = Math.atan2(t.x - m.x, t.z - m.z); if (m.cd <= 0 && !(m.morph > 0)) { fire(s, m, t, k.dmg, m.team, 'mech-' + m.mode); m.cd = k.rate; } }
  else m.aim = m.ry;
}
// Vart en enhet ska: närmaste utpost som inte är lagets (längs vägarna), annars fiendens HQ.
function goal(s, e) {
  const from = e.node ?? nearestNode(e);
  let best = 1 - e.team, bl = Infinity;
  s.posts.forEach((p, i) => { if (p.owner !== e.team) { const r = route(from, i + 2); if (r.len < bl) { bl = r.len; best = i + 2; } } });
  return best;
}
function stepUnit(s, e, dt) {
  const k = KINDS[e.kind];
  e.cd -= dt;
  const t = findTarget(s, e, e.team, k.range, k.air);
  if (t) {
    e.aim = Math.atan2(t.x - e.x, t.z - e.z); e.ry = e.aim;
    if (e.cd <= 0) { fire(s, e, t, k.dmg, e.team, e.kind); e.cd = k.rate; }
    if (!k.fly) return;   // markenheter stannar och skjuter, flygare fortsätter cirkla
  }
  // mål och väg
  if (!e.path.length) { const g = goal(s, e); e.path = route(e.node ?? nearestNode(e), g).path; e.goal = g; if (!e.path.length) e.path = [g]; }
  const n = NODES[e.path[0]], p = e.path[0] >= 2 ? s.posts[e.path[0] - 2] : null;
  let tx = n.x, tz = n.z;
  if (k.fly) { tx = n.x + Math.sin(s.t * 1.3 + e.id) * 3; tz = n.z + Math.cos(s.t * 1.3 + e.id) * 3; }
  const dx = tx - e.x, dz = tz - e.z, dist = Math.hypot(dx, dz);
  const stay = p && p.owner !== e.team && e.path.length === 1 && k.cap > 0;   // står kvar tills utposten är tagen
  if (dist < (stay ? 2.2 : 1.6)) {
    if (stay) return;
    e.node = e.path.shift();
    if (!e.path.length) { const g = goal(s, e); e.path = g === e.node ? [] : route(e.node, g).path; }
    if (e.node === 1 - e.team) e.path = [];   // vid fiendens HQ: stå kvar (och skjut)
    return;
  }
  const sp = k.spd * dt;
  e.x += dx / dist * sp; e.z += dz / dist * sp;
  e.ry = Math.atan2(dx, dz);
  if (!k.fly) collide(e, s.blds);
}
function separate(s) {
  const list = s.ents.filter((e) => e.kind !== 'hq' && !(e.dead > 0));
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const a = list[i], b = list[j]; if (!!KINDS[a.kind].fly !== !!KINDS[b.kind].fly) continue;
    const dx = b.x - a.x, dz = b.z - a.z, r = a.r + b.r, dd = dx * dx + dz * dz;
    if (dd < r * r && dd > 1e-6) { const d = Math.sqrt(dd), k = (r - d) / d * 0.5; a.x -= dx * k; a.z -= dz * k; b.x += dx * k; b.z += dz * k; }
  }
  // och ut ur högkvarteren
  for (const h of s.ents.filter((e) => e.kind === 'hq')) for (const e of list) {
    if (KINDS[e.kind].fly) continue;
    const dx = e.x - h.x, dz = e.z - h.z, d = Math.hypot(dx, dz), r = h.r + e.r;
    if (d < r && d > 1e-6) { e.x = h.x + dx / d * r; e.z = h.z + dz / d * r; }
  }
}
// Utposten: lagens närvaro inom radien flyttar c mot +1 (lag 0) eller -1 (lag 1). Ägaren byts vid ±1, neutral vid 0.
function stepPost(s, p, dt) {
  const pres = [0, 0];
  for (const e of s.ents) {
    if (e.dead > 0 || e.hp <= 0 || d2(e, p) > CONFIG.cap * CONFIG.cap) continue;
    if (e.kind === 'mech') pres[e.team] += e.mode === 'walk' ? 1 : 0; else if (KINDS[e.kind].cap) pres[e.team] += KINDS[e.kind].cap;
  }
  const net = Math.min(1.5, pres[0]) - Math.min(1.5, pres[1]);
  p.contested = pres[0] > 0 && pres[1] > 0;
  p.taking = !!net && Math.abs(p.c + net * 1e-3) < 1 && !(p.owner >= 0 && Math.sign(net) === (p.owner ? -1 : 1));   // för ljuspelaren
  p.taking0 = p.c;
  if (net) {
    const before = p.c; p.c = clamp(p.c + net * CONFIG.capRate * dt, -1, 1);
    if (p.owner >= 0 && Math.sign(p.c) !== (p.owner ? -1 : 1) && Math.sign(before) === (p.owner ? -1 : 1)) { s.events.push({ k: 'lostpost', team: p.owner, x: p.x, z: p.z }); p.owner = -1; }
    if (p.owner < 0 && Math.abs(p.c) >= 1) { p.owner = p.c > 0 ? 0 : 1; s.stats[p.owner].caps++; s.events.push({ k: 'cap', team: p.owner, x: p.x, z: p.z }); }
  }
  if (p.owner >= 0) turret(s, p, { x: p.x, z: p.z, y: 2.4 }, KINDS.post, dt);
}
function stepShots(s, dt) {
  for (const sh of s.shots) {
    const t = s.ents.find((e) => e.id === sh.tid);
    if (!t || t.hp <= 0 || t.dead > 0) { sh.done = true; continue; }
    const ty = (t.y || 0) + 0.8, dx = t.x - sh.x, dy = ty - sh.y, dz = t.z - sh.z, d = Math.hypot(dx, dy, dz), sp = CONFIG.shotSpd * dt;
    if (d <= sp + 0.3) { sh.done = true; damage(s, t, sh.dmg, sh.team); continue; }
    sh.vx = dx / d; sh.vy = dy / d; sh.vz = dz / d;   // riktningen (för spåret)
    sh.x += dx / d * sp; sh.y += dy / d * sp; sh.z += dz / d * sp;
  }
  s.shots = s.shots.filter((x) => !x.done);
}
function damage(s, t, dmg, team) {
  if (s.winner >= 0) return;
  t.hp -= dmg * (t.kind === 'mech' && t.mode === 'hover' ? CONFIG.hoverTaken : 1); t.hit = 0.12;
  s.events.push({ k: 'hit', team: t.team, kind: t.kind, x: t.x, z: t.z, y: t.y });
  if (t.hp > 0) return;
  s.events.push({ k: 'boom', team: t.team, kind: t.kind, x: t.x, z: t.z, y: t.y || 0 });
  if (t.kind === 'hq') { s.winner = 1 - t.team; s.events.push({ k: 'win', team: s.winner }); return; }
  s.stats[1 - t.team].kills++; s.stats[t.team].lost++;
  s.credits[1 - t.team] += t.kind === 'mech' ? CONFIG.mechBounty : CONFIG.bounty;
  if (t.kind === 'mech') { t.dead = CONFIG.respawn; t.hp = 0; return; }
  s.ents = s.ents.filter((e) => e !== t);
}

/* ---------- Datorns befälhavare ---------- */
function think(s, team, dt) {
  const m = s.mech[team], D = CONFIG.diff[s.ai[1 - team] ? 1 : s.diff];
  mechAi(s, team, m);
  s.think[team] -= dt; if (s.think[team] > 0) return;
  s.think[team] = D.think * (0.7 + rand(s) * 0.6);
  // köp: motdrag mot det motståndaren har mest av, annars en blandning
  const foe = { tank: 0, hover: 0, flyer: 0 };
  for (const e of s.ents) if (e.team !== team && foe[e.kind] != null) foe[e.kind]++;
  let want = foe.tank >= 3 ? 'flyer' : foe.flyer >= 2 ? 'hover' : foe.hover >= 3 ? 'tank' : UNITS[Math.floor(rand(s) * 3)];
  if (s.t < 25) want = 'hover';   // tidigt: snabba enheter som tar utposter
  if (s.credits[team] >= KINDS[want].cost) buy(s, team, want);
}
function mechAi(s, team, m) {
  if (m.dead > 0) return;
  const foe = s.mech[1 - team], home = HQ[team];
  let goalP = null, mode = 'hover';
  if (m.retreat || m.hp < m.max * 0.35) { m.retreat = m.hp < m.max * 0.92; goalP = home; }
  else if (!(foe.dead > 0) && d2(m, foe) < 12 * 12 && m.hp > foe.hp * 0.8) { goalP = d2(m, foe) > 36 ? foe : null; mode = 'walk'; }
  else {
    let best = null, bd = Infinity;
    for (const p of s.posts) if (p.owner !== team || (p.contested)) { const dd = d2(m, p); if (dd < bd) { bd = dd; best = p; } }
    if (best) { goalP = bd > 1.5 * 1.5 ? best : null; if (bd < 7 * 7) mode = 'walk'; }
    else { const h = enemyHQ(s, team); goalP = d2(m, h) > 9 * 9 ? h : null; mode = 'walk'; }
  }
  if (m.mode !== mode && !(m.morph > 0)) transform(s, team);
  if (!goalP) { m.mx = 0; m.mz = 0; return; }
  // via vägnätet om målet ligger långt bort
  let tgt = goalP;
  const a = nearestNode(m), b = nearestNode(goalP);
  if (a !== b && d2(m, goalP) > 15 * 15) { const r = route(a, b).path; const n = NODES[d2(m, NODES[a]) > 4 ? a : (r[0] ?? b)]; tgt = n; }
  const dx = tgt.x - m.x, dz = tgt.z - m.z, l = Math.hypot(dx, dz) || 1;
  m.mx = dx / l; m.mz = dz / l;
}

/* ---------- Spara och fortsätta en match ---------- */
// Bara vanliga värden (inga funktioner). Husen räknas fram igen ur fröet.
const ENT_KEYS = ['id', 'kind', 'team', 'x', 'z', 'y', 'hp', 'max', 'r', 'cd', 'ry', 'aim', 'path', 'node', 'goal', 'mode', 'dead', 'morph', 'retreat', 'mx', 'mz'];
export function snapshot(s) {
  return { v: 1, t: s.t, id: s.id, diff: s.diff, ai: s.ai, seed: s.seed, rs: s.rs, credits: s.credits, think: s.think, winner: s.winner, stats: s.stats,
    posts: s.posts.map((p) => ({ c: p.c, owner: p.owner, cd: p.cd })),
    ents: s.ents.map((e) => { const o = {}; for (const k of ENT_KEYS) if (e[k] !== undefined) o[k] = e[k]; return o; }),
    shots: s.shots.map((x) => ({ x: x.x, y: x.y, z: x.z, tid: x.tid, dmg: x.dmg, team: x.team, kind: x.kind })) };
}
// Läser en sparad match och kontrollerar allt (trasigt eller okänt → null).
const RESTORE_KINDS = ['mech', 'hq', ...UNITS];
const team = (e) => e.team;
export function restore(o) {
  const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
  const num = (v, lo, hi) => { if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error('tal'); return clamp(v, lo, hi); };
  const int = (v, lo, hi) => Math.round(num(v, lo, hi));
  try {
    if (!isObj(o) || o.v !== 1 || !Array.isArray(o.ents) || !Array.isArray(o.posts) || o.posts.length !== POSTS.length || o.ents.length > 80) return null;
    const s = create({ diff: int(o.diff, 0, 2), ai: [false, true], seed: int(o.seed, 0, 2 ** 32 - 1) });
    s.t = num(o.t, 0, 1e6); s.rs = int(o.rs, 1, 2 ** 32 - 1); s.winner = o.winner === 0 || o.winner === 1 ? o.winner : -1;
    s.credits = [0, 1].map((i) => num(o.credits[i], 0, 999)); s.think = [0, 1].map((i) => num(o.think[i], -10, 10));
    s.stats = [0, 1].map((i) => { const x = isObj(o.stats[i]) ? o.stats[i] : {}; return { built: int(x.built ?? 0, 0, 1e6), kills: int(x.kills ?? 0, 0, 1e6), caps: int(x.caps ?? 0, 0, 1e6), lost: int(x.lost ?? 0, 0, 1e6) }; });
    s.posts.forEach((p, i) => { const q = o.posts[i]; if (!isObj(q)) throw new Error('post'); p.c = num(q.c, -1, 1); p.owner = q.owner === 0 || q.owner === 1 ? q.owner : -1; p.cd = num(q.cd, -10, 10); });
    const ents = [];
    for (const e of o.ents) {
      if (!isObj(e) || !RESTORE_KINDS.includes(e.kind) || (e.team !== 0 && e.team !== 1)) return null;   // bara kända sorter (inte namn från Object.prototype)
      const k = KINDS[e.kind], x = { id: int(e.id, 1, 1e9), kind: e.kind, team: e.team, x: num(e.x, -MAP.hw, MAP.hw), z: num(e.z, -MAP.hh, MAP.hh), y: num(e.y ?? 0, 0, 10),
        max: k.hp, hp: num(e.hp, -1e4, k.hp), r: k.r, cd: num(e.cd ?? 0, -10, 10), ry: num(e.ry ?? 0, -100, 100), hit: 0,
        path: Array.isArray(e.path) ? e.path.slice(0, 10).map((n) => int(n, 0, NODES.length - 1)) : [] };
      if (e.aim != null) x.aim = num(e.aim, -100, 100);
      if (e.node != null) x.node = int(e.node, 0, NODES.length - 1);
      if (e.goal != null) x.goal = int(e.goal, 0, NODES.length - 1);
      if (e.kind === 'hq') Object.assign(x, HQ[team(x)]);   // högkvarteret står alltid på sin plats
      if (e.kind === 'mech') Object.assign(x, { mode: e.mode === 'hover' ? 'hover' : 'walk', dead: num(e.dead ?? 0, 0, CONFIG.respawn), morph: num(e.morph ?? 0, 0, 1), retreat: !!e.retreat, mx: 0, mz: 0 });
      if (!(x.hp > 0) && !(x.dead > 0)) return null;   // levande med slut på hp: orimligt läge
      ents.push(x);
    }
    if ([0, 1].some((t) => ents.filter((e) => e.team === t && UNITS.includes(e.kind)).length > CONFIG.maxUnits)) return null;
    const one = (kind, team) => ents.filter((e) => e.kind === kind && e.team === team);
    if ([0, 1].some((t) => one('hq', t).length !== 1 || one('mech', t).length !== 1)) return null;
    if (new Set(ents.map((e) => e.id)).size !== ents.length) return null;
    s.ents = ents; s.mech = [one('mech', 0)[0], one('mech', 1)[0]];
    s.id = Math.max(int(o.id, 1, 1e9), ...ents.map((e) => e.id + 1));
    s.shots = Array.isArray(o.shots) ? o.shots.slice(0, 300).filter(isObj).map((x) => ({ x: num(x.x, -200, 200), y: num(x.y, -10, 50), z: num(x.z, -200, 200), tid: int(x.tid, 0, 1e9), dmg: num(x.dmg, 0, 100), team: x.team === 1 ? 1 : 0, kind: String(x.kind || '').slice(0, 12) })) : [];
    return s;
  } catch { return null; }
}
