import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { circuit } from '../circuit/builder.ts';
import { context, inputsOf, simulate } from '../../tests/helpers/lessonSim.ts';
import { evaluate, type AppEvents, type Binding } from './evaluate.ts';
import type { Check, Objective } from './schema.ts';

/** 9 V → 470 Ω (R1) → red LED (D1) → back; LED backwards when `flip`. */
const ledCircuit = (flip = false) =>
  circuit()
    .part('B1', 'battery-9v', { '+': 'top+:1', '-': 'top-:1' })
    .part('R1', 'resistor-470', { '1': 'top+:5', '2': 'a10' })
    .part(
      'D1',
      'led-red',
      flip ? { anode: 'b14', cathode: 'b10' } : { anode: 'b10', cathode: 'b14' },
    )
    .wire('c14', 'top-:10');

const bind: Binding = { B1: 'B1', R1: 'R1', LED1: 'D1' };
const run = (
  o: Objective,
  doc = ledCircuit().build(),
  extra: Parameters<typeof simulate>[1] = {},
  binding = bind,
) => {
  const snap = simulate(doc, extra);
  return evaluate(o, { ...context(doc, snap, extra.inputs), binding });
};

describe('objective evaluator', () => {
  it('REQ-LES-005: part-state follows whether the LED is lit', () => {
    const lit: Objective = { kind: 'part-state', role: 'LED1', state: 'lit', value: true };
    expect(run(lit).met).toBe(true);
    expect(run(lit, ledCircuit(true).build()).met).toBe(false);
    expect(run({ ...lit, value: false }, ledCircuit(true).build()).met).toBe(true);
    expect(run(lit, ledCircuit().build(), {}, { ...bind, LED1: null }).met).toBe(false);
  });

  it('REQ-LES-005: a current range uses the inspector value and includes its bounds', () => {
    const r = run({ kind: 'range', quantity: 'current', role: 'LED1', min: 0, max: 1 });
    const i = r.live!.value;
    expect(i).toBeGreaterThan(0.014);
    expect(i).toBeLessThan(0.0155);
    expect(run({ kind: 'range', quantity: 'current', role: 'LED1', min: i, max: i }).met).toBe(
      true,
    );
    expect(
      run({ kind: 'range', quantity: 'current', role: 'LED1', min: i * 1.0001, max: 1 }).met,
    ).toBe(false);
    expect(r.live).toMatchObject({ unit: 'A', min: 0, max: 1 });
  });

  it('REQ-LES-005: a voltage range reads between two pins', () => {
    const r = run({
      kind: 'range',
      quantity: 'voltage',
      plus: 'R1.1',
      minus: 'R1.2',
      min: 6.5,
      max: 7.5,
    });
    expect(r.met).toBe(true);
    expect(r.live?.value).toBeCloseTo(0.0149 * 470, 1);
    const unplaced = ledCircuit().part('R2', 'resistor-470', { '1': 'a20', '2': null }).build();
    expect(
      run(
        { kind: 'range', quantity: 'voltage', plus: 'R2.1', minus: 'R2.2', min: -1, max: 1 },
        unplaced,
        {},
        {
          ...bind,
          R2: 'R2',
        },
      ).met,
    ).toBe(false);
  });

  it('REQ-LES-005: meter-reading checks the mode and the reading', () => {
    const o: Objective = { kind: 'meter-reading', mode: 'V', min: 8.8, max: 9.1 };
    const meter = { mode: 'V' as const, red: 'top+:20', black: 'top-:20' };
    expect(run(o, undefined, { meter }).met).toBe(true);
    expect(run(o, undefined, { meter: { ...meter, mode: 'A' } }).met).toBe(false);
    expect(run(o, undefined, { meter: { ...meter, red: null } }).met).toBe(false);
    expect(run(o).met).toBe(false);
  });

  it('REQ-LES-005: series means one shared node that nothing else touches', () => {
    const series: Objective = { kind: 'connection', relation: 'series', roles: ['R1', 'LED1'] };
    expect(run(series).met).toBe(true);
    const tapped = ledCircuit()
      .part('D2', 'led-green', { anode: 'c10', cathode: 'top-:30' })
      .build();
    expect(run(series, tapped).met).toBe(false);
    expect(run({ ...series, roles: ['R1', 'R1'] }).met).toBe(false);
  });

  it('REQ-LES-005: an ammeter in series counts as a wire for series checks', () => {
    // R1 ends in row 10; the LED starts in row 20; the meter bridges them.
    const doc = circuit()
      .part('B1', 'battery-9v', { '+': 'top+:1', '-': 'top-:1' })
      .part('R1', 'resistor-470', { '1': 'top+:5', '2': 'a10' })
      .part('D1', 'led-red', { anode: 'b20', cathode: 'b24' })
      .wire('c24', 'top-:10')
      .build();
    const series: Objective = { kind: 'connection', relation: 'series', roles: ['R1', 'LED1'] };
    expect(run(series, doc).met).toBe(false);
    expect(run(series, doc, { meter: { mode: 'A', red: 'e10', black: 'e20' } }).met).toBe(true);
    expect(run(series, doc, { meter: { mode: 'V', red: 'e10', black: 'e20' } }).met).toBe(false);
  });

  it('REQ-LES-005: parallel means the same two nodes; same-node compares pins', () => {
    const doc = ledCircuit().part('D2', 'led-green', { anode: 'd10', cathode: 'd14' }).build();
    const b = { ...bind, LED2: 'D2' };
    expect(
      run({ kind: 'connection', relation: 'parallel', roles: ['LED1', 'LED2'] }, doc, {}, b).met,
    ).toBe(true);
    expect(
      run({ kind: 'connection', relation: 'parallel', roles: ['R1', 'LED1'] }, doc, {}, b).met,
    ).toBe(false);
    expect(
      run({ kind: 'connection', relation: 'same-node', pins: ['R1.2', 'LED2.anode'] }, doc, {}, b)
        .met,
    ).toBe(true);
    expect(
      run({ kind: 'connection', relation: 'same-node', pins: ['R1.1', 'LED2.anode'] }, doc, {}, b)
        .met,
    ).toBe(false);
  });

  it('REQ-LES-005: a conditional picks the case for the current inputs', () => {
    // The button straddles the channel between R1's end (row 10) and the LED (row 12).
    const doc = circuit()
      .part('B1', 'battery-9v', { '+': 'top+:1', '-': 'top-:1' })
      .part('R1', 'resistor-470', { '1': 'top+:5', '2': 'a10' })
      .part('S1', 'pushbutton-tactile', { '1a': 'e10', '1b': 'f10', '2a': 'e12', '2b': 'f12' })
      .part('D1', 'led-red', { anode: 'a12', cathode: 'a16' })
      .wire('b16', 'top-:10')
      .build();
    const o: Objective = {
      kind: 'conditional',
      inputs: [{ role: 'S1', key: 'pressed' }],
      cases: [
        { values: [true], then: { kind: 'part-state', role: 'LED1', state: 'lit', value: true } },
        { values: [false], then: { kind: 'part-state', role: 'LED1', state: 'lit', value: false } },
      ],
    };
    const b = { ...bind, S1: 'S1' };
    expect(run(o, doc, {}, b)).toMatchObject({ met: true, caseIndex: 1 });
    expect(run(o, doc, { inputs: inputsOf(['S1', 'pressed', true]) }, b)).toMatchObject({
      met: true,
      caseIndex: 0,
    });
    expect(run({ ...o, cases: [o.cases[0]!] }, doc, {}, b)).toMatchObject({
      met: false,
      caseIndex: -1,
    });
  });

  it('REQ-LES-017: no-damage fails on damage now or earlier in the attempt', () => {
    const doc = ledCircuit().build();
    const snap = simulate(doc);
    expect(evaluate({ kind: 'no-damage' }, { ...context(doc, snap), binding: bind }).met).toBe(
      true,
    );
    expect(
      evaluate(
        { kind: 'no-damage' },
        { ...context(doc, snap), binding: bind, attemptDamaged: true },
      ).met,
    ).toBe(false);
    const burned = circuit()
      .part('B1', 'battery-9v', { '+': 'top+:1', '-': 'top-:1' })
      .part('D1', 'led-red', { anode: 'top+:5', cathode: 'top-:5' })
      .build();
    const s = simulate(burned, { seconds: 2 });
    expect(evaluate({ kind: 'no-damage' }, { ...context(burned, s), binding: bind }).met).toBe(
      false,
    );
    expect(
      evaluate(
        { kind: 'part-state', role: 'LED1', state: 'lit', value: true },
        { ...context(burned, s), binding: bind },
      ).met,
    ).toBe(false);
  });

  it('REQ-LES-005, REQ-LES-006: a part-state objective about an unbound role is never met', () => {
    const doc = ledCircuit().build();
    const snap = simulate(doc);
    const unbound = { ...context(doc, snap), binding: { ...bind, LED1: null } };
    for (const value of [true, false])
      expect(evaluate({ kind: 'part-state', role: 'LED1', state: 'lit', value }, unbound).met).toBe(
        false,
      );
  });

  it('REQ-LES-005, REQ-LES-017: no-damage fails while a part runs over its rating, before it fails', () => {
    const hot = circuit()
      .part('B1', 'battery-9v', { '+': 'top+:1', '-': 'top-:1' })
      .part('R1', 'resistor-220', { '1': 'top+:5', '2': 'a10' })
      .part('D1', 'led-red', { anode: 'b10', cathode: 'b12' })
      .wire('a12', 'top-:10')
      .build();
    const s = simulate(hot);
    expect(s.parts['D1']?.damage).toBeUndefined();
    expect(s.parts['D1']?.load).toBeGreaterThan(1);
    expect(evaluate({ kind: 'no-damage' }, { ...context(hot, s), binding: bind }).met).toBe(false);
  });

  it('REQ-LES-005: all and any combine', () => {
    const t: Objective = { kind: 'no-damage' };
    const f: Objective = { kind: 'part-state', role: 'LED1', state: 'lit', value: false };
    expect(run({ kind: 'all', of: [t, f] }).met).toBe(false);
    expect(run({ kind: 'any', of: [t, f] }).met).toBe(true);
  });

  it('REQ-LES-004: evaluation never throws and is deterministic', () => {
    const doc = ledCircuit().build();
    const snap = simulate(doc);
    const role = fc.constantFrom('B1', 'R1', 'LED1', 'X9');
    const pin = fc
      .tuple(role, fc.constantFrom('1', '2', 'anode', '+', 'zz'))
      .map(([r, p]) => `${r}.${p}`);
    const leaf: fc.Arbitrary<Objective> = fc.oneof(
      fc.record({
        kind: fc.constant('part-state' as const),
        role,
        state: fc.constant('lit' as const),
        value: fc.boolean(),
      }),
      fc.record({
        kind: fc.constant('range' as const),
        quantity: fc.constant('current' as const),
        role,
        min: fc.double(),
        max: fc.double(),
      }),
      fc.record({
        kind: fc.constant('range' as const),
        quantity: fc.constant('voltage' as const),
        plus: pin,
        minus: pin,
        min: fc.double(),
        max: fc.double(),
      }),
      fc.record({
        kind: fc.constant('connection' as const),
        relation: fc.constantFrom('series' as const, 'parallel' as const),
        roles: fc.tuple(role, role),
      }),
      fc.record({
        kind: fc.constant('connection' as const),
        relation: fc.constant('same-node' as const),
        pins: fc.tuple(pin, pin),
      }),
      fc.constant({ kind: 'no-damage' as const }),
    );
    const binding = fc.dictionary(
      role,
      fc.option(fc.constantFrom('B1', 'R1', 'D1', 'nope'), { nil: null }),
    );
    fc.assert(
      fc.property(fc.array(leaf, { minLength: 1, maxLength: 4 }), binding, (of, b) => {
        const o: Objective = { kind: 'all', of };
        const ctx = { ...context(doc, snap), binding: b };
        expect(evaluate(o, ctx)).toEqual(evaluate(o, ctx));
      }),
      { numRuns: 300 },
    );
  });
});

