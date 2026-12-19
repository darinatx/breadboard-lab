import { describe, expect, it } from 'vitest';
import { circuit } from '../../circuit/builder.ts';
import type { CircuitDocument } from '../../circuit/document.ts';
import { testCatalog } from '../../../tests/helpers/testCatalog.ts';
import { buildNetlist } from '../netlist/build.ts';
import { theveninResistances } from './solve.ts';
import { chooseStep, STEP_GRID } from './timestep.ts';
import { analyzeTopology } from './topology.ts';

/** Step chosen for a document, with every capacitor uncharged. */
function stepOf(doc: CircuitDocument) {
  const net = buildNetlist(doc, testCatalog);
  const topo = analyzeTopology(net, () => ({}));
  const states = net.devices.map((d) =>
    d.device.reactive ? new Float64Array(d.device.reactive.stateSize) : undefined,
  );
  return chooseStep(
    theveninResistances(
      net,
      topo,
      () => ({}),
      (k) => states[k],
      null,
    ),
  );
}

const rc = (r: string, c: string) =>
  circuit()
    .part('B1', 'battery-9v', { '+': 'top+:1', '-': 'top-:1' })
    .part('R1', r, { '1': 'top+:5', '2': 'a10' })
    .part('C1', c, { '+': 'b10', '-': 'top-:10' })
    .build();

describe('step choice (Phase 7a design §5.2)', () => {
  it('REQ-SIM-020: 1 kΩ + 100 µF (τ ≈ 0.1 s) runs at the 100 µs default', () => {
    const { h, tauMin } = stepOf(rc('resistor-1000', 'cap-elec-100u'));
    expect(h).toBe(1e-4);
    expect(tauMin!).toBeCloseTo(0.1, 2);
  });

  it('REQ-SIM-020: 1 kΩ + 100 nF (τ = 100 µs) is bounded at 10 µs, not stiff', () => {
    const doc = circuit()
      .part('B1', 'battery-9v', { '+': 'top+:1', '-': 'top-:1' })
      .part('R1', 'resistor-1000', { '1': 'top+:5', '2': 'a10' })
      .part('C1', 'cap-ceramic-104', { '1': 'b10', '2': 'top-:10' })
      .build();
    expect(stepOf(doc).h).toBe(1e-5);
    expect(stepOf(doc).stiff).toEqual([]);
  });

  it('REQ-SIM-020: 1000 µF straight across the 9 V battery steps at 10 µs', () => {
    const doc = circuit()
      .part('B1', 'battery-9v', { '+': 'top+:1', '-': 'top-:1' })
      .part('C1', 'cap-elec-1000u', { '+': 'top+:5', '-': 'top-:5' })
      .build();
    const { h, tauMin } = stepOf(doc);
    // The battery's 1.5 Ω (the can's own ESR is its own branch, left out).
    expect(tauMin!).toBeGreaterThan(1.4e-3);
    expect(tauMin!).toBeLessThan(1.7e-3);
    expect(h).toBe(1e-5);
  });

  it('REQ-SIM-020: a fast capacitor is stiff and does not drag a slow RC down to the floor', () => {
    // 1 nF across the battery (τ ≈ 1.5 ns) beside 1 kΩ + 100 µF (τ ≈ 0.1 s).
    const both = chooseStep([
      { c: 1e-9, r: 1.5 },
      { c: 1e-4, r: 1000 },
    ]);
    expect(both.h).toBe(1e-4);
    expect(both.stiff).toEqual([0]);
    // 110 Ω · 1 µF = 110 µs: not stiff, floor. 1 kΩ · 1 µF = 1 ms: floor, followed.
    expect(chooseStep([{ c: 1e-6, r: 110 }])).toMatchObject({ h: 1e-5, stiff: [] });
    expect(chooseStep([{ c: 1e-6, r: 1000 }])).toMatchObject({ h: 1e-5, stiff: [] });
    expect(chooseStep([{ c: 1e-6, r: 99 }])).toMatchObject({ h: 1e-4, stiff: [0], tauMin: null });
  });

  it('REQ-SIM-020: a capacitor with no path falls back to the default and never errors', () => {
    const doc = circuit().part('C1', 'cap-elec-100u', { '+': 'a10', '-': 'a12' }).build();
    expect(stepOf(doc).h).toBe(1e-4);
    expect(chooseStep([])).toEqual({ h: 1e-4, tauMin: null, stiff: [] });
    expect(chooseStep([{ c: 1e-6, r: Number.NaN }])).toEqual({ h: 1e-4, tauMin: null, stiff: [] });
  });

  it('REQ-SIM-020, REQ-INS-019: every grid step divides 1, 10 and 100 ms exactly', () => {
    for (const h of STEP_GRID)
      for (const t of [1e-3, 1e-2, 1e-1]) {
        const n = t / h;
        expect(Math.abs(n - Math.round(n))).toBeLessThan(1e-9);
      }
  });
});
