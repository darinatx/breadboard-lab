/**
 * Several items at once (Phase 6 design §3, §5.5–5.8; REQ-INT-021…023, REQ-SBX-003): the
 * selection set, area selection, and the group commands — move, delete, copy, paste and repair
 * all. Pure.
 */
import type { HoleKey } from '../board/keys.ts';
import type { Catalog } from '../catalog/index.ts';
import { err, ok, type Result } from '../core/result.ts';
import { replacePart, type EditError } from './commands.ts';
import type {
  CircuitDocument,
  InputValue,
  PartId,
  PlacedPart,
  Point,
  Wire,
  WireId,
} from './document.ts';
import { holePoint, snapHole } from './geometry.ts';
import { nextId, nextLabel } from './labels.ts';
import { segmentMeetsRect, type Rect } from './layout.ts';
import { occupancy } from './occupancy.ts';

export type WireEndRef = `${WireId}:${'from' | 'to'}`;

export interface SelectionSet {
  parts: ReadonlySet<PartId>;
  /** Whole wires. */
  wires: ReadonlySet<WireId>;
  /** One end of a wire, picked by an area (REQ-INT-021, 022). */
  ends: ReadonlySet<WireEndRef>;
}

export type ItemRef = { kind: 'part' | 'wire'; id: string };

export const emptySet = (): SelectionSet => ({
  parts: new Set(),
  wires: new Set(),
  ends: new Set(),
});
export const setSize = (s: SelectionSet) => s.parts.size + s.wires.size + s.ends.size;
export const endRef = (wireId: WireId, end: 'from' | 'to'): WireEndRef => `${wireId}:${end}`;

export function setOf(items: readonly ItemRef[]): SelectionSet {
  return {
    parts: new Set(items.filter((i) => i.kind === 'part').map((i) => i.id)),
    wires: new Set(items.filter((i) => i.kind === 'wire').map((i) => i.id)),
    ends: new Set(),
  };
}

/** Adds the item, or takes it out if it's in (Shift/Cmd-click, a tap in Select mode). */
export function toggled(s: SelectionSet, item: ItemRef): SelectionSet {
  const parts = new Set(s.parts);
  const wires = new Set(s.wires);
  const ends = new Set(s.ends);
  if (item.kind === 'part') {
    if (!parts.delete(item.id)) parts.add(item.id);
  } else {
    const had = wires.delete(item.id);
    ends.delete(endRef(item.id, 'from'));
    ends.delete(endRef(item.id, 'to'));
    if (!had) wires.add(item.id);
  }
  return { parts, wires, ends };
}

export function union(a: SelectionSet, b: SelectionSet): SelectionSet {
  const wires = new Set([...a.wires, ...b.wires]);
  const ends = new Set([...a.ends, ...b.ends].filter((e) => !wires.has(e.split(':')[0] ?? '')));
  return { parts: new Set([...a.parts, ...b.parts]), wires, ends };
}

/** The set without items the document no longer has. */
export function pruned(s: SelectionSet, doc: CircuitDocument): SelectionSet {
  return {
    parts: new Set([...s.parts].filter((id) => doc.parts[id])),
    wires: new Set([...s.wires].filter((id) => doc.wires[id])),
    ends: new Set([...s.ends].filter((e) => doc.wires[e.split(':')[0] ?? ''])),
  };
}

// ── Areas (design §5.5) ─────────────────────────────────────────────────

export function pointInPolygon(p: Point, poly: readonly Point[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i] as Point;
    const b = poly[j] as Point;
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x)
      inside = !inside;
  }
  return inside;
}

function rectMeetsPolygon(r: Rect, poly: readonly Point[]): boolean {
  const corners = [
    { x: r.x, y: r.y },
    { x: r.x + r.w, y: r.y },
    { x: r.x + r.w, y: r.y + r.h },
    { x: r.x, y: r.y + r.h },
  ];
  if (corners.some((c) => pointInPolygon(c, poly))) return true;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i] as Point;
    const b = poly[(i + 1) % poly.length] as Point;
    if (segmentMeetsRect(a, b, r)) return true;
  }
  return false;
}

/**
 * What an area (a rectangle is four points) selects: parts whose body it meets or with a leg end
 * inside; wires with both ends inside, whole; wires with one end inside, that end (REQ-INT-021).
 */
