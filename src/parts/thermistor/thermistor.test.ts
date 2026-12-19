import { describe, expect, it } from 'vitest';
import { ratingsOf } from '../../catalog/define.ts';
import { circuit } from '../../circuit/builder.ts';
import { engineFor, run } from '../../../tests/helpers/clock.ts';
import { solveDoc } from '../../../tests/helpers/sim.ts';
import { testCatalog } from '../../../tests/helpers/testCatalog.ts';
import { byAttr, cardOf, renderPart } from '../../../tests/helpers/visual.ts';

const measured = (temperature: number) => {
  const s = solveDoc(
    circuit()
      .part('B1', 'battery-9v', { '+': 'top+:1', '-': 'top-:1' })
      .part('TH1', 'thermistor-10k', { '1': 'top+:10', '2': 'top-:10' })
      .build(),
    [['TH1', 'temperature', temperature]],
  );
  const r = s.parts['TH1'];
  return ((r?.pinVoltages['1'] ?? 0) - (r?.pinVoltages['2'] ?? 0)) / (r?.current ?? NaN);
};

/** The B-equation, written out independently. */
const bEquation = (c: number) => 10000 * Math.exp(3950 * (1 / (c + 273.15) - 1 / 298.15));

describe('thermistor', () => {
  it('REQ-CMP-017: 10 kΩ ± 1% at 25 °C; the B-equation within 1% at 0 °C and 60 °C', () => {
    expect(Math.abs(measured(25) / 10000 - 1)).toBeLessThan(0.01);
    expect(Math.abs(measured(0) / bEquation(0) - 1)).toBeLessThan(0.01);
    expect(Math.abs(measured(60) / bEquation(60) - 1)).toBeLessThan(0.01);
    // Sanity: about 32.6 kΩ at 0 °C and 2.5 kΩ at 60 °C.
    expect(measured(0)).toBeGreaterThan(32000);
    expect(measured(60)).toBeLessThan(2600);
  });

  it('REQ-CMP-017: the slider runs −20 °C to 100 °C in 1 °C steps; rated 0.1 W', () => {
    const e = testCatalog.variant('thermistor-10k');
    if (!e.ok) throw new Error('thermistor');
    expect(e.value.def.inputs?.[0]).toMatchObject({ min: -20, max: 100, step: 1, default: 25 });
    expect(ratingsOf(e.value.def, e.value.variant).maxPower).toBe(0.1);
  });

  it('REQ-CMP-017: the board shows the temperature on the part', () => {
    const pins = { '1': { x: 0, y: 0 }, '2': { x: 1, y: 0 } };
    const tag = byAttr(
      renderPart('thermistor-10k', pins, { inputs: { temperature: 60 } }),
      'data-tag',
    );
    expect(tag[0]?.props['data-tag']).toBe('60 °C');
  });

  it('REQ-FAIL-020: over 0.1 W it burns out open', () => {
    const doc = circuit()
      .part('B1', 'battery-9v', { '+': 'top+:1', '-': 'top-:1' })
      .part('TH1', 'thermistor-10k', { '1': 'top+:10', '2': 'top-:10' })
      .build();
    const e = engineFor(doc);
    e.setInput('TH1', 'temperature', 100, 2);
    const { events, last } = run(e, 60);
    expect(events.map((x) => [x.partId, x.cause])).toEqual([['TH1', 'overpower']]);
    expect(last.parts['TH1']?.damage?.kind).toBe('burned-out');
    expect(Math.abs(last.parts['B1']?.current ?? 1)).toBeLessThan(1e-9);
  });
});

describe('thermistor card (REQ-CMP-017)', () => {
  it('REQ-CMP-017: the card shows its resistance now', () => {
    expect(
      cardOf('thermistor-10k', { outputs: { resistance: 32660, temperature: 0 } })?.tiles,
    ).toEqual([{ key: 'resistance', label: 'Resistance', value: '32.7 kΩ' }]);
  });
});
