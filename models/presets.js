// models/presets.js – arternas inställningar för Revet (0.3.34, användarens species_presets.json).
// Fiskar: storlek i meter (scale), simvågen i shadern (swim: frekvens, utslag, våglängd; roughMin; sss = ljus genom
// fenorna) och beteendet i stimmet (boids, se games/teknik/boids.js). fallback = fisken som ritas i kod om modellen saknas.
// Koraller: sway = vaj (0 = stenkorall som sitter fast), takt, toppens ljus (tip). Användarens modeller i models/index.js
// använder samma namn: { clownfish: { src, yaw } } ger clownfiskens inställningar.
export const SPECIES = {
  clownfish: { kind: 'fish', name: 'Amphiprion ocellaris', scale: [0.08, 0.12], swim: { freq: 6.5, amp: 0.14, wave: 2.4 }, roughMin: 0.16, sss: [1, 0.35, 0.1, 0.4], boids: 'clownfish', fallback: 3 },
  blue_tang: { kind: 'fish', name: 'Paracanthurus hepatus', scale: [0.18, 0.28], swim: { freq: 4.2, amp: 0.11, wave: 1.8 }, roughMin: 0.18, sss: [0.15, 0.45, 1, 0.25], boids: 'blue_tang', fallback: 2 },
  yellow_tang: { kind: 'fish', name: 'Zebrasoma flavescens', scale: [0.14, 0.21], swim: { freq: 5, amp: 0.12, wave: 2 }, roughMin: 0.15, sss: [1, 0.85, 0.15, 0.45], boids: 'yellow_tang', fallback: 1 },
  school: { kind: 'fish', name: 'stimfisk', scale: [0.1, 0.13], swim: { freq: 7, amp: 0.1, wave: 2.2 }, roughMin: 0.12, sss: [0.7, 0.85, 1, 0.25], boids: 'school', fallback: 0 },
  acropora: { kind: 'coral', name: 'Acropora', scale: [0.35, 0.8], sway: [0, 0], tip: [0.2, 0.9, 0.85, 0.25], count: [0, 120, 300, 700, 1200] },
  anemone: { kind: 'coral', name: 'havsanemon', scale: [0.25, 0.45], sway: [0.18, 0.32], freq: [1.2, 2], tip: [0.9, 0.3, 0.8, 0.25], count: [0, 6, 10, 16, 24], home: true },
};
// Fiskarna visas lite större än i verkligheten så att de syns från kameran några meter bort.
export const SHOW = 2.5;
