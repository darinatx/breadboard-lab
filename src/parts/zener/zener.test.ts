import { describe, expect, it } from 'vitest';
import { ratingsOf } from '../../catalog/define.ts';
import { circuit } from '../../circuit/builder.ts';
import { engineFor, run } from '../../../tests/helpers/clock.ts';
import { vfAt } from '../../../tests/helpers/junction.ts';
import { solveDoc } from '../../../tests/helpers/sim.ts';
import { testCatalog } from '../../../tests/helpers/testCatalog.ts';
import { byAttr, renderPart } from '../../../tests/helpers/visual.ts';

/** `n` 9 V batteries in series (9 or 18 V between top+ and top−), as in the failure tests. */
const supply = (n: 1 | 2) =>
  n === 1
    ? circuit().part('B1', 'battery-9v', { '+': 'top+:1', '-': 'top-:1' })
    : circuit()
        .part('B1', 'battery-9v', { '+': 'a1', '-': 'top-:1' })
        .part('B2', 'battery-9v', { '+': 'top+:3', '-': 'c1' });

/** Supply → resistor → Zener reversed to −; returns the Zener's voltage (cathode − anode). */
function regulated(
  defId: string,
  n: 1 | 2,
  resistor: string,
  inputs: [string, string, number][] = [],
) {
  const s = solveDoc(
    supply(n)
      .part('R1', resistor, { '1': 'top+:10', '2': 'a20' })
      .part('D1', defId, { anode: 'top-:24', cathode: 'b20' })
      .build(),
    inputs,
  );
  const d = s.parts['D1'];
  return (d?.pinVoltages['cathode'] ?? NaN) - (d?.pinVoltages['anode'] ?? NaN);
}

describe('Zener diode', () => {
  it('REQ-CMP-018: 3.3 V, 5.1 V and 9.1 V; rated 0.5 W; polarized', () => {
    const vs = testCatalog.variants().filter((e) => e.def.kind === 'zener');
    expect(vs.map((e) => e.variant.defId)).toEqual(['zener-3v3', 'zener-5v1', 'zener-9v1']);
    expect(ratingsOf(vs[0]!.def, vs[0]!.variant).maxPower).toBe(0.5);
    expect(vs[0]!.def.polarized).toBe(true);
  });

  // 12 V and 8 V supplies don't exist until the bench supply (T8): 18 V and 9 V through
  // resistors give the same Zener currents (about 14.7 mA and 6.2 mA).
  it('REQ-CMP-018: a 5.1 V Zener holds 5.1 V ± 3% at about 15 mA and ± 5% at about 6 mA', () => {
    const at15 = regulated('zener-5v1', 2, 'resistor-820');
    expect(Math.abs(at15 / 5.1 - 1)).toBeLessThan(0.03);
    const at6 = regulated('zener-5v1', 1, 'resistor-680');
    expect(Math.abs(at6 / 5.1 - 1)).toBeLessThan(0.05);
  });

  it.each([
    ['zener-3v3', 3.3],
    ['zener-9v1', 9.1],
  ] as const)('REQ-CMP-018: %s holds its voltage within 3%% at about 10 mA', (defId, vz) => {
    const v = regulated(defId, 2, vz < 5 ? 'resistor-1500' : 'resistor-820');
    expect(Math.abs(v / vz - 1)).toBeLessThan(0.03);
  });

  it('REQ-CMP-018: forward, it matches the standard diode within 5%', () => {
    for (const i of [0.001, 0.01, 0.1]) {
      const z = vfAt('zener-5v1', i);
      const d = vfAt('diode-1n4001', i);
      expect(Math.abs(z / d - 1)).toBeLessThan(0.05);
    }
  });

  it('REQ-FAIL-020: straight across 18 V backwards it burns out short', () => {
    const doc = supply(2).part('D1', 'zener-5v1', { anode: 'top-:20', cathode: 'top+:20' }).build();
    const { events, last } = run(engineFor(doc), 5);
    expect(events.map((e) => e.partId)).toContain('D1');
    expect(last.parts['D1']?.damage?.kind).toBe('burned-out');
    // Shorted: about 1 Ω across the batteries.
    const d = last.parts['D1'];
    expect(
      Math.abs((d?.pinVoltages['cathode'] ?? 0) - (d?.pinVoltages['anode'] ?? 0)),
    ).toBeLessThan(2);
  });

  it('REQ-CMP-018: a glass body with a band and its code', () => {
    const pins = { anode: { x: 0, y: 0 }, cathode: { x: 4, y: 0 } };
    const els = renderPart('zener-5v1', pins);
    expect(byAttr(els, 'data-cathode-band', 'true')).toHaveLength(1);
    expect(byAttr(els, 'data-code', '5V1')).toHaveLength(1);
  });

  it('REQ-CMP-018: on the bench supply, 12 V → 470 Ω holds 5.1 V ± 3%, and 8 V within ± 5%', () => {
    const at = (volts: number) => {
      const s = solveDoc(
        circuit()
          .part('PS1', 'bench-supply-15v', { '+': 'top+:1', '-': 'top-:1' })
          .part('R1', 'resistor-470', { '1': 'top+:10', '2': 'a20' })
          .part('D1', 'zener-5v1', { anode: 'top-:24', cathode: 'b20' })
          .build(),
        [
          ['PS1', 'voltage', volts],
          ['PS1', 'limit', 1],
        ],
      );
      const d = s.parts['D1'];
      return (d?.pinVoltages['cathode'] ?? NaN) - (d?.pinVoltages['anode'] ?? NaN);
    };
    expect(Math.abs(at(12) / 5.1 - 1)).toBeLessThan(0.03);
    expect(Math.abs(at(8) / 5.1 - 1)).toBeLessThan(0.05);
  });
});
