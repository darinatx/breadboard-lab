/** Battery charge (Phase 4 design §5; REQ-FAIL-009). Pure. */

/** Coulombs in a capacity given in mAh. */
export const coulombs = (mAh: number): number => mAh * 3.6;

/**
 * Open-circuit voltage as a fraction of nominal at state of charge `soc` (0…1): a gentle
 * sag from 100% to 91% down to 10% charge, then linear to 0 V at empty.
 */
export function chargeVoltageFactor(soc: number): number {
  if (soc >= 1) return 1;
  if (soc <= 0) return 0;
  return soc >= 0.1 ? 0.9 + 0.1 * soc : 9.1 * soc;
}
