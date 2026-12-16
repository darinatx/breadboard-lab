/** Holes joined by the board and by wires, for highlighting (REQ-INT-016). Pure. */
import type { Board } from '../board/board.ts';
import type { HoleKey } from '../board/keys.ts';
import type { CircuitDocument } from './document.ts';

export function connectedHoles(board: Board, doc: CircuitDocument, hole: HoleKey): HoleKey[] {
  const start = board.boardNetOf(hole);
  if (!start.ok) return [];
  // Graph of board nets joined by wires; breadth-first from the hole's net.
  const adj = new Map<string, string[]>();
  for (const w of Object.values(doc.wires)) {
    const a = board.boardNetOf(w.from);
    const b = board.boardNetOf(w.to);
    if (!a.ok || !b.ok) continue;
    adj.set(a.value, [...(adj.get(a.value) ?? []), b.value]);
    adj.set(b.value, [...(adj.get(b.value) ?? []), a.value]);
  }
  const seen = new Set([start.value]);
  const queue = [start.value];
  while (queue.length > 0) {
    const n = queue.shift() as string;
    for (const m of adj.get(n) ?? []) {
      if (!seen.has(m)) {
        seen.add(m);
        queue.push(m);
      }
    }
  }
  const out: HoleKey[] = [];
  for (const net of seen) {
    const holes = board.holesInBoardNet(net);
    if (holes.ok) out.push(...holes.value);
  }
  return out;
}
