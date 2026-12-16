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
});
