import { describe, expect, it } from 'vitest';
import { circuit } from '../circuit/builder.ts';
import { testCatalog } from '../../tests/helpers/testCatalog.ts';
import { createEngine } from './engine.ts';
import { REFERENCE_CIRCUITS } from './reference/circuits.ts';

const r9 = REFERENCE_CIRCUITS.find((c) => c.id === 'R9 released')?.doc;
if (!r9) throw new Error('R9 missing');

describe('engine', () => {
  it('REQ-SIM-011: pressing then releasing the R9 button toggles the LED without rebuilding', () => {
    const e = createEngine(testCatalog);
    e.load(r9, 1);
    expect(Math.abs(e.solve().parts['D1']?.current ?? 1)).toBeLessThan(1e-6);
    expect(e.setInput('S1', 'pressed', true, 2).ok).toBe(true);
    const pressed = e.solve();
    expect(pressed.revision).toBe(2);
    expect(Math.abs((pressed.parts['D1']?.current ?? 0) / (7 / 471.5) - 1)).toBeLessThan(0.02);
    e.setInput('S1', 'pressed', false, 3);
    expect(Math.abs(e.solve().parts['D1']?.current ?? 1)).toBeLessThan(1e-6);
    expect(e.buildCount).toBe(1);
  });

  it('REQ-SIM-011: unknown inputs, parts or values return errors and change nothing', () => {
    const e = createEngine(testCatalog);
    e.load(r9, 1);
    const before = e.solve();
    expect(e.setInput('S1', 'volume', true, 2)).toEqual({
      ok: false,
      error: { code: 'unknown-input', partId: 'S1', key: 'volume' },
    });
    expect(e.setInput('NOPE', 'pressed', true, 2)).toEqual({
      ok: false,
      error: { code: 'unknown-part', partId: 'NOPE' },
    });
    expect(e.setInput('S1', 'pressed', 'yes', 2).ok).toBe(false);
    expect(e.solve()).toEqual(before);
  });

  it('REQ-INS-025: a slider input is snapped and clamped, and re-solves without rebuilding', () => {
    const doc = circuit()
      .part('B1', 'battery-9v', { '+': 'top+:1', '-': 'top-:1' })
      .part('K1', 'knob-test-1k', { x: 'a5', y: 'a8' })
      .wire('top+:4', 'b5')
      .wire('top-:7', 'b8')
      .build();
    const e = createEngine(testCatalog);
    e.load(doc, 1);
    const at = (): number => e.solve().parts['K1']?.current ?? 0;
    expect(at()).toBeCloseTo(9 / 501.5, 5);
    expect(e.setInput('K1', 'ohms', 248.6, 2).ok).toBe(true);
    expect(at()).toBeCloseTo(9 / 251.5, 5);
    expect(e.setInput('K1', 'ohms', 5, 3).ok).toBe(true);
    expect(at()).toBeCloseTo(9 / 101.5, 5);
    expect(e.setInput('K1', 'ohms', Number.NaN, 4).ok).toBe(false);
    expect(e.setInput('K1', 'ohms', 'loud', 4).ok).toBe(false);
    expect(at()).toBeCloseTo(9 / 101.5, 5);
    expect(e.buildCount).toBe(1);
  });

  it('REQ-SIM-011: inputs survive a reload for parts that still exist', () => {
    const e = createEngine(testCatalog);
    e.load(r9, 1);
    e.setInput('S1', 'pressed', true, 2);
    e.load(r9, 3);
    expect(e.solve().parts['D1']?.outputs['lit']).toBe(true);
  });

  it('REQ-SIM-012: every part appears, values follow conventions, and solving is deterministic', () => {
    const doc = circuit()
      .part('B1', 'battery-9v', { '+': 'top+:1', '-': 'top-:1' })
      .part('R1', 'resistor-470', { '1': 'top+:5', '2': 'a10' })
      .part('D1', 'led-red', { anode: 'b10', cathode: 'b12' })
      .part('R2', 'resistor-470', { '1': 'top+:6', '2': null })
      .wire('c12', 'top-:10')
      .build();
    const e = createEngine(testCatalog);
    e.load(doc, 7);
    const s = e.solve();
    expect(s.revision).toBe(7);
    expect(s.status).toBe('ok');
    expect(Object.keys(s.parts).sort()).toEqual(['B1', 'D1', 'R1', 'R2']);
    expect(s.parts['R2']).toMatchObject({ included: false, complete: false });
    // Current positive into pin 1 / anode; battery positive out of +.
    expect(s.parts['R1']?.current).toBeGreaterThan(0);
    expect(s.parts['D1']?.current).toBeGreaterThan(0);
    expect(s.parts['B1']?.current).toBeGreaterThan(0);
    expect(s.parts['R1']?.pinCurrents['1']).toBeCloseTo(
      -(s.parts['R1']?.pinCurrents['2'] ?? 0),
      15,
    );
    expect(s.parts['D1']?.outputs).toHaveProperty('brightness');
    expect(s.parts['D1']?.outputs).toHaveProperty('lit', true);
    expect(e.solve()).toEqual(s);
    const fresh = createEngine(testCatalog);
    fresh.load(doc, 7);
    expect(fresh.solve()).toEqual(s);
  });

  it('REQ-LES-005: each pin reports its node, shared by joined holes; probes report theirs', () => {
    const doc = circuit()
      .part('B1', 'battery-9v', { '+': 'top+:1', '-': 'top-:1' })
      .part('R1', 'resistor-470', { '1': 'top+:5', '2': 'a10' })
      .part('D1', 'led-red', { anode: 'b10', cathode: 'b12' })
      .part('R2', 'resistor-470', { '1': 'top+:6', '2': null })
      .wire('c12', 'top-:10')
      .build();
    const e = createEngine(testCatalog);
    e.load(doc, 1);
    e.setMeter({ mode: 'V', red: 'e10', black: null }, 1);
    const s = e.solve();
    const n = (part: string, pin: string) => s.parts[part]?.pinNodes?.[pin];
    expect(n('B1', '+')).toBe(n('R1', '1'));
    expect(n('R1', '2')).toBe(n('D1', 'anode'));
    expect(n('D1', 'cathode')).toBe(n('B1', '-'));
    expect(new Set([n('B1', '+'), n('R1', '2'), n('B1', '-')]).size).toBe(3);
    expect(n('R2', '1')).toBe(n('B1', '+'));
    expect(n('R2', '2')).toBe(-1);
    expect(s.probeNodes).toEqual({ red: n('D1', 'anode'), black: -1 });
  });

  it('REQ-SIM-012: an engine with nothing loaded reports no-circuit', () => {
    expect(createEngine(testCatalog).solve()).toMatchObject({ status: 'no-circuit', revision: 0 });
  });
});

