import { describe, expect, it } from 'vitest';
import { testCatalog } from '../../tests/helpers/testCatalog.ts';
import { heatShown, shownValue } from './inspectorValues.ts';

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

  it('REQ-INS-011: a part out of its circuit keeps its heat bar while it cools', () => {
    const r = (complete: boolean, heat: number, included = true) => ({ included, complete, heat });
    expect(heatShown(true, r(true, 0), false)).toBe(0);
    expect(heatShown(true, r(false, 0.4), false)).toBe(0.4);
    expect(heatShown(true, r(false, 0.4, false), false)).toBe(0.4);
    expect(heatShown(true, r(false, 0), false)).toBeNull();
    expect(heatShown(true, r(true, 0.9), true)).toBeNull();
    expect(heatShown(false, r(true, 0.4), false)).toBeNull();
    expect(heatShown(true, undefined, false)).toBeNull();
  });
});
