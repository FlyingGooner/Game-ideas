// games/fotboll/anim.js – Ytterfots animationer (0.8.6, användaren: "gör animationerna verkligare. Playstation 2 nivå").
// Ställningarna (rig.js) byggs här av små klipp – löpsteg, stå still, ansats och spark, målvaktens sidsteg och dyk,
// murens hopp, jubel, besvikelse – och varje spelare glider mot sin nya ställning (smooth) i stället för att byta tvärt.
// En ställning som vektor: CH är kanalerna. Rena funktioner, ingen DOM; testas i fotboll.node.mjs.

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, k) => a + (b - a) * k;
const ss = (k) => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };
// Kanalerna: lutning, roll, vridning, huvud (vrid, nick), höjd, benen (höft, knä, ut, fot) och armarna (axel, ut, armbåge).
export const CH = ['lean', 'roll', 'tw', 'hy', 'hp', 'y', 'l0a', 'l0b', 'l0o', 'l0t', 'l1a', 'l1b', 'l1o', 'l1t', 'a0p', 'a0s', 'a0e', 'a1p', 'a1s', 'a1e'];

export function toV(P) {
  const L = P.legs || [{}, {}], A = P.arms || [{}, {}];
  return [P.lean || 0, P.roll || 0, P.tw || 0, P.hy || 0, P.hp || 0, P.y || 0,
    L[0].a || 0, L[0].b || 0, L[0].o || 0, L[0].t || 0, L[1].a || 0, L[1].b || 0, L[1].o || 0, L[1].t || 0,
    A[0].p || 0, A[0].s || 0, A[0].e || 0, A[1].p || 0, A[1].s || 0, A[1].e || 0];
}
export function fromV(v, base) {
  return { ...base, lean: v[0], roll: v[1], tw: v[2], hy: v[3], hp: v[4], y: v[5],
    legs: [{ a: v[6], b: v[7], o: v[8], t: v[9] }, { a: v[10], b: v[11], o: v[12], t: v[13] }],
    arms: [{ p: v[14], s: v[15], e: v[16] }, { p: v[17], s: v[18], e: v[19] }] };
}
// Glid mot målet: k = 1 − e^(−dt·rate) (rate per sekund). y glider snabbare (hopp och landning ska vara skarpa).
export function smooth(cur, tgt, dt, rate) {
  if (!cur) return tgt.slice();
  const k = 1 - Math.exp(-dt * rate), ky = 1 - Math.exp(-dt * Math.max(rate, 30));
  for (let i = 0; i < tgt.length; i++) cur[i] += (tgt[i] - cur[i]) * (i === 5 ? ky : k);
  return cur;
}
// Två ställningar blandade (k = 0 → a, 1 → b).
export function mix(a, b, k) { const va = toV(a), vb = toV(b); return fromV(va.map((x, i) => lerp(x, vb[i], k)), a); }

