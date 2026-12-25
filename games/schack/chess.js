// games/schack/chess.js – schackmotorn i Kungsdrag (0.4.0): reglerna och datorspelaren. Ren modul utan DOM (testas i Node
// med perft) och används både i appen och i en Worker (worker.js), så att appen inte hackar medan datorn tänker.
// Brädet: 0x88 (128 rutor, ruta = rad·16 + linje, rad 0 = rad 1). Pjäser: 1 bonde, 2 springare, 3 löpare, 4 torn,
// 5 dam, 6 kung; svart = +8. Drag som heltal: från | till<<7 | förvandling<<14 | flaggor<<17.
// Sökningen: iterativ fördjupning med alfa-beta (PVS), transpositionstabell, tyst sökning (slag), nolldrag, sena drag
// reduceras, mördardrag och historik. Värderingen: material och placering (mittspel/slutspel vägs efter fas), löparpar,
// bönder (dubbel, isolerad, fri), torn på öppen linje, kungens skydd och rörlighet. Egen kod och egna tabeller.

export const P = 1, N = 2, B = 3, R = 4, Q = 5, K = 6, BLACK = 8;
const F_CAP = 1, F_EP = 2, F_CASTLE = 4, F_DOUBLE = 8;
export const MATE = 30000;
const FILES = 'abcdefgh';
export const sqName = (s) => FILES[s & 7] + ((s >> 4) + 1);
export const sqOf = (n) => (n.charCodeAt(1) - 49) * 16 + (n.charCodeAt(0) - 97);
export const mFrom = (m) => m & 127, mTo = (m) => (m >> 7) & 127, mPromo = (m) => (m >> 14) & 7, mFlags = (m) => m >> 17;
const mk = (f, t, pr = 0, fl = 0) => f | (t << 7) | (pr << 14) | (fl << 17);
const KN = [33, 31, 18, 14, -33, -31, -18, -14], KG = [1, -1, 16, -16, 17, 15, -17, -15], DIAG = [17, 15, -17, -15], ORTH = [1, -1, 16, -16];

// Zobrist-nycklar (två 32-bitars delar), fast slump så att samma ställning alltid får samma nyckel
let seed = 0x9e3779b9;
const rnd = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return seed | 0; };
const ZL = new Int32Array(16 * 128), ZH = new Int32Array(16 * 128), ZCL = new Int32Array(16), ZCH = new Int32Array(16), ZEL = new Int32Array(8), ZEH = new Int32Array(8);
for (let i = 0; i < ZL.length; i++) { ZL[i] = rnd(); ZH[i] = rnd(); }
for (let i = 0; i < 16; i++) { ZCL[i] = rnd(); ZCH[i] = rnd(); }
for (let i = 0; i < 8; i++) { ZEL[i] = rnd(); ZEH[i] = rnd(); }
const ZSL = rnd(), ZSH = rnd();
// rockadrättigheter som försvinner när en pjäs lämnar eller landar på en ruta
const CR = new Uint8Array(128).fill(15); CR[0] = 13; CR[7] = 14; CR[4] = 12; CR[112] = 7; CR[119] = 11; CR[116] = 3;

