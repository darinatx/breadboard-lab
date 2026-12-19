/** Inspector voltage and current as shown (Phase 3 design §10). Pure. */
import type { InputDef, PartDef } from '../catalog/define.ts';
import type { CardContext, CardInfo, PartVisual } from '../render/visual.ts';
import type { Damage, PartReading } from '../sim/snapshot.ts';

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

/** Voltage across a part with two or more pins: first pin − second pin; null without both. */
export function acrossOf(
  def: { pins: readonly { id: string }[] },
  reading: { pinVoltages: Record<string, number> } | undefined,
): number | null {
  const first = def.pins[0]?.id;
  const second = def.pins[1]?.id;
  if (!reading || first === undefined || second === undefined) return null;
  return (reading.pinVoltages[first] ?? 0) - (reading.pinVoltages[second] ?? 0);
}

/** Why a part has no live values, in the inspector's words, or null when it has (REQ-INS-010). */
export function partStatus(
  running: boolean,
  reading: { included: boolean; complete: boolean } | undefined,
): string | null {
  if (!running) return 'Simulation stopped';
  if (!reading) return 'Waiting for the simulation…';
  if (!reading.included) return 'Not plugged in';
  if (!reading.complete) return 'Not part of a complete circuit';
  return null;
}

/** Damage as the inspector names it (REQ-FAIL-012). */
export const DAMAGE_TEXT: Record<Damage['kind'], string> = {
  'burned-out': 'Burned out',
  overheated: 'Overheated',
  blown: 'Blown',
  vented: 'Burst',
};

/** The part's slider inputs, in the def's order (REQ-INS-025). */
export function numberInputs(def: PartDef): Extract<InputDef, { type: 'number' }>[] {
  return (def.inputs ?? []).filter((i) => i.type === 'number');
}

/**
 * The part's own card lines (Phase 7a design §2): from the latest reading, running or stopped,
 * so a stopped capacitor still shows its charge (REQ-SIM-022); none for a damaged part.
 */
export function cardShown(
  visual: Pick<PartVisual, 'card'> | null | undefined,
  reading: PartReading | undefined,
  ctx: CardContext,
  damaged: boolean,
): CardInfo | null {
  if (damaged || !reading || !visual?.card) return null;
  return visual.card(reading, ctx);
}
