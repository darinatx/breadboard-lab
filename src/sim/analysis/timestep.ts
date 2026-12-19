/**
 * Choosing the fixed step for a transient run (Phase 7a design §5.2; ADR-016; REQ-SIM-020).
 * Pure.
 */

/** Steps the engine may use, seconds. Each divides 1 ms, so 1, 10 and 100 ms Steps are exact. */
export const STEP_GRID = [1e-5, 2e-5, 5e-5, 1e-4] as const;
export const DEFAULT_STEP = 1e-4;
/** Steps per time constant a capacitor needs to be followed with the trapezoidal rule. */
export const STEPS_PER_TAU = 200;
/** Below this τ (10 steps at the floor) a capacitor is stiff: always backward Euler. */
export const STIFF_TAU = 1e-4;
/** Time constants beyond this are "no path" (a floating capacitor) and ignored. */
const MAX_TAU = 1e6;

/**
 * Capacitors with τ < 100 µs are stiff (`stiff`: their indexes in `caps`); h is the largest
 * grid step ≤ τmin / 200 over the rest, floored at 10 µs; the default when no τ is left.
 */
export function chooseStep(caps: readonly { c: number; r: number }[]): {
  h: number;
  tauMin: number | null;
  stiff: number[];
} {
  const stiff: number[] = [];
  let tauMin = Infinity;
  caps.forEach(({ c, r }, i) => {
    const tau = r * c;
    if (!(Number.isFinite(tau) && tau > 0 && tau <= MAX_TAU)) return;
    if (tau < STIFF_TAU) stiff.push(i);
    else tauMin = Math.min(tauMin, tau);
  });
  if (!Number.isFinite(tauMin)) return { h: DEFAULT_STEP, tauMin: null, stiff };
  const want = tauMin / STEPS_PER_TAU;
  let h: number = STEP_GRID[0];
  for (const g of STEP_GRID) if (g <= want * (1 + 1e-9)) h = g;
  return { h, tauMin, stiff };
}
