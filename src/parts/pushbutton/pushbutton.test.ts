import { describe, expect, it } from 'vitest';
import { circuit } from '../../circuit/builder.ts';
import { solveDoc } from '../../../tests/helpers/sim.ts';

const PINS = { '1a': 'b20', '1b': 'f20', '2a': 'b22', '2b': 'f22' } as const;

const rig = (fromHole: string, toHole: string, pressed: boolean) =>
  solveDoc(
    circuit()
      .part('B1', 'battery-9v', { '+': 'top+:1', '-': 'top-:1' })
      .part('S1', 'pushbutton-tactile', PINS)
      .wire('top+:5', fromHole)
      .wire(toHole, 'top-:5')
      .build(),
    [['S1', 'pressed', pressed]],
  );

const resistance = (s: ReturnType<typeof rig>, a: string, b: string) => {
  const p = s.parts['S1'];
  return ((p?.pinVoltages[a] ?? 0) - (p?.pinVoltages[b] ?? 0)) / (s.parts['B1']?.current ?? 1);
};

describe('pushbutton', () => {
  it('REQ-CMP-009: released, 1a–1b is 0.05 Ω and side 1 ↔ side 2 carries < 1 nA', () => {
    expect(Math.abs(resistance(rig('a20', 'g20', false), '1a', '1b') / 0.05 - 1)).toBeLessThan(
      0.01,
    );
    expect(Math.abs(rig('a20', 'a22', false).parts['B1']?.current ?? 1)).toBeLessThan(1e-9);
  });

  it('REQ-CMP-009: pressed, side 1 ↔ side 2 is 0.05 Ω', () => {
    expect(Math.abs(resistance(rig('a20', 'a22', true), '1a', '2a') / 0.05 - 1)).toBeLessThan(0.01);
  });
});
