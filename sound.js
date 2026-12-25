// sound.js – alla ljud skapas i koden med Web Audio (inga ljudfiler): menyljud, spelens effekter, steg, turbin,
// radioröster och musik. Sedan 0.3.8 dystopiskt och industriellt (användaren: inspirerat av 80-talets maskinkrigsfilmer –
// egna melodier och rytmer, inget kopierat): metallslag i en kall hall, tunga maskinpulser, mörka mattor i moll. Som på 90-talets konsoler: låg samplingsfrekvens (22 kHz), lite grövre upplösning och ett
// lågpassfilter på allt, så att ljudet låter som samplingar från förr.
let ac = null, noise = null, out = null, musicBus = null, verbM = null, verbF = null;
function ctx() {
  if (!ac) {
    const A = self.AudioContext || self.webkitAudioContext; if (!A) return null;
    try { ac = new A({ sampleRate: 22050, latencyHint: 'interactive' }); } catch { ac = new A(); }
    // utgången: lätt "bitkross" (färre nivåer) och lågpass vid 7 kHz (låter som 22 kHz även när enheten kör 48 kHz)
    const crush = ac.createWaveShaper(), curve = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) { const x = i / 511.5 - 1; curve[i] = Math.round(Math.tanh(x * 1.2) * 48) / 48; }
    crush.curve = curve;
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = Math.min(7000, ac.sampleRate * 0.45); lp.Q.value = 0.5;
    out = ac.createGain(); out.gain.value = 0.9; out.connect(crush).connect(lp).connect(ac.destination);
    musicBus = ac.createGain(); musicBus.gain.value = 0.32; musicBus.connect(out);
    // efterklang (stor, kall industrihall): impulssvar av brus som klingar av på 2,8 s, räknas fram här
    const len = Math.floor(ac.sampleRate * 2.8), ir = ac.createBuffer(2, len, ac.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
    const conv = ac.createConvolver(); conv.buffer = ir; const vg = ac.createGain(); vg.gain.value = 0.55; conv.connect(vg).connect(out);
    verbM = ac.createGain(); verbM.connect(musicBus); const sm = ac.createGain(); sm.gain.value = 0.5; verbM.connect(sm).connect(conv);   // musik med eko
    verbF = ac.createGain(); verbF.connect(out); const sf = ac.createGain(); sf.gain.value = 0.45; verbF.connect(sf).connect(conv);   // effekter med eko
  }
  if (ac.state === 'suspended') ac.resume().catch(() => {});
  if (!noise) { const n = ac.sampleRate; noise = ac.createBuffer(1, n, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; }
  return ac;
}
// Måste anropas från en tryckning första gången (webbläsarna kräver det).
export function unlock() { ctx(); }
function tone(f, dur, vol, type = 'square', at = 0, f1 = f, dest = null) {
  const a = ctx(); if (!a) return; const t = a.currentTime + Math.max(0, at), o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); if (f1 !== f) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(dest || out); o.start(t); o.stop(t + dur + 0.02);
}
function hiss(dur, vol, freq, q = 1, at = 0, type = 'lowpass', dest = null) {
  const a = ctx(); if (!a) return; const t = a.currentTime + Math.max(0, at), s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
  s.buffer = noise; s.loop = true; f.type = type; f.frequency.setValueAtTime(freq, t); if (type === 'lowpass') f.frequency.exponentialRampToValueAtTime(Math.max(60, freq * 0.15), t + dur); f.Q.value = q;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g).connect(dest || out); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
}
// Radioröst: en röst av formanter (vokaler) som "pratar" n stavelser, genom ett smalt radiofilter med brus och
// distorsion. Ingen talsyntes (den kan hämta röster från nätet) – texten står på skärmen, rösten ger känslan.
const VOWELS = [[800, 1200], [400, 2000], [300, 2300], [450, 800], [350, 700], [600, 1700]];
function voice(n, f0, at = 0.12) {
  const a = ctx(); if (!a) return; const t0 = a.currentTime + at, dur = n * 0.13 + 0.1;
  const src = a.createOscillator(); src.type = 'sawtooth'; src.frequency.setValueAtTime(f0, t0);
  const vib = a.createOscillator(), vg = a.createGain(); vib.frequency.value = 5.5; vg.gain.value = f0 * 0.04; vib.connect(vg).connect(src.frequency);
  const env = a.createGain(); env.gain.setValueAtTime(0.0001, t0);
  const f1 = a.createBiquadFilter(), f2 = a.createBiquadFilter(); f1.type = f2.type = 'bandpass'; f1.Q.value = 6; f2.Q.value = 9;
  const hp = a.createBiquadFilter(), lp = a.createBiquadFilter(), dist = a.createWaveShaper(), g = a.createGain();
  hp.type = 'highpass'; hp.frequency.value = 420; lp.type = 'lowpass'; lp.frequency.value = 2600;
  const c = new Float32Array(256); for (let i = 0; i < 256; i++) { const x = i / 127.5 - 1; c[i] = Math.tanh(x * 4); } dist.curve = c;
  g.gain.value = 0.11;
  src.connect(env); env.connect(f1); env.connect(f2); f1.connect(hp); f2.connect(hp); hp.connect(dist).connect(lp).connect(g).connect(out);
  for (let i = 0; i < n; i++) {
    const t = t0 + i * 0.13, [a1, a2] = VOWELS[Math.floor(Math.random() * VOWELS.length)], len = 0.08 + Math.random() * 0.05;
    f1.frequency.setValueAtTime(a1, t); f2.frequency.setValueAtTime(a2, t);
    src.frequency.setValueAtTime(f0 * (1 + (Math.random() - 0.5) * 0.25 - (i === n - 1 ? 0.15 : 0)), t);   // tonfall, sjunker på slutet
    env.gain.setValueAtTime(0.0001, t); env.gain.exponentialRampToValueAtTime(1, t + 0.015); env.gain.setValueAtTime(1, t + len - 0.02); env.gain.exponentialRampToValueAtTime(0.0001, t + len);
    if (Math.random() < 0.5) hiss(0.03, 0.05, 4000, 1, t - a.currentTime, 'highpass');   // konsonant
  }
  src.start(t0); vib.start(t0); src.stop(t0 + dur); vib.stop(t0 + dur);
  hiss(dur, 0.025, 2200, 0.7, at, 'bandpass');   // radiobrus under rösten
  tone(1800, 0.05, 0.03, 'square', at + dur);   // knapp när sändningen slutar
}

