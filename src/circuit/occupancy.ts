/** Which leg or wire end is in each hole (Phase 3 design §4). Pure. */
import type { HoleKey } from '../board/keys.ts';
import type { CircuitDocument } from './document.ts';

export type Occupant =
  | { kind: 'pin'; partId: string; pinId: string }
  | { kind: 'wire'; wireId: string; end: 'from' | 'to' };

export interface Except {
  partId?: string;
  wireId?: string;
  /** Leave out just this pin (leg bend) or wire end. */
  pinId?: string;
  end?: 'from' | 'to';
}

export function occupancy(doc: CircuitDocument, except: Except = {}): Map<HoleKey, Occupant> {
  const map = new Map<HoleKey, Occupant>();
  for (const p of Object.values(doc.parts)) {
    for (const [pinId, hole] of Object.entries(p.pinHoles)) {
      if (hole === null) continue;
      if (p.id === except.partId && (except.pinId === undefined || except.pinId === pinId))
        continue;
      map.set(hole, { kind: 'pin', partId: p.id, pinId });
    }
  }
  for (const w of Object.values(doc.wires)) {
    for (const end of ['from', 'to'] as const) {
      if (w.id === except.wireId && (except.end === undefined || except.end === end)) continue;
      map.set(w[end], { kind: 'wire', wireId: w.id, end });
    }
  }
  return map;
}
