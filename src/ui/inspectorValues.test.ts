import { describe, expect, it } from 'vitest';
import { testCatalog } from '../../tests/helpers/testCatalog.ts';
import { shownValue } from './inspectorValues.ts';

const def = (kind: string) => {
  const d = testCatalog.def(kind);
  if (!d.ok) throw new Error(kind);
  return d.value;
};

describe('inspector values', () => {
  it('REQ-INS-010: resistors show magnitudes; polarized parts keep their sign', () => {
    expect(shownValue(def('resistor'), -7.069)).toBe(7.069);
    expect(shownValue(def('slide-switch'), -0.002)).toBe(0.002);
    expect(shownValue(def('led'), -0.5)).toBe(-0.5);
    expect(shownValue(def('diode'), 0.7)).toBe(0.7);
  });
});
