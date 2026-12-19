/**
 * Editor state: the document history, tools, selection, drag previews, meter probes and
 * panels (Phase 3 design §6). Every document change goes through `circuit/commands.ts`.
 */
import { batch, computed, effect, signal } from '@preact/signals';
import type { HoleKey } from '../board/keys.ts';
import type { Catalog, PartDef } from '../catalog/index.ts';
import { flippable, rotatable } from '../catalog/define.ts';
import {
  addBend,
  addWire,
  setBodySide,
  tidyWires,
  defaultWireColor,
  deleteItem,
  moveBend,
  moveLeg,
  bendBody,
  moveBody,
  movePart,
  moveWireEnd,
  flipPart,
  placePart,
  replacePart,
  placePartLegs,
  removeBend,
  rotatePart,
  setVariant,
  setWireColor,
  type EditError,
} from '../circuit/commands.ts';
import {
  emptyCircuit,
  type CircuitDocument,
  type PlacedPart,
  type Point,
  type Rotation,
  type Wire,
  type WireColor,
} from '../circuit/document.ts';
import { holePoint, nearestHole, nextRotation } from '../circuit/geometry.ts';
import { isMeterProbe, type ProbeId, type Rect, type ScopeProbe } from '../circuit/layout.ts';
import { occupancy } from '../circuit/occupancy.ts';
import { routeInDocument } from '../circuit/route.ts';
import {
  clampBody,
  defaultBody,
  footprintAt,
  legMoved,
  legsAt,
  moved,
  pinPoints,
  placeAt,
} from '../circuit/placement.ts';
import type { Result } from '../core/result.ts';
import {
  copyItems,
  deleteItems,
  emptySet,
  itemsInArea,
  moveItems,
  pasteItems,
  pruned,
  replaceParts,
  setOf,
  setSize,
  toggled,
  union,
  type Fragment,
  type ItemRef,
  type SelectionSet,
} from '../circuit/selection.ts';
import type { InputValue } from '../circuit/document.ts';
import type { MeterConfig, MeterMode } from '../sim/instruments/meter.ts';
import { canRedo, canUndo, commit, createHistory, redo, undo, type History } from './history.ts';

export type Tool =
  | { kind: 'select' }
  | {
      kind: 'placing';
      defId: string;
      rotation: Rotation;
      /** Two-leg parts: the hole of the first leg once it's placed (REQ-INT-004). */
      first: HoleKey | null;
    }
  | { kind: 'wiring'; from: HoleKey | null }
  /** Touch Select mode: drags draw a lasso, taps toggle items (REQ-INT-021). */
  | { kind: 'selecting' }
  /** Placing a copied fragment, moved by whole holes (REQ-INT-023). */
  | { kind: 'pasting'; fragment: Fragment; dx: number; dy: number; keepClipboard?: boolean };

export type Selection = { kind: 'part' | 'wire'; id: string } | null;

export type DragTarget =
  | { kind: 'part'; partId: string }
  | { kind: 'leg'; partId: string; pinId: string }
  /** A one-sided body's bend handle: moves only the body (REQ-LAY-006). */
  | { kind: 'body'; partId: string }
  | { kind: 'wire-end'; wireId: string; end: 'from' | 'to' }
  | { kind: 'bend'; wireId: string; index: number }
  | { kind: 'wire-middle'; wireId: string }
  /** A meter or scope probe (REQ-INS-005, REQ-INS-021). */
  | { kind: 'probe'; probe: ProbeId }
  | { kind: 'new-part'; defId: string }
  | { kind: 'new-wire'; from: HoleKey }
  /** The whole selection set, moved together (REQ-INT-022). */
  | { kind: 'group' }
  /** A paste ghost dragged by touch (REQ-INT-023). */
  | { kind: 'paste' }
  /** An area being drawn: Shift-drag rectangle or Select-mode lasso (REQ-INT-021). */
  | { kind: 'area'; shape: 'box' | 'lasso'; add: boolean };

/** What the board draws instead of the item being dragged. */
export type Ghost =
  | {
      kind: 'part';
      partId: string | null;
      defId: string;
      rotation: Rotation;
      points: Record<string, Point>;
      body?: Point;
      /** A one-sided body's side, as it will be placed (REQ-LAY-006). */
      bodySide?: 1 | -1;
      valid: boolean;
    }
  | {
      kind: 'wire';
      wireId: string;
      from: Point;
      to: Point;
      bendPoints: Point[];
      color: WireColor;
      valid: boolean;
    }
  | { kind: 'rubber'; from: Point; to: Point; valid: boolean }
  | { kind: 'probe'; probe: ProbeId; point: Point; hole: HoleKey | null }
  /** Several items drawn moved: a group drag or a paste (REQ-INT-022, 023). */
  | {
      kind: 'items';
      parts: readonly PlacedPart[];
      wires: readonly Wire[];
      valid: boolean;
      /** Drawn moved by this many board units (where the items can't actually go). */
      offset: Point;
    }
  /** The area being drawn, in board units (REQ-INT-021). */
  | { kind: 'area'; points: Point[] };

export interface Drag {
  target: DragTarget;
  start: Point;
  ghost: Ghost | null;
  /** Hole shown in the magnifier. */
  focus: HoleKey | null;
  /** The edit to commit on drop, or null if the drop isn't valid. */
  edit: (() => Result<CircuitDocument, EditError>) | null;
  /** Probe drops set a probe instead of editing the document. */
  probeDrop?: { probe: ProbeId; hole: HoleKey | null };
  /** After a new part is placed, select it. */
  selectNew?: boolean;
  /** Two-leg parts dragged from the bin: the hole the first leg drops into. */
  firstLeg?: HoleKey | null;
  /** A touch paste drag: the ghost's offset when the drag began. */
  pasteFrom?: { dx: number; dy: number };
}

export interface MeterState {
  mode: MeterMode;
  red: HoleKey | null;
  black: HoleKey | null;
}

export type SheetName = 'bin' | 'inspector' | 'meter' | 'lesson';
export type SheetHeight = 'peek' | 'half' | 'full';

export interface MenuState {
  target: { kind: 'part' | 'wire'; id: string };
  x: number;
  y: number;
  /** Every part and wire under that point, top first (REQ-LAY-003). */
  here?: { kind: 'part' | 'wire'; id: string }[];
}

