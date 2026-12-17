/**
 * Every edit to a circuit document (Phase 3 design §5; ADR-004). Each command is pure:
 * it returns a new document (sharing unchanged parts) or an error, and never throws.
 */
import type { HoleKey } from '../board/keys.ts';
import type { Catalog, PartDef } from '../catalog/index.ts';
import { flippable, rotatable } from '../catalog/define.ts';
import { err, ok, type Result } from '../core/result.ts';
import type {
  CircuitDocument,
  PartId,
  PlacedPart,
  Point,
  Rotation,
  Wire,
  WireColor,
  WireId,
} from './document.ts';
import { holePoint, nextRotation } from './geometry.ts';
import { nextId, nextLabel } from './labels.ts';
import { clampDome, type Rect } from './layout.ts';
import { tidyRoutes } from './route.ts';
import { occupancy } from './occupancy.ts';
import {
  defaultBody,
  footprintAt,
  legMoved,
  moved,
  placeAt,
  legsAt,
  rotated,
  type Placement,
} from './placement.ts';

export type EditError =
  | { code: 'unknown-part'; detail: string }
  | { code: 'not-found'; detail: string }
  | { code: 'invalid-placement'; detail: string }
  | { code: 'span'; detail: string }
  | { code: 'same-hole'; detail: string }
  | { code: 'occupied'; detail: string }
  | { code: 'not-rotatable'; detail: string }
  | { code: 'not-flippable'; detail: string }
  | { code: 'not-bendable'; detail: string };

export type EditResult = Result<CircuitDocument, EditError>;

const withPart = (doc: CircuitDocument, part: PlacedPart): CircuitDocument => ({
  ...doc,
  parts: { ...doc.parts, [part.id]: part },
});
/** The wire with its bends changed by hand, so no longer routed (REQ-LAY-007). */
const handBent = (w: Wire, bendPoints: Point[]): Wire => {
  const out: Wire = { ...w, bendPoints };
  delete out.routed;
  return out;
};

const withWire = (doc: CircuitDocument, wire: Wire): CircuitDocument => ({
  ...doc,
  wires: { ...doc.wires, [wire.id]: wire },
});

function partAndDef(
  doc: CircuitDocument,
  catalog: Catalog,
  partId: PartId,
): Result<{ part: PlacedPart; def: PartDef }, EditError> {
  const part = doc.parts[partId];
  if (!part) return err({ code: 'not-found', detail: `No part ${partId}` });
  const entry = catalog.variant(part.defId);
  if (!entry.ok) return err({ code: 'unknown-part', detail: part.defId });
  return ok({ part, def: entry.value.def });
}

/**
 * A part id never used by this document or reserved (damaged parts keep their ids, so a
 * new part must not take one: Phase 4 design §9).
 */
const newPartId = (doc: CircuitDocument, reserved: Iterable<PartId>): PartId =>
  nextId([...Object.keys(doc.parts), ...reserved], 'p');

/** Replace a damaged part: same kind, label and holes under a new id (REQ-FAIL-015; ADR-010). */
export function replacePart(
  doc: CircuitDocument,
  partId: PartId,
  reserved: Iterable<PartId> = [],
): Result<{ doc: CircuitDocument; partId: PartId }, EditError> {
  const old = doc.parts[partId];
  if (!old) return err({ code: 'not-found', detail: `No part ${partId}` });
  const id = newPartId(doc, [partId, ...reserved]);
  const parts = { ...doc.parts };
  delete parts[partId];
  parts[id] = { ...old, id };
  return ok({ doc: { ...doc, parts }, partId: id });
}

const placementError = (what: string): EditError => ({
  code: 'invalid-placement',
  detail: `Can't ${what} here: a leg would be off the board or in a used hole`,
});

export function placePart(
  doc: CircuitDocument,
  catalog: Catalog,
  defId: string,
  anchor: Point,
  rotation: Rotation = 0,
  reserved: Iterable<PartId> = [],
): Result<{ doc: CircuitDocument; partId: PartId }, EditError> {
  const entry = catalog.variant(defId);
  if (!entry.ok) return err({ code: 'unknown-part', detail: defId });
  const def = entry.value.def;
  const p = placeAt(doc, def, anchor, rotation);
  if (!p.valid) return err(placementError('place it'));
  const id = newPartId(doc, reserved);
  const part: PlacedPart = {
    id,
    defId,
    label: nextLabel(doc, def.labelPrefix),
    rotation,
    pinHoles: p.pinHoles,
  };
  if (def.flexibleLeads) part.body = defaultBody(footprintAt(def, anchor, rotation));
  return ok({ doc: withPart(doc, part), partId: id });
}

