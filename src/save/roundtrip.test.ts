import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { catalog } from '../catalog/index.ts';
import v1 from './fixtures/v1-document.json' with { type: 'json' };
import { arbitraryCircuit } from './arbitrary.ts';
import { fromSaveFile, toSaveFile } from './format.ts';
import { loadSaveFile } from './migrate.ts';

describe('save round-trips (Phase 6 design §7)', () => {
  it('REQ-SAVE-009: save → load gives back exactly the circuit, for 500 generated circuits', () => {
    fc.assert(
      fc.property(arbitraryCircuit(catalog), (c) => {
        const text = JSON.stringify(toSaveFile(c, '2026-12-16T00:00:00.000Z'));
        const r = loadSaveFile(text, catalog);
        if (!r.ok) throw new Error(r.error.message);
        expect(fromSaveFile(r.value)).toEqual(c);
      }),
      { numRuns: 500 },
    );
  });

  it('REQ-SAVE-009: a migrated version-1 document saves to version 2 and loads to the same circuit', () => {
    const r = loadSaveFile(JSON.stringify(v1), catalog);
    if (!r.ok) throw new Error(r.error.message);
    const c = fromSaveFile(r.value);
    const again = loadSaveFile(JSON.stringify(toSaveFile(c, 'x')), catalog);
    if (!again.ok) throw new Error(again.error.message);
    expect(fromSaveFile(again.value)).toEqual(c);
    // The lesson-only `route` flag is dropped; everything else is kept.
    const w2: Record<string, unknown> = { ...v1.wires.w2 };
    delete w2['route'];
    expect(c.doc.wires['w2']).toEqual(w2);
    expect(c.doc.parts['p1']).toEqual(v1.parts.p1);
  });

  it('REQ-SAVE-009: bend points survive with full precision', () => {
    const c = fc.sample(arbitraryCircuit(catalog, { maxParts: 0, maxWires: 3 }), { seed: 7 })[0]!;
    const w = Object.values(c.doc.wires)[0];
    if (w) w.bendPoints = [{ x: Math.PI, y: 1 / 3 }];
    const r = loadSaveFile(JSON.stringify(toSaveFile(c, 'x')), catalog);
    if (!r.ok) throw new Error(r.error.message);
    expect(fromSaveFile(r.value)).toEqual(c);
  });
});
