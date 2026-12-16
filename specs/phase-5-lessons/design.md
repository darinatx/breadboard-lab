# Phase 5 — Lesson framework + Chapters 1–4: Design

**Status:** Approved 2026-12-15, including amendment 1 (§10)
**Requirements:** [requirements.md](requirements.md) (approved 2026-12-15, including amendment 1)
**ADR:** [ADR-012](../decisions/ADR-012-lesson-runtime.md) (accepted), [ADR-013](../decisions/ADR-013-guided-steps.md) (accepted)
**Last updated:** 2026-12-15

## Changelog
| Date | Change | Reason |
|---|---|---|
| 2026-12-15 | Initial draft | Requirements approved |
| 2026-12-15 | Approved with open questions 1–6 as proposed; ADR-012 accepted. | Product owner |
| 2026-12-15 | §3: the ghost may include meter probe positions. | Measuring lessons (2.1, 2.2, 3.1) need the ghost to show where the probes go |
| 2026-12-15 | §5.4: led-backwards no longer requires zero current. | A reversed LED breaks down at 5 V and carries current (REQ-FAIL-005) |
| 2026-12-15 | §5.4: the led-backwards card says "{{label}} only lights when current goes in at its long leg (+) and out at its short leg (−). Flip it round." §10.8: 1.3's intro, step 1 and recap say a backwards LED stays dark, not that it blocks current. | REQ-LES-025 changed: Exit-review demo: lesson 1.3 said the backwards LED blocks the current, but on 9 V it breaks down past its 5 V reverse limit (REQ-FAIL-005, kept in Phase 4) and the inspector shows 8.2 mA flowing; the product owner chose to reword rather than change the battery |
| 2026-12-15 | §10.8: lesson 1.3's backwards LED sits in column c (`c12`→`c10`) and its ghost in d10–d12, so no body overlaps. | REQ-LES-025 changed: Exit-review demo: lesson 1.3's backwards LED was drawn over its resistor and wire; the product owner chose to fix it in Phase 5, with Phase 5b keeping the rule |
| 2026-12-15 | §10.5: every new step leaves wire mode, not only `point` steps. | REQ-LES-022 changed: Exit-review demo: step 4 of 1.2 ("Select your wire") came with wire mode still on from step 2, and a click on the wire selected nothing; the product owner chose this fix |
| 2026-12-15 | Step card drops its "Press Run to check your circuit" line (the step text says it). Every row-to-rail wire, probe and mark in the lessons uses the rail hole level with its row. UI guidelines and lesson docs updated first. | Exit-review demo: lesson 1.2's rail mark sat four rows past a12, and Run was asked for twice |
| 2026-12-15 | §10.2: part outlines are measured from the drawn part, not the pins. | Exit-review demo: outlines missed the battery body and the LED dome |
| 2026-12-15 | §10.5: a `point` step leaves wire mode when it becomes current. | REQ-LES-022 changed in the exit-review demo |
| 2026-12-15 | Header tool buttons keep their labels from 600 to 1099 px (under the icon; Help, Settings and, below 800 px, the back button become icons); a step card's Next sticks to the bottom of a scrolling panel. UI guidelines updated first. | Exit-review demo at 825 × 668: icons only while steps said "press **Wire**", and Next sat below the panel's edge |
| 2026-12-15 | Dialogs move focus to their primary button without scrolling, so a tall intro opens at its title. | Exit-review demo: at 800 × 647 the 1.1 intro opened scrolled to its Start button |
| 2026-12-15 | §10.6: a figure's view reaches 2.5 rows past its first and last rows, within the board, so the column letters by row 1 are not cut. | Exit-review screenshot |
| 2026-12-15 | §10.8: lesson 1.1's last step points at **a10** (includes j10), not c10; 1.5's last step asks the player to Stop before Replace; the meter sheet opening on phones counts as `open-meter`; `damaged` finishes on a failure event only. | On touch, holding c10 grabs the wire end there; replacing while running burns the new LED again; on phones the Meter button opens a sheet without a mode; a damage reading could finish the step before the session saw the damage as expected |
| 2026-12-15 | Amendment 1 approved with open questions 7–12 as proposed; ADR-013 accepted. | Product owner |
| 2026-12-15 | **Amendment 1:** §10 guided lessons (steps, markers, exploration checks, figures, learning by breaking, beginner text rules); §2, §7 and §8 extended; ADR-013 proposed. | Requirements amendment 1 approved |
| 2026-12-15 | §5.7: Free build is a header button on the lesson list, not a row at the end. | Product owner: having to scroll past every chapter to reach the board was annoying |
| 2026-12-15 | §5.2: part-state on an unbound role is never met. | Found by the 4.1 near-miss fixture: rebinding LED1 to nothing made "dark when released" pass for an LED that never goes dark |
| 2026-12-15 | §5.2: no-damage also fails while any part's load is above 1; 15 lessons. | Requirements change, same date |
| 2026-12-15 | §5.6: a lesson opens framed on its working area. | At whole-board fit, a lesson's 15 rows are too small to build in, most of all on a phone |
| 2026-12-15 | §3: a top-level objective is `{ id, text, check }` rather than an objective with extra fields. Same content. | Strict object schemas can't add fields to every union member |
| 2026-12-16 | §Markers: the meter card moves to the top-right when it would cover a marked hole. | Phase 5 exit-review demo: in lesson 2.1 at 800 px, the meter card covered both marked rail holes of the step that says "at the marked holes" |
| 2026-12-16 | §Lessons: 2.2's mode choice moves from step 1 to step 2, as in 2.1. | Phase 5 exit-review demo: 2.2 step 1 said "Open the multimeter and set it to **A**" but ticked on opening the meter, still in V |

