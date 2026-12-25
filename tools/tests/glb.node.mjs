// GLB-inläsaren (games/glb.js): bygger små GLB-filer i minnet och kontrollerar tolkningen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseGLB, b64ToBuf } from '../../games/glb.js';

// En GLB med en kub (8 hörn, 12 trianglar) i en nod som flyttas och skalas, material och normaler.
export function makeGLB(o = {}) {
  const P = [], I = [];
  for (let i = 0; i < 8; i++) P.push(i & 1 ? 1 : -1, i & 2 ? 1 : -1, (i & 4 ? 1 : -1) * 2);
  for (const f of [[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]]) I.push(f[0], f[1], f[2], f[0], f[2], f[3]);
  const pos = new Float32Array(P), idx = new Uint16Array(I), bin = new Uint8Array(pos.byteLength + idx.byteLength + 2);
  bin.set(new Uint8Array(pos.buffer), 0); bin.set(new Uint8Array(idx.buffer), pos.byteLength);
  const json = { asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0, translation: [5, 6, 7], scale: [3, 3, 3] }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1, material: 0, ...(o.draco ? { extensions: { KHR_draco_mesh_compression: {} } } : {}) }] }],
    materials: [{ pbrMetallicRoughness: { baseColorFactor: [1, 0.5, 0.2, 1], metallicFactor: 0, roughnessFactor: 0.4 }, alphaMode: 'MASK', alphaCutoff: 0.3 }],
    buffers: [{ byteLength: bin.byteLength }], bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: pos.byteLength }, { buffer: 0, byteOffset: pos.byteLength, byteLength: idx.byteLength }],
    accessors: [{ bufferView: 0, componentType: 5126, count: 8, type: 'VEC3', min: [-1, -1, -2], max: [1, 1, 2] }, { bufferView: 1, componentType: 5123, count: I.length, type: 'SCALAR' }],
    ...(o.req ? { extensionsRequired: [o.req], extensionsUsed: [o.req] } : {}) };
  let js = new TextEncoder().encode(JSON.stringify(json)); const pad = (4 - js.length % 4) % 4; js = new Uint8Array([...js, ...Array(pad).fill(32)]);
  const total = 12 + 8 + js.length + 8 + bin.byteLength, out = new Uint8Array(total), dv = new DataView(out.buffer);
  dv.setUint32(0, 0x46546c67, true); dv.setUint32(4, 2, true); dv.setUint32(8, total, true);
  dv.setUint32(12, js.length, true); dv.setUint32(16, 0x4e4f534a, true); out.set(js, 20);
  const b = 20 + js.length; dv.setUint32(b, bin.byteLength, true); dv.setUint32(b + 4, 0x004e4942, true); out.set(bin, b + 8);
  return out.buffer;
}

test('GLB: kub tolkas, centreras och normeras', () => {
  const P = parseGLB(makeGLB());
  assert.equal(P.tris, 12); assert.equal(P.prims.length, 1);
  assert.deepEqual(P.box.min.map((v) => +v.toFixed(3)), [-0.25, -0.25, -0.5]); assert.deepEqual(P.box.max.map((v) => +v.toFixed(3)), [0.25, 0.25, 0.5]);
  assert.ok(P.prims[0].nor && P.prims[0].nor.length === 24, 'normaler räknas fram när de saknas');
  const m = P.materials[0]; assert.equal(m.alpha, 'MASK'); assert.equal(m.cutoff, 0.3); assert.equal(m.rough, 0.4); assert.deepEqual(m.base, [1, 0.5, 0.2, 1]);
});
test('GLB: vridning så att framåt blir +Z', () => {
  const P = parseGLB(makeGLB(), { yaw: Math.PI / 2 });   // kubens långa axel (z) hamnar längs x
  assert.ok(Math.abs(P.box.max[0] - 0.5) < 1e-6 && Math.abs(P.box.max[2] - 0.25) < 1e-6);
});
test('GLB: fel och komprimering avvisas', () => {
  assert.throws(() => parseGLB(new ArrayBuffer(40)), /inte en GLB/);
  assert.throws(() => parseGLB(makeGLB({ draco: true })), /Draco/);
  assert.throws(() => parseGLB(makeGLB({ req: 'KHR_texture_basisu' })), /kräver/);
  const b = new Uint8Array(makeGLB()); assert.equal(b64ToBuf(Buffer.from(b).toString('base64')).byteLength, b.byteLength);
});