describe('step-only checks (design §10.4)', () => {
  const doc = ledCircuit().build();
  const base = { ...context(doc, simulate(doc)), binding: bind };
  const events = (e: Partial<AppEvents>): AppEvents => ({
    shown: [],
    actions: {},
    acknowledged: new Set(),
    failures: [],
    binOpen: false,
    now: 0,
    ...e,
  });

  it('REQ-LES-022: point needs the hole, every included hole and no excluded one', () => {
    const o: Check = { kind: 'point', hole: 'c10', includes: ['f10'], excludes: ['c14'] };
    const at = (shown: string[]) => evaluate(o, { ...base, events: events({ shown }) }).met;
    expect(at(['c10', 'f10'])).toBe(true);
    expect(at(['c10'])).toBe(false);
    expect(at(['c10', 'f10', 'c14'])).toBe(false);
    expect(evaluate(o, base).met).toBe(false);
  });

  it('REQ-LES-022: action counts from the step start; open-bin is also met while the bin shows', () => {
    const run = { kind: 'action', action: 'run' } as const;
    const stepStart = { actions: { run: 1 }, failures: 0 };
    expect(evaluate(run, { ...base, stepStart, events: events({ actions: { run: 1 } }) }).met).toBe(
      false,
    );
    expect(evaluate(run, { ...base, stepStart, events: events({ actions: { run: 2 } }) }).met).toBe(
      true,
    );
    const bin = { kind: 'action', action: 'open-bin' } as const;
    expect(evaluate(bin, { ...base, events: events({ binOpen: true }) }).met).toBe(true);
  });

  it('REQ-LES-020: info is met once its step was acknowledged', () => {
    const e = events({ acknowledged: new Set(['read']) });
    expect(evaluate({ kind: 'info' }, { ...base, events: e, stepId: 'read' }).met).toBe(true);
    expect(evaluate({ kind: 'info' }, { ...base, events: e, stepId: 'other' }).met).toBe(false);
  });
});
