import { describe, expect, it } from 'vitest';
import { ratingsOf } from '../../catalog/define.ts';
import { circuit } from '../../circuit/builder.ts';
import { engineFor, run } from '../../../tests/helpers/clock.ts';
import { solveDoc } from '../../../tests/helpers/sim.ts';
import { testCatalog } from '../../../tests/helpers/testCatalog.ts';
import { byAttr, findAll, renderPart } from '../../../tests/helpers/visual.ts';

const nine = () => circuit().part('B1', 'battery-9v', { '+': 'top+:1', '-': 'top-:1' });
const R_BATTERY = 1.5;

/** Resistance between `from` and `to` (the third leg left floating), at `position` %. */
function ohms(defId: string, position: number, from: 'a' | 'b', to: 'wiper' | 'b'): number {
  const legs: Record<string, string> = { a: 'c10', wiper: 'c11', b: 'c12' };
  const doc = nine()
    .wire('top+:5', `a${legs[from]?.slice(1)}`)
    .wire(`b${legs[to]?.slice(1)}`, 'top-:15')
    .part('RV1', defId, {
      a: legs['a'] as string,
      wiper: legs['wiper'] as string,
      b: legs['b'] as string,
    })
    .build();
  const s = solveDoc(doc, [['RV1', 'position', position]]);
  return 9 / Math.abs(s.parts['B1']?.current ?? NaN) - R_BATTERY;
}

describe('potentiometer', () => {
  it('REQ-CMP-015: 1 kΩ, 10 kΩ and 100 kΩ, rated 0.1 W, three legs in adjacent rows', () => {
    const vs = testCatalog.variants().filter((e) => e.def.kind === 'potentiometer');
    expect(vs.map((e) => e.variant.defId)).toEqual(['pot-1k', 'pot-10k', 'pot-100k']);
    const e = vs[0]!;
    expect(ratingsOf(e.def, e.variant).maxPower).toBe(0.1);
    expect(Object.values(e.def.footprint).map((f) => [f.dx, f.dy])).toEqual([
      [0, 0],
      [1, 0],
      [2, 0],
    ]);
  });

  it.each([0, 25, 50, 75, 100])(
    'REQ-CMP-015: at %i %% A–wiper is position × R and wiper–B the rest, never under 1%%',
    (pos) => {
      const r = 10000;
      const want = (x: number) => r * Math.max(x, 0.01);
      expect(Math.abs(ohms('pot-10k', pos, 'a', 'wiper') / want(pos / 100) - 1)).toBeLessThan(0.01);
      // Wiper–B: measured from B to the wiper.
      expect(Math.abs(ohms('pot-10k', pos, 'b', 'wiper') / want(1 - pos / 100) - 1)).toBeLessThan(
        0.01,
      );
      expect(Math.abs(ohms('pot-10k', pos, 'a', 'b') / r - 1)).toBeLessThan(0.01 + 0.0101);
    },
  );

  it('REQ-CMP-015, REQ-INS-025: turning the knob re-solves without rebuilding the netlist', () => {
    const doc = nine().part('RV1', 'pot-1k', { a: 'top+:10', wiper: 'a11', b: 'top-:12' }).build();
    const e = engineFor(doc);
    const builds = e.buildCount;
    const v = (pos: number) => {
      e.setInput('RV1', 'position', pos, 2);
      return e.solve().parts['RV1']?.pinVoltages['wiper'] ?? NaN;
    };
    const v25 = v(25);
    const v75 = v(75);
    expect(v75).toBeLessThan(v25);
    expect(e.buildCount).toBe(builds);
  });

  it('REQ-FAIL-020: turned to 0 Ω in series with an LED and no resistor, the LED burns, not the pot', () => {
    const doc = nine()
      .part('RV1', 'pot-1k', { a: 'top+:10', wiper: 'a11', b: 'a12' })
      .part('D1', 'led-red', { anode: 'b11', cathode: 'top-:11' })
      .build();
    const e = engineFor(doc);
    e.setInput('RV1', 'position', 0, 2);
    const { events, last } = run(e, 2);
    expect(events.map((x) => x.partId)).toEqual(['D1']);
    expect(last.parts['RV1']?.damage).toBeUndefined();
  });

  it('REQ-FAIL-020: an overloaded side burns open and the other side still conducts', () => {
    // Wiper at 10 % to −: 100 Ω on side A across 9 V is about 0.8 W.
    const doc = nine()
      .part('RV1', 'pot-1k', { a: 'top+:10', wiper: 'a11', b: 'a12' })
      .wire('b11', 'top-:11')
      .build();
    const e = engineFor(doc);
    e.setInput('RV1', 'position', 10, 2);
    const { events, last } = run(e, 30);
    expect(events).toHaveLength(1);
    expect(events[0]?.cause).toBe('overpower');
    expect(last.parts['RV1']?.damage).toMatchObject({ kind: 'burned-out', detail: 'a' });
    expect(Math.abs(last.parts['B1']?.current ?? 1)).toBeLessThan(1e-9);
  });

  it('REQ-CMP-015: the knob pointer follows the position', () => {
    const pins = { a: { x: 0, y: 0 }, wiper: { x: 1, y: 0 }, b: { x: 2, y: 0 } };
    const at = (position: number) =>
      byAttr(renderPart('pot-10k', pins, { inputs: { position } }), 'data-pointer-angle')[0]?.props[
        'data-pointer-angle'
      ];
    expect(Number(at(0))).toBe(-135);
    expect(Number(at(50))).toBe(0);
    expect(Number(at(100))).toBe(135);
  });

  it('REQ-CMP-015: the knob, and the wiper leg end in its middle, take a drag; the rest is body', () => {
    const pins = { a: { x: 0, y: 0 }, wiper: { x: 1, y: 0 }, b: { x: 2, y: 0 } };
    const els = renderPart('pot-10k', pins);
    const knobs = byAttr(els, 'data-region', 'knob');
    expect(knobs.length).toBeGreaterThan(0);
    const inKnob = knobs.flatMap((k) => findAll([k], (e) => e.type === 'circle'));
    expect(inKnob.some((c) => c.props['class'] === 'part__knob')).toBe(true);
    expect(inKnob.some((c) => c.props['class'] === 'part__leg-end' && c.props['cx'] === 1)).toBe(
      true,
    );
    const ends = findAll(els, (e) => e.props['class'] === 'part__leg-end');
    expect(ends).toHaveLength(3);
  });
});
