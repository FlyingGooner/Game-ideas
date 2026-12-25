// games/stalfront/maps.js – Stålfronts fem kartor (ren data, egna banor). Efter användarens kartspec (0.3.6): kompakta och
// actiontäta (några sekunder i svävläge mellan konfliktpunkterna), två baser, två tydliga vägar för stridsvagnarna, tre neutrala
// torn i mitten, ramper och plattor (gynnar gående), vatten (gynnar svävare), stationer och faror där vägarna möts, fria siktlinjer.
// Alla kartor har samma vägnät (nio noder, se sim.js) men egna mått, terräng och hus. Lag 1:s halva är speglad: (x, z) → (-x, -z).
// Skriv bara lag 0:s halva (z > 0, eller valfri sida); objekt med mid: true ligger på mitten och speglas inte.

// Noderna 2–7 ur tre tal: a (vägens x vid z = ±b, negativt = väster) och c (tornets x på västra vägen); 8 = mitten.
const nodes = (a, b, c) => [{ x: a, z: b }, { x: c, z: 0 }, { x: a, z: -b }, { x: -a, z: b }, { x: -c, z: 0 }, { x: -a, z: -b }, { x: 0, z: 0 }];
const flip = {
  water: (w) => ({ x0: -w.x1, x1: -w.x0, z0: -w.z1, z1: -w.z0 }),
  plats: (p) => ({ ...p, x: -p.x, z: -p.z, ramps: (p.ramps || []).map((r) => ({ ...r, sg: -r.sg, o: -(r.o || 0) })) }),
  pt: (o) => ({ ...o, x: -o.x, z: -o.z }),
};
const sym = (list, f) => list.flatMap((o) => (o.mid ? [o] : [o, f(o)]));
const rampsX = (len, rw) => [{ ax: 'x', sg: 1, len, rw }, { ax: 'x', sg: -1, len, rw }];

const RAW = [
  { id: 'centrum', name: 'Centrum', text: 'Två floder med broar och en platta i mitten. Allt lite av varje.',
    hw: 26, hh: 46, hq: 38, nodes: nodes(-14, 24, -18),
    water: [{ x0: -26, x1: 26, z0: 7, z1: 11 }],
    plats: [{ x: 0, z: 0, w: 5, d: 4, h: 1.4, ramps: rampsX(3.5, 1.8), mid: true }],
    stations: [{ x: -8, z: 17, type: 'repair' }, { x: 8, z: 17, type: 'ammo' }, { x: -22, z: -5, type: 'power' }],
    hazards: [], fixed: [],
    bld: { seed: 11, step: 4.8, skip: 0.3, w: 2.2, wv: 2.8, h: 2, hv: 11 } },
  { id: 'hamnen', name: 'Hamnen', text: 'En bred hamnbassäng i mitten – tornen står på bryggor. Svävaren är kung här.',
    hw: 28, hh: 44, hq: 36, nodes: nodes(-17, 20, -17),
    water: [{ x0: -28, x1: 28, z0: -7, z1: 7, mid: true }, { x0: -3, x1: 3, z0: 13, z1: 25 }],
    plats: [{ x: 10, z: 15, w: 3, d: 2.5, h: 1.4, ramps: [{ ax: 'x', sg: -1, len: 3.5, rw: 1.5 }] }],
    stations: [{ x: 10, z: 15, type: 'repair' }, { x: -10, z: 17, type: 'ammo' }, { x: -24, z: -12, type: 'power' }],
    hazards: [], fixed: [],
    bld: { seed: 21, step: 5.5, skip: 0.35, w: 3, wv: 3, h: 2, hv: 5 } },
  { id: 'raff', name: 'Raffinaderiet', text: 'Öppna gårdar, oljecisterner och gasventiler som flammar upp med jämna mellanrum.',
    hw: 27, hh: 44, hq: 36, nodes: nodes(-12, 22, -20),
    water: [{ x0: -27, x1: -23, z0: -9, z1: 9 }],
    plats: [{ x: 0, z: 0, w: 6, d: 3, h: 1.6, ramps: rampsX(4, 1.8), mid: true }],
    stations: [{ x: -9, z: 20, type: 'ammo' }, { x: 9, z: 20, type: 'repair' }, { x: -23, z: 15, type: 'power' }],
    hazards: [{ x: -7, z: 12, ph: 0 }, { x: 7, z: 12, ph: 4 }, { x: -22, z: -14, ph: 2 }],
    fixed: [{ x: -17, z: 34, w: 5, d: 5, h: 5, style: 'tank' }, { x: 17, z: 34, w: 5, d: 5, h: 5, style: 'tank' }, { x: 6, z: 6, w: 8, d: 0.8, h: 1.3, style: 'pipe' }],
    bld: { seed: 31, step: 5.5, skip: 0.5, w: 2.4, wv: 2.6, h: 2, hv: 6 } },
  { id: 'viadukt', name: 'Viadukten', text: 'En hög viadukt över en kanal och terrasser – den gående roboten tar sig överallt.',
    hw: 26, hh: 44, hq: 36, nodes: nodes(-15, 22, -16),
    water: [{ x0: -26, x1: 26, z0: -2.5, z1: 2.5, mid: true }],
    plats: [{ x: 0, z: 0, w: 10, d: 1.9, h: 2.2, ramps: rampsX(5, 1.9), mid: true }, { x: -7, z: 16, w: 3.5, d: 3, h: 1.6, ramps: [{ ax: 'z', sg: -1, len: 3.5, rw: 1.6 }] }],
    stations: [{ x: -7, z: 16, type: 'power' }, { x: 8, z: 18, type: 'repair' }, { x: -21, z: -10, type: 'ammo' }],
    hazards: [], fixed: [],
    bld: { seed: 41, step: 4.8, skip: 0.3, w: 2.2, wv: 2.8, h: 3, hv: 12 } },
  { id: 'grander', name: 'Gränderna', text: 'Minst och tätast: smala gränder runt ett torg, ångventiler i gathörnen.',
    hw: 22, hh: 40, hq: 32, nodes: nodes(-13, 18, -14), plaza: 9,
    water: [],
    plats: [{ x: 0, z: 0, w: 3, d: 3, h: 1.1, ramps: [...rampsX(3, 1.6), { ax: 'z', sg: 1, len: 3, rw: 1.6 }, { ax: 'z', sg: -1, len: 3, rw: 1.6 }], mid: true }],
    stations: [{ x: -17, z: 28, type: 'repair' }, { x: 8, z: 8, type: 'ammo' }, { x: -18, z: -8, type: 'power' }],
    hazards: [{ x: -6, z: 14, ph: 0 }, { x: 6, z: 14, ph: 3 }],
    fixed: [],
    bld: { seed: 51, step: 4, skip: 0.12, w: 2, wv: 2, h: 2.5, hv: 9 } },
];

export const MAPS = RAW.map((m) => ({
  ...m, HQ: [{ x: 0, z: m.hq }, { x: 0, z: -m.hq }],
  water: sym(m.water, flip.water), plats: sym(m.plats, flip.plats), stations: sym(m.stations, flip.pt), hazards: sym(m.hazards, flip.pt), fixed: sym(m.fixed, flip.pt),
}));
