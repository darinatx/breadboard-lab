import { describe, expect, it } from 'vitest';
import { circuit } from '../../circuit/builder.ts';
import { reverseCurrentAt4V, vfAt } from '../../../tests/helpers/junction.ts';
import { solveDoc } from '../../../tests/helpers/sim.ts';

const COLORS = [
  ['led-red', 2.0],
  ['led-yellow', 2.1],
  ['led-green', 2.2],
  ['led-blue', 3.0],
  ['led-white', 3.1],
] as const;

describe('led', () => {
  it.each(COLORS)(
    'REQ-CMP-007: %s forward voltage at 20 mA is %d V ± 0.05, rising with current',
    (defId, vf) => {
      const v5 = vfAt(defId, 0.005);
      const v20 = vfAt(defId, 0.02);
      expect(Math.abs(v20 - vf)).toBeLessThanOrEqual(0.05);
      expect(v5).toBeLessThan(v20);
    },
  );

  it.each(COLORS)('REQ-CMP-007: %s reversed at about −4 V passes < 1 µA', (defId) => {
    expect(Math.abs(reverseCurrentAt4V(defId))).toBeLessThan(1e-6);
  });

  const ledWith = (r: number, reversed = false) =>
    solveDoc(
      circuit()
        .part('B1', 'battery-9v', { '+': 'top+:1', '-': 'top-:1' })
        .part('R1', `resistor-${r}`, { '1': 'top+:5', '2': 'a10' })
        .part(
          'D1',
          'led-red',
          reversed ? { anode: 'top-:10', cathode: 'b10' } : { anode: 'b10', cathode: 'top-:10' },
        )
        .build(),
    ).parts['D1'];

  it('REQ-CMP-007: brightness = I / 20 mA, uncapped; lit at ≥ 0.5 mA', () => {
    const bright = ledWith(100);
    expect(bright?.current).toBeGreaterThan(0.02);
    expect(bright?.outputs['brightness']).toBeCloseTo((bright?.current ?? 0) / 0.02, 9);
    expect(bright?.outputs['brightness']).toBeGreaterThan(1);
    expect(bright?.outputs['lit']).toBe(true);

    const dim = ledWith(22000); // ≈ 0.32 mA
    expect(dim?.current).toBeLessThan(0.0005);
    expect(dim?.outputs['lit']).toBe(false);

    const justLit = ledWith(12000); // ≈ 0.58 mA
    expect(justLit?.current).toBeGreaterThanOrEqual(0.0005);
    expect(justLit?.outputs['lit']).toBe(true);
  });

  it('REQ-CMP-007: brightness is 0 when current is not forward', () => {
    const rev = ledWith(470, true);
    expect(rev?.outputs['brightness']).toBe(0);
    expect(rev?.outputs['lit']).toBe(false);
  });
});
