// Enhetstester (T-API) för store.js, games/index.js och render.js. Körs: node tools/node-unit.mjs tools/tests/unit.test.js
import { validate, defaults, addResult, exportText, importText } from '../../store.js';
import * as G from '../../games/stalfront/sim.js';
import { Mesh, model, toScreen, mul, perspective, lookAt, makeAtlas, TEX, SPR, spriteMesh } from '../../games/engine.js';
import { GAMES, SLOTS, slots } from '../../games/index.js';
import * as BX from '../../games/blixtbana/track.js';
import { VERTS, EDGES } from '../../render.js';
import { stats, verdict } from '../../games/teknik/index.js';
import { walkAt, LOOP } from '../../games/teknik/soldier.js';

T.test('store: trasigt eller okänt blir standardvärden', () => {
  T.eq(validate(null), defaults()); T.eq(validate('x'), defaults()); T.eq(validate([1]), defaults());
  const d = validate({ settings: { sound: false, crt: 'ja', evil: 1 }, sel: 999, other: true });
  T.eq(d.settings.sound, false); T.eq(d.settings.crt, true); T.eq(d.settings.fps, 30); T.eq(d.settings.res, 'low'); T.ok(!('evil' in d.settings));
  T.eq(validate({ settings: { fps: 60, res: 'high' } }).settings.fps, 60); T.eq(validate({ settings: { fps: 45, res: 'x' } }).settings.fps, 30);
  T.eq(validate({ settings: { pixel: false } }).settings.res, 'high', 'gamla Retropixlar av → hög');
  T.eq(d.sel, 99); T.ok(!('other' in d));
  T.eq(validate({ sel: -3 }).sel, 0); T.eq(validate({ sel: 2.6 }).sel, 3);
});
T.test('facken: alltid minst SLOTS, tomma = null', () => {
  const s = slots(); T.ok(s.length >= SLOTS); T.eq(s.filter(Boolean).length, GAMES.length);
});
T.test('spelen följer gränssnittet', () => {
  for (const g of GAMES) for (const k of ['id', 'name', 'genre', 'blurb', 'preview', 'start']) T.ok(k in g, g.id + ': ' + k);
});
T.test('Tekniklabbet: längst till höger, statistik, soldatens varv', () => {
  T.eq(slots()[SLOTS - 1].id, 'teknik', 'sista facket'); T.eq(slots()[0].id, 'stalfront'); T.eq(slots()[1].id, 'blixtbana'); T.eq(slots()[2], null);
  const s = stats([10, 10, 10, 10, 50]); T.ok(Math.abs(s.avg - 1000 / 18) < 0.01, 'medel'); T.eq(Math.round(s.low), 20, '1 % sämsta');
  T.eq(verdict(58), '60 bilder/s'); T.eq(verdict(30), '30 bilder/s'); T.eq(verdict(12), 'För tungt'); T.eq(stats([]).avg, 0);
  let prev = walkAt(0), maxStep = 0; for (let d = 0.5; d <= LOOP + 1; d += 0.5) { const p = walkAt(d); maxStep = Math.max(maxStep, Math.hypot(p.x - prev.x, p.z - prev.z)); prev = p; }
  T.ok(maxStep < 0.51, 'går utan hopp'); const a = walkAt(3), b = walkAt(3 + LOOP); T.ok(Math.abs(a.x - b.x) < 1e-6 && Math.abs(a.z - b.z) < 1e-6, 'varvet sluter sig');
});
T.test('ikosaedern: 12 hörn och 30 kanter', () => { T.eq(VERTS.length, 12); T.eq(EDGES.length, 30); });

