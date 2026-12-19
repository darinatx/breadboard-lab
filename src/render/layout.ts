/** Where every part's body sits, in board units (Phase 5b design §4; ADR-014). */
import type { Catalog } from '../catalog/catalog.ts';
import type { CircuitDocument, PartId, PlacedPart, Point } from '../circuit/document.ts';
import type { HoleKey } from '../board/keys.ts';
import { holePoint } from '../circuit/geometry.ts';
import { freeSide, probeLean, rectsMeet, type ProbeId } from '../circuit/layout.ts';
import { occupancy } from '../circuit/occupancy.ts';
import { pinPoints } from '../circuit/placement.ts';
import { BOARD_BOUNDS } from '../board/geometry.ts';
import type { Rect } from './visual.ts';
import type { Rect as Bounds } from './viewport.ts';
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

/** Half the drawn width of a wire, added round a bend counted in the scene (board units). */
const WIRE_PAD = 0.25;
/** Added round a body box for its outline's stroke (0.06 wide), so all that's drawn counts. */
const STROKE_PAD = 0.1;

/**
 * One box per part or wire drawn off the board, for Fit (Phase 7a design §2; REQ-BB-011): a
 * part whose body leaves the board's outline counts with its body boxes and its pins, which
 * covers its leads; a wire with a bend off the board counts with its ends and bends.
 */
export function offBoardExtents(doc: CircuitDocument, catalog: Catalog): Bounds[] {
  const B = BOARD_BOUNDS;
  const out: Bounds[] = [];
  const outside = (r: Bounds) =>
    r.minX < B.minX || r.maxX > B.maxX || r.minY < B.minY || r.maxY > B.maxY;
  const boxOf = (rects: readonly Bounds[], points: readonly Point[]): Bounds => ({
    minX: Math.min(...rects.map((r) => r.minX), ...points.map((p) => p.x)),
    maxX: Math.max(...rects.map((r) => r.maxX), ...points.map((p) => p.x)),
    minY: Math.min(...rects.map((r) => r.minY), ...points.map((p) => p.y)),
    maxY: Math.max(...rects.map((r) => r.maxY), ...points.map((p) => p.y)),
  });
  for (const [id, rects] of bodyRectsOf(doc, catalog)) {
    const bodies = rects.map((r) => ({
      minX: r.x - STROKE_PAD,
      maxX: r.x + r.w + STROKE_PAD,
      minY: r.y - STROKE_PAD,
      maxY: r.y + r.h + STROKE_PAD,
    }));
    const part = doc.parts[id];
    if (!part || !bodies.some(outside)) continue;
    out.push(boxOf(bodies, Object.values(pinPoints(part))));
  }
  for (const w of Object.values(doc.wires)) {
    const bends = w.bendPoints.map((p) => ({
      minX: p.x - WIRE_PAD,
      maxX: p.x + WIRE_PAD,
      minY: p.y - WIRE_PAD,
      maxY: p.y + WIRE_PAD,
    }));
    if (!bends.some(outside)) continue;
    const ends = [holePoint(w.from), holePoint(w.to)].filter((p): p is Point => p !== null);
    out.push(boxOf(bends, ends));
  }
  return out;
}

/** Round a pin, a probe's tip and a marked hole (board units). */
const HOLE_PAD = 0.3;
/** A probe's shaft (as `Probe` draws it) and the farthest corner of its grip from the shaft's end. */
const PROBE_SHAFT = 2.68;
const PROBE_GRIP = Math.hypot(0.45, 1.6);
/** A lesson marker's ring, round its hole. */
const MARK_PAD = 0.6;

/**
 * The circuit an instrument card must not hide, one box each (Phase 7a design §2): every part
 * (its body boxes and pins, so its leads), every wire segment, every placed probe as drawn (tip
 * and grip along its lean) and each marked hole of a lesson step.
 */
export function circuitBoxes(
  doc: CircuitDocument,
  catalog: Catalog,
  probes: readonly (readonly [ProbeId, HoleKey | null])[],
  marks: readonly HoleKey[] = [],
): Bounds[] {
  const out: Bounds[] = [];
  const around = (p: Point, d: number): Bounds => ({
    minX: p.x - d,
    maxX: p.x + d,
    minY: p.y - d,
    maxY: p.y + d,
  });
  const join = (a: Bounds, b: Bounds): Bounds => ({
    minX: Math.min(a.minX, b.minX),
    maxX: Math.max(a.maxX, b.maxX),
    minY: Math.min(a.minY, b.minY),
    maxY: Math.max(a.maxY, b.maxY),
  });
  const bodies = bodyRectsOf(doc, catalog);
  for (const part of Object.values(doc.parts)) {
    const boxes = [
      ...(bodies.get(part.id) ?? []).map((r) => ({
        minX: r.x - STROKE_PAD,
        maxX: r.x + r.w + STROKE_PAD,
        minY: r.y - STROKE_PAD,
        maxY: r.y + r.h + STROKE_PAD,
      })),
      ...Object.values(pinPoints(part)).map((p) => around(p, HOLE_PAD)),
    ];
    if (boxes.length > 0) out.push(boxes.reduce(join));
  }
  for (const w of Object.values(doc.wires)) {
    const from = holePoint(w.from);
    const to = holePoint(w.to);
    if (!from || !to) continue;
    const points = [from, ...w.bendPoints, to];
    for (let i = 1; i < points.length; i++)
      out.push(join(around(points[i - 1]!, WIRE_PAD), around(points[i]!, WIRE_PAD)));
  }
  const flat = [...bodies.values()].flat();
  for (const [probe, hole] of probes) {
    const at = hole === null ? null : holePoint(hole);
    if (!at) continue;
    const lean = probeLean(at, flat, probe);
    const grip = { x: at.x + lean.x * PROBE_SHAFT, y: at.y + lean.y * PROBE_SHAFT };
    out.push(join(around(at, HOLE_PAD), around(grip, PROBE_GRIP)));
  }
  for (const hole of marks) {
    const at = holePoint(hole);
    if (at) out.push(around(at, MARK_PAD));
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