/* ---------- Ljud som pågår (turbin): håll vid liv genom att anropa loop() varje bild; tyst efter 0,3 s utan ---------- */
const loops = {};
export function loop(name, level = 0, pitch = 0) {
  const a = ctx(); if (!a) return;
  let L = loops[name];
  if (!L && level > 0) {
    // svävarens turbin: två sågtandsvågor och brus genom ett bandpass, pipet stiger med farten
    const g = a.createGain(); g.gain.value = 0; g.connect(out);
    const o1 = a.createOscillator(), o2 = a.createOscillator(), bp = a.createBiquadFilter(), n = a.createBufferSource(), nf = a.createBiquadFilter(), ng = a.createGain();
    o1.type = 'sawtooth'; o2.type = 'square'; bp.type = 'bandpass'; bp.Q.value = 4; o1.connect(bp); o2.connect(bp); bp.connect(g);
    n.buffer = noise; n.loop = true; nf.type = 'bandpass'; nf.frequency.value = 1400; nf.Q.value = 1.2; ng.gain.value = 0.6; n.connect(nf).connect(ng).connect(g);
    o1.start(); o2.start(); n.start();
    L = loops[name] = { g, o1, o2, bp, nf, last: 0, timer: 0 };
    L.timer = setInterval(() => { if (performance.now() - L.last > 300) { L.g.gain.setTargetAtTime(0, a.currentTime, 0.08); } }, 150);
  }
  if (!L) return;
  L.last = performance.now();
  const t = a.currentTime, f = 380 + pitch * 520;
  L.g.gain.setTargetAtTime(Math.min(1, level) * 0.06, t, 0.1);
  L.o1.frequency.setTargetAtTime(f, t, 0.15); L.o2.frequency.setTargetAtTime(f * 1.503, t, 0.15); L.bp.frequency.setTargetAtTime(f * 2, t, 0.15); L.nf.frequency.setTargetAtTime(900 + pitch * 1600, t, 0.2);
}