T.test('store: rekord och val per spel städas', () => {
  const d = validate({ rec: { stalfront: { wins: 2.4, losses: -1, best: 'x' }, 'BAD id': { wins: 9 } }, opt: { stalfront: { diff: 7, evil: 'x' } } });
  T.eq(d.rec, { stalfront: { wins: 2, losses: 0, best: 0 } }); T.eq(d.opt.stalfront.diff, 7); T.eq(d.opt.stalfront.evil, 0);
  T.eq(validate({ opt: { blixtbana: { best0: 6543, x: 5e9 } } }).opt.blixtbana, { best0: 6543, x: 1e6 });   // bästa varv i hundradelar (sedan 0.3.13)
  addResult(d, 'stalfront', { win: true, time: 400 }); addResult(d, 'stalfront', { win: true, time: 300 }); addResult(d, 'stalfront', { win: false, time: 100 });
  T.eq(d.rec.stalfront, { wins: 4, losses: 1, best: 300 });
  const r = importText(exportText(d, '2026-12-25')); T.eq(r.data.rec, d.rec); T.ok(importText('{"app":"x"}').error);
});
T.test('motorn: modeller och projektion', () => {
  T.eq(new Mesh().box(0, 0, 0, 1, 1, 1, '#ff0000').count, 36);
  const vp = mul(perspective(1, 1, 0.5, 100), lookAt([0, 10, 10], [0, 0, 0]));
  T.eq(toScreen(vp, 0, 0, 0, 100, 100).map(Math.round), [50, 50]);
  const m = model(1, 2, 3); T.eq([m[12], m[13], m[14]], [1, 2, 3]);
});
T.test('motorn: texturatlas och sprites', () => {
  const a = makeAtlas(); T.eq([a.w, a.h, a.data.length], [256, 128, 256 * 128 * 4]);
  const px = (t, x, y) => { const i = (((t >> 3) * 32 + y) * 256 + (t & 7) * 32 + x) * 4; return [...a.data.slice(i, i + 4)]; };
  for (const t of Object.values(TEX)) { let sum = 0; for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) sum += px(t - 1, x, y)[0]; const avg = sum / 1024; T.ok(avg > 90 && avg < 160, 'yta ' + t + ' runt mitten: ' + Math.round(avg)); }
  for (let f = 0; f < 8; f++) T.ok(px(SPR.boom + f, 16, 16)[3] > 0 || f >= 4, 'explosion bild ' + f);   // (mitten slocknar från bild 4)
  T.eq(px(SPR.boom, 0, 0)[3], 0, 'genomskinlig kant');
  const m = new Mesh(); m.with(TEX.metal, () => m.box(0, 0, 0, 1, 1, 1, '#fff')); T.eq(m.d[9], TEX.metal); T.eq(m.mat, 0);
  T.eq(spriteMesh().count, 6);
});
T.test('Stålfront: alla kartor – vägnät, terräng, hus, symmetri och storlek', () => {
  T.eq(G.MAPS.length, 5);
  G.MAPS.forEach((M, mi) => {
    G.useMap(mi); const tag = M.id + ': ';
    for (let i = 0; i < G.NODES.length; i++) T.ok(G.route(0, i).len < Infinity, tag + 'nod ' + i);
    const blds = G.buildings(); T.ok(blds.length >= 16, tag + 'hus finns (' + blds.length + ')');
    const inB = (x, z, m) => blds.some((h) => Math.abs(h.x - x) < h.w / 2 + m && Math.abs(h.z - z) < h.d / 2 + m);
    for (const [ia, ib] of G.ROADS) {   // vägarna: aldrig vatten eller hus, och höjden ändras jämnt (ramper, inga trappsteg)
      const a = G.NODES[ia], b = G.NODES[ib]; let h0 = G.heightAt(a.x, a.z), ok = true;
      for (let k = 0; k <= 80; k++) { const x = a.x + (b.x - a.x) * k / 80, z = a.z + (b.z - a.z) * k / 80, h = G.heightAt(x, z); if (G.inWater(x, z) || inB(x, z, 0.8) || Math.abs(h - h0) > 0.4) ok = false; h0 = h; }
      T.ok(ok, tag + 'väg ' + ia + '–' + ib);
    }
    for (const p of [...G.STATIONS, ...G.HAZARDS, ...G.POSTS, ...G.HQ]) T.ok(!inB(p.x, p.z, 1) && !G.inWater(p.x, p.z) && Math.abs(p.x) < M.hw && Math.abs(p.z) < M.hh, tag + 'fritt vid ' + p.x + ',' + p.z);
    for (const h of G.HAZARDS) T.ok(!G.nearRoad(h, G.CONFIG.vent.r + 1.8), tag + 'ventil inte på vägen');
    // speglad: samma terräng och hus för båda lagen
    const r = G.rng(mi + 1);
    for (let k = 0; k < 300; k++) { const x = (r() - 0.5) * 2 * M.hw, z = (r() - 0.5) * 2 * M.hh; T.ok(G.heightAt(x, z) === G.heightAt(-x, -z) && G.inWater(x, z) === G.inWater(-x, -z), tag + 'symmetri ' + x.toFixed(1) + ',' + z.toFixed(1)); }
    T.ok(blds.every((b) => blds.some((c) => Math.abs(c.x + b.x) < 1e-9 && Math.abs(c.z + b.z) < 1e-9)), tag + 'husen speglade');
    // kompakt (kartspecen): svävaren tar sig mellan baser och torn på några sekunder
    const hv = G.KINDS.mech.hover.spd, sec = (a, b) => Math.hypot(a.x - b.x, a.z - b.z) / hv;
    T.ok(Math.max(...G.POSTS.map((p) => sec(G.HQ[0], p))) < 5, tag + 'bas → torn under 5 s');
    T.ok(sec(G.POSTS[0], G.POSTS[2]) < 4.5, tag + 'torn → torn under 4,5 s');
  });
  G.useMap(0);
  T.ok(G.inWater(0, 9) && G.inWater(0, -9) && !G.inWater(0, 20), 'Centrum: floderna');
  const P = G.PLATS[0]; T.eq(G.heightAt(0, 0), P.h); T.ok(G.heightAt(7, 0) > 0 && G.heightAt(7, 0) < P.h, 'ramp'); T.eq(G.heightAt(0, 6), 0);
});
T.test('Stålfront: köp kostar poäng och har tak per sort', () => {
  const s = G.create(); s.credits[0] = 999;
  T.ok(G.buy(s, 0, 'tank')); T.eq(s.credits[0], 999 - G.KINDS.tank.cost);
  T.ok(!G.buy(s, 0, 'nej')); T.ok(!G.buy(s, 0, 'hq')); s.credits[1] = 0; T.ok(!G.buy(s, 1, 'drone'));
  for (let i = 0; i < 20; i++) { s.credits[0] = 999; s.t += 5; G.buy(s, 0, 'tank'); G.buy(s, 0, 'drone'); }
  T.eq(s.ents.filter((e) => e.team === 0 && e.kind === 'tank').length, G.CONFIG.maxUnits.tank);
  T.eq(s.ents.filter((e) => e.team === 0 && e.kind === 'drone').length, G.CONFIG.maxUnits.drone);
  const lanes = s.ents.filter((e) => e.kind === 'tank').map((e) => e.lane); T.ok(lanes.includes(0) && lanes.includes(1), 'båda vägarna');
});
T.test('Stålfront: torn tas genom att stå bredvid, skjuts sönder och blir neutralt igen', () => {
  const s = G.create({ ai: [false, false] }), p = s.posts[0], m = s.mech[0], f = s.mech[1];
  m.x = p.x + 2; m.z = p.z; f.x = p.x - 2; f.z = p.z;   // båda bredvid: inget händer
  for (let i = 0; i < 40; i++) G.step(s, 1 / 10, {});
  T.eq(p.owner, -1, 'omstritt');
  f.x = 20; f.z = -40;
  for (let i = 0; i < 40 && p.owner < 0; i++) { m.x = p.x + 2; m.z = p.z; G.step(s, 1 / 10, {}); }
  T.eq(p.owner, 0, 'taget'); T.eq(s.stats[0].caps, 1);
  s.shots.push({ x: p.x, y: 1, z: p.z, tid: p.id, dmg: 9999, team: 1 }); G.step(s, 1 / 30, {});
  T.ok(p.down > 0 && p.owner === -1, 'nere'); T.eq(s.credits[1] > G.CONFIG.start, true, 'poäng för tornet');
  m.x = 0; m.z = 30;
  for (let i = 0; i < 30 * (G.CONFIG.towerDown + 0.5); i++) G.step(s, 1 / 30, {});
  T.ok(!(p.down > 0) && p.hp === p.max && p.owner === -1, 'tillbaka neutralt');
});
T.test('Stålfront: gående tar rampen men inte floden, svävare tvärtom', () => {
  const run = (mode, x, z, ry, secs) => { const s = G.create({ ai: [false, false] }), m = s.mech[0]; s.blds = []; m.mode = mode; m.x = x; m.z = z; m.ry = ry; s.mech[1].x = 20; s.mech[1].z = -44; for (let i = 0; i < secs * 30; i++) G.step(s, 1 / 30, { turn: 0, thrust: 1 }); return m; };
  G.useMap(0); const P = G.PLATS[0];
  const w = run('walk', 11, 0, -Math.PI / 2, 4); T.ok(w.x < 4 && Math.abs(w.y - P.h) < 0.01, 'gående uppe på plattan: ' + w.x.toFixed(1));
  const h = run('hover', 11, 0, -Math.PI / 2, 4); T.ok(h.x > P.w + P.ramps[0].len - 0.2, 'svävare stannar vid rampen: ' + h.x.toFixed(1));
  const w2 = run('walk', 0, 20, Math.PI, 4); T.ok(w2.z > 11, 'gående stannar vid floden: ' + w2.z.toFixed(1));
  const h2 = run('hover', 0, 20, Math.PI, 2); T.ok(h2.z < 7, 'svävare över floden: ' + h2.z.toFixed(1));
});
T.test('Stålfront: drönare skjuter stridsvagnar men inte tvärtom; stridsvagn i fiendens bas vinner', () => {
  const s = G.create({ ai: [false, false] }); s.credits = [999, 999];
  G.buy(s, 0, 'tank'); G.buy(s, 1, 'drone');
  const t = s.ents.find((e) => e.kind === 'tank'), d = s.ents.find((e) => e.kind === 'drone');
  s.mech[0].x = 20; s.mech[0].z = 44; s.mech[1].x = -20; s.mech[1].z = -44;
  for (let i = 0; i < 30; i++) { t.x = 10; t.z = -30; d.x = 11; d.z = -30; G.step(s, 1 / 30, {}); }
  T.eq(d.hp, d.max, 'drönaren oskadd'); T.ok(t.hp < t.max, 'stridsvagnen träffad');
  t.hp = t.max; t.x = G.HQ[1].x; t.z = G.HQ[1].z + 3; G.step(s, 1 / 30, {});
  T.eq(s.winner, 0, 'in i basen');
});
T.test('Stålfront: motståndaren kommer tillbaka starkare', () => {
  const s = G.create({ ai: [false, false], level: 2 }), f = s.mech[1], max0 = f.max;
  s.ai[1] = true; f.hp = 1; s.shots.push({ x: f.x, y: 4, z: f.z, tid: f.id, dmg: 99, team: 0 }); G.step(s, 1 / 30, {});
  T.ok(f.dead > 0, 'nedskjuten'); T.eq(s.lvl[1], 3); T.eq(s.stats[0].kills, 1);
  s.ai[1] = false;
  for (let i = 0; i < 30 * (G.CONFIG.respawn + 0.5); i++) G.step(s, 1 / 30, {});
  T.ok(!(f.dead > 0) && f.max > max0 && f.hp === f.max, 'starkare: ' + Math.round(f.max));
});
T.test('Stålfront: spelaren låser bara framåt; tungt vapen utan mål går rakt fram', () => {
  const s = G.create({ ai: [false, false] }), m = s.mech[0]; s.credits[1] = 999; G.buy(s, 1, 'tank');
  const t = s.ents.find((e) => e.kind === 'tank'); m.x = 0; m.z = 25; m.ry = Math.PI; s.mech[1].x = 20; s.mech[1].z = -44;
  t.x = 0; t.z = 29; G.step(s, 1 / 30, { turn: 0, thrust: 0 }); T.eq(m.tgt, 0, 'bakom: ingen låsning');
  t.x = 0; t.z = 21; G.step(s, 1 / 30, { turn: 0, thrust: 0 }); T.eq(m.tgt, t.id, 'framför: låst');
  t.x = 15; t.z = 44; G.step(s, 1 / 30, { turn: 0, thrust: 0 });
  T.ok(G.fireWeapon(s, 0, 1), 'avfyrat'); const sh = s.shots.filter((x) => x.free); T.ok(sh.length >= 1 && sh[0].vz < -0.9, 'rakt fram');
});
T.test('Stålfront: stationer lagar, fyller på och kommer tillbaka', () => {
  const s = G.create({ ai: [false, false] }), m = s.mech[0], st = s.pickups.find((p) => p.type === 'repair');
  m.hp = 50; m.x = st.x; m.z = st.z; s.mech[1].x = 20; s.mech[1].z = -44; G.step(s, 1 / 30, {});
  T.ok(m.hp > 200, 'lagad'); T.ok(st.cd > 0, 'tom');
  const am = s.pickups.find((p) => p.type === 'ammo'); s.ammo[0] = [0, 0]; m.x = am.x; m.z = am.z; G.step(s, 1 / 30, {});
  T.ok(s.ammo[0][0] > 0 && s.ammo[0][1] > 0, 'påfyllt');
});
T.test('Stålfront: datorn mot datorn tar slut inom 20 minuter på alla kartor', () => {
  const times = [];
  for (let map = 0; map < G.MAPS.length; map++) for (const seed of [3, 7]) {
    const s = G.create({ ai: [true, true], seed, map });
    while (s.winner < 0 && s.t < 1200) { G.step(s, 1 / 20); s.events.length = 0; }
    T.ok(s.winner >= 0, G.MAPS[map].id + ': någon vann efter ' + Math.round(s.t) + ' s (frö ' + seed + ')'); times.push(G.MAPS[map].id + ' ' + Math.round(s.t));
  }
  console.log('  matchlängd (s):', times.join(', '));
});
T.test('Stålfront: gasventilen skadar det som står på marken när den flammar', () => {
  const s = G.create({ ai: [false, false], map: 2 }); s.credits[0] = 999; G.buy(s, 0, 'tank'); G.buy(s, 0, 'drone');
  const h = G.HAZARDS[0], t = s.ents.find((e) => e.kind === 'tank'), d = s.ents.find((e) => e.kind === 'drone');
  s.mech[0].x = 20; s.mech[0].z = 30; s.mech[1].x = -20; s.mech[1].z = -30;
  const put = () => { t.x = h.x; t.z = h.z; t.wp = 0; t.stun = 9; d.x = h.x; d.z = h.z; };
  while (G.ventOn(h, s.t)) { put(); G.step(s, 1 / 30, {}); }
  t.hp = t.max; for (let i = 0; i < 30 && !G.ventOn(h, s.t); i++) { put(); G.step(s, 1 / 30, {}); }
  if (!G.ventOn(h, s.t)) T.eq(t.hp, t.max, 'släckt: ingen skada');
  while (!G.ventOn(h, s.t)) { put(); G.step(s, 1 / 30, {}); }
  for (let i = 0; i < 15; i++) { put(); G.step(s, 1 / 30, {}); }
  T.ok(t.hp < t.max, 'stridsvagnen bränns'); T.eq(d.hp, d.max, 'drönaren flyger över');
});

