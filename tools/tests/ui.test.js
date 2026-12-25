// UI-flöden (T-API) i single-HTML-bygget (template/tools/ui-run.js). Testerna använder aldrig nätet.
const q = (s) => document.querySelector(s);
const click = async (s, ms = 150) => { const e = q(s); if (!e) throw new Error('saknas: ' + s); e.click(); await T.wait(ms); };

T.test('start: intro, tryck ger menyn', async () => {
  await T.until(() => q('#version').textContent, 'version');
  T.ok(/\d+\.\d+\.\d+/.test(q('#version').textContent));
  T.eq(self.GI.S.phase === 'intro' || self.GI.S.phase === 'title', true);
  document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
  await T.until(() => self.GI.S.phase === 'menu', 'menyn');
  T.ok(!q('#menu').hidden, 'menyn syns'); T.ok(q('#title').hidden, 'titeln dold');
});
T.test('meny: facken, pilar och tomt fack', async () => {
  T.eq(q('#slots').children.length, self.GI.slots().length);
  const s0 = self.GI.S.d.sel;
  await click('[data-act=next]'); T.eq(self.GI.S.d.sel, (s0 + 1) % self.GI.slots().length);
  await click('[data-act=prev]'); T.eq(self.GI.S.d.sel, s0);
  await click('#slots [data-i="3"]'); T.eq(self.GI.S.d.sel, 3);
  T.ok(q('#slots [data-i="3"]').classList.contains('on'), 'markerat');
  T.eq(JSON.parse(localStorage.getItem('gi.data')).sel, 3);
  if (!self.GI.slots()[3]) { T.ok(!q('#soon').hidden, 'Kommer snart'); await click('[data-act=play]'); T.ok(!q('#snackbar').hidden, 'tomt fack sägs'); }
});
T.test('inställningar: öppna, stäng av scanlines, Bakåt stänger', async () => {
  await click('[data-act=settings]');
  T.ok(q('#sheet').open, 'arket öppet');
  const box = q('#sheet [data-on=crt]'); box.click(); await T.wait(100);
  T.eq(self.GI.S.d.settings.crt, false); T.ok(!document.body.classList.contains('crt-on'), 'scanlines av');
  history.back(); await T.until(() => !q('#sheet').open, 'stängt med Bakåt');
});
T.test('radera all data: frågar först', async () => {
  await click('[data-act=settings]'); await click('#sheet [data-act=wipeq]');
  T.ok(q('#cd-dialog').open, 'bekräftelse');
  q('#cd-dialog').close('cancel'); await T.wait(100);
  T.ok(q('#sheet').open, 'arket kvar');
  await click('#sheet [data-act=close]'); await T.until(() => !q('#sheet').open, 'stängt');
});
T.test('grafik: 60 bilder/s och hög upplösning sparas', async () => {
  await click('[data-act=settings]');
  await click('#sheet [data-act=fps][data-v="60"]'); await click('#sheet [data-act=res][data-v=high]');
  const d = JSON.parse(localStorage.getItem('gi.data'));
  T.eq(d.settings.fps, 60); T.eq(d.settings.res, 'high'); T.ok(!document.body.classList.contains('pixel'), 'inte pixlig');
  await click('#sheet [data-act=res][data-v=low]'); T.ok(!document.body.classList.contains('pixel'), 'gen 6: mjuk, inte pixlig');
  await click('#sheet [data-act=gen][data-v=gen5]'); T.eq(JSON.parse(localStorage.getItem('gi.data')).settings.gen, 'gen5'); T.ok(document.body.classList.contains('pixel'), 'gen 5: pixlig');   // resten av testerna i gen 5 (lättare utan grafikkort)
  await click('#sheet [data-on=meter]'); T.ok(q('.meter'), 'mätaren syns'); await click('#sheet [data-on=meter]');
  await click('#sheet [data-act=close]'); await T.until(() => !q('#sheet').open, 'stängt');
});
T.test('Stålfront: genomgång, start, köp, paus med Bakåt, avsluta', async () => {
  await click('#slots [data-i="0"]'); await click('#slots [data-i="0"]', 400);
  T.eq(self.GI.S.phase, 'game'); T.ok(!q('#game').hidden, 'spelet syns');
  T.ok(q('.sf-panel') && !q('.sf-panel').hidden, 'genomgången'); T.eq(self.GI.game.phase, 'brief');
  await click('.sf-panel [data-sf=weapon][data-i="1"][data-v="1"]'); T.eq(JSON.parse(localStorage.getItem('gi.data')).opt.stalfront.w1, 1, 'vapen valt');
  const sl = q('.sf-panel [data-sf=sens]'); sl.value = '8'; sl.dispatchEvent(new Event('input', { bubbles: true }));
  T.eq(JSON.parse(localStorage.getItem('gi.data')).opt.stalfront.sens, 7, 'styrkänslighet sparad'); T.eq(sl.nextSibling.textContent, '8');
  await click('.sf-panel [data-sf=go]', 300);
  T.eq(self.GI.game.phase, 'play'); T.ok(q('.sf-panel').hidden, 'panelen borta');
  const s = self.GI.game.state, n0 = s.ents.length; s.credits[0] = 100;
  await click('.sf-buy[data-k=tank]'); T.eq(s.ents.length, n0 + 1, 'stridsvagn köpt');
  await click('.sf-buy[data-k=drone]'); T.eq(s.ents.length, n0 + 2, 'drönare köpt');
  T.eq(s.load[0][1], 1, 'slagkanonen med'); await click('[data-sf=fire][data-slot="1"]'); T.ok(s.shots.some((x) => x.free) || s.ammo[0][0] < 8, 'tungt avfyrat');
  // joysticken: dra uppåt – roboten kör framåt; släpp – spaken går tillbaka
  // (står telefonen upp är sidan vriden 90°: då är sidans "upp" skärmens högra kant)
  const pad = q('.sf-joy'), r = pad.getBoundingClientRect(), z0 = s.mech[0].z, rot = document.documentElement.classList.contains('rot');
  const ev = (t) => pad.dispatchEvent(new PointerEvent(t, { bubbles: true, pointerId: 7, clientX: rot ? r.right - 5 : r.left + r.width / 2, clientY: rot ? r.top + r.height / 2 : r.top + 5 }));
  ev('pointerdown'); T.ok(pad.classList.contains('on') && q('.sf-knob').style.transform.includes('-'), 'spaken uppåt');
  await T.wait(500); T.ok(s.mech[0].z < z0 - 0.5, 'kör framåt'); ev('pointerup'); T.ok(!pad.classList.contains('on') && !q('.sf-knob').style.transform, 'släppt');
  await click('.sf-morph'); T.eq(s.mech[0].mode, 'hover');
  // svep på planen: uppåt = kameran lägre (sparas)
  const c0 = JSON.parse(localStorage.getItem('gi.data')).opt.stalfront.cam ?? 4, ov = q('.sf-ov'), orr = ov.getBoundingClientRect();
  const sw = (t, d) => ov.dispatchEvent(new PointerEvent(t, { bubbles: true, pointerId: 9, clientX: rot ? orr.left + orr.width / 2 + d : orr.left + orr.width / 2, clientY: rot ? orr.top + orr.height / 2 : orr.top + orr.height / 2 - d }));
  sw('pointerdown', 0); sw('pointermove', 60); sw('pointerup', 60);
  T.ok(JSON.parse(localStorage.getItem('gi.data')).opt.stalfront.cam > c0 || c0 === 9, 'svep uppåt: kameran lägre');
  const t0 = s.t; await T.wait(400); T.ok(s.t > t0, 'tiden går');
  history.back(); await T.until(() => q('#sheet').open, 'paus');
  const t1 = s.t; await T.wait(300); T.eq(s.t, t1, 'pausat');
  await click('#sheet [data-act=resume]'); await T.until(() => !q('#sheet').open, 'fortsätter');
  await click('.sf-pause'); await T.until(() => q('#sheet').open, 'paus igen');
  await click('#sheet [data-act=quit]', 300);
  await T.until(() => self.GI.S.phase === 'menu', 'tillbaka i menyn'); T.ok(!self.GI.game, 'spelet stängt');
});
T.test('Stålfront: matchen sparas och fortsätter efter omstart', async () => {
  await click('[data-act=play]', 300); await click('.sf-panel [data-sf=go]', 300);
  self.GI.game.state.credits[0] = 777;
  await click('.sf-pause', 200);
  const m = JSON.parse(localStorage.getItem('gi.match'));
  T.eq(m.id, 'stalfront'); T.ok(m.data.credits[0] >= 777, 'krediterna sparade');
  // samma start som när appen öppnas igen
  await click('#sheet [data-act=resume]', 200);
  T.ok(self.GI.game.save, 'kan spara');
  await click('.sf-pause', 200); await click('#sheet [data-act=quit]', 300);
  T.eq(localStorage.getItem('gi.match'), null, 'Avsluta rensar');
});
T.test('Stålfront: vinst sparas som rekord', async () => {
  await click('[data-act=play]', 300); await click('.sf-panel [data-sf=go]', 300);
  const s = self.GI.game.state; s.credits[0] = 100;
  await click('.sf-buy[data-k=tank]');
  const t = s.ents.find((e) => e.kind === 'tank' && e.team === 0); const hq1 = s.ents.find((e) => e.kind === 'hq' && e.team === 1); t.x = hq1.x; t.z = hq1.z + 3;   // stridsvagnen kör in i fiendens bas
  await T.until(() => self.GI.game.phase === 'end', 'slutrutan', 6000);
  T.ok(/SEGER|VICTORY/.test(q('.sf-panel').textContent), 'seger');
  T.eq(JSON.parse(localStorage.getItem('gi.data')).rec.stalfront.wins, 1);
  await click('.sf-panel [data-sf=quit]', 300); await T.until(() => self.GI.S.phase === 'menu', 'menyn');
});
T.test('Blixtbana: start, knappar, vänd sidorna, mål och rekord', async () => {
  await click('#slots [data-i="1"]'); await click('#slots [data-i="1"]', 400);
  T.eq(self.GI.S.phase, 'game'); T.ok(q('.bl-panel') && !q('.bl-panel').hidden, 'panelen'); T.eq(self.GI.game.phase, 'brief');
  await click('.bl-panel [data-bl=ctl][data-v="0"]'); T.ok(q('.bl-pad.steer').classList.contains('left') && q('.bl-pad.boostk').classList.contains('right'), 'förval: ◀ ▶ vänster, boost höger');
  await click('.bl-panel [data-bl=flip]'); T.ok(q('.bl-pad.steer').classList.contains('right') && q('.bl-pad.boostk').classList.contains('left'), 'vända sidor');
  T.eq(JSON.parse(localStorage.getItem('gi.data')).opt.blixtbana.flip, 1, 'sparat');
  await click('.bl-panel [data-bl=go]'); T.eq(self.GI.game.phase, 'race'); T.ok(q('.bl-panel').hidden, 'panelen borta');
  await T.until(() => self.GI.game.race.t > 3.3, 'nedräkningen', 6000);
  const r = self.GI.game.race, me = r.cars[0]; T.ok(me.v > 1, 'gasar själv');
  const key = q('.bl-key.r'), b = key.getBoundingClientRect(), ev = (el, t, id) => { const bb = el.getBoundingClientRect(); el.closest('.bl-pad').dispatchEvent(new PointerEvent(t, { bubbles: true, pointerId: id, clientX: bb.left + bb.width / 2, clientY: bb.top + bb.height / 2 })); };
  void b; ev(key, 'pointerdown', 11); T.eq(r.input.steer, 1, 'höger'); ev(key, 'pointerup', 11); T.eq(r.input.steer, 0, 'släppt');
  me.cd = 0; me.energy = 80; ev(q('.bl-key.b'), 'pointerdown', 12); await T.wait(80); T.ok(me.boostT > 0, 'boost'); ev(q('.bl-key.b'), 'pointerup', 12);
  const L = (() => { let x = 0; for (const c of r.cars) x = Math.max(x, c.s); return x; })(); void L;
  me.lap = 2; me.s = self.GI.game.trackL - 50; me.ai = true;   // banorna är längre sedan 0.3.25
  await T.until(() => self.GI.game.phase === 'end', 'resultatet', 12000);
  T.ok(JSON.parse(localStorage.getItem('gi.data')).rec.blixtbana, 'rekordet sparat');
  await click('.bl-panel [data-bl=menu]', 300); await T.until(() => self.GI.S.phase === 'menu', 'menyn');
});
