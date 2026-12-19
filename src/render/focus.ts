/** Which items a focused part or wire overlaps, so they fade (Phase 5b design §5; REQ-LAY-002). */
import type { Catalog } from '../catalog/catalog.ts';
import type { CircuitDocument, Point } from '../circuit/document.ts';
import { holePoint } from '../circuit/geometry.ts';
import { bodyRectsOf } from './layout.ts';
import {
  grow,
  PROBE_LENGTH,
  probeLean,
  rectsMeet,
  segmentMeetsRect,
  type ProbeId,
  type Rect,
} from '../circuit/layout.ts';

export type FocusItem = { kind: 'part' | 'wire'; id: string } | null;

/** How close a wire must pass to a body to count as over it, in board units. */
const NEAR = 0.4;

/** A wire's drawn path: its two holes and the bends between them. */
export function wirePath(doc: CircuitDocument, id: string): Point[] {
  const w = doc.wires[id];
  const a = w ? holePoint(w.from) : null;
  const b = w ? holePoint(w.to) : null;
  return w && a && b ? [a, ...w.bendPoints, b] : [];
}

const pathMeets = (path: Point[], rects: Rect[]) =>
  path.some((p, i) => {
    const q = path[i + 1];
    return !!q && rects.some((r) => segmentMeetsRect(p, q, grow(r, NEAR)));
  });

/** The other parts and wires the focused item overlaps. */
export function fadedBy(focus: FocusItem, doc: CircuitDocument, catalog: Catalog): Set<string> {
  const out = new Set<string>();
  if (!focus) return out;
  const rects = bodyRectsOf(doc, catalog);
  if (focus.kind === 'part') {
    const mine = rects.get(focus.id) ?? [];
    for (const [id, rs] of rects)
      if (id !== focus.id && rs.some((r) => mine.some((m) => rectsMeet(r, m)))) out.add(id);
    for (const id of Object.keys(doc.wires)) if (pathMeets(wirePath(doc, id), mine)) out.add(id);
  } else {
    const path = wirePath(doc, focus.id);
    for (const [id, rs] of rects) if (pathMeets(path, rs)) out.add(id);
  }
  return out;
}

/** Part bodies a probe being dragged to `at` passes over, so they fade (REQ-LAY-005). */
export function fadedByProbe(
  at: Point,
  probe: ProbeId,
  doc: CircuitDocument,
  catalog: Catalog,
): Set<string> {
  const d = probeLean(at, [], probe);
  const to = { x: at.x + d.x * PROBE_LENGTH, y: at.y + d.y * PROBE_LENGTH };
  const out = new Set<string>();
  for (const [id, rs] of bodyRectsOf(doc, catalog))
    if (rs.some((r) => segmentMeetsRect(at, to, r))) out.add(id);
  return out;
}
