import { describe, expect, it } from 'vitest';
import { testCatalog } from '../../tests/helpers/testCatalog.ts';
import { placingText } from './placingText.ts';

const def = (kind: string) => {
  const d = testCatalog.def(kind);
  if (!d.ok) throw new Error(kind);
  return d.value;
};

describe('placing banner', () => {
  it('REQ-INT-004: the banner names the leg to place next', () => {
    const wide = { phone: false };
    expect(placingText(def('led'), null, wide)).toBe('Tap where the anode (+, long leg) goes');
    expect(placingText(def('led'), 'd34', wide)).toBe(
      'Now tap where the cathode (−, short leg) goes (Enter: usual layout)',
    );
    expect(placingText(def('resistor'), null, wide)).toBe('Tap where the first leg goes');
    expect(placingText(def('resistor'), 'c30', { phone: true })).toBe(
      'Now tap where the other leg goes, or c30 again',
    );
    expect(placingText(def('battery'), null, wide)).toBe('Tap where the + lead goes');
    expect(placingText(def('pushbutton'), null, wide)).toBe(
      'Tap the board to place it (R rotates)',
    );
  });
});