/* ---------- Löpsteg ---------- */
// ph: stegets fas (radianer, ett varv = två steg), run: 0 står, 1 sprint, lat: sidled (−1…1, målvaktens sidsteg).
// Höften svänger fram och tillbaka; knät böjs mest tidigt i svingen (benet bakom på väg fram) och lite i stödet;
// foten sträcks i frånskjutet; bäckenet guppar två gånger per varv med en kort svävfas i sprint; armarna går mot benen
// med böjda armbågar; överkroppen vrider sig mot höfterna.
export function run(ph, run, t = 0, seed = 0) {
  const r = clamp(run, 0, 1), s = Math.sin(ph), c = Math.cos(ph);
  const leg = (sg) => {
    const sv = sg * s, cv = sg * c;   // sv > 0: benet framför; cv > 0: benet på väg fram (svingen)
    const a = 0.06 + r * (0.72 * sv + 0.08);
    const b = 0.2 + r * (0.25 + 1.4 * Math.pow(Math.max(0, cv * 0.75 - sv * 0.65), 1.5));   // knät mest böjt tidigt i svingen
    const t_ = 0.05 + r * (sv < 0 && cv < 0.3 ? -0.5 * -sv : 0.22 * Math.max(0, sv));   // tårna ned i frånskjutet, upp när foten sätts i
    return { a, b, o: 0.02, t: t_ };
  };
  const bob = r * (0.035 * (Math.abs(s) - 0.55)) + (r > 0.75 ? 0.03 * (r - 0.75) * 4 * Math.max(0, Math.abs(s) - 0.4) : 0);
  const breathe = (1 - r) * Math.sin(t * 1.7 + seed) * 0.015, sway = (1 - r) * Math.sin(t * 0.55 + seed * 1.7);
  const P = {
    lean: 0.04 + r * 0.2 + breathe, roll: (1 - r) * sway * 0.025, tw: -r * 0.22 * s, y: bob,
    legs: [leg(1), leg(-1)],
    arms: [{ p: -s * (0.15 + 0.85 * r), s: 0.14 + 0.04 * (1 - r), e: 0.35 + 1.15 * r + 0.25 * r * Math.max(0, -s) }, { p: s * (0.15 + 0.85 * r), s: 0.14 + 0.04 * (1 - r), e: 0.35 + 1.15 * r + 0.25 * r * Math.max(0, s) }],
  };
  if (r < 0.15) {   // står still: vikten på ena benet, avslappnade armar
    const w = sway * 0.5 + 0.5, k = 1 - r / 0.15;
    P.legs[0].o += k * 0.05 * w; P.legs[1].o += k * 0.05 * (1 - w); P.legs[0].b += k * 0.12 * (1 - w); P.legs[1].b += k * 0.12 * w;
    P.y -= k * 0.01;
  }
  return P;
}
// Målvaktens sidsteg: ph som löpsteget, lat −1…1 (riktning i sidled), k hur fort.
export function shuffle(ph, lat, k) {
  const s = Math.sin(ph * 1.4), o = 0.16 + 0.14 * k * Math.abs(s);
  return { lean: 0.28, roll: -lat * 0.06 * k, tw: 0, y: 0.03 * k * Math.abs(s),
    legs: [{ a: 0.38, b: 0.78, o: o * (lat < 0 ? 1.25 : 0.8), t: 0.1 }, { a: 0.38, b: 0.78, o: o * (lat > 0 ? 1.25 : 0.8), t: 0.1 }],
    arms: [{ p: 0.6, s: 0.85, e: 0.75 }, { p: 0.6, s: 0.85, e: 0.75 }] };
}
// Målvaktens grundställning: på tå, lätt guppande, händerna ute.
export function keeperReady(t, seed = 0, set = 0) {
  const b = Math.sin(t * 6.5 + seed) * 0.015 * (1 - set);
  return { lean: 0.26 + set * 0.08, roll: 0, tw: 0, y: b,
    legs: [{ a: 0.36 + set * 0.1, b: 0.72 + set * 0.25, o: 0.2, t: 0.15 }, { a: 0.36 + set * 0.1, b: 0.72 + set * 0.25, o: 0.2, t: 0.15 }],
    arms: [{ p: 0.55, s: 0.95 + set * 0.1, e: 0.7 }, { p: 0.55, s: 0.95 + set * 0.1, e: 0.7 }] };
}

/* ---------- Ansats och spark ---------- */
// Skytten (högerfotad: ben 1 sparkar, ben 0 stöder): u = sekunder sedan ansatsen började, RU = när foten träffar bollen.
// Ansatsen: två snabba steg; stödfoten sätts i bredvid bollen med böjt knä, armen ut för balansen och sparkbenet
// dras bakåt (hälen mot rumpan); träffen; genomslaget högt med överkroppen bakåt; landning på sparkfoten.
export const RU = 0.42;
export function kick(u, curl = 0, hard = 0.6) {
  if (u < RU - 0.16) {   // ansatsen: löpsteg med snabb fas
    const k = u / (RU - 0.16), P = run(Math.PI * 0.2 + k * Math.PI * 1.55, 0.75);
    P.lean = 0.16 + k * 0.05; return P;
  }
  const ARM = { s: 1.25, p: 0.35, e: 0.35 }, BACK = { s: 0.5, p: -0.7, e: 0.6 }, S0 = RU - 0.16, S1 = RU - 0.08;
  if (u < S1) {   // stödfoten i, sparkbenet bakåt
    const k = ss((u - S0) / (S1 - S0));
    return { lean: lerp(0.18, -0.06, k), roll: lerp(0, -0.22, k), tw: lerp(0, 0.35, k), y: 0,
      legs: [{ a: lerp(0.3, 0.12, k), b: lerp(0.4, 0.45, k), o: 0.06, t: 0.05 }, { a: lerp(-0.2, -0.8 - hard * 0.15, k), b: lerp(0.8, 1.6, k), o: curl * 0.25, t: 0.5 }],
      arms: [{ p: lerp(0, ARM.p, k), s: lerp(0.2, ARM.s, k), e: ARM.e }, { p: lerp(0, BACK.p, k), s: lerp(0.2, BACK.s, k), e: BACK.e }] };
  }
  const S2 = RU + 0.08;
  if (u < S2) {   // svingen: benet piskar fram, rakt när foten når bollen (u = RU), högt i genomslaget
    const k = (u - S1) / (S2 - S1), e = Math.pow(k, 0.8), a0 = -0.8 - hard * 0.15;
    return { lean: lerp(-0.06, -0.2, k), roll: lerp(-0.22, -0.12, k), tw: lerp(0.35, -0.3, ss(k)), y: lerp(0, 0.05, k),
      legs: [{ a: lerp(0.12, 0.05, k), b: lerp(0.45, 0.25, k), o: 0.06, t: lerp(0.05, -0.4, k) }, { a: lerp(a0, 1.45 + hard * 0.3, e), b: k < 0.45 ? lerp(1.6, 0.2, k / 0.45) : 0.2, o: curl * 0.35, t: 0.6 }],
      arms: [{ p: ARM.p, s: lerp(ARM.s, 1.0, k), e: ARM.e }, { p: lerp(BACK.p, 0.5, k), s: lerp(BACK.s, 0.9, k), e: 0.4 }] };
  }
  const k = ss((u - S2) / 0.4), aT = 1.45 + hard * 0.3;   // landning på sparkfoten och tillbaka
  return { lean: lerp(-0.2, 0.08, k), roll: lerp(-0.12, 0, k), tw: lerp(-0.3, 0, k), y: lerp(0.05, 0, k),
    legs: [{ a: lerp(0.05, -0.3, k), b: lerp(0.25, 0.6, k), o: 0.04, t: lerp(-0.4, 0, k) }, { a: lerp(aT, 0.25, k), b: lerp(0.2, 0.35, k), o: 0, t: 0.2 }],
    arms: [{ p: lerp(ARM.p, 0, k), s: lerp(1.0, 0.2, k), e: 0.5 }, { p: lerp(0.5, 0, k), s: lerp(0.9, 0.2, k), e: 0.5 }] };
}
// Kort spark utan ansats (datorn i matchen, returer): bara stödfoten, sparken och genomslaget.
export function quickKick(u) { return kick(RU - 0.16 + u * 1.4, 0, 0.5); }

