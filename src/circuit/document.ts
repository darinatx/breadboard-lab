/** Circuit document: what is on the board (Phase 2 design §3; architecture §4.3). Pure. */
import type { BoardSpec } from '../board/board.ts';
import type { HoleKey } from '../board/keys.ts';

export type PartId = string;
export type WireId = string;

export type Rotation = 0 | 90 | 180 | 270;
export const WIRE_COLORS = [
  'red',
  'black',
  'blue',
  'green',
  'yellow',
  'orange',
  'white',
  'purple',
] as const;
export type WireColor = (typeof WIRE_COLORS)[number];

export interface Point {
  x: number;
  y: number;
}

export interface PlacedPart {
  /** "p1", "p2", … never reused within a document. */
  id: PartId;
  /** Permanent variant id, e.g. "resistor-470". */
  defId: string;
  /** Player-facing reference, e.g. "R1", "LED1". */
  label: string;
  rotation: Rotation;
  /** Pin id → hole; null means the pin is not inserted. */
  pinHoles: Record<string, HoleKey | null>;
  /** Board-unit position of the body, for parts with flexible leads (battery). */
  body?: Point;
  /**
   * Which side of its legs a one-sided body (LED) sits on: 1 = left of the first pin → second
   * pin direction, -1 = right. Absent = the kind's default (REQ-LAY-006).
   */
  bodySide?: 1 | -1;
}

export interface Wire {
  id: WireId;
  from: HoleKey;
  to: HoleKey;
  color: WireColor;
  /** Visual only: never affects connectivity (REQ-INT-014). */
  bendPoints: Point[];
  /** True when bendPoints came from the router; a hand bend clears it (REQ-LAY-007). */
  routed?: boolean;
  /** Lesson files only: route this wire when the document loads (REQ-LAY-011). */
  route?: boolean;
}

export interface CircuitDocument {
  schemaVersion: 1;
  board: BoardSpec;
  parts: Record<PartId, PlacedPart>;
  wires: Record<WireId, Wire>;
}

export type InputValue = boolean | string | number;
export type InputMap = Readonly<Record<string, InputValue>>;

export function emptyCircuit(board: BoardSpec = { splitRails: false }): CircuitDocument {
  return { schemaVersion: 1, board, parts: {}, wires: {} };
}
