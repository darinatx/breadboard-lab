/**
 * Input values checked against their definitions (Phase 7a design §5.8; REQ-INS-025). Pure.
 * Numbers are snapped to the step and clamped, so a slider, file or link can never put a part
 * outside its range; booleans and enums must match exactly.
 */
import type { InputMap, InputValue } from '../circuit/document.ts';
import { ratingsOf, type InputDef, type PartDef, type Ratings, type VariantDef } from './define.ts';

type NumberInput = Extract<InputDef, { type: 'number' }>;

/** Decimal places of the step, so 0.1 steps give 12.3 rather than 12.299999999999999. */
const decimals = (step: number): number => {
  const s = String(step);
  const i = s.indexOf('.');
  return i < 0 ? 0 : s.length - i - 1;
};

const steps = (d: NumberInput): number => Math.round((d.max - d.min) / d.step);

/** The step index of a value already in range (the link format stores this). */
export function inputIndex(d: NumberInput, v: number): number {
  return Math.min(steps(d), Math.max(0, Math.round((v - d.min) / d.step)));
}

/** The value for a step index, clamped. */
export function inputFromIndex(d: NumberInput, i: number): number {
  const k = Math.min(steps(d), Math.max(0, Math.round(i)));
  return Number((d.min + k * d.step).toFixed(decimals(d.step)));
}

/** The value the part will use, or null when it can't be one of this input's values. */
export function normalizeInput(d: InputDef, value: unknown): InputValue | null {
  if (d.type === 'boolean') return typeof value === 'boolean' ? value : null;
  if (d.type === 'enum')
    return typeof value === 'string' && d.values.includes(value) ? value : null;
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  return inputFromIndex(d, (value - d.min) / d.step);
}

/**
 * The ratings a part's card compares against (Phase 7a design §2, Limits as set; REQ-INS-011):
 * its rated values, with each number input that names a rating at its value as set (its
 * default when unset; clamped and snapped like any input). A bench supply's current limit.
 */
export function cardRatings(def: PartDef, variant: VariantDef, inputs: InputMap = {}): Ratings {
  const r: Ratings = { ...ratingsOf(def, variant) };
  for (const d of def.inputs ?? []) {
    if (d.type !== 'number' || !d.rating) continue;
    const v = normalizeInput(d, inputs[d.key] ?? d.default);
    r[d.rating] = typeof v === 'number' ? v : d.default;
  }
  return r;
}