export const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export class Pos {
  constructor(fen = START) { this.b = new Int8Array(128); this.st = []; this.hist = []; this.load(fen); }
  load(fen) {
    const [pl, side, cas, ep, hm, fm] = fen.trim().split(/\s+/);
    this.b.fill(0); let r = 7, f = 0;
    for (const c of pl) {
      if (c === '/') { r--; f = 0; } else if (c >= '1' && c <= '8') f += +c;
      else { const t = 'pnbrqk'.indexOf(c.toLowerCase()) + 1; if (!t) throw new Error('fen'); this.b[r * 16 + f] = t + (c === c.toLowerCase() ? BLACK : 0); f++; }
    }
    this.side = side === 'b' ? 1 : 0;
    this.cas = (cas.includes('K') ? 1 : 0) | (cas.includes('Q') ? 2 : 0) | (cas.includes('k') ? 4 : 0) | (cas.includes('q') ? 8 : 0);
    this.ep = ep && ep !== '-' ? sqOf(ep) : -1; this.half = +hm || 0; this.full = +fm || 1;
    this.kings = [-1, -1]; for (let s = 0; s < 128; s++) if (!(s & 0x88) && (this.b[s] & 7) === K) this.kings[this.b[s] >> 3] = s;
    this.st.length = 0; this.hist.length = 0; this.rehash();
  }
  rehash() {
    let l = 0, h = 0;
    for (let s = 0; s < 128; s++) if (!(s & 0x88) && this.b[s]) { l ^= ZL[this.b[s] * 128 + s]; h ^= ZH[this.b[s] * 128 + s]; }
    l ^= ZCL[this.cas]; h ^= ZCH[this.cas]; if (this.ep >= 0) { l ^= ZEL[this.ep & 7]; h ^= ZEH[this.ep & 7]; }
    if (this.side) { l ^= ZSL; h ^= ZSH; }
    this.hl = l; this.hh = h;
  }
  fen() {
    let out = '';
    for (let r = 7; r >= 0; r--) { let e = 0; for (let f = 0; f < 8; f++) { const p = this.b[r * 16 + f]; if (!p) { e++; continue; } if (e) { out += e; e = 0; } const c = ' pnbrqk'[p & 7]; out += p & BLACK ? c : c.toUpperCase(); } if (e) out += e; if (r) out += '/'; }
    const c = (this.cas & 1 ? 'K' : '') + (this.cas & 2 ? 'Q' : '') + (this.cas & 4 ? 'k' : '') + (this.cas & 8 ? 'q' : '');
    return `${out} ${this.side ? 'b' : 'w'} ${c || '-'} ${this.ep >= 0 ? sqName(this.ep) : '-'} ${this.half} ${this.full}`;
  }
  // Är rutan s anfallen av färgen by (0 vit, 1 svart)?
  attacked(s, by) {
    const b = this.b, o = by ? BLACK : 0;
    const pd = by ? 16 : -16;   // bonden står ett steg bakom (sett från anfallaren)
    for (const d of [pd + 1, pd - 1]) { const q = s + d; if (!(q & 0x88) && b[q] === (P | o)) return true; }
    for (const d of KN) { const q = s + d; if (!(q & 0x88) && b[q] === (N | o)) return true; }
    for (const d of KG) { const q = s + d; if (!(q & 0x88) && b[q] === (K | o)) return true; }
    for (const d of DIAG) for (let q = s + d; !(q & 0x88); q += d) { const p = b[q]; if (p) { if (p === (B | o) || p === (Q | o)) return true; break; } }
    for (const d of ORTH) for (let q = s + d; !(q & 0x88); q += d) { const p = b[q]; if (p) { if (p === (R | o) || p === (Q | o)) return true; break; } }
    return false;
  }
  inCheck(side = this.side) { return this.attacked(this.kings[side], side ^ 1); }
  // Drag som följer pjäsernas regler (kungen kan stå i schack efteråt – det kontrolleras när draget görs). caps: bara slag och förvandlingar.
  gen(out, caps = false) {
    const b = this.b, us = this.side, o = us ? BLACK : 0, them = us ^ 1;
    for (let s = 0; s < 128; s++) {
      if (s & 0x88) { s += 7; continue; }
      const p = b[s]; if (!p || (p >> 3) !== us) continue;
      const t = p & 7;
      if (t === P) {
        const fw = us ? -16 : 16, r = s >> 4, last = us ? 1 : 6, q = s + fw;
        if (!(q & 0x88) && !b[q]) {
          if (r === last) for (const pr of [Q, N, R, B]) out.push(mk(s, q, pr));
          else if (!caps) { out.push(mk(s, q)); if (r === (us ? 6 : 1) && !b[q + fw]) out.push(mk(s, q + fw, 0, F_DOUBLE)); }
        }
        for (const d of [fw - 1, fw + 1]) {
          const c = s + d; if (c & 0x88) continue;
          if (b[c] && (b[c] >> 3) === them) { if (r === last) for (const pr of [Q, N, R, B]) out.push(mk(s, c, pr, F_CAP)); else out.push(mk(s, c, 0, F_CAP)); }
          else if (c === this.ep) out.push(mk(s, c, 0, F_CAP | F_EP));
        }
      } else if (t === N || t === K) {
        for (const d of t === N ? KN : KG) { const q = s + d; if (q & 0x88) continue; const x = b[q]; if (!x) { if (!caps) out.push(mk(s, q)); } else if ((x >> 3) === them) out.push(mk(s, q, 0, F_CAP)); }
        if (t === K && !caps) {   // rockad: rutorna tomma, kungen inte i schack och går inte över anfallna rutor
          const h = us ? 112 : 0;
          if (s === h + 4) {
            if (this.cas & (us ? 4 : 1) && !b[h + 5] && !b[h + 6] && b[h + 7] === (R | o) && !this.attacked(h + 4, them) && !this.attacked(h + 5, them) && !this.attacked(h + 6, them)) out.push(mk(s, h + 6, 0, F_CASTLE));
            if (this.cas & (us ? 8 : 2) && !b[h + 3] && !b[h + 2] && !b[h + 1] && b[h] === (R | o) && !this.attacked(h + 4, them) && !this.attacked(h + 3, them) && !this.attacked(h + 2, them)) out.push(mk(s, h + 2, 0, F_CASTLE));
          }
        }
      } else {
        const dirs = t === B ? DIAG : t === R ? ORTH : KG;
        for (const d of dirs) for (let q = s + d; !(q & 0x88); q += d) { const x = b[q]; if (!x) { if (!caps) out.push(mk(s, q)); } else { if ((x >> 3) === them) out.push(mk(s, q, 0, F_CAP)); break; } }
      }
    }
    return out;
  }
  // Gör draget. Ger false (och tar tillbaka det) om den egna kungen står i schack efteråt.
  make(m) {
    const b = this.b, f = mFrom(m), t = mTo(m), fl = mFlags(m), pr = mPromo(m), p = b[f], us = this.side;
    let cap = b[t], capSq = t;
    if (fl & F_EP) { capSq = t + (us ? 16 : -16); cap = b[capSq]; }
    this.st.push([m, cap, this.cas, this.ep, this.half, this.hl, this.hh]); this.hist.push(this.hl);
    let l = this.hl ^ ZCL[this.cas], h = this.hh ^ ZCH[this.cas];
    if (this.ep >= 0) { l ^= ZEL[this.ep & 7]; h ^= ZEH[this.ep & 7]; }
    if (cap) { b[capSq] = 0; l ^= ZL[cap * 128 + capSq]; h ^= ZH[cap * 128 + capSq]; }
    b[f] = 0; l ^= ZL[p * 128 + f]; h ^= ZH[p * 128 + f];
    const np = pr ? pr + (us ? BLACK : 0) : p; b[t] = np; l ^= ZL[np * 128 + t]; h ^= ZH[np * 128 + t];
    if (fl & F_CASTLE) { const rf = t > f ? t + 1 : t - 2, rt = t > f ? t - 1 : t + 1, rk = b[rf]; b[rf] = 0; b[rt] = rk; l ^= ZL[rk * 128 + rf] ^ ZL[rk * 128 + rt]; h ^= ZH[rk * 128 + rf] ^ ZH[rk * 128 + rt]; }
    if ((p & 7) === K) this.kings[us] = t;
    this.cas &= CR[f] & CR[t]; l ^= ZCL[this.cas]; h ^= ZCH[this.cas];
    this.ep = fl & F_DOUBLE ? (f + t) >> 1 : -1; if (this.ep >= 0) { l ^= ZEL[this.ep & 7]; h ^= ZEH[this.ep & 7]; }
    this.half = cap || (p & 7) === P ? 0 : this.half + 1; if (us) this.full++;
    this.side ^= 1; l ^= ZSL; h ^= ZSH; this.hl = l; this.hh = h;
    if (this.attacked(this.kings[us], us ^ 1)) { this.unmake(); return false; }
    return true;
  }
  unmake() {
    const [m, cap, cas, ep, half, hl, hh] = this.st.pop(); this.hist.pop();
    const b = this.b, f = mFrom(m), t = mTo(m), fl = mFlags(m);
    this.side ^= 1; const us = this.side; if (us) this.full--;
    const p = mPromo(m) ? P + (us ? BLACK : 0) : b[t];
    b[f] = p; b[t] = 0;
    if (fl & F_EP) b[t + (us ? 16 : -16)] = cap; else b[t] = cap;
    if (fl & F_CASTLE) { const rf = t > f ? t + 1 : t - 2, rt = t > f ? t - 1 : t + 1; b[rf] = b[rt]; b[rt] = 0; }
    if ((p & 7) === K) this.kings[us] = f;
    this.cas = cas; this.ep = ep; this.half = half; this.hl = hl; this.hh = hh;
  }
  makeNull() { this.st.push([0, 0, this.cas, this.ep, this.half, this.hl, this.hh]); this.hist.push(this.hl); let l = this.hl ^ ZSL, h = this.hh ^ ZSH; if (this.ep >= 0) { l ^= ZEL[this.ep & 7]; h ^= ZEH[this.ep & 7]; } this.ep = -1; this.side ^= 1; this.hl = l; this.hh = h; }
  unmakeNull() { const [, , cas, ep, half, hl, hh] = this.st.pop(); this.hist.pop(); this.side ^= 1; this.cas = cas; this.ep = ep; this.half = half; this.hl = hl; this.hh = hh; }
  legal() { const out = []; for (const m of this.gen([])) if (this.make(m)) { this.unmake(); out.push(m); } return out; }
  // Har ställningen funnits förut (sedan senaste slag eller bondedrag)? n: hur många gånger tidigare.
  reps() { let n = 0; const H = this.hist; for (let i = H.length - 2, k = 0; i >= 0 && k < this.half; i -= 2, k += 2) if (H[i] === this.hl) n++; return n; }
  material() {   // för remi pga. otillräckligt material
    const c = [[], []]; for (let s = 0; s < 128; s++) if (!(s & 0x88) && this.b[s] && (this.b[s] & 7) !== K) c[this.b[s] >> 3].push([this.b[s] & 7, ((s >> 4) + (s & 7)) & 1]);
    return c;
  }
  insufficient() {
    const [w, b] = this.material(), all = w.concat(b);
    if (all.some(([t]) => t === P || t === R || t === Q)) return false;
    if (all.length <= 1) return true;   // kung mot kung, eller en lätt pjäs
    return all.every(([t]) => t === B) && all.every(([, c]) => c === all[0][1]);   // bara löpare på samma färg
  }
  uci(m) { return sqName(mFrom(m)) + sqName(mTo(m)) + (mPromo(m) ? ' nbrq'[mPromo(m) - 1] : ''); }
  parse(u) { return this.legal().find((m) => this.uci(m) === u) || 0; }
  // Draget i notation med pjässymboler (♘f3, exd5, O-O, e8♕+), samma på alla språk
  san(m, sym = SYM) {
    const f = mFrom(m), t = mTo(m), p = this.b[f] & 7, fl = mFlags(m);
    let s;
    if (fl & F_CASTLE) s = t > f ? 'O-O' : 'O-O-O';
    else {
      s = '';
      if (p === P) { if (fl & F_CAP) s += FILES[f & 7]; }
      else {
        s += sym[p];
        const amb = this.legal().filter((x) => x !== m && mTo(x) === t && (this.b[mFrom(x)] & 7) === p);
        if (amb.length) { const sf = amb.some((x) => (mFrom(x) & 7) === (f & 7)), sr = amb.some((x) => (mFrom(x) >> 4) === (f >> 4)); s += !sf ? FILES[f & 7] : !sr ? (f >> 4) + 1 : sqName(f); }
      }
      if (fl & F_CAP) s += 'x';
      s += sqName(t);
      if (mPromo(m)) s += '=' + sym[mPromo(m)];
    }
    this.make(m); const chk = this.inCheck(), mate = chk && !this.legal().length; this.unmake();
    return s + (mate ? '#' : chk ? '+' : '');
  }
  // Partiets läge: null (pågår) eller { res: '1-0' | '0-1' | '½-½', why: 'mate' | 'stalemate' | 'fifty' | 'rep' | 'material' }
  status() {
    if (!this.legal().length) return this.inCheck() ? { res: this.side ? '1-0' : '0-1', why: 'mate' } : { res: '½-½', why: 'stalemate' };
    if (this.insufficient()) return { res: '½-½', why: 'material' };
    if (this.half >= 100) return { res: '½-½', why: 'fifty' };
    if (this.reps() >= 2) return { res: '½-½', why: 'rep' };
    return null;
  }
}
export const SYM = ['', '', '♘', '♗', '♖', '♕', '♔'];