describe('engine clock and damage', () => {
  const noResistor = () =>
    circuit()
      .part('B1', 'battery-9v', { '+': 'top+:1', '-': 'top-:1' })
      .part('D1', 'led-red', { anode: 'top+:10', cathode: 'top-:10' })
      .build();

  it('REQ-SIM-018: advance moves sim time; the same steps always give identical results', () => {
    const a = createEngine(testCatalog);
    const b = createEngine(testCatalog);
    a.load(noResistor(), 1);
    b.load(noResistor(), 1);
    expect(a.solve().simTime).toBe(0);
    const steps = [0.05, 0.05, 0.25, 0.0001, 0.3];
    const sa = steps.map((dt) => a.advance(dt));
    const sb = steps.map((dt) => b.advance(dt));
    expect(sa.at(-1)?.simTime).toBeCloseTo(0.6501, 12);
    expect(JSON.stringify(sa)).toBe(JSON.stringify(sb));
  });

  it('REQ-FAIL-002: the failure event carries the evidence for the card', () => {
    const e = createEngine(testCatalog);
    e.load(noResistor(), 1);
    const ev = e.advance(0.05).events?.[0];
    expect(ev).toMatchObject({ partId: 'D1', quantity: 'current', rating: 0.02, wouldHave: false });
    expect(ev?.peak).toBeGreaterThan(1.8);
    expect(ev?.peak).toBeLessThan(2.1);
    // Vf plus 2 A through the LED's 2 Ω series resistance.
    expect(ev?.partVoltage).toBeGreaterThan(5.5);
    expect(ev?.partVoltage).toBeLessThan(6.5);
    expect(ev?.source).toEqual({ emf: 9, rInternal: 1.5 });
    expect(ev?.overloadSeconds).toBeCloseTo(ev?.at ?? -1, 12);
    // Events are reported once.
    expect(e.advance(0.05).events).toEqual([]);
  });

  it('REQ-FAIL-003: without advance heat is frozen; Reset cools, refills and keeps damage', () => {
    const e = createEngine(testCatalog);
    const doc = circuit()
      .part('B1', 'battery-9v', { '+': 'top+:1', '-': 'top-:1' })
      .part('R1', 'resistor-180', { '1': 'top+:5', '2': 'a10' })
      .part('D1', 'led-red', { anode: 'b10', cathode: 'b12' })
      .part('D2', 'led-red', { anode: 'top+:20', cathode: 'top-:20' })
      .wire('c12', 'top-:10')
      .build();
    e.load(doc, 1);
    const hot = e.advance(0.5);
    const h = hot.parts['D1']?.heat ?? 0;
    expect(h).toBeGreaterThan(0.1);
    expect(hot.parts['D2']?.damage?.kind).toBe('burned-out');
    e.setPowered(false, 2);
    e.setPowered(true, 3);
    expect(e.solve().parts['D1']?.heat).toBe(h);
    const reset = e.reset();
    expect(reset.simTime).toBe(0);
    expect(reset.parts['D1']?.heat).toBe(0);
    expect(reset.parts['B1']?.outputs['charge']).toBe(1);
    expect(reset.parts['D2']?.damage?.kind).toBe('burned-out');
  });

  it('REQ-FAIL-015: damage survives reloads (undo never repairs) and setDamage replaces it', () => {
    const e = createEngine(testCatalog);
    const doc = noResistor();
    e.load(doc, 1);
    e.advance(0.05);
    const rest = Object.fromEntries(Object.entries(doc.parts).filter(([id]) => id !== 'D1'));
    e.load({ ...doc, parts: rest }, 2);
    e.load(doc, 3);
    expect(e.solve().parts['D1']?.damage?.kind).toBe('burned-out');
    e.setDamage({});
    expect(e.solve().parts['D1']?.damage).toBeUndefined();
  });

  it('REQ-FAIL-016: with damage off the LED warns once, keeps lighting and is not damaged', () => {
    const e = createEngine(testCatalog);
    e.setDamageEnabled(false);
    e.load(noResistor(), 1);
    const events = [];
    let last = e.solve();
    for (let k = 0; k < 100; k++) {
      last = e.advance(0.05);
      events.push(...(last.events ?? []));
    }
    // The battery (2 A on a 1 A rating) also warns, later.
    const led = events.filter((x) => x.partId === 'D1');
    expect(led).toHaveLength(1);
    expect(led[0]).toMatchObject({ partId: 'D1', wouldHave: true });
    expect(led[0]?.at).toBeLessThan(1);
    expect(events.find((x) => x.partId === 'B1')?.wouldHave).toBe(true);
    expect(last.parts['D1']?.damage).toBeUndefined();
    expect(last.parts['D1']?.outputs['lit']).toBe(true);
    expect(last.parts['D1']?.heat).toBeGreaterThan(1);
  });

  it('REQ-FAIL-016: turning damage back on fails a part that is still past its limit', () => {
    const e = createEngine(testCatalog);
    e.setDamageEnabled(false);
    e.load(noResistor(), 1);
    e.solve();
    for (let k = 0; k < 40; k++) e.advance(0.05);
    e.setDamageEnabled(true);
    const s = e.advance(0.05);
    const led = (s.events ?? []).find((x) => x.partId === 'D1');
    expect(led).toMatchObject({ kind: 'burned-out', wouldHave: false });
    expect(s.parts['D1']?.damage?.kind).toBe('burned-out');
  });

  it('REQ-FAIL-016: turning damage back on spares a part that is only cooling down', () => {
    const e = createEngine(testCatalog);
    e.setDamageEnabled(false);
    e.load(noResistor(), 1);
    e.solve();
    for (let k = 0; k < 40; k++) e.advance(0.05);
    // The overload is fixed (D1 now has its resistor) but D1 is still far past its limit.
    e.load(REFERENCE_CIRCUITS.find((c) => c.id === 'R1')?.doc ?? noResistor(), 2);
    e.solve();
    e.advance(0.05);
    e.setDamageEnabled(true);
    const events = [];
    let last = e.advance(0.05);
    events.push(...(last.events ?? []));
    for (let k = 0; k < 100; k++) {
      last = e.advance(0.05);
      events.push(...(last.events ?? []));
    }
    expect(events.filter((x) => x.partId === 'D1')).toEqual([]);
    expect(last.parts['D1']?.damage).toBeUndefined();
    expect(last.parts['D1']?.heat).toBeLessThan(1);
  });
});
