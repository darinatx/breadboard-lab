import { describe, expect, it } from 'vitest';
import { RESISTOR_VALUES } from './def.ts';
import { BAND_HEX, bandsToOhms, resistorBands } from './bands.ts';

describe('resistor color bands', () => {
  it('REQ-CMP-010: known values encode correctly', () => {
    expect(resistorBands(470)).toEqual(['yellow', 'violet', 'brown', 'gold']);
    expect(resistorBands(10)).toEqual(['brown', 'black', 'black', 'gold']);
    expect(resistorBands(4700)).toEqual(['yellow', 'violet', 'red', 'gold']);
    expect(resistorBands(1_000_000)).toEqual(['brown', 'black', 'green', 'gold']);
  });

  it.each(RESISTOR_VALUES.map((r) => [r]))(
    'REQ-CMP-010: %d Ω bands decode back to the same value',
    (r) => {
      expect(bandsToOhms(resistorBands(r))).toBeCloseTo(r, 6);
    },
  );
});

describe('resistor bin swatch', () => {
  it('REQ-INT-001, REQ-CMP-010: each value shows its four bands and short label', async () => {
    const { default: def } = await import('./def.ts');
    const v470 = def.variants.find((v) => v.defId === 'resistor-470');
    expect(v470?.short).toBe('470 Ω');
    expect(v470?.swatch).toEqual(
      ['yellow', 'violet', 'brown', 'gold'].map((c) => BAND_HEX[c as keyof typeof BAND_HEX]),
    );
    expect(def.defaultVariant).toBe('resistor-470');
    for (const v of def.variants) expect(v.swatch).toHaveLength(4);
  });
});
