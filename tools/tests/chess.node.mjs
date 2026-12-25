// Node-tester (node:test) för schackmotorn i Kungsdrag (games/schack/chess.js): regler (perft), notation, slut och datorspelaren.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Pos, perft, think, replay, LEVELS, START } from '../../games/schack/chess.js';

const PERFT = [
  [START, [20, 400, 8902, 197281]],
  ['r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', [48, 2039, 97862]],   // rockad, en passant, förvandling
  ['8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', [14, 191, 2812, 43238]],
  ['r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', [6, 264, 9467]],
  ['rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', [44, 1486, 62379]],
];
test('perft: rätt antal drag i kända ställningar', () => {
  for (const [fen, exp] of PERFT) { const p = new Pos(fen); exp.forEach((n, i) => assert.equal(perft(p, i + 1), n, fen + ' djup ' + (i + 1))); assert.equal(p.fen(), fen); }
});
test('notation: SAN med figurer, schack och matt', () => {
  const { pos } = replay(['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'g8f6', 'f3g5', 'd7d5']);
  assert.equal(pos.san(pos.parse('g5f7')), '♘xf7');
  const m = replay(['f2f3', 'e7e5', 'g2g4']).pos;
  assert.equal(m.san(m.parse('d8h4')), '♕h4#');
  const c = new Pos('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
  assert.equal(c.san(c.parse('e1g1')), 'O-O'); assert.equal(c.san(c.parse('e1c1')), 'O-O-O');
  const d = new Pos('4k3/8/8/8/8/8/4K3/R6R w - - 0 1');   // två torn kan gå till d1: linjen anges
  assert.equal(d.san(d.parse('a1d1')), '♖ad1');
  const pr = new Pos('8/P6k/8/8/8/8/8/K7 w - - 0 1'); assert.equal(pr.san(pr.parse('a7a8q')), 'a8=♕');
});
test('slut: matt, patt, material, 50 drag och tre upprepningar', () => {
  assert.deepEqual(replay(['f2f3', 'e7e5', 'g2g4', 'd8h4']).pos.status(), { res: '0-1', why: 'mate' });
  assert.deepEqual(new Pos('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1').status(), { res: '½-½', why: 'stalemate' });
  assert.deepEqual(new Pos('8/8/4k3/8/8/2B5/4K3/8 w - - 0 1').status(), { res: '½-½', why: 'material' });
  assert.equal(new Pos('8/8/4k3/8/8/2N5/4K1N1/8 w - - 0 1').status(), null);
  assert.deepEqual(new Pos('8/8/4k3/8/8/8/4K3/4R3 w - - 100 80').status(), { res: '½-½', why: 'fifty' });
  const r = replay(['g1f3', 'g8f6', 'f3g1', 'f6g8', 'g1f3', 'g8f6', 'f3g1', 'f6g8']);
  assert.deepEqual(r.pos.status(), { res: '½-½', why: 'rep' });
  assert.equal(replay(['e2e4', 'e7e5', 'x']).ok, 2);
});
test('datorn: hittar matt i ett och vinner material', () => {
  const p = new Pos('6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1');
  assert.equal(p.uci(think(p, { depth: 4, exact: true }).move), 'd1d8');
  const q = new Pos('4k3/8/8/3q4/8/8/8/3RK3 w - - 0 1');   // damen hänger
  assert.equal(q.uci(think(q, { depth: 3, exact: true }).move), 'd1d5');
  for (const L of LEVELS.slice(0, 4)) { const s = new Pos(); const r = think(s, L); assert.ok(r.move && s.legal().includes(r.move), L.name); }
});
test('datorn: hög nivå slår den lägsta', () => {
  let score = 0;
  for (let g = 0; g < 2; g++) {
    const p = new Pos(), strong = g;   // stark spelar vit i första partiet, svart i andra
    for (let i = 0; i < 200 && !p.status(); i++) { const o = p.side === strong ? { depth: 3, exact: true } : LEVELS[0]; p.make(think(p, o).move); }
    const st = p.status(); if (st) score += st.res === (strong ? '0-1' : '1-0') ? 1 : st.res === '½-½' ? 0.5 : 0; else score += 0.5;
  }
  assert.ok(score >= 1.5, 'stark fick ' + score + ' av 2');
});
