/**
 * Save file version 2 (Phase 6 design §3; ADR-015): the circuit at rest, in localStorage, exported
 * files and (re-encoded) share links. Board numbers live here only; the in-memory document has
 * none and is always board 1 in this phase (REQ-SAVE-005). Pure.
 */
import type { HoleKey } from '../board/keys.ts';
import {
  arr,
  bool,
  lit,
  num,
  obj,
  opt,
  record,
  str,
  union,
  type Infer,
} from '../core/schemaKit.ts';
import {
  WIRE_COLORS,
  type CircuitDocument,
  type InputValue,
  type PlacedPart,
  type Point,
  type Wire,
} from '../circuit/document.ts';
import type { MeterMode } from '../sim/instruments/meter.ts';

export const SAVE_FORMAT = 'breadboard-lab-circuit';
export const SAVE_VERSION = 2;
/** The one board this phase supports (REQ-SAVE-005). */
export const BOARD = 1;
export const NAME_MAX = 60;

/** Switch and button states the player set, by part id then input key. */
export type InputState = Record<string, Record<string, InputValue>>;

export interface MeterSetup {
  mode: MeterMode;
  red: HoleKey | null;
  black: HoleKey | null;
}

/** A circuit in memory: what the Sandbox opens and saves. */
export interface Circuit {
  name: string;
  doc: CircuitDocument;
  inputs: InputState;
  meter: MeterSetup;
}

/** Checked against the board by `checkSaveFile`. */
const hole = str({ minLength: 1 });
const boardNo = num({ int: true, min: 1 });
const pos = obj({ board: boardNo, hole });
const boardPoint = obj({ board: boardNo, x: num(), y: num() });
const inputValue = union(bool(), str(), num());

export const saveFileSchema = obj({
  format: lit(SAVE_FORMAT),
  version: lit(SAVE_VERSION),
  name: str({ minLength: 1 }),
  savedAt: str(),
  boards: arr(obj({ n: boardNo, splitRails: bool() }), { min: 1 }),
  parts: arr(
    obj({
      id: str({ minLength: 1 }),
      defId: str({ minLength: 1 }),
      label: str({ minLength: 1 }),
      rotation: lit(0, 90, 180, 270),
      pins: record(union(pos, lit(null))),
      body: opt(boardPoint),
      bodySide: opt(lit(1, -1)),
    }),
  ),
  wires: arr(
    obj({
      id: str({ minLength: 1 }),
      from: pos,
      to: pos,
      color: lit(...WIRE_COLORS),
      bends: arr(boardPoint),
      routed: opt(bool()),
    }),
  ),
  inputs: record(record(inputValue)),
  meter: obj({
    mode: lit('off', 'V', 'A', 'ohm', 'continuity'),
    red: union(pos, lit(null)),
    black: union(pos, lit(null)),
  }),
});

export type SaveFileV2 = Infer<typeof saveFileSchema>;
export type Pos = { board: number; hole: HoleKey };

/** A name as stored: trimmed, at most 60 characters, never empty (REQ-SAVE-002). */
export function cleanName(name: string, fallback = 'Circuit'): string {
  const t = name.trim().slice(0, NAME_MAX).trim();
  return t || fallback;
}

const at = (hole: HoleKey): Pos => ({ board: BOARD, hole });
const atPoint = (p: Point) => ({ board: BOARD, x: p.x, y: p.y });

/** The in-memory circuit as a version-2 file (REQ-SAVE-004, 005). */
export function toSaveFile(c: Circuit, savedAt: string): SaveFileV2 {
  const parts = Object.values(c.doc.parts).map((p) => {
    const out: SaveFileV2['parts'][number] = {
      id: p.id,
      defId: p.defId,
      label: p.label,
      rotation: p.rotation,
      pins: Object.fromEntries(
        Object.entries(p.pinHoles).map(([pin, h]) => [pin, h === null ? null : at(h)]),
      ),
    };
    if (p.body) out.body = atPoint(p.body);
    if (p.bodySide !== undefined) out.bodySide = p.bodySide;
    return out;
  });
  const wires = Object.values(c.doc.wires).map((w) => {
    const out: SaveFileV2['wires'][number] = {
      id: w.id,
      from: at(w.from),
      to: at(w.to),
      color: w.color,
      bends: w.bendPoints.map(atPoint),
    };
    if (w.routed !== undefined) out.routed = w.routed;
    return out;
  });
  const inputs: InputState = {};
  for (const [id, values] of Object.entries(c.inputs)) {
    if (c.doc.parts[id] && Object.keys(values).length) inputs[id] = { ...values };
  }
  return {
    format: SAVE_FORMAT,
    version: SAVE_VERSION,
    name: cleanName(c.name),
    savedAt,
    boards: [{ n: BOARD, splitRails: c.doc.board.splitRails }],
    parts,
    wires,
    inputs,
    meter: {
      mode: c.meter.mode,
      red: c.meter.red === null ? null : at(c.meter.red),
      black: c.meter.black === null ? null : at(c.meter.black),
    },
  };
}

/**
 * The file as an in-memory circuit. Expects a file `checkSaveFile` accepted (every position on
 * board 1); the inverse of `toSaveFile` (REQ-SAVE-009).
 */
export function fromSaveFile(f: SaveFileV2): Circuit {
  const parts: Record<string, PlacedPart> = {};
  for (const p of f.parts) {
    const part: PlacedPart = {
      id: p.id,
      defId: p.defId,
      label: p.label,
      rotation: p.rotation,
      pinHoles: Object.fromEntries(
        Object.entries(p.pins).map(([pin, q]) => [pin, q === null ? null : q.hole]),
      ),
    };
    if (p.body) part.body = { x: p.body.x, y: p.body.y };
    if (p.bodySide !== undefined) part.bodySide = p.bodySide;
    parts[p.id] = part;
  }
  const wires: Record<string, Wire> = {};
  for (const w of f.wires) {
    const wire: Wire = {
      id: w.id,
      from: w.from.hole,
      to: w.to.hole,
      color: w.color,
      bendPoints: w.bends.map((b) => ({ x: b.x, y: b.y })),
    };
    if (w.routed !== undefined) wire.routed = w.routed;
    wires[w.id] = wire;
  }
  const board = f.boards.find((b) => b.n === BOARD) ?? { splitRails: false };
  return {
    name: f.name,
    doc: { schemaVersion: 1, board: { splitRails: board.splitRails }, parts, wires },
    inputs: Object.fromEntries(Object.entries(f.inputs).map(([id, v]) => [id, { ...v }])),
    meter: {
      mode: f.meter.mode,
      red: f.meter.red?.hole ?? null,
      black: f.meter.black?.hole ?? null,
    },
  };
}
