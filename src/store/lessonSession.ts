/**
 * Lesson session (Phase 5 design §4, §5.5, §5.6; REQ-LES-009…017): screens, the open
 * lesson, attempts, hints, ghost, mistake cards, completion and progress. Calls the pure
 * functions in `lessons/` on every snapshot (ADR-012), and, in steps lessons, on every app
 * event the player makes (design §10.4, ADR-013).
 */
import {
  batch,
  computed,
  effect,
  signal,
  untracked,
  type ReadonlySignal,
  type Signal,
} from '@preact/signals';
import { createBoard } from '../board/board.ts';
import type { HoleKey } from '../board/keys.ts';
import { holePoint } from '../circuit/geometry.ts';
import type { Point } from '../board/geometry.ts';
import type { Catalog } from '../catalog/index.ts';
import { emptyCircuit, type CircuitDocument, type PartId } from '../circuit/document.ts';
import { detect, type Mistake } from '../lessons/detectors.ts';
import type { AppEvents, EvalContext } from '../lessons/evaluate.ts';
import { errorText, parseIndex, parseLesson, type LessonError } from '../lessons/load.ts';
import {
  readProgress,
  recordStars,
  unlocked,
  writeProgress,
  type Progress,
} from '../lessons/progress.ts';
import { recapValues, type RecapValue } from '../lessons/recap.ts';
import type { Action, ChapterIndex, Lesson } from '../lessons/schema.ts';
import { initialState, step, type SessionState } from '../lessons/settle.ts';
import { missingStars, stars, type Attempt, type Stars } from '../lessons/stars.ts';
import { currentStep, expectsDamage, POINT_SETTLE_MS } from '../lessons/steps.ts';
import type { SimSnapshot } from '../sim/snapshot.ts';
import type { KeyValueStorage, WallClock } from './appStore.ts';
import type { Allowance, createEditor } from './editor.ts';
import type { SimBridge } from './simBridge.ts';

export const PROGRESS_KEY = 'bbl.lessons.progress';
export const UNLOCK_ALL_KEY = 'bbl.lessons.unlockAll';
export const LAST_SCREEN_KEY = 'bbl.screen.last';

export type Screen = { kind: 'list' } | { kind: 'sandbox' } | { kind: 'lesson'; id: string };

export interface LessonEntry {
  id: string;
  title: string;
  order: number;
  stars: Stars | null;
  /** 'unavailable': the file failed to load (the reason says why). */
  state: 'open' | 'locked' | 'unavailable';
  reason?: string;
}

export interface ChapterEntry {
  chapter: number;
  title: string;
  lessons: LessonEntry[];
}

export interface Completion {
  stars: Stars;
  missing: string[];
  recap: Record<string, RecapValue | null>;
}

type Editor = ReturnType<typeof createEditor>;

export interface SessionDeps {
  catalog: Catalog;
  editor: Editor;
  sim: SimBridge;
  storage: KeyValueStorage | null;
  /** Lesson files by path (`…/<id>.json`) and the parsed index JSON. */
  files: Record<string, unknown>;
  index: unknown;
  /** Written by the session, read by the editor (REQ-LES-010). */
  locked: Signal<ReadonlySet<string>>;
  allowance: Signal<Allowance | null>;
  /** Holes highlighted right now (point steps). */
  shown?: ReadonlySignal<readonly HoleKey[]>;
  clock?: WallClock;
  /** Pans board points into view when a step marks them (REQ-LES-021). */
  reveal?: (points: readonly Point[]) => void;
  /** Opens the Sandbox's circuit into the editor, and saves it on leaving (REQ-SBX-001). */
  sandbox?: { open(): void; leave(): void };
}

/** Results before the first snapshot: steps lessons are checked while stopped too. */
const NO_RESULTS: SimSnapshot = {
  revision: 0,
  status: 'ok',
  nodeVoltages: [],
  parts: {},
  diagnostics: [],
  simTime: 0,
};

/** What a step marks on the board: holes, and the parts its roles are bound to. */
export interface Marks {
  holes: readonly HoleKey[];
  parts: readonly string[];
}

const idOfPath = (p: string) =>
  p
    .split('/')
    .pop()!
    .replace(/\.json$/, '');

