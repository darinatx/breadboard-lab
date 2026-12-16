import { describe, expect, it } from 'vitest';
import { chargeVoltageFactor, coulombs } from './charge.ts';

describe('battery charge', () => {
  it('REQ-FAIL-009: open-circuit voltage sags gently, then drops to 0 V when empty', () => {
    expect(chargeVoltageFactor(1)).toBeCloseTo(1, 12);
    expect(chargeVoltageFactor(0.5)).toBeCloseTo(0.95, 12);
    expect(chargeVoltageFactor(0.1)).toBeCloseTo(0.91, 12);
    expect(chargeVoltageFactor(0.05)).toBeCloseTo(0.455, 12);
    expect(chargeVoltageFactor(0)).toBe(0);
    expect(chargeVoltageFactor(-1)).toBe(0);
    expect(chargeVoltageFactor(2)).toBe(1);
  });

  it('REQ-FAIL-009: capacity in mAh becomes coulombs', () => {
    expect(coulombs(500)).toBeCloseTo(1800, 12);
    expect(coulombs(2000)).toBeCloseTo(7200, 12);
  });
});