T.test('Stålfront: en sparad match fortsätter likadant; trasig data avvisas', () => {
  const a = G.create({ ai: [false, true], seed: 5, map: 3 }); a.credits[0] = 200; G.buy(a, 0, 'tank'); G.buy(a, 0, 'drone');
  for (let i = 0; i < 600; i++) { G.step(a, 1 / 20, { turn: 0.3, thrust: 0.5 }); a.events.length = 0; }
  const snap = JSON.parse(JSON.stringify(G.snapshot(a))), b = G.restore(snap);
  T.ok(b, 'återställd'); T.eq(b.map, 3, 'samma karta');
  T.eq(b.ents.length, a.ents.length); T.eq(b.credits, a.credits); T.eq(b.posts.map((p) => p.owner), a.posts.map((p) => p.owner)); T.eq(b.lvl, a.lvl);
  for (let i = 0; i < 200; i++) { G.step(a, 1 / 20, { turn: 0.3, thrust: 0.5 }); G.step(b, 1 / 20, { turn: 0.3, thrust: 0.5 }); a.events.length = 0; b.events.length = 0; }
  T.eq(b.ents.map((e) => Math.round(e.x * 100)), a.ents.map((e) => Math.round(e.x * 100)), 'samma förlopp');
  T.eq(G.restore(null), null); T.eq(G.restore({ ...snap, v: 1 }), null, 'gammalt format');
  T.eq(G.restore({ ...snap, ents: snap.ents.filter((e) => e.kind !== 'hq') }), null, 'bas saknas');
  T.eq(G.restore({ ...snap, credits: ['x', 1] }), null, 'inte tal');
  const unit = snap.ents.find((e) => e.kind === 'tank' || e.kind === 'drone');
  for (const kind of ['constructor', '__proto__', 'toString', ['tank'], 'tower', 'nuke']) T.eq(G.restore({ ...snap, ents: [...snap.ents, { ...unit, id: 9999, kind }] }), null, 'sort ' + String(kind));
  T.eq(G.restore({ ...snap, ents: snap.ents.map((e) => (e.kind === 'mech' ? { ...e, hp: -50, dead: 0 } : e)) }), null, 'levande utan hp');
  const moved = G.restore({ ...snap, ents: snap.ents.map((e) => (e.kind === 'hq' ? { ...e, x: 10, z: 0 } : e)) });
  for (const h of moved.ents.filter((e) => e.kind === 'hq')) T.eq([h.x, h.z], [G.HQ[h.team].x, G.HQ[h.team].z], 'bas på plats');
  T.eq(G.restore({ ...snap, ents: [...snap.ents, ...Array.from({ length: 9 }, (_, i) => ({ ...unit, kind: 'tank', id: 5000 + i }))] }), null, 'för många enheter');
  const big = G.restore({ ...snap, credits: [1e9, 5] }); T.eq(big.credits[0], 999, 'tak');
});

