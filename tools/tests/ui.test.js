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
T.test('inställningar: öppna, stäng av ljudet, Bakåt stänger', async () => {
  await click('[data-act=settings]');
  T.ok(q('#sheet').open, 'arket öppet');
  T.ok(!q('#sheet [data-on=crt]') && !q('#sheet [data-on=pixel]'), 'inga scanlines eller retropixlar');
  const box = q('#sheet [data-on=sound]'); box.click(); await T.wait(100);
  T.eq(self.GI.S.d.settings.sound, false);
  history.back(); await T.until(() => !q('#sheet').open, 'stängt med Bakåt');
});
T.test('radera all data: bekräftelse ovanpå arket', async () => {
  await click('[data-act=settings]'); await click('#sheet [data-act=wipeq]');
  T.ok(q('#cd-dialog').open, 'bekräftelse');
  q('#cd-dialog').close(); T.ok(q('#sheet').open, 'arket kvar');
  await click('#sheet [data-act=close]'); await T.until(() => !q('#sheet').open, 'stängt');
});
T.test('Kungsdrag: nytt parti, sparas, Bakåt till menyn', async () => {
  await click('#slots [data-i="0"]'); if (self.GI.S.d.sel !== 0) await click('#slots [data-i="0"]');
  await click('[data-act=play]', 400);
  T.ok(self.GI.S.game, 'spelet öppet'); T.eq(self.GI.S.d.cur, 'schack');
  await T.until(() => q('.ch-panel [data-ch=go]'), 'Nytt parti');
  await click('.ch-panel [data-ch=opt][data-k=mode][data-v=two]'); await click('.ch-panel [data-ch=go]', 300);
  T.ok(q('.ch-panel').hidden, 'rutan stängd'); T.ok(q('.ch-cv'), 'brädet');
  T.eq(self.GI.S.d.chess.game.mode, 'two');
  history.back(); await T.until(() => !self.GI.S.game, 'tillbaka till menyn');
  T.eq(self.GI.S.d.cur, null); T.ok(self.GI.S.d.chess.game, 'partiet finns kvar');
});
T.test('Matchboll: ny match, svep, sparas, Bakåt till menyn', async () => {
  await click('#slots [data-i="1"]'); if (self.GI.S.d.sel !== 1) await click('#slots [data-i="1"]');
  await click('[data-act=play]', 400);
  T.eq(self.GI.S.d.cur, 'tennis');
  await T.until(() => q('.tn-panel [data-tn=go]'), 'Ny match');
  await click('.tn-panel [data-tn=opt][data-k=surf][data-v=clay]'); T.eq(self.GI.S.d.tennis.opt.surf, 'clay');
  await click('.tn-panel [data-tn=go]', 300);
  T.ok(q('.tn-panel').hidden, 'rutan stängd'); T.ok(q('.tn-cv'), 'banan');
  T.eq(self.GI.S.d.tennis.match.surf, 'clay');
  const cv = q('.tn-cv'), r = cv.getBoundingClientRect(), at = (y) => ({ bubbles: true, pointerId: 7, clientX: r.left + r.width / 2, clientY: r.top + y });
  cv.dispatchEvent(new PointerEvent('pointerdown', at(r.height * 0.7))); cv.dispatchEvent(new PointerEvent('pointerup', at(r.height * 0.7)));
  await T.wait(200);
  await click('.tn-more'); T.ok(q('.tn-panel [data-tn=quitq]'), 'Ge upp finns');
  history.back(); await T.until(() => q('.tn-panel').hidden, 'menyn stängd med Bakåt');
  history.back(); await T.until(() => !self.GI.S.game, 'tillbaka till menyn');
  T.eq(self.GI.S.d.cur, null); T.ok(self.GI.S.d.tennis.match, 'matchen finns kvar');
});