/* ---------- Musiken: egen mörk industrimarsch, 92 slag/min, spelas medan matchen pågår ---------- */
// Håll vid liv med music() varje bild (som loop); tystnar själv när matchen pausas eller stängs.
// Byggstenar: hjärtslagstrumma, metallslag (städ) med lång efterklang, en pulserande maskinbas, kalla mattor och en
// långsam egen melodi i d-moll. Fyra takter per varv: Dm, B♭, Gm, A (mörkt, olöst).
const BPM = 92, STEP = 60 / BPM / 4;
const ROOT = [5, 1, -2, 0];                                // grundton per takt (halvtoner från A1 = 55 Hz)
const PAD = [[5, 8, 12], [1, 5, 8], [-2, 1, 5], [0, 4, 7]];   // Dm, B♭, Gm, A
// melodin: (takt, steg, halvton från A3, längd i steg) – åtta takter, kommer in efter första varvet
const MEL = [[0, 0, 5, 12], [0, 12, 8, 4], [1, 0, 7, 8], [1, 8, 3, 8], [2, 0, 5, 10], [2, 10, 1, 6], [3, 0, 4, 16],
  [4, 0, 12, 8], [4, 8, 10, 8], [5, 0, 8, 12], [5, 12, 7, 4], [6, 0, 5, 8], [6, 8, 3, 8], [7, 0, 4, 16]];
