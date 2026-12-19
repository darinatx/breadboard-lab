import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { ratingsOf, type InputDef } from './define.ts';
import { cardRatings, inputIndex, inputFromIndex, normalizeInput } from './inputs.ts';
import { testCatalog } from '../../tests/helpers/testCatalog.ts';

const knob: InputDef = {
  key: 'position',
  label: 'Position',
  type: 'number',
  min: 0,
  max: 100,
  step: 1,
  default: 50,
  unit: '%',
};
const volts: InputDef = {
  key: 'voltage',
  label: 'Voltage',
  type: 'number',
  min: 0,
  max: 15,
  step: 0.1,
  default: 5,
  unit: 'V',
};
const press: InputDef = { key: 'pressed', label: 'Pressed', type: 'boolean', default: false };
const pos: InputDef = {
  key: 'position',
  label: 'Position',
  type: 'enum',
  values: ['a', 'b'],
  default: 'a',
};

describe('slider inputs (Phase 7a design §5.8)', () => {
  it('REQ-INS-025: numbers are snapped to the step and clamped to the range', () => {
    expect(normalizeInput(knob, 42.4)).toBe(42);
    expect(normalizeInput(knob, -5)).toBe(0);
    expect(normalizeInput(knob, 500)).toBe(100);
    expect(normalizeInput(volts, 12.34)).toBe(12.3);
    expect(normalizeInput(volts, 0.1 + 0.2)).toBe(0.3);
  });

  it('REQ-INS-025: non-numbers and non-finite numbers are refused', () => {
    expect(normalizeInput(knob, 'x')).toBeNull();
    expect(normalizeInput(knob, true)).toBeNull();
    expect(normalizeInput(knob, Number.NaN)).toBeNull();
    expect(normalizeInput(knob, Number.POSITIVE_INFINITY)).toBeNull();
  });

  it('REQ-INS-025: boolean and enum inputs keep their exact checks', () => {
    expect(normalizeInput(press, true)).toBe(true);
    expect(normalizeInput(press, 1)).toBeNull();
    expect(normalizeInput(pos, 'b')).toBe('b');
    expect(normalizeInput(pos, 'c')).toBeNull();
  });

  it('REQ-INS-025: a value survives the link step index exactly', () => {
    fc.assert(
      fc.property(fc.double({ min: -10, max: 30, noNaN: true }), (raw) => {
        const v = normalizeInput(volts, raw) as number;
        expect(inputFromIndex(volts, inputIndex(volts, v))).toBe(v);
        expect(normalizeInput(volts, v)).toBe(v);
      }),
    );
  });
});

describe('limits as set (Phase 7a design §2, Limits as set)', () => {
  const variantOf = (defId: string) => {
    const e = testCatalog.variant(defId);
    if (!e.ok) throw new Error(defId);
    return e.value;
  };

  it('REQ-CMP-019, REQ-INS-011: the bench supply card compares current with its limit as set, not the 1 A rating', () => {
    const { def, variant } = variantOf('bench-supply-15v');
    expect(ratingsOf(def, variant).maxCurrent).toBe(1);
    expect(cardRatings(def, variant, { voltage: 9, limit: 0.01 }).maxCurrent).toBe(0.01);
    expect(cardRatings(def, variant, { limit: 0.25 }).maxCurrent).toBe(0.25);
  });

  it('REQ-CMP-019: unset, the limit is its default; out of range or not a number, it is clamped or the default', () => {
    const { def, variant } = variantOf('bench-supply-15v');
    expect(cardRatings(def, variant, {}).maxCurrent).toBe(0.5);
    expect(cardRatings(def, variant).maxCurrent).toBe(0.5);
    expect(cardRatings(def, variant, { limit: 5 }).maxCurrent).toBe(1);
    expect(cardRatings(def, variant, { limit: 0 }).maxCurrent).toBe(0.01);
    expect(cardRatings(def, variant, { limit: 'x' }).maxCurrent).toBe(0.5);
  });

  it('REQ-CMP-020, REQ-INS-011: parts whose inputs set no rating keep their rated values (the USB cut-off, a pot, an LED)', () => {
    for (const id of ['usb-5v', 'pot-10k', 'led-red', 'resistor-220']) {
      const { def, variant } = variantOf(id);
      expect(cardRatings(def, variant, { position: 30 })).toEqual(ratingsOf(def, variant));
    }
    const usb = variantOf('usb-5v');
    expect(cardRatings(usb.def, usb.variant).maxCurrent).toBe(0.5);
  });

  it('REQ-CMP-019: only the bench supply’s current limit names a rating', () => {
    const named = testCatalog
      .kinds()
      .flatMap((d) =>
        (d.inputs ?? []).flatMap((i) =>
          i.type === 'number' && i.rating ? [`${d.kind}.${i.key}→${i.rating}`] : [],
        ),
      );
    expect(named).toEqual(['bench-supply.limit→maxCurrent']);
  });
});
