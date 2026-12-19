import { describe, expect, it } from 'vitest';
import { ratingsOf } from '../../catalog/define.ts';
import { circuit } from '../../circuit/builder.ts';
import { engineFor, run } from '../../../tests/helpers/clock.ts';
import { solveDoc } from '../../../tests/helpers/sim.ts';
import { testCatalog } from '../../../tests/helpers/testCatalog.ts';
import { byAttr, cardOf, renderPart } from '../../../tests/helpers/visual.ts';
import { ldrOhms } from './model.ts';

/** Resistance through the real engine: 9 V across the LDR alone. */
const measured = (light: number) => {
  const s = solveDoc(
    circuit()
      .part('B1', 'battery-9v', { '+': 'top+:1', '-': 'top-:1' })
      .part('L1', 'ldr-gl5528', { '1': 'top+:10', '2': 'top-:10' })
      .build(),
    [['L1', 'light', light]],
  );
  const r = s.parts['L1'];
  return ((r?.pinVoltages['1'] ?? 0) - (r?.pinVoltages['2'] ?? 0)) / (r?.current ?? NaN);
};

describe('light sensor (LDR)', () => {
  it('REQ-CMP-016: about 1 MΩ dark, 10 kΩ in room light, 200 Ω bright, within 5%', () => {
    expect(Math.abs(measured(0) / 1e6 - 1)).toBeLessThan(0.05);
    expect(Math.abs(measured(50) / 1e4 - 1)).toBeLessThan(0.05);
    expect(Math.abs(measured(100) / 200 - 1)).toBeLessThan(0.05);
  });

  it('REQ-CMP-016: the engine follows the folder curve within 5% everywhere, decreasing smoothly', () => {
    let last = Infinity;
    for (let l = 0; l <= 100; l += 5) {
      const r = measured(l);
      expect(Math.abs(r / ldrOhms(l) - 1)).toBeLessThan(0.05);
      expect(r).toBeLessThan(last);
      last = r;
    }
  });

  it('REQ-CMP-016: the light slider has words from Dark to Sunlight; rated 0.1 W', () => {
    const e = testCatalog.variant('ldr-gl5528');
    if (!e.ok) throw new Error('ldr');
    const input = e.value.def.inputs?.[0];
    expect(input?.type === 'number' && input.words?.map((w) => w.text)).toEqual([
      'Dark',
      'Dim',
      'Room light',
      'Bright',
      'Sunlight',
    ]);
    expect(ratingsOf(e.value.def, e.value.variant).maxPower).toBe(0.1);
  });

  it('REQ-CMP-016: the board shows the light level on the part', () => {
    const pins = { '1': { x: 0, y: 0 }, '2': { x: 1, y: 0 } };
    const level = (light: number) =>
      Number(
        byAttr(renderPart('ldr-gl5528', pins, { inputs: { light } }), 'data-sun-level')[0]?.props[
          'data-sun-level'
        ],
      );
    expect(level(0)).toBe(0);
    expect(level(100)).toBe(1);
  });

  it('REQ-FAIL-020: over 0.1 W it burns out open', () => {
    const doc = circuit()
      .part('B1', 'battery-9v', { '+': 'top+:1', '-': 'top-:1' })
      .part('L1', 'ldr-gl5528', { '1': 'top+:10', '2': 'top-:10' })
      .build();
    const e = engineFor(doc);
    e.setInput('L1', 'light', 100, 2);
    const { events, last } = run(e, 60);
    expect(events.map((x) => [x.partId, x.cause])).toEqual([['L1', 'overpower']]);
    expect(last.parts['L1']?.damage?.kind).toBe('burned-out');
    expect(Math.abs(last.parts['B1']?.current ?? 1)).toBeLessThan(1e-9);
  });
});

describe('LDR card (REQ-CMP-016)', () => {
  it('REQ-CMP-016: the card shows its resistance now', () => {
    expect(cardOf('ldr-gl5528', { outputs: { resistance: 10000, light: 0.5 } })?.tiles).toEqual([
      { key: 'resistance', label: 'Resistance', value: '10.0 kΩ' },
    ]);
    expect(cardOf('ldr-gl5528', { outputs: {} }, { running: false })).toBeNull();
  });
});