// Antal ställningar efter d halvdrag (för tester av reglerna)
export function perft(pos, d) {
  if (!d) return 1; let n = 0;
  for (const m of pos.gen([])) if (pos.make(m)) { n += d === 1 ? 1 : perft(pos, d - 1); pos.unmake(); }
  return n;
}

/* ---------- Värdering ---------- */
const VAL_MG = [0, 82, 337, 365, 477, 1025, 0], VAL_EG = [0, 94, 281, 297, 512, 936, 0], PHASE = [0, 0, 1, 1, 2, 4, 0];
export const SEE_V = [0, 100, 320, 330, 500, 950, 20000];
// Placeringstabeller (vit, a1 = index 0), egna: räknas fram ur enkla principer
const PST_MG = [], PST_EG = [];
(() => {
  const cd = (f, r) => Math.max(Math.abs(3.5 - f), Math.abs(3.5 - r)), cent = (f, r) => 3.5 - cd(f, r);   // 0 i hörnen … 3 i mitten
  for (let t = 0; t <= 6; t++) { PST_MG[t] = new Int16Array(64); PST_EG[t] = new Int16Array(64); }
  for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) {
    const i = r * 8 + f, c = cent(f, r), fc = 3.5 - Math.abs(3.5 - f);
    PST_MG[P][i] = r === 0 || r === 7 ? 0 : (r - 1) * 4 + (f === 3 || f === 4 ? [0, -6, 4, 22, 26, 30, 40, 0][r] : 0) + (r === 1 && (f === 3 || f === 4) ? -8 : 0) + (fc < 1 ? -4 : 0);
    PST_EG[P][i] = r === 0 || r === 7 ? 0 : [0, 0, 4, 12, 24, 42, 70, 0][r];
    PST_MG[N][i] = Math.round(c * 11 - 30 + (r === 0 ? -10 : 0) + (r >= 4 && r <= 5 && fc >= 2 ? 8 : 0));
    PST_EG[N][i] = Math.round(c * 9 - 26);
    PST_MG[B][i] = Math.round(c * 5 - 10 + (r === 0 ? -8 : 0) + ((r === 1 && (f === 1 || f === 6)) || (r === 2 && (f === 2 || f === 5)) ? 8 : 0));
    PST_EG[B][i] = Math.round(c * 5 - 12);
    PST_MG[R][i] = (r === 6 ? 18 : 0) + (r === 0 && (f === 3 || f === 4) ? 6 : 0) + (f === 0 || f === 7 ? -4 : 0);
    PST_EG[R][i] = r === 6 ? 10 : 0;
    PST_MG[Q][i] = Math.round(c * 2 - 4 + (r === 0 ? -2 : 0));
    PST_EG[Q][i] = Math.round(c * 7 - 14);
    PST_MG[K][i] = r === 0 ? [20, 30, 12, -4, 0, -6, 32, 22][f] : r === 1 ? [10, 10, -6, -16, -16, -6, 12, 12][f] : -20 - r * 6;
    PST_EG[K][i] = Math.round(c * 14 - 28);
  }
})();
const PASSED = [0, 6, 10, 18, 32, 56, 90, 0], PASSED_MG = [0, 2, 4, 8, 14, 24, 40, 0];

