import { describe, expect, it } from 'vitest';
import { circuit } from '../../circuit/builder.ts';
import { solveDoc } from '../../../tests/helpers/sim.ts';

/** 9 V straight across the switch's common and one throw (only the internal resistances limit it). */
const across = (throwPin: 'a' | 'b', position: 'a' | 'b') =>
  solveDoc(
    circuit()
      .part('B1', 'battery-9v', { '+': 'top+:1', '-': 'top-:1' })
      .part('S1', 'slide-switch-spdt', { a: 'a40', common: 'a41', b: 'a42' })
      .wire('top+:5', 'b41')
      .wire(throwPin === 'a' ? 'b40' : 'b42', 'top-:5')
      .build(),
    [['S1', 'position', position]],
  );

describe('slide switch', () => {
  it.each([['a'], ['b']] as const)(
    'REQ-CMP-008: position %s connects common to that throw at 0.05 Ω',
    (pos) => {
      const s = across(pos, pos);
      const i = s.parts['B1']?.current ?? 0;
      const vDrop =
        (s.parts['S1']?.pinVoltages['common'] ?? 0) - (s.parts['S1']?.pinVoltages[pos] ?? 0);
      expect(Math.abs(vDrop / i / 0.05 - 1)).toBeLessThan(0.01);
    },
  );

  it.each([
    ['a', 'b'],
    ['b', 'a'],
  ] as const)('REQ-CMP-008: in position %s, the other throw %s carries < 1 nA', (pos, other) => {
    const s = across(other, pos);
    expect(Math.abs(s.parts['B1']?.current ?? 1)).toBeLessThan(1e-9);
  });
});
