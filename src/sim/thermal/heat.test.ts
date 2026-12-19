import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { advanceHeat, loadOf, timeToFail } from './heat.ts';

describe('heat', () => {
  it('REQ-FAIL-002: load is (I/Imax)² for current ratings and P/Pmax for power ratings', () => {
    expect(loadOf({ maxCurrent: 0.02 }, { current: 0.04, power: 0.08 })).toBeCloseTo(4, 12);
    expect(loadOf({ maxCurrent: 0.02 }, { current: -0.01, power: 0.05 })).toBeCloseTo(0.25, 12);
    expect(loadOf({ maxPower: 0.25 }, { current: 0.1, power: 0.5 })).toBeCloseTo(2, 12);
    expect(loadOf({ maxCurrent: 1, maxPower: 0.5 }, { current: 0.5, power: 1 })).toBeCloseTo(2, 12);
    expect(loadOf({ maxReverseVoltage: 5 }, { current: 9, power: 9 })).toBe(0);
    expect(loadOf({}, { current: 9, power: 9 })).toBe(0);
  });

  it('REQ-FAIL-021, REQ-FAIL-022: voltage ratings load (V/Vmax)² forward and (V/Vrev)² reverse', () => {
    const can = { maxWorkingVoltage: 16, maxReverseWorkingVoltage: 1 };
    expect(loadOf(can, { current: 0, power: 0, voltage: 20 })).toBeCloseTo(1.5625, 12);
    expect(loadOf(can, { current: 0, power: 0, voltage: 15 })).toBeLessThan(1);
    expect(loadOf(can, { current: 0, power: 0, voltage: -9 })).toBeCloseTo(81, 12);
    expect(loadOf(can, { current: 0, power: 0, voltage: -0.5 })).toBeCloseTo(0.25, 12);
    expect(loadOf({ maxWorkingVoltage: 50 }, { current: 0, power: 0, voltage: -60 })).toBe(0);
    expect(loadOf(can, { current: 0, power: 0 })).toBe(0);
  });

  it('REQ-FAIL-002: heat follows the exact solution of dH/dt = (s − H)/τ', () => {
    expect(advanceHeat(0, 4, 5, 0.5)).toBeCloseTo(4 * (1 - Math.exp(-0.1)), 12);
    expect(advanceHeat(1, 0, 5, 5)).toBeCloseTo(Math.exp(-1), 12);
    expect(advanceHeat(0.3, 0.3, 5, 100)).toBeCloseTo(0.3, 12);
    expect(advanceHeat(0.7, 2, 5, 0)).toBe(0.7);
  });

  it('REQ-FAIL-002: at or below the rating a part never fails', () => {
    expect(timeToFail(0, 1, 5)).toBe(Infinity);
    expect(timeToFail(0.9, 0.55, 5)).toBe(Infinity);
    expect(timeToFail(0, 0, 5)).toBe(Infinity);
    // The approved calibration (Phase 4 design §4).
    expect(advanceHeat(0, 0.55, 5, 600)).toBeLessThan(1);
  });

  it('REQ-FAIL-002: the calibration table — brief overloads survive, sustained ones fail', () => {
    const led2x = timeToFail(0, 4, 5);
    expect(advanceHeat(0, 4, 5, 0.5)).toBeLessThan(1); // survives a 0.5 s pulse
    expect(led2x).toBeCloseTo(5 * Math.log(4 / 3), 12); // 1.44 s
    expect(led2x).toBeLessThan(60);
    expect(timeToFail(0, (1.97 / 0.02) ** 2, 5)).toBeLessThan(1); // no resistor
    expect(timeToFail(0, 0.786 / 0.25, 5)).toBeLessThan(30); // 100 Ω across 9 V
    expect(timeToFail(0, 36, 5)).toBeLessThan(10); // battery short
    expect(timeToFail(0, (3.6 / 0.25) ** 2, 0.5)).toBeLessThan(0.1); // fuse in a short
    expect(timeToFail(0, 4, 0.5)).toBeLessThan(5); // fuse at 2×
    // Already at the limit fails at once.
    expect(timeToFail(1, 2, 5)).toBe(0);
  });

  it('REQ-FAIL-002: heat falls back below 0.01 within 30 s after an overload', () => {
    expect(advanceHeat(1, 0, 5, 30)).toBeLessThan(0.01);
  });

  it('REQ-FAIL-002: time to fail strictly decreases as the load increases (property)', () => {
    fc.assert(
      fc.property(
        fc.double({ min: 1.001, max: 1e6, noNaN: true }),
        fc.double({ min: 1.001, max: 1e6, noNaN: true }),
        fc.double({ min: 0, max: 0.99, noNaN: true }),
        fc.double({ min: 0.1, max: 20, noNaN: true }),
        (a, b, h0, tau) => {
          fc.pre(Math.abs(a - b) / Math.max(a, b) > 1e-9);
          const [lo, hi] = a < b ? [a, b] : [b, a];
          expect(timeToFail(h0, hi, tau)).toBeLessThan(timeToFail(h0, lo, tau));
        },
      ),
      { seed: 4, numRuns: 500 },
    );
  });

  it('REQ-FAIL-002: advancing by the time to fail lands on 1', () => {
    for (const s of [1.5, 4, 36, 1e4]) {
      const t = timeToFail(0.2, s, 5);
      expect(advanceHeat(0.2, s, 5, t)).toBeCloseTo(1, 9);
    }
  });
});