/* ---------- Muren ---------- */
// Står: händerna skyddar, axlarna ihop, lätt framåt. jk: hoppets fas 0–1 (−1 = inget hopp), t för små rörelser.
export function wall(t, seed, jk = -1) {
  const n = Math.sin(t * 2.3 + seed) * 0.02;
  const P = { lean: 0.1 + n, roll: 0, tw: Math.sin(t * 0.9 + seed) * 0.04, y: 0, hp: -0.05,
    legs: [{ a: 0.08, b: 0.22, o: 0.03, t: 0.05 }, { a: 0.08, b: 0.22, o: 0.03, t: 0.05 }],
    arms: [{ p: 0.7, s: 0.05, e: 1.95 }, { p: 0.7, s: 0.05, e: 1.95 }] };
  if (jk < 0 || jk >= 1) return P;
  // hoppet: sätta sig (0–0.15), upp (0.15–0.55), landa och fjädra (0.55–1)
  const crouch = jk < 0.15 ? ss(jk / 0.15) : jk < 0.3 ? 1 - ss((jk - 0.15) / 0.15) : jk > 0.75 ? Math.sin(Math.PI * (jk - 0.75) / 0.25) * 0.7 : 0;
  const air = jk > 0.15 && jk < 0.78 ? Math.sin(Math.PI * (jk - 0.15) / 0.63) : 0;
  P.y = air * 0.5; P.lean = 0.12 + crouch * 0.22 - air * 0.05;
  P.legs = [0, 1].map((i) => ({ a: 0.12 + crouch * 0.45 + air * 0.15, b: 0.22 + crouch * 0.95 + air * 0.35 * (i ? 1.2 : 0.8), o: 0.04, t: air > 0.3 ? -0.45 : 0.05 }));
  P.arms = [{ p: 0.75 + air * 0.25, s: 0.1, e: 1.9 }, { p: 0.75 + air * 0.25, s: 0.1, e: 1.9 }];
  P.hp = -0.05 - air * 0.15; P.tw = air * 0.25 * (seed % 2 ? 1 : -1);   // några vrider bort huvudet och axeln
  return P;
}

