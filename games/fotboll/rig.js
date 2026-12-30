// games/fotboll/rig.js – en människa som leder: ställning (vinklar) → leder i världen. Används av 3D (gl3d.js) och
// 2D-reserven (art.js). Lokalt: x höger, y upp, z framåt, bäckenet i origo. Vinklar i radianer.
//   P = { x, y, z (bäckenets plats; y beräknas om ground), yaw (riktning: framåt = (sin, 0, cos)), roll (lutning åt
//   sidan runt framåt-axeln, + = överkroppen mot höger), lean (+ = framåt), legs: [{a, b, o}] höft framåt, knäböj,
//   ut åt sidan (vänster, höger), arms: [{p, s, e}] axel framåt, ut åt sidan, armbåge (vänster, höger), ground: true,
//   tw (överkroppen vriden mot höfterna, + = åt vänster), hy/hp (huvudet: vridning och nick, + = upp) }
//   Ut: R/U/F = överkroppens axlar (vriden), RH = höfternas högeraxel, HR/HU/HF = huvudets axlar.
const THIGH = 0.46, SHIN = 0.44, ANKLE = 0.08, UPPER = 0.29, FORE = 0.27;
const rotX = (v, a) => [v[0], v[1] * Math.cos(a) + v[2] * Math.sin(a), -v[1] * Math.sin(a) + v[2] * Math.cos(a)];
const rotZ = (v, a) => [v[0] * Math.cos(a) - v[1] * Math.sin(a), v[0] * Math.sin(a) + v[1] * Math.cos(a), v[2]];
const addv = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];

export function joints(P) {
  const f0 = [Math.sin(P.yaw), 0, Math.cos(P.yaw)], r0 = [-Math.cos(P.yaw), 0, Math.sin(P.yaw)], u0 = [0, 1, 0];
  const ro = P.roll || 0, le = P.lean || 0;
  const r1 = [r0[0] * Math.cos(ro) - u0[0] * Math.sin(ro), r0[1] * Math.cos(ro) - u0[1] * Math.sin(ro), r0[2] * Math.cos(ro) - u0[2] * Math.sin(ro)];
  const u1 = [u0[0] * Math.cos(ro) + r0[0] * Math.sin(ro), u0[1] * Math.cos(ro) + r0[1] * Math.sin(ro), u0[2] * Math.cos(ro) + r0[2] * Math.sin(ro)];
  const U = [u1[0] * Math.cos(le) + f0[0] * Math.sin(le), u1[1] * Math.cos(le) + f0[1] * Math.sin(le), u1[2] * Math.cos(le) + f0[2] * Math.sin(le)];
  const F = [f0[0] * Math.cos(le) - u1[0] * Math.sin(le), f0[1] * Math.cos(le) - u1[1] * Math.sin(le), f0[2] * Math.cos(le) - u1[2] * Math.sin(le)];
  const tw = P.tw || 0, Rr0 = r1;
  const Rr = [Rr0[0] * Math.cos(tw) - F[0] * Math.sin(tw), Rr0[1] * Math.cos(tw) - F[1] * Math.sin(tw), Rr0[2] * Math.cos(tw) - F[2] * Math.sin(tw)];   // överkroppen vriden
  const Fu = [F[0] * Math.cos(tw) + Rr0[0] * Math.sin(tw), F[1] * Math.cos(tw) + Rr0[1] * Math.sin(tw), F[2] * Math.cos(tw) + Rr0[2] * Math.sin(tw)];
  const Uh = u1;   // benen följer bara rollen, inte lutningen framåt eller vridningen
  const Fh = f0;
  let O = [P.x, P.y || 0, P.z];
  const W = (v, upper = true) => upper ? [Rr[0] * v[0] + U[0] * v[1] + Fu[0] * v[2], Rr[1] * v[0] + U[1] * v[1] + Fu[1] * v[2], Rr[2] * v[0] + U[2] * v[1] + Fu[2] * v[2]]
    : [Rr0[0] * v[0] + Uh[0] * v[1] + Fh[0] * v[2], Rr0[1] * v[0] + Uh[1] * v[1] + Fh[1] * v[2], Rr0[2] * v[0] + Uh[2] * v[1] + Fh[2] * v[2]];
  const legs = (P.legs || [{}, {}]).map((L, i) => {
    const s = i ? 1 : -1, a = L.a || 0, b = L.b || 0, o = (L.o || 0) * s;
    const hip = [s * 0.1, -0.03, 0], td = rotZ(rotX([0, -1, 0], a), o), sd = rotZ(rotX([0, -1, 0], a - b), o * 0.6);
    const knee = addv(hip, td, THIGH), ankle = addv(knee, sd, SHIN), toe = addv(ankle, rotX([0, -0.5, 1], a - b - (L.t || 0)), 0.15);
    return { hip: W(hip, false), knee: W(knee, false), ankle: W(ankle, false), toe: W(toe, false) };
  });
  if (P.ground !== false) {   // ställ den lägsta foten på marken
    const lo = Math.min(...legs.map((l) => Math.min(l.ankle[1], l.toe[1] + 0.02)));
    O = [O[0], (P.y || 0) - lo + ANKLE - 0.0, O[2]];
  }
  const arms = (P.arms || [{}, {}]).map((A, i) => {
    const s = i ? 1 : -1, p = A.p || 0, ab = (A.s || 0) * s, e = A.e || 0;
    const sh = [s * 0.2, 0.47, 0], ud = rotX(rotZ([0, -1, 0], ab), p), fd = rotX(rotZ([0, -1, 0], ab * 0.8), p + e);
    const el = addv(sh, ud, UPPER), ha = addv(el, fd, FORE);
    return { sh: W(sh), el: W(el), ha: W(ha) };
  });
  const T = (v) => addv(O, v);
  // huvudet: vridning (hy) runt halsen och nick (hp)
  const hy = P.hy || 0, hp = P.hp || 0, cy = Math.cos(hy), sy = Math.sin(hy), cp = Math.cos(hp), sp = Math.sin(hp);
  const HF0 = [Fu[0] * cy + Rr[0] * sy, Fu[1] * cy + Rr[1] * sy, Fu[2] * cy + Rr[2] * sy], HR = [Rr[0] * cy - Fu[0] * sy, Rr[1] * cy - Fu[1] * sy, Rr[2] * cy - Fu[2] * sy];
  const HF = [HF0[0] * cp + U[0] * sp, HF0[1] * cp + U[1] * sp, HF0[2] * cp + U[2] * sp], HU = [U[0] * cp - HF0[0] * sp, U[1] * cp - HF0[1] * sp, U[2] * cp - HF0[2] * sp];
  const neck = T(W([0, 0.55, 0]));
  const out = {
    pelvis: T([0, 0, 0]), chest: T(W([0, 0.3, 0])), neck, head: addv(neck, addv(addv([0, 0, 0], HU, 0.14), HF, 0.02)),
    R: Rr, U, F: Fu, RH: Rr0, HR, HU, HF, legs: legs.map((l) => ({ hip: T(l.hip), knee: T(l.knee), ankle: T(l.ankle), toe: T(l.toe) })),
    arms: arms.map((a) => ({ sh: T(a.sh), el: T(a.el), ha: T(a.ha) })),
  };
  return out;
}
