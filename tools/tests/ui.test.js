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
T.test('radera all data: bekräftelse ovanpå arket', async () => {
  await click('[data-act=settings]'); await click('#sheet [data-act=wipeq]');
  T.ok(q('#sheet2').open, 'bekräftelse');
  await click('#sheet2 [data-act=close]'); T.ok(!q('#sheet2').open, 'avbrutet'); T.ok(q('#sheet').open, 'arket kvar');
  await click('#sheet [data-act=close]'); await T.until(() => !q('#sheet').open, 'stängt');
});
