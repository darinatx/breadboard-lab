/**
 * Runs a lesson against a circuit headlessly through the real engine and the same `step`
 * the app uses (Phase 5 design §7, §10.7; REQ-LES-008). Conditional objectives are driven
 * through every case; steps lessons replay the fixture's events.
 */
import { createBoard } from '../../src/board/board.ts';
import { connectedHoles } from '../../src/circuit/connectivity.ts';
import { deleteItem, flipPart, replacePart } from '../../src/circuit/commands.ts';
import type {
  CircuitDocument,
  InputValue,
  PartId,
  PlacedPart,
  Wire,
} from '../../src/circuit/document.ts';
import type { AppEvents, Inputs } from '../../src/lessons/evaluate.ts';
import { bindRoles } from '../../src/lessons/bind.ts';
import type { Action, Lesson } from '../../src/lessons/schema.ts';
import { initialState, step, type SessionState } from '../../src/lessons/settle.ts';
import { currentStep, expectsDamage } from '../../src/lessons/steps.ts';
import type { MeterConfig } from '../../src/sim/instruments/meter.ts';
import { createEngine } from '../../src/sim/engine.ts';
import type { SimSnapshot } from '../../src/sim/snapshot.ts';
import { testCatalog } from './testCatalog.ts';

/** What a player does in a steps lesson, in order (design §10.7). */
export type FixtureEvent =
  | { next: true }
  | { point: string }
  | { action: Action }
  | { add: { parts?: PlacedPart[]; wires?: Wire[] } }
  | { remove: string[] }
  | { flip: PartId }
  | { replace: PartId }
  | { meter: MeterConfig }
  | { run: number };

export interface Fixture {
  kind: 'solution' | 'near-miss';
  description: string;
  doc: CircuitDocument;
  meter?: MeterConfig;
  events?: FixtureEvent[];
}

export interface RunResult {
  complete: boolean;
  state: SessionState;
  snap: SimSnapshot;
  damaged: boolean;
  /** The circuit at the end (steps lessons edit it). */
  doc: CircuitDocument;
}

const DT = 0.05;
/** Sim seconds held per input case: comfortably over the 0.5 s settle time. */
const HOLD = 1;

export function runLesson(
  lesson: Lesson,
  doc: CircuitDocument,
  meter?: MeterConfig,
  events?: FixtureEvent[],
): RunResult {
  if (lesson.mode === 'steps') return runSteps(lesson, doc, meter, events ?? []);
  const engine = createEngine(testCatalog);
  engine.load(doc, 1);
  if (meter) engine.setMeter(meter, 1);
  const board = createBoard(doc.board);
  let inputs: Record<string, Record<string, InputValue>> = {};
  let state = initialState(lesson, 1);
  let damaged = false;
  let snap = engine.solve();
  const ctx = () => ({
    doc,
    board,
    catalog: testCatalog,
    snap,
    inputs: inputs as Inputs,
    attemptDamaged: damaged,
  });

  const hold = () => {
    for (let t = 0; t < HOLD - 1e-9; t += DT) {
      snap = engine.advance(DT);
      if (snap.events?.length) damaged = true;
      state = step(state, lesson, ctx(), {
        simTime: snap.simTime ?? 0,
        running: true,
        docRevision: 1,
      });
    }
  };

  // Cases to show: every case of every top-level conditional, in order; else just run.
  const binding = bindRoles(lesson, ctx());
  const plans = lesson.objectives.flatMap((g) => {
    const c = g.check;
    if (c.kind !== 'conditional') return [];
    return c.cases.map((k) =>
      c.inputs.map((inp, i) => [binding[inp.role] ?? null, inp.key, k.values[i]!] as const),
    );
  });
  if (plans.length === 0) hold();
  for (const plan of plans) {
    for (const [partId, key, value] of plan) {
      if (!partId) continue;
      engine.setInput(partId, key, value, 1);
      inputs = { ...inputs, [partId]: { ...inputs[partId], [key]: value } };
    }
    hold();
  }
  return { complete: state.complete, state, snap, damaged, doc };
}