/** Places a two-leg part by its legs, the second in any direction (REQ-INT-004). */
export function placePartLegs(
  doc: CircuitDocument,
  catalog: Catalog,
  defId: string,
  first: Point,
  second: Point,
  reserved: Iterable<PartId> = [],
): Result<{ doc: CircuitDocument; partId: PartId }, EditError> {
  const entry = catalog.variant(defId);
  if (!entry.ok) return err({ code: 'unknown-part', detail: defId });
  const def = entry.value.def;
  const p = legsAt(doc, def, first, second);
  if (!p.valid) {
    const holesOk = Object.values(p.pinHoles).every((h) => h !== null);
    return err(
      holesOk && def.pins.length === 2 && !p.span
        ? { code: 'span', detail: `Its legs reach at most ${def.maxSpan ?? 0} holes apart` }
        : placementError('place it'),
    );
  }
  const id = newPartId(doc, reserved);
  const part: PlacedPart = {
    id,
    defId,
    label: nextLabel(doc, def.labelPrefix),
    rotation: p.rotation,
    pinHoles: p.pinHoles,
  };
  if (def.flexibleLeads) part.body = defaultBody(p.points);
  return ok({ doc: withPart(doc, part), partId: id });
}

function applyPlacement(
  doc: CircuitDocument,
  part: PlacedPart,
  p: Placement,
  extra: Partial<PlacedPart>,
  what: string,
): EditResult {
  if (!p.valid) return err(placementError(what));
  return ok(withPart(doc, { ...part, ...extra, pinHoles: p.pinHoles }));
}

export function movePart(
  doc: CircuitDocument,
  catalog: Catalog,
  partId: PartId,
  delta: { dx: number; dy: number },
): EditResult {
  const r = partAndDef(doc, catalog, partId);
  if (!r.ok) return r;
  const { part } = r.value;
  const dx = Math.round(delta.dx);
  const dy = Math.round(delta.dy);
  const body = part.body ? { body: { x: part.body.x + dx, y: part.body.y + dy } } : {};
  return applyPlacement(doc, part, moved(doc, part, { dx, dy }), body, 'move it');
}

export function rotatePart(doc: CircuitDocument, catalog: Catalog, partId: PartId): EditResult {
  const r = partAndDef(doc, catalog, partId);
  if (!r.ok) return r;
  const { part, def } = r.value;
  if (!rotatable(def))
    return err({ code: 'not-rotatable', detail: 'Drag a leg to move it instead' });
  return applyPlacement(
    doc,
    part,
    rotated(doc, part, def),
    { rotation: nextRotation(part.rotation) },
    'rotate it',
  );
}

/** Swaps the legs of a polarized two-leg part (REQ-INT-020). Always fits: same two holes. */
export function flipPart(doc: CircuitDocument, catalog: Catalog, partId: PartId): EditResult {
  const r = partAndDef(doc, catalog, partId);
  if (!r.ok) return r;
  const { part, def } = r.value;
  const [p1, p2] = def.pins;
  if (!flippable(def) || !p1 || !p2)
    return err({ code: 'not-flippable', detail: `A ${def.name.toLowerCase()} can't be flipped` });
  const pinHoles = { [p1.id]: part.pinHoles[p2.id] ?? null, [p2.id]: part.pinHoles[p1.id] ?? null };
  const flipped: PlacedPart = {
    ...part,
    pinHoles,
    rotation: nextRotation(nextRotation(part.rotation)),
  };
  // Swapping the legs turns the body's side round; negate it so it stays put (REQ-LAY-006).
  return ok(withPart(doc, def.sidedBody ? sided(flipped, part.bodySide === -1 ? 1 : -1) : flipped));
}

