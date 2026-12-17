/** What's under a point, top first, and the repeat-tap cycle (Phase 5b design §5; REQ-LAY-003). */
import type { Catalog } from '../catalog/catalog.ts';
import type { CircuitDocument, Point } from '../circuit/document.ts';
import { holePoint } from '../circuit/geometry.ts';
import { pointInRect } from '../circuit/layout.ts';
import { wirePath, type FocusItem } from './focus.ts';
import { bodyRectsOf } from './layout.ts';

type Item = NonNullable<FocusItem>;

/** How near a leg end or wire a point must be to count as on it, in board units. */
const REACH = 0.35;

function distToSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/** Parts (last placed first), then wires (last drawn first): the board's natural stacking. */
export function itemsAt(doc: CircuitDocument, catalog: Catalog, p: Point): Item[] {
  const rects = bodyRectsOf(doc, catalog);
  const parts = Object.values(doc.parts)
    .filter((part) => {
      const onBody = (rects.get(part.id) ?? []).some((r) => pointInRect(p, r));
      const onLeg = Object.values(part.pinHoles).some((h) => {
        const q = h ? holePoint(h) : null;
        return !!q && Math.hypot(q.x - p.x, q.y - p.y) <= REACH;
      });
      return onBody || onLeg;
    })
    .reverse()
    .map((part): Item => ({ kind: 'part', id: part.id }));
  const wires = Object.keys(doc.wires)
    .filter((id) => {
      const path = wirePath(doc, id);
      return path.some((a, i) => {
        const b = path[i + 1];
        return !!b && distToSegment(p, a, b) <= REACH;
      });
    })
    .reverse()
    .map((id): Item => ({ kind: 'wire', id }));
  return [...parts, ...wires];
}

/** The item after the selected one, wrapping; the top one if nothing in the list is selected. */
export function cyclePick(list: readonly Item[], selected: FocusItem): Item | null {
  const i = selected ? list.findIndex((x) => x.kind === selected.kind && x.id === selected.id) : -1;
  return list[(i + 1) % list.length] ?? null;
}
