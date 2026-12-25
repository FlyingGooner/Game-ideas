// sound.js – alla ljud skapas i koden med Web Audio (inga ljudfiler): menyljud, spelens effekter, steg, turbin,
// radioröster och musik. Som på 90-talets konsoler: låg samplingsfrekvens (22 kHz), lite grövre upplösning och ett
// lågpassfilter på allt, så att ljudet låter som samplingar från förr.
let ac = null, noise = null, out = null, musicBus = null;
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

/* ---------- Musiken: egen loop i 90-talets techno/industri, 132 slag/min, spelas medan matchen pågår ---------- */
// Håll vid liv med music() varje bild (som loop); tystnar själv när matchen pausas eller stängs.
const BPM = 132, STEP = 60 / BPM / 4;
// basgång i a-moll (halvtoner från A1), 16 steg per takt; null = paus. Fyra takter: A, A, C, G.
const BASS = [[0, null, 0, 12, null, 0, 10, null, 0, null, 12, 0, null, 7, 0, 3], [0, null, 0, 12, null, 0, 15, null, 0, 12, null, 0, 10, null, 7, null]];
const ROOT = [0, 0, 3, -2], PAD = [[0, 3, 7], [0, 3, 7], [3, 7, 10], [-2, 2, 5]];
const M = { on: false, last: 0, next: 0, step: 0, timer: 0 };
const hz = (semi) => 55 * Math.pow(2, semi / 12);
function musicStep(i, T) {
  const t = Math.max(0, T - ac.currentTime), bar = Math.floor(i / 16) % 4, k = i % 16, part = Math.floor(i / 64) % 4, B = musicBus;
  if (k % 4 === 0) { tone(150, 0.22, 0.5, 'sine', t, 42, B); hiss(0.02, 0.15, 3000, 1, t, 'lowpass', B); }   // bastrumma
  if (k === 4 || k === 12) { hiss(0.16, 0.22, 1700, 1.2, t, 'bandpass', B); tone(190, 0.08, 0.12, 'triangle', t, 140, B); }   // virvel
  if (part > 0 || bar > 1) { if (k % 4 === 2) hiss(0.09, 0.12, 6500, 0.8, t, 'highpass', B); else if (k % 2) hiss(0.025, 0.05, 7000, 0.8, t, 'highpass', B); }   // hi-hat
  const n = BASS[bar % 2][k];
  if (n != null && part !== 3) {   // syrlig bas: sågtand genom ett resonant filter som öppnar sig och sluter
    const a = ac, o = a.createOscillator(), f = a.createBiquadFilter(), g = a.createGain(), acc = k % 4 === 0 ? 1 : 0.6, t = Math.max(T, a.currentTime);
    o.type = 'sawtooth'; o.frequency.setValueAtTime(hz(n + ROOT[bar]), t);
    const sweep = 500 + 1600 * (0.5 + 0.5 * Math.sin(i / 64 * Math.PI));
    f.type = 'lowpass'; f.Q.value = 9; f.frequency.setValueAtTime(sweep * (1 + acc), t); f.frequency.exponentialRampToValueAtTime(160, t + STEP * 1.6);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.2 * acc, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + STEP * 1.8);
    o.connect(f).connect(g).connect(B); o.start(t); o.stop(t + STEP * 2);
  }
  if (k === 14 && bar % 2 === 1) { tone(523, 0.3, 0.06, 'square', t, 520, B); tone(787, 0.25, 0.05, 'square', t, 780, B); tone(1213, 0.2, 0.04, 'square', t, 1200, B); }   // metallslag
  if (k === 0 && part !== 0) PAD[bar].forEach((s) => tone(hz(s + 24), STEP * 15, 0.035, 'triangle', t, hz(s + 24), B));   // mörk matta
}
export function music(on = true) {
  const a = ctx(); if (!a) return;
  if (!on) { M.last = 0; return; }
  M.last = performance.now();
  if (M.on) return;
  M.on = true; M.next = a.currentTime + 0.1; M.step = 0; musicBus.gain.setTargetAtTime(0.32, a.currentTime, 0.05);
  M.timer = setInterval(() => {
    if (performance.now() - M.last > 300) {   // ingen har bett om musik på en stund: tona ut och sluta
      musicBus.gain.setTargetAtTime(0, a.currentTime, 0.1); clearInterval(M.timer); M.on = false; return;
    }
    while (M.next < a.currentTime + 0.2) { musicStep(M.step++, M.next); M.next += STEP; }
  }, 50);
}
export const SFX = {
  move: () => tone(660, 0.06, 0.05, 'square'),
  select: () => { tone(880, 0.07, 0.06, 'square'); tone(1320, 0.1, 0.05, 'square', 0.06); },
  deny: () => { tone(220, 0.12, 0.07, 'sawtooth'); tone(180, 0.16, 0.07, 'sawtooth', 0.1); },
  open: () => tone(520, 0.08, 0.05, 'triangle', 0, 780),
  // startackordet: en egen svävande dur-treklang med ett glitter ovanpå
  start: () => {
    [[262, 0], [330, 0.08], [392, 0.16], [523, 0.24]].forEach(([f, at]) => { tone(f, 2.2, 0.07, 'triangle', at); tone(f * 1.005, 2.2, 0.04, 'sine', at); });
    [1568, 2093, 2637, 3136].forEach((f, i) => tone(f, 0.35, 0.025, 'sine', 0.4 + i * 0.07));
  },
  // spelens ljud (v = volym 0–1)
  zap: (v = 1) => tone(1400, 0.08, 0.03 * v, 'square', 0, 500),
  cannon: (v = 1) => { tone(160, 0.18, 0.08 * v, 'sawtooth', 0, 50); hiss(0.15, 0.08 * v, 1600); },
  boom: () => { hiss(0.6, 0.3, 1400); tone(90, 0.45, 0.16, 'sine', 0, 30); tone(140, 0.12, 0.05, 'square', 0, 60); },
  bigboom: () => { hiss(1.4, 0.4, 1800, 0.7); tone(70, 1.1, 0.24, 'sine', 0, 25); hiss(0.4, 0.15, 3000, 2, 0.05, 'bandpass'); },
  buy: () => { tone(600, 0.06, 0.05, 'square'); tone(900, 0.08, 0.05, 'square', 0.06); },
  morph: () => { tone(300, 0.25, 0.05, 'sawtooth', 0, 900); tone(310, 0.25, 0.03, 'square', 0.02, 920); },
  cap: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.18, 0.05, 'square', i * 0.07)),
  lost: () => [523, 415, 330].forEach((f, i) => tone(f, 0.2, 0.05, 'square', i * 0.09)),
  alarm: () => { for (let i = 0; i < 3; i++) tone(880, 0.12, 0.05, 'square', i * 0.22, 660); },
  win: () => [392, 523, 659, 784, 1047].forEach((f, i) => { tone(f, 0.6, 0.05, 'square', i * 0.12); tone(f / 2, 0.6, 0.04, 'triangle', i * 0.12); }),
  // radiosprak när motståndaren pratar
  // tunga metalliska steg för den gående roboten (v = volym)
  step: (v = 1) => { tone(75, 0.2, 0.3 * v, 'sine', 0, 38); hiss(0.12, 0.12 * v, 500); tone(410, 0.07, 0.05 * v, 'square', 0.01, 300); tone(653, 0.05, 0.035 * v, 'square', 0.015, 520); hiss(0.05, 0.05 * v, 3200, 3, 0.01, 'bandpass'); },
  // radioröster: motståndaren (mörk, n stavelser) och din egen ledning (ljusare)
  voiceFoe: (n = 6) => voice(Math.max(3, Math.min(14, n)), 92),
  voiceHq: (n = 4) => voice(Math.max(2, Math.min(10, n)), 150),
  radio: () => { hiss(0.12, 0.05, 3000, 4); for (let i = 0; i < 4; i++) tone(700 + Math.random() * 500, 0.05, 0.02, 'square', 0.1 + i * 0.06); hiss(0.1, 0.04, 2500, 4, 0.38); },
  flame: () => { hiss(1.6, 0.14, 650, 0.6); tone(55, 1.2, 0.05, 'sawtooth', 0, 42); },
  lose: () => [392, 349, 311, 262].forEach((f, i) => tone(f, 0.5, 0.05, 'triangle', i * 0.2)),
};
