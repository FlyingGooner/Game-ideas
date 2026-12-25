// games/schack/worker.js – datorspelaren i en egen tråd (0.4.0), så att appen inte hackar medan den tänker.
// Meddelanden: { id, moves (uci från start), o (think-val) } → { id, uci, score, depth }.
// { id, analyze: moves, ms } → { id, i, score } per ställning (värdet från vit), sist { id, done: true }.
import { replay, think } from './chess.js';
self.onmessage = (e) => {
  const q = e.data;
  try {
    if (q.analyze) {
      const { pos } = replay([]);
      const list = q.analyze, step = (i) => { const r = think(pos, { time: q.ms, exact: true }); self.postMessage({ id: q.id, i, score: pos.side ? -r.score : r.score }); };
      step(0);
      for (let i = 0; i < list.length; i++) { const m = pos.parse(list[i]); if (!m) break; pos.make(m); if (pos.status()) { const st = pos.status(); self.postMessage({ id: q.id, i: i + 1, score: st.res === '1-0' ? 30000 : st.res === '0-1' ? -30000 : 0 }); } else step(i + 1); }
      self.postMessage({ id: q.id, done: true });
      return;
    }
    const { pos } = replay(q.moves), r = think(pos, q.o);
    self.postMessage({ id: q.id, uci: r.move ? pos.uci(r.move) : '', score: r.score, depth: r.depth });
  } catch (err) { self.postMessage({ id: q.id, error: String((err && err.message) || err) }); }
};
