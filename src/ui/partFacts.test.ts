import { describe, expect, it } from 'vitest';
import { catalog } from '../catalog/index.ts';
import { partFacts } from './partFacts.ts';

const entry = (id: string) => {
  const e = catalog.variant(id);
  if (!e.ok) throw new Error(id);
  return e.value;
};

describe('part facts', () => {
  it('REQ-INT-003, REQ-UI-007: key values come from variant params, as label and value rows', () => {
    const led = entry('led-red');
    expect(partFacts(led.def, led.variant)).toContainEqual({
      label: 'Forward voltage',
      value: '2 V at 20 mA',
    });
    const b = entry('battery-9v');
    expect(partFacts(b.def, b.variant)).toEqual([
      { label: 'Voltage', value: '9 V' },
      { label: 'Internal resistance', value: '1.5 Ω' },
      { label: 'Max current', value: '1 A' },
      { label: 'Capacity', value: '500 mAh' },
    ]);
  });
});