/**
 * Bends a one-sided body (LED dome) to `point`, within its legs' reach and on the board; the legs
 * stay in their holes (design §5 Bending the body; REQ-LAY-006).
 */
export function bendBody(
  doc: CircuitDocument,
  catalog: Catalog,
  partId: PartId,
  point: Point,
): EditResult {
  const r = partAndDef(doc, catalog, partId);
  if (!r.ok) return r;
  const { part, def } = r.value;
  if (!def.sidedBody)
    return err({ code: 'not-bendable', detail: `A ${def.name.toLowerCase()} has no body to bend` });
  const pts = Object.values(part.pinHoles).flatMap((k) => {
    const p = k ? holePoint(k) : null;
    return p ? [p] : [];
  });
  if (pts.length === 0) return err({ code: 'not-bendable', detail: 'Its legs are not in holes' });
  const mid = {
    x: pts.reduce((s, p) => s + p.x, 0) / pts.length,
    y: pts.reduce((s, p) => s + p.y, 0) / pts.length,
  };
  return ok(withPart(doc, { ...part, body: clampDome(point, mid) }));
}

/** Sets a one-sided body's side, e.g. when it is first placed (REQ-LAY-006). */
export function setBodySide(doc: CircuitDocument, partId: PartId, side: 1 | -1): EditResult {
  const part = doc.parts[partId];
  if (!part) return err({ code: 'not-found', detail: `No part ${partId}` });
  return ok(withPart(doc, sided(part, side)));
}

/** The part with its body on `side`; the default side (1) is stored as no field at all. */
function sided(part: PlacedPart, side: 1 | -1): PlacedPart {
  const out: PlacedPart = { ...part, bodySide: side };
  if (side === 1) delete out.bodySide;
  return out;
}

export function moveLeg(
  doc: CircuitDocument,
  catalog: Catalog,
  partId: PartId,
  pinId: string,
  point: Point,
): EditResult {
  const r = partAndDef(doc, catalog, partId);
  if (!r.ok) return r;
  const { part, def } = r.value;
  if (!(pinId in part.pinHoles)) return err({ code: 'not-found', detail: `No pin ${pinId}` });
  const p = legMoved(doc, part, def, pinId, point);
  if (!p.valid) {
    const hole = p.pinHoles[pinId];
    const busy = hole != null && occupancy(doc, { partId, pinId }).has(hole);
    return err(
      busy || hole == null || def.flexibleLeads
        ? placementError('put the leg')
        : { code: 'span', detail: `That leg can reach at most ${def.maxSpan ?? 0} holes` },
    );
  }
  return ok(withPart(doc, { ...part, pinHoles: p.pinHoles }));
}

export function moveBody(doc: CircuitDocument, partId: PartId, point: Point): EditResult {
  const part = doc.parts[partId];
  if (!part) return err({ code: 'not-found', detail: `No part ${partId}` });
  return ok(withPart(doc, { ...part, body: { x: point.x, y: point.y } }));
}

export function setVariant(
  doc: CircuitDocument,
  catalog: Catalog,
  partId: PartId,
  defId: string,
): EditResult {
  const r = partAndDef(doc, catalog, partId);
  if (!r.ok) return r;
  const next = catalog.variant(defId);
  if (!next.ok || next.value.def.kind !== r.value.def.kind)
    return err({ code: 'unknown-part', detail: defId });
  return ok(withPart(doc, { ...r.value.part, defId }));
}

export function deleteItem(doc: CircuitDocument, id: PartId | WireId): EditResult {
  if (doc.parts[id]) {
    const parts = { ...doc.parts };
    delete parts[id];
    return ok({ ...doc, parts });
  }
  if (doc.wires[id]) {
    const wires = { ...doc.wires };
    delete wires[id];
    return ok({ ...doc, wires });
  }
  return err({ code: 'not-found', detail: `Nothing called ${id}` });
}

/** REQ-INT-013: red from a + rail, black from a − rail, else the palette color. */
export function defaultWireColor(from: HoleKey, to: HoleKey, palette: WireColor): WireColor {
  const rail = (h: HoleKey) => /^(top|bottom)([+-]):/.exec(h)?.[2];
  const signs = [rail(from), rail(to)];
  if (signs.includes('+')) return 'red';
  if (signs.includes('-')) return 'black';
  return palette;
}

