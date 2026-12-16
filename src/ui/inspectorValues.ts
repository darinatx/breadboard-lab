/** Inspector voltage and current as shown (Phase 3 design §10). Pure. */
import type { PartDef } from '../catalog/define.ts';

/**
 * Polarized parts keep the sign (negative means reverse); parts without polarity show
 * magnitudes, since which pin is "1" is arbitrary for them.
 */
export function shownValue(def: PartDef, value: number): number {
  return def.polarized ? value : Math.abs(value);
}