## 1. Overview
A new pure module, `src/lessons/`, holds everything that decides things: the schema and validator, role binding, the objective evaluator, settling, mistake detectors, stars, recap values and the progress format. It reads the circuit document, the board and plain `SimSnapshot`s, never the store or the DOM (lint-enforced). A thin store slice, `src/store/lessonSession.ts`, feeds it each snapshot on the main thread and exposes signals the UI draws: the lesson panel, hints, mistake cards, ghost and completion dialog (ADR-012). The engine gains one field, each pin's node id, so series/parallel checks need no second netlist. The editor gains locks and a restricted bin. Lessons live in `content/lessons/*.json` and ship with solution fixtures that a Vitest harness runs through the real engine.

## 2. Affected modules
| Module | Change | REQ IDs |
|---|---|---|
| `src/lessons/` (new, pure) | `schema.ts` (types + validator + JSON Schema from one declaration), `load.ts`, `text.ts`, `bind.ts`, `evaluate.ts`, `settle.ts`, `detectors.ts`, `stars.ts`, `recap.ts`, `progress.ts`, `unlock.ts` | LES-001, 003–008, 014–016 |
| `src/lessons/lesson.schema.json` (generated, checked in) | JSON Schema for authors' editors and CI | LES-001 |
| `content/lessons/` (new) | `index.json` + 15 lesson files | LES-018 |
| `docs/lesson-schema.md` (new) | Author guide | LES-002 |
| `src/sim/snapshot.ts`, `src/sim/engine.ts` | `PartReading.pinNodes` (pin → node id) | LES-005 (connection) |
| `src/catalog/define.ts`, `src/parts/pushbutton/def.ts` | Optional `separatePins` on `PartDef` for the "one strip" / "not across the channel" detectors | LES-014 |
| `src/store/editor.ts` | `locked` ids, bin allowance and counts, undo floor | LES-010 |
| `src/store/lessonSession.ts` (new), `src/store/appStore.ts` | Screen routing, session signals, free-build stash, progress and settings keys | LES-009–017 |
| `src/render/` | `SolutionGhostLayer` (translucent parts and wires, no pointer events) | LES-013 |
| `src/ui/lesson/` (new) | `LessonList`, `LessonIntro`, `LessonPanel`, `LessonStrip` (phone), `HintStack`, `MistakeCard`, `CompletionDialog`, `ConfirmDialog` | LES-009–015, UI-010 |
| `src/ui/App.tsx`, `controls.tsx`, `PartsBin.tsx`, `ValueMenu.tsx`, `Settings.tsx`, `kit/` | Screen switch, lesson header, bin filter and counts, value menu limited to allowed variants, two settings rows, new kit pieces and icons | LES-009–011, 016, UI-010 |
| `eslint.config.js` | `src/lessons/**` joins the pure zone; may import `board`, `circuit`, `catalog`, `core` and `sim` **types** | LES-004 |
| `tests/helpers/lessonHarness.ts`, `tests/fixtures/lessons/` | Headless runner and fixtures | LES-008, 018 |
| `specs/architecture.md`, `specs/ui-guidelines.md` | §4.6 objective types, §8 Q5 resolved; new components (§UI below) | LES-005, 006, UI-010 |

## UI components used
Existing (guidelines §3): Button, Panel, Sheet, Section heading, Setting row, Switch, Card, Icon, Status text, Keycap.

**New, added to guidelines §3 before use (task T1):**
| Component | Rules |
|---|---|
| **Dialog** | A modal Panel, centered, max 480 px wide on wide screens; a full-height Sheet on phones. Title, body, actions right-aligned with one primary. Esc and Close dismiss unless it's a required choice. Focus is trapped and returns to the opener. |
| **List row** | Full width, at least `--touch` tall, `--space-3` padding. Leading icon or number, title (`--text-md`) and one-line subtitle (`--text-xs`, `--muted`) stacked, trailing meta (stars, lock) right-aligned. Whole row is one button; locked rows are disabled with the reason in the subtitle. |
| **Checklist row** | Status icon (empty circle → `--ok` check), text (`--text-md`), optional live line under it (Status text). Not interactive. Ticking announces via the live region. |
| **Star rating** | Three 16 px star icons; earned stars filled `--accent`, missing ones outlined `--muted`. Accessible name "2 of 3 stars". Never interactive. |
| **Hint stack** | Hint cards in tier order, each with a "Hint 1/2/3" Section heading and body text; the newest is last and scrolled into view. |
| **Lesson strip** (phone) | A Status pill-style bar under the header: tick count ("1 of 2") and the next unmet objective, one line, ellipsized; tapping opens the lesson sheet. |
| **Setting row with action** | Setting row whose right side is a secondary Button instead of a Switch (Reset progress). |

New icons in the 20 × 20 set: `star`, `star-filled`, `check-circle`, `circle`, `lock`, `hint` (bulb), `ghost`, `back`.

## 3. Data models

