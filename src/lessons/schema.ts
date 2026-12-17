/**
 * Lesson data format (Phase 5 design §3; REQ-LES-001). This one declaration gives the
 * TypeScript types, the validator and `lesson.schema.json` (ADR-012). Pure.
 */
import type { InputValue } from '../circuit/document.ts';
import { WIRE_COLORS } from '../circuit/document.ts';
import {
  arr,
  bool,
  lit,
  num,
  obj,
  opt,
  record,
  ref,
  str,
  toJsonSchema,
  tuple,
  union,
  type Infer,
  type JsonSchema,
  type Schema,
} from '../core/schemaKit.ts';

/** "c10" or "top+:7". */
export const HOLE_PATTERN =
  /^([a-j]([1-9]|[1-5][0-9]|6[0-3])|(top|bottom)[+-]:([1-9]|[1-4][0-9]|50))$/;
/** Role names: a capital letter, then letters or digits ("LED1", "R2", "B1", "S1"). */
export const ROLE_PATTERN = /^[A-Z][A-Za-z]*[0-9]*$/;
/** A role's pin: "R1.a", "B1.plus". */
export const PIN_REF_PATTERN = /^[A-Z][A-Za-z]*[0-9]*\.[A-Za-z0-9+-]+$/;
const ID_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export const DETECTOR_IDS = [
  'led-backwards',
  'one-strip',
  'wrong-rail',
  'not-across-channel',
  'ammeter-parallel',
] as const;
export type DetectorId = (typeof DETECTOR_IDS)[number];

/** Objective kinds a lesson may use this phase (REQ-LES-005). */
export const OBJECTIVE_KINDS = [
  'part-state',
  'range',
  'meter-reading',
  'connection',
  'conditional',
  'no-damage',
  'all',
  'any',
] as const;
/** Check kinds only a steps lesson may use, and only at the top level (ADR-013). */
export const STEP_CHECK_KINDS = ['info', 'point', 'action', 'damaged'] as const;
/** What an `action` step waits for (REQ-LES-022). */
export const ACTIONS = [
  'run',
  'stop',
  'open-bin',
  'place',
  'flip',
  'delete',
  'open-meter',
  'undo',
] as const;
export type Action = (typeof ACTIONS)[number];
/** Kinds reserved for later phases; the loader names them (REQ-LES-005). */
export const RESERVED_OBJECTIVE_KINDS = ['frequency'] as const;

export type PinRef = string;

export type Objective =
  | { kind: 'part-state'; role: string; state: 'lit'; value: boolean }
  | { kind: 'range'; quantity: 'current'; role: string; min: number; max: number }
  | {
      kind: 'range';
      quantity: 'voltage';
      plus: PinRef;
      minus: PinRef;
      min: number;
      max: number;
    }
  | { kind: 'meter-reading'; mode: 'V' | 'A' | 'ohm'; min: number; max: number }
  | { kind: 'connection'; relation: 'series' | 'parallel'; roles: [string, string] }
  | { kind: 'connection'; relation: 'same-node'; pins: [PinRef, PinRef] }
  | {
      kind: 'conditional';
      inputs: { role: string; key: string }[];
      cases: { values: InputValue[]; then: Objective }[];
    }
  | { kind: 'no-damage' }
  | { kind: 'all' | 'any'; of: Objective[] };

const role = str({ pattern: ROLE_PATTERN });
const pinRef = str({ pattern: PIN_REF_PATTERN });
const hole = str({ pattern: HOLE_PATTERN });
const point = obj({ x: num(), y: num() });
const inputValue = union(bool(), str(), num());

export const objectiveSchema: Schema<Objective> = ref('Objective', () =>
  union(
    obj({ kind: lit('part-state'), role, state: lit('lit'), value: bool() }),
    obj({ kind: lit('range'), quantity: lit('current'), role, min: num(), max: num() }),
    obj({
      kind: lit('range'),
      quantity: lit('voltage'),
      plus: pinRef,
      minus: pinRef,
      min: num(),
      max: num(),
    }),
    obj({ kind: lit('meter-reading'), mode: lit('V', 'A', 'ohm'), min: num(), max: num() }),
    obj({ kind: lit('connection'), relation: lit('series', 'parallel'), roles: tuple(role, role) }),
    obj({ kind: lit('connection'), relation: lit('same-node'), pins: tuple(pinRef, pinRef) }),
    obj({
      kind: lit('conditional'),
      inputs: arr(obj({ role, key: str({ minLength: 1 }) }), { min: 1 }),
      cases: arr(obj({ values: arr(inputValue), then: objectiveSchema }), { min: 1 }),
    }),
    obj({ kind: lit('no-damage') }),
    obj({ kind: lit('all', 'any'), of: arr(objectiveSchema, { min: 1 }) }),
  ),
);

/** Steps-only checks (design §10.3; REQ-LES-020, 022, 024). */
export type StepCheck =
  | { kind: 'info' }
  | { kind: 'point'; hole: string; includes?: string[]; excludes?: string[] }
  | { kind: 'action'; action: Action }
  | { kind: 'damaged'; role: string };
