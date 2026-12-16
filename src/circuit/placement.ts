/** Footprint placement, moves, rotations and leg bends (Phase 3 design §4). Pure. */
import { BOARD_BOUNDS } from '../board/geometry.ts';
import type { HoleKey } from '../board/keys.ts';
import type { PartDef, PinOffset } from '../catalog/define.ts';
import type { CircuitDocument, PlacedPart, Point, Rotation } from './document.ts';
import { holePoint, rotateOffset, snapHole } from './geometry.ts';
import { occupancy } from './occupancy.ts';

export interface Placement {
  pinHoles: Record<string, HoleKey | null>;
  valid: boolean;
  /** Where each pin would go, even when invalid (for drawing the ghost). */
  points: Record<string, Point>;
}

function firstPinId(def: PartDef): string {
  return def.pins[0]?.id ?? '';
}

/** Pins of `def` placed with pin 1 at `anchor` (a board point) and rotation `r`. */
export function footprintAt(def: PartDef, anchor: Point, r: Rotation): Record<string, Point> {
  const points: Record<string, Point> = {};
  for (const pin of def.pins) {
    const off = rotateOffset(def.footprint[pin.id] ?? { dx: 0, dy: 0 }, r);
    points[pin.id] = { x: anchor.x + off.dx, y: anchor.y + off.dy };
  }
  return points;
}

/** Snaps every point to a hole and checks the holes are free in `doc` (ignoring `partId`). */
export function resolve(
  doc: CircuitDocument,
  points: Record<string, Point>,
  partId?: string,
): Placement {
  const occ = occupancy(doc, partId === undefined ? {} : { partId });
  const pinHoles: Record<string, HoleKey | null> = {};
  const seen = new Set<HoleKey>();
  let valid = true;
  for (const [pinId, p] of Object.entries(points)) {
    const hole = snapHole(p);
    pinHoles[pinId] = hole;
    if (hole === null || occ.has(hole) || seen.has(hole)) valid = false;
    if (hole !== null) seen.add(hole);
  }
  return { pinHoles, valid, points };
}

export function placeAt(doc: CircuitDocument, def: PartDef, anchor: Point, r: Rotation): Placement {
  return resolve(doc, footprintAt(def, anchor, r));
}

/** Current pin points of a placed part (pins not inserted are left out). */
export function pinPoints(part: PlacedPart): Record<string, Point> {
  const out: Record<string, Point> = {};
  for (const [pinId, hole] of Object.entries(part.pinHoles)) {
    const p = hole === null ? null : holePoint(hole);
    if (p) out[pinId] = p;
  }
  return out;
}

/** The part shifted by a whole-unit delta. */
export function moved(
  doc: CircuitDocument,
  part: PlacedPart,
  delta: { dx: number; dy: number },
): Placement {
  const dx = Math.round(delta.dx);
  const dy = Math.round(delta.dy);
  const pts = pinPoints(part);
  for (const k of Object.keys(pts)) {
    const p = pts[k] as Point;
    pts[k] = { x: p.x + dx, y: p.y + dy };
  }
  return resolve(doc, pts, part.id);
}

/** The part turned 90° clockwise about pin 1. */
export function rotated(doc: CircuitDocument, part: PlacedPart, def: PartDef): Placement {
  const pts = pinPoints(part);
  const origin = pts[firstPinId(def)];
  if (!origin) return { pinHoles: { ...part.pinHoles }, valid: false, points: pts };
  for (const k of Object.keys(pts)) {
    const p = pts[k] as Point;
    const o = rotateOffset({ dx: p.x - origin.x, dy: p.y - origin.y }, 90);
    pts[k] = { x: origin.x + o.dx, y: origin.y + o.dy };
  }
  return resolve(doc, pts, part.id);
}

