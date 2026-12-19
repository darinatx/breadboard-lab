import { describe, expect, it } from 'vitest';
import { testCatalog } from '../../tests/helpers/testCatalog.ts';
import type { PartReading } from '../sim/snapshot.ts';
import type { PartVisual } from '../render/visual.ts';
import { cardShown, heatShown, numberInputs, shownValue } from './inspectorValues.ts';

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

describe('part card extras (REQ-INS-025, REQ-SIM-022)', () => {
  it('REQ-INS-025: the card has one slider per number input, in the def order', () => {
    expect(numberInputs(def('potentiometer')).map((i) => i.key)).toEqual(['position']);
    expect(numberInputs(def('bench-supply')).map((i) => i.key)).toEqual(['voltage', 'limit']);
    expect(numberInputs(def('pushbutton'))).toEqual([]);
    expect(numberInputs(def('resistor'))).toEqual([]);
  });

  it('REQ-SIM-022: card lines come from the latest reading, stopped too; none when damaged', () => {
    const reading = { outputs: { voltage: 4 } } as unknown as PartReading;
    const visual = {
      card: (r: PartReading, c: { running: boolean }) => ({
        tiles: [{ key: 'v', label: String(c.running), value: String(r.outputs['voltage']) }],
      }),
    } as unknown as PartVisual;
    const ctx = { variant: def('resistor').variants[0]!, inputs: {} };
    expect(cardShown(visual, reading, { ...ctx, running: false }, false)?.tiles).toEqual([
      { key: 'v', label: 'false', value: '4' },
    ]);
    expect(cardShown(visual, reading, { ...ctx, running: true }, true)).toBeNull();
    expect(cardShown(visual, undefined, { ...ctx, running: true }, false)).toBeNull();
    expect(cardShown(null, reading, { ...ctx, running: true }, false)).toBeNull();
  });
});
