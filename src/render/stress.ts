/** Stress outline around an overloaded part (REQ-FAIL-017; Phase 4 design §10). Pure. */
import type { Point } from '../circuit/document.ts';

export interface StressMark {
  x: number;
  y: number;
  width: number;
  height: number;
  level: 'amber' | 'red';
}

/** Padding around the part's pins and body, board units. */
const PAD = 1;

/** The outline for a part with these points, or null when it isn't overloaded. */
export function stressMark(
  points: readonly Point[],
  state: { load: number; heat: number },
): StressMark | null {
  if (!(state.load > 1) || points.length === 0) return null;
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const x = Math.min(...xs) - PAD;
  const y = Math.min(...ys) - PAD;
  return {
    x,
    y,
    width: Math.max(...xs) + PAD - x,
    height: Math.max(...ys) + PAD - y,
    level: state.heat >= 0.5 ? 'red' : 'amber',
  };
}
