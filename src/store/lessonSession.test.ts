import { describe, expect, it } from 'vitest';
import { sampleLesson } from '../../tests/helpers/sampleLesson.ts';
import { testCatalog } from '../../tests/helpers/testCatalog.ts';
import { holePoint } from '../circuit/geometry.ts';
import type { Lesson } from '../lessons/schema.ts';
import { createEngine } from '../sim/engine.ts';
import type { Timers } from '../worker/clock.ts';
import { createInlineWorker, createSimHost } from '../worker/host.ts';
import { createAppStore, type KeyValueStorage } from './appStore.ts';
import { LOCKED_NOTICE } from './editor.ts';
import { LAST_SCREEN_KEY, PROGRESS_KEY, UNLOCK_ALL_KEY } from './lessonSession.ts';

const flush = () => new Promise((r) => setTimeout(r, 0));
const at = (h: string) => holePoint(h) ?? { x: NaN, y: NaN };

function memory(
  init: Record<string, string> = {},
): KeyValueStorage & { data: Record<string, string> } {
  const data = { ...init };
  return { data, getItem: (k) => data[k] ?? null, setItem: (k, v) => void (data[k] = v) };
}

const second = (): Lesson => ({ ...sampleLesson(), id: 'test-second', order: 2, title: 'Second' });
const content = (extra: Record<string, unknown> = {}) => ({
  files: {
    'x/test-first-light.json': sampleLesson(),
    'x/test-second.json': second(),
    ...extra,
  },
  index: {
    chapters: [
      {
        chapter: 1,
        title: 'Basics',
        lessons: [
          'test-first-light',
          'test-second',
          ...Object.keys(extra).map((p) => p.split('/').pop()!.replace('.json', '')),
        ],
      },
    ],
  },
});

function setup(storage = memory(), extra: Record<string, unknown> = {}) {
  let t = 0;
  let fn: (() => void) | null = null;
  const timers: Timers = {
    now: () => t,
    setInterval: (f) => ((fn = f), 1),
    clearInterval: () => (fn = null),
  };
  const host = createSimHost(() => createInlineWorker(createEngine(testCatalog), timers));
  const store = createAppStore(storage, { catalog: testCatalog, host, lessons: content(extra) });
  const runFor = async (ms: number) => {
    for (let k = 0; k < ms / 50; k++) {
      t += 50;
      fn?.();
      await flush();
    }
    await flush();
  };
  return { store, storage, runFor, s: store.lessons, e: store.editor };
}

const placeLed = (e: ReturnType<typeof setup>['e'], anode: string, cathode: string) => {
  e.startPlacing('led-red');
  e.placeAt(at(anode));
  e.placeAt(at(cathode));
};

