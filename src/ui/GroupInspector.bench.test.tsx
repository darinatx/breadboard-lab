import { describe, expect, it } from 'vitest';
import { expand } from '../../tests/helpers/visual.ts';
import { circuit } from '../circuit/builder.ts';
import type { PartReading, SimSnapshot } from '../sim/snapshot.ts';
import { createAppStore } from '../store/appStore.ts';
import { GroupInspectorView } from './GroupInspector.tsx';

/**
 * REQ-INS-018 threshold (design §5.6): 100 selected parts, 50 snapshots. Measures building the
 * rows and rendering the view (no DOM here: the browser's own patching is checked by hand at
 * the exit review).
 */
function hundred() {
  let b = circuit();
  for (let i = 0; i < 100; i++) {
    const row = 1 + (i % 50);
    const [p, q] = i < 50 ? ['a', 'f'] : ['b', 'g'];
    b = b.part(`R${i + 1}`, 'resistor-470', { '1': `${p}${row}`, '2': `${q}${row}` });
  }
  return b.build();
}

const reading = (i: number, k: number): PartReading => ({
  included: true,
  complete: true,
  pinVoltages: { '1': 5, '2': 0 },
  pinCurrents: {},
  current: 0.001 * ((i + k) % 23),
  power: 0.002 * ((i * 7 + k) % 31),
  outputs: {},
  heat: ((i + k) % 10) / 10,
});

const snapshot = (k: number, ids: string[]): SimSnapshot => ({
  revision: k,
  status: 'ok',
  nodeVoltages: [],
  parts: Object.fromEntries(ids.map((id, i) => [id, reading(i, k)])),
  diagnostics: [],
});

describe('group inspector speed', () => {
  // Timing depends on the machine; shared CI runners skip it (as src/sim/perf.test.ts).
  it.skipIf(Boolean(process.env['CI']))(
    'REQ-INS-018: a 100-part selection updates for a snapshot in under 8 ms (median of 50)',
    () => {
      const store = createAppStore(null);
      store.editor.resetDocument(hundred());
      store.editor.selectAll();
      const ids = Object.keys(store.editor.doc.peek().parts);
      store.groupInspect.setOrder('load');
      store.sim.running.value = true;
      const times: number[] = [];
      for (let k = 0; k < 60; k++) {
        const t0 = performance.now();
        store.sim.snapshot.value = snapshot(k, ids);
        const els = expand(<GroupInspectorView store={store} />);
        const ms = performance.now() - t0;
        if (k >= 10) times.push(ms); // the first few warm up the JIT
        expect(els.length).toBe(1);
      }
      times.sort((a, b) => a - b);
      const median = times[Math.floor(times.length / 2)] ?? Infinity;
      expect(store.groupInspect.rowIds.value).toHaveLength(100);
      expect(median).toBeLessThan(8);
    },
  );
});