// Ställningens värde i centibönder sett från den som är vid draget
export function evaluate(pos) {
  const b = pos.b; let mg = 0, eg = 0, ph = 0;
  const pf = [new Int8Array(10), new Int8Array(10)];   // bönder per linje (index linje+1)
  const pmin = [new Int8Array(10).fill(9), new Int8Array(10).fill(9)], pmax = [new Int8Array(10).fill(-1), new Int8Array(10).fill(-1)];
  let bishops0 = 0, bishops1 = 0;
  for (let s = 0; s < 128; s++) {
    if (s & 0x88) { s += 7; continue; }
    const p = b[s]; if (!p || (p & 7) !== P) continue;
    const c = p >> 3, f = (s & 7) + 1, r = s >> 4; pf[c][f]++; if (r < pmin[c][f]) pmin[c][f] = r; if (r > pmax[c][f]) pmax[c][f] = r;
  }
  for (let s = 0; s < 128; s++) {
    if (s & 0x88) { s += 7; continue; }
    const p = b[s]; if (!p) continue;
    const t = p & 7, c = p >> 3, sg = c ? -1 : 1, f = s & 7, r = s >> 4, i = c ? (7 - r) * 8 + f : r * 8 + f;
    let m = VAL_MG[t] + PST_MG[t][i], e = VAL_EG[t] + PST_EG[t][i]; ph += PHASE[t];
    if (t === P) {
      const fi = f + 1, own = pf[c], opp = pf[c ^ 1];
      if (own[fi] > 1) { m -= 8; e -= 14; }
      if (!own[fi - 1] && !own[fi + 1]) { m -= 10; e -= 12; }
      const rr = c ? 7 - r : r;   // rad sett från ägaren
      let free = true;
      for (const ff of [fi - 1, fi, fi + 1]) if (opp[ff] && (c ? pmin[1 - c][ff] < r : pmax[1 - c][ff] > r)) { free = false; break; }
      if (free) { m += PASSED_MG[rr]; e += PASSED[rr]; }
    } else if (t === R) {
      const fi = f + 1; if (!pf[c][fi]) { m += pf[c ^ 1][fi] ? 10 : 22; e += 8; }
    } else if (t === B) { if (c) bishops1++; else bishops0++; }
    if (t === N || t === B || t === Q) {   // rörlighet (enkel): fria rutor i pjäsens riktningar
      let mob = 0;
      if (t === N) { for (const d of KN) { const q = s + d; if (!(q & 0x88) && (!b[q] || (b[q] >> 3) !== c)) mob++; } m += (mob - 4) * 4; e += (mob - 4) * 4; }
      else { for (const d of t === B ? DIAG : KG) for (let q = s + d; !(q & 0x88); q += d) { if (b[q]) { if ((b[q] >> 3) !== c) mob++; break; } mob++; } const k = t === B ? 5 : 2; m += (mob - (t === B ? 6 : 12)) * k; e += (mob - (t === B ? 6 : 12)) * k; }
    }
    if (t === K) {   // kungens skydd: egna bönder framför (bara mittspel)
      const fw = c ? -16 : 16; let sh = 0;
      for (const d of [fw - 1, fw, fw + 1]) { const q = s + d; if (!(q & 0x88) && b[q] === (P | (c ? BLACK : 0))) sh++; else if (!((q + fw) & 0x88) && b[q + fw] === (P | (c ? BLACK : 0))) sh += 0.5; }
      m += (sh - 2) * 12;
      const fi = f + 1; if (!pf[c][fi]) m -= 14;
    }
    mg += sg * m; eg += sg * e;
  }
  if (bishops0 >= 2) { mg += 28; eg += 44; } if (bishops1 >= 2) { mg -= 28; eg -= 44; }
  const p = Math.min(24, ph), v = (mg * p + eg * (24 - p)) / 24;
  let sc = Math.round(v) * (pos.side ? -1 : 1) + 10;   // lite för den som är vid draget
  if (Math.abs(sc) < 400 && pos.insufficient()) sc = 0;
  return sc;
}