export function itemsInArea(
  doc: CircuitDocument,
  area: readonly Point[],
  bodies: ReadonlyMap<PartId, readonly Rect[]>,
): SelectionSet {
  const out = { parts: new Set<PartId>(), wires: new Set<WireId>(), ends: new Set<WireEndRef>() };
  if (area.length < 3) return out;
  const inside = (h: HoleKey | null) => {
    const p = h === null ? null : holePoint(h);
    return p !== null && pointInPolygon(p, area);
  };
  for (const p of Object.values(doc.parts)) {
    const legIn = Object.values(p.pinHoles).some(inside);
    const bodyIn = (bodies.get(p.id) ?? []).some((r) => rectMeetsPolygon(r, area));
    if (legIn || bodyIn) out.parts.add(p.id);
  }
  for (const w of Object.values(doc.wires)) {
    const a = inside(w.from);
    const b = inside(w.to);
    if (a && b) out.wires.add(w.id);
    else if (a) out.ends.add(endRef(w.id, 'from'));
    else if (b) out.ends.add(endRef(w.id, 'to'));
  }
  return out;
}

// ── Group commands ──────────────────────────────────────────────────────

const doesntFit: EditError = { code: 'occupied', detail: "Doesn't fit there" };

const shifted = (h: HoleKey, dx: number, dy: number): HoleKey | null => {
  const p = holePoint(h);
  return p ? snapHole({ x: p.x + dx, y: p.y + dy }, 0.01) : null;
};
const shiftPoint = (p: Point, dx: number, dy: number): Point => ({ x: p.x + dx, y: p.y + dy });

/**
 * Moves the set by whole holes (design §5.6; REQ-INT-022). Every moving leg and wire end must
 * land on a hole that is free or freed by the same move. A routed wire with one moving end is
 * re-routed by `reroute` (REQ-LAY-007); null keeps it straight.
 */
export function moveItems(
  doc: CircuitDocument,
  set: SelectionSet,
  dx: number,
  dy: number,
  reroute: (doc: CircuitDocument, wireId: WireId) => Point[] | null = () => null,
): Result<CircuitDocument, EditError> {
  if (dx === 0 && dy === 0) return ok(doc);
  const moving = new Set<HoleKey>();
  const parts = { ...doc.parts };
  const wires = { ...doc.wires };
  const targets: HoleKey[] = [];
  const move = (h: HoleKey): HoleKey | null => {
    const to = shifted(h, dx, dy);
    if (to) {
      moving.add(h);
      targets.push(to);
    }
    return to;
  };
  for (const id of set.parts) {
    const p = doc.parts[id];
    if (!p) continue;
    const pinHoles: Record<string, HoleKey | null> = {};
    for (const [pin, h] of Object.entries(p.pinHoles)) {
      if (h === null) pinHoles[pin] = null;
      else {
        const to = move(h);
        if (!to) return err(doesntFit);
        pinHoles[pin] = to;
      }
    }
    const next: PlacedPart = { ...p, pinHoles };
    if (p.body) next.body = shiftPoint(p.body, dx, dy);
    parts[id] = next;
  }
  const stretched: WireId[] = [];
  for (const w of Object.values(doc.wires)) {
    const whole = set.wires.has(w.id);
    const from = whole || set.ends.has(endRef(w.id, 'from'));
    const to = whole || set.ends.has(endRef(w.id, 'to'));
    if (!from && !to) continue;
    const next: Wire = { ...w };
    if (from) {
      const h = move(w.from);
      if (!h) return err(doesntFit);
      next.from = h;
    }
    if (to) {
      const h = move(w.to);
      if (!h) return err(doesntFit);
      next.to = h;
    }
    if (whole) next.bendPoints = w.bendPoints.map((b) => shiftPoint(b, dx, dy));
    else if (w.routed) stretched.push(w.id);
    wires[w.id] = next;
  }
  const staying = new Set([...occupancy(doc).keys()].filter((h) => !moving.has(h)));
  if (new Set(targets).size !== targets.length || targets.some((h) => staying.has(h)))
    return err(doesntFit);
  let out: CircuitDocument = { ...doc, parts, wires };
  for (const id of stretched) {
    const w = out.wires[id] as Wire;
    const bends = reroute(out, id);
    const next: Wire = { ...w, bendPoints: bends ?? [] };
    if (!bends) delete next.routed;
    out = { ...out, wires: { ...out.wires, [id]: next } };
  }
  return ok(out);
}

/** Deletes the selected parts and whole wires; single ends stay (REQ-INT-022). */
export function deleteItems(doc: CircuitDocument, set: SelectionSet): CircuitDocument {
  const parts = { ...doc.parts };
  const wires = { ...doc.wires };
  for (const id of set.parts) delete parts[id];
  for (const id of set.wires) delete wires[id];
  return { ...doc, parts, wires };
}

/** What Copy keeps (design §5.7): parts and whole wires, their switch states, and an origin. */
export interface Fragment {
  parts: readonly PlacedPart[];
  wires: readonly Wire[];
  inputs: Readonly<Record<PartId, Readonly<Record<string, InputValue>>>>;
  /** Top-left of every leg and wire end, in board units. */
  origin: Point;
}

