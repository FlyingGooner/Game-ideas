// sound.js – menyljuden skapas i koden med Web Audio (inga ljudfiler): flytta, välja, start och nej.
let ac = null, noise = null;
function ctx() {
  if (!ac) { const A = self.AudioContext || self.webkitAudioContext; if (!A) return null; ac = new A(); }
  if (ac.state === 'suspended') ac.resume().catch(() => {});
  if (!noise) { const n = ac.sampleRate; noise = ac.createBuffer(1, n, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; }
  return ac;
}
// Måste anropas från en tryckning första gången (webbläsarna kräver det).
export function unlock() { ctx(); }
function tone(f, dur, vol, type = 'square', at = 0, f1 = f) {
  const a = ctx(); if (!a) return; const t = a.currentTime + at, o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); if (f1 !== f) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur + 0.02);
}
function hiss(dur, vol, freq, q = 1, at = 0) {
  const a = ctx(); if (!a) return; const t = a.currentTime + at, s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
  s.buffer = noise; s.loop = true; f.type = 'lowpass'; f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(Math.max(60, freq * 0.15), t + dur); f.Q.value = q;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g).connect(a.destination); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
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
  boom: () => { hiss(0.5, 0.25, 1400); tone(90, 0.4, 0.12, 'sine', 0, 30); },
  bigboom: () => { hiss(1.3, 0.35, 1800, 0.7); tone(70, 1.0, 0.18, 'sine', 0, 25); },
  buy: () => { tone(600, 0.06, 0.05, 'square'); tone(900, 0.08, 0.05, 'square', 0.06); },
  morph: () => { tone(300, 0.25, 0.05, 'sawtooth', 0, 900); tone(310, 0.25, 0.03, 'square', 0.02, 920); },
  cap: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.18, 0.05, 'square', i * 0.07)),
  lost: () => [523, 415, 330].forEach((f, i) => tone(f, 0.2, 0.05, 'square', i * 0.09)),
  alarm: () => { for (let i = 0; i < 3; i++) tone(880, 0.12, 0.05, 'square', i * 0.22, 660); },
  win: () => [392, 523, 659, 784, 1047].forEach((f, i) => { tone(f, 0.6, 0.05, 'square', i * 0.12); tone(f / 2, 0.6, 0.04, 'triangle', i * 0.12); }),
  // radiosprak när motståndaren pratar
  radio: () => { hiss(0.12, 0.05, 3000, 4); for (let i = 0; i < 4; i++) tone(700 + Math.random() * 500, 0.05, 0.02, 'square', 0.1 + i * 0.06); hiss(0.1, 0.04, 2500, 4, 0.38); },
  lose: () => [392, 349, 311, 262].forEach((f, i) => tone(f, 0.5, 0.05, 'triangle', i * 0.2)),
};
