import { describe, expect, it } from 'vitest';
import { circuit } from '../../circuit/builder.ts';
import type { InputMap } from '../../circuit/document.ts';
import { testCatalog } from '../../../tests/helpers/testCatalog.ts';
import { kcl } from '../../../tests/helpers/sim.ts';
import { createEngine } from '../engine.ts';
import { buildNetlist } from '../netlist/build.ts';
import { analyzeTopology } from './topology.ts';

/** 9 V → R → LED → open pushbutton → back to −: the LED and button form a dead end. */
const dangling = (r: string, led: string, flip: boolean) =>
  circuit()
    .part('R1', r, { '1': 'c35', '2': 'f35' })
    .part('B1', 'battery-9v', { '+': 'top+:16', '-': 'top-:16' })
    .part('LED1', led, flip ? { anode: 'b37', cathode: 'b35' } : { anode: 'b35', cathode: 'b37' })
    .part('S1', 'pushbutton-tactile', { '1a': 'e37', '1b': 'f37', '2a': 'e39', '2b': 'f39' })
    .wire('h35', 'top+:28')
    .wire('a39', 'top-:31')
    .build();

const RESISTORS = [
  'resistor-100',
  'resistor-470',
  'resistor-1000',
  'resistor-10000',
  'resistor-100000',
];
const LEDS = ['led-red', 'led-green', 'led-blue', 'led-yellow', 'led-white'];

describe('dead-end branches', () => {
  it('REQ-SIM-007: non-source parts on a dead-end branch are tied; sources and loop parts are not', () => {
    const doc = circuit()
      .part('B1', 'battery-9v', { '+': 'top+:1', '-': 'top-:1' })
      .part('R1', 'resistor-470', { '1': 'top+:5', '2': 'a10' })
      .part('D1', 'led-red', { anode: 'b10', cathode: 'b12' })
      .wire('c12', 'top-:10')
      // A dead end: a resistor hanging off the loop, then a battery hanging off that.
      .part('R2', 'resistor-1000', { '1': 'c10', '2': 'c20' })
      .part('B2', 'battery-aa2', { '+': 'd20', '-': 'd25' })
      .build();
    const net = buildNetlist(doc, testCatalog);
    const none = (): InputMap => ({});
    const topo = analyzeTopology(net, none);
    const tied = new Set(topo.ties.map((t) => t.partId));
    expect(tied).toEqual(new Set(['R2']));
  });

  it('REQ-SIM-006, REQ-SIM-007: an LED left dangling behind an open button never stops the solve', () => {
    for (const r of RESISTORS)
      for (const led of LEDS)
        for (const flip of [false, true]) {
          const doc = dangling(r, led, flip);
          const ohms = Number(r.replace('resistor-', ''));
          const e = createEngine(testCatalog);
          e.load(doc, 1);
          // Stopped: Ω across the resistor reads its value.
          e.setPowered(false, 2);
          e.setMeter({ mode: 'ohm', red: 'e35', black: 'g35' }, 3);
          const off = e.solve();
          expect(off.meter?.state, `${r} ${led} flip=${flip}`).toBe('ok');
          expect(Math.abs((off.meter?.value ?? 0) / ohms - 1)).toBeLessThan(0.001);
          // Running: status ok, no current, KCL holds.
          e.setMeter(null, 4);
          e.setPowered(true, 5);
          const on = e.solve();
          expect(on.status, `${r} ${led} flip=${flip}`).toBe('ok');
          expect(Math.abs(on.parts['LED1']?.current ?? 1)).toBeLessThan(1e-9);
          const k = kcl(doc, on);
          expect(k.residual).toBeLessThan(k.tol);
        }
  });
});