/** One leg moved to `point`, checked against the part's span (REQ-INT-008). */
export function legMoved(
  doc: CircuitDocument,
  part: PlacedPart,
  def: PartDef,
  pinId: string,
  point: Point,
): Placement {
  const pts = pinPoints(part);
  pts[pinId] = point;
  const occ = occupancy(doc, { partId: part.id, pinId });
  const hole = snapHole(point);
  const pinHoles = { ...part.pinHoles, [pinId]: hole };
  let valid =
    hole !== null &&
    !occ.has(hole) &&
    Object.entries(part.pinHoles).every(([k, h]) => k === pinId || h !== hole);
  if (valid && !def.flexibleLeads) {
    const others = Object.entries(pinPoints({ ...part, pinHoles })).filter(([k]) => k !== pinId);
    const target = hole === null ? null : holePoint(hole);
    const max = def.maxSpan ?? 0;
    if (def.pins.length !== 2 || !target || max <= 0) valid = false;
    for (const [, o] of others) {
      const d = target ? Math.hypot(target.x - o.x, target.y - o.y) : 0;
      if (d < 1 - 1e-9 || d > max + 1e-9) valid = false;
    }
  }
  return { pinHoles, valid, points: pts };
}

/** Quarter turn closest to the turn from `from` to `to` (board coordinates, y down). */
function nearestRotation(from: PinOffset, to: { dx: number; dy: number }): Rotation {
  const turn = Math.atan2(to.dy, to.dx) - Math.atan2(from.dy, from.dx);
  const q = Math.round(turn / (Math.PI / 2));
  return ((((q % 4) + 4) % 4) * 90) as Rotation;
}

/**
 * A two-leg part placed leg by leg (REQ-INT-004): first pin at `first`, second at `second`, in
 * any direction. Valid if both holes are free and distinct and, unless the leads are flexible,
 * between 1 and `maxSpan` apart (the leg-bend rule).
 */
export function legsAt(
  doc: CircuitDocument,
  def: PartDef,
  first: Point,
  second: Point,
): Placement & { rotation: Rotation; span: boolean } {
  const [p1, p2] = def.pins;
  const a = snapHole(first);
  const b = snapHole(second);
  const pa = a === null ? first : (holePoint(a) ?? first);
  const pb = b === null ? second : (holePoint(b) ?? second);
  const points: Record<string, Point> = {};
  const pinHoles: Record<string, HoleKey | null> = {};
  if (p1 && p2) {
    points[p1.id] = pa;
    points[p2.id] = pb;
    pinHoles[p1.id] = a;
    pinHoles[p2.id] = b;
  }
  const occ = occupancy(doc);
  const d = Math.hypot(pb.x - pa.x, pb.y - pa.y);
  const span = !!def.flexibleLeads || (d >= 1 - 1e-9 && d <= (def.maxSpan ?? 0) + 1e-9);
  const valid =
    def.pins.length === 2 &&
    a !== null &&
    b !== null &&
    a !== b &&
    !occ.has(a) &&
    !occ.has(b) &&
    span;
  const off = def.footprint[p2?.id ?? ''] ?? { dx: 1, dy: 0 };
  const rotation = a !== b ? nearestRotation(off, { dx: pb.x - pa.x, dy: pb.y - pa.y }) : 0;
  return { pinHoles, valid, points, rotation, span };
}

/** Default body point for a part with flexible leads: just outside the rails, beside its leads. */
export function defaultBody(points: Record<string, Point>): Point {
  const ps = Object.values(points);
  if (ps.length === 0) return { x: 0, y: -3 };
  const x = ps.reduce((s, p) => s + p.x, 0) / ps.length;
  const minY = Math.min(...ps.map((p) => p.y));
  const maxY = Math.max(...ps.map((p) => p.y));
  return minY < 8.5 ? { x, y: minY - 3 } : { x, y: maxY + 3 };
}

/** How far past the board's edge a body may be dragged, in board units (Phase 3 design §5). */
export const BODY_REACH = 5;

/** A body point kept within reach of the board, so it can't be lost off-screen. */
export function clampBody(p: Point): Point {
  const b = BOARD_BOUNDS;
  const c = (v: number, lo: number, hi: number) =>
    Math.min(Math.max(v, lo - BODY_REACH), hi + BODY_REACH);
  return { x: c(p.x, b.minX, b.maxX), y: c(p.y, b.minY, b.maxY) };
}