T.test('Stålfront: spelaren styr som en stridsvagn (svänga, fram, bak)', () => {
  const s = G.create({ seed: 3 }), m = s.mech[0];
  m.x = G.NODES[5].x; m.z = G.NODES[5].z; m.ry = Math.PI; const x0 = m.x, z0 = m.z;
  G.step(s, 0.5, { turn: 1, thrust: 0 });
  T.ok(m.ry < Math.PI - 1, 'svänger höger'); T.ok(Math.hypot(m.x - x0, m.z - z0) < 0.01, 'står still medan den svänger');
  m.ry = Math.PI; const z1 = m.z; G.step(s, 0.5, { turn: 0, thrust: 1 });
  T.ok(m.z < z1 - 1.5, 'kör framåt (mot fienden)');
  m.vx = 0; m.vz = 0; const z2 = m.z; G.step(s, 0.5, { turn: 0, thrust: -1 });
  T.ok(m.z > z2 + 0.8 && m.z - z2 < z1 - z2 + 0.01 + 3, 'backar');
});

/* ---------- Blixtbana ---------- */
T.test('Blixtbana: banorna är slutna, breda nog och korsar sig bara på olika höjd', () => {
  for (const tr of BX.TRACKS) {
    const T2 = BX.build(tr); let km = 0, ymin = 1e9; for (const k of T2.K) km = Math.max(km, Math.abs(k)); for (const y of T2.Y) ymin = Math.min(ymin, y);
    T.ok(T2.L > 1600 && T2.L < 3200, tr.id + ' längd ' + T2.L.toFixed(0)); T.ok(1 / km > 35, tr.id + ' snävaste kurvan ' + (1 / km).toFixed(0) + ' m'); T.ok(ymin >= 0, tr.id + ' ovan mark');
    const a = BX.at(T2, 0), b = BX.at(T2, T2.L - 0.01); T.ok(Math.hypot(a.x - b.x, a.z - b.z) < 3, tr.id + ' sluten');
    for (let i = 0; i < T2.n; i += 3) for (let j = i + 40; j < T2.n; j += 3) { if (T2.n - (j - i) < 40) continue; const d = Math.hypot(T2.X[i] - T2.X[j], T2.Z[i] - T2.Z[j]); if (d < 2 * BX.CONFIG.hw + 6) T.ok(Math.abs(T2.Y[i] - T2.Y[j]) > 8, tr.id + ' korsar sig på samma höjd'); }
    for (const [f, d] of tr.pads) T.ok(f >= 0 && f < 1 && Math.abs(d) < BX.CONFIG.hw - 1, tr.id + ' boostplatta på banan');
  }
});
T.test('Blixtbana: datorn kör klart på alla banor utan att alla tappar energin', () => {
  for (let ti = 0; ti < BX.TRACKS.length; ti++) for (const seed of [3, 7]) {
    const r = BX.create({ track: ti, seed, level: 3, ai: [true] });
    while (r.t < 800 && r.finished + r.cars.filter((c) => c.out).length < BX.CONFIG.cars) { r.events.length = 0; BX.step(r, 1 / 30); }
    T.ok(r.finished >= 4, `bana ${ti} frö ${seed}: ${r.finished} i mål`);
    const times = r.cars.filter((c) => c.done).map((c) => c.time); T.ok(Math.min(...times) > 60 && Math.max(...times) < 220, 'rimliga tider ' + times.map((x) => x.toFixed(0)).join(' '));
  }
});
T.test('Blixtbana: styrning, vägg, boost och laddfält', () => {
  const r = BX.create({ track: 0, seed: 5 }), me = r.cars[0];
  for (let i = 0; i < 80; i++) BX.step(r, 1 / 30);   // nedräkningen (3 s)
  T.eq(me.v, 0, 'står still under nedräkningen');
  for (let i = 0; i < 60; i++) BX.step(r, 1 / 30);
  T.ok(me.v > 15, 'gasar själv');
  const d0 = me.d; r.input.steer = 1; for (let i = 0; i < 20; i++) BX.step(r, 1 / 30); T.ok(me.d > d0 + 0.5, 'svänger åt höger');
  r.input.steer = 1; const e0 = me.energy; me.vd = 20; for (let i = 0; i < 30; i++) BX.step(r, 1 / 30); T.ok(me.energy < e0, 'väggen tar energi'); T.ok(me.d <= BX.CONFIG.hw, 'stannar innanför väggen');
  r.input.steer = 0; me.cd = 0; const e1 = me.energy; r.input.boost = true; BX.step(r, 1 / 30); T.ok(me.boostT > 0 && me.energy < e1, 'boost kostar energi');
  const T2 = BX.trackOf(r); me.s = T2.tr.pit[0] * T2.L + 2; me.d = -BX.CONFIG.hw + 1.2; me.vd = 0; me.energy = 50; me.boostT = 0; for (let i = 0; i < 6; i++) BX.step(r, 1 / 30);
  T.ok(me.energy > 50, 'laddfältet laddar');
  me.energy = 0.5; me.d = BX.CONFIG.hw; me.vd = 30; for (let i = 0; i < 5; i++) BX.step(r, 1 / 30); T.ok(me.out, 'utan energi är man ute');
});
T.test('Blixtbana: loppet sparas och läses, trasigt blir null', () => {
  const r = BX.create({ track: 2, seed: 9 }); for (let i = 0; i < 300; i++) BX.step(r, 1 / 30);
  const o = JSON.parse(JSON.stringify(BX.snapshot(r))), r2 = BX.restore(o);
  T.eq(r2.track, 2); T.eq(r2.cars[0].s, r.cars[0].s); T.eq(Math.round(r2.t * 10), Math.round(r.t * 10));
  T.eq(BX.restore({ cars: [] }), null); T.eq(BX.restore(null), null);
  o.cars[0].energy = 1e9; o.cars[0].s = 'x'; const r3 = BX.restore(o); T.eq(r3.cars[0].energy, 100); T.ok(typeof r3.cars[0].s === 'number');
});
