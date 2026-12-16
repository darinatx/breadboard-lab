import { describe, expect, it } from 'vitest';
import { createBoard } from '../board/board.ts';
import { emptyCircuit, type CircuitDocument } from '../circuit/document.ts';
import type { PartReading, SimSnapshot } from '../sim/snapshot.ts';
import { sampleStepsLesson } from '../../tests/helpers/sampleLesson.ts';
import { testCatalog } from '../../tests/helpers/testCatalog.ts';
import type { AppEvents } from './evaluate.ts';
import type { Lesson } from './schema.ts';
import { initialState, step, type SessionState } from './settle.ts';
import { currentStep, expectsDamage, POINT_SETTLE_MS } from './steps.ts';
import { stars } from './stars.ts';
import { runLesson } from '../../tests/helpers/lessonHarness.ts';

const lesson = sampleStepsLesson();
const doc: CircuitDocument = {
  ...emptyCircuit(),
  parts: {
    ...lesson.start.doc.parts,
    D1: {
      id: 'D1',
      defId: 'led-red',
      label: 'LED1',
      rotation: 0,
      pinHoles: { anode: 'b10', cathode: 'b12' },
    },
  },
};
const reading = (lit: boolean, damaged = false): PartReading => ({
  included: true,
  complete: true,
  pinVoltages: {},
  pinCurrents: {},
  current: lit ? 0.015 : 0,
  power: 0,
  outputs: { lit },
  pinNodes: { anode: 1, cathode: 2 },
  ...(damaged ? { damage: { kind: 'burned-out', at: 0 } } : {}),
});

interface Frame {
  t?: number;
  now?: number;
  lit?: boolean;
  damaged?: boolean;
  running?: boolean;
  events?: Partial<AppEvents>;
}
const events = (e: Partial<AppEvents> = {}): AppEvents => ({
  shown: [],
  actions: {},
  acknowledged: new Set(),
  failures: [],
  binOpen: false,
  now: 0,
  ...e,
});
function drive(l: Lesson, frames: Frame[], start = initialState(l)): SessionState {
  let s = start;
  for (const f of frames) {
    const snap: SimSnapshot = {
      revision: 1,
      status: 'ok',
      nodeVoltages: [],
      parts: { D1: reading(f.lit ?? false, f.damaged) },
      diagnostics: [],
      simTime: f.t ?? 0,
    };
    s = step(
      s,
      l,
      {
        doc,
        board: createBoard(doc.board),
        catalog: testCatalog,
        snap,
        inputs: {},
        events: events({ ...f.events, now: f.now ?? 0 }),
      },
      { simTime: f.t ?? 0, running: f.running ?? false, docRevision: 0 },
    );
  }
  return s;
}
const read = { acknowledged: new Set(['read']) };

