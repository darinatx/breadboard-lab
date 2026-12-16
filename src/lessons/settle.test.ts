import { describe, expect, it } from 'vitest';
import { createBoard } from '../board/board.ts';
import { emptyCircuit, type CircuitDocument } from '../circuit/document.ts';
import type { PartReading, SimSnapshot } from '../sim/snapshot.ts';
import { sampleLesson } from '../../tests/helpers/sampleLesson.ts';
import { testCatalog } from '../../tests/helpers/testCatalog.ts';
import type { Inputs } from './evaluate.ts';
import type { Lesson } from './schema.ts';
import { initialState, SETTLE_SECONDS, step, type SessionState } from './settle.ts';

const doc: CircuitDocument = {
  ...emptyCircuit(),
  parts: {
    ...sampleLesson().start.doc.parts,
    D1: {
      id: 'D1',
      defId: 'led-red',
      label: 'LED1',
      rotation: 0,
      pinHoles: { anode: 'b10', cathode: 'b14' },
    },
    S1: {
      id: 'S1',
      defId: 'pushbutton-tactile',
      label: 'S1',
      rotation: 0,
      pinHoles: { '1a': 'e20', '1b': 'f20', '2a': 'e22', '2b': 'f22' },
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
const snap = (lit: boolean, t: number, damaged = false): SimSnapshot => ({
  revision: 1,
  status: 'ok',
  nodeVoltages: [],
  parts: { D1: reading(lit, damaged) },
  diagnostics: [],
  simTime: t,
});

/** Drives `step` with snapshots; returns the final state. */
function drive(
  lesson: Lesson,
  frames: {
    lit: boolean;
    t: number;
    damaged?: boolean;
    running?: boolean;
    rev?: number;
    inputs?: Inputs;
  }[],
  start: SessionState = initialState(lesson),
): SessionState {
  let s = start;
  for (const f of frames)
    s = step(
      s,
      lesson,
      {
        doc,
        board: createBoard(doc.board),
        catalog: testCatalog,
        snap: snap(f.lit, f.t, f.damaged),
        inputs: f.inputs ?? {},
      },
      { simTime: f.t, running: f.running ?? true, docRevision: f.rev ?? 0 },
    );
  return s;
}
const frames = (from: number, to: number, lit: boolean, extra = {}) =>
  Array.from({ length: Math.round((to - from) / 0.05) + 1 }, (_, i) => ({
    lit,
    t: from + i * 0.05,
    ...extra,
  }));

describe('settling', () => {
  it('REQ-LES-007: an objective ticks only after holding for 0.5 s of sim time', () => {
    expect(SETTLE_SECONDS).toBe(0.5);
    const l = sampleLesson();
    expect(drive(l, frames(0, 0.45, true)).objectives['lit']).toMatchObject({
      met: true,
      ticked: false,
    });
    const done = drive(l, frames(0, 0.5, true));
    expect(done.objectives['lit']?.ticked).toBe(true);
    expect(done.complete).toBe(true);
  });

  it('REQ-LES-007: lit for 0.3 s then burned out never ticks', () => {
    const s = drive(sampleLesson(), [
      ...frames(0, 0.3, true),
      ...frames(0.35, 2, false, { damaged: true }),
    ]);
    expect(s.objectives['lit']).toMatchObject({ met: false, ticked: false });
    expect(s.complete).toBe(false);
  });

  it('REQ-LES-007: an objective unticks if it stops holding before the lesson is complete', () => {
    const l = sampleLesson();
    l.objectives.push({
      id: 'never',
      text: 'x',
      check: { kind: 'part-state', role: 'LED1', state: 'lit', value: false },
    });
    const ticked = drive(l, frames(0, 0.6, true));
    expect(ticked.objectives['lit']?.ticked).toBe(true);
    const lost = drive(l, frames(0.65, 0.7, false), ticked);
    expect(lost.objectives['lit']?.ticked).toBe(false);
  });

  it('REQ-LES-004: while stopped nothing is checked; edits and Reset restart settling', () => {
    const l = sampleLesson();
    expect(drive(l, [{ lit: true, t: 0.2, running: false }]).objectives['lit']).toMatchObject({
      met: null,
      ticked: false,
    });
    const half = drive(l, frames(0, 0.4, true));
    expect(drive(l, [{ lit: true, t: 0.45, rev: 1 }], half).objectives['lit']?.since).toBe(0.45);
    expect(drive(l, [{ lit: true, t: 0.1 }], half).objectives['lit']?.since).toBe(0.1);
  });

  it('REQ-LES-007: a complete lesson stays complete', () => {
    const l = sampleLesson();
    const done = drive(l, frames(0, 0.5, true));
    expect(drive(l, frames(0.55, 1, false, { damaged: true }), done)).toBe(done);
  });

  it('REQ-LES-005: a conditional ticks once every case has held for 0.5 s; an edit clears shown cases', () => {
    const l = sampleLesson();
    l.roles['S1'] = { kind: 'pushbutton' };
    l.objectives = [
      {
        id: 'push',
        text: '[LED1] follows [S1]',
        check: {
          kind: 'conditional',
          inputs: [{ role: 'S1', key: 'pressed' }],
          cases: [
            {
              values: [true],
              then: { kind: 'part-state', role: 'LED1', state: 'lit', value: true },
            },
            {
              values: [false],
              then: { kind: 'part-state', role: 'LED1', state: 'lit', value: false },
            },
          ],
        },
      },
    ];
    const pressed = { inputs: { S1: { pressed: true } } };
    const released = drive(l, frames(0, 0.6, false));
    expect(released.objectives['push']).toMatchObject({ shown: [false, true], ticked: false });
    const short = drive(l, frames(0.65, 0.9, true, pressed), released);
    expect(short.objectives['push']).toMatchObject({
      shown: [false, true],
      caseIndex: 0,
      ticked: false,
    });
    const both = drive(l, frames(0.95, 1.5, true, pressed), short);
    expect(both.objectives['push']).toMatchObject({ shown: [true, true], ticked: true });
    expect(both.complete).toBe(true);
    const edited = drive(l, frames(0.65, 1.2, true, { ...pressed, rev: 3 }), released);
    expect(edited.objectives['push']).toMatchObject({ shown: [true, false], ticked: false });
  });
});
