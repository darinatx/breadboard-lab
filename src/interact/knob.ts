/**
 * A pot's knob on the board (REQ-CMP-015; Phase 7a design §5.7, §5.8): dragging turns it by
 * pointer travel, arrow keys step it while the part is selected. Inputs aren't edits, so nothing
 * here goes to undo. Which input a knob turns is the def's `knob` number input (ADR-006).
 */
import type { PartDef } from '../catalog/define.ts';
import { normalizeInput } from '../catalog/inputs.ts';
import type { AppStore } from '../store/appStore.ts';
import { nudge, type NumberInput } from '../ui/slider.ts';

/** Pointer travel (right + up) for the knob's whole range. */
export const KNOB_TRAVEL_PX = 200;

/** The input the part's knob turns, or null for a part without one. */
export function knobInputOf(def: PartDef): NumberInput | null {
  return (def.inputs ?? []).find((i): i is NumberInput => i.type === 'number' && !!i.knob) ?? null;
}

/** The value after `travel` pixels from a press that started at `start`. */
export function knobValue(d: NumberInput, start: number, travel: number): number {
  const v = start + (travel / KNOB_TRAVEL_PX) * (d.max - d.min);
  return normalizeInput(d, v) as number;
}

/** A part's knob input, with its current value. */
export function knobOf(
  store: AppStore,
  partId: string,
): { partId: string; input: NumberInput; value: number } | null {
  const part = store.editor.doc.value.parts[partId];
  const entry = part ? store.catalog.variant(part.defId) : null;
  if (!entry?.ok) return null;
  const input = knobInputOf(entry.value.def);
  if (!input) return null;
  const cur = store.sim.inputOf(partId, input.key);
  return { partId, input, value: typeof cur === 'number' ? cur : input.default };
}

/** The selected part's knob, if the selection is one part with a knob. */
export function selectedKnob(store: AppStore): ReturnType<typeof knobOf> {
  const sel = store.editor.selection.value;
  return sel?.kind === 'part' ? knobOf(store, sel.id) : null;
}

const ARROW_STEP: Record<string, number> = {
  ArrowUp: 1,
  ArrowRight: 1,
  ArrowDown: -1,
  ArrowLeft: -1,
};

/** Arrow keys on a selected part with a knob: one step each; false for anything else. */
export function turnSelectedKnob(store: AppStore, key: string): boolean {
  const dir = ARROW_STEP[key];
  if (dir === undefined) return false;
  const k = selectedKnob(store);
  if (!k) return false;
  store.sim.setInput(k.partId, k.input.key, nudge(k.input, k.value, dir));
  return true;
}
