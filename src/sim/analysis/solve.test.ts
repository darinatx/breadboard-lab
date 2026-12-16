import { describe, expect, it } from 'vitest';
import { circuit } from '../../circuit/builder.ts';
import { solveDoc } from '../../../tests/helpers/sim.ts';
import { REFERENCE_CIRCUITS } from '../reference/circuits.ts';
import { createSystem, solveDense } from '../mna/dense.ts';

const finite = (s: ReturnType<typeof solveDoc>) =>
  s.nodeVoltages.every(Number.isFinite) &&
  Object.values(s.parts).every(
    (p) =>
      Number.isFinite(p.current) &&
      Number.isFinite(p.power) &&
      Object.values(p.pinVoltages).every(Number.isFinite) &&
      Object.values(p.pinCurrents).every(Number.isFinite),
  );

describe('solver', () => {
  it('REQ-SIM-006: dense LU solves a small system and reports singular ones as null', () => {
    const s = createSystem(2);
    s.a.set([2, 1, 1, 3]);
    s.b.set([3, 5]);
    const x = solveDense(s);
    expect(x?.[0]).toBeCloseTo(0.8, 12);
    expect(x?.[1]).toBeCloseTo(1.4, 12);
    const singular = createSystem(2);
    singular.a.set([1, 1, 1, 1]);
    expect(solveDense(singular)).toBeNull();
  });

  it.each(REFERENCE_CIRCUITS.filter((c) => /R1$|R6|R7/.test(c.id)).map((c) => [c.id, c] as const))(
    'REQ-SIM-006: with Newton–Raphson forced to fail, %s runs the fallback chain and reports it',
    (_id, c) => {
      const s = solveDoc(c.doc, c.inputs, { maxIterations: 1 });
      const codes = s.diagnostics.map((d) => d.code);
      expect(['ok', 'not-converged']).toContain(s.status);
      if (s.status === 'ok')
        expect(codes.some((x) => x === 'gmin-stepping' || x === 'source-stepping')).toBe(true);
      else expect(codes).toContain('not-converged');
      expect(finite(s)).toBe(true);
    },
  );

  it('REQ-SIM-007: floating parts, self-shorted parts and unpowered islands solve with finite values', () => {
    const s = solveDoc(
      circuit()
        .part('B1', 'battery-9v', { '+': 'top+:1', '-': 'top-:1' })
        .part('R1', 'resistor-470', { '1': 'top+:5', '2': 'top-:5' })
        .part('F1', 'resistor-1000', { '1': 'a30', '2': 'a31' })
        .part('S1', 'resistor-1000', { '1': 'a40', '2': 'b40' })
        .part('D9', 'led-blue', { anode: 'a50', cathode: 'a51' })
        .part('R9', 'resistor-1000', { '1': 'b51', '2': 'b50' })
        .build(),
    );
    expect(s.status).toBe('ok');
    expect(finite(s)).toBe(true);
    for (const id of ['F1', 'S1', 'D9', 'R9'])
      expect(Math.abs(s.parts[id]?.current ?? 1)).toBeLessThan(1e-9);
  });
});
