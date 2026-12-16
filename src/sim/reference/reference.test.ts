import { describe, expect, it } from 'vitest';
import { kcl, solveDoc } from '../../../tests/helpers/sim.ts';
import { evaluate, REFERENCE_CIRCUITS } from './circuits.ts';

describe('reference circuits', () => {
  it.each(REFERENCE_CIRCUITS.map((c) => [c.id, c] as const))(
    'REQ-SIM-005: %s matches the hand calculation within 2%',
    (_id, c) => {
      const s = solveDoc(c.doc, c.inputs);
      for (const r of evaluate(c, s)) {
        expect(r.pass, `${r.label}: expected ${r.expected}, got ${r.actual}`).toBe(true);
      }
    },
  );

  it.each(REFERENCE_CIRCUITS.map((c) => [c.id, c] as const))(
    'REQ-SIM-006: %s converges with status ok and no fallback',
    (_id, c) => {
      const s = solveDoc(c.doc, c.inputs);
      expect(s.status).toBe('ok');
      const codes = s.diagnostics.map((d) => d.code);
      expect(codes).not.toContain('gmin-stepping');
      expect(codes).not.toContain('source-stepping');
    },
  );

  it.each(REFERENCE_CIRCUITS.map((c) => [c.id, c] as const))(
    'REQ-SIM-008: %s satisfies KCL at every node',
    (_id, c) => {
      const s = solveDoc(c.doc, c.inputs);
      const { residual, tol } = kcl(c.doc, s);
      expect(residual).toBeLessThan(tol);
    },
  );

  it('REQ-SIM-007: the always-on 1e-12 S node conductance moves R2 by < 0.01%', () => {
    const c = REFERENCE_CIRCUITS.find((x) => x.id === 'R2');
    if (!c) throw new Error('R2 missing');
    const s = solveDoc(c.doc);
    const vMid = s.parts['R1']?.pinVoltages['2'] ?? NaN;
    expect(Math.abs(vMid / ((9 * 10000) / 20001.5) - 1)).toBeLessThan(1e-4);
  });

  it('REQ-SIM-010: R4 reports source-shorted for the battery; R1 reports none', () => {
    const r4 = REFERENCE_CIRCUITS.find((x) => x.id === 'R4');
    const r1 = REFERENCE_CIRCUITS.find((x) => x.id === 'R1');
    if (!r4 || !r1) throw new Error('missing');
    expect(solveDoc(r4.doc).diagnostics).toContainEqual({ code: 'source-shorted', partId: 'B1' });
    expect(solveDoc(r1.doc).diagnostics.filter((d) => d.code === 'source-shorted')).toEqual([]);
  });

  it('REQ-SIM-004: R11 resistor is not complete; R1 parts are all complete', () => {
    const get = (id: string) => REFERENCE_CIRCUITS.find((x) => x.id === id);
    const r11 = solveDoc(get('R11')?.doc ?? ({} as never));
    expect(r11.parts['R1']?.complete).toBe(false);
    const r1 = solveDoc(get('R1')?.doc ?? ({} as never));
    expect(Object.values(r1.parts).map((p) => p.complete)).toEqual([true, true, true]);
  });
});