/** What a lesson lets the player add (Phase 5 design §4; REQ-LES-010). */
export interface Allowance {
  parts: readonly { defId: string; max?: number }[];
  wire: boolean;
}

/** Shown when the player tries to change a lesson's own part (REQ-LES-010). */
export const LOCKED_NOTICE = "Part of the lesson, can't be moved";

export interface EditorOptions {
  /** Ids new parts must not take: damaged parts' ids (Phase 4 design §9). */
  reservedIds?: () => Iterable<string>;
  /** Part and wire ids the player can't edit (REQ-LES-010). */
  locked?: () => ReadonlySet<string>;
  /** null: everything may be added (free build). */
  allowance?: () => Allowance | null;
  /** Called after a successful edit of these kinds; steps lessons wait on them (REQ-LES-022). */
  onAction?: (a: EditAction) => void;
  /** Where part bodies sit, so new wires and Tidy route around them (REQ-LAY-007, 008). */
  bodyRects?: (doc: CircuitDocument) => readonly Rect[];
  /** For a part with a one-sided body about to sit at `points`: the side with room (REQ-LAY-006). */
  bodySideFor?: (
    doc: CircuitDocument,
    defId: string,
    points: Readonly<Record<string, Point>>,
  ) => 1 | -1 | undefined;
  /** Where a part's one-sided body (LED dome) is drawn now, bent or not (REQ-LAY-006). */
  domeAt?: (part: PlacedPart) => Point | null;
  /** Each part's body rects, for area selection (REQ-INT-021). */
  bodyRectsByPart?: (doc: CircuitDocument) => ReadonlyMap<string, readonly Rect[]>;
  /** A scope probe or the ground clip dropped into a hole, or off the board (REQ-INS-021). */
  scopeProbe?: (probe: ScopeProbe, hole: HoleKey | null) => void;
  /** Pasted parts' switch states, under their new ids (REQ-INT-023). */
  onPaste?: (inputs: Record<string, Record<string, InputValue>>) => void;
}

/** Edits a steps lesson can wait for (design §10.4). */
export type EditAction = 'place' | 'flip' | 'delete' | 'undo';

