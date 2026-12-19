import { describe, expect, it } from 'vitest';
import { circuit } from '../../circuit/builder.ts';
import { engineFor, run } from '../../../tests/helpers/clock.ts';
import { solveDoc } from '../../../tests/helpers/sim.ts';
import { byAttr, cardOf, renderPart } from '../../../tests/helpers/visual.ts';

const usb = () => circuit().part('U1', 'usb-5v', { '+': 'top+:1', '-': 'top-:1' });
const vOut = (s: ReturnType<typeof solveDoc>) => Number(s.parts['U1']?.outputs['terminalVoltage']);
const load = usb().part('R1', 'resistor-100', { '1': 'top+:10', '2': 'top-:10' }).build();
const shorted = usb()
  .part('R1', 'resistor-100', { '1': 'top+:10', '2': 'top-:10' })
  .wire('top+:20', 'top-:20')
  .build();

describe('USB 5 V supply', () => {
  it('REQ-CMP-020: 5.0 V open, 4.99 V into 100 Ω, each ± 1%', () => {
    const open = solveDoc(usb().part('R1', 'resistor-100', { '1': 'top+:10', '2': 'a10' }).build());
    expect(Math.abs(vOut(open) / 5 - 1)).toBeLessThan(0.01);
    expect(Math.abs(vOut(solveDoc(load)) / 4.99 - 1)).toBeLessThan(0.01);
  });

  it('REQ-CMP-020: a short turns it off within 0.1 s; the card numbers say 25 A asked, 0.5 A allowed', () => {
    const e = engineFor(load);
    run(e, 0.2);
    e.load(shorted, 2);
    const { last, events } = run(e, 0.1, 0.01);
    const out = last.parts['U1']?.outputs;
    expect(out?.['tripped']).toBe(true);
    expect(Math.abs(Number(out?.['terminalVoltage']))).toBeLessThan(0.01);
    expect(Number(out?.['wouldDraw'])).toBeCloseTo(25, 0);
    expect(out?.['limit']).toBe(0.5);
    // It limits; it never breaks.
    expect(events).toEqual([]);
    expect(last.parts['U1']?.damage).toBeUndefined();
  });

  it('REQ-CMP-020: removing the short brings 5 V back within 1 s', () => {
    const e = engineFor(shorted);
    run(e, 0.2);
    expect(e.solve().parts['U1']?.outputs['tripped']).toBe(true);
    e.load(load, 2);
    const { last } = run(e, 1, 0.05);
    expect(last.parts['U1']?.outputs['tripped']).toBe(false);
    expect(Math.abs(vOut(last) / 4.99 - 1)).toBeLessThan(0.01);
  });

  it('REQ-CMP-020: a brief surge under 50 ms does not turn it off', () => {
    // A 1000 µF can straight across: about 25 A for well under 50 ms, then nothing.
    const doc = usb().part('C1', 'cap-elec-1000u', { '+': 'top+:10', '-': 'top-:10' }).build();
    const { last } = run(engineFor(doc), 0.5);
    expect(last.parts['U1']?.outputs['tripped']).toBe(false);
    expect(Number(last.parts['C1']?.outputs['voltage'])).toBeGreaterThan(4.9);
  });

  it('REQ-CMP-020: its lamp goes out when it turns off', () => {
    const pins = { '+': { x: 0, y: 0 }, '-': { x: 0, y: 1 } };
    expect(byAttr(renderPart('usb-5v', pins), 'data-lamp', 'on')).toHaveLength(1);
    const off = renderPart('usb-5v', pins, { reading: { outputs: { tripped: true } } });
    expect(byAttr(off, 'data-lamp', 'off')).toHaveLength(1);
  });
});

describe('USB card (REQ-CMP-020)', () => {
  it('REQ-CMP-020: on, the card says so; cut off, it says why', () => {
    const on = cardOf('usb-5v', {
      outputs: { terminalVoltage: 4.99, tripped: false, wouldDraw: 0.05, limit: 0.5 },
    });
    expect(on?.state).toEqual({ text: 'On', tone: 'on' });
    expect(on?.note).toBeUndefined();
    const off = cardOf('usb-5v', {
      outputs: { terminalVoltage: 0, tripped: true, wouldDraw: 25, limit: 0.5 },
    });
    expect(off?.state).toEqual({ text: 'Turned off', tone: 'danger' });
    expect(off?.note).toEqual({
      text: 'USB port turned off: 25 A asked for, 0.5 A allowed',
      tone: 'danger',
    });
  });
});
