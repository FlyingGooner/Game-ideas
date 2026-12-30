// sound.js – menyljuden och spelens ljud skapas i koden med Web Audio (inga ljudfiler): flytta, välja, start och nej.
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
// ett kort knack av trä: brus genom ett bandpassfilter (pjäs mot bräde)
function knock(freq, dur, vol, at = 0) {
  const a = ctx(); if (!a) return; const t = a.currentTime + at, n = Math.round(a.sampleRate * dur), buf = a.createBuffer(1, n, a.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 6);
  const src = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
  src.buffer = buf; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 3.5; g.gain.value = vol;
  src.connect(f).connect(g).connect(a.destination); src.start(t);
}
// brus med ett envelopp: publik (applåder, sorl) och nätet
function noise(dur, vol, f, q = 0.8, at = 0, shape = (k) => Math.pow(1 - k, 2)) {
  const a = ctx(); if (!a) return; const t = a.currentTime + at, n = Math.round(a.sampleRate * dur), buf = a.createBuffer(1, n, a.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * shape(i / n) * (0.6 + 0.4 * Math.random());
  const src = a.createBufferSource(), fl = a.createBiquadFilter(), g = a.createGain();
  src.buffer = buf; fl.type = 'bandpass'; fl.frequency.value = f; fl.Q.value = q; g.gain.value = vol;
  src.connect(fl).connect(g).connect(a.destination); src.start(t);
}
// applåder: många korta klapp i brus, som klingar av
function clap(n, dur, vol) { for (let i = 0; i < n; i++) knock(1400 + Math.random() * 1600, 0.03, vol * (1 - i / n) * (0.5 + Math.random() * 0.5), Math.random() * dur); }
export const SFX = {
  move: () => tone(660, 0.06, 0.05, 'square'),
  select: () => { tone(880, 0.07, 0.06, 'square'); tone(1320, 0.1, 0.05, 'square', 0.06); },
  deny: () => { tone(220, 0.12, 0.07, 'sawtooth'); tone(180, 0.16, 0.07, 'sawtooth', 0.1); },
  open: () => tone(520, 0.08, 0.05, 'triangle', 0, 780),
  // Kungsdrag: drag, slag, schack, slut och lite tid kvar
  place: () => { knock(1500, 0.07, 0.9); knock(420, 0.09, 0.5); },
  capture: () => { knock(1100, 0.09, 1); knock(300, 0.12, 0.7); knock(1700, 0.05, 0.4, 0.04); },
  check: () => { knock(1500, 0.07, 0.8); tone(988, 0.5, 0.035, 'sine', 0.05); tone(1480, 0.6, 0.02, 'sine', 0.05); },
  end: () => { [[523, 0], [659, 0.12], [784, 0.24], [1047, 0.38]].forEach(([f, at]) => tone(f, 1.4, 0.045, 'sine', at)); },
  tick: () => tone(1900, 0.03, 0.025, 'sine'),
  // Matchboll: racketträff (ljusare och hårdare med mer kraft), studs, nät, fel, publik
  hit: () => { knock(900, 0.06, 1.1); tone(420, 0.05, 0.03, 'triangle', 0, 260); },
  hitHard: () => { knock(1300, 0.07, 1.4); knock(500, 0.06, 0.8); tone(520, 0.06, 0.04, 'triangle', 0, 300); },
  smash: () => { knock(1600, 0.08, 1.6); knock(380, 0.1, 1); tone(180, 0.25, 0.06, 'sawtooth', 0, 70); },
  toss: () => tone(700, 0.08, 0.02, 'sine', 0, 1000),
  bounce: () => knock(520, 0.05, 0.7),
  bounceSoft: () => { knock(300, 0.07, 0.7); noise(0.15, 0.25, 900, 0.7); },
  netHit: () => { noise(0.25, 0.5, 500, 1.2); knock(220, 0.1, 0.6); },
  fault: () => tone(1250, 0.22, 0.04, 'square'),
  cheer: () => { clap(70, 1.4, 0.5); noise(1.6, 0.18, 1100, 0.5, 0, (k) => Math.sin(Math.PI * k)); },
  groan: () => { noise(0.9, 0.16, 380, 0.6, 0, (k) => Math.sin(Math.PI * k)); clap(18, 0.9, 0.25); },
  // Ytterfot: sparken, stolpen, nätet, block (tackling, räddning), studs och visslan
  kick: () => { knock(160, 0.12, 1.6); noise(0.08, 0.5, 1800, 0.8); knock(700, 0.04, 0.5); },
  shatter: () => { knock(2400, 0.05, 1.3); noise(0.5, 0.55, 4200, 0.6, 0, (k) => (1 - k) * (1 - k)); [2900, 3700, 4600, 5300].forEach((f, i) => tone(f, 0.25 + i * 0.05, 0.02, 'sine', 0.02 + i * 0.035)); },   // tavlan går sönder
  post: () => { knock(1900, 0.05, 1.2); [1320, 1990, 2640].forEach((f, i) => tone(f, 0.9 - i * 0.2, 0.03 / (i + 1), 'sine')); },
  netSwish: () => noise(0.45, 0.4, 2600, 0.6, 0, (k) => Math.sin(Math.PI * Math.min(1, k * 2)) * (1 - k)),
  block: () => { knock(220, 0.1, 1.3); noise(0.12, 0.4, 600, 0.9); },
  thud: () => knock(240, 0.06, 0.6),
  pass: () => { knock(190, 0.08, 0.9); noise(0.05, 0.25, 1500, 0.8); },   // mjukare än skottet
  touch: () => knock(300, 0.04, 0.35),   // mottagningen
  murmur: () => noise(2.6, 0.035, 650, 0.35, 0, (k) => Math.sin(Math.PI * k)),   // publikens sorl, svagt
  murmur2: () => { noise(2.6, 0.075, 820, 0.4, 0, (k) => Math.sin(Math.PI * k)); clap(6, 2.2, 0.08); },   // sorlet växer nära målet
  whistle: () => { tone(2300, 0.35, 0.05, 'sine', 0, 2380); tone(2250, 0.5, 0.05, 'sine', 0.42, 2350); },
  // startackordet: en egen svävande dur-treklang med ett glitter ovanpå
  start: () => {
    [[262, 0], [330, 0.08], [392, 0.16], [523, 0.24]].forEach(([f, at]) => { tone(f, 2.2, 0.07, 'triangle', at); tone(f * 1.005, 2.2, 0.04, 'sine', at); });
    [1568, 2093, 2637, 3136].forEach((f, i) => tone(f, 0.35, 0.025, 'sine', 0.4 + i * 0.07));
  },
};
