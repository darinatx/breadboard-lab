/**
 * Steps lessons (Phase 5 design §10.5; REQ-LES-020, 022, 024; ADR-013): one step at a
 * time, each finished for good. Circuit steps settle over sim time while running; point
 * steps over wall-clock time, even while stopped; info, action and damaged steps finish at
 * once. Pure.
 */
import { bindRoles } from './bind.ts';
import { evaluate, type EvalContext, type StepStart } from './evaluate.ts';
import { STEP_CHECK_KINDS, type Goal, type Lesson } from './schema.ts';
import { settleOne, type ObjectiveState, type SessionState, type StepInput } from './settle.ts';

/** How long the player must point at a hole for a point step (open question 10). */
export const POINT_SETTLE_MS = 500;

const isEventKind = (g: Goal) => (STEP_CHECK_KINDS as readonly string[]).includes(g.check.kind);

/** The step the player is on, or null (a checklist lesson, or finished). */
export function currentStep(lesson: Lesson, state: SessionState | null): Goal | null {
  if (lesson.mode !== 'steps' || !state || state.current === undefined) return null;
  return lesson.objectives[state.current] ?? null;
}

/** A failure now is the lesson's own request, and costs no star (REQ-LES-024). */
export function expectsDamage(lesson: Lesson, state: SessionState | null): boolean {
  return currentStep(lesson, state)?.check.kind === 'damaged';
}

const startOf = (ctx: Omit<EvalContext, 'binding'>): StepStart => ({
  actions: { ...(ctx.events?.actions ?? {}) },
  failures: ctx.events?.failures.length ?? 0,
});

const NOT_CHECKED: ObjectiveState = { met: null, since: null, ticked: false };

export function stepGuided(
  state: SessionState,
  lesson: Lesson,
  ctx: Omit<EvalContext, 'binding'>,
  input: StepInput,
): SessionState {
  const t = input.simTime;
  const now = ctx.events?.now ?? 0;
  // An edit or a sim reset restarts the current step's wait; finished steps stay finished.
  const fresh = input.docRevision !== state.docRevision || t < state.lastTime;
  const binding = bindRoles(lesson, ctx, state.binding);
  const objectives = { ...state.objectives };
  let current = state.current ?? 0;
  let stepStart = state.stepStart ?? { actions: {}, failures: 0 };

  while (current < lesson.objectives.length) {
    const g = lesson.objectives[current]!;
    const prev0 = objectives[g.id] ?? NOT_CHECKED;
    const prev = fresh ? { ...prev0, since: null } : prev0;
    const event = isEventKind(g);
    if (!event && !input.running) {
      objectives[g.id] = { ...NOT_CHECKED, ...(prev.shown ? { shown: prev.shown } : {}) };
      break;
    }
    const r = evaluate(g.check, { ...ctx, binding, stepStart, stepId: g.id });
    let next: ObjectiveState;
    if (g.check.kind === 'point') {
      const since = r.met ? (prev.since ?? now) : null;
      next = { met: r.met, since, ticked: since !== null && now - since >= POINT_SETTLE_MS };
    } else if (event) next = { met: r.met, since: null, ticked: r.met };
    else next = settleOne(g, prev, r, t);
    objectives[g.id] = next;
    if (!next.ticked) break;
    objectives[g.id] = { ...next, met: true, ticked: true };
    current++;
    stepStart = startOf(ctx);
  }
  return {
    binding,
    objectives,
    docRevision: input.docRevision,
    lastTime: t,
    complete: current >= lesson.objectives.length,
    current,
    stepStart,
  };
}
