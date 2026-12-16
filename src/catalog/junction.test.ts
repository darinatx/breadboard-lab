import { describe, expect, it } from 'vitest';
import { circuit } from '../circuit/builder.ts';
import { solveDoc } from '../../tests/helpers/sim.ts';
import { testCatalog } from '../../tests/helpers/testCatalog.ts';
import { createJunction, VT } from './junction.ts';

const base = { vRef: 2.0, iRef: 0.02, n: 2, rs: 2 };

describe('junction reverse breakdown', () => {
  it('REQ-FAIL-005: without bv a reversed junction only leaks', () => {
    const j = createJunction(base);
    expect(Math.abs(j.current(-9))).toBeLessThan(1e-10);
  });

  it('REQ-FAIL-005: with bv the junction conducts in reverse beyond it, 1 mA at −bv', () => {
    const j = createJunction({ ...base, bv: 5 });
    expect(Math.abs(j.current(-4))).toBeLessThan(1e-9);
    expect(j.current(-5)).toBeCloseTo(-1e-3, 6);
    const nvt = 2 * VT;
    expect(j.current(-5.2)).toBeCloseTo(-1e-3 * Math.exp(0.2 / nvt), 5);
    // Forward behaviour is unchanged.
    expect(j.current(1.9)).toBeCloseTo(createJunction(base).current(1.9), 12);
  });

  it('REQ-FAIL-005: a backwards LED with 470 Ω on 9 V passes ≈ 8.2 mA in reverse and stays dark', () => {
    const s = solveDoc(
      circuit()
        .part('B1', 'battery-9v', { '+': 'top+:1', '-': 'top-:1' })
        .part('R1', 'resistor-470', { '1': 'top+:5', '2': 'a10' })
        .part('D1', 'led-red', { anode: 'b12', cathode: 'b10' })
        .wire('c12', 'top-:10')
        .build(),
    );
    expect(s.status).toBe('ok');
    const i = s.parts['D1']?.current ?? 0;
    expect(i).toBeLessThan(-0.007);
    expect(i).toBeGreaterThan(-0.009);
    expect(s.parts['D1']?.outputs['lit']).toBe(false);
  });

  it('REQ-FAIL-005: a backwards LED straight across 9 V breaks down hard; a backwards 1N4001 does not', () => {
    const across = (defId: string) =>
      solveDoc(
        circuit()
          .part('B1', 'battery-9v', { '+': 'top+:1', '-': 'top-:1' })
          .part('D1', defId, { anode: 'a12', cathode: 'a10' })
          .wire('b10', 'top+:5')
          .wire('b12', 'top-:10')
          .build(),
      );
    const led = across('led-red');
    expect(led.status).toBe('ok');
    expect(led.parts['D1']?.current ?? 0).toBeLessThan(-0.5);
    const diode = across('diode-1n4001');
    expect(diode.status).toBe('ok');
    expect(Math.abs(diode.parts['D1']?.current ?? 1)).toBeLessThan(1e-6);
  });

  it('REQ-FAIL-001, REQ-FAIL-005: a part with a reverse-voltage rating models breakdown at it', () => {
    for (const e of testCatalog.variants()) {
      const vr = e.def.ratings?.maxReverseVoltage;
      if (vr !== undefined) expect(e.variant.params['bv'], e.variant.defId).toBe(vr);
    }
  });
});
