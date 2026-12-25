// tools/glb2js.mjs – gör om en .glb (användarens egen 3D-modell) till en modul i models/ som appen kan läsa utan nätet.
// Användning: node tools/glb2js.mjs indata.glb namn [--yaw grader]
// Kontrollerar filen med samma tolkning som appen (games/glb.js) och skriver models/namn.js (base64).
import { readFileSync, writeFileSync } from 'node:fs';
import { parseGLB, MAX_BYTES } from '../games/glb.js';
const [src, name] = process.argv.slice(2).filter((a, i, all) => !a.startsWith('--') && !(all[i - 1] || '').startsWith('--'));
if (!src || !name || !/^[a-z0-9-]+$/.test(name)) { console.error('Användning: node tools/glb2js.mjs indata.glb namn (a–z, 0–9, -)'); process.exit(1); }
const yi = process.argv.indexOf('--yaw'), yaw = yi > 0 ? Number(process.argv[yi + 1]) * Math.PI / 180 : 0;
const b = readFileSync(src); if (b.length > MAX_BYTES) { console.error(`För stor: ${(b.length / 1048576).toFixed(1)} MB (högst ${MAX_BYTES / 1048576} MB)`); process.exit(1); }
const buf = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
const P = parseGLB(buf, { yaw });
const out = `// models/${name}.js – användarens egen 3D-modell (GLB, ${(b.length / 1024).toFixed(0)} kB, ${P.tris} trianglar, ${P.images.filter(Boolean).length} bilder). Byggd med tools/glb2js.mjs.\nexport const YAW = ${yaw};\nexport const GLB = '${b.toString('base64')}';\n`;
writeFileSync(new URL(`../models/${name}.js`, import.meta.url), out);
console.log(`models/${name}.js: ${P.tris} trianglar, ${P.prims.length} delar, ${P.materials.length} material, ${P.images.filter(Boolean).length} bilder, ${(out.length / 1024).toFixed(0)} kB`);
