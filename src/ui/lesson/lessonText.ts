/** Text helpers for lesson surfaces (Phase 5 design §5.7). Pure. */
import type { LiveValue } from '../../lessons/evaluate.ts';
import type { RecapValue } from '../../lessons/recap.ts';
import { plainText } from '../../lessons/text.ts';
import { si } from '../format.ts';

/** 3 significant figures in panels (guidelines §5). */
export const panelValue = (v: number, unit: string) => si(v, unit, { digits: 3 });

/** "Now 14.9 mA · need 5.00 mA–10.0 mA" for a range or meter objective (REQ-LES-011). */
export function liveText(live: LiveValue): string {
  const need = `${panelValue(live.min, live.unit)}–${panelValue(live.max, live.unit)}`;
  return `Now ${panelValue(live.value, live.unit)} · need ${need}`;
}

/** A recap placeholder's value, or a dash. */
export const valueText = (v: RecapValue | null | undefined): string =>
  v ? si(v.value, v.unit, { digits: 3, trim: true }) : '—';

/** Phone strip in a steps lesson: "2/6" and the current step (design §10.6). */
export function stepStripText(
  goals: readonly { id: string; text: string }[],
  current: number,
  label: (role: string) => string,
): { count: string; text: string } {
  const g = goals[current];
  return {
    count: `${Math.min(current + 1, goals.length)}/${goals.length}`,
    text: g ? plainText(g.text, label) : 'All done',
  };
}

/** The next objective that isn't ticked, as plain text (phone strip). */
export function nextObjectiveText(
  goals: readonly { id: string; text: string }[],
  ticked: (id: string) => boolean,
  label: (role: string) => string,
): string {
  const next = goals.find((g) => !ticked(g.id));
  return next ? plainText(next.text, label) : 'All done';
}

/** The intro's step count for a steps lesson (REQ-LES-020). */
export function stepCountText(n: number): string {
  return n === 1 ? '1 step.' : `${n} steps, one at a time.`;
}
