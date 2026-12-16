# Phase 5 — Lesson framework + Chapters 1–4: Tasks

**Status:** In progress
**Design:** [design.md](design.md)
**Last updated:** 2026-12-15

## Changelog
| Date | Change | Reason |
|---|---|---|
| 2026-12-15 | Initial list | Design approved |
| 2026-12-15 | T8, T6, T11 test file names corrected; T12 is 14 more lessons (15 in all); T10 adds lesson framing (`lessonFrame`, `fitRect`) and dialogs portal to `<body>`. All tasks done. | Implementation |
| 2026-12-15 | T14–T21 for amendment 1. | Amendment 1 design approved |

Each task is roughly one commit. Failing tests first.

- [x] **T1 — Spec updates** (design §UI, §9): guidelines §3 gains Dialog, List row, Checklist row, Star rating, Hint stack, Lesson strip, Setting row with action; architecture §4.6 objective types and roles, §2.1 lessons in the pure zone, §8 Q5 resolved; ADR-006 notes `separatePins`.
  - REQs: REQ-UI-010, REQ-LES-005, 006 · Tests: none (docs)
- [x] **T2 — Schema builder and lesson types** (§3, ADR-012): `schema.ts` builder (infer, validate with paths, emit JSON Schema); `Lesson` declaration; `lesson.schema.json` + staleness test; `text.ts` spans.
  - REQs: REQ-LES-001 · Tests: `src/lessons/schema.test.ts`, `src/lessons/text.test.ts`
- [x] **T3 — Engine `pinNodes` and catalog `separatePins`** (§3): snapshot field; default and pushbutton pairs; conformance.
  - REQs: REQ-LES-005, 014 · Tests: `src/sim/engine.test.ts`, `src/catalog/conformance.test.ts`
- [x] **T4 — Loader and lint zone** (§4, §6): `parseLesson`, `parseIndex`, catalog and role checks, reserved kinds; `src/lessons/**` in the pure lint zone.
  - REQs: REQ-LES-003, 004 · Tests: `src/lessons/load.test.ts`
- [x] **T5 — Binding, evaluator and settling** (§5.1–5.3): `bindRoles`, `evaluate`, `step`; property tests (total, deterministic).
  - REQs: REQ-LES-004…007 · Tests: `src/lessons/bind.test.ts`, `evaluate.test.ts`, `settle.test.ts`
- [x] **T6 — Detectors, stars, recap, progress, unlock** (§5.4, §5.5): pure functions.
  - REQs: REQ-LES-009, 014…016 · Tests: `src/lessons/detectors.test.ts`, `stars.test.ts`, `recap.test.ts`, `progress.test.ts` (unlocking lives in `progress.ts`)
- [x] **T7 — Lesson harness and first lesson** (§7): `tests/helpers/lessonHarness.ts`; lesson 1.1 with fixtures; `content.test.ts` over all files.
  - REQs: REQ-LES-003, 008 · Tests: `src/lessons/content.test.ts`
- [x] **T8 — Editor locks and allowance** (§4): `locked`, `allowance`; refusals and notice.
  - REQs: REQ-LES-010 · Tests: `src/store/editorLocks.test.ts`
- [x] **T9 — Lesson session store** (§4, §5.5, §5.6): screens, stash, attempts, hints, ghost, mistakes queue, completion, progress and settings keys.
  - REQs: REQ-LES-009…017 · Tests: `src/store/lessonSession.test.ts`
- [x] **T10 — UI kit and screens** (§5.7): kit Dialog, ListRow, ChecklistRow, Stars, icons; LessonList, LessonIntro, LessonPanel, LessonStrip, HintStack, MistakeCard, CompletionDialog, ConfirmDialog; header Back; bin and value menu filters; Settings rows.
  - REQs: REQ-LES-009…015, REQ-UI-010 · Tests: `src/ui/lesson/*.test.tsx`
- [x] **T11 — Ghost layer** (§4): `SolutionGhostLayer`.
  - REQs: REQ-LES-013 · Tests: `src/ui/lesson/lesson.test.tsx` (`ghostToDraw`)
- [x] **T12 — Chapters 1–4 content** (REQ-LES-018): 14 more lessons, index, fixtures; schema docs `docs/lesson-schema.md` with docs test.
  - REQs: REQ-LES-002, 008, 018 · Tests: `src/lessons/content.test.ts`, `src/lessons/docs.test.ts`
- [x] **T13 — E2E and exit** : `tests/e2e/lessons.spec.ts` (lesson 1.1 on both projects); existing E2E start from Free build; check, unit, E2E, trace; screenshots at 1280 × 800 and 375 × 812.
  - REQs: REQ-LES-019, REQ-UI-010 · Tests: `tests/e2e/lessons.spec.ts`

## Amendment 1 — Guided lessons (design §10)

- [x] **T14 — Spec updates** (§10.2): guidelines §3 gains Step card, Board marker, Board figure; architecture §4.6 step kinds and app events (ADR-013).
  - REQs: REQ-UI-010, REQ-LES-020…023 · Tests: none (docs)
- [x] **T15 — Schema and loader** (§10.3): `mode`, step fields, `introFigure`, `StepCheck` kinds, `hints: []`; validator rules (steps-only, top-level only, real holes and roles, figure limits); regenerated `lesson.schema.json`.
  - REQs: REQ-LES-001, 003, 020…023 · Tests: `src/lessons/load.test.ts`, `schema.test.ts`
- [x] **T16 — Step machine and new checks** (§10.4, §10.5): `AppEvents`, `steps.ts`, `point` / `action` / `info` / `damaged`, step-scoped `no-damage`, expected damage in stars.
  - REQs: REQ-LES-020, 022, 024 · Tests: `src/lessons/steps.test.ts`, `evaluate.test.ts`, `stars.test.ts`
- [x] **T17 — Harness replays events** (§10.7): fixture `events`; distinctness includes events.
  - REQs: REQ-LES-008, 022 · Tests: `src/lessons/content.test.ts`
- [x] **T18 — Session and app events** (§10.4–10.6): action log from editor and app store, evaluation while stopped, Next, reveal marks, phone sheet auto-open.
  - REQs: REQ-LES-020…022 · Tests: `src/store/lessonSession.test.ts`
- [x] **T19 — Markers, figures and step UI** (§10.2, §10.6): `LessonMarkerLayer`, `BoardFigure`, `StepCard`, panel and strip in steps mode, intro figure.
  - REQs: REQ-LES-020, 021, 023, REQ-UI-010 · Tests: `src/render/LessonMarkerLayer.test.tsx`, `src/render/BoardFigure.test.tsx`, `src/ui/lesson/lesson.test.tsx`
- [x] **T20 — Content** (§10.8, REQ-LES-018, 025): 4 new Chapter 1 lessons, Chapter 1 reordered, 2.1–2.2 as steps, all text rewritten to the beginner rules; fixtures; word-limit test; docs "Writing for beginners".
  - REQs: REQ-LES-002, 008, 018, 025 · Tests: `src/lessons/content.test.ts`, `docs.test.ts`
- [x] **T21 — E2E and exit**: lessons 1.1 and 1.4 on both projects; check, unit, E2E, trace; screenshots of new surfaces at 1280 × 800 and 375 × 812.
  - REQs: REQ-LES-019, 021, REQ-UI-010 · Tests: `tests/e2e/lessons.spec.ts`
