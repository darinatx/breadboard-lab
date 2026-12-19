/** Every failure mode from documents (Phase 4 design §4 table). */
import { describe, expect, it } from 'vitest';
import { circuit } from '../../circuit/builder.ts';
import { engineFor, run } from '../../../tests/helpers/clock.ts';

const nine = () => circuit().part('B1', 'battery-9v', { '+': 'top+:1', '-': 'top-:1' });
const ledWith = (r: number | null, reversed = false) => {
  const b = nine();
  const [an, ca] = reversed ? ['b12', 'b10'] : ['b10', 'b12'];
  if (r === null)
    return reversed
      ? b.part('D1', 'led-red', { anode: 'top-:10', cathode: 'top+:10' }).build()
      : b.part('D1', 'led-red', { anode: 'top+:10', cathode: 'top-:10' }).build();
  return b
    .part('R1', `resistor-${r}`, { '1': 'top+:5', '2': 'a10' })
    .part('D1', 'led-red', { anode: an, cathode: ca })
    .wire('c12', 'top-:10')
    .build();
};
const across = (defId: string, pins: [string, string]) =>
  nine()
    .part('P1', defId, { [pins[0]]: 'top+:10', [pins[1]]: 'top-:10' })
    .build();

describe('failure modes', () => {
  it('REQ-FAIL-002, REQ-FAIL-004: an LED with no resistor burns out within 1 s, then conducts nothing', () => {
    const e = engineFor(ledWith(null));
    const { last, events } = run(e, 1);
    expect(events).toHaveLength(1);
    const ev = events[0];
    expect(ev?.partId).toBe('D1');
    expect(ev?.kind).toBe('burned-out');
    expect(ev?.cause).toBe('overcurrent');
    expect(ev?.at).toBeLessThan(1);
    expect(last.parts['D1']?.damage?.kind).toBe('burned-out');
    expect(last.parts['D1']?.included).toBe(true);
    expect(last.parts['D1']?.current).toBe(0);
    expect(Math.abs(last.parts['B1']?.current ?? 1)).toBeLessThan(1e-9);
  });

  it('REQ-FAIL-002, REQ-SIM-018: a 470 Ω-limited LED runs 10 min without failing, in well under 5 s', () => {
    const t0 = performance.now();
    const e = engineFor(ledWith(470));
    const { last, events } = run(e, 600, 0.25);
    expect(performance.now() - t0).toBeLessThan(5000);
    expect(events).toEqual([]);
    expect(last.simTime).toBeCloseTo(600, 6);
    expect(last.parts['D1']?.heat).toBeGreaterThan(0.5);
    expect(last.parts['D1']?.heat).toBeLessThan(0.6);
  });

  it('REQ-FAIL-002: an LED at about 2× its rating survives 0.5 s and fails within 60 s', () => {
    const e = engineFor(ledWith(180));
    const first = e.advance(0.5);
    const i = first.parts['D1']?.current ?? 0;
    expect(i).toBeGreaterThan(0.036);
    expect(i).toBeLessThan(0.041);
    expect(first.parts['D1']?.damage).toBeUndefined();
    const { events } = run(e, 59.5);
    expect(events.map((x) => x.partId)).toEqual(['D1']);
  });

  it('REQ-FAIL-002: heat falls back below 1% within 30 s after an overload ends', () => {
    const doc = circuit()
      .part('B1', 'battery-9v', { '+': 'top+:1', '-': 'top-:1' })
      .wire('top+:15', 'a20')
      .part('S1', 'pushbutton-tactile', { '1a': 'b20', '1b': 'f20', '2a': 'b22', '2b': 'f22' })
      .part('R1', 'resistor-180', { '1': 'c22', '2': 'a30' })
      .part('D1', 'led-red', { anode: 'b30', cathode: 'b32' })
      .wire('c32', 'top-:30')
      .build();
    const e = engineFor(doc);
    e.setInput('S1', 'pressed', true, 2);
    const hot = e.advance(0.5).parts['D1']?.heat ?? 0;
    expect(hot).toBeGreaterThan(0.3);
    e.setInput('S1', 'pressed', false, 3);
    expect(e.advance(30).parts['D1']?.heat).toBeLessThan(0.01);
  });

  it('REQ-FAIL-005: a backwards LED with 470 Ω stays dark for 10 min; straight across 9 V it breaks down within 1 s', () => {
    const safe = run(engineFor(ledWith(470, true)), 600, 1);
    expect(safe.events).toEqual([]);
    expect(safe.last.parts['D1']?.outputs['lit']).toBe(false);
    const { events } = run(engineFor(ledWith(null, true)), 1);
    expect(events[0]?.cause).toBe('reverse-breakdown');
    expect(events[0]?.kind).toBe('burned-out');
  });

  it('REQ-FAIL-006: a 1N4001 across 9 V fails within 5 s; through 10 Ω it lasts 10 min', () => {
    // The battery carries the same current against the same 1 A rating, so it overheats too.
    const { events } = run(engineFor(across('diode-1n4001', ['anode', 'cathode'])), 5);
    expect(events.find((x) => x.partId === 'P1')?.kind).toBe('burned-out');
    const doc = nine()
      .part('R1', 'resistor-10', { '1': 'top+:5', '2': 'a10' })
      .part('D1', 'diode-1n4001', { anode: 'b10', cathode: 'b12' })
      .wire('c12', 'top-:10')
      .build();
    // The diode survives (the 10 Ω resistor, at 5 W, does not).
    expect(run(engineFor(doc), 600, 1).events.filter((x) => x.partId === 'D1')).toEqual([]);
  });

  it('REQ-FAIL-007: 100 Ω across 9 V burns out within 30 s; 470 Ω never does', () => {
    const { events } = run(engineFor(across('resistor-100', ['1', '2'])), 30);
    expect(events.map((x) => [x.partId, x.kind, x.cause])).toEqual([
      ['P1', 'burned-out', 'overpower'],
    ]);
    expect(run(engineFor(across('resistor-470', ['1', '2'])), 600, 1).events).toEqual([]);
  });

  it('REQ-FAIL-008: a wire across a 9 V battery reports the short at once and overheats it within 10 s', () => {
    const e = engineFor(nine().wire('top+:10', 'top-:10').build());
    const early = e.advance(0.1);
    expect(early.diagnostics.some((d) => d.code === 'source-shorted')).toBe(true);
    expect(early.parts['B1']?.load).toBeGreaterThan(1);
    const { events } = run(e, 9.9);
    expect(events.map((x) => [x.partId, x.kind])).toEqual([['B1', 'overheated']]);
  });

  it('REQ-FAIL-008: a damaged battery drives less current than a healthy one', () => {
    const healthy = engineFor(ledWith(470));
    const damaged = engineFor(ledWith(470));
    damaged.setDamage({ B1: { kind: 'overheated', at: 0 } });
    const a = healthy.solve().parts['D1']?.current ?? 0;
    const b = damaged.solve().parts['D1']?.current ?? 0;
    expect(b).toBeLessThan(a);
    // (9 − Vf) / (470 + 1.5 × 20) against (9 − Vf) / 471.5.
    expect(b / a).toBeGreaterThan(0.93);
    expect(b / a).toBeLessThan(0.95);
  });

  it('REQ-FAIL-009: a 15 mA LED uses under 1% of a 9 V battery in 10 min', () => {
    const { last } = run(engineFor(ledWith(470)), 600, 1);
    const soc = last.parts['B1']?.outputs['charge'] as number;
    expect(soc).toBeLessThan(1);
    expect(soc).toBeGreaterThan(0.99);
  });

  it('REQ-FAIL-009: about 100 mA for 30 min leaves about 90% of a 9 V battery', () => {
    // Four 330 Ω in parallel: 82.5 Ω, ≈ 107 mA, each resistor just under 0.25 W.
    let b = nine();
    for (let k = 0; k < 4; k++)
      b = b.part(`R${k + 1}`, 'resistor-330', {
        '1': `top+:${10 + k * 5}`,
        '2': `top-:${10 + k * 5}`,
      });
    const e = engineFor(b.build());
    const i0 = e.solve().parts['B1']?.current ?? 0;
    const { last, events } = run(e, 1800, 1);
    expect(events).toEqual([]);
    const i1 = last.parts['B1']?.current ?? 0;
    const soc = last.parts['B1']?.outputs['charge'] as number;
    // Hand calculation: charge used ≈ mean current × 1800 s, of 1800 C.
    expect(Math.abs(soc - (1 - (i0 + i1) / 2))).toBeLessThan(0.002);
    expect(soc).toBeGreaterThan(0.88);
    expect(soc).toBeLessThan(0.91);
    expect(i1).toBeLessThan(i0);
  });

  it('REQ-FAIL-021: a 100 µF 16 V can backwards across 9 V vents within 5 s and goes open', () => {
    const e = engineFor(across('cap-elec-100u', ['-', '+']));
    const { last, events } = run(e, 5);
    expect(events).toHaveLength(1);
    expect(events[0]?.partId).toBe('P1');
    expect(events[0]?.kind).toBe('vented');
    expect(events[0]?.cause).toBe('reverse-polarity');
    expect(events[0]?.quantity).toBe('voltage');
    expect(events[0]?.rating).toBe(1);
    expect(last.parts['P1']?.damage?.kind).toBe('vented');
    expect(Math.abs(last.parts['B1']?.current ?? 1)).toBeLessThan(1e-6);
  });

  // "Never fails" on the stepped path: 20 thermal time constants (τ = 1 s) reach the heat's
  // equilibrium at a load below 1, which can then never fail (timeToFail is Infinity).
  it('REQ-FAIL-021: at −0.5 V an electrolytic never fails (heat settles below 1)', () => {
    // 9 V across 15 kΩ : 1 kΩ puts about 0.55 V the wrong way round on the can.
    const doc = nine()
      .part('R1', 'resistor-15000', { '1': 'top+:5', '2': 'a10' })
      .part('R2', 'resistor-1000', { '1': 'b10', '2': 'top-:10' })
      .part('C1', 'cap-elec-100u', { '+': 'top-:12', '-': 'c10' })
      .build();
    const e = engineFor(doc);
    const { events, last } = run(e, 20, 0.5);
    expect(events).toHaveLength(0);
    expect(last.parts['C1']?.outputs['reverse']).toBe(true);
    const v = Number(last.parts['C1']?.outputs['voltage']);
    expect(v).toBeLessThan(-0.4);
    expect(v).toBeGreaterThan(-0.7);
  });

  /** Two 9 V batteries in series: 18 V between top+ and top−. */
  const eighteen = (defId: string) =>
    circuit()
      .part('B1', 'battery-9v', { '+': 'a1', '-': 'top-:1' })
      .part('B2', 'battery-9v', { '+': 'top+:3', '-': 'c1' })
      .part('C1', defId, { '+': 'top+:10', '-': 'top-:10' })
      .build();

  it('REQ-FAIL-022: 18 V on a 16 V can vents within 10 s; on a 25 V can it never does', () => {
    const { events } = run(engineFor(eighteen('cap-elec-100u')), 10, 0.5);
    expect(events).toHaveLength(1);
    expect(events[0]?.cause).toBe('overvoltage');
    expect(events[0]?.peak).toBeGreaterThan(17);
    expect(events[0]?.rating).toBe(16);
    const safe = run(engineFor(eighteen('cap-elec-47u')), 20, 0.5);
    expect(safe.events).toHaveLength(0);
  });

  /** A can straight across the bench supply at `volts` (1 A limit). */
  const onBench = (defId: string, volts: number) => {
    const e = engineFor(
      circuit()
        .part('PS1', 'bench-supply-15v', { '+': 'top+:1', '-': 'top-:1' })
        .part('C1', defId, { '+': 'top+:10', '-': 'top-:10' })
        .build(),
    );
    e.setInput('PS1', 'voltage', volts, 2);
    e.setInput('PS1', 'limit', 1, 2);
    return e;
  };

  // The supply tops out at 15 V, so 20 V is two settings in series: 15 V + a 5 V USB supply.
  it('REQ-FAIL-022: a 16 V can on the bench supply at 15 V never fails (heat settles below 1)', () => {
    const { events } = run(onBench('cap-elec-100u', 15), 20, 0.5);
    expect(events).toHaveLength(0);
  });

  it('REQ-FAIL-022: 20 V on a 16 V can vents within 10 s', () => {
    const e = engineFor(
      circuit()
        .part('PS1', 'bench-supply-15v', { '+': 'top+:1', '-': 'a1' })
        .part('U1', 'usb-5v', { '+': 'c1', '-': 'top-:1' })
        .part('C1', 'cap-elec-100u', { '+': 'top+:10', '-': 'top-:10' })
        .build(),
    );
    e.setInput('PS1', 'voltage', 15, 2);
    const { events } = run(e, 10, 0.5);
    expect(events).toHaveLength(1);
    expect(events[0]?.cause).toBe('overvoltage');
    expect(events[0]?.peak).toBeGreaterThan(19.5);
  });
});
