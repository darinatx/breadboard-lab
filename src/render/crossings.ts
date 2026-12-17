/** Where wires cross, so the upper one can be outlined there (Phase 5b design §5; REQ-LAY-009). */
import type { CircuitDocument, Point, WireId } from '../circuit/document.ts';
import { wirePoints } from '../circuit/route.ts';

export interface Crossing {
  /** The upper wire: the later one in draw order. */
  wireId: WireId;
  at: Point;
  /** Unit direction of the upper wire's segment there. */
  along: Point;
  /** How far the outline runs each way along the upper wire: just past the lower wire's edges. */
  half: number;
}

/** A wire's drawn width (`.wire__line`), and how far the outline runs past the lower one's edge. */
const WIRE_WIDTH = 0.3;
const MARGIN = 0.06;
/** Longest half-outline, for wires crossing at a shallow angle. */
const MAX_HALF = 0.6;

/** Where segments p–q and s–t cross at one interior point of both, if they do. */
function crossPoint(p: Point, q: Point, s: Point, t: Point): Point | null {
  const r = { x: q.x - p.x, y: q.y - p.y };
  const u = { x: t.x - s.x, y: t.y - s.y };
  const den = r.x * u.y - r.y * u.x;
  if (den === 0) return null;
  const a = ((s.x - p.x) * u.y - (s.y - p.y) * u.x) / den;
  const b = ((s.x - p.x) * r.y - (s.y - p.y) * r.x) / den;
  const E = 1e-9;
  if (a <= E || a >= 1 - E || b <= E || b >= 1 - E) return null;
  return { x: p.x + a * r.x, y: p.y + a * r.y };
}

export function crossingsOf(doc: CircuitDocument): Crossing[] {
  const wires = Object.values(doc.wires).map((w) => ({ id: w.id, path: wirePoints(w) }));
  const out: Crossing[] = [];
  wires.forEach((upper, i) => {
    for (let k = 1; k < upper.path.length; k++) {
      const p = upper.path[k - 1] as Point;
      const q = upper.path[k] as Point;
      const len = Math.hypot(q.x - p.x, q.y - p.y) || 1;
      for (const lower of wires.slice(0, i))
        for (let m = 1; m < lower.path.length; m++) {
          const s = lower.path[m - 1] as Point;
          const t = lower.path[m] as Point;
          const at = crossPoint(p, q, s, t);
          if (!at) continue;
          const along = { x: (q.x - p.x) / len, y: (q.y - p.y) / len };
          const lowLen = Math.hypot(t.x - s.x, t.y - s.y) || 1;
          const sin = Math.abs(along.x * (t.y - s.y) - along.y * (t.x - s.x)) / lowLen;
          const half = Math.min(MAX_HALF, (WIRE_WIDTH / 2 + MARGIN) / sin);
          out.push({ wireId: upper.id, at, along, half: Math.round(half * 1e6) / 1e6 });
        }
    }
  });
  return out;
}
