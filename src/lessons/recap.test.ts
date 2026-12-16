import { describe, expect, it } from 'vitest';
import { circuit } from '../circuit/builder.ts';
import { context, simulate } from '../../tests/helpers/lessonSim.ts';
import { recapValues } from './recap.ts';

describe('recap values', () => {
  it('REQ-LES-015: placeholders are filled from the final snapshot', () => {
    const doc = circuit()
      .part('B1', 'battery-9v', { '+': 'top+:1', '-': 'top-:1' })
      .part('R1', 'resistor-1000', { '1': 'top+:5', '2': 'a10' })
      .part('D1', 'led-red', { anode: 'b10', cathode: 'b14' })
      .wire('c14', 'top-:10')
      .build();
    const ctx = { ...context(doc, simulate(doc)), binding: { R1: 'R1', LED1: 'D1', X1: null } };
    const v = recapValues(
      'Your {{R1.resistance}} let {{LED1.current}} through, {{R1.voltage}} across it, {{R1.power}}; {{X1.current}} {{R1.colour}}',
      ctx,
    );
    expect(v['R1.resistance']).toEqual({ value: 1000, unit: 'Ω' });
    // (9 V − ≈2 V) ÷ 1 kΩ ≈ 7 mA (the battery's 1.5 Ω barely matters).
    expect(v['LED1.current']?.value).toBeCloseTo(0.007, 3);
    expect(v['R1.voltage']?.value).toBeCloseTo(7, 0);
    expect(v['R1.power']?.unit).toBe('W');
    expect(v['X1.current']).toBeNull();
    expect(v['R1.colour']).toBeNull();
    // A value inside bold text counts too.
    expect(recapValues('Held to **{{LED1.current}}**.', ctx)['LED1.current']?.value).toBeCloseTo(
      0.007,
      3,
    );
  });
});
