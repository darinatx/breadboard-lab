import { describe, expect, it } from 'vitest';
import { circuit } from '../../circuit/builder.ts';
import type { CircuitDocument, InputValue } from '../../circuit/document.ts';
import { testCatalog } from '../../../tests/helpers/testCatalog.ts';
import { createEngine } from '../engine.ts';
import type { MeterConfig } from './meter.ts';

function measure(
  doc: CircuitDocument,
  meter: MeterConfig,
  opts: { powered?: boolean; inputs?: [string, string, InputValue][] } = {},
) {
  const e = createEngine(testCatalog);
  e.load(doc, 1);
  e.setPowered(opts.powered ?? true, 2);
  e.setMeter(meter, 3);
  for (const [id, k, v] of opts.inputs ?? []) e.setInput(id, k, v, 4);
  return e.solve();
}

const divider = () =>
  circuit()
    .part('B1', 'battery-9v', { '+': 'top+:1', '-': 'top-:1' })
    .part('R1', 'resistor-10000', { '1': 'top+:5', '2': 'a10' })
    .part('R2', 'resistor-10000', { '1': 'b10', '2': 'top-:8' })
    .build();

/** R1 with a gap between resistor (strip 10) and LED (strip 12). */
const gapped = () =>
  circuit()
    .part('B1', 'battery-9v', { '+': 'top+:1', '-': 'top-:1' })
    .part('R1', 'resistor-470', { '1': 'top+:5', '2': 'a10' })
    .part('D1', 'led-red', { anode: 'b12', cathode: 'b13' })
    .wire('c13', 'top-:10')
    .build();

const within = (x: number | null | undefined, expected: number, tol = 0.02) =>
  expect(Math.abs((x ?? NaN) / expected - 1)).toBeLessThan(tol);

describe('multimeter (engine)', () => {
  it('REQ-INS-006: V mode reads the divider midpoint, negative when swapped, 0 when stopped', () => {
    const m = (red: string, black: string, powered = true) =>
      measure(divider(), { mode: 'V', red, black }, { powered }).meter;
    within(m('c10', 'top-:20')?.value, 4.5);
    within(m('top-:20', 'c10')?.value, -4.5);
    expect(m('c10', 'top-:20', false)).toEqual({ mode: 'V', state: 'ok', value: 0 });
  });

  it('REQ-INS-007: A mode in series reads the LED current and lights it; reversed reads negative', () => {
    const s = measure(gapped(), { mode: 'A', red: 'c10', black: 'c12' });
    within(s.meter?.value, 7 / 471.5);
    expect(s.parts['D1']?.outputs['lit']).toBe(true);
    within(measure(gapped(), { mode: 'A', red: 'c12', black: 'c10' }).meter?.value, -7 / 471.5);
    expect(s.parts['__meter']).toBeUndefined();
  });

  it('REQ-INS-007: A mode straight across a battery reads the short-circuit current', () => {
    const doc = circuit().part('B1', 'battery-9v', { '+': 'top+:1', '-': 'top-:1' }).build();
    within(measure(doc, { mode: 'A', red: 'top+:4', black: 'top-:4' }).meter?.value, 9 / 1.6);
  });

  it('REQ-INS-008: Ω mode reads unpowered resistors; open reads OL', () => {
    const lone = circuit().part('R1', 'resistor-2200', { '1': 'a10', '2': 'a14' }).build();
    within(measure(lone, { mode: 'ohm', red: 'c10', black: 'c14' }).meter?.value, 2200);
    const par = circuit()
      .part('R1', 'resistor-2200', { '1': 'a10', '2': 'a14' })
      .part('R2', 'resistor-4700', { '1': 'b10', '2': 'b14' })
      .build();
    within(
      measure(par, { mode: 'ohm', red: 'c10', black: 'c14' }).meter?.value,
      (2200 * 4700) / 6900,
    );
    expect(measure(lone, { mode: 'ohm', red: 'c10', black: 'c30' }).meter).toMatchObject({
      state: 'open',
      value: null,
    });
  });

  it('REQ-INS-008: Ω on a powered circuit shows PWR while running, measures with power off', () => {
    expect(measure(divider(), { mode: 'ohm', red: 'c10', black: 'top-:20' }).meter?.state).toBe(
      'powered',
    );
    const off = measure(
      divider(),
      { mode: 'ohm', red: 'c10', black: 'top-:20' },
      { powered: false },
    );
    within(off.meter?.value, 10000);
  });

  it('REQ-INS-009: continuity through strips, wires and a pressed button; not through 470 Ω', () => {
    const doc = circuit()
      .part('R1', 'resistor-470', { '1': 'a10', '2': 'a14' })
      .wire('c20', 'c30')
      .part('S1', 'pushbutton-tactile', { '1a': 'e40', '1b': 'f40', '2a': 'e42', '2b': 'f42' })
      .build();
    const c = (red: string, black: string, inputs: [string, string, InputValue][] = []) =>
      measure(doc, { mode: 'continuity', red, black }, { inputs }).meter?.continuity;
    expect(c('a20', 'b20')).toBe(true);
    expect(c('a20', 'a30')).toBe(true);
    expect(c('c10', 'c14')).toBe(false);
    expect(c('a40', 'a42')).toBe(false);
    expect(c('a40', 'a42', [['S1', 'pressed', true]])).toBe(true);
  });

  it('REQ-INS-005: missing probes show no-probe; meter off gives no reading', () => {
    expect(measure(divider(), { mode: 'V', red: 'c10', black: null }).meter).toEqual({
      mode: 'V',
      state: 'no-probe',
      value: null,
    });
    expect(measure(divider(), { mode: 'off', red: 'c10', black: 'c14' }).meter).toBeUndefined();
  });

  it('REQ-INS-001: power off leaves every part unpowered; power on restores results', () => {
    const e = createEngine(testCatalog);
    e.load(gapped(), 1);
    e.setPowered(false, 2);
    const off = e.solve();
    expect(off.status).toBe('no-circuit');
    expect(Object.keys(off.parts).sort()).toEqual(['B1', 'D1', 'R1']);
    expect(off.parts['D1']?.current).toBe(0);
    e.setPowered(true, 3);
    expect(e.solve().status).toBe('ok');
  });
});