```ts
// src/lessons/schema.ts — types are inferred from the one declaration that also builds
// the validator and lesson.schema.json (ADR-012). REQ-LES-001.
interface Lesson {
  id: string;                       // "ch1-01-first-light"; equals the file name
  chapter: number;                  // 1–4 this phase
  order: number;                    // position in the chapter
  title: string;
  intro: Text;                      // see Text below
  start: {
    doc: CircuitDocument;           // validated with the editor's document checks
    locked: string[];               // part and wire ids the player can't edit
    meter?: MeterMode;              // starting meter mode (default 'off')
  };
  roles: Record<string, { kind: string; part?: PartId }>;  // part: bound to a locked part
  bin: { defId: string; max?: number }[];                  // max: placeable count
  tools: { wire: boolean; meter: boolean };
  objectives: TopObjective[];
  hints: [Hint, Hint, Hint & { ghost: Ghost }];
  detectors: DetectorId[];
  recap: Text;
}
type Text = string;                 // **bold**, *italic*, [LED1] role chips, {{LED1.current}} values

interface Ghost { parts: PlacedPart[]; wires: Wire[]; meter?: { mode; red: HoleKey; black: HoleKey } }  // added to start.doc = one solution
interface Hint { text: Text }

type TopObjective = { id: string; text: Text; check: Objective };  // text: "Make [LED1] light up"
type PinRef = `${string}.${string}`;                          // "R1.a", "B1.plus"

type Objective =                                               // REQ-LES-005
  | { kind: 'part-state'; role: string; state: 'lit'; value: boolean }
  | { kind: 'range'; quantity: 'current'; role: string; min: number; max: number }
  | { kind: 'range'; quantity: 'voltage'; plus: PinRef; minus: PinRef; min: number; max: number }
  | { kind: 'meter-reading'; mode: 'V' | 'A' | 'ohm'; min: number; max: number }
  | { kind: 'connection'; relation: 'series' | 'parallel'; roles: [string, string] }
  | { kind: 'connection'; relation: 'same-node'; pins: [PinRef, PinRef] }
  | { kind: 'conditional'; inputs: { role: string; key: string }[];
      cases: { values: InputValue[]; then: Objective }[] }
  | { kind: 'no-damage' }
  | { kind: 'all' | 'any'; of: Objective[] };
// Reserved and rejected this phase: 'frequency'.

type DetectorId = 'led-backwards' | 'one-strip' | 'wrong-rail' | 'not-across-channel' | 'ammeter-parallel';
```

```ts
// src/sim/snapshot.ts — one new field.
interface PartReading { /* … */ pinNodes: Record<string, number> }  // -1: not inserted

// src/catalog/define.ts — one new optional field (ADR-006: the detector stays generic).
interface PartDef {
  /** Pin pairs that must sit on different board nets, and the mistake to name if not.
   *  Default for two-pin parts: their two pins, 'one-strip'. */
  separatePins?: { pairs: [string, string][]; mistake: 'one-strip' | 'not-across-channel' };
}
```

```ts
// src/lessons/settle.ts — runtime state, pure. REQ-LES-007.
interface ObjectiveState { met: boolean | null; since: number | null; ticked: boolean; live?: LiveValue }
interface SessionState {
  binding: Record<string, PartId | null>;
  objectives: Record<string, ObjectiveState>;
  shownCases: Record<string, boolean[]>;   // conditional objective id → case shown
  docRevision: number;
  complete: boolean;
}

// src/lessons/progress.ts — REQ-LES-016.
interface Progress { v: 1; lessons: Record<string, { stars: 1 | 2 | 3 }> }
```

Storage keys: `bbl.lessons.progress` (Progress JSON), `bbl.lessons.unlockAll` ('1'), `bbl.screen.last` (`list` | `free` | `lesson:<id>`).

## 4. Interfaces

**Pure (`src/lessons/`)**
| Function | Does | REQ |
|---|---|---|
| `parseLesson(json: unknown, catalog): Result<Lesson, LessonError[]>` | Schema check, then catalog and role checks (§6) | LES-003 |
| `parseIndex(json: unknown): Result<ChapterIndex, LessonError[]>` | Chapter titles and lesson order | LES-003 |
| `parseText(t: Text): Span[]` | `{ kind: 'text' \| 'bold' \| 'italic' \| 'role' \| 'value', … }` | LES-001 |
| `bindRoles(lesson, doc, snap, prev): Binding` | §5.1 | LES-006 |
| `evaluate(o: Objective, ctx: EvalContext): { met: boolean; live?: LiveValue }` | §5.2; `ctx = { doc, board, snap, binding, catalog, inputs }` | LES-004, 005 |
| `step(state, lesson, ctx, simTime, running): SessionState` | Bind, evaluate, settle, conditional cases, completion | LES-004, 005, 007 |
| `detect(ids, ctx): Mistake[]` | `{ id, partId, text }` per active mistake | LES-014 |
| `stars(attempt): 1 \| 2 \| 3` | D3 from `{ damaged, tier3 }` | LES-015 |
| `recapValues(text, ctx): Record<string, number>` | Values for `{{…}}` placeholders | LES-015 |
| `readProgress(raw: string \| null): Progress`, `recordStars(p, id, n): Progress` | Never throws; keeps the best | LES-016 |
| `unlocked(index, progress, unlockAll): Set<string>` | In order within a chapter; next chapter after the last lesson | LES-009 |

