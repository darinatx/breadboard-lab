import { describe, expect, it } from 'vitest';
import { reverseCurrentAt5V, vfAt } from '../../../tests/helpers/junction.ts';

describe('diode', () => {
  it('REQ-CMP-006: forward voltage 0.70 ± 0.03 V at 10 mA, rising with current', () => {
    const v1 = vfAt('diode-1n4001', 0.001);
    const v10 = vfAt('diode-1n4001', 0.01);
    const v100 = vfAt('diode-1n4001', 0.1);
    expect(Math.abs(v10 - 0.7)).toBeLessThanOrEqual(0.03);
    expect(v1).toBeLessThan(v10);
    expect(v100).toBeGreaterThan(v10);
  });

  it('REQ-CMP-006: reversed at about −5 V, |current| < 1 µA', () => {
    expect(Math.abs(reverseCurrentAt5V('diode-1n4001'))).toBeLessThan(1e-6);
  });
});
