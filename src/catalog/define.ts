/**
 * Part-folder contracts (Phase 2 design §4.1, §4.2; ADR-006).
 * `def.ts` exports `definePart(...)`, `model.ts` exports `defineModel(...)`. Pure.
 */
import type { InputMap } from '../circuit/document.ts';

export interface PinDef {
  id: string;
  label: string;
}

export type InputDef =
  | { key: string; label: string; type: 'boolean'; default: boolean }
  | { key: string; label: string; type: 'enum'; values: readonly string[]; default: string };

export interface VariantDef {
  /** Permanent id, used by saves and lessons. Never rename. */
  defId: string;
  name: string;
  params: Readonly<Record<string, number | string>>;
  /** Short label for the parts bin and inspector, e.g. "470 Ω", "Red" (Phase 3 design §10). */
  short?: string;
  /** CSS colors shown beside the label: one draws a dot, several draw bands. */
  swatch?: readonly string[];
  /** Short text drawn on the bin icon, e.g. a battery's "6V" (Phase 3 design §10). */
  icon?: string;
  /** Merged over the part's ratings (fuse values, battery packs; Phase 4 design §3). */
  ratings?: Ratings;
}

/** Continuous limits (REQ-FAIL-001; Phase 4 design §3). */
export interface Ratings {
  /** A, continuous. */
  maxCurrent?: number;
  /** W, continuous. */
  maxPower?: number;
  /** V; the junction's breakdown voltage. */
  maxReverseVoltage?: number;
}

/** What happens when a part's heat reaches 1 (Phase 4 design §3). */
export interface FailureDef {
  kind: 'burned-out' | 'overheated' | 'blown';
  /** Open circuit, or numeric params multiplied (battery: rInternal × 20). */
  effect: 'open' | { scale: Readonly<Record<string, number>> };
  sound: 'pop' | 'crackle' | 'snap' | 'sizzle';
}

export type PartCategory =
  'power' | 'passive' | 'protection' | 'semiconductor' | 'io' | 'ic' | 'instrument';

/** Offset of a pin from pin 1 at rotation 0, in board units (Phase 3 design §3.2). */
export interface PinOffset {
  dx: number;
  dy: number;
}

export interface PartDef {
  /** Equals the part folder name. */
  kind: string;
  category: PartCategory;
  name: string;
  description: string;
  pins: readonly PinDef[];
  variants: readonly VariantDef[];
  /** Variant the parts bin starts on; the first variant when absent. */
  defaultVariant?: string;
  inputs?: readonly InputDef[];
  /** Continuous limits; variants may override (REQ-FAIL-001). */
  ratings?: Ratings;
  /** Heat time constant, seconds (Phase 4 design §4); 5 s when absent. */
  thermal?: { tau: number };
  /** Absent: rated but never fails (switches, buttons). */
  failure?: FailureDef;
  /** Power sources define the 0 V reference and close circuits. */
  source?: { plus: string; minus: string };
  /** Prefix for automatic labels, e.g. "R" → R1, R2 (REQ-CMP-011). */
  labelPrefix: string;
  /** Default layout of the pins relative to pin 1 (the first pin) at rotation 0. */
  footprint: Readonly<Record<string, PinOffset>>;
  /** Two-leg parts: the largest distance between the legs when one is bent (REQ-INT-008). */
  maxSpan?: number;
  /** Two-leg parts whose legs aren't interchangeable (LED, diode, battery): offer Flip (REQ-INT-020). */
  polarized?: boolean;
  /** Leads can go to any hole (battery); the body is drawn at `PlacedPart.body`. */
  flexibleLeads?: boolean;
  /** The body sits to one side of its legs (LED) and can go on either (REQ-LAY-006). */
  sidedBody?: boolean;
  /** Not shown in the parts bin (instruments). */
  hidden?: boolean;
  /** Instrument parts stay connected when the power is off (ADR-009). */
  instrument?: boolean;
  /**
   * Pin pairs that must sit on different board nets, and the beginner mistake to name if
   * they don't (Phase 5 design §3, ADR-006). Two-pin parts default to their two pins.
   */
  separatePins?: SeparatePins;
}

export interface SeparatePins {
  pairs: readonly (readonly [string, string])[];
  mistake: 'one-strip' | 'not-across-channel';
}

/** Read access to the solution for one device, by local terminal index. */
export interface SolutionView {
  v(i: number): number;
}

export interface StampContext extends SolutionView {
  /** Adds conductance g between local terminals a and b. */
  conductance(a: number, b: number, g: number): void;
  /** Adds an ideal current source driving `i` amps from terminal a to terminal b through itself. */
  current(a: number, b: number, i: number): void;
  /** 0…1; independent sources multiply their value by it (source stepping). */
  readonly sourceScale: number;
}

export interface DeviceReading {
  /** Current into the part at each pin, in definition pin order. */
  pinCurrents: number[];
  current: number;
  power: number;
  outputs?: Record<string, number | boolean>;
}

export interface Device {
  /** Extra nodes after the pins (local terminals pins.length … pins.length + internalNodes − 1). */
  readonly internalNodes: number;
  readonly nonlinear: boolean;
  /** Pairs of pin indexes that conduct to each other for these inputs. */
  paths(inputs: InputMap): ReadonlyArray<readonly [number, number]>;
  stamp(ctx: StampContext, inputs: InputMap): void;
  beginSolve?(): void;
  reading(view: SolutionView, inputs: InputMap): DeviceReading;
}

export interface PartModel {
  kind: string;
  create(params: Readonly<Record<string, number | string>>): Device;
}

export const definePart = (d: PartDef): PartDef => d;

/** Rotate is offered for parts with more than two legs (REQ-INT-009). */
export const rotatable = (d: PartDef): boolean => d.pins.length > 2;
/** Flip is offered for polarized two-leg parts (REQ-INT-020). */
export const flippable = (d: PartDef): boolean => !!d.polarized && d.pins.length === 2;
export const defineModel = (m: PartModel): PartModel => m;

/** The part's `separatePins`, or the two-pin default; null for instruments and others. */
export function separatePinsOf(d: PartDef): SeparatePins | null {
  if (d.separatePins) return d.separatePins;
  if (d.hidden || d.pins.length !== 2) return null;
  return { pairs: [[d.pins[0]!.id, d.pins[1]!.id]], mistake: 'one-strip' };
}

/** Numeric parameter helper for models. */
export function num(
  params: Readonly<Record<string, number | string>>,
  key: string,
  fallback = 0,
): number {
  const v = params[key];
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

/** A variant's ratings: the part's, with the variant's merged over them. */
export const ratingsOf = (d: PartDef, v: VariantDef): Ratings => ({ ...d.ratings, ...v.ratings });

/** Heat time constant in seconds (Phase 4 design §4). */
export const DEFAULT_TAU = 5;