export type Check = Objective | StepCheck;

export const stepCheckSchema: Schema<StepCheck> = union(
  obj({ kind: lit('info') }),
  obj({ kind: lit('point'), hole, includes: opt(arr(hole)), excludes: opt(arr(hole)) }),
  obj({ kind: lit('action'), action: lit(...ACTIONS) }),
  obj({ kind: lit('damaged'), role }),
);

/** Board figure targets besides holes (REQ-LES-023). */
export const FIGURE_AREAS = ['channel', 'top+', 'top-', 'bottom+', 'bottom-'] as const;
const row = num({ int: true, min: 1, max: 63 });
const figure = obj({
  /** First and last board row shown; the full width, rails included. */
  rows: tuple(row, row),
  /** Draw the lesson's start parts too. */
  showStart: opt(bool()),
  labels: arr(obj({ target: union(hole, lit(...FIGURE_AREAS)), text: str({ minLength: 1 }) }), {
    max: 6,
  }),
});
export type Figure = Infer<typeof figure>;

const placedPart = obj({
  id: str({ minLength: 1 }),
  defId: str({ minLength: 1 }),
  label: str({ minLength: 1 }),
  rotation: lit(0, 90, 180, 270),
  pinHoles: record(union(hole, lit(null))),
  body: opt(point),
  bodySide: opt(lit(1, -1)),
});

const wire = obj({
  id: str({ minLength: 1 }),
  from: hole,
  to: hole,
  color: lit(...WIRE_COLORS),
  bendPoints: arr(point),
  routed: opt(bool()),
  /** Route this wire when the lesson starts, instead of keeping the shape given here. */
  route: opt(bool()),
});

export const documentSchema = obj({
  schemaVersion: lit(1),
  board: obj({ splitRails: bool() }),
  parts: record(placedPart),
  wires: record(wire),
});

const text = str({ minLength: 1 });
const hint = obj({ text });

export const lessonSchema = obj({
  /** Equals the file name without `.json`. */
  id: str({ pattern: ID_PATTERN }),
  chapter: num({ int: true, min: 1 }),
  order: num({ int: true, min: 1 }),
  title: text,
  /** 'steps': one objective at a time, each finished for good (REQ-LES-020). */
  mode: opt(lit('checklist', 'steps')),
  intro: text,
  introFigure: opt(figure),
  start: obj({
    doc: documentSchema,
    /** Part and wire ids the player can't edit. */
    locked: arr(str({ minLength: 1 })),
    meter: opt(lit('off', 'V', 'A', 'ohm', 'continuity')),
  }),
  /** Role name → kind, and the locked part it is, if any. */
  roles: record(
    obj({ kind: str({ minLength: 1 }), part: opt(str({ minLength: 1 })) }),
    ROLE_PATTERN,
  ),
  bin: arr(obj({ defId: str({ minLength: 1 }), max: opt(num({ int: true, min: 0 })) })),
  tools: obj({ wire: bool(), meter: bool() }),
  /** Each goal: an id, the player-facing text, and the check (design §3). */
  /** In a steps lesson each one is a step, in order (design §10.3). */
  objectives: arr(
    obj({
      id: str({ pattern: ID_PATTERN }),
      text,
      check: union(objectiveSchema, stepCheckSchema),
      /** Steps only: a free one-line tip shown with the step. */
      tip: opt(text),
      /** Steps only: board markers (REQ-LES-021). */
      marks: opt(obj({ holes: opt(arr(hole)), roles: opt(arr(role)) })),
      /** Steps only: a board figure (REQ-LES-023). */
      figure: opt(figure),
    }),
    { min: 1 },
  ),
  /** Three tiers; none only in a steps lesson that builds nothing (lesson 1.1). */
  hints: union(
    tuple(
      hint,
      hint,
      obj({
        text,
        ghost: obj({
          parts: arr(placedPart),
          wires: arr(wire),
          /** Where the meter's probes go, for measuring lessons (shown as ghost probes). */
          meter: opt(obj({ mode: lit('V', 'A', 'ohm', 'continuity'), red: hole, black: hole })),
        }),
      }),
    ),
    tuple(),
  ),
  detectors: arr(lit(...DETECTOR_IDS)),
  recap: text,
});

export type Lesson = Infer<typeof lessonSchema>;
export type Goal = Lesson['objectives'][number];
export type Ghost = Extract<Lesson['hints'], { length: 3 }>[2]['ghost'];

export const indexSchema = obj({
  chapters: arr(
    obj({
      chapter: num({ int: true, min: 1 }),
      title: text,
      lessons: arr(str({ pattern: ID_PATTERN }), { min: 1 }),
    }),
    { min: 1 },
  ),
});
export type ChapterIndex = Infer<typeof indexSchema>;

/** The JSON Schema checked in as `lesson.schema.json`. */
export function lessonJsonSchema(): JsonSchema {
  return toJsonSchema(lessonSchema, 'Breadboard Lab lesson');
}
