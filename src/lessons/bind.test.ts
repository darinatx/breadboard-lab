import { describe, expect, it } from 'vitest';
import { circuit } from '../circuit/builder.ts';
import { context, simulate } from '../../tests/helpers/lessonSim.ts';
import { sampleLesson } from '../../tests/helpers/sampleLesson.ts';
import { bindRoles } from './bind.ts';
import { evaluate } from './evaluate.ts';
import type { Lesson } from './schema.ts';

/** Needs LED1 and LED2 lit. */
const twoLeds = (): Lesson => {
  const l = sampleLesson();
  l.roles['LED2'] = { kind: 'led' };
  l.objectives = [
    {
      id: 'one',
      text: '[LED1]',
      check: { kind: 'part-state', role: 'LED1', state: 'lit', value: true },
    },
    {
      id: 'two',
      text: '[LED2]',
      check: { kind: 'part-state', role: 'LED2', state: 'lit', value: true },
    },
  ];
  return l;
};

/** Battery and 470 Ω locked as in the sample lesson; LEDs added by the test. */
const base = () =>
  circuit()
    .part('B1', 'battery-9v', { '+': 'top+:1', '-': 'top-:1' })
    .part('R1', 'resistor-470', { '1': 'top+:5', '2': 'a10' })
    .wire('c14', 'top-:10');

const relabel = (
  doc: ReturnType<ReturnType<typeof base>['build']>,
  labels: Record<string, string>,
) => {
  for (const [id, label] of Object.entries(labels)) doc.parts[id]!.label = label;
  return doc;
};

describe('role binding', () => {
  it('REQ-LES-006: locked roles keep their part; a matching label binds next', () => {
    const doc = relabel(
      base()
        .part('pA', 'led-red', { anode: 'b10', cathode: 'b12' })
        .part('pB', 'led-red', { anode: 'b10', cathode: 'b14' })
        .build(),
      { pA: 'LED1', pB: 'LED2' },
    );
    const b = bindRoles(sampleLesson(), context(doc, simulate(doc)));
    // pA is labelled LED1, though only pB is lit.
    expect(b).toEqual({ B1: 'B1', R1: 'R1', LED1: 'pA' });
  });

  it('REQ-LES-006: two LEDs satisfy LED1 and LED2 whichever order they were placed in', () => {
    // Two LEDs in series from row 10 to row 14 (via row 12).
    for (const [first, second] of [
      ['pA', 'pB'],
      ['pB', 'pA'],
    ] as const) {
      const doc = relabel(
        base()
          .part(first, 'led-red', { anode: 'b10', cathode: 'b12' })
          .part(second, 'led-red', { anode: 'c12', cathode: 'd14' })
          .build(),
        { [first]: 'LED7', [second]: 'LED8' },
      );
      const ctx = context(doc, simulate(doc));
      const b = bindRoles(twoLeds(), ctx);
      expect(new Set([b['LED1'], b['LED2']])).toEqual(new Set(['pA', 'pB']));
      for (const g of twoLeds().objectives)
        expect(evaluate(g.check, { ...ctx, binding: b }).met).toBe(true);
    }
  });

  it('REQ-LES-006: without labels, the part that meets the objective binds', () => {
    const doc = relabel(
      base()
        .part('pA', 'led-red', { anode: 'b12', cathode: 'b10' })
        .part('pB', 'led-red', { anode: 'c10', cathode: 'c14' })
        .build(),
      { pA: 'LED5', pB: 'LED6' },
    );
    expect(bindRoles(sampleLesson(), context(doc, simulate(doc)))['LED1']).toBe('pB');
  });

  it('REQ-LES-006: a tie keeps the previous binding, else label order', () => {
    const doc = relabel(
      base()
        .part('pA', 'led-red', { anode: 'b30', cathode: 'b32' })
        .part('pB', 'led-red', { anode: 'b40', cathode: 'b42' })
        .build(),
      { pA: 'LED5', pB: 'LED6' },
    );
    const ctx = context(doc, simulate(doc));
    expect(bindRoles(sampleLesson(), ctx)['LED1']).toBe('pA');
    expect(bindRoles(sampleLesson(), ctx, { B1: 'B1', R1: 'R1', LED1: 'pB' })['LED1']).toBe('pB');
    const none = base().build();
    expect(bindRoles(sampleLesson(), context(none, simulate(none)))['LED1']).toBeNull();
  });

  it('REQ-LES-006: four same-kind parts bind in under 2 ms', () => {
    const l = twoLeds();
    l.roles['LED3'] = { kind: 'led' };
    l.roles['LED4'] = { kind: 'led' };
    let b = base();
    for (let i = 0; i < 4; i++)
      b = b.part(`p${i}`, 'led-red', { anode: `b${20 + i * 3}`, cathode: `b${21 + i * 3}` });
    const doc = b.build();
    const ctx = context(doc, simulate(doc));
    bindRoles(l, ctx);
    const runs = 50;
    const t0 = performance.now();
    for (let i = 0; i < runs; i++) bindRoles(l, ctx);
    expect((performance.now() - t0) / runs).toBeLessThan(2);
  });
});