**Store (`src/store/lessonSession.ts`)** — created by `appStore`:
- Signals: `screen` (`{ kind: 'list' } | { kind: 'free' } | { kind: 'lesson'; id }`), `lesson`, `state: SessionState`, `hintsShown: 0–3`, `ghostVisible`, `mistakes`, `introOpen`, `completion: { stars } | null`, `progress`, `unlockAll`.
- Actions: `openLesson(id)`, `exitLesson()` (confirm if anything was placed), `restart()`, `nextHint()` (tier 3 confirms), `toggleGhost()`, `dismissMistake(id)`, `setUnlockAll(on)`, `resetProgress()`, `openFreeBuild()`.
- An `effect` on `sim.snapshot` calls `step` and `detect` for the open lesson; on completion it records progress.

**Editor (`src/store/editor.ts`)** — `EditorOptions` gains:
- `locked?: () => ReadonlySet<string>`: move, delete, rotate, flip, leg and wire-end drags, bends, colour and variant changes on a locked id are refused with the notice "Part of the lesson, can't be moved". Inputs (press, switch) still go through the sim bridge, so they keep working.
- `allowance?: () => { defId: string; max?: number }[] | null`: placing a `defId` not listed, or over `max` (counting non-locked parts with that `defId`), is refused; the bin and value menu read it to filter and show "N left".
- `resetDocument` already starts a fresh history, so the starting circuit is the undo floor.

**Render** — `SolutionGhostLayer({ doc, ghost })` draws ghost parts through the existing visual registry at 40% opacity with a dashed outline, under real parts, `pointer-events: none`, `aria-hidden`. It skips a ghost part whose `defId` and `pinHoles` match a real part, and a ghost wire matched by a real wire's ends.

## 5. Algorithms

### 5.1 Role binding (REQ-LES-006)
1. Roles with `part` bind to that locked part.
2. For each remaining role, a placed part of the role's kind whose label equals the role name binds next.
3. The remaining roles of each kind take an injective assignment from the remaining parts of that kind (unplaced parts allowed as "none"). All assignments are tried; the score is the number of top-level objectives met. Ties keep the previous binding if it is among them, then prefer assignments whose labels sort in role order. The bin caps counts at 4 per kind in Chapters 1–4, so at most 4! = 24 assignments; the target is < 2 ms per tick (unit-timed).

The panel text uses the bound part's label, so "Make [LED1] light up" reads "Make LED2 light up" when LED2 is the one doing it.

