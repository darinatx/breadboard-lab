import { describe, expect, it } from 'vitest';
import { companion } from './capacitance.ts';

const p = { c: 1e-4, esr: 0.01, gLeak: 0 };

describe('capacitor companion (Phase 7a design §5.3)', () => {
  it('REQ-SIM-019: backward Euler and trapezoidal follow their textbook forms', () => {
    const st = new Float64Array([2, 0.01]);
    const be = companion(p, { method: 'be', h: 1e-4 }, st);
    expect(1 / be.g).toBeCloseTo(1 + 0.01, 12);
    expect(be.vEq).toBe(2);
    const tr = companion(p, { method: 'trap', h: 1e-4 }, st);
    expect(1 / tr.g).toBeCloseTo(0.5 + 0.01, 12);
    expect(tr.vEq).toBeCloseTo(2 + (0.01 * 1e-4) / 2e-4, 12);
  });

  it('REQ-SIM-022: hold is the stored voltage behind the ESR; open and dc conduct nothing', () => {
    const st = new Float64Array([5, 0]);
    expect(companion(p, { method: 'hold', h: 0 }, st)).toEqual({ g: 100, vEq: 5 });
    expect(companion(p, { method: 'open', h: 0 }, st).g).toBe(0);
    expect(companion(p, { method: 'dc', h: 0 }, st).g).toBe(0);
  });
});