/* ---------- Sökning ---------- */
const TT_BITS = 20, TT_SIZE = 1 << TT_BITS, TT_MASK = TT_SIZE - 1;
let ttKey = null, ttMove, ttScore, ttDepth, ttFlag;
function ttInit() { if (ttKey) return; ttKey = new Int32Array(TT_SIZE); ttMove = new Int32Array(TT_SIZE); ttScore = new Int16Array(TT_SIZE); ttDepth = new Int8Array(TT_SIZE); ttFlag = new Uint8Array(TT_SIZE); }
export function clearTT() { if (ttKey) { ttKey.fill(0); ttFlag.fill(0); } }
const EXACT = 1, LOWER = 2, UPPER = 3;

class Search {
  constructor(pos, o) {
    ttInit(); this.pos = pos; this.end = o.time ? Date.now() + o.time : Infinity; this.nodes = 0; this.stop = false;
    this.killers = new Int32Array(256); this.hist = new Int32Array(16 * 128); this.maxNodes = o.nodes || Infinity;
  }
  tick() { if ((++this.nodes & 1023) === 0 && (Date.now() > this.end || this.nodes > this.maxNodes)) this.stop = true; }
  order(moves, ttm, ply) {
    const b = this.pos.b, sc = new Int32Array(moves.length);
    for (let i = 0; i < moves.length; i++) {
      const m = moves[i];
      if (m === ttm) sc[i] = 1e7;
      else if (mFlags(m) & F_CAP) sc[i] = 1e6 + SEE_V[b[mTo(m)] & 7 || P] * 10 - (b[mFrom(m)] & 7);
      else if (mPromo(m)) sc[i] = 9e5 + mPromo(m);
      else if (m === this.killers[ply * 2]) sc[i] = 8e5;
      else if (m === this.killers[ply * 2 + 1]) sc[i] = 7e5;
      else sc[i] = this.hist[(b[mFrom(m)]) * 128 + mTo(m)];
    }
    return sc;
  }
  qs(alpha, beta, ply) {
    this.tick(); if (this.stop) return 0;
    const pos = this.pos, stand = evaluate(pos);
    if (stand >= beta) return stand;
    if (stand > alpha) alpha = stand;
    if (ply > 60) return stand;
    const moves = pos.gen([], true), sc = this.order(moves, 0, Math.min(ply, 127));
    for (let i = 0; i < moves.length; i++) {
      let bi = i; for (let j = i + 1; j < moves.length; j++) if (sc[j] > sc[bi]) bi = j;
      const m = moves[bi]; moves[bi] = moves[i]; moves[i] = m; const t = sc[bi]; sc[bi] = sc[i]; sc[i] = t;
      const victim = pos.b[mTo(m)] & 7;
      if (!mPromo(m) && stand + SEE_V[victim || P] + 200 < alpha) continue;   // kan inte hjälpa
      if (!pos.make(m)) continue;
      const v = -this.qs(-beta, -alpha, ply + 1); pos.unmake();
      if (this.stop) return 0;
      if (v > alpha) { alpha = v; if (v >= beta) return v; }
    }
    return alpha;
  }
  ab(depth, alpha, beta, ply, nullOk) {
    const pos = this.pos, pv = beta - alpha > 1;
    if (ply && (pos.half >= 100 || pos.reps() >= 1 || pos.insufficient())) return 0;
    const chk = pos.inCheck(); if (chk) depth++;
    if (depth <= 0) return this.qs(alpha, beta, ply);
    this.tick(); if (this.stop) return 0;
    if (ply) { alpha = Math.max(alpha, -MATE + ply); beta = Math.min(beta, MATE - ply - 1); if (alpha >= beta) return alpha; }
    const ti = pos.hl & TT_MASK; let ttm = 0;
    if (ttKey[ti] === pos.hh && ttFlag[ti]) {
      ttm = ttMove[ti];
      if (ply && ttDepth[ti] >= depth && !pv) {
        let v = ttScore[ti]; if (v > MATE - 500) v -= ply; else if (v < -MATE + 500) v += ply;
        const f = ttFlag[ti]; if (f === EXACT || (f === LOWER && v >= beta) || (f === UPPER && v <= alpha)) return v;
      }
    }
    const ev = chk ? -MATE : evaluate(pos);
    if (!pv && !chk && depth <= 3 && ev - 110 * depth >= beta && Math.abs(beta) < MATE - 500) return ev;   // framåtbeskärning
    if (!pv && !chk && nullOk && depth >= 3 && ev >= beta && this.pieces(pos.side)) {   // nolldrag
      pos.makeNull(); const v = -this.ab(depth - 3 - (depth > 6 ? 1 : 0), -beta, -beta + 1, ply + 1, false); pos.unmakeNull();
      if (this.stop) return 0;
      if (v >= beta && v < MATE - 500) return v;
    }
    const moves = pos.gen([]), sc = this.order(moves, ttm, Math.min(ply, 127));
    let best = -MATE - 1, bestM = 0, legal = 0; const a0 = alpha;
    for (let i = 0; i < moves.length; i++) {
      let bi = i; for (let j = i + 1; j < moves.length; j++) if (sc[j] > sc[bi]) bi = j;
      const m = moves[bi]; moves[bi] = moves[i]; moves[i] = m; const t = sc[bi]; sc[bi] = sc[i]; sc[i] = t;
      const quiet = !(mFlags(m) & F_CAP) && !mPromo(m);
      if (!pos.make(m)) continue;
      legal++;
      let v;
      if (legal === 1) v = -this.ab(depth - 1, -beta, -alpha, ply + 1, true);
      else {
        let red = 0;
        if (depth >= 3 && quiet && !chk && legal > 3 && !pos.inCheck()) red = legal > 10 ? 2 : 1;
        v = -this.ab(depth - 1 - red, -alpha - 1, -alpha, ply + 1, true);
        if (v > alpha && (red || v < beta)) v = -this.ab(depth - 1, -beta, -alpha, ply + 1, true);
      }
      pos.unmake();
      if (this.stop) return 0;
      if (v > best) { best = v; bestM = m; if (!ply) this.rootBest = m, this.rootScore = v; }
      if (v > alpha) {
        alpha = v;
        if (v >= beta) {
          if (quiet) { const k = Math.min(ply, 127) * 2; if (this.killers[k] !== m) { this.killers[k + 1] = this.killers[k]; this.killers[k] = m; } this.hist[pos.b[mFrom(m)] * 128 + mTo(m)] += depth * depth; }
          break;
        }
      }
    }
    if (!legal) return chk ? -MATE + ply : 0;
    let sv = best; if (sv > MATE - 500) sv += ply; else if (sv < -MATE + 500) sv -= ply;
    ttKey[ti] = pos.hh; ttMove[ti] = bestM; ttScore[ti] = Math.max(-32000, Math.min(32000, sv)); ttDepth[ti] = depth;
    ttFlag[ti] = best >= beta ? LOWER : best > a0 ? EXACT : UPPER;
    return best;
  }
  pieces(side) { const b = this.pos.b; for (let s = 0; s < 128; s++) if (!(s & 0x88) && b[s] && (b[s] >> 3) === side && (b[s] & 7) > P && (b[s] & 7) < K) return true; return false; }
}

