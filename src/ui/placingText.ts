/** Mode-banner text while placing a part (REQ-INT-004). Pure. */
import type { PartDef, PinDef } from '../catalog/define.ts';

/** "anode (+, long leg)", "+ lead", or "first leg" when the pin label is just a number. */
export function legName(def: PartDef, pin: PinDef | undefined, index: number): string {
  const label = pin?.label ?? '';
  if (/^\d*$/.test(label)) return index === 0 ? 'first leg' : 'other leg';
  if (def.flexibleLeads) return `${label} lead`;
  return label.charAt(0).toLowerCase() + label.slice(1);
}

export function placingText(
  def: PartDef | null,
  first: string | null,
  opts: { phone: boolean },
): string {
  if (!def || def.pins.length !== 2)
    return `Tap the board to place it${opts.phone ? '' : ' (R rotates)'}`;
  if (first === null) return `Tap where the ${legName(def, def.pins[0], 0)} goes`;
  const next = `Now tap where the ${legName(def, def.pins[1], 1)} goes`;
  return opts.phone ? `${next}, or ${first} again` : `${next} (Enter: usual layout)`;
}
