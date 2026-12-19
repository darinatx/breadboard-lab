import { describe, expect, it } from 'vitest';
import { testCatalog } from '../../../tests/helpers/testCatalog.ts';
import { byAttr, cardOf, renderPart } from '../../../tests/helpers/visual.ts';
import { capCode, capWords } from './def.ts';

describe('ceramic capacitor', () => {
  it('REQ-CMP-013: values 1 nF to 1 µF in E6 steps, coded in pF, rated 50 V, not polarized', () => {
    const vs = testCatalog.variants().filter((e) => e.def.kind === 'capacitor-ceramic');
    expect(vs).toHaveLength(19);
    const cs = vs.map((e) => Number(e.variant.params['capacitance']));
    expect(Math.min(...cs)).toBeCloseTo(1e-9, 15);
    expect(Math.max(...cs)).toBeCloseTo(1e-6, 12);
    expect(capCode(1e-7)).toBe('104');
    expect(capCode(4.7e-9)).toBe('472');
    expect(capCode(1e-6)).toBe('105');
    expect(capWords(1e-7)).toBe('100 nF');
    expect(capWords(2.2e-9)).toBe('2.2 nF');
    expect(capWords(1e-6)).toBe('1 µF');
    const def = vs[0]!.def;
    expect(def.polarized).toBeFalsy();
    expect(def.ratings?.maxWorkingVoltage).toBe(50);
  });

  it('REQ-CMP-013: the body shows its three-digit code', () => {
    const els = renderPart('cap-ceramic-104', { '1': { x: 0, y: 0 }, '2': { x: 1, y: 0 } });
    expect(byAttr(els, 'data-code', '104')).toHaveLength(1);
  });
});

describe('ceramic card (REQ-SIM-022, REQ-CMP-013)', () => {
  it('REQ-SIM-022: stopped, the card shows its voltage and energy; either way round is fine', () => {
    const card = cardOf(
      'cap-ceramic-104',
      { outputs: { voltage: -5, energy: 1.25e-6, reverse: true } },
      { running: false },
    );
    expect(card?.tiles).toEqual([
      { key: 'charge', label: 'Voltage', value: '-5.00 V' },
      { key: 'energy', label: 'Stored', value: '1.25 µJ' },
    ]);
    expect(card?.note).toBeUndefined();
  });
});
