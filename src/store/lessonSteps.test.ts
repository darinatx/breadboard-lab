/** Steps lessons in the session store (Phase 5 design §10.4–10.6). */
import { describe, expect, it } from 'vitest';
import { sampleStepsLesson } from '../../tests/helpers/sampleLesson.ts';
import { testCatalog } from '../../tests/helpers/testCatalog.ts';
import { holePoint } from '../circuit/geometry.ts';
import type { Lesson } from '../lessons/schema.ts';
import { createEngine } from '../sim/engine.ts';
import type { Timers } from '../worker/clock.ts';
import { createInlineWorker, createSimHost } from '../worker/host.ts';
import { createAppStore, type KeyValueStorage, type WallClock } from './appStore.ts';

const flush = () => new Promise((r) => setTimeout(r, 0));
const at = (h: string) => holePoint(h) ?? { x: NaN, y: NaN };
const memory = (): KeyValueStorage => {
  const data: Record<string, string> = {};
  return { getItem: (k) => data[k] ?? null, setItem: (k, v) => void (data[k] = v) };
};

/** Read, point, place, then burn LED1 out on purpose and light a new one safely. */
const breaking = (): Lesson => ({
  ...sampleStepsLesson(),
  id: 'test-breaking',
  order: 2,
  objectives: [
    { id: 'place', text: 'Place [LED1].', check: { kind: 'action', action: 'place' } },
    {
      id: 'burn',
      text: 'Run, and watch [LED1] burn out.',
      check: { kind: 'damaged', role: 'LED1' },
    },
  ],
});

function setup() {
  let t = 0;
  let fn: (() => void) | null = null;
  const timers: Timers = {
    now: () => t,
    setInterval: (f) => ((fn = f), 1),
    clearInterval: () => (fn = null),
  };
  let pending: { at: number; f: () => void }[] = [];
  const clock: WallClock = {
    now: () => t,
    setTimeout: (f, ms) => {
      const p = { at: t + ms, f };
      pending.push(p);
      return () => (pending = pending.filter((x) => x !== p));
    },
  };
  const host = createSimHost(() => createInlineWorker(createEngine(testCatalog), timers));
  const store = createAppStore(memory(), {
    catalog: testCatalog,
    host,
    clock,
    lessons: {
      files: { 'x/test-steps.json': sampleStepsLesson(), 'x/test-breaking.json': breaking() },
      index: {
        chapters: [{ chapter: 1, title: 'Basics', lessons: ['test-steps', 'test-breaking'] }],
      },
    },
  });
  const runFor = async (ms: number) => {
    for (let k = 0; k < ms / 50; k++) {
      t += 50;
      fn?.();
      const due = pending.filter((p) => p.at <= t);
      pending = pending.filter((p) => p.at > t);
      due.forEach((p) => p.f());
      await flush();
    }
    await flush();
  };
  store.lessons.setUnlockAll(true);
  return { store, runFor, s: store.lessons, e: store.editor };
}

describe('steps lessons in the app (design §10.4–10.6)', () => {
  it('REQ-LES-020, REQ-LES-021, REQ-LES-022: Next, pointing, placing and Run finish the steps in order, with markers', async () => {
    const { s, e, store, runFor } = setup();
    s.openLesson('test-steps');
    s.closeIntro();
    expect(s.step.value?.id).toBe('read');
    expect(s.marks.value).toEqual({ holes: [], parts: [] });
    s.next();
    expect(s.step.value?.id).toBe('point');
    expect(s.marks.value.holes).toEqual(['c10']);
    // Pointing at the strip for half a second, while stopped.
    store.setHover('c10');
    await runFor(250);
    expect(s.step.value?.id).toBe('point');
    await runFor(300);
    expect(s.step.value?.id).toBe('place');
    store.setHover(null);
    e.startPlacing('led-red');
    e.placeAt(at('b10'));
    e.placeAt(at('b12'));
    expect(s.step.value?.id).toBe('lit');
    const led = Object.keys(e.doc.value.parts).find((k) => !['B1', 'R1'].includes(k))!;
    expect(s.marks.value.parts).toEqual([led]);
    store.sim.setRunning(true);
    await runFor(900);
    expect(s.state.value?.complete).toBe(true);
    // No hints in this lesson, so finishing gives 3 stars (open question 11).
    expect(s.completion.value?.stars).toBe(3);
  });

  it('REQ-LES-022: any new step leaves wire mode, so a later step can select the wire', async () => {
    const { s, e, store, runFor } = setup();
    s.openLesson('test-steps');
    s.closeIntro();
    s.next();
    store.setHover('c10');
    await runFor(600);
    store.setHover(null);
    expect(s.step.value?.id).toBe('place');
    // Adding a wire in wire mode finishes the place step; the next step starts in select.
    e.toggleWireMode();
    e.wireTap(at('a30'));
    e.wireTap(at('a33'));
    expect(Object.keys(e.doc.value.wires)).toContain('w1');
    expect(s.step.value?.id).toBe('lit');
    expect(e.tool.value.kind).toBe('select');
  });

  it('REQ-LES-022: a point step leaves wire mode when it starts, and only then', () => {
    const { s, e } = setup();
    s.openLesson('test-steps');
    s.closeIntro();
    e.toggleWireMode();
    expect(e.tool.value.kind).toBe('wiring');
    s.next();
    expect(s.step.value?.id).toBe('point');
    expect(e.tool.value.kind).toBe('select');
    // The player may turn it on again during the step.
    e.toggleWireMode();
    expect(e.tool.value.kind).toBe('wiring');
  });

  it('REQ-LES-020: Restart starts again from the first step', () => {
    const { s } = setup();
    s.openLesson('test-steps');
    s.next();
    expect(s.step.value?.id).toBe('point');
    s.restart();
    expect(s.step.value?.id).toBe('read');
  });

  it('REQ-LES-024: damage a step asks for costs no star', async () => {
    const { s, e, store, runFor } = setup();
    s.openLesson('test-breaking');
    e.startPlacing('led-red');
    e.placeAt(at('top+:20'));
    e.placeAt(at('top-:20'));
    expect(s.step.value?.id).toBe('burn');
    store.sim.setRunning(true);
    await runFor(1500);
    expect(Object.keys(store.sim.damage.value)).toHaveLength(1);
    expect(s.state.value?.complete).toBe(true);
    expect(s.attempt.value.damaged).toBe(false);
  });

  it('REQ-LES-022: the editor reports flip, delete and undo, and the app reports run, stop and the meter', () => {
    const { s, e, store } = setup();
    s.openLesson('test-steps');
    e.startPlacing('led-red');
    e.placeAt(at('b10'));
    e.placeAt(at('b12'));
    const led = Object.keys(e.doc.value.parts).find((k) => !['B1', 'R1'].includes(k))!;
    e.select({ kind: 'part', id: led });
    e.flipSelected();
    e.undo();
    e.select({ kind: 'part', id: led });
    e.deleteSelected();
    store.sim.setRunning(true);
    store.sim.setRunning(false);
    e.setMeterMode('V');
    e.openSheet('meter');
    expect(s.actions.value).toEqual({
      place: 1,
      flip: 1,
      undo: 1,
      delete: 1,
      run: 1,
      stop: 1,
      'open-meter': 2,
    });
  });
});