export function copyItems(
  doc: CircuitDocument,
  set: SelectionSet,
  inputs: Readonly<Record<PartId, Readonly<Record<string, InputValue>>>> = {},
): Fragment | null {
  const parts = [...set.parts].flatMap((id) => (doc.parts[id] ? [doc.parts[id]] : []));
  const wires = [...set.wires].flatMap((id) => (doc.wires[id] ? [doc.wires[id]] : []));
  const points = [
    ...parts.flatMap((p) => Object.values(p.pinHoles)),
    ...wires.flatMap((w) => [w.from, w.to]),
  ].flatMap((h) => {
    const p = h === null ? null : holePoint(h);
    return p ? [p] : [];
  });
  if (points.length === 0) return null;
  const origin = {
    x: Math.min(...points.map((p) => p.x)),
    y: Math.min(...points.map((p) => p.y)),
  };
  const kept: Record<PartId, Record<string, InputValue>> = {};
  for (const p of parts) if (inputs[p.id]) kept[p.id] = { ...inputs[p.id] };
  return {
    parts: parts.map((p) => JSON.parse(JSON.stringify(p)) as PlacedPart),
    wires: wires.map((w) => JSON.parse(JSON.stringify(w)) as Wire),
    inputs: kept,
    origin,
  };
}

/** The fragment's items moved by (dx, dy), still with their old ids: what the ghost draws. */
export function fragmentAt(f: Fragment, dx: number, dy: number) {
  const parts = f.parts.map((p) => {
    const pinHoles: Record<string, HoleKey | null> = {};
    for (const [pin, h] of Object.entries(p.pinHoles))
      pinHoles[pin] = h === null ? null : shifted(h, dx, dy);
    const out: PlacedPart = { ...p, pinHoles };
    if (p.body) out.body = shiftPoint(p.body, dx, dy);
    return out;
  });
  const wires = f.wires.map((w) => ({
    ...w,
    from: shifted(w.from, dx, dy) ?? w.from,
    to: shifted(w.to, dx, dy) ?? w.to,
    bendPoints: w.bendPoints.map((b) => shiftPoint(b, dx, dy)),
  }));
  const ends = [
    ...f.parts.flatMap((p) => Object.values(p.pinHoles).filter((h) => h !== null)),
    ...f.wires.flatMap((w) => [w.from, w.to]),
  ];
  const fits = ends.every((h) => shifted(h, dx, dy) !== null);
  return { parts, wires, fits };
}

export interface Pasted {
  doc: CircuitDocument;
  /** Fragment part id → new part id. */
  partIds: Record<PartId, PartId>;
  wireIds: WireId[];
}

/**
 * Pastes the fragment moved by whole holes: new ids and labels, values, rotation, body side,
 * bends kept; refused if any end lands off a hole or on a used one (REQ-INT-023).
 */
export function pasteItems(
  doc: CircuitDocument,
  catalog: Catalog,
  f: Fragment,
  dx: number,
  dy: number,
  reserved: Iterable<PartId> = [],
): Result<Pasted, EditError> {
  const at = fragmentAt(f, dx, dy);
  if (!at.fits) return err(doesntFit);
  const used = occupancy(doc);
  const ends = [
    ...at.parts.flatMap((p) => Object.values(p.pinHoles).filter((h) => h !== null)),
    ...at.wires.flatMap((w) => [w.from, w.to]),
  ];
  if (new Set(ends).size !== ends.length || ends.some((h) => used.has(h))) return err(doesntFit);
  let out = doc;
  const reservedIds = [...reserved];
  const partIds: Record<PartId, PartId> = {};
  for (const p of at.parts) {
    const e = catalog.variant(p.defId);
    if (!e.ok) return err({ code: 'unknown-part', detail: p.defId });
    const id = nextId([...Object.keys(out.parts), ...reservedIds], 'p');
    const label = nextLabel(out, e.value.def.labelPrefix);
    partIds[p.id] = id;
    out = { ...out, parts: { ...out.parts, [id]: { ...p, id, label } } };
  }
  const wireIds: WireId[] = [];
  for (const w of at.wires) {
    const id = nextId(Object.keys(out.wires), 'w');
    wireIds.push(id);
    out = { ...out, wires: { ...out.wires, [id]: { ...w, id } } };
  }
  return ok({ doc: out, partIds, wireIds });
}

/** Replaces every listed part in one document (REQ-SBX-003); old id → new id. */
export function replaceParts(
  doc: CircuitDocument,
  ids: readonly PartId[],
  reserved: Iterable<PartId> = [],
): { doc: CircuitDocument; replaced: Record<PartId, PartId> } {
  let out = doc;
  const keep = [...reserved, ...ids];
  const replaced: Record<PartId, PartId> = {};
  for (const id of ids) {
    const r = replacePart(out, id, keep);
    if (!r.ok) continue;
    out = r.value.doc;
    replaced[id] = r.value.partId;
    keep.push(r.value.partId);
  }
  return { doc: out, replaced };
}
