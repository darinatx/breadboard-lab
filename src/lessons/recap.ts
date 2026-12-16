/**
 * Values for {{ROLE.key}} placeholders in lesson text (design §4; REQ-LES-015), read from
 * the final snapshot. Formatting is the UI's job. Pure.
 */
import type { EvalContext } from './evaluate.ts';
import { parseText } from './text.ts';

export interface RecapValue {
  value: number;
  unit: 'A' | 'V' | 'W' | 'Ω';
}

/** Keys: current, voltage (first pin − last pin), power, resistance. */
export function recapValues(text: string, ctx: EvalContext): Record<string, RecapValue | null> {
  const out: Record<string, RecapValue | null> = {};
  for (const p of parseText(text))
    for (const s of p) {
      if (s.kind === 'value') out[`${s.role}.${s.key}`] = valueOf(ctx, s.role, s.key);
      // Bold text keeps its placeholders as text: **{{LED1.current}}**.
      if (s.kind === 'bold')
        for (const m of s.text.matchAll(/\{\{([A-Z][A-Za-z]*[0-9]*)\.([a-z]+)\}\}/g))
          out[`${m[1]}.${m[2]}`] = valueOf(ctx, m[1]!, m[2]!);
    }
  return out;
}

function valueOf(ctx: EvalContext, role: string, key: string): RecapValue | null {
  const id = ctx.binding[role];
  const placed = id ? ctx.doc.parts[id] : undefined;
  const r = id ? ctx.snap.parts[id] : undefined;
  if (!placed || !r) return null;
  const e = ctx.catalog.variant(placed.defId);
  if (!e.ok) return null;
  switch (key) {
    case 'current':
      return r.included ? { value: Math.abs(r.current), unit: 'A' } : null;
    case 'power':
      return r.included ? { value: Math.abs(r.power), unit: 'W' } : null;
    case 'voltage': {
      const pins = e.value.def.pins;
      if (!r.included || pins.length < 2) return null;
      const v = (r.pinVoltages[pins[0]!.id] ?? 0) - (r.pinVoltages[pins[pins.length - 1]!.id] ?? 0);
      return { value: Math.abs(v), unit: 'V' };
    }
    case 'resistance': {
      const ohms = e.value.variant.params['resistance'];
      return typeof ohms === 'number' ? { value: ohms, unit: 'Ω' } : null;
    }
    default:
      return null;
  }
}
