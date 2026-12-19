/**
 * Part heat (Phase 4 design §4; ADR-010; REQ-FAIL-002). Pure.
 *
 * Heat H follows dH/dt = (s − H)/τ for a load s that is constant between events, so
 * H(t) = s + (H₀ − s)·e^(−t/τ) exactly, and a part fails when H reaches 1.
 */
import type { Ratings } from '../../catalog/define.ts';

/** Load s: (|I|/Imax)² for current ratings, P/Pmax for power ratings, the larger of both. */
export function loadOf(
  r: Ratings,
  reading: { current: number; power: number; voltage?: number },
): number {
  let s = 0;
  if (r.maxCurrent) s = Math.max(s, (reading.current / r.maxCurrent) ** 2);
  if (r.maxPower) s = Math.max(s, Math.abs(reading.power) / r.maxPower);
  // Voltage ratings (Phase 7a design §5.4; REQ-FAIL-021, 022): first pin minus last pin.
  const v = reading.voltage ?? 0;
  if (r.maxWorkingVoltage && v > 0) s = Math.max(s, (v / r.maxWorkingVoltage) ** 2);
  if (r.maxReverseWorkingVoltage && v < 0) s = Math.max(s, (v / r.maxReverseWorkingVoltage) ** 2);
  return Number.isFinite(s) ? s : 0;
}

/** Heat after `dt` seconds at constant load `s`. */
export function advanceHeat(h0: number, s: number, tau: number, dt: number): number {
  if (dt <= 0) return h0;
  // h0 + (s − h0)(1 − e^(−dt/τ)), written with expm1 for accuracy at small dt.
  return h0 + (s - h0) * -Math.expm1(-dt / tau);
}

/** Seconds until heat reaches 1 at constant load `s`; Infinity if it never does. */
export function timeToFail(h0: number, s: number, tau: number): number {
  if (h0 >= 1) return 0;
  if (!(s > 1)) return Infinity;
  // τ·ln((s − h0)/(s − 1)) = τ·ln(1 + (1 − h0)/(s − 1))
  return tau * Math.log1p((1 - h0) / (s - 1));
}
