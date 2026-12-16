/** Multimeter configuration and readings (Phase 3 design §7.2; ADR-009). Pure. */
import type { HoleKey } from '../../board/keys.ts';

export type MeterMode = 'off' | 'V' | 'A' | 'ohm' | 'continuity';

export interface MeterConfig {
  mode: MeterMode;
  red: HoleKey | null;
  black: HoleKey | null;
}

/** 'fuse': amps mode with its fuse blown (REQ-FAIL-011). */
export type MeterState = 'ok' | 'no-probe' | 'open' | 'over' | 'powered' | 'fuse';

export interface MeterReading {
  mode: MeterMode;
  state: MeterState;
  /** V, A or Ω; null unless state is 'ok'. */
  value: number | null;
  continuity?: boolean;
}

/** Ids of the hidden instrument parts the engine adds to its working document. */
export const METER_PART_ID = '__meter';
export const OHMMETER_PART_ID = '__ohmmeter';
/** Above this the ohmmeter shows OL (REQ-INS-008). */
export const OHM_MAX = 40e6;
/** Continuity threshold (REQ-INS-009). */
export const CONTINUITY_MAX = 50;

/** Resistance seen by the ohmmeter from its terminal voltage (1 mA source ∥ 1 GΩ). */
export function ohmsFrom(v: number, testCurrent: number, rParallel: number): number {
  const external = testCurrent - v / rParallel;
  return external > 0 ? v / external : Infinity;
}