/** Replays a steps fixture's events through the engine and the step machine. */
function runSteps(
  lesson: Lesson,
  start: CircuitDocument,
  meter: MeterConfig | undefined,
  script: FixtureEvent[],
): RunResult {
  const engine = createEngine(testCatalog);
  let doc = start;
  let rev = 1;
  engine.load(doc, rev);
  engine.setPowered(false, rev);
  if (meter) engine.setMeter(meter, rev);
  let snap = engine.solve();
  let state = initialState(lesson, rev);
  let running = false;
  let damaged = false;
  let now = 0;
  let shown: readonly string[] = [];
  const actions: Partial<Record<Action, number>> = {};
  const acknowledged = new Set<string>();
  const failures: AppEvents['failures'][number][] = [];
  const count = (a: Action, n = 1) => (actions[a] = (actions[a] ?? 0) + n);

  const tick = () => {
    state = step(
      state,
      lesson,
      {
        doc,
        board: createBoard(doc.board),
        catalog: testCatalog,
        snap,
        inputs: {},
        attemptDamaged: damaged,
        events: { shown, actions: { ...actions }, acknowledged, failures, binOpen: false, now },
      },
      { simTime: snap.simTime ?? 0, running, docRevision: rev },
    );
  };
  const edit = (next: CircuitDocument) => {
    doc = next;
    engine.load(doc, ++rev);
    snap = engine.solve();
  };
  const advance = (seconds: number) => {
    for (let t = 0; t < seconds - 1e-9; t += DT) {
      snap = engine.advance(DT);
      now += DT * 1000;
      for (const e of snap.events ?? []) {
        // Damage the current step asked for costs nothing (REQ-LES-024).
        if (!expectsDamage(lesson, state)) damaged = true;
        failures.push({ partId: e.partId, wouldHave: !!e.wouldHave });
      }
      tick();
    }
  };

  tick();
  for (const e of script) {
    if ('next' in e) {
      const g = currentStep(lesson, state);
      if (g) acknowledged.add(g.id);
    } else if ('point' in e) {
      shown = connectedHoles(createBoard(doc.board), doc, e.point);
      for (let i = 0; i < 3; i++, now += 300) tick();
      shown = [];
    } else if ('action' in e) {
      count(e.action);
      if (e.action === 'stop') {
        running = false;
        engine.setPowered(false, rev);
      }
    } else if ('add' in e) {
      const parts = e.add.parts ?? [];
      const wires = e.add.wires ?? [];
      edit({
        ...doc,
        parts: { ...doc.parts, ...Object.fromEntries(parts.map((p) => [p.id, p])) },
        wires: { ...doc.wires, ...Object.fromEntries(wires.map((w) => [w.id, w])) },
      });
      count('place', parts.length + wires.length);
    } else if ('remove' in e) {
      for (const id of e.remove) {
        const r = deleteItem(doc, id);
        if (!r.ok) throw new Error(`can't remove ${id}`);
        edit(r.value);
      }
      count('delete', e.remove.length);
    } else if ('flip' in e) {
      const r = flipPart(doc, testCatalog, e.flip);
      if (!r.ok) throw new Error(`can't flip ${e.flip}`);
      edit(r.value);
      count('flip');
    } else if ('replace' in e) {
      const r = replacePart(doc, e.replace);
      if (!r.ok) throw new Error(`can't replace ${e.replace}`);
      edit(r.value.doc);
    } else if ('meter' in e) {
      engine.setMeter(e.meter.mode === 'off' ? null : e.meter, rev);
      snap = engine.solve();
      count('open-meter');
    } else if ('run' in e) {
      if (!running) {
        count('run');
        running = true;
        engine.setPowered(true, rev);
      }
      advance(e.run);
      continue;
    }
    tick();
  }
  return { complete: state.complete, state, snap, damaged, doc };
}