describe('lesson session', () => {
  it('REQ-LES-009: the first visit opens the list; lessons unlock in order; broken files are unavailable', () => {
    const { s } = setup(memory(), { 'x/test-broken.json': { id: 'test-broken' } });
    expect(s.screen.value).toEqual({ kind: 'list' });
    const [c] = s.chapters.value;
    expect(c?.lessons.map((l) => [l.id, l.state])).toEqual([
      ['test-first-light', 'open'],
      ['test-second', 'locked'],
      ['test-broken', 'unavailable'],
    ]);
    expect(c?.lessons[2]?.reason).toMatch(/is required/);
    expect(s.openLesson('test-second')).toBe(false);
  });

  it('REQ-LES-010: opening a lesson shows the intro and loads the start circuit with locks and the bin', async () => {
    const { s, e, store } = setup();
    expect(s.openLesson('test-first-light')).toBe(true);
    expect(s.screen.value).toEqual({ kind: 'lesson', id: 'test-first-light' });
    expect(s.introOpen.value).toBe(true);
    expect(e.doc.value).toEqual(sampleLesson().start.doc);
    expect(e.isLocked('R1')).toBe(true);
    expect(e.left('led-red')).toBe(1);
    expect(e.wiresAllowed()).toBe(sampleLesson().tools.wire);
    e.select({ kind: 'part', id: 'B1' });
    e.deleteSelected();
    expect(e.notice.value?.text).toBe(LOCKED_NOTICE);
    // Inputs on locked parts still go through the simulation, not the editor.
    expect(store.sim.running.value).toBe(false);
  });

  it('REQ-LES-011, REQ-LES-015, REQ-LES-016: objectives tick live; completion gives stars, saves progress and unlocks the next lesson', async () => {
    const { s, e, store, runFor, storage } = setup();
    s.openLesson('test-first-light');
    s.closeIntro();
    placeLed(e, 'b10', 'b12');
    store.sim.setRunning(true);
    await runFor(200);
    expect(s.state.value?.objectives['lit']).toMatchObject({ met: true, ticked: false });
    expect(s.completion.value).toBeNull();
    await runFor(600);
    expect(s.state.value?.complete).toBe(true);
    expect(s.completion.value?.stars).toBe(3);
    expect(s.completion.value?.recap['LED1.current']?.value).toBeGreaterThan(0.014);
    expect(JSON.parse(storage.data[PROGRESS_KEY]!)).toEqual({
      v: 1,
      lessons: { 'test-first-light': { stars: 3 } },
    });
    expect(s.chapters.value[0]?.lessons[1]?.state).toBe('open');
    expect(s.nextLessonId.value).toBe('test-second');
    expect(store.sim.running.value).toBe(true);
    expect(s.labelOf('LED1')).toMatch(/^LED/);
  });

  it('REQ-LES-012, REQ-LES-013: hints come in order; hint 3 shows the ghost and costs a star', async () => {
    const { s, e, store, runFor } = setup();
    s.openLesson('test-first-light');
    s.toggleGhost();
    expect(s.ghostVisible.value).toBe(false);
    s.nextHint();
    s.nextHint();
    expect(s.hintsShown.value).toBe(2);
    expect(s.attempt.value.tier3).toBe(false);
    s.nextHint();
    s.nextHint();
    expect(s.hintsShown.value).toBe(3);
    expect(s.attempt.value.tier3).toBe(true);
    expect(s.ghostVisible.value).toBe(true);
    s.toggleGhost();
    expect(s.ghostVisible.value).toBe(false);
    placeLed(e, 'b10', 'b12');
    store.sim.setRunning(true);
    await runFor(800);
    expect(s.completion.value?.stars).toBe(2);
    expect(s.completion.value?.missing).toEqual([
      'Finish without the third hint for the third star.',
    ]);
  });

  it('REQ-LES-017: a part burning out costs the second star; Restart starts a clean attempt', async () => {
    const { s, e, store, runFor } = setup();
    s.openLesson('test-first-light');
    placeLed(e, 'top+:20', 'top-:20');
    store.sim.setRunning(true);
    await runFor(1500);
    expect(Object.keys(store.sim.damage.value)).toHaveLength(1);
    expect(s.attempt.value.damaged).toBe(true);
    s.restart();
    expect(e.doc.value).toEqual(sampleLesson().start.doc);
    expect(e.undoable.value).toBe(false);
    expect(s.attempt.value).toEqual({ damaged: false, tier3: false });
    expect(store.sim.damage.value).toEqual({});
    expect(store.sim.running.value).toBe(false);
  });

  it('REQ-LES-017: with damage off, a would-have-failed part still costs the second star', async () => {
    const { s, e, store, runFor } = setup();
    store.setDamageEnabled(false);
    s.openLesson('test-first-light');
    placeLed(e, 'top+:20', 'top-:20');
    store.sim.setRunning(true);
    await runFor(1500);
    expect(store.sim.damage.value).toEqual({});
    expect(s.attempt.value.damaged).toBe(true);
    // Now build it properly: it completes with one star.
    e.select({
      kind: 'part',
      id: Object.keys(e.doc.value.parts).find(
        (k) => k.startsWith('LED') || !['B1', 'R1'].includes(k),
      )!,
    });
    e.deleteSelected();
    placeLed(e, 'b10', 'b12');
    store.sim.dismissFailure();
    await runFor(800);
    expect(s.completion.value?.stars).toBe(1);
  });

  it('REQ-LES-014: a mistake card shows once per occurrence and goes when fixed', async () => {
    const { s, e, store, runFor } = setup();
    s.openLesson('test-first-light');
    placeLed(e, 'b12', 'b10');
    store.sim.setRunning(true);
    await runFor(100);
    expect(s.mistakes.value.map((m) => m.detector)).toEqual(['led-backwards']);
    const key = s.mistakes.value[0]!.key;
    s.dismissMistake(key);
    await runFor(200);
    expect(s.mistakes.value).toEqual([]);
    expect(s.attempt.value).toEqual({ damaged: false, tier3: false });
    // Fixed, then made again: it shows again.
    e.select({ kind: 'part', id: key.split(':')[1]! });
    e.flipSelected();
    await runFor(100);
    expect(s.mistakes.value).toEqual([]);
    e.flipSelected();
    await runFor(100);
    expect(s.mistakes.value.map((m) => m.key)).toEqual([key]);
    e.flipSelected();
    await runFor(100);
    expect(s.mistakes.value).toEqual([]);
  });

  it('REQ-LES-009, REQ-SBX-001: exit returns to the list; the Sandbox has every part; the last screen reopens', async () => {
    const storage = memory();
    const { s, e } = setup(storage);
    s.openSandbox();
    expect(s.screen.value).toEqual({ kind: 'sandbox' });
    expect(storage.data[LAST_SCREEN_KEY]).toBe('sandbox');
    s.openLesson('test-first-light');
    expect(storage.data[LAST_SCREEN_KEY]).toBe('lesson:test-first-light');
    s.exitLesson();
    expect(s.screen.value).toEqual({ kind: 'list' });
    expect(e.isLocked('B1')).toBe(false);
    s.openSandbox();
    expect(e.left('led-red')).toBeNull();
    storage.data[LAST_SCREEN_KEY] = 'lesson:test-first-light';
    const again = setup(storage);
    expect(again.s.screen.value).toEqual({ kind: 'lesson', id: 'test-first-light' });
    expect(again.s.introOpen.value).toBe(true);
  });

  it('REQ-SBX-001: a remembered Free build (before Phase 6) opens the Sandbox', () => {
    const storage = memory({ [LAST_SCREEN_KEY]: 'free' });
    const { s } = setup(storage);
    expect(s.screen.value).toEqual({ kind: 'sandbox' });
  });

  it('REQ-LES-009, REQ-LES-016: unlock all, reset progress, and corrupt storage', () => {
    const storage = memory({ [PROGRESS_KEY]: '{oops' });
    const { s } = setup(storage);
    expect(s.progress.value.lessons).toEqual({});
    s.setUnlockAll(true);
    expect(storage.data[UNLOCK_ALL_KEY]).toBe('1');
    expect(s.chapters.value[0]?.lessons[1]?.state).toBe('open');
    storage.data[PROGRESS_KEY] = JSON.stringify({
      v: 1,
      lessons: { 'test-first-light': { stars: 2 } },
    });
    const again = setup(storage);
    expect(again.s.chapters.value[0]?.lessons[0]?.stars).toBe(2);
    again.s.resetProgress();
    expect(again.s.progress.value.lessons).toEqual({});
    expect(JSON.parse(storage.data[PROGRESS_KEY]!).lessons).toEqual({});
  });

  it('REQ-LES-016: storage that throws never breaks the session', () => {
    const base = memory();
    const lessonKey = (k: string) => k.startsWith('bbl.lessons') || k === LAST_SCREEN_KEY;
    const broken: KeyValueStorage = {
      getItem: (k) => {
        if (lessonKey(k)) throw new Error('blocked');
        return base.getItem(k);
      },
      setItem: (k, v) => {
        if (lessonKey(k)) throw new Error('full');
        base.setItem(k, v);
      },
    };
    expect(() => {
      const { s } = setup(broken as never);
      s.openLesson('test-first-light');
      s.setUnlockAll(true);
      s.resetProgress();
    }).not.toThrow();
  });
});