function safeGet(storage: KeyValueStorage | null, key: string): string | null {
  try {
    return storage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}
function safeSet(storage: KeyValueStorage | null, key: string, value: string): void {
  try {
    storage?.setItem(key, value);
  } catch {
    // Storage full or blocked: progress stays in memory (REQ-LES-016).
  }
}

export function createLessonSession(deps: SessionDeps) {
  const { catalog, editor, sim, storage } = deps;
  const clock = deps.clock ?? { now: () => Date.now(), setTimeout: () => () => {} };

  // ── Content ──────────────────────────────────────────────────────────
  const parsedIndex = parseIndex(deps.index);
  const index: ChapterIndex | null = parsedIndex.ok ? parsedIndex.value : null;
  const loaded = new Map<
    string,
    { ok: true; lesson: Lesson } | { ok: false; errors: LessonError[] }
  >();
  for (const [path, json] of Object.entries(deps.files)) {
    const id = idOfPath(path);
    if (id === 'index') continue;
    const r = parseLesson(json, catalog, id);
    loaded.set(id, r.ok ? { ok: true, lesson: r.value } : { ok: false, errors: r.error });
    if (!r.ok) console.warn(`Lesson ${id} is unavailable:\n${r.error.map(errorText).join('\n')}`);
  }
  if (!parsedIndex.ok)
    console.warn(`Lesson index is invalid:\n${parsedIndex.error.map(errorText).join('\n')}`);
  const lessonOf = (id: string): Lesson | null => {
    const l = loaded.get(id);
    return l?.ok ? l.lesson : null;
  };

  // ── Progress and settings ────────────────────────────────────────────
  const progress = signal<Progress>(readProgress(safeGet(storage, PROGRESS_KEY)));
  const unlockAll = signal(safeGet(storage, UNLOCK_ALL_KEY) === '1');
  const open = computed(() =>
    index ? unlocked(index, progress.value, unlockAll.value) : new Set<string>(),
  );
  const chapters = computed<ChapterEntry[]>(() =>
    (index?.chapters ?? []).map((c) => ({
      chapter: c.chapter,
      title: c.title,
      lessons: c.lessons.map((id, i): LessonEntry => {
        const l = loaded.get(id);
        const best = progress.value.lessons[id]?.stars ?? null;
        if (!l || !l.ok)
          return {
            id,
            title: id,
            order: i + 1,
            stars: null,
            state: 'unavailable',
            reason: l ? errorText(l.errors[0]!) : 'Lesson file is missing',
          };
        return {
          id,
          title: l.lesson.title,
          order: i + 1,
          stars: best,
          state: open.value.has(id) ? 'open' : 'locked',
          ...(open.value.has(id) ? {} : { reason: 'Finish the lesson before it' }),
        };
      }),
    })),
  );

  // ── Session state ────────────────────────────────────────────────────
  const screen = signal<Screen>({ kind: 'list' });
  const lesson = signal<Lesson | null>(null);
  const state = signal<SessionState | null>(null);
  const hintsShown = signal(0);
  const ghostVisible = signal(false);
  const introOpen = signal(false);
  const mistakes = signal<readonly Mistake[]>([]);
  const completion = signal<Completion | null>(null);
  const attempt = signal<Attempt>({ damaged: false, tier3: false });
  // App events this attempt (steps lessons; design §10.4).
  const actions = signal<Readonly<Partial<Record<Action, number>>>>({});
  const acknowledged = signal<ReadonlySet<string>>(new Set());
  const failureLog = signal<AppEvents['failures']>([]);
  const binOpen = signal(false);
  /** Bumped by the point-step timer, to check again once the wait is over. */
  const tick = signal(0);
  let cancelTimer = () => {};
  let lastRunning = false;
  let lastMeterMode = editor.meterConfig.peek().mode;
  let docRevision = 0;
  let lastDoc: CircuitDocument | null = null;
  let lastFailureKey = 0;
  /** Mistakes seen in the latest snapshot, and those the player closed. */
  let activeMistakes = new Set<string>();
  const dismissed = new Set<string>();
  let lastCtx: EvalContext | null = null;

  const remember = (s: Screen) =>
    safeSet(storage, LAST_SCREEN_KEY, s.kind === 'lesson' ? `lesson:${s.id}` : s.kind);

  const leaveWorkbench = () => {
    if (screen.peek().kind === 'sandbox') deps.sandbox?.leave();
    sim.setRunning(false);
  };

  const startAttempt = (l: Lesson) => {
    sim.setRunning(false);
    editor.resetDocument(l.start.doc);
    editor.setMeterMode(l.start.meter ?? 'off');
    lastMeterMode = l.start.meter ?? 'off';
    lastRunning = false;
    cancelTimer();
    editor.setProbe('red', null);
    editor.setProbe('black', null);
    editor.select(null);
    docRevision++;
    lastDoc = editor.doc.peek();
    lastFailureKey = Math.max(0, ...sim.failures.peek().map((f) => f.key));
    activeMistakes = new Set();
    dismissed.clear();
    batch(() => {
      deps.locked.value = new Set(l.start.locked);
      deps.allowance.value = { parts: l.bin, wire: l.tools.wire };
      state.value = initialState(l, docRevision);
      attempt.value = { damaged: false, tier3: false };
      hintsShown.value = 0;
      ghostVisible.value = false;
      mistakes.value = [];
      completion.value = null;
      actions.value = {};
      acknowledged.value = new Set();
      failureLog.value = [];
    });
  };
  const recordAction = (a: Action) => {
    if (!lesson.peek()) return;
    actions.value = { ...actions.peek(), [a]: (actions.peek()[a] ?? 0) + 1 };
  };
  const currentGoal = computed(() => {
    const l = lesson.value;
    return l ? currentStep(l, state.value) : null;
  });
  const marks = computed<Marks>(() => {
    const g = currentGoal.value;
    const binding = state.value?.binding ?? {};
    return {
      holes: g?.marks?.holes ?? [],
      parts: (g?.marks?.roles ?? []).flatMap((r) => {
        const id = binding[r];
        return id && editor.doc.value.parts[id] ? [id] : [];
      }),
    };
  });

  const session = {
    chapters,
    screen,
    lesson,
    state,
    hintsShown,
    ghostVisible,
    introOpen,
    mistakes,
    completion,
    attempt,
    progress,
    unlockAll,
    /** Steps lessons: the current step, what it marks, and the player's actions. */
    step: currentGoal,
    marks,
    actions,
    recordAction,
    /** Next on an info step (REQ-LES-020). */
    next() {
      const g = currentGoal.peek();
      if (g?.check.kind === 'info') acknowledged.value = new Set([...acknowledged.peek(), g.id]);
    },
    /** The parts bin is showing (it opening counts as 'open-bin'). */
    setBinOpen(open: boolean) {
      if (open && !binOpen.peek()) recordAction('open-bin');
      binOpen.value = open;
    },
    /** Something was added or changed since the lesson started (confirm before leaving). */
    dirty: computed(() => editor.undoable.value),

    /** Opens a lesson fresh, with its intro (REQ-LES-010). False if locked or unavailable. */
    openLesson(id: string): boolean {
      const l = lessonOf(id);
      if (!l || !open.peek().has(id)) return false;
      leaveWorkbench();
      batch(() => {
        lesson.value = l;
        startAttempt(l);
        introOpen.value = true;
        screen.value = { kind: 'lesson', id };
      });
      remember(screen.peek());
      return true;
    },
    /** Back to the list; the lesson's circuit is discarded (REQ-LES-016 note). */
    exitLesson() {
      sim.setRunning(false);
      batch(() => {
        lesson.value = null;
        state.value = null;
        completion.value = null;
        mistakes.value = [];
        introOpen.value = false;
        deps.locked.value = new Set();
        deps.allowance.value = null;
        screen.value = { kind: 'list' };
      });
      remember(screen.peek());
    },
    showList() {
      if (screen.peek().kind === 'lesson') return session.exitLesson();
      leaveWorkbench();
      screen.value = { kind: 'list' };
      remember(screen.peek());
    },
    /** The Sandbox: every part, the last circuit used (REQ-SBX-001; Phase 6 design §5.9). */
    openSandbox() {
      if (screen.peek().kind === 'lesson') session.exitLesson();
      batch(() => {
        deps.locked.value = new Set();
        deps.allowance.value = null;
        if (deps.sandbox) deps.sandbox.open();
        else {
          editor.resetDocument(emptyCircuit());
          editor.setMeterMode('off');
        }
        screen.value = { kind: 'sandbox' };
      });
      remember(screen.peek());
    },
    /** Restart: the start circuit again, damage cleared, a new attempt (not undoable). */
    restart() {
      const l = lesson.peek();
      if (l) startAttempt(l);
    },
    closeIntro() {
      introOpen.value = false;
    },
    reopenIntro() {
      introOpen.value = true;
    },
    /** Shows the next hint tier; tier 3 is recorded for stars (REQ-LES-012). */
    nextHint() {
      const n = hintsShown.peek();
      if (n >= 3) return;
      batch(() => {
        hintsShown.value = n + 1;
        if (n + 1 === 3) {
          attempt.value = { ...attempt.peek(), tier3: true };
          ghostVisible.value = true;
        }
      });
    },
    toggleGhost() {
      if (hintsShown.peek() >= 3) ghostVisible.value = !ghostVisible.peek();
    },
    dismissMistake(key: string) {
      dismissed.add(key);
      mistakes.value = mistakes.peek().filter((m) => m.key !== key);
    },
    closeCompletion() {
      completion.value = null;
    },
    /** The next lesson in the index, if there is one and it's open. */
    nextLessonId: computed(() => {
      const l = lesson.value;
      if (!l || !index) return null;
      const all = index.chapters.flatMap((c) => c.lessons);
      const next = all[all.indexOf(l.id) + 1];
      return next && open.value.has(next) ? next : null;
    }),
    /** The bound part's label for a role, else the role name (REQ-LES-011). */
    labelOf(role: string): string {
      const id = state.value?.binding[role];
      return (id && editor.doc.value.parts[id]?.label) || role;
    },
    /** Values for the lesson's text placeholders from the latest results. */
    valuesFor(text: string): Record<string, RecapValue | null> {
      return lastCtx ? recapValues(text, lastCtx) : {};
    },
    setUnlockAll(on: boolean) {
      unlockAll.value = on;
      safeSet(storage, UNLOCK_ALL_KEY, on ? '1' : '0');
    },
    resetProgress() {
      progress.value = readProgress(null);
      safeSet(storage, PROGRESS_KEY, writeProgress(progress.peek()));
    },
    /** A replaced locked part stays locked (REQ-FAIL-015 in a lesson). */
    partReplaced(oldId: PartId, newId: PartId) {
      const locks = deps.locked.peek();
      if (locks.has(oldId)) deps.locked.value = new Set([...locks, newId]);
    },
  };

  // ── Every snapshot: evaluate, detect, complete ───────────────────────
  const disposers = [
    effect(() => {
      // Failures during the attempt cost the second star (REQ-LES-017), unless the current
      // step asked for them (REQ-LES-024).
      const cards = sim.failures.value;
      const fresh = cards.filter((c) => c.key > lastFailureKey && !c.event.partId.startsWith('__'));
      lastFailureKey = Math.max(lastFailureKey, ...cards.map((c) => c.key));
      const l = lesson.peek();
      if (!fresh.length || !l || completion.peek() || state.peek()?.complete) return;
      batch(() => {
        if (!expectsDamage(l, state.peek())) attempt.value = { ...attempt.peek(), damaged: true };
        failureLog.value = [
          ...failureLog.peek(),
          ...[...fresh]
            .sort((a, b) => a.key - b.key)
            .map((c) => ({ partId: c.event.partId, wouldHave: !!c.event.wouldHave })),
        ];
      });
    }),
    // Run, Stop and opening the meter are actions a step can wait for (REQ-LES-022).
    effect(() => {
      const on = sim.running.value;
      if (on === lastRunning) return;
      lastRunning = on;
      recordAction(on ? 'run' : 'stop');
    }),
    // On phones the Meter button opens its sheet without choosing a mode.
    effect(() => {
      if (editor.sheet.value === 'meter') untracked(() => recordAction('open-meter'));
    }),
    effect(() => {
      const mode = editor.meterConfig.value.mode;
      if (mode === lastMeterMode) return;
      if (lastMeterMode === 'off') recordAction('open-meter');
      lastMeterMode = mode;
    }),
    // Every new step leaves wire mode (REQ-LES-022): otherwise a touch hold starts a wire
    // instead of highlighting, and a tap on a wire doesn't select it. A step that needs a wire
    // says to press Wire. Runs on step changes only, so the player may turn it on again.
    effect(() => {
      const g = currentGoal.value;
      if (!g) return;
      untracked(() => {
        if (editor.tool.value.kind === 'wiring') editor.tool.value = { kind: 'select' };
      });
    }),
    // A new step's markers pan into view (REQ-LES-021).
    effect(() => {
      const g = currentGoal.value;
      if (!g?.marks) return;
      const m = marks.peek();
      const doc = editor.doc.peek();
      const holes = [
        ...m.holes,
        ...m.parts.flatMap((id) =>
          Object.values(doc.parts[id]?.pinHoles ?? {}).filter((h): h is string => !!h),
        ),
      ];
      const points = holes.map(holePoint).filter((p): p is Point => !!p);
      if (points.length) deps.reveal?.(points);
    }),
    effect(() => {
      const steps = lesson.value?.mode === 'steps';
      const snap0 = sim.snapshot.value;
      const running = sim.running.value;
      const l = lesson.value;
      const s0 = state.peek();
      // Steps lessons also re-check on app events, and while stopped (design §10.5).
      const events: AppEvents | undefined = steps
        ? {
            shown: deps.shown?.value ?? [],
            actions: actions.value,
            acknowledged: acknowledged.value,
            failures: failureLog.value,
            binOpen: binOpen.value,
            now: (tick.value, clock.now()),
          }
        : undefined;
      if (!l || !s0 || (!snap0 && !steps) || screen.peek().kind !== 'lesson') return;
      const snap = snap0 ?? NO_RESULTS;
      const doc = editor.doc.value;
      if (doc !== lastDoc) {
        lastDoc = doc;
        docRevision++;
      }
      const ctx: Omit<EvalContext, 'binding'> = {
        doc,
        board: createBoard(doc.board),
        catalog,
        snap,
        inputs: sim.inputs.peek(),
        attemptDamaged: attempt.peek().damaged,
        ...(events ? { events } : {}),
      };
      const next = step(s0, l, ctx, { simTime: snap.simTime ?? 0, running, docRevision });
      lastCtx = { ...ctx, binding: next.binding };
      // A point step finishes after a wait with nothing changing: check again then.
      cancelTimer();
      const g = currentStep(l, next);
      const o = g ? next.objectives[g.id] : undefined;
      if (events && g?.check.kind === 'point' && o?.met && !o.ticked && o.since !== null)
        cancelTimer = clock.setTimeout(
          () => tick.value++,
          Math.max(0, o.since + POINT_SETTLE_MS - events.now),
        );
      batch(() => {
        state.value = next;
        if (next.complete && !s0.complete) {
          const a = attempt.peek();
          const n = stars(a);
          progress.value = recordStars(progress.peek(), l.id, n);
          safeSet(storage, PROGRESS_KEY, writeProgress(progress.peek()));
          completion.value = {
            stars: n,
            missing: missingStars(a),
            recap: recapValues(l.recap, lastCtx!),
          };
          mistakes.value = [];
          return;
        }
        if (next.complete || !snap0) return;
        // Mistake cards: once per occurrence, not over a failure card (design §5.4).
        const found = detect(l.detectors, ctx);
        const keys = new Set(found.map((m) => m.key));
        for (const k of dismissed) if (!keys.has(k)) dismissed.delete(k);
        if (sim.failures.peek().length === 0) {
          const shown = mistakes.peek().filter((m) => keys.has(m.key));
          const added = found.filter(
            (m) =>
              !activeMistakes.has(m.key) &&
              !dismissed.has(m.key) &&
              !shown.some((x) => x.key === m.key),
          );
          activeMistakes = keys;
          if (added.length || shown.length !== mistakes.peek().length)
            mistakes.value = [...shown, ...added];
        } else {
          mistakes.value = mistakes.peek().filter((m) => keys.has(m.key));
        }
      });
    }),
  ];

  // ── First screen (REQ-LES-009) ───────────────────────────────────────
  const last = safeGet(storage, LAST_SCREEN_KEY);
  // 'free' was Free build's name before Phase 6.
  if (last === 'sandbox' || last === 'free') session.openSandbox();
  else if (last?.startsWith('lesson:') && session.openLesson(last.slice(7))) {
    /* reopened fresh */
  } else screen.value = { kind: 'list' };

  return {
    ...session,
    dispose() {
      disposers.forEach((d) => d());
    },
  };
}

export type LessonSession = ReturnType<typeof createLessonSession>;
