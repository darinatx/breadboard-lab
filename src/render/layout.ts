/** Where every part's body sits, in board units (Phase 5b design §4; ADR-014). */
import type { Catalog } from '../catalog/catalog.ts';
import type { CircuitDocument, PartId, PlacedPart, Point } from '../circuit/document.ts';
import { holePoint } from '../circuit/geometry.ts';
import { freeSide, rectsMeet } from '../circuit/layout.ts';
import { occupancy } from '../circuit/occupancy.ts';
import { pinPoints } from '../circuit/placement.ts';
import type { Rect } from './visual.ts';
import { visualFor } from './visualRegistry.ts';

/** Each placed part's body boxes, from its kind's `bodyRects` (REQ-LAY-001). */
export function bodyRectsOf(doc: CircuitDocument, catalog: Catalog): Map<PartId, Rect[]> {
  const out = new Map<PartId, Rect[]>();
  for (const part of Object.values(doc.parts)) {
    const entry = catalog.variant(part.defId);
    if (!entry.ok) continue;
    const visual = visualFor(entry.value.def.kind);
    out.set(part.id, visual ? visual.bodyRects(pinPoints(part), part) : []);
  }
  return out;
}

/** Where a part's one-sided body (LED dome) is drawn now, bent or not (REQ-LAY-006). */
export function domeAt(part: PlacedPart, catalog: Catalog): Point | null {
  const entry = catalog.variant(part.defId);
  if (!entry.ok || !entry.value.def.sidedBody) return null;
  return visualFor(entry.value.def.kind)?.bodyAt?.(pinPoints(part), part) ?? null;
}

/**
 * The side of its legs a one-sided body (LED) has more room on, if it sat at `points`
 * (design §5 Body side; REQ-LAY-006).
 */
export function sideWithRoom(
  doc: CircuitDocument,
  catalog: Catalog,
  defId: string,
  points: Readonly<Record<string, Point>>,
): 1 | -1 | undefined {
  const entry = catalog.variant(defId);
  if (!entry.ok || !entry.value.def.sidedBody) return undefined;
  const [p1, p2] = entry.value.def.pins;
  const a = p1 && points[p1.id];
  const b = p2 && points[p2.id];
  if (!a || !b) return undefined;
  const bodies = [...bodyRectsOf(doc, catalog).values()].flat();
  // A side where the body would sit on another body is never the one with room.
  const visual = visualFor(entry.value.def.kind);
  const clear = (side: 1 | -1) => {
    const probe: PlacedPart = {
      id: '__side',
      defId,
      label: '',
      rotation: 0,
      pinHoles: {},
      ...(side === -1 ? { bodySide: -1 as const } : {}),
    };
    const mine = visual?.bodyRects(points, probe) ?? [];
    return !mine.some((m) => bodies.some((r) => rectsMeet(m, r, 0.05)));
  };
  const one = clear(1);
  const other = clear(-1);
  if (one !== other) return one ? 1 : -1;
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const occupied = new Set<string>();
  for (const hole of occupancy(doc).keys()) {
    const p = holePoint(hole);
    if (p) occupied.add(`${p.x},${p.y}`);
  }
  return freeSide(
    { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
    { x: (b.x - a.x) / len, y: (b.y - a.y) / len },
    occupied,
    bodies,
  );
}