### 5.2 Objective evaluation (REQ-LES-005)
- **part-state:** `snap.parts[id].outputs.lit === value`; a damaged part is not lit. An objective about an **unbound** role is never met, for either value, so binding can't satisfy "is dark" by dropping the role.
- **range current:** `|snap.parts[id].current|`, the same number the inspector shows; inclusive bounds.
- **range voltage:** `pinVoltages` difference, plus minus minus.
- **meter-reading:** `snap.meter.mode === mode && state === 'ok' && value in [min, max]`; live value is the meter's reading.
- **connection** (from `pinNodes` across all included parts, plus the meter's hidden part when in A mode):
  - *series:* the two parts share exactly one node and no other part pin touches that node.
  - *parallel:* the two parts' pin-node sets are equal (two-pin parts).
  - *same-node:* both pin refs have the same node, and it isn't −1.
- **conditional:** met when every case is shown (§5.3).
- **no-damage:** no `damage` on any reading, no reading with `load` above 1, and no failure event (including `wouldHave`) since the attempt started (REQ-LES-017).
- **all / any:** combine. While stopped, every objective's `met` is `null` (not yet checked).

### 5.3 Settling and conditional cases (REQ-LES-007, 005)
On each snapshot while running, with `t = snap.simTime`:
1. If the document revision changed or `t` went backwards (Reset), clear `since` for all objectives and `shownCases` (edits clear shown cases).
2. For each objective: if met and `since === null`, `since = t`; if not met, `since = null`; ticked = `since !== null && t − since ≥ 0.5`. While not complete, an objective can untick.
3. Conditional: the current input values (from the bridge) pick the matching case, if any. That case is shown once its `then` objective has been met for 0.5 s with the inputs unchanged (the input change resets `since`, which also covers the one-tick lag between an input and its snapshot).
4. Complete when every top-level objective is ticked in the same step; the state then freezes.

### 5.4 Mistake detectors (REQ-LES-014)
All use the document, board nets (`board.boardNetOf`), node holes (`connectedHoles`) and the snapshot.
1. **led-backwards:** a polarized, non-source part in a complete circuit whose first-pin minus last-pin voltage is below −1 V and that isn't lit. (It may carry reverse breakdown current, REQ-FAIL-005.)
2. **one-strip:** for every part using the default or `'one-strip'` `separatePins`, a pair on the same board net.
3. **wrong-rail:** a source's `plus` pin node contains a `…-` rail hole, or its `minus` pin node contains a `…+` rail hole.
4. **not-across-channel:** a part with `separatePins.mistake === 'not-across-channel'` (pushbutton) with a pair on the same board net.
5. **ammeter-parallel:** meter in A mode, both probes inserted, and some part (or a source) has pins on both probe nodes, or the meter fuse just blew.

The session keeps the set of active mistake keys (`detector:partId`). A key that appears shows a card; it shows again only after it has been absent for a snapshot (fixed and made again). Cards wait while a "What happened?" card is open and never show after completion. They don't affect stars.

### 5.5 Stars (REQ-LES-015, 017)
An attempt starts at `openLesson` and `restart`. `damaged` is set by any failure event (real or `wouldHave`) during it; `tier3` by confirming hint 3. Stars = 1, +1 if not damaged, +1 more if also no tier 3. The completion dialog lists the missing ones ("Finish without damaging a part for ★★").

### 5.6 Screens and routing (REQ-LES-009, 010)
- First visit → list; later → `bbl.screen.last`. A stored lesson reopens fresh with its intro.
- Opening a lesson: stash the free-build document in memory (not stored), `editor.resetDocument(start.doc)`, set the meter mode, set locks and allowance, open the intro dialog. Exit restores the stash. The sim is stopped on every screen change.
- **Framing:** opening a lesson fits the view to its working area: the start parts and wires, the tier-3 ghost and its probes, plus 4 holes of margin (`lessonFrame`, `fitRect`), within the zoom limits. The view keeps that framing across resizes until the player zooms or pans. Fit board still shows the whole board, and leaving the lesson refits the whole board.
- Restart: confirm, then `resetDocument(start.doc)` again (clears damage and history) and start a new attempt. This is **not undoable** (see open question 1).

### 5.7 Layout
- **Wide (≥ 600 px):** the header gets a Back button ("Lessons") and the lesson title, left of the toolbar groups. The lesson panel docks on the right (320 px); the floating inspector's right edge moves in by the panel width (existing `inspectorSide` logic). Hint stack, Hint and Show ghost buttons sit at the panel's bottom.
- **Phone:** the Lesson strip sits under the header; tapping opens the lesson sheet (`SheetName` gains `'lesson'`), which follows the one-sheet rule. Toolbar unchanged.
- **Cards:** mistake cards use the failure card's slot and the Card component with a `--warn` stripe; actions "Show me" (selects the part and pans it into view) and Close.
- **Dialogs:** intro, completion, and confirmations (exit, restart, hint 3, reset progress).
- **Free build:** today's workbench unchanged, with a Back button to the list. The list reaches it from a **Free build** button in its header, so it never needs scrolling.

## 6. Error handling
| Case | What happens |
|---|---|
| Lesson file is bad JSON, fails the schema, names an unknown `defId`, uses an undefined role, has a bad start document or a reserved objective kind | The list shows the lesson as "Unavailable" with the first error ("objectives[2].role: no role ‘LED3’"); the console gets all errors. Other lessons are unaffected. CI fails first. |
| Index names a missing lesson file | That row is Unavailable. |
| Snapshot is not-converged | The bridge already keeps the last good results; `step` skips the tick, leaving settle timers as they are. |
| A role has no candidate part | It binds to none; its objectives are unmet. |
| `localStorage` missing, full or corrupt | Progress starts empty in memory; writes are wrapped and ignored on failure. |
| A recap placeholder can't be resolved | It renders "—". |

No path throws to the UI: parsers return `Result`; `step` and `detect` are total functions (property-tested on random documents and snapshots).

## 7. Test strategy
| REQ ID | Level | Test file | Notes |
|---|---|---|---|
| LES-001 | unit | `src/lessons/schema.test.ts`, `text.test.ts` | Generated schema equals the checked-in file; text spans |
| LES-002 | unit | `src/lessons/docs.test.ts` | Every objective kind and detector id appears in `docs/lesson-schema.md` |
| LES-003 | unit, property | `src/lessons/load.test.ts`, `src/lessons/content.test.ts` | Each error case; random JSON never throws; all shipped files load |
| LES-004 | unit, property | `src/lessons/evaluate.test.ts` | Deterministic; stopped → null; purity via lint fixture |
| LES-005 | unit | `src/lessons/evaluate.test.ts` | Met / not met / bounds per kind; conditional cases cleared by edits |
| LES-006 | unit | `src/lessons/bind.test.ts` | Label first; either order of two LEDs; locked roles; timing for 4 parts |
| LES-007 | unit | `src/lessons/settle.test.ts` | 0.3 s lit then burned never ticks; untick before completion; Reset |
| LES-008 | reference | `src/lessons/content.test.ts` + `tests/helpers/lessonHarness.ts` | Every lesson: ≥ 2 solution and ≥ 1 near-miss fixture through the real engine; ghost doc passes |
| LES-009 | unit, E2E | `src/lessons/unlock.test.ts`, `tests/e2e/lessons.spec.ts` | Order and unlock-all; list on both projects |
| LES-010 | unit, E2E | `src/store/editor.test.ts`, `src/store/lessonSession.test.ts`, `tests/e2e/lessons.spec.ts` | Locks refuse each edit kind; allowance; undo floor; restart |
| LES-011 | unit, E2E | `src/ui/lesson/LessonPanel.test.tsx`, `tests/e2e/lessons.spec.ts` | Live values; strip on phone; announcements |
| LES-012 | unit, E2E | `src/store/lessonSession.test.ts`, `tests/e2e/lessons.spec.ts` | Tier order, tier-3 confirm, recorded |
| LES-013 | unit | `src/render/SolutionGhostLayer.test.tsx`, `src/lessons/content.test.ts` | No pointer events; dedupe; no sim effect |
| LES-014 | unit | `src/lessons/detectors.test.ts`, `src/store/lessonSession.test.ts` | Each detector met / not met; once per occurrence; no star cost |
| LES-015 | unit, E2E | `src/lessons/stars.test.ts`, `recap.test.ts`, `tests/e2e/lessons.spec.ts` | D3 table; recap values |
| LES-016 | unit | `src/lessons/progress.test.ts`, `src/store/lessonSession.test.ts` | Best kept; corrupt/newer ignored; reset |
| LES-017 | unit | `src/store/lessonSession.test.ts` | Damage and would-have events cost star 2 |
| LES-018 | reference | `src/lessons/content.test.ts` | 15 lessons, ids match the table |
| LES-019 | E2E | `tests/e2e/lessons.spec.ts` | Lesson 1.1 end to end, desktop and mobile-touch |
| UI-010 | lint, E2E, review | `npm run check`, `tests/e2e/lessons.spec.ts` | Keyboard-only pass; screenshots at exit |

`pinNodes` gets an engine test (`src/sim/engine.test.ts`) and `separatePins` a conformance test (`src/catalog/conformance.test.ts`).

## 8. Open questions (proposed answers in **bold**)
1. **Restart isn't undoable.** REQ-LES-010 says restart is undoable, but restarting must also clear damage, which today only a new document does (Phase 4 design §9), and an undo that brings back damaged parts would be confusing. **Make Restart a confirmed, non-undoable reset; amend REQ-LES-010 on approval.**
2. **Where evaluation runs:** main thread, from snapshots (ADR-012). **Yes.**
3. **Schema without a dependency:** one TypeScript declaration builds the types, the validator and the JSON Schema (ADR-012), rather than adding Ajv and a schema generator. **Yes.**
4. **Ghost opacity and style:** 40% opacity with a dashed outline, toggled from the lesson panel. **Yes.**
5. **Lesson panel width on desktop:** 320 px docked right. **Yes.**
6. **Pushbutton channel rule** lives in its part folder as `separatePins`, keeping detectors generic (ADR-006). **Yes.**

## 9. ADRs
- **New:** [ADR-012 — Lesson runtime: pure evaluator on the main thread, schema from one declaration](../decisions/ADR-012-lesson-runtime.md) (Accepted).
- **Affected:** ADR-006 (new optional `separatePins` field), ADR-011 (seven new components in guidelines §3).

## 10. Amendment 1 — Guided lessons (REQ-LES-020…025)

### 10.1 Affected modules (added to §2)
| Module | Change | REQ IDs |
|---|---|---|
| `src/lessons/schema.ts`, `load.ts` | `mode`, step fields (`tip`, `marks`, `figure`), intro `figure`, new check kinds, optional hints in steps lessons, validation rules | LES-020…024 |
| `src/lessons/steps.ts` (new) | Step machine: current step, finished steps, step-start marks, settling for app-event checks | LES-020, 022, 024 |
| `src/lessons/evaluate.ts` | `point`, `action`, `info`, `damaged`; step-scoped `no-damage` | LES-022, 024 |
| `src/lessons/stars.ts` | Expected damage doesn't cost a star | LES-024 |
| `src/store/lessonSession.ts` | App-event log (pointing, actions, Next), step evaluation while stopped, reveal marked holes | LES-020…022 |
| `src/store/editor.ts`, `src/store/appStore.ts` | `onAction` callback after successful place, flip, delete, undo; run, stop, bin and meter events; `reveal(points)` | LES-021, 022 |
| `src/render/LessonMarkerLayer.tsx` (new), `BoardSvg.tsx` | Pulsing hole rings and part outlines | LES-021 |
| `src/render/BoardFigure.tsx` (new) | Cropped board drawing with numbered badges | LES-023 |
| `src/ui/lesson/StepCard.tsx` (new), `LessonPanel`, `LessonStrip`, `LessonDialogs` | Steps view, info steps, figures in intros | LES-020, 023 |
| `content/lessons/` | 4 new Chapter 1 lessons; old Chapter 1 reordered; 2.1–2.2 as steps; all text rewritten | LES-018, 025 |
| `tests/helpers/lessonHarness.ts` | Replays fixture `events` for steps lessons | LES-008, 022 |
| `docs/lesson-schema.md` | Steps, marks, figures, new kinds, "Writing for beginners" checklist | LES-002, 025 |
| `specs/architecture.md`, `specs/ui-guidelines.md` | §4.6 step kinds; new components below | LES-020…023, UI-010 |

### 10.2 New UI components (added to guidelines §3 before use)
| Component | Rules |
|---|---|
| **Step card** | Section heading "Step 2 of 6"; step text (`--text-md`); optional figure; optional tip in Status text (`--muted`); live line as in Checklist row. No separate Run line: a circuit step's own text says to press **Run** (REQ-LES-025). An info step ends with **Next** as the one primary Button. Finished steps sit above it as compact Checklist rows. |
| **Board marker** | On the board, not a control: a hole ring 0.6 board units across in `--accent`, pulsing 1.2 s (static under reduced motion); a part outline as a dashed rounded rectangle around the part as drawn: `LessonMarkers` measures the part's rendered group in board units after each render, falling back to the box around its pins until it has. `pointer-events: none`, `aria-hidden`. |
| **Board figure** | A cropped drawing of the real board inside a Dialog, Step card or Sheet: full available width, at most 240 px tall, numbered badges (20 px circles, `--accent` fill, `--on-accent` digits) on their targets, and a numbered caption list under it (which is also the text alternative). Never interactive. |

### 10.3 Data model additions (§3)
```ts
interface Lesson {
  // …as §3, plus:
  mode?: 'checklist' | 'steps';                 // default 'checklist'
  intro: Text; introFigure?: Figure;
  hints: [Hint, Hint, Hint & { ghost: Ghost }] | [];   // [] only in steps lessons that build nothing (1.1)
  objectives: TopObjective[];                   // in a steps lesson, each one is a step, in order
}
type TopObjective = {
  id: string; text: Text; check: Objective | StepCheck;
  tip?: Text;                                   // steps only: free one-line tip
  marks?: { holes?: HoleKey[]; roles?: string[] };   // steps only: board markers
  figure?: Figure;                              // steps only
};
type StepCheck =                                // steps lessons only, top level only
  | { kind: 'info' }                            // finished by Next
  | { kind: 'point'; hole: HoleKey; includes?: HoleKey[]; excludes?: HoleKey[] }
  | { kind: 'action'; action: 'run' | 'stop' | 'open-bin' | 'place' | 'flip' | 'delete' | 'open-meter' | 'undo' }
  | { kind: 'damaged'; role: string };
interface Figure {
  rows: [number, number];                       // board rows shown, e.g. [1, 12]; full width incl. rails
  showStart?: boolean;                          // draw the lesson's start parts
  labels: { target: HoleKey | 'channel' | 'top+' | 'top-' | 'bottom+' | 'bottom-'; text: string }[];  // ≤ 6
}
```
Validator rules: step fields and `StepCheck` kinds only when `mode === 'steps'`, and only at the top level (never inside `all`/`any`/`conditional`); `hints: []` only in steps lessons; marks and figure targets must be real holes and defined roles; figure rows within 1–63 and at most 6 labels; text limits of REQ-LES-025 (steps ≤ 40 words, intro ≤ 90) enforced by the content test, not the loader, so an over-long lesson still plays.

Lesson ids are permanent keys, not positions: the old Chapter 1 files keep their ids (open question 12), and new lessons get descriptive ids (`ch1-meet-the-breadboard`, `ch1-close-the-loop`, `ch1-which-way-round`, `ch1-why-the-resistor`).

### 10.4 App events (ADR-013)
The evaluator stays pure. The session passes it what the player did, as data:
```ts
interface AppEvents {
  shown: readonly HoleKey[];          // holes highlighted right now (store.highlightedHoles); [] if none
  shownSince: number | null;          // wall-clock ms when the current highlight started
  actions: Readonly<Record<Action, number>>;   // counts since the attempt started
  acknowledged: ReadonlySet<string>;  // info steps the player pressed Next on
  failures: readonly { partId: PartId; wouldHave: boolean }[];  // this attempt, in order
  now: number;                        // wall-clock ms
}
```
`EvalContext` gains `events?: AppEvents`. Sources: `highlightedHoles` already covers hover on desktop and press-and-hold on touch (open question 9); the editor gets `onAction(a)`, called after a successful place, flip, delete or undo; the app store records run and stop (sim bridge), `open-meter` (meter mode leaves `off` or the meter sheet opens) and `open-bin` (bin sheet opens or the desktop bin is shown).

### 10.5 Step machine (`src/lessons/steps.ts`; REQ-LES-020, 022, 024)
`SessionState` gains `current: number` (index of the current step) and `stepStart: { actions, failures, docRevision, at }` (snapshots of the event counters when the step became current). For a steps lesson, `step()`:
1. Evaluates only the current step. Finished steps never re-evaluate, so "light it" then "take the wire out" both hold.
2. Circuit checks (all of §5.2) need the sim running and settle over 0.5 s of sim time, as today. `point` settles over 0.5 s of wall-clock time and works while stopped. `action`, `info` and `damaged` finish at once.
3. `point` is met when `hole ∈ shown`, every `includes` hole is in `shown` and no `excludes` hole is. Pointing at any hole of the strip counts, because they show the same set.
4. `action` is met when `actions[a]` has risen since `stepStart`. `open-bin` is also met if the bin is already showing when the step starts.
5. `damaged` is met when the role's part has `damage` or a failure event for it (real or would-have) came after `stepStart`.
6. On finishing: `current++`, record a new `stepStart`, leave wire mode (REQ-LES-022; the player may turn it on again during the step), and when the new step has `marks`, the session asks the store to `reveal` them (pan without zoom so every marked hole and part is in view; doesn't count as the player navigating). When the new step is a `point` step and the editor is in wire mode, the session sets the tool back to select (REQ-LES-022): in wire mode a touch hold starts a wire instead of highlighting. Leaving wire mode doesn't count as an action.
7. Complete when `current === steps.length`.

The session calls `step()` on every snapshot (as today) and also on app events while stopped, throttled to animation frames.

**Learning by breaking (REQ-LES-024):** a failure event that arrives while the current step is `damaged` (or finishes it) is *expected*: it doesn't set `attempt.damaged`. `no-damage` in a steps lesson ignores failures before the last finished `damaged` step, and parts damaged before it, so a burned-out LED left on the board still fails `no-damage` only if it is the role's part. 1.5's step text asks the player to replace it.

### 10.6 Panel, strip and figures (REQ-LES-020, 021, 023)
- **Wide:** in a steps lesson the docked panel shows finished steps (compact Checklist rows), then the Step card for the current step, then Hint and Restart as today. Hints appear only in lessons that have them.
- **Phone:** the strip shows "2/6" and the current step's text, wrapping to at most 3 lines (ellipsized after), so it can be read without opening the sheet. Info steps and steps with a figure open the lesson sheet at half height when they become current, since they need Next or a picture. Marked holes stay visible: `reveal` uses the board area left above the sheet.
- **Markers:** `LessonMarkerLayer` sits above parts and below drag previews in `BoardSvg`. The meter card (`.meter-float`) normally takes the board's bottom-right; `App` measures the rings on screen and, when the card's bottom-right place would cover one and its top-right place (below the zoom buttons) would not, puts it top-right (`.meter-float--top`). It re-checks when the rings or the view change. The view itself is never moved for this.
- **Figures:** `BoardFigure` renders `BoardBase` and `HoleGrid` (and start parts when `showStart`) in its own `<svg>`, with a `viewBox` cropped to the rows and turned like the player's board (the current viewport rotation). Badges sit on their targets (hole centre, channel midpoint, rail midpoint within the rows); the caption list below has the same numbers.

### 10.7 Fixtures for steps lessons (REQ-LES-008, 022)
A steps fixture adds `events`, replayed in order by the harness:
```ts
type FixtureEvent =
  | { next: true }                                  // press Next on an info step
  | { point: HoleKey }                              // highlight that hole's connections for 0.6 s
  | { action: Action }
  | { add: { parts?: PlacedPart[]; wires?: Wire[] } }   // edit the circuit (also emits 'place')
  | { remove: string[] } | { flip: PartId } | { replace: PartId }   // emit 'delete' / 'flip'
  | { run: number };                                // run the sim this many seconds
```
`doc` is still the start circuit plus anything placed before the events. "Distinct" solutions compare added parts plus the event list. Near-misses include, e.g., pointing at the wrong half in 1.1 and never removing the wire in 1.2.

### 10.8 Lesson plan (REQ-LES-018, 025)
| Id | Mode | Steps (check kinds) |
|---|---|---|
| 1.1 Meet the breadboard | steps, no hints | info + figure (holes, strips, channel, rails) → `point` c10 (excludes f10) → `point` f10 (excludes c10) → `point` a top+ rail hole → `action` place (a wire, marked c10/f10) → `point` a10 (includes j10) |
| 1.2 Close the loop | steps | info → place the wire in the marked holes, Run (`part-state` lit) → `action` stop → remove the wire, Run (`all`: LED1 dark while running) |
| 1.3 Which way round? | steps | Run (`action` run) → Stop, flip LED1 (`action` flip) → Run (lit) |
| 1.4 Your first light | steps | place the LED in the marked rows and Run (lit) |
| 1.5 Why the resistor? | steps | `action` delete R1 → a wire in its place, Run (`damaged` LED1) → Stop, swap the wire for a 470 Ω, Replace LED1, Run (`all`: lit, `no-damage`) |
| 1.6–1.8 | steps (1.6–1.7), checklist (1.8) | as before, rewritten text; 1.8 has no markers so it tests what was learned |
| 2.1, 2.2 | steps | open the meter (`action` open-meter; the step asks only for that) → choose the mode and place the probes on the marked holes (`meter-reading`) |
| 2.3–4.4 | checklist | unchanged checks; text rewritten |

In 1.3 and 1.5 the start parts the player must change (LED1, R1) aren't locked.

### 10.9 Tests (added to §7)
| REQ ID | Level | Test file | Notes |
|---|---|---|---|
| LES-020 | unit | `src/lessons/steps.test.ts`, `src/store/lessonSession.test.ts` | Only the current step evaluates; finished steps stay; Restart clears; info + Next |
| LES-021 | unit, E2E | `src/render/LessonMarkerLayer.test.tsx`, `tests/e2e/lessons.spec.ts` | Rings and outlines for marks; no pointer events; reveal pans to off-screen marks |
| LES-022 | unit | `src/lessons/evaluate.test.ts`, `steps.test.ts`, `load.test.ts` | `point` includes/excludes and settling; each action; rejected outside steps and nested |
| LES-023 | unit | `src/render/BoardFigure.test.tsx` | Crop, badges on targets, caption list, rotation |
| LES-024 | unit | `src/lessons/steps.test.ts`, `stars.test.ts` | Expected damage costs no star; later `no-damage`; would-have counts |
| LES-025 | reference | `src/lessons/content.test.ts`, `docs.test.ts` | Word limits; checklist present in the docs |
| LES-018 | reference | `src/lessons/content.test.ts` | 19 lessons; steps fixtures replay events |
| LES-019 | E2E | `tests/e2e/lessons.spec.ts` | 1.1 and 1.4 end to end on both projects |

### 10.10 Open questions (proposed answers in **bold**)
7. **Step tips vs hints:** a step's `tip` is always shown with it, and costs nothing; the lesson's hint 3 still costs a star. **Yes.**
8. **Phone strip height:** up to 3 lines for the current step, so most steps read without opening the sheet. **Yes.**
9. **Auto-opening the sheet** on phones for info steps and steps with figures only. **Yes** — other steps keep the board clear.
10. **Wall-clock settling for `point`:** 0.5 s, the same feel as press-and-hold. **Yes.**
11. **1.5 replace flow:** the player uses the existing Replace button on the burned LED, then swaps the wire back for a resistor. **Yes** — teaches Replace too.
12. **ADR-013** records that app events (not only the circuit) can finish steps, limited to steps lessons. **Accepted.**