export function createEditor(
  catalog: Catalog,
  initial: CircuitDocument = emptyCircuit(),
  options: EditorOptions = {},
) {
  const reserved = () => options.reservedIds?.() ?? [];
  const did = (a: EditAction) => options.onAction?.(a);
  const isLocked = (id: string): boolean => options.locked?.().has(id) ?? false;
  /** Refuses an edit of a locked id with the notice; true when locked. */
  const refuseLocked = (id: string | undefined): boolean => {
    if (id === undefined || !isLocked(id)) return false;
    say(LOCKED_NOTICE);
    return true;
  };
  const history = signal<History<CircuitDocument>>(createHistory(initial));
  /** Bumped by resetDocument: a different document, not an edit (damage is cleared). */
  const generation = signal(0);
  const doc = computed(() => history.value.present);
  const tool = signal<Tool>({ kind: 'select' });
  const selection = signal<Selection>(null);
  /** Two or more items, or single wire ends (REQ-INT-021); `selection` is then null. */
  const group = signal<SelectionSet | null>(null);
  /** Copied items, kept for the session (REQ-INT-023). */
  const clipboard = signal<Fragment | null>(null);
  const drag = signal<Drag | null>(null);
  /** Ghost while placing with a mouse (no button held). */
  const hoverGhost = signal<Ghost | null>(null);
  /** The part or wire under the mouse, lifted above the rest (REQ-LAY-002). */
  const hoverItem = signal<{ kind: 'part' | 'wire'; id: string } | null>(null);
  const wirePalette = signal<WireColor>('green');
  const meter = signal<MeterState>({ mode: 'off', red: null, black: null });
  const sheet = signal<SheetName | null>(null);
  const sheetHeight = signal<SheetHeight>('half');
  const menu = signal<MenuState | null>(null);
  const notice = signal<{ text: string; id: number } | null>(null);
  let noticeId = 0;

  const meterConfig = computed<MeterConfig>(() => ({ ...meter.value }));
  const undoable = computed(() => canUndo(history.value));
  const redoable = computed(() => canRedo(history.value));

  const defOf = (defId: string): PartDef | null => {
    const e = catalog.variant(defId);
    return e.ok ? e.value.def : null;
  };

  const say = (text: string) => {
    notice.value = { text, id: ++noticeId };
  };

  /** A new wire, routed around everything already on the board (REQ-LAY-007). */
  const addRoutedWire = (d: CircuitDocument, from: HoleKey, to: HoleKey) => {
    const bodies = options.bodyRects?.(d) ?? [];
    const r = routeInDocument(d, from, to, bodies);
    if (!r.ok) say('No tidy route; drawn straight.');
    return addWire(
      d,
      from,
      to,
      defaultWireColor(from, to, wirePalette.value),
      r.ok ? r.bends : undefined,
    );
  };

  /** A routed wire re-routed among everything else, for group moves (REQ-LAY-007). */
  const rerouteIn = (d: CircuitDocument, wireId: string): Point[] | null => {
    const w = d.wires[wireId];
    if (!w) return null;
    const r = routeInDocument(d, w.from, w.to, options.bodyRects?.(d) ?? [], wireId);
    return r.ok ? r.bends : null;
  };

  /** A loaded document with its wires marked `route` routed; others keep their shape (REQ-LAY-011). */
  const routeMarked = (d: CircuitDocument): CircuitDocument => {
    const marked = Object.values(d.wires).filter((w) => w.route);
    if (!marked.length) return d;
    const bodies = options.bodyRects?.(d) ?? [];
    const wires = { ...d.wires };
    for (const w of marked) {
      const r = routeInDocument({ ...d, wires }, w.from, w.to, bodies, w.id);
      const next: Wire = r.ok ? { ...w, bendPoints: r.bends, routed: true } : { ...w };
      delete next.route;
      wires[w.id] = next;
    }
    return { ...d, wires };
  };

  /** Applies a command result: commit on success, notice on failure. */
  const apply = (r: Result<CircuitDocument, EditError>, quiet = false): boolean => {
    if (r.ok) {
      history.value = commit(history.value, r.value);
      return true;
    }
    if (!quiet) say(r.error.detail);
    return false;
  };

  const pointOf = (hole: HoleKey | null): Point | null => (hole === null ? null : holePoint(hole));

  /** The side a one-sided body will take at these points, if not the default (REQ-LAY-006). */
  const sideAt = (defId: string, points: Readonly<Record<string, Point>>): -1 | undefined =>
    defOf(defId)?.sidedBody && options.bodySideFor?.(doc.value, defId, points) === -1
      ? -1
      : undefined;
  /** A placement result with the new part's side applied: one undo step. */
  const withSide = (
    r: Result<{ doc: CircuitDocument; partId: string }, EditError>,
    side: -1 | undefined,
  ): Result<{ doc: CircuitDocument; partId: string }, EditError> => {
    if (!r.ok || side === undefined) return r;
    const s = setBodySide(r.value.doc, r.value.partId, side);
    return s.ok ? { ok: true, value: { doc: s.value, partId: r.value.partId } } : s;
  };

  /** Ghost and edit for a new part anchored at the hole nearest `at`. */
  function newPartGhost(
    defId: string,
    rotation: Rotation,
    at: Point,
  ): Pick<Drag, 'ghost' | 'focus' | 'edit'> {
    const def = defOf(defId);
    if (!def) return { ghost: null, focus: null, edit: null };
    const anchorHole = nearestHole(at);
    const anchor = pointOf(anchorHole) ?? { x: Math.round(at.x), y: Math.round(at.y) };
    const p = placeAt(doc.value, def, anchor, rotation);
    const points = footprintAt(def, anchor, rotation);
    const side = sideAt(defId, points);
    return {
      ghost: {
        kind: 'part',
        partId: null,
        defId,
        rotation,
        points,
        ...(side ? { bodySide: side } : {}),
        valid: p.valid && anchorHole !== null,
      },
      focus: anchorHole,
      edit:
        p.valid && anchorHole !== null
          ? () => {
              const r = withSide(
                placePart(doc.value, catalog, defId, anchor, rotation, reserved()),
                side,
              );
              if (!r.ok) return r;
              selection.value = { kind: 'part', id: r.value.partId };
              return { ok: true, value: r.value.doc };
            }
          : null,
    };
  }

  /** Two-leg parts are placed leg by leg (REQ-INT-004). */
  const legByLeg = (defId: string): boolean => defOf(defId)?.pins.length === 2;

  /** Ghost and edit for a two-leg part stretched from its first leg to the hole nearest `at`. */
  function legsGhost(
    defId: string,
    first: HoleKey,
    rotation: Rotation,
    at: Point,
  ): { ghost: Ghost | null; edit: (() => Result<CircuitDocument, EditError>) | null } {
    const def = defOf(defId);
    const from = pointOf(first);
    if (!def || !from) return { ghost: null, edit: null };
    const hole = nearestHole(at);
    // Back over the first leg: show (and place) the default layout.
    if (hole === first) {
      const g = newPartGhost(defId, rotation, from);
      return { ghost: g.ghost, edit: g.edit };
    }
    const p = legsAt(doc.value, def, from, pointOf(hole) ?? at);
    const side = sideAt(defId, p.points);
    return {
      ghost: {
        kind: 'part',
        partId: null,
        defId,
        rotation: p.rotation,
        points: p.points,
        ...(side ? { bodySide: side } : {}),
        valid: p.valid,
        ...(def.flexibleLeads ? { body: defaultBody(p.points) } : {}),
      },
      edit: () => {
        const r = withSide(
          placePartLegs(doc.value, catalog, defId, from, pointOf(hole) ?? at, reserved()),
          side,
        );
        if (!r.ok) return r;
        selection.value = { kind: 'part', id: r.value.partId };
        return { ok: true, value: r.value.doc };
      },
    };
  }

  function dragUpdate(d: Drag, at: Point): Drag {
    const t = d.target;
    const current = doc.value;
    switch (t.kind) {
      case 'part': {
        const part = current.parts[t.partId];
        const def = part ? defOf(part.defId) : null;
        if (!part || !def) return { ...d, ghost: null, edit: null, focus: null };
        const delta = { dx: Math.round(at.x - d.start.x), dy: Math.round(at.y - d.start.y) };
        if (def.flexibleLeads) {
          // A battery's body moves on its own; its leads stay in their holes (REQ-INT-007).
          const from = part.body ?? defaultBody(pinPoints(part));
          const body = clampBody({ x: from.x + delta.dx, y: from.y + delta.dy });
          const changed = body.x !== from.x || body.y !== from.y;
          return {
            ...d,
            ghost: {
              kind: 'part',
              partId: part.id,
              defId: part.defId,
              rotation: part.rotation,
              points: pinPoints(part),
              valid: true,
              body,
            },
            focus: null,
            edit: changed ? () => moveBody(current, part.id, body) : null,
          };
        }
        const p = moved(current, part, delta);
        const raw = pinPoints(part);
        const points = Object.fromEntries(
          Object.entries(raw).map(([k, v]) => [k, { x: v.x + delta.dx, y: v.y + delta.dy }]),
        );
        const body = part.body
          ? { x: part.body.x + delta.dx, y: part.body.y + delta.dy }
          : undefined;
        const first = def.pins[0]?.id ?? '';
        return {
          ...d,
          ghost: {
            kind: 'part',
            partId: part.id,
            defId: part.defId,
            rotation: part.rotation,
            points,
            valid: p.valid,
            ...(body ? { body } : {}),
          },
          focus: p.pinHoles[first] ?? null,
          edit:
            p.valid && (delta.dx !== 0 || delta.dy !== 0)
              ? () => movePart(current, catalog, part.id, delta)
              : null,
        };
      }
      case 'body': {
        // Only the body moves; the legs stay in their holes (REQ-LAY-006).
        const part = current.parts[t.partId];
        const from = part ? (options.domeAt?.(part) ?? null) : null;
        if (!part || !from) return { ...d, ghost: null, edit: null, focus: null };
        const r = bendBody(current, catalog, part.id, {
          x: from.x + at.x - d.start.x,
          y: from.y + at.y - d.start.y,
        });
        const body = r.ok ? r.value.parts[part.id]?.body : undefined;
        if (!r.ok || !body) return { ...d, ghost: null, edit: null, focus: null };
        const changed = body.x !== from.x || body.y !== from.y;
        return {
          ...d,
          ghost: {
            kind: 'part',
            partId: part.id,
            defId: part.defId,
            rotation: part.rotation,
            points: pinPoints(part),
            valid: true,
            body,
          },
          focus: null,
          edit: changed ? () => r : null,
        };
      }
      case 'leg': {
        const part = current.parts[t.partId];
        const def = part ? defOf(part.defId) : null;
        if (!part || !def) return { ...d, ghost: null, edit: null, focus: null };
        const hole = nearestHole(at);
        const target = pointOf(hole) ?? at;
        const p = legMoved(current, part, def, t.pinId, target);
        const points = { ...pinPoints(part), [t.pinId]: target };
        return {
          ...d,
          ghost: {
            kind: 'part',
            partId: part.id,
            defId: part.defId,
            rotation: part.rotation,
            points,
            valid: p.valid,
            ...(part.body ? { body: part.body } : {}),
          },
          focus: hole,
          edit:
            p.valid && hole !== part.pinHoles[t.pinId]
              ? () => moveLeg(current, catalog, part.id, t.pinId, target)
              : null,
        };
      }
      case 'wire-end': {
        const w = current.wires[t.wireId];
        if (!w) return { ...d, ghost: null, edit: null, focus: null };
        const hole = nearestHole(at);
        const other = t.end === 'from' ? w.to : w.from;
        const valid =
          hole !== null &&
          hole !== other &&
          !occupancy(current, { wireId: w.id, end: t.end }).has(hole);
        const p = pointOf(hole) ?? at;
        const fromP = t.end === 'from' ? p : (pointOf(w.from) ?? at);
        const toP = t.end === 'to' ? p : (pointOf(w.to) ?? at);
        return {
          ...d,
          ghost: {
            kind: 'wire',
            wireId: w.id,
            from: fromP,
            to: toP,
            bendPoints: w.bendPoints,
            color: w.color,
            valid,
          },
          focus: hole,
          edit:
            valid && hole !== w[t.end] && hole !== null
              ? () => moveWireEnd(current, w.id, t.end, hole)
              : null,
        };
      }
      case 'bend':
      case 'wire-middle': {
        const w = current.wires[t.wireId];
        if (!w) return { ...d, ghost: null, edit: null, focus: null };
        const index =
          t.kind === 'bend' ? t.index : insertionIndex(w.from, w.to, w.bendPoints, d.start);
        const bends =
          t.kind === 'bend'
            ? w.bendPoints.map((b, i) => (i === index ? at : b))
            : [...w.bendPoints.slice(0, index), at, ...w.bendPoints.slice(index)];
        const moved2 = Math.hypot(at.x - d.start.x, at.y - d.start.y) > 0.2;
        return {
          ...d,
          ghost: {
            kind: 'wire',
            wireId: w.id,
            from: pointOf(w.from) ?? at,
            to: pointOf(w.to) ?? at,
            bendPoints: bends,
            color: w.color,
            valid: true,
          },
          focus: null,
          edit: !moved2
            ? null
            : t.kind === 'bend'
              ? () => moveBend(current, w.id, index, at)
              : () => addBend(current, w.id, index, at),
        };
      }
      case 'probe': {
        const hole = nearestHole(at);
        return {
          ...d,
          ghost: { kind: 'probe', probe: t.probe, point: pointOf(hole) ?? at, hole },
          focus: hole,
          edit: null,
          probeDrop: { probe: t.probe, hole },
        };
      }
      case 'new-part': {
        const rot = tool.value.kind === 'placing' ? tool.value.rotation : 0;
        const g = newPartGhost(t.defId, rot, at);
        if (!legByLeg(t.defId)) return { ...d, ...g };
        // Two-leg parts: the drop sets the first leg; the second is tapped next.
        const hole = nearestHole(at);
        const free = hole !== null && !occupancy(current).has(hole);
        return {
          ...d,
          ...g,
          ghost: g.ghost?.kind === 'part' ? { ...g.ghost, valid: free } : g.ghost,
          edit: null,
          firstLeg: free ? hole : null,
        };
      }
      case 'group': {
        const set = group.value;
        if (!set) return { ...d, ghost: null, edit: null, focus: null };
        const dx = Math.round(at.x - d.start.x);
        const dy = Math.round(at.y - d.start.y);
        const r = moveItems(current, set, dx, dy, rerouteIn);
        const moved = r.ok ? r.value : null;
        const parts = [...set.parts].flatMap((id) => {
          const x = (moved ?? current).parts[id];
          return x ? [x] : [];
        });
        const ids = new Set([...set.wires, ...[...set.ends].map((e) => e.split(':')[0] ?? '')]);
        const wires = [...ids].flatMap((id) => {
          const x = (moved ?? current).wires[id];
          return x ? [x] : [];
        });
        const ghost: Ghost = moved
          ? { kind: 'items', parts, wires, valid: true, offset: { x: 0, y: 0 } }
          : {
              kind: 'items',
              parts: [...set.parts].flatMap((id) => current.parts[id] ?? []),
              wires: [...ids].flatMap((id) => current.wires[id] ?? []),
              valid: false,
              offset: { x: dx, y: dy },
            };
        return {
          ...d,
          ghost,
          focus: null,
          edit: moved && (dx !== 0 || dy !== 0) ? () => ({ ok: true, value: moved }) : null,
        };
      }
      case 'paste': {
        const tl = tool.value;
        if (tl.kind !== 'pasting') return { ...d, ghost: null, edit: null, focus: null };
        // The ghost moves with the finger, from where it was (ADR-008: not under the finger).
        const base = d.pasteFrom ?? { dx: tl.dx, dy: tl.dy };
        const dx = base.dx + Math.round(at.x - d.start.x);
        const dy = base.dy + Math.round(at.y - d.start.y);
        tool.value = { ...tl, dx, dy };
        return { ...d, pasteFrom: base, ghost: null, edit: null, focus: null };
      }
      case 'area': {
        const prev = d.ghost?.kind === 'area' ? d.ghost.points : [d.start];
        const points =
          t.shape === 'box'
            ? [d.start, { x: at.x, y: d.start.y }, at, { x: d.start.x, y: at.y }]
            : [...prev, at];
        return { ...d, ghost: { kind: 'area', points }, edit: null, focus: null };
      }
      case 'new-wire': {
        const hole = nearestHole(at);
        const from = pointOf(t.from) ?? d.start;
        const valid = hole !== null && hole !== t.from && !occupancy(current).has(hole);
        return {
          ...d,
          ghost: { kind: 'rubber', from, to: pointOf(hole) ?? at, valid },
          focus: hole,
          edit:
            valid && hole !== null
              ? () => {
                  const r = addRoutedWire(current, t.from, hole);
                  return r.ok ? { ok: true, value: r.value.doc } : r;
                }
              : null,
        };
      }
    }
  }

  /** How many more of `defId` may be placed; null when unlimited (REQ-LES-010). */
  const left = (defId: string): number | null => {
    const a = options.allowance?.();
    if (!a) return null;
    const rule = a.parts.find((x) => x.defId === defId);
    if (!rule) return 0;
    if (rule.max === undefined) return null;
    const used = Object.values(doc.value.parts).filter(
      (p) => p.defId === defId && !isLocked(p.id),
    ).length;
    return Math.max(0, rule.max - used);
  };
  /** Refuses adding a part the lesson doesn't offer, or one too many. */
  const refusePart = (defId: string): boolean => {
    if (left(defId) !== 0) return false;
    const offered = options.allowance?.()?.parts.some((x) => x.defId === defId);
    say(offered ? 'No more of those in this lesson' : "That part isn't in this lesson");
    return true;
  };
  const wiresAllowed = () => options.allowance?.()?.wire ?? true;

  // ── Selection set (Phase 6 design §3, §5.5) ─────────────────────────
  /** One part or wire → `selection`; more, or any single wire end → `group`. */
  const setSelected = (set: SelectionSet) =>
    batch(() => {
      const n = setSize(set);
      if (n === 1 && set.ends.size === 0) {
        const [part] = set.parts;
        const [wire] = set.wires;
        group.value = null;
        selection.value = part ? { kind: 'part', id: part } : { kind: 'wire', id: wire as string };
        return;
      }
      selection.value = null;
      group.value = n === 0 ? null : set;
    });
  const selectedSet = computed<SelectionSet>(
    () => group.value ?? (selection.value ? setOf([selection.value]) : emptySet()),
  );
  /** A locked id in the set, if any (REQ-LES-010). */
  const lockedIn = (set: SelectionSet): string | undefined =>
    [...set.parts, ...set.wires, ...[...set.ends].map((e) => e.split(':')[0] ?? '')].find(isLocked);
  // Picking one item drops the group; edits drop items that are gone.
  effect(() => {
    if (selection.value !== null && group.peek() !== null) group.value = null;
  });
  effect(() => {
    const d = doc.value;
    const g = group.peek();
    if (!g) return;
    const p = pruned(g, d);
    if (setSize(p) !== setSize(g)) setSelected(p);
  });

  /** The paste ghost: the fragment where it would land (REQ-INT-023). */
  const pasteGhost = computed<Ghost | null>(() => {
    const t = tool.value;
    if (t.kind !== 'pasting') return null;
    const valid = pasteItems(doc.value, catalog, t.fragment, t.dx, t.dy).ok;
    return {
      kind: 'items',
      parts: t.fragment.parts,
      wires: t.fragment.wires,
      valid,
      offset: { x: t.dx, y: t.dy },
    };
  });

  /** The middle of a fragment's leg and wire ends: the paste ghost is held there. */
  const centerOf = (f: Fragment): Point => {
    const pts = [
      ...f.parts.flatMap((p) =>
        Object.values(p.pinHoles).flatMap((h) => (h ? (pointOf(h) ?? []) : [])),
      ),
      ...f.wires.flatMap((w) => [pointOf(w.from), pointOf(w.to)].flatMap((p) => p ?? [])),
    ];
    if (pts.length === 0) return f.origin;
    const xs = pts.map((p) => p.x);
    const ys = pts.map((p) => p.y);
    return {
      x: (Math.min(...xs) + Math.max(...xs)) / 2,
      y: (Math.min(...ys) + Math.max(...ys)) / 2,
    };
  };
  const startPasteOf = (f: Fragment, at: Point | undefined, keepClipboard: boolean) => {
    const c = centerOf(f);
    const dx = at ? Math.round(at.x - c.x) : 0;
    const dy = at ? Math.round(at.y - c.y) : 0;
    batch(() => {
      tool.value = { kind: 'pasting', fragment: f, dx, dy, keepClipboard };
      hoverGhost.value = null;
      menu.value = null;
    });
  };

  const editor = {
    history,
    doc,
    generation,
    tool,
    selection,
    group,
    selectedSet,
    clipboard,
    pasteGhost,
    drag,
    hoverGhost,
    hoverItem,
    wirePalette,
    meter,
    meterConfig,
    sheet,
    sheetHeight,
    menu,
    notice,
    undoable,
    redoable,

    say,
    isLocked,
    left,
    wiresAllowed,
    /** What a lesson lets the player add; null in free build. */
    allowance: (): Allowance | null => options.allowance?.() ?? null,
    dismissNotice() {
      notice.value = null;
    },

    // ── Tools ──────────────────────────────────────────────────────────
    startPlacing(defId: string) {
      if (refusePart(defId)) return;
      batch(() => {
        tool.value = { kind: 'placing', defId, rotation: 0, first: null };
        selection.value = null;
        menu.value = null;
        if (sheet.value === 'bin') sheet.value = null;
      });
    },
    toggleWireMode() {
      if (tool.value.kind !== 'wiring' && !wiresAllowed()) {
        say('Wires are not part of this lesson');
        return;
      }
      batch(() => {
        tool.value =
          tool.value.kind === 'wiring' ? { kind: 'select' } : { kind: 'wiring', from: null };
        hoverGhost.value = null;
        selection.value = null;
      });
    },
    /** Escape: cancel a drag or tool step, else close the menu, else deselect. */
    cancel() {
      batch(() => {
        if (drag.value) {
          drag.value = null;
          return;
        }
        if (menu.value) {
          menu.value = null;
          return;
        }
        const t = tool.value;
        if (t.kind === 'placing' && t.first !== null) tool.value = { ...t, first: null };
        else if (t.kind === 'placing') tool.value = { kind: 'select' };
        else if (t.kind === 'wiring' && t.from !== null)
          tool.value = { kind: 'wiring', from: null };
        else if (t.kind === 'wiring') tool.value = { kind: 'select' };
        else if (t.kind === 'pasting') tool.value = { kind: 'select' };
        else if (t.kind === 'selecting') tool.value = { kind: 'select' };
        else setSelected(emptySet());
        hoverGhost.value = null;
      });
    },

    // ── Selection ──────────────────────────────────────────────────────
    select(sel: Selection) {
      batch(() => {
        selection.value = sel;
        if (sel === null) group.value = null;
        menu.value = null;
      });
    },
    /** Selects exactly this set, e.g. going back to a group (REQ-INS-015). */
    selectSet(set: SelectionSet) {
      batch(() => {
        setSelected(pruned(set, doc.peek()));
        menu.value = null;
      });
    },
    /** Shift/Cmd-click, or a tap in Select mode: add or remove one item (REQ-INT-021). */
    toggleSelected(item: ItemRef) {
      batch(() => {
        setSelected(toggled(selectedSet.peek(), item));
        menu.value = null;
      });
    },
    /** What an area takes, added to the set or instead of it (REQ-INT-021). */
    selectArea(points: readonly Point[], add: boolean) {
      const d = doc.value;
      const found = itemsInArea(d, points, options.bodyRectsByPart?.(d) ?? new Map());
      setSelected(add ? union(selectedSet.peek(), found) : found);
    },
    /** Cmd/Ctrl+A (REQ-INT-021). */
    selectAll() {
      const d = doc.value;
      setSelected({
        parts: new Set(Object.keys(d.parts)),
        wires: new Set(Object.keys(d.wires)),
        ends: new Set(),
      });
    },
    clearSelection() {
      setSelected(emptySet());
    },
    /** Touch Select mode on and off; the set is kept (REQ-INT-021). */
    toggleSelectMode() {
      batch(() => {
        tool.value = tool.value.kind === 'selecting' ? { kind: 'select' } : { kind: 'selecting' };
        hoverGhost.value = null;
        menu.value = null;
      });
    },

    // ── Copy and paste (REQ-INT-023) ───────────────────────────────────
    /** Copies the selection with its switch states; false when nothing is selected. */
    copy(inputs: Readonly<Record<string, Readonly<Record<string, InputValue>>>> = {}): boolean {
      const f = copyItems(doc.value, selectedSet.peek(), inputs);
      if (!f) return false;
      clipboard.value = f;
      return true;
    },
    cut(inputs: Readonly<Record<string, Readonly<Record<string, InputValue>>>> = {}) {
      const locked = lockedIn(selectedSet.peek());
      if (locked !== undefined) {
        say(LOCKED_NOTICE);
        return;
      }
      if (editor.copy(inputs)) editor.deleteSelected();
    },
    /** Pastes a copy of the selection without touching the clipboard. */
    duplicate(
      inputs: Readonly<Record<string, Readonly<Record<string, InputValue>>>> = {},
      at?: Point,
    ) {
      const f = copyItems(doc.value, selectedSet.peek(), inputs);
      if (f) startPasteOf(f, at, true);
    },
    /** Paste mode with the clipboard; `at` is where the ghost's top-left starts. */
    startPaste(at?: Point) {
      const f = clipboard.value;
      if (!f) {
        say('Nothing to paste');
        return;
      }
      startPasteOf(f, at, false);
    },
    /** Moves the paste ghost by whole holes (touch drag, arrow keys). */
    nudgePaste(ddx: number, ddy: number) {
      const t = tool.value;
      if (t.kind === 'pasting') tool.value = { ...t, dx: t.dx + ddx, dy: t.dy + ddy };
    },
    /** Drops the paste where its ghost is: one undoable edit (REQ-INT-023). */
    placePaste(): boolean {
      const t = tool.value;
      if (t.kind !== 'pasting') return false;
      const counts = new Map<string, number>();
      for (const p of t.fragment.parts) counts.set(p.defId, (counts.get(p.defId) ?? 0) + 1);
      for (const [defId, n] of counts) {
        const l = left(defId);
        if (l !== null && l < n) {
          say('Not enough parts left for that');
          return false;
        }
      }
      if (t.fragment.wires.length && !wiresAllowed()) {
        say('Wires are not part of this lesson');
        return false;
      }
      const r = pasteItems(doc.value, catalog, t.fragment, t.dx, t.dy, reserved());
      if (!r.ok) {
        say(r.error.detail);
        return false;
      }
      const inputs: Record<string, Record<string, InputValue>> = {};
      for (const [from, to] of Object.entries(r.value.partIds)) {
        const v = t.fragment.inputs[from];
        if (v) inputs[to] = { ...v };
      }
      batch(() => {
        history.value = commit(history.value, r.value.doc);
        tool.value = { kind: 'select' };
        setSelected({
          parts: new Set(Object.values(r.value.partIds)),
          wires: new Set(r.value.wireIds),
          ends: new Set(),
        });
      });
      if (Object.keys(inputs).length) options.onPaste?.(inputs);
      did('place');
      return true;
    },

    // ── Placing and wiring by tap/click ────────────────────────────────
    /** Placing tool: mouse hover shows a ghost. */
    hoverAt(at: Point | null) {
      const t = tool.value;
      if (t.kind === 'pasting') {
        if (at === null) return;
        const c = centerOf(t.fragment);
        const dx = Math.round(at.x - c.x);
        const dy = Math.round(at.y - c.y);
        if (dx !== t.dx || dy !== t.dy) tool.value = { ...t, dx, dy };
        return;
      }
      if (at === null) {
        hoverGhost.value = null;
        return;
      }
      if (t.kind === 'placing' && t.first !== null)
        hoverGhost.value = legsGhost(t.defId, t.first, t.rotation, at).ghost;
      else if (t.kind === 'placing') hoverGhost.value = newPartGhost(t.defId, t.rotation, at).ghost;
      else if (t.kind === 'wiring' && t.from !== null) {
        const hole = nearestHole(at);
        const from = pointOf(t.from);
        if (from) {
          const valid = hole !== null && hole !== t.from && !occupancy(doc.value).has(hole);
          hoverGhost.value = { kind: 'rubber', from, to: pointOf(hole) ?? at, valid };
        }
      } else hoverGhost.value = null;
    },
    /**
     * Placing tool: click or tap places the part (REQ-INT-004). Two-leg parts take two taps:
     * the first sets the first leg, the second places the other leg. Returns true if placed.
     */
    placeAt(at: Point): boolean {
      const t = tool.value;
      if (t.kind !== 'placing') return false;
      if (legByLeg(t.defId)) {
        if (t.first === null) {
          const hole = nearestHole(at);
          if (hole === null) return false;
          if (occupancy(doc.value).has(hole)) {
            say('That hole is already used');
            return false;
          }
          tool.value = { ...t, first: hole };
          hoverGhost.value = legsGhost(t.defId, hole, t.rotation, at).ghost;
          return false;
        }
        const edit = legsGhost(t.defId, t.first, t.rotation, at).edit;
        if (!edit) {
          say("Can't place it there: a leg would be off the board or in a used hole");
          return false;
        }
        const ok = apply(edit());
        if (ok) {
          tool.value = { kind: 'select' };
          hoverGhost.value = null;
          did('place');
        }
        return ok;
      }
      const g = newPartGhost(t.defId, t.rotation, at);
      if (!g.edit) {
        say("Can't place it there: a leg would be off the board or in a used hole");
        return false;
      }
      const ok = apply(g.edit());
      if (ok) {
        tool.value = { kind: 'select' };
        hoverGhost.value = null;
        did('place');
      }
      return ok;
    },
    /** Enter while placing a two-leg part: place it in its default layout from the first leg. */
    placeDefault(): boolean {
      const t = tool.value;
      if (t.kind !== 'placing' || t.first === null) return false;
      const from = pointOf(t.first);
      return from ? editor.placeAt(from) : false;
    },
    /** Re-routes every wire the player may edit, as one undo step (REQ-LAY-008). */
    tidy() {
      const d = doc.value;
      const r = tidyWires(d, options.bodyRects?.(d) ?? [], options.locked?.() ?? new Set());
      if (r.ok && JSON.stringify(r.value.wires) === JSON.stringify(d.wires)) return;
      apply(r);
    },
    /** Wiring tool: first tap picks the start, second tap adds the wire (REQ-INT-012). */
    wireTap(at: Point) {
      const t = tool.value;
      if (t.kind !== 'wiring') return;
      const hole = nearestHole(at);
      if (hole === null) return;
      if (t.from === null) {
        if (occupancy(doc.value).has(hole)) {
          say('That hole is already used');
          return;
        }
        tool.value = { kind: 'wiring', from: hole };
        return;
      }
      if (hole === t.from) {
        tool.value = { kind: 'wiring', from: null };
        hoverGhost.value = null;
        return;
      }
      const r = addRoutedWire(doc.value, t.from, hole);
      if (r.ok) {
        history.value = commit(history.value, r.value.doc);
        tool.value = { kind: 'wiring', from: null };
        hoverGhost.value = null;
        did('place');
      } else say(r.error.detail);
    },

    // ── Dragging ───────────────────────────────────────────────────────
    beginDrag(target0: DragTarget, at: Point) {
      let target = target0;
      const g = group.value;
      if (
        g &&
        ((target.kind === 'part' && g.parts.has(target.partId)) ||
          (target.kind === 'wire-middle' && g.wires.has(target.wireId)))
      ) {
        if (lockedIn(g) !== undefined) {
          say(LOCKED_NOTICE);
          return;
        }
        target = { kind: 'group' };
      }
      // A locked battery's body may still move: that changes nothing in the circuit (REQ-LES-010).
      // So may a locked LED's dome be bent (REQ-LAY-006).
      const bodyOnly =
        target.kind === 'body' ||
        (target.kind === 'part' &&
          !!defOf(doc.value.parts[target.partId]?.defId ?? '')?.flexibleLeads);
      const lockedId = bodyOnly
        ? undefined
        : target.kind === 'part' || target.kind === 'leg'
          ? target.partId
          : target.kind === 'wire-end' || target.kind === 'bend' || target.kind === 'wire-middle'
            ? target.wireId
            : undefined;
      if (refuseLocked(lockedId)) {
        // Still select it, so the inspector shows the lesson's part.
        const kind = target.kind === 'part' || target.kind === 'leg' ? 'part' : 'wire';
        editor.select({ kind, id: lockedId as string });
        return;
      }
      if (target.kind === 'new-part' && refusePart(target.defId)) return;
      if (target.kind === 'new-wire' && !wiresAllowed()) {
        say('Wires are not part of this lesson');
        return;
      }
      const start = target.kind === 'new-wire' ? (pointOf(target.from) ?? at) : at;
      const d: Drag = { target, start, ghost: null, focus: null, edit: null };
      batch(() => {
        menu.value = null;
        hoverGhost.value = null;
        drag.value = dragUpdate(d, at);
        if (target.kind === 'part' || target.kind === 'leg' || target.kind === 'body')
          selection.value = { kind: 'part', id: target.partId };
        if (target.kind === 'wire-end' || target.kind === 'bend' || target.kind === 'wire-middle') {
          selection.value = { kind: 'wire', id: target.wireId };
        }
      });
    },
    updateDrag(at: Point) {
      const d = drag.value;
      if (d) drag.value = dragUpdate(d, at);
    },
    endDrag() {
      const d = drag.value;
      if (!d) return;
      batch(() => {
        drag.value = null;
        if (d.probeDrop) {
          const { probe, hole } = d.probeDrop;
          if (isMeterProbe(probe)) meter.value = { ...meter.value, [probe]: hole };
          else options.scopeProbe?.(probe, hole);
          return;
        }
        if (d.target.kind === 'area') {
          const pts = d.ghost?.kind === 'area' ? d.ghost.points : [];
          if (pts.length >= 3) editor.selectArea(pts, d.target.add);
          else if (!d.target.add) setSelected(emptySet());
          return;
        }
        if (d.target.kind === 'new-part' && d.firstLeg) {
          tool.value = { kind: 'placing', defId: d.target.defId, rotation: 0, first: d.firstLeg };
          selection.value = null;
          return;
        }
        if (d.edit) {
          const ok = apply(d.edit(), true);
          if (ok && d.target.kind === 'new-part') tool.value = { kind: 'select' };
          if (ok && (d.target.kind === 'new-part' || d.target.kind === 'new-wire')) did('place');
        }
      });
    },
    cancelDrag() {
      drag.value = null;
    },

    // ── Edits on the selection ─────────────────────────────────────────
    rotateSelected() {
      const t = tool.value;
      if (t.kind === 'placing') {
        const def = defOf(t.defId);
        if (def && rotatable(def)) tool.value = { ...t, rotation: nextRotation(t.rotation) };
        return;
      }
      const s = selection.value;
      if (s?.kind !== 'part' || !editor.partActions(s.id).rotate || refuseLocked(s.id)) return;
      apply(rotatePart(doc.value, catalog, s.id));
    },
    /** F, or the Flip button: swap a polarized part's legs (REQ-INT-020). */
    flipSelected() {
      const s = selection.value;
      if (s?.kind !== 'part' || !editor.partActions(s.id).flip || refuseLocked(s.id)) return;
      if (apply(flipPart(doc.value, catalog, s.id))) did('flip');
    },
    /** Which of Rotate and Flip apply to a placed part (REQ-INT-009, REQ-INT-020). */
    partActions(partId: string): { rotate: boolean; flip: boolean } {
      const part = doc.value.parts[partId];
      const def = part ? defOf(part.defId) : null;
      return { rotate: !!def && rotatable(def), flip: !!def && flippable(def) };
    },
    deleteSelected() {
      const g = group.value;
      if (g) {
        if (lockedIn(g) !== undefined) {
          say(LOCKED_NOTICE);
          return;
        }
        batch(() => {
          const next = deleteItems(doc.value, g);
          if (next !== doc.value) history.value = commit(history.value, next);
          setSelected({ parts: new Set(), wires: new Set(), ends: g.ends });
          did('delete');
          menu.value = null;
        });
        return;
      }
      const s = selection.value;
      if (!s || refuseLocked(s.id)) return;
      batch(() => {
        if (apply(deleteItem(doc.value, s.id))) {
          selection.value = null;
          did('delete');
        }
        menu.value = null;
      });
    },
    /** Replace a damaged part (REQ-FAIL-015): one undoable edit; returns the new id. */
    replace(partId: string): string | null {
      const r = replacePart(doc.value, partId, reserved());
      if (!r.ok) {
        say(r.error.detail);
        return null;
      }
      batch(() => {
        history.value = commit(history.value, r.value.doc);
        if (selection.value?.id === partId || selection.value === null)
          selection.value = { kind: 'part', id: r.value.partId };
        menu.value = null;
      });
      return r.value.partId;
    },
    /** Replaces every listed (damaged) part in one undoable edit (REQ-SBX-003). */
    repairAll(ids: readonly string[]): Record<string, string> {
      const { doc: next, replaced } = replaceParts(doc.value, ids, reserved());
      if (Object.keys(replaced).length === 0) return replaced;
      batch(() => {
        history.value = commit(history.value, next);
        const s = selection.value;
        if (s?.kind === 'part' && replaced[s.id])
          selection.value = { kind: 'part', id: replaced[s.id] as string };
        if (group.value) group.value = null;
        menu.value = null;
      });
      return replaced;
    },
    setVariant(partId: string, defId: string) {
      if (refuseLocked(partId)) return;
      const current = doc.value.parts[partId]?.defId;
      if (current !== defId && refusePart(defId)) return;
      apply(setVariant(doc.value, catalog, partId, defId));
    },
    setWireColor(wireId: string, color: WireColor) {
      if (refuseLocked(wireId)) return;
      batch(() => {
        wirePalette.value = color;
        apply(setWireColor(doc.value, wireId, color));
      });
    },
    removeBend(wireId: string, index: number) {
      if (refuseLocked(wireId)) return;
      apply(removeBend(doc.value, wireId, index));
    },

    // ── History ────────────────────────────────────────────────────────
    undo() {
      batch(() => {
        const before = history.value;
        history.value = undo(history.value);
        dropStaleSelection();
        if (history.value !== before) did('undo');
      });
    },
    redo() {
      batch(() => {
        history.value = redo(history.value);
        dropStaleSelection();
      });
    },
    /** Board settings that change connectivity (split rails) are undoable edits. */
    setBoard(board: CircuitDocument['board']) {
      apply({ ok: true, value: { ...doc.value, board } });
    },
    /** Replaces the document without history (tests, lessons later). */
    resetDocument(next: CircuitDocument) {
      batch(() => {
        history.value = createHistory(routeMarked(next));
        selection.value = null;
        generation.value++;
      });
    },

    // ── Meter and panels ───────────────────────────────────────────────
    setMeterMode(mode: MeterMode) {
      meter.value = { ...meter.value, mode };
    },
    /** The whole meter setup at once: a loaded circuit's (REQ-SAVE-001). */
    setMeter(m: MeterState) {
      meter.value = { mode: m.mode, red: m.red, black: m.black };
    },
    setProbe(color: 'red' | 'black', hole: HoleKey | null) {
      meter.value = { ...meter.value, [color]: hole };
    },
    openSheet(name: SheetName | null) {
      batch(() => {
        sheet.value = name;
        sheetHeight.value = 'half';
      });
    },
    setSheetHeight(h: SheetHeight) {
      sheetHeight.value = h;
    },
    openMenu(m: MenuState | null) {
      batch(() => {
        menu.value = m;
        // A menu on one of several selected items acts on all of them (REQ-INT-022).
        const g = group.value;
        const inGroup =
          !!m && !!g && (m.target.kind === 'part' ? g.parts : g.wires).has(m.target.id);
        if (m && !inGroup) selection.value = { kind: m.target.kind, id: m.target.id };
      });
    },
  };

  function dropStaleSelection() {
    const s = selection.value;
    if (!s) return;
    const exists = s.kind === 'part' ? doc.value.parts[s.id] : doc.value.wires[s.id];
    if (!exists) selection.value = null;
  }

  return editor;
}

export type Editor = ReturnType<typeof createEditor>;

/** Index at which a new bend point near `p` belongs in the wire's path. */
export function insertionIndex(
  from: HoleKey,
  to: HoleKey,
  bends: readonly Point[],
  p: Point,
): number {
  const a = holePoint(from);
  const b = holePoint(to);
  if (!a || !b) return bends.length;
  const path = [a, ...bends, b];
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i < path.length - 1; i++) {
    const d = distToSegment(p, path[i] as Point, path[i + 1] as Point);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return best;
}

function distToSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}