const M = { on: false, last: 0, next: 0, step: 0, timer: 0 };
const hz = (semi) => 55 * Math.pow(2, semi / 12);
// metallslag: oharmoniska deltoner (som en städ eller ett stålrör), kort anslag och lång efterklang
function anvil(f, vol, at, dest) { [1, 2.76, 5.4, 8.93].forEach((r, i) => tone(f * r, 0.5 / (i + 1) + 0.15, vol / (i + 1.5), i ? 'sine' : 'triangle', at, f * r * 0.995, dest)); hiss(0.04, vol * 0.8, 5000, 2, at, 'bandpass', dest); }
// en sågtandston genom lågpassfilter med mjukt anslag (mattor, melodi)
function synth(f, dur, vol, at, cut, att, dest, detune = 0.006, vib = 0) {
  const a = ac, t = a.currentTime + Math.max(0, at), g = a.createGain(), lp = a.createBiquadFilter();
  lp.type = 'lowpass'; lp.frequency.setValueAtTime(cut * 0.5, t); lp.frequency.linearRampToValueAtTime(cut, t + att + 0.01); lp.Q.value = 1.5;
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + att); g.gain.setValueAtTime(vol, t + Math.max(att, dur - 0.4)); g.gain.linearRampToValueAtTime(0.0001, t + dur);
  lp.connect(g).connect(dest);
  for (const d of [-detune, detune]) {
    const o = a.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f * (1 + d);
    if (vib) { const l = a.createOscillator(), lg = a.createGain(); l.frequency.value = 5; lg.gain.value = f * vib; l.connect(lg).connect(o.frequency); l.start(t); l.stop(t + dur + 0.05); }
    o.connect(lp); o.start(t); o.stop(t + dur + 0.05);
  }
}
function musicStep(i, T) {
  const t = Math.max(0, T - ac.currentTime), bar = Math.floor(i / 16) % 4, k = i % 16, round = Math.floor(i / 64), B = musicBus, W = verbM;
  // hjärtslag: dubbelslag på ettan och trean (dunk-dunk), dovt
  if (k === 0 || k === 2 || k === 8 || k === 10) { const soft = k % 8 === 2 ? 0.6 : 1; tone(110, 0.3, 0.5 * soft, 'sine', t, 38, B); hiss(0.03, 0.12 * soft, 900, 1, t, 'lowpass', B); }
  // metallslag på tvåan och fyran, och ett extra, förskjutet slag i varannan takt – i hallens eko
  if (k === 4 || k === 12) anvil(392, 0.09, t, W);
  if (bar % 2 === 1 && k === 7) anvil(523, 0.06, t, W);
  if (bar === 3 && k === 14) anvil(311, 0.07, t, W);
  // maskinbas: åttondelar som pulserar (lågt, filter som andas)
  if (k % 2 === 0 && round > 0 || (round === 0 && k % 4 === 0)) {
    const a = ac, o = a.createOscillator(), o2 = a.createOscillator(), f = a.createBiquadFilter(), g = a.createGain(), tt = Math.max(T, a.currentTime);
    o.type = 'sawtooth'; o2.type = 'square'; o.frequency.setValueAtTime(hz(ROOT[bar] - 12), tt); o2.frequency.setValueAtTime(hz(ROOT[bar] - 12) * 0.5, tt);
    f.type = 'lowpass'; f.Q.value = 6; f.frequency.setValueAtTime(220 + 260 * (0.5 + 0.5 * Math.sin(i / 32 * Math.PI)) * (k % 4 === 0 ? 1.4 : 1), tt); f.frequency.exponentialRampToValueAtTime(70, tt + STEP * 1.8);
    g.gain.setValueAtTime(0.0001, tt); g.gain.exponentialRampToValueAtTime(0.26, tt + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, tt + STEP * 1.9);
    o.connect(f); o2.connect(f); f.connect(g).connect(B); o.start(tt); o2.start(tt); o.stop(tt + STEP * 2); o2.stop(tt + STEP * 2);
  }
  // kalla tickande metallslag (som en mekanism) från andra varvet
  if (round > 0 && k % 2 === 1) hiss(0.02, k % 4 === 3 ? 0.06 : 0.03, 7500, 3, t, 'bandpass', B);
  // matta: hela takten, långsamt anslag
  if (k === 0) PAD[bar].forEach((s) => synth(hz(s + 12), STEP * 16 + 0.3, 0.022, t, 900, 1.2, W));
  // melodin (andra varvet och framåt, vilar vart fjärde varv)
  if (round > 0 && round % 4 !== 3) for (const [b, st, n, len] of MEL) if (b === (Math.floor(i / 16) % 8) && st === k) synth(hz(n + 24), STEP * len, 0.045, t, 1800, 0.12, W, 0.004, 0.012);
  // vindsvep (brus som öppnar sig) inför var åttonde takt
  if (k === 8 && Math.floor(i / 16) % 8 === 7) { const a = ac, s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain(), tt = Math.max(T, a.currentTime); s.buffer = noise; s.loop = true; f.type = 'bandpass'; f.Q.value = 3; f.frequency.setValueAtTime(300, tt); f.frequency.exponentialRampToValueAtTime(3000, tt + STEP * 8); g.gain.setValueAtTime(0.0001, tt); g.gain.exponentialRampToValueAtTime(0.06, tt + STEP * 7); g.gain.exponentialRampToValueAtTime(0.0001, tt + STEP * 8.5); s.connect(f).connect(g).connect(W); s.start(tt); s.stop(tt + STEP * 9); }
}
// Racingmusik (Blixtbana): mörk, snabb synth i a-moll, 132 slag/min – bastrumma på varje slag, virvel på två och fyra,
// sextondelsbas som går upp och ner, en kall arpeggio och en egen melodi. Fyra takter per varv: Am, F, C, G.
const RSTEP = 60 / 132 / 4, RROOT = [0, -4, 3, -2], RARP = [[0, 3, 7, 12], [-4, 0, 3, 8], [3, 7, 10, 15], [-2, 2, 5, 10]];
const RMEL = [[0, 0, 12, 6], [0, 6, 15, 4], [0, 10, 14, 6], [1, 0, 12, 8], [1, 8, 10, 8], [2, 0, 15, 6], [2, 6, 19, 4], [2, 10, 17, 6], [3, 0, 14, 12], [3, 12, 12, 4]];
function raceStep(i, T) {
  const t = Math.max(0, T - ac.currentTime), bar = Math.floor(i / 16) % 4, k = i % 16, round = Math.floor(i / 64), B = musicBus, W = verbM;
  if (k % 4 === 0) { tone(150, 0.18, 0.5, 'sine', t, 42, B); hiss(0.02, 0.1, 1200, 1, t, 'lowpass', B); }   // bastrumma
  if (k === 4 || k === 12) { hiss(0.16, 0.16, 2200, 0.8, t, 'bandpass', W); tone(190, 0.08, 0.08, 'triangle', t, 120, B); }   // virvel
  if (k % 2 === 1) hiss(0.025, k % 4 === 3 ? 0.05 : 0.025, 8000, 3, t, 'highpass', B);   // hihat
  if (k % 4 !== 0 || round > 0) {   // sextondelsbas (oktavhopp)
    const a = ac, o = a.createOscillator(), f = a.createBiquadFilter(), g = a.createGain(), tt = Math.max(T, a.currentTime);
    o.type = 'sawtooth'; o.frequency.setValueAtTime(hz(RROOT[bar] + (k % 4 === 2 ? 12 : 0)), tt);
    f.type = 'lowpass'; f.Q.value = 8; f.frequency.setValueAtTime(400 + 500 * (0.5 + 0.5 * Math.sin(i / 24)), tt); f.frequency.exponentialRampToValueAtTime(90, tt + RSTEP * 0.9);
    g.gain.setValueAtTime(0.0001, tt); g.gain.exponentialRampToValueAtTime(0.2, tt + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, tt + RSTEP * 0.95);
    o.connect(f).connect(g).connect(B); o.start(tt); o.stop(tt + RSTEP);
  }
  if (round > 0 && k % 2 === 0) synth(hz(RARP[bar][(k / 2) % 4] + 36), RSTEP * 1.6, 0.018, t, 2600, 0.005, W, 0.003);   // arpeggio
  if (k === 0) RARP[bar].slice(0, 3).forEach((n) => synth(hz(n + 24), RSTEP * 16 + 0.2, 0.014, t, 1200, 0.6, W));   // matta
  if (round > 1 && round % 4 !== 0) for (const [b, st, n, len] of RMEL) if (b === bar && st === k) synth(hz(n + 24), RSTEP * len, 0.04, t, 2400, 0.03, W, 0.005, 0.01);
}
// music(true, 'race') = racingmusiken, annars marschen. Byter man stil börjar den nya från början.
export function music(on = true, style = 'march') {
  const a = ctx(); if (!a) return;
  if (!on) { M.last = 0; return; }
  M.last = performance.now();
  if (M.on && M.style === style) return;
  if (M.on) { clearInterval(M.timer); M.on = false; }
  M.style = style;
  const fn = style === 'race' ? raceStep : musicStep, len = style === 'race' ? RSTEP : STEP;
  M.on = true; M.next = a.currentTime + 0.1; M.step = 0; musicBus.gain.setTargetAtTime(0.2, a.currentTime, 0.05);
  M.timer = setInterval(() => {
    if (performance.now() - M.last > 300) {   // ingen har bett om musik på en stund: tona ut och sluta
      musicBus.gain.setTargetAtTime(0, a.currentTime, 0.1); clearInterval(M.timer); M.on = false; return;
    }
    while (M.next < a.currentTime + 0.2) { fn(M.step++, M.next); M.next += len; }
  }, 50);
}
// servo: kort ylande motor (robotens leder), hydraulik: fräsande tryckluft
const servo = (f, dur, vol, at = 0) => { tone(f, dur, vol, 'sawtooth', at, f * 1.6); tone(f * 1.01, dur, vol * 0.6, 'square', at, f * 1.62); };
const hydraulic = (dur, vol, at = 0) => hiss(dur, vol, 2400, 1.5, at, 'bandpass');
export const SFX = {
  // menyn: kalla datorljud
  move: () => tone(520, 0.05, 0.045, 'square', 0, 500),
  select: () => { tone(440, 0.06, 0.05, 'square'); tone(660, 0.12, 0.045, 'square', 0.05, 655, verbF); },
  deny: () => { tone(130, 0.18, 0.08, 'sawtooth'); tone(123, 0.22, 0.07, 'sawtooth', 0.08); },
  open: () => tone(330, 0.1, 0.05, 'triangle', 0, 495),
  // matchstart: ett metallslag i hallen över en låg, mörk drönarton som sväller
  start: () => {
    anvil(196, 0.14, 0, verbF);
    for (const [f, v] of [[36.7, 0.16], [55, 0.1], [73.4, 0.07], [87.3, 0.05]]) synth(f * 2, 3.2, v * 0.5, 0.05, 700, 1.4, verbF);
    hiss(2.4, 0.05, 400, 2, 0.2, 'bandpass', verbF);
  },
  // spelens ljud (v = volym 0–1): plasmaskott, tunga kanoner, explosioner med eko
  zap: (v = 1) => { tone(1900, 0.12, 0.035 * v, 'sawtooth', 0, 260, verbF); hiss(0.06, 0.03 * v, 3500, 4, 0, 'bandpass'); },
  cannon: (v = 1) => { tone(120, 0.25, 0.1 * v, 'sawtooth', 0, 40); hiss(0.2, 0.09 * v, 1400); tone(860, 0.15, 0.02 * v, 'sine', 0.01, 850, verbF); },
  boom: () => { hiss(0.9, 0.3, 1200, 0.7, 0, 'lowpass', verbF); tone(70, 0.7, 0.2, 'sine', 0, 26); tone(150, 0.15, 0.05, 'square', 0, 60); [0.12, 0.25, 0.4].forEach((at, i) => anvil(700 + i * 230, 0.02, at)); },
  bigboom: () => { hiss(2, 0.42, 1600, 0.7, 0, 'lowpass', verbF); tone(48, 1.8, 0.28, 'sine', 0, 22); tone(96, 0.6, 0.1, 'sawtooth', 0, 30); hiss(0.5, 0.15, 2600, 2, 0.05, 'bandpass'); [0.2, 0.35, 0.6, 0.9].forEach((at, i) => anvil(500 + i * 170, 0.025, at, verbF)); },
  buy: () => { servo(220, 0.2, 0.035); tone(660, 0.08, 0.04, 'square', 0.15); },
  morph: () => { servo(160, 0.4, 0.05); hydraulic(0.35, 0.08, 0.05); anvil(260, 0.05, 0.38, verbF); },
  cap: () => [294, 349, 440, 587].forEach((f, i) => tone(f, 0.3, 0.045, 'square', i * 0.09, f, verbF)),
  lost: () => [440, 349, 277].forEach((f, i) => tone(f, 0.35, 0.05, 'sawtooth', i * 0.12, f * 0.98, verbF)),
  // larm: hård tvåtonssiren
  alarm: () => { for (let i = 0; i < 4; i++) tone(i % 2 ? 466 : 622, 0.18, 0.05, 'sawtooth', i * 0.19, i % 2 ? 460 : 615, verbF); },
  // seger: mörkt mollackord som vänder till dur; förlust: sjunkande låga toner
  win: () => { [[146.8, 174.6, 220], [146.8, 185, 220]].forEach((ch, j) => ch.forEach((f) => synth(f, j ? 2.4 : 1, 0.05, j * 0.9, 1400, 0.1, verbF))); anvil(392, 0.08, 0.9, verbF); },
  lose: () => { [220, 207.7, 185, 146.8].forEach((f, i) => synth(f / 2, 0.9, 0.06, i * 0.45, 600, 0.2, verbF)); anvil(147, 0.08, 1.8, verbF); },
  // tunga steg för den gående roboten: dunsen, hydraulik och en servo när benet lyfts (v = volym)
  step: (v = 1) => { tone(62, 0.24, 0.32 * v, 'sine', 0, 32); hiss(0.12, 0.12 * v, 480); tone(380, 0.08, 0.04 * v, 'square', 0.01, 280); hydraulic(0.09, 0.03 * v, 0.03); servo(140, 0.12, 0.012 * v, 0.12); },
  // radioröster: motståndaren (mörk, n stavelser) och din egen ledning (ljusare)
  voiceFoe: (n = 6) => voice(Math.max(3, Math.min(14, n)), 78),
  voiceHq: (n = 4) => voice(Math.max(2, Math.min(10, n)), 140),
  radio: () => { hiss(0.14, 0.05, 2600, 4); for (let i = 0; i < 4; i++) tone(500 + Math.random() * 400, 0.05, 0.02, 'square', 0.1 + i * 0.06); hiss(0.1, 0.04, 2200, 4, 0.38); },
  boost: () => { hiss(0.9, 0.2, 900, 0.8, 0, 'bandpass', verbF); tone(220, 0.8, 0.08, 'sawtooth', 0, 880); tone(110, 0.6, 0.1, 'square', 0, 330); },
  pad: () => { tone(660, 0.25, 0.05, 'square', 0, 1320); tone(990, 0.2, 0.04, 'triangle', 0.05, 1980); },
  scrape: (v = 1) => { hiss(0.3, 0.16 * v, 3200, 2, 0, 'bandpass'); tone(90, 0.2, 0.08 * v, 'sawtooth', 0, 60); },
  bump: () => { tone(80, 0.15, 0.12, 'square', 0, 50); hiss(0.1, 0.1, 1500, 1); },
  beep: () => tone(880, 0.15, 0.06, 'square'),
  go: () => { tone(1320, 0.4, 0.07, 'square'); tone(660, 0.4, 0.05, 'square'); },
  lap: () => [880, 1175].forEach((f, i) => tone(f, 0.15, 0.05, 'square', i * 0.09)),
  flame: () => { hiss(1.8, 0.15, 600, 0.6, 0, 'lowpass', verbF); tone(48, 1.4, 0.06, 'sawtooth', 0, 40); },
};
