import { describe, expect, it } from 'vitest';
import { circuit } from '../../circuit/builder.ts';
import { engineFor, run } from '../../../tests/helpers/clock.ts';
import { solveDoc } from '../../../tests/helpers/sim.ts';
import { testCatalog } from '../../../tests/helpers/testCatalog.ts';

const nine = () => circuit().part('B1', 'battery-9v', { '+': 'top+:1', '-': 'top-:1' });

describe('fuse', () => {
  it('REQ-CMP-012: the fuse is a two-leg Protection part with 100, 250 and 500 mA variants', () => {
    const e = testCatalog.variant('fuse-250ma');
    if (!e.ok) throw new Error('missing fuse');
    expect(e.value.def.category).toBe('protection');
    expect(e.value.def.pins.map((p) => p.id)).toEqual(['1', '2']);
    expect(e.value.def.failure?.kind).toBe('blown');
    for (const [id, amps] of [
      ['fuse-100ma', 0.1],
      ['fuse-250ma', 0.25],
      ['fuse-500ma', 0.5],
    ] as const) {
      const v = testCatalog.variant(id);
      expect(v.ok && v.value.variant.ratings?.maxCurrent).toBe(amps);
    }
  });

  it('REQ-FAIL-010: an intact fuse conducts with a small resistance', () => {
    const s = solveDoc(
      nine()
        .part('F1', 'fuse-250ma', { '1': 'top+:5', '2': 'a10' })
        .part('R1', 'resistor-1000', { '1': 'b10', '2': 'top-:10' })
        .build(),
    );
    expect(s.parts['F1']?.current).toBeCloseTo(9 / 1002.5, 6);
  });

  it('REQ-FAIL-010: a 250 mA fuse in a short blows within 0.1 s and the battery is not damaged', () => {
    const e = engineFor(nine().part('F1', 'fuse-250ma', { '1': 'top+:5', '2': 'top-:5' }).build());
    const { last, events } = run(e, 1, 0.01);
    expect(events.map((x) => [x.partId, x.kind])).toEqual([['F1', 'blown']]);
    expect(events[0]?.at).toBeLessThan(0.1);
    expect(last.parts['B1']?.damage).toBeUndefined();
    expect(last.parts['B1']?.heat).toBeLessThan(0.05);
    expect(last.parts['F1']?.current).toBe(0);
  });

  it('REQ-FAIL-010: below its rating a fuse lasts 10 min; at 2× it blows within 5 s', () => {
    // Damage off so the overloaded resistors don't break the circuit; only the fuse is checked.
    const withLoad = (fuse: string, ohms: number) => {
      const e = engineFor(
        nine()
          .part('F1', fuse, { '1': 'top+:5', '2': 'a10' })
          .part('R1', `resistor-${ohms}`, { '1': 'b10', '2': 'top-:10' })
          .build(),
      );
      e.setDamageEnabled(false);
      return e;
    };
    const ok = withLoad('fuse-100ma', 100); // 9 / 104.5 ≈ 86 mA
    expect(run(ok, 600, 1).events.filter((x) => x.partId === 'F1')).toEqual([]);
    const twice = withLoad('fuse-100ma', 39); // 9 / 43.5 ≈ 207 mA
    const blown = run(twice, 5).events.filter((x) => x.partId === 'F1');
    expect(blown).toHaveLength(1);
    expect(blown[0]?.wouldHave).toBe(true);
  });
});