// Nivåerna mot datorn: djup, tid (ms) och brus (centibönder – låga nivåer gör mänskliga misstag)
export const LEVELS = [
  { name: 'Nybörjare', depth: 1, noise: 320 },
  { name: 'Lätt', depth: 2, noise: 170 },
  { name: 'Medel', depth: 3, noise: 70 },
  { name: 'Klubbspelare', depth: 4, noise: 25, time: 600 },
  { name: 'Stark', time: 700 },
  { name: 'Expert', time: 1500 },
  { name: 'Mästare', time: 3000 },
  { name: 'Max', time: 6000 },
];

// Bästa draget. o: { time (ms), depth, noise, rand (0–1, slump) }. Ger { move, score (för den vid draget), depth, nodes }.
export function think(pos, o = {}) {
  const legal = pos.legal(); if (!legal.length) return { move: 0, score: 0, depth: 0, nodes: 0 };
  const rand = o.rand || Math.random;
  if (legal.length === 1) return { move: legal[0], score: 0, depth: 0, nodes: 0 };
  // låga nivåer och öppningen: värdera varje drag och välj med brus (olika partier, mänskliga misstag)
  const opening = pos.full <= 4 && !o.noise && !o.exact;
  if (o.noise || opening) {
    const d = o.noise ? o.depth || 2 : 4, noise = o.noise || 12, S = new Search(pos, { time: o.time || 1500 });
    let best = 0, bv = -Infinity;
    for (const m of legal) {
      pos.make(m); let v = -S.ab(d - 1, -MATE, MATE, 1, true); pos.unmake();
      if (S.stop) break;
      const mate = Math.abs(v) > MATE - 500;
      v += mate ? 0 : (rand() * 2 - 1) * noise;
      if (v > bv) { bv = v; best = m; }
    }
    if (best) return { move: best, score: Math.round(bv), depth: d, nodes: S.nodes };
  }
  const t0 = Date.now(), S = new Search(pos, { time: o.time || 1000, nodes: o.nodes }); let res = { move: legal[0], score: 0, depth: 0 };
  for (let d = 1; d <= (o.depth || 64); d++) {
    S.rootBest = 0; const v = S.ab(d, -MATE, MATE, 0, false);
    if (S.stop) { if (S.rootBest && d > 1 && S.rootScore > res.score - 30) res = { move: S.rootBest, score: S.rootScore, depth: d - 1 }; break; }
    res = { move: S.rootBest || res.move, score: v, depth: d };
    if (Math.abs(v) > MATE - 500 && d > 4) break;   // matt funnen
    if (o.time && !o.depth && Date.now() > t0 + o.time * 0.55) break;   // nästa djup hinns knappast: spara tiden
  }
  res.nodes = S.nodes;
  return res;
}

// Bygg ställningen från början med en lista drag (uci). Ger { pos, ok } – ok = antal giltiga drag (resten ignoreras).
export function replay(moves) {
  const pos = new Pos(); let ok = 0;
  for (const u of moves) { const m = pos.parse(u); if (!m) break; pos.make(m); ok++; }
  return { pos, ok };
}
