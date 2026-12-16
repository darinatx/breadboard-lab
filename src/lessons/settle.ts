/**
 * Lesson state per snapshot (Phase 5 design §5.3; REQ-LES-005, 007): binding, evaluation,
 * settling and conditional cases, and completion. Pure.
 */
import { bindRoles } from './bind.ts';
import {
  evaluate,
  type Binding,
  type EvalContext,
  type Evaluation,
  type LiveValue,
  type StepStart,
} from './evaluate.ts';
import type { Goal, Lesson } from './schema.ts';
import { stepGuided } from './steps.ts';

/** An objective must hold this long, in sim seconds, before it ticks (REQ-LES-007). */
export const SETTLE_SECONDS = 0.5;

export interface ObjectiveState {
  /** null: not checked (stopped). */
  met: boolean | null;
  /** Sim time it became met, or null. */
  since: number | null;
  ticked: boolean;
  live?: LiveValue;
  /** Conditional objectives: which cases have been shown, and the current one. */
  shown?: boolean[];
  caseIndex?: number;
}

export interface SessionState {
  binding: Binding;
  objectives: Record<string, ObjectiveState>;
  docRevision: number;
  lastTime: number;
  complete: boolean;
  /** Steps lessons: the current step's index, and the event counters when it began. */
  current?: number;
  stepStart?: StepStart;
}

export interface StepInput {
  simTime: number;
  running: boolean;
  /** Changes on every document edit; clears settling and shown cases. */
  docRevision: number;
}

export function initialState(lesson: Lesson, docRevision = 0): SessionState {
  return {
    binding: {},
    objectives: Object.fromEntries(
      lesson.objectives.map((g) => [
        g.id,
        {
          met: null,
          since: null,
          ticked: false,
          ...(g.check.kind === 'conditional'
            ? { shown: g.check.cases.map(() => false), caseIndex: -1 }
            : {}),
        },
      ]),
    ),
    docRevision,
    lastTime: 0,
    complete: false,
    ...(lesson.mode === 'steps' ? { current: 0, stepStart: { actions: {}, failures: 0 } } : {}),
  };
}

/** Settles one evaluated objective at sim time `t` (design §5.3). */
export function settleOne(g: Goal, prev: ObjectiveState, r: Evaluation, t: number): ObjectiveState {
  const live = r.live ? { live: r.live } : {};
  if (g.check.kind === 'conditional') {
    const shown = [...(prev.shown ?? g.check.cases.map(() => false))];
    const idx = r.caseIndex ?? -1;
    // The case's objective must hold for the settle time with the inputs unchanged.
    const since =
      r.met && idx >= 0 ? (prev.caseIndex === idx && prev.since !== null ? prev.since : t) : null;
    if (since !== null && t - since >= SETTLE_SECONDS) shown[idx] = true;
    const all = shown.every(Boolean);
    return { met: all, since, ticked: all, shown, caseIndex: idx, ...live };
  }
  const since = r.met ? (prev.since ?? t) : null;
  return { met: r.met, since, ticked: since !== null && t - since >= SETTLE_SECONDS, ...live };
}

export function step(
  state: SessionState,
  lesson: Lesson,
  ctx: Omit<EvalContext, 'binding'>,
  input: StepInput,
): SessionState {
  if (state.complete) return state;
  if (lesson.mode === 'steps') return stepGuided(state, lesson, ctx, input);
  const t = input.simTime;
  const fresh = input.docRevision !== state.docRevision || t < state.lastTime;
  const base = fresh ? initialState(lesson, input.docRevision) : state;

  if (!input.running) {
    const objectives = Object.fromEntries(
      Object.entries(base.objectives).map(([id, o]): [string, ObjectiveState] => {
        const next: ObjectiveState = { ...o, met: null, since: null, ticked: false };
        delete next.live;
        return [id, next];
      }),
    );
    return { ...base, objectives, docRevision: input.docRevision, lastTime: t };
  }

  const binding = bindRoles(lesson, ctx, base.binding);
  const full: EvalContext = { ...ctx, binding };
  const objectives: Record<string, ObjectiveState> = {};
  for (const g of lesson.objectives) {
    const prev = base.objectives[g.id] ?? { met: null, since: null, ticked: false };
    objectives[g.id] = settleOne(g, prev, evaluate(g.check, full), t);
  }
  const complete = lesson.objectives.every((g) => objectives[g.id]?.ticked);
  return { binding, objectives, docRevision: input.docRevision, lastTime: t, complete };
}
