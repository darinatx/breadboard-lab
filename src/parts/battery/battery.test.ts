import { describe, expect, it } from 'vitest';
import { circuit } from '../../circuit/builder.ts';
import { solveDoc } from '../../../tests/helpers/sim.ts';

const VARIANTS = [
  ['battery-9v', 9, 1.5],
  ['battery-aa2', 3, 0.3],
  ['battery-aa4', 6, 0.6],
] as const;

describe('battery', () => {
  it.each(VARIANTS)('REQ-CMP-004: %s open-circuit voltage is nominal', (defId, v) => {
    // A 1 MΩ "voltmeter" load keeps the circuit closed but draws ~nothing.
    const doc = circuit()
      .part('B1', defId, { '+': 'top+:1', '-': 'top-:1' })
      .part('R1', 'resistor-1000000', { '1': 'top+:5', '2': 'top-:5' })
      .build();
    const s = solveDoc(doc);
    expect(s.parts['B1']?.outputs['terminalVoltage']).toBeCloseTo(v, 2);
    expect(Math.abs((s.parts['B1']?.pinVoltages['+'] ?? 0) / v - 1)).toBeLessThan(1e-3);
  });

  it.each(VARIANTS)('REQ-CMP-004: %s with 100 Ω load and readings', (defId, v, r) => {
    const doc = circuit()
      .part('B1', defId, { '+': 'top+:1', '-': 'top-:1' })
      .part('R1', 'resistor-100', { '1': 'top+:5', '2': 'top-:5' })
      .build();
    const s = solveDoc(doc);
    const b = s.parts['B1'];
    const vt = (v * 100) / (100 + r);
    const i = v / (100 + r);
    expect(Math.abs((b?.outputs['terminalVoltage'] as number) / vt - 1)).toBeLessThan(1e-3);
    expect(Math.abs((b?.current ?? 0) / i - 1)).toBeLessThan(1e-3);
    expect(Math.abs((b?.power ?? 0) / (vt * i) - 1)).toBeLessThan(1e-3);
    expect(Math.abs((b?.outputs['internalPower'] as number) / (i * i * r) - 1)).toBeLessThan(1e-3);
    expect(b?.pinVoltages['-']).toBe(0);
  });
});
