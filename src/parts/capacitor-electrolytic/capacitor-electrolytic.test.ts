import { describe, expect, it } from 'vitest';
import { ratingsOf } from '../../catalog/define.ts';
import { testCatalog } from '../../../tests/helpers/testCatalog.ts';
import { byAttr, cardOf, renderPart } from '../../../tests/helpers/visual.ts';

const variant = (defId: string) => {
  const e = testCatalog.variant(defId);
  if (!e.ok) throw new Error(defId);
  return e.value;
};

describe('electrolytic capacitor', () => {
  it('REQ-CMP-014: values 1 µF to 1000 µF in E6 steps, each rated 16 V or 25 V, polarized', () => {
    const vs = testCatalog.variants().filter((e) => e.def.kind === 'capacitor-electrolytic');
    expect(vs).toHaveLength(19);
    for (const e of vs) expect([16, 25]).toContain(ratingsOf(e.def, e.variant).maxWorkingVoltage);
    expect(ratingsOf(variant('cap-elec-100u').def, variant('cap-elec-100u').variant)).toMatchObject(
      { maxWorkingVoltage: 16, maxReverseWorkingVoltage: 1 },
    );
    expect(variant('cap-elec-10u').variant.short).toBe('10 µF 25 V');
    expect(vs[0]!.def.polarized).toBe(true);
  });

  it('REQ-CMP-014: leakage is 1 MΩ per 100 µF', () => {
    expect(1 / Number(variant('cap-elec-100u').variant.params['gLeak'])).toBeCloseTo(1e6, 0);
    expect(1 / Number(variant('cap-elec-1000u').variant.params['gLeak'])).toBeCloseTo(1e5, 0);
  });

  it('REQ-CMP-014, REQ-FAIL-021: the − side is striped; a burst can shows its split top', () => {
    const pins = { '+': { x: 0, y: 0 }, '-': { x: 1, y: 0 } };
    const ok = renderPart('cap-elec-100u', pins);
    expect(byAttr(ok, 'data-minus-stripe', 'true')).toHaveLength(1);
    expect(byAttr(ok, 'data-damage', 'vented')).toHaveLength(0);
    const burst = renderPart('cap-elec-100u', pins, { damage: { kind: 'vented', at: 1 } });
    expect(byAttr(burst, 'data-damage', 'vented')).toHaveLength(1);
  });
});

describe('electrolytic card (REQ-SIM-022, REQ-CMP-014)', () => {
  const charged = { outputs: { voltage: 9, energy: 0.00405, reverse: false } };

  it('REQ-SIM-022: stopped, the card shows the voltage it holds and the energy stored', () => {
    expect(cardOf('cap-elec-100u', charged, { running: false })?.tiles).toEqual([
      { key: 'charge', label: 'Voltage', value: '9.00 V' },
      { key: 'energy', label: 'Stored', value: '4.05 mJ' },
    ]);
  });

  it('REQ-SIM-022: running, the energy stored joins the live readings', () => {
    expect(cardOf('cap-elec-100u', charged)?.tiles).toEqual([
      { key: 'energy', label: 'Stored', value: '4.05 mJ' },
    ]);
    expect(cardOf('cap-elec-100u', charged)?.note).toBeUndefined();
  });

  it('REQ-CMP-014: charged backwards, the card says so', () => {
    const back = cardOf('cap-elec-100u', { outputs: { voltage: -2, energy: 2e-4, reverse: true } });
    expect(back?.note).toEqual({ text: 'Backwards: − leg is more positive', tone: 'danger' });
  });
});
