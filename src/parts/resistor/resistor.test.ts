import { describe, expect, it } from 'vitest';
import { circuit } from '../../circuit/builder.ts';
import { solveDoc } from '../../../tests/helpers/sim.ts';
import def, { RESISTOR_VALUES } from './def.ts';

describe('resistor', () => {
  it('REQ-CMP-005: exactly the 61 E12 values from 10 Ω to 1 MΩ', () => {
    const e12 = [10, 12, 15, 18, 22, 27, 33, 39, 47, 56, 68, 82];
    const expected = [1, 10, 100, 1e3, 1e4].flatMap((m) => e12.map((x) => x * m)).concat(1e6);
    expect(RESISTOR_VALUES).toEqual(expected);
    expect(def.variants).toHaveLength(61);
    expect(RESISTOR_VALUES[0]).toBe(10);
    expect(RESISTOR_VALUES.at(-2)).toBe(820_000);
    expect(new Set(def.variants.map((v) => v.defId)).size).toBe(61);
    expect(def.variants.map((v) => v.defId)).toContain('resistor-470');
  });

  it.each(RESISTOR_VALUES.map((r) => [r]))('REQ-CMP-005: %d Ω obeys Ohm’s law across 9 V', (r) => {
    const doc = circuit()
      .part('B1', 'battery-9v', { '+': 'top+:1', '-': 'top-:1' })
      .part('R1', `resistor-${r}`, { '1': 'top+:5', '2': 'top-:5' })
      .build();
    const s = solveDoc(doc);
    const vt = s.parts['B1']?.outputs['terminalVoltage'] as number;
    const i = s.parts['R1']?.current ?? 0;
    expect(Math.abs(i / (vt / r) - 1)).toBeLessThan(1e-3);
    expect(Math.abs((s.parts['R1']?.power ?? 0) / (i * i * r) - 1)).toBeLessThan(1e-3);
  });
});
