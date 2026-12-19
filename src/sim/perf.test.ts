import { describe, expect, it } from 'vitest';
import { circuit } from '../circuit/builder.ts';
import { testCatalog } from '../../tests/helpers/testCatalog.ts';
import { createEngine } from './engine.ts';

/** 9 V across the rails; 33 rungs of resistor → LED, plus a resistor per rung: 100 parts. */
function ladder() {
  const b = circuit().part('B1', 'battery-9v', { '+': 'top+:1', '-': 'top-:1' });
  for (let k = 0; k < 33; k++) {
    const row = 2 + k; // rows 2…34 (strip a–e) and the f–j strip of the same row
    b.part(`R${k}`, 'resistor-470', { '1': `top+:${k + 3}`, '2': `a${row}` })
      .part(`D${k}`, k % 2 ? 'led-green' : 'led-red', { anode: `b${row}`, cathode: `f${row}` })
      .part(`Q${k}`, 'resistor-1000', { '1': `g${row}`, '2': `bottom-:${k + 3}` });
  }
  return b.wire('top-:50', 'bottom-:50').build();
}

describe('performance', () => {
  // Timing depends on the machine; shared CI runners skip it (design §11).
  it.skipIf(Boolean(process.env['CI']))(
    'REQ-SIM-013: a 100-part circuit builds and solves in under 20 ms (median of 10)',
    () => {
      const doc = ladder();
      expect(Object.keys(doc.parts)).toHaveLength(100);
      const times: number[] = [];
      for (let i = 0; i < 11; i++) {
        const t0 = performance.now();
        const e = createEngine(testCatalog);
        e.load(doc, 1);
        const s = e.solve();
        times.push(performance.now() - t0);
        expect(s.status).toBe('ok');
        expect(s.parts['D0']?.outputs['lit']).toBe(true);
      }
      const median = times.slice(1).sort((a, b) => a - b)[5] as number; // first run is warm-up
      console.info(`100-part solve median ${median.toFixed(2)} ms`);
      expect(median).toBeLessThan(20);
    },
  );

  // Same CI note as REQ-SIM-013.
  it.skipIf(Boolean(process.env['CI']))(
    'REQ-FAIL-019: a 30-part circuit runs 60 s of sim time in 50 ms steps in under 6 s',
    () => {
      const b = circuit().part('B1', 'battery-9v', { '+': 'top+:1', '-': 'top-:1' });
      for (let k = 0; k < 9; k++) {
        const row = 2 + k;
        b.part(`R${k}`, 'resistor-470', { '1': `top+:${k + 3}`, '2': `a${row}` })
          .part(`D${k}`, 'led-red', { anode: `b${row}`, cathode: `f${row}` })
          .part(`Q${k}`, 'resistor-1000', { '1': `g${row}`, '2': `bottom-:${k + 3}` });
      }
      b.part('S1', 'pushbutton-tactile', { '1a': 'b20', '1b': 'f20', '2a': 'b22', '2b': 'f22' })
        .part('F1', 'fuse-500ma', { '1': 'top+:20', '2': 'a20' })
        .wire('top-:50', 'bottom-:50');
      const doc = b.build();
      expect(Object.keys(doc.parts)).toHaveLength(30);
      const e = createEngine(testCatalog);
      e.load(doc, 1);
      const t0 = performance.now();
      let last = e.solve();
      for (let k = 0; k < 1200; k++) last = e.advance(0.05);
      const ms = performance.now() - t0;
      console.info(`30-part, 60 s of sim time: ${ms.toFixed(0)} ms`);
      expect(last.simTime).toBeCloseTo(60, 6);
      expect(last.status).toBe('ok');
      expect(ms).toBeLessThan(6000);
    },
  );

  /**
   * REQ-SIM-024's circuit: 40 parts with 5 capacitors at 10 µs steps. Five 1 kΩ + 1 µF stages
   * (τ = 1 ms → the 10 µs floor) and nine resistor → LED → resistor rungs.
   */
  function transientBench() {
    const b = circuit().part('B1', 'battery-9v', { '+': 'top+:1', '-': 'top-:1' });
    for (let k = 0; k < 5; k++) {
      const row = 40 + k * 2;
      b.part(`RC${k}`, 'resistor-1000', { '1': `top+:${row}`, '2': `a${row}` }).part(
        `C${k}`,
        'cap-elec-1u',
        { '+': `b${row}`, '-': `top-:${row}` },
      );
    }
    for (let k = 0; k < 9; k++) {
      const row = 2 + k * 3;
      b.part(`R${k}`, 'resistor-470', { '1': `top+:${row + 1}`, '2': `a${row}` })
        .part(`D${k}`, k % 2 ? 'led-green' : 'led-red', { anode: `b${row}`, cathode: `f${row}` })
        .part(`Q${k}`, 'resistor-1000', { '1': `g${row}`, '2': `bottom-:${row + 1}` });
    }
    b.part('X1', 'resistor-10000', { '1': 'top+:49', '2': 'top-:49' })
      .part('X2', 'resistor-10000', { '1': 'bottom+:49', '2': 'bottom-:49' })
      .wire('top-:50', 'bottom-:50');
    return b.build();
  }

  it.skipIf(Boolean(process.env['CI']))(
    'REQ-SIM-024: a 40-part circuit with 5 capacitors at 10 µs steps runs 1 s in under 0.8 s (median of 5)',
    () => {
      const doc = transientBench();
      expect(Object.keys(doc.parts)).toHaveLength(40);
      const times: number[] = [];
      for (let i = 0; i < 6; i++) {
        const e = createEngine(testCatalog);
        e.load(doc, 1);
        e.advance(0.001);
        const t0 = performance.now();
        // As the worker clock does: 5 ms chunks.
        for (let k = 0; k < 200; k++) e.run(0.005);
        times.push(performance.now() - t0);
        const s = e.solve();
        expect(s.step).toBe(1e-5);
        expect(s.status).toBe('ok');
        expect(s.parts['D0']?.outputs['lit']).toBe(true);
      }
      const median = times.slice(1).sort((a, b) => a - b)[2] as number;
      console.info(`40-part transient, 1 s at 10 µs: median ${median.toFixed(0)} ms`);
      expect(median).toBeLessThan(800);
    },
  );
});
