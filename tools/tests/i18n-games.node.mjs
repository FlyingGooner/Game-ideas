// i18n-games.node.mjs – varje svensk text i spelens kod (games/**/*.js, '…' med å/ä/ö) har engelska i i18n-en.js
// (ord eller mönster). Den gemensamma i18n-check läser inte games/, så det här testet täcker spelen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';

const root = new URL('../../', import.meta.url).pathname;
const dict = new Map(), pats = [];
const I18N = { setKey() {}, add(m, p = []) { for (const [k, v] of Object.entries(m)) dict.set(k, v); pats.push(...p); } };
vm.runInNewContext(readFileSync(join(root, 'i18n-en.js'), 'utf8'), { self: { I18N }, I18N });
const known = (s) => dict.has(s) || pats.some(([re]) => re.test(s));
const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : p.endsWith('.js') ? [p] : []; });

test('spelens svenska texter har engelska', () => {
  const miss = [];
  for (const f of walk(join(root, 'games'))) {
    const src = readFileSync(f, 'utf8').split('\n').map((l) => l.replace(/\/\/ .*$/, '')).join('\n');   // inte kommentarer
    for (const m of src.matchAll(/'([^'`\\\n]*[åäöÅÄÖ][^'`\\\n]*)'/g)) {
      const t = m[1].trim();
      if (t && !known(t) && !/^[a-zåäö]+$/.test(t) && t !== 'Vråken') miss.push(f.slice(root.length) + ': ' + t);
    }
  }
  assert.deepEqual(miss, []);
});