function wireEndCheck(
  doc: CircuitDocument,
  a: HoleKey,
  b: HoleKey,
  except: { wireId?: string; end?: 'from' | 'to' } = {},
): EditError | null {
  if (a === b) return { code: 'same-hole', detail: 'A wire needs two different holes' };
  const occ = occupancy(doc, except);
  if (occ.has(a) || occ.has(b)) return { code: 'occupied', detail: 'That hole is already used' };
  return null;
}

export function addWire(
  doc: CircuitDocument,
  from: HoleKey,
  to: HoleKey,
  color: WireColor,
  /** The router's bends; given, the wire is marked routed (REQ-LAY-007). */
  route?: readonly Point[],
): Result<{ doc: CircuitDocument; wireId: WireId }, EditError> {
  const e = wireEndCheck(doc, from, to);
  if (e) return err(e);
  const id = nextId(Object.keys(doc.wires), 'w');
  const wire: Wire = route
    ? { id, from, to, color, bendPoints: route.map((p) => ({ ...p })), routed: true }
    : { id, from, to, color, bendPoints: [] };
  return ok({ doc: withWire(doc, wire), wireId: id });
}

/**
 * Re-routes every wire not in `skip` (design §5 Tidy; REQ-LAY-008). Only bends change, so the
 * circuit is the same; a wire with no route is drawn straight.
 */
export function tidyWires(
  doc: CircuitDocument,
  bodies: readonly Rect[],
  skip: ReadonlySet<WireId> = new Set(),
): EditResult {
  const routes = tidyRoutes(doc, bodies, skip);
  const wires = { ...doc.wires };
  for (const [id, bends] of Object.entries(routes)) {
    const w = wires[id];
    if (!w) continue;
    wires[id] = bends ? { ...w, bendPoints: bends, routed: true } : handBent(w, []);
  }
  return ok({ ...doc, wires });
}

export function moveWireEnd(
  doc: CircuitDocument,
  wireId: WireId,
  end: 'from' | 'to',
  hole: HoleKey,
): EditResult {
  const w = doc.wires[wireId];
  if (!w) return err({ code: 'not-found', detail: `No wire ${wireId}` });
  const other = end === 'from' ? w.to : w.from;
  if (hole === other) return err({ code: 'same-hole', detail: 'A wire needs two different holes' });
  if (occupancy(doc, { wireId, end }).has(hole))
    return err({ code: 'occupied', detail: 'That hole is already used' });
  return ok(withWire(doc, { ...w, [end]: hole }));
}

export function setWireColor(doc: CircuitDocument, wireId: WireId, color: WireColor): EditResult {
  const w = doc.wires[wireId];
  if (!w) return err({ code: 'not-found', detail: `No wire ${wireId}` });
  return ok(withWire(doc, { ...w, color }));
}

export function addBend(
  doc: CircuitDocument,
  wireId: WireId,
  index: number,
  point: Point,
): EditResult {
  const w = doc.wires[wireId];
  if (!w) return err({ code: 'not-found', detail: `No wire ${wireId}` });
  const i = Math.max(0, Math.min(index, w.bendPoints.length));
  const bendPoints = [...w.bendPoints.slice(0, i), { ...point }, ...w.bendPoints.slice(i)];
  return ok(withWire(doc, handBent(w, bendPoints)));
}

export function moveBend(
  doc: CircuitDocument,
  wireId: WireId,
  index: number,
  point: Point,
): EditResult {
  const w = doc.wires[wireId];
  if (!w || index < 0 || index >= w.bendPoints.length)
    return err({ code: 'not-found', detail: 'No such bend' });
  return ok(
    withWire(
      doc,
      handBent(
        w,
        w.bendPoints.map((p, i) => (i === index ? { ...point } : p)),
      ),
    ),
  );
}

export function removeBend(doc: CircuitDocument, wireId: WireId, index: number): EditResult {
  const w = doc.wires[wireId];
  if (!w || index < 0 || index >= w.bendPoints.length)
    return err({ code: 'not-found', detail: 'No such bend' });
  return ok(
    withWire(
      doc,
      handBent(
        w,
        w.bendPoints.filter((_, i) => i !== index),
      ),
    ),
  );
}
