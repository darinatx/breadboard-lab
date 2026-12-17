/** Inspector voltage and current as shown (Phase 3 design §10). Pure. */
import type { PartDef } from '../catalog/define.ts';

/**
 * Polarized parts keep the sign (negative means reverse); parts without polarity show
 * magnitudes, since which pin is "1" is arbitrary for them.
 */
export function shownValue(def: PartDef, value: number): number {
  return def.polarized ? value : Math.abs(value);
}

/**
 * The heat the inspector's bar shows, or null for no bar (REQ-INS-011): a live part's heat, or
 * the heat of a part out of its circuit while it cools down; nothing stopped or damaged.
 */
export function heatShown(
  running: boolean,
  reading: { included: boolean; complete: boolean; heat?: number } | undefined,
  damaged: boolean,
): number | null {
  if (!running || !reading || damaged) return null;
  const heat = reading.heat ?? 0;
  if (reading.included && reading.complete) return heat;
  return heat > 0 ? heat : null;
}