/* ---------- Målvakten ---------- */
// Fånga: bollen mot bröstet med båda armarna, lätt framåt och nedåt.
export function keeperHold(t) { return { lean: 0.32, roll: 0, tw: 0, y: 0, hp: -0.2, legs: [{ a: 0.3, b: 0.55, o: 0.1 }, { a: 0.3, b: 0.55, o: 0.1 }], arms: [{ p: 1.05, s: 0.35, e: 1.95 }, { p: 1.05, s: 0.35, e: 1.95 }] }; }
// Satsen före dyket (k 0–1): ned på det ena benet åt det håll han ska.
export function divePrep(k, side) { const P = keeperReady(0, 0, 1); P.roll = side * 0.25 * k; P.legs[side > 0 ? 1 : 0].b += 0.35 * k; P.legs[side > 0 ? 0 : 1].o += 0.1 * k; return P; }
// Landningen efter dyket (k 0–1): på sidan på marken, armarna samlar ihop.
export function diveLand(base, k) {
  return { ...base, y: lerp(base.y, 0.16, ss(k)), roll: Math.sign(base.roll || 1) * lerp(Math.abs(base.roll || 1), 1.5, ss(k)), lean: lerp(base.lean || 0, 0.25, k),
    legs: [{ a: lerp(0.15, 0.6, k), b: lerp(0.5, 1.1, k), o: 0.1 }, { a: lerp(-0.1, 0.4, k), b: lerp(0.15, 0.7, k), o: 0.05 }],
    arms: [{ p: lerp(Math.PI - 0.15, 1.4, k), s: lerp(0.15, 0.4, k), e: lerp(0.05, 1.4, k) }, { p: lerp(Math.PI - 0.15, 1.4, k), s: lerp(0.15, 0.4, k), e: lerp(0.05, 1.4, k) }] };
}

/* ---------- Efter målet ---------- */
// Skytten jublar (style 0–2): flygplanet, hoppet med knytnäven, båda armarna upp. u = sekunder sedan målet.
export function celebrate(u, style, ph) {
  if (style === 0) {   // flygplanet: armarna ut, lutar i svängen, joggar
    const P = run(ph, 0.55); P.arms = [{ p: 0.15, s: 1.5, e: 0.08 }, { p: 0.15, s: 1.5, e: 0.08 }]; P.roll = Math.sin(u * 2.2) * 0.3; P.hp = 0.15; return P;
  }
  if (style === 1) {   // hopp med knytnäven
    const j = Math.max(0, Math.sin(u * 5.5)), P = run(0, 0);
    P.y = j * 0.35; P.legs = [{ a: 0.3, b: 0.3 + j * 0.9 }, { a: 0.1 + j * 0.8, b: 0.3 + j * 1.3 }];
    P.arms = [{ p: 0.2, s: 0.4, e: 0.5 }, { p: 2.7, s: 0.3, e: 1.2 - j * 0.9 }]; P.hp = 0.3; P.lean = -0.05; return P;
  }
  const j = Math.max(0, Math.sin(u * 6.5)) * 0.22, P = run(0, 0);   // båda armarna upp, små hopp
  P.y = j; P.legs = [{ a: 0.15, b: 0.3 + j * 2 }, { a: 0.15, b: 0.3 + j * 2 }]; P.arms = [{ p: 2.95, s: 0.35, e: 0.1 }, { p: 2.95, s: 0.35, e: 0.1 }]; P.hp = 0.35; P.lean = -0.08; return P;
}
// Besviken: händerna på huvudet (style 0), händerna i midjan (1) eller framåtlutad med händerna på knäna (2).
export function dejected(t, style, seed = 0) {
  const P = run(0, 0, t, seed);
  if (style === 0) { P.arms = [{ p: 2.35, s: 0.65, e: 2.3 }, { p: 2.35, s: 0.65, e: 2.3 }]; P.hp = 0.2; P.lean = -0.04; }
  else if (style === 1) { P.arms = [{ p: -0.15, s: 0.55, e: 1.9 }, { p: -0.15, s: 0.55, e: 1.9 }]; P.hp = -0.25; P.lean = 0.02; }
  else { P.lean = 0.75; P.legs = [{ a: 0.35, b: 0.55 }, { a: 0.35, b: 0.55 }]; P.arms = [{ p: 0.85, s: 0.15, e: 0.25 }, { p: 0.85, s: 0.15, e: 0.25 }]; P.hp = 0.3; }
  return P;
}
// Huvudet mot en punkt (bollen): yaw = kroppens riktning, tw = överkroppens vridning. Ger hy och hp (begränsade).
export function look(bx, by, bz, px, pz, yaw, tw, h = 1.65) {
  const dx = bx - px, dz = bz - pz, f0 = [Math.sin(yaw), Math.cos(yaw)], r0 = [-Math.cos(yaw), Math.sin(yaw)];
  let ang = Math.atan2(dx * r0[0] + dz * r0[1], dx * f0[0] + dz * f0[1]) - tw; ang = Math.atan2(Math.sin(ang), Math.cos(ang));
  return { hy: clamp(ang, -1.25, 1.25), hp: clamp(Math.atan2(by - h, Math.max(0.5, Math.hypot(dx, dz))), -0.6, 0.5) };
}
