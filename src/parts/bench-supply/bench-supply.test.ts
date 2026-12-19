import { describe, expect, it } from 'vitest';
import { circuit } from '../../circuit/builder.ts';
import { engineFor, run } from '../../../tests/helpers/clock.ts';
import { solveDoc } from '../../../tests/helpers/sim.ts';
import { byAttr, cardOf, renderPart } from '../../../tests/helpers/visual.ts';

const supply = () => circuit().part('PS1', 'bench-supply-15v', { '+': 'top+:1', '-': 'top-:1' });
const withLoad = (r: string) => supply().part('R1', r, { '1': 'top+:10', '2': 'top-:10' }).build();
const set = (v: number, limit: number) =>
  [
    ['PS1', 'voltage', v],
    ['PS1', 'limit', limit],
  ] as const;

describe('bench supply', () => {
  it('REQ-CMP-019: constant voltage — the output equals the setting within 1% up to the limit', () => {
    for (const [v, r] of [
      [5, 'resistor-1000'],
      [12, 'resistor-100'],
      [15, 'resistor-22'],
      [0.5, 'resistor-10000'],
    ] as const) {
      const s = solveDoc(withLoad(r), set(v, 1));
      const out = s.parts['PS1']?.outputs;
      expect(Math.abs(Number(out?.['terminalVoltage']) / v - 1)).toBeLessThan(0.01);
      expect(out?.['cc']).toBe(false);
      expect(s.status).toBe('ok');
    }
  });

  it('REQ-CMP-019: constant current — over the limit it gives the limit within 2% and shows CC', () => {
    // 12 V into 100 Ω wants 120 mA; the limit is 50 mA, so about 5 V.
    const s = solveDoc(withLoad('resistor-100'), set(12, 0.05));
    const out = s.parts['PS1']?.outputs;
    expect(Math.abs(Number(out?.['outputCurrent']) / 0.05 - 1)).toBeLessThan(0.02);
    expect(Math.abs(Number(out?.['terminalVoltage']) / 5 - 1)).toBeLessThan(0.03);
    expect(out?.['cc']).toBe(true);
  });

  it.each([0.01, 0.1, 1])(
    'REQ-CMP-019: a dead short draws the %s A limit and nothing fails',
    (limit) => {
      const doc = supply().wire('top+:10', 'top-:10').build();
      const e = engineFor(doc);
      e.setInput('PS1', 'voltage', 15, 2);
      e.setInput('PS1', 'limit', limit, 2);
      const { events, last } = run(e, 5);
      expect(
        Math.abs(Number(last.parts['PS1']?.outputs['outputCurrent']) / limit - 1),
      ).toBeLessThan(0.02);
      expect(events).toEqual([]);
      expect(last.parts['PS1']?.damage).toBeUndefined();
    },
  );

  it('REQ-CMP-019: leads straight across each other draw the limit', () => {
    const doc = circuit().part('PS1', 'bench-supply-15v', { '+': 'a10', '-': 'b10' }).build();
    const s = solveDoc(doc, set(9, 0.2));
    expect(Number(s.parts['PS1']?.outputs['outputCurrent'])).toBeCloseTo(0.2, 2);
  });

  it('REQ-CMP-019: it is the 0 V reference for its circuit, like a battery', () => {
    const s = solveDoc(withLoad('resistor-1000'), set(5, 1));
    expect(s.parts['PS1']?.pinVoltages['-']).toBe(0);
  });

  it('REQ-CMP-019: the display shows volts, amps and CV or CC', () => {
    const pins = { '+': { x: 0, y: 0 }, '-': { x: 0, y: 1 } };
    const els = renderPart('bench-supply-15v', pins, {
      reading: { outputs: { terminalVoltage: 4.998, outputCurrent: 0.05, cc: true } },
    });
    expect(byAttr(els, 'data-readout', 'v')[0]?.props['data-value']).toBe('5.00');
    expect(byAttr(els, 'data-readout', 'a')[0]?.props['data-value']).toBe('0.050');
    expect(byAttr(els, 'data-lamp', 'cc')).toHaveLength(1);
    const idle = renderPart('bench-supply-15v', pins, { reading: null, inputs: { voltage: 12 } });
    expect(byAttr(idle, 'data-lamp', 'cv')).toHaveLength(1);
    expect(byAttr(idle, 'data-readout', 'v')[0]?.props['data-value']).toBe('12.00');
  });
});

describe('bench supply card (REQ-CMP-019)', () => {
  it('REQ-CMP-019: the card shows CV, or CC with why the voltage fell', () => {
    const inputs = { voltage: 9, limit: 0.25 };
    const cv = cardOf(
      'bench-supply-15v',
      { outputs: { terminalVoltage: 9, outputCurrent: 0.1, cc: false } },
      { inputs },
    );
    expect(cv?.state).toEqual({ text: 'CV', tone: 'on' });
    expect(cv?.note).toBeUndefined();
    const cc = cardOf(
      'bench-supply-15v',
      { outputs: { terminalVoltage: 3.1, outputCurrent: 0.25, cc: true } },
      { inputs },
    );
    expect(cc?.state).toEqual({ text: 'CC', tone: 'warn' });
    expect(cc?.note).toEqual({
      text: 'Current limit: it holds 250 mA, so the output falls to 3.10 V.',
      tone: 'warn',
    });
  });

  it('REQ-CMP-019: stopped, the card adds nothing', () => {
    expect(cardOf('bench-supply-15v', { outputs: {} }, { running: false })).toBeNull();
  });
});