describe('steps lessons (design §10.5)', () => {
  it('REQ-LES-020: only the current step is checked; Next finishes an info step', () => {
    // LED1 is lit and running, but the first step is still the info step.
    let s = drive(lesson, [{ lit: true, running: true, t: 1 }]);
    expect(s.current).toBe(0);
    expect(currentStep(lesson, s)?.id).toBe('read');
    expect(s.objectives['lit']?.ticked).toBe(false);
    s = drive(lesson, [{ events: read }], s);
    expect(s.current).toBe(1);
    expect(s.objectives['read']?.ticked).toBe(true);
  });

  it(`REQ-LES-022: a point step settles after ${POINT_SETTLE_MS} ms of pointing, even while stopped`, () => {
    const at = (now: number, shown: string[]) => ({ now, events: { ...read, shown } });
    let s = drive(lesson, [at(1000, ['a10', 'b10', 'c10', 'd10', 'e10']), at(1400, ['c10'])]);
    expect(s.current).toBe(1);
    // Pointing at the other half too (f10) doesn't count, and restarts the wait.
    s = drive(lesson, [at(1450, ['c10', 'f10']), at(1600, ['c10']), at(2050, ['c10'])], s);
    expect(s.current).toBe(1);
    s = drive(lesson, [at(2100, ['c10'])], s);
    expect(s.current).toBe(2);
  });

  it('REQ-LES-022: an action step waits for a new action after it starts', () => {
    const pointed = [
      { now: 0, events: { ...read, shown: ['c10'], actions: { place: 1 } } },
      { now: 600, events: { ...read, shown: ['c10'], actions: { place: 1 } } },
    ];
    let s = drive(lesson, pointed);
    expect(s.current).toBe(2);
    expect(s.stepStart?.actions.place).toBe(1);
    s = drive(lesson, [{ now: 700, events: { ...read, actions: { place: 2 } } }], s);
    expect(s.current).toBe(3);
  });

  it('REQ-LES-020: finished steps stay finished; circuit steps wait for Run and settle; completion', () => {
    const s0: SessionState = { ...initialState(lesson), current: 3 };
    let s = drive(lesson, [{ lit: true, running: false }], s0);
    expect(s.objectives['lit']?.met).toBeNull();
    s = drive(
      lesson,
      [
        { lit: true, running: true, t: 0.1 },
        { lit: true, running: true, t: 0.4 },
      ],
      s,
    );
    expect(s.complete).toBe(false);
    s = drive(lesson, [{ lit: true, running: true, t: 0.65 }], s);
    expect(s.complete).toBe(true);
    expect(s.objectives['lit']?.ticked).toBe(true);
    // Once complete, nothing changes it.
    expect(drive(lesson, [{ lit: false, running: true, t: 1 }], s)).toBe(s);
  });

  it('REQ-LES-024: a damaged step finishes on a failure of its role, and that damage is expected', () => {
    const l: Lesson = {
      ...lesson,
      objectives: [
        { id: 'burn', text: 'Burn out [LED1].', check: { kind: 'damaged', role: 'LED1' } },
        {
          id: 'safe',
          text: 'Light [LED1] safely.',
          check: { kind: 'all', of: [{ kind: 'no-damage' }] },
        },
      ],
    };
    let s = drive(l, [{ running: true, t: 0.1 }]);
    expect(expectsDamage(l, s)).toBe(true);
    // A would-have-failed event (damage off) counts too (open question 15).
    s = drive(
      l,
      [{ running: true, t: 0.2, events: { failures: [{ partId: 'D1', wouldHave: true }] } }],
      s,
    );
    expect(s.current).toBe(1);
    expect(expectsDamage(l, s)).toBe(false);
    // The attempt stays undamaged, so stars aren't lost for it.
    expect(stars({ damaged: false, tier3: false })).toBe(3);
  });

  it('REQ-LES-020: a checklist lesson has no current step', () => {
    const l: Lesson = { ...lesson, mode: 'checklist' };
    expect(currentStep(l, initialState(l))).toBeNull();
    expect(expectsDamage(l, initialState(l))).toBe(false);
  });
});

describe('steps fixtures replay (design §10.7)', () => {
  const led = {
    id: 'p1',
    defId: 'led-red',
    label: 'LED1',
    rotation: 0 as const,
    pinHoles: { anode: 'b10', cathode: 'b12' },
  };
  const start = lesson.start.doc;

  it('REQ-LES-008, REQ-LES-022: a scripted player finishes every step through the real engine', () => {
    const r = runLesson(lesson, start, undefined, [
      { next: true },
      { point: 'c10' },
      { add: { parts: [led] } },
      { run: 1 },
    ]);
    expect(r.state.current).toBe(4);
    expect(r.complete).toBe(true);
  });

  it('REQ-LES-008, REQ-LES-022: pointing at the wrong half or never running does not finish', () => {
    expect(
      runLesson(lesson, start, undefined, [{ next: true }, { point: 'f10' }]).state.current,
    ).toBe(1);
    const r = runLesson(lesson, start, undefined, [
      { next: true },
      { point: 'c10' },
      { add: { parts: [led] } },
    ]);
    expect(r.state.current).toBe(3);
    expect(r.complete).toBe(false);
  });
});