describe('meter fuse', () => {
  const nineOnly = () =>
    circuit()
      .part('B1', 'battery-9v', { '+': 'top+:1', '-': 'top-:1' })
      .part('R1', 'resistor-1000', { '1': 'top+:5', '2': 'a10' })
      .wire('b12', 'top-:10')
      .build();

  it('REQ-FAIL-011: amps probes across a 9 V battery blow the 400 mA meter fuse within 0.1 s', () => {
    const e = createEngine(testCatalog);
    e.load(nineOnly(), 1);
    e.setMeter({ mode: 'A', red: 'top+:20', black: 'top-:20' }, 2);
    const events = [];
    let last = e.solve();
    for (let k = 0; k < 10; k++) {
      last = e.advance(0.01);
      events.push(...(last.events ?? []));
    }
    expect(events.map((x) => [x.partId, x.kind])).toEqual([['__meter', 'blown']]);
    expect(events[0]?.at).toBeLessThan(0.1);
    expect(last.meter).toEqual({ mode: 'A', state: 'fuse', value: null });
    expect(last.parts['B1']?.damage).toBeUndefined();
    expect(Math.abs(last.parts['B1']?.current ?? 1)).toBeLessThan(1e-9);
  });

  it('REQ-FAIL-011: with the fuse blown, V and Ω still work; replacing it restores amps', () => {
    const e = createEngine(testCatalog);
    e.load(nineOnly(), 1);
    e.setMeter({ mode: 'A', red: 'top+:20', black: 'top-:20' }, 2);
    e.advance(0.05);
    e.setMeter({ mode: 'V', red: 'top+:20', black: 'top-:20' }, 3);
    expect(e.solve().meter?.value).toBeCloseTo(9, 3);
    e.setMeter({ mode: 'A', red: 'a10', black: 'b12' }, 4);
    expect(e.solve().meter?.state).toBe('fuse');
    e.replaceMeterFuse();
    const fixed = e.solve().meter;
    expect(fixed?.state).toBe('ok');
    expect(fixed?.value).toBeCloseTo(9 / 1001.6, 5);
  });
});
