// games/_mall/index.js – startmall för ett nytt spel (0.3.21). Kopiera mappen, byt namn och id, lägg till spelet i
// games/index.js (GAMES), filerna i sw.js (ASSETS) och index.html (modulepreload), och skriv spelets avsnitt i docs/SPEC.md.
// Mallen visar en liten stad i regn med strålkastare och en farkost som kör runt; allt kommer från games/kit.js (mallen
// ovanpå motorn): grafiknivåerna Retro–Mobil max, ljusstämning, punktljus, himmel, regn, ljuskäglor, ljusspår och partiklar.
// Regler (CLAUDE.md): egna namn och egen grafik i kod, text via el()/textContent, ny svensk text → i18n-en.js, vågrätt läge.
import { Mesh, model, TEX, spriteMesh, hex, rng, stage, look, lights, skyDome, rainMesh, drawRain, beamMesh, drawBeams, trailPush, drawTrail } from '../kit.js';
import { el } from '../../ui.js';

const FOG = [0.05, 0.05, 0.1], NEON = ['#36d6e7', '#ff3da8'];
// Modellerna byggs en gång när ritaren finns (stage). Allt laddas upp till grafikkortet med R.upload.
const ST = stage((R) => {
  const g = new Mesh(), glow = new Mesh(), sky = new Mesh(), r = rng(5);
  g.with(TEX.asphalt, () => g.quad([-200, 0, -200], [-200, 0, 200], [200, 0, 200], [200, 0, -200], '#2a2c36'));
  for (let i = 0; i < 40; i++) {   // hus med fönster och neon
    const a = r() * Math.PI * 2, d = 40 + r() * 120, x = Math.cos(a) * d, z = Math.sin(a) * d, w = 8 + r() * 10, h = 15 + r() * 60;
    g.with(TEX.facade, () => g.box(x, 0, z, w, h, w, '#1c1e2a', '#101118'));
    for (let y = 4; y < h; y += 6) glow.box(x, y, z, w + 0.1, 0.3, w + 0.1, NEON[(r() * 2) | 0]);
  }
  skyDome(sky, [[-30, '#04060e'], [0, '#2a1a4a'], [30, '#0c1430'], [220, '#060a1c']]);
  const craft = new Mesh(); craft.with(TEX.metal, () => craft.box(0, 0.2, 0, 1.4, 0.4, 2.6, '#36d6e7', '#36d6e7', 0.7));
  return { g: R.upload(g), glow: R.upload(glow), sky: R.upload(sky), craft: R.upload(craft), spr: R.upload(spriteMesh()), rain: R.upload(rainMesh()), cone: R.upload(beamMesh()),
    beams: [[-120, -80, 0, 0.2], [100, 90, 2, -0.15]] };
});

// En bild: ljusstämning → frame → ljus → modeller → genomskinligt/additivt → finish (efterbehandling).
function draw(v, w, h, t) {
  const R = ST.R, M = ST.M, a = v.a, x = Math.cos(a) * 28, z = Math.sin(a) * 28, fx = -Math.sin(a), fz = Math.cos(a);
  look(R, { sun: 0.5, wet: 0.8 });
  const cam = { eye: [x - fx * 9, 4, z - fz * 9], tgt: [x + fx * 6, 1, z + fz * 6], fov: 1 };
  const vp = R.frame(w, h, cam, FOG, [60, 220]);
  lights(R, [[x - fx * 1.5, 0.6, z - fz * 1.5, 7, ...hex(NEON[0]).map((c) => c * 1.5)]], cam.tgt);
  R.draw(M.sky, model(cam.eye[0], 0, cam.eye[2]), { unlit: true, nofog: true });
  R.draw(M.g, model()); R.draw(M.glow, model(), { unlit: true });
  R.draw(M.craft, model(x, 0.5, z, Math.atan2(fx, fz)));
  trailPush(v.trail, [x - fx * 1.4, 0.7, z - fz * 1.4]); drawTrail(R, M.spr, v.trail, hex(NEON[0]));
  drawBeams(R, M.cone, M.beams, t); drawRain(R, M.rain, cam.eye, t, { y0: -18 });
  R.finish();
  return vp;
}
function preview(ctx, w, h, t, api) {
  if (!ST.ensure(api.canvas)) { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h); return; }
  const v = (preview.v ||= { a: 0, trail: [] }); v.a = t * 0.4; draw(v, w, h, t); ctx.drawImage(ST.R.canvas, 0, 0, w, h);
}
function start(api) {
  const root = api.root; ST.ensure(api.canvas);
  root.replaceChildren(el('button', { type: 'button', class: 'chip', text: 'Till menyn' }));
  root.firstChild.addEventListener('click', () => api.exit());
  const v = { a: 0, trail: [] };
  return {
    step(dt) { v.a += dt * 0.5; },
    draw(w, h, t, px) { if (ST.R) draw(v, Math.max(1, Math.round(w * px)), Math.max(1, Math.round(h * px)), t); },
    stop() {},
  };
}
export const MALL = { id: 'mall', name: 'Mall', genre: 'Mall', color: '#36d6e7', blurb: 'Startmall för nya spel.', preview, start };
