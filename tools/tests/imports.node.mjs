// Node-test (node:test): varje namngiven import mellan appens ES-moduler finns som export i filen den hämtas från.
// Single-HTML-bygget lägger allt i ett scope och märker inte saknade exporter; webbläsaren stoppar då hela appen (0.2.0).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';

const root = new URL('../..', import.meta.url).pathname;
const files = [];
(function walk(d) { for (const f of readdirSync(d)) { const p = join(d, f); if (['tools', 'node_modules', '.git', 'dist'].includes(f)) continue; if (statSync(p).isDirectory()) walk(p); else if (f.endsWith('.js')) files.push(p); } })(root);
const exportsOf = (src) => new Set([...src.matchAll(/export\s+(?:const|let|function|class|async function)\s+([\w$]+)/g)].map((m) => m[1])
  .concat([...src.matchAll(/export\s+const\s+([\w$]+)\s*=[^;]*?,\s*([\w$]+)\s*=/g)].map((m) => m[2]))
  .concat([...src.matchAll(/export\s+const\s+[^;\n]*/g)].flatMap((m) => [...m[0].matchAll(/(?:^export\s+const\s+|,\s*)([\w$]+)\s*=/g)].map((x) => x[1])))
  .concat([...src.matchAll(/^export\s*\{([^}]*)\}/gm)].flatMap((m) => m[1].split(',').map((x) => x.trim().split(/\s+as\s+/).pop()).filter(Boolean))));
test('alla namngivna importer finns som export', () => {
  const miss = [];
  for (const f of files) {
    const src = readFileSync(f, 'utf8');
    for (const m of src.matchAll(/import\s*\{([^}]+)\}\s*from\s*'([^']+)'/g)) {
      const target = join(dirname(f), m[2]), ex = exportsOf(readFileSync(target, 'utf8'));
      for (const name of m[1].split(',').map((x) => x.trim().split(/\s+as\s+/)[0]).filter(Boolean)) if (!ex.has(name)) miss.push(`${relative(root, f)}: ${name} saknas i ${m[2]}`);
    }
  }
  assert.deepEqual(miss, []);
});
