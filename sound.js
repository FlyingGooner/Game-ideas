// sound.js – menyljuden skapas i koden med Web Audio (inga ljudfiler): flytta, välja, start och nej.
let ac = null;
function ctx() {
  if (!ac) { const A = self.AudioContext || self.webkitAudioContext; if (!A) return null; ac = new A(); }
  if (ac.state === 'suspended') ac.resume().catch(() => {});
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
};
