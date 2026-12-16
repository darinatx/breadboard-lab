# Phase 5 — Lesson framework + Chapters 1–4: Requirements

**Status:** Approved 2026-12-15, including amendment 1 (beginner track).
**Roadmap entry:** [roadmap.md](../roadmap.md#phase-5--lesson-framework--chapters-14)
**Last updated:** 2026-12-15

## Changelog
| Date | Change | Reason |
|---|---|---|
| 2026-12-15 | Initial draft | Phase 5 start |
| 2026-12-15 | Approved with open questions 1–8 as proposed. | Product owner |
| 2026-12-15 | REQ-LES-025: rings mark one part's ends (at most two holes) and fade out: once a chapter's lesson builds without rings, later ones mark no holes. Lesson 1.6 builds in any rows, without rings. | Exit-review demo: 1.6 ringed only the loop's two rail ends, which read as "put the resistor between these"; the product owner chose to let the last lesson of the chapter build without rings, so the player has to think |
| 2026-12-15 | REQ-LES-025: a marked rail hole on its own is level with a row its step names or marks. Lesson 1.6's marks moved up one row. | Exit-review demo: in 1.6 the + and − rail marks sat level with rows 11 and 13 while the step said rows 10 and 12; the test only checked a row paired with a rail |
| 2026-12-15 | REQ-LES-025: lesson text that names an icon-only button says what it looks like. Lessons 1.2, 1.3 and 1.5 reworded. | Exit-review demo: lesson 1.5 said "press **Delete**", but on a wide screen that button is an unlabelled trash can |
| 2026-12-15 | REQ-LES-025: no starting wire runs over a marked or ghost hole. Lesson 1.4's wire now ends at a12. | Exit-review demo: lesson 1.4's black wire ran to e12, across the marked hole c12 where the LED's short leg goes |
| 2026-12-15 | REQ-LES-020: the intro's step count reads "1 step." for a one-step lesson. | Exit-review demo: lesson 1.4's intro said "1 steps, one at a time." |
| 2026-12-15 | REQ-LES-025: text claims only what the sim shows; a backwards LED stays dark rather than blocking all current. Lesson 1.3's idea is now "an LED only lights one way round". | Exit-review demo: lesson 1.3 said the backwards LED blocks the current, but on 9 V it breaks down past its 5 V reverse limit (REQ-FAIL-005, kept in Phase 4) and the inspector shows 8.2 mA flowing; the product owner chose to reword rather than change the battery |
| 2026-12-15 | REQ-LES-025: no two part bodies overlap in a lesson's starting circuit. | Exit-review demo: lesson 1.3's backwards LED was drawn over its resistor and wire; the product owner chose to fix it in Phase 5, with Phase 5b keeping the rule |
| 2026-12-15 | REQ-LES-022: every new step leaves wire mode, not only `point` steps. | Exit-review demo: step 4 of 1.2 ("Select your wire") came with wire mode still on from step 2, and a click on the wire selected nothing; the product owner chose this fix |
| 2026-12-15 | REQ-LES-010: a locked battery's body can still be dragged out of the way. | Phase 5 exit-review demo: in every lesson the battery's body covered rows a–b, and it couldn't be moved off them; the product owner chose to draw it off the board and let it be dragged |
| 2026-12-15 | REQ-LES-025 gains two criteria: row-to-rail wires and marks run straight across, and a circuit step names Run itself (no second Run line). | Exit-review demo: in 1.2 the marked rail hole sat four rows past a12, and the step card said Run twice; the product owner chose to fix both |
| 2026-12-15 | REQ-LES-022: a `point` step leaves wire mode when it becomes current. | Exit-review demo: on a phone, holding a10 in step 6 of 1.1 with wire mode still on started a wire, so the step could not finish; the product owner chose this fix |
| 2026-12-15 | REQ-LES-025 gains a criterion: no top, bottom, left or right for places on the board. | Exit-review demo: lesson 1.1 said "the red + rail at the top" while the board stood upright with its rails at the sides; the product owner chose to fix it |
| 2026-12-15 | Amendment 1 traceability filled in. | Implementation |
| 2026-12-15 | Amendment 1 approved with open questions 9–15 as proposed. | Product owner |
| 2026-12-15 | **Amendment 1:** new REQ-LES-020…025 (guided steps, board markers, exploration steps, board figures, learning by breaking, beginner writing rules); REQ-LES-018 gets a new 8-lesson Chapter 1 (19 lessons in all); REQ-LES-001, 019 and REQ-UI-010 updated; open questions 9–15. | Product owner at the exit demo: the first lesson didn't explain the breadboard or how the app works. Lessons must suit complete beginners |
| 2026-12-15 | Traceability filled in. | Implementation |
| 2026-12-15 | REQ-LES-005: `no-damage` also fails while a part runs over its rating. | Objectives settle in 0.5 s, before an overloaded LED burns out, so an unsafe circuit could pass |
| 2026-12-15 | REQ-LES-018: 15 lessons, not 14 (the approved table has 15 rows). 1.3, 3.x, 4.3 and 4.4 start with the battery locked on the rails; 2.2 starts with the meter's gap already open. | Counting error. A locked battery keeps "powered through the rails" true by construction and saves repeat work; a gap avoids an unlocked wire the ghost would leave shorting the meter |
| 2026-12-15 | REQ-LES-010: Restart is confirmed and not undoable, and clears damage. | Design open question 1, approved with the design |
| 2026-12-16 | REQ-LES-021: no floating card covers a marked hole; the meter card moves to the top-right instead. | Phase 5 exit-review demo: in lesson 2.1 at 800 px, the meter card covered both marked rail holes of the step that says "at the marked holes" |
| 2026-12-16 | REQ-LES-025: a step's check covers everything its text asks for. | Phase 5 exit-review demo: 2.2 step 1 said "Open the multimeter and set it to **A**" but ticked on opening the meter, still in V |
| 2026-12-16 | REQ-LES-025: lesson text names only resistor values the lesson offers. | Phase 5 exit-review demo: 2.3's recap said "820 Ω, 1 kΩ and 1.2 kΩ all work", but its bin has no 1.2 kΩ |
| 2026-12-16 | REQ-LES-025: say how to hold a button the first time; no internal pin names in lesson text. | Phase 5 exit-review demo: 4.1's intro named the button's legs "1a, 1b, 2a, 2b" and nothing said how to press it |
| 2026-12-16 | REQ-LES-025: the first slide switch lesson says how to flip it. | Phase 5 exit-review demo: 4.2 says "at A" and "at B", but nothing on the switch showed which leg or position was A; nothing said how to flip it |
| 2026-12-16 | REQ-LES-025: the first lesson needing two buttons at once says how to latch one. | Phase 5 exit-review demo: lessons 4.3 (OR) and 4.4 (AND) need both buttons held at once, which no mouse, finger or key could do; product owner chose "Double-click to latch" |
| 2026-12-16 | REQ-LES-025: a two-input lesson asks the player to try every case. | Phase 5 exit-review demo: 4.4's goal checks neither, S1, S2 and both, but its intro didn't ask the player to try each |

## Scope
Players can pick a lesson, read a short intro, build on the real breadboard with a limited parts bin, and see each objective tick off as the **simulation** shows it's met, never by matching a drawn layout. Stuck players get three escalating hints, the last with a ghost of one working layout, and common beginner mistakes trigger a hint that names the mistake. Finishing a lesson shows stars and a "Why this works" recap with the player's own numbers. Lessons are JSON data files with a documented, validated schema; Phase 5 ships Chapters 1–4 (19 lessons) using only parts that exist today.

**Amendment 1 — complete beginners.** A player who has never seen a breadboard must be able to start at lesson 1.1 and succeed. Early lessons are **guided**: one instruction at a time, the board marks where to look or what to touch, figures label the parts of the board, and the first steps teach the app itself (pointing at holes, placing a part, Run). The 'checked by simulation, never by layout' rule stands; the only exception is exploration steps that check what the player looked at or did (REQ-LES-022), never where they put parts. Progress and stars are kept on the device.

## Out of scope
- **Frequency and other time-based objectives** (blinking, RC timing) — Phase 7a, when transient analysis exists. The schema reserves the kinds; the validator rejects them until then.
- **`spinning` and `sounding` part states** — motor and buzzer arrive in Phase 7b.
- **Sandbox mode, named saves, export/import, sharing** — Phase 6. The current free workbench stays reachable as "Free build" with no saving (open question 2).
- **Lesson editor UI** — backlog; lessons are authored as data files.
- **Chapters 5–13** — Phases 7a, 7b, 8.
- **Sound for lesson events** (objective ticks, completion chime) — Phase 9 polish.
- **Localization** — strings stay centralizable (product non-goal).

## Conventions
- **Lesson:** one JSON file in `content/lessons/`; **chapter index:** `content/lessons/index.json` lists chapters and lesson order.
- **Role:** a name a lesson uses for a part (e.g. `LED1`, `R1`, `S1`). Objectives refer to roles, never to holes or positions (architecture §4.6).
- **Met:** an objective's condition holds in the latest simulation results. **Settled:** met continuously for 0.5 s of sim time (so a flicker can't pass a lesson).
- **Locked part:** a part the lesson places at the start that the player can't move, delete or rewire (they can still press buttons and flip switches).
- **Solution fixture:** a circuit document in `tests/fixtures/lessons/` that must satisfy every objective of its lesson.
- Every E2E acceptance criterion runs in both the `desktop` and `mobile-touch` Playwright projects (ADR-008, GAC-6).
- Every new surface follows the [UI guidelines](../ui-guidelines.md); new component kinds are added to its §3 before use (ADR-011).

---

## Lesson data

### REQ-LES-001 — Lesson schema
- **Priority:** Must
- **Statement:** The system shall define lessons as data with: id, chapter, order, title, intro, starting circuit (with locked parts), parts bin with optional counts, objectives, three hint tiers with an optional ghost layout for tier 3, enabled mistake detectors, and a "Why this works" recap.
- **Acceptance criteria:**
  - TypeScript types and a JSON Schema generated from them live in `src/lessons/`; the schema file is checked in and CI fails if it is out of date.
  - Intro, hints, steps and recap are short text with **bold**, *italic* and part-name emphasis only (no HTML). The only pictures are board figures drawn by the app (REQ-LES-023), never image files.
  - Adding a new lesson needs only a JSON file and an index entry, no code change (architecture principle 3).

### REQ-LES-002 — Schema documentation
- **Priority:** Must
- **Statement:** The system shall document the lesson format in `docs/lesson-schema.md` for authors.
- **Acceptance criteria:** Covers every field and objective kind with an example, how roles bind, how to write solution fixtures, and how to run the lesson checks. A test fails if an objective kind or mistake detector id exists in code but not in the document.

### REQ-LES-003 — Loader and validator
- **Priority:** Must
- **Statement:** When a lesson is loaded, the system shall validate it against the schema and against the part catalog; if it is invalid, then the system shall show the lesson as unavailable with the reason, and never crash.
- **Acceptance criteria:**
  - Checks beyond the schema: every `defId` exists in the catalog; every role an objective, hint or ghost uses is defined; the starting circuit is a valid document; hint tiers number exactly three.
  - `npm test` validates every file in `content/lessons/` (CI gate).
  - A malformed file (bad JSON, unknown part, missing role) yields a readable error naming the field; property test: random JSON never throws.

## Objectives

### REQ-LES-004 — Objective evaluator
- **Priority:** Must
- **Statement:** The system shall evaluate a lesson's objectives as a pure function of the circuit document, the simulation snapshots and input history, with no DOM or store access.
- **Acceptance criteria:**
  - Lives in `src/lessons/`, imports `sim` types only (architecture §2.1); lint enforces it.
  - Same inputs always give the same result (property test).
  - Re-evaluated on every simulation tick while running; while stopped, objectives show as not yet checked rather than failed.

### REQ-LES-005 — Objective kinds
- **Priority:** Must
- **Statement:** The system shall support these objective kinds:
  - `part-state` — a role's part is lit / not lit (LEDs).
  - `range` — a voltage between two probe points, or a current through a role's part, lies in [min, max].
  - `meter-reading` — the player's multimeter, in a given mode, shows a value in [min, max] (teaches measuring, not just building).
  - `connection` — two roles are in series or in parallel, or two pins are on the same node.
  - `conditional` — for each listed input state (button pressed or released, switch position), a nested objective holds.
  - `no-damage` — no part is damaged or running over its rating.
  - `all` / `any` — combinations.
- **Acceptance criteria:**
  - Each kind has unit tests for met, not met and edge values (exact min/max are met).
  - `range` uses the same values the inspector shows, so a player who reads 8.5 mA sees the objective agree.
  - A `conditional` objective is met once the player has shown every listed input case during the current run with the circuit unchanged; any edit clears the shown cases. Tests drive the inputs.
  - Reserved kinds (`frequency`) are rejected by the validator with a "not available yet" error.

### REQ-LES-006 — Role binding
- **Priority:** Must
- **Statement:** The system shall bind each role to a placed part: a locked starting part keeps its role; otherwise a part whose label matches the role binds first; otherwise the evaluator tries every part of the right kind and binds the assignment that meets the most objectives.
- **Acceptance criteria:**
  - Two red LEDs placed in either order both satisfy a lesson that needs `LED1` and `LED2` lit.
  - A lesson with 4 same-kind parts evaluates in under 2 ms (all assignments tried).
  - The objective list shows the bound part's label (e.g. "LED2 is lit") so the player knows which part counts.
- **Notes:** Resolves architecture §8 open question 5.

### REQ-LES-007 — Objectives settle
- **Priority:** Must
- **Statement:** The system shall tick an objective only once it has settled (met for 0.5 s of sim time), and untick it if it stops being met before the lesson is complete.
- **Acceptance criteria:** An LED lit for 0.3 s and then burned out never ticks; a lesson completes when every objective is ticked at the same moment.

### REQ-LES-008 — Multiple solutions (GAC-4)
- **Priority:** Must
- **Statement:** Each shipped lesson shall have at least two distinct solution fixtures that satisfy all its objectives in automated tests, plus at least one near-miss fixture that does not.
- **Acceptance criteria:**
  - Distinct means different holes for at least one non-locked part and a different topology or part choice where the lesson allows it (e.g. 820 Ω and 1 kΩ).
  - A test runs each fixture through the real engine (headless, `advance(dt)`) and the evaluator, driving inputs for conditional objectives.
  - Near-miss fixtures catch an evaluator that's too lenient (e.g. LED backwards, resistor too small).

## Guided lessons (amendment 1)

### REQ-LES-020 — Step-by-step lessons
- **Priority:** Must
- **Statement:** The system shall let a lesson present its objectives as **steps**: one instruction at a time, each appearing when the one before it is done.
- **Acceptance criteria:**
  - A lesson chooses `checklist` (today's behavior) or `steps`.
  - A steps lesson's intro says how many steps it has: "1 step." for one, "6 steps, one at a time." for more.
  - In a steps lesson the panel shows the current step in full, finished steps as a short ticked list above it, and nothing of later steps except "Step 2 of 6". On a phone the strip shows the current step.
  - A finished step stays finished for the rest of the attempt, even if later steps change the circuit (so "light the LED" then "take the wire out" both work). Restart clears all steps.
  - A step may be an **info step**: text (and optionally a figure) with a **Next** button and nothing to check.
  - Hints belong to the lesson as today; a steps lesson may also give a step its own one-line tip, shown with the step and free.
  - The lesson completes when the last step is finished.

### REQ-LES-021 — Board markers
- **Priority:** Must
- **Statement:** While a step is current, the system shall mark on the board the holes, rail sections or parts that step names.
- **Acceptance criteria:**
  - A marked hole shows a pulsing ring; a marked part an outline. With reduced motion the ring doesn't pulse.
  - Markers don't take input, never cover what the player needs to tap, and stay visible at every zoom; if a marked hole is off screen, the view pans to show it when the step starts. No floating card covers a marked hole: the meter card moves to the board's top-right when its bottom-right place would.
  - The step's text names what's marked in words too ("hole **c10**"), so the marker isn't the only cue.
  - Markers are a step's guidance, not its check: putting a part somewhere else that works still finishes the step.

### REQ-LES-022 — Exploration steps
- **Priority:** Must
- **Statement:** The system shall support steps that check what the player did in the app rather than what the circuit does, for teaching the board and the app.
- **Acceptance criteria:**
  - Kinds:
    - `point` — the player shows the connected holes of a given hole (press and hold on touch, pointing on desktop) for 0.5 s; it can require that the shown set includes or excludes other holes (e.g. after a wire joins c10 to f10, pointing at c10 shows f10 too).
    - `action` — the player does one of: Run, Stop, open the parts bin, place a part, flip a part, delete a part, open the meter, undo.
    - Info steps (REQ-LES-020) need no check.
  - Allowed only in steps lessons; the validator rejects them anywhere else and in `all` / `any` / `conditional`.
  - When any step becomes current, the system leaves wire mode, so every step starts with the select tool: press and hold on touch highlights instead of starting a wire, and a tap on a wire selects it. A step that needs a wire says to press **Wire**.
  - Solution fixtures for these lessons list the actions and pointing a player would do, and the lesson test replays them (REQ-LES-008 still applies).

### REQ-LES-023 — Board figures
- **Priority:** Must
- **Statement:** The system shall let an intro or a step show a figure: a part of the real breadboard, drawn by the app, with numbered labels.
- **Acceptance criteria:**
  - A figure names a region of the board (and optionally parts to draw in it) and up to 6 labels, each pointing at a hole, a strip, a rail or the channel, with a short caption.
  - Drawn with the board's own renderer, so it always matches what the player sees; fits the dialog or sheet width on a phone.
  - Has a text alternative: the labels and captions as a list for screen readers.

### REQ-LES-024 — Learning by breaking
- **Priority:** Must
- **Statement:** The system shall let a steps lesson ask the player to break a part on purpose, without that costing stars.
- **Acceptance criteria:**
  - A `damaged` step is finished when a role's part fails (with Permanent damage off, a would-have-failed event counts).
  - Damage that a `damaged` step asked for doesn't cost the second star and doesn't fail later `no-damage` steps; `no-damage` in a steps lesson counts from the step after it.
  - The "What happened?" card still shows, so the player sees why it broke.

### REQ-LES-025 — Writing for complete beginners
- **Priority:** Must
- **Statement:** The system's lesson text shall be written for someone who has never used a breadboard or this app.
- **Acceptance criteria:**
  - Each lesson teaches one new idea; any new word is in **bold** and explained in the same sentence or the one after.
  - Steps are at most 40 words; intros at most 90 words plus an optional figure; a test enforces the limits.
  - The first time a lesson needs an app action (place, flip, Run, the meter, holding a button), its text says exactly how, for both touch and mouse: in a step, or in the intro of a checklist lesson. A content test checks the first pushbutton, the first slide switch, and the first lesson that needs two buttons held at once (it says how to latch one: double-click or double-tap).
  - A lesson whose goal checks cases of two inputs tells the player to try every case, naming "both" and "neither" in its intro or goal text. A content test checks it.
  - Lesson text never uses a part's internal pin names ("1a", "2b"); it describes legs by what the player sees. A content test checks it.
  - Places on the board are named by hole, row, rail color and sign, or a marker, never by top, bottom, left or right, because the board turns with the screen; a test enforces it.
  - A wire, probe pair or marked pair that joins a row to a rail runs straight across: the rail hole is the one level with that row, or the next one along where the rail has a gap; a test enforces it. A marked rail hole on its own is level, in the same way, with a row its step names or marks.
  - A resistor value a lesson's text names is one the player can use in that lesson: in its bin or its starting circuit. The result of a sum the text works out ("= 940 Ω") is exempt. A content test checks it.
  - A step's check covers everything its text asks for, so a step never ticks with part of it undone; a step that waits for opening the meter asks for nothing more, and choosing a mode goes in the step that checks the reading. A content test checks it.
  - A step checked by the circuit says to press **Run** in its own text, so the step card adds no second Run line; a test enforces it.
  - No two parts' bodies overlap in any lesson's starting circuit, so every part can be seen on its own; an E2E test measures the drawn bodies.
  - No wire in a starting circuit runs over a hole a step marks or the lesson's ghost uses; a content test checks every lesson.
  - Rings (a step's marked holes) mark the ends of the one part or wire that step asks for, so a step marks at most two holes. They're used only while a lesson teaches how to place something: once a lesson in a chapter has the player place parts with no rings (in Chapter 1, from 1.6 on), no later lesson in that chapter marks holes, and the player builds from what they've learned, with Run, mistake cards and hints to check. A content test enforces both.
  - Text that names a button shown only as an icon on some screens says what it looks like: **Delete** (the trash can), **Flip** (the ⇄ arrows). A content test checks every lesson.
  - Lesson text and mistake cards claim only what the simulation shows. A backwards LED **stays dark**; it is never said to block all current, because on 9 V it breaks down past its 5 V reverse limit (REQ-FAIL-005) and current flows. A test rejects "blocks the current", "one-way door" and "only flows one way".
  - `docs/lesson-schema.md` gains a "Writing for beginners" checklist that every lesson is reviewed against at the exit review.

## Playing a lesson

### REQ-LES-009 — Lesson list
- **Priority:** Must
- **Statement:** The system shall show a lesson list grouped by chapter, with each lesson's title, stars earned and lock state, and a "Free build" entry for the current workbench.
- **Acceptance criteria:**
  - The app opens on the lesson list on first visit and on the last screen used afterwards.
  - Lessons unlock in order within a chapter, and a chapter unlocks when the previous one is finished; a setting "Unlock all lessons" opens everything (open question 3).
  - Works on a phone in portrait with touch; each row is at least `--touch` tall.

### REQ-LES-010 — Lesson start
- **Priority:** Must
- **Statement:** When the player opens a lesson, the system shall show its intro, then load its starting circuit with locked parts and restrict the parts bin to the lesson's parts and counts.
- **Acceptance criteria:**
  - Locked parts can't be moved, deleted, rotated or rewired; trying shows "Part of the lesson, can't be moved". Buttons and switches on them still work, and a locked battery's body can still be dragged out of the way (REQ-INT-007).
  - The bin shows only the lesson's parts; a part at its count limit shows "0 left" and can't be placed.
  - Undo can't undo past the starting circuit. "Restart lesson" restores it and clears damage (confirmed first; not undoable).
  - The intro can be reopened from the lesson panel.

### REQ-LES-011 — Lesson panel
- **Priority:** Must
- **Statement:** While a lesson is open, the system shall show a lesson panel with the title, the objectives as a checklist that ticks live, a Hint button and Exit.
- **Acceptance criteria:**
  - Desktop: docked panel that never covers the board's parts or the inspector. Phone: a bottom sheet whose peek height shows the next unmet objective and its tick.
  - Each objective's text is written for the player ("Make **LED1** light up"), and while running shows the live value for `range` and `meter-reading` objectives ("LED1 current: 14.9 mA, need 5–10 mA").
  - An objective ticking is announced to screen readers.

### REQ-LES-012 — Three-tier hints
- **Priority:** Must
- **Statement:** When the player asks for a hint, the system shall show the next tier: tier 1 a nudge, tier 2 a pointer to what to change, tier 3 a near-explicit instruction with a ghost overlay.
- **Acceptance criteria:**
  - Tiers are shown in order; each earlier tier stays visible above the newer one. Tier 3 asks for confirmation ("This will cost a star").
  - Using tier 3 is recorded for stars (product D3); tiers 1–2 cost nothing.
  - Each tier has a test, and the E2E lesson opens all three.

### REQ-LES-013 — Ghost overlay
- **Priority:** Must
- **Statement:** When tier 3 is shown, the system shall draw one working layout as translucent "ghost" parts and wires on the board that the player can toggle and that never take part in the simulation.
- **Acceptance criteria:**
  - Ghost parts are drawn under real parts, ignore pointer input, and have no electrical effect.
  - The ghost comes from the lesson's own ghost layout; the validator checks that it is one of the lesson's solutions (it must pass the objectives when loaded as a circuit).
  - Ghost holes already occupied by a matching real part are not drawn again.

### REQ-LES-014 — Contextual mistake hints
- **Priority:** Must
- **Statement:** When an enabled mistake detector finds its mistake while the lesson's objectives aren't all met, the system shall show a hint card that names the mistake, points at the part, and says how to fix it.
- **Acceptance criteria:**
  - Detectors (each with a met and a not-met test):
    1. **LED backwards** — an LED is reverse-biased in a circuit with a source and stays dark.
    2. **Both legs in one strip** — a two-leg part has both legs on the same board net, so it's bypassed.
    3. **Wrong rail** — a battery's + terminal is wired to a blue (−) rail or its − terminal to a red (+) rail.
    4. **Not across the channel** — a pushbutton doesn't straddle the center channel, so it's always connected.
    5. **Ammeter in parallel** — the multimeter is in amps mode with its probes across a voltage instead of in series.
  - A detector shows each mistake once per occurrence (it shows again only after the mistake is fixed and made again); the card can be dismissed.
  - Mistake hints don't count as hint use for stars.
  - Detectors are pure functions in `src/lessons/` over the document and snapshot; a lesson enables them by id.

### REQ-LES-015 — Completion screen
- **Priority:** Must
- **Statement:** When every objective has ticked, the system shall show a completion screen with the stars earned, the "Why this works" recap, and Next lesson, Replay and Lesson list actions.
- **Acceptance criteria:**
  - The simulation keeps running behind it, so the circuit still glows.
  - Stars follow product D3: 1 star all objectives met; 2 stars also no part damaged during the attempt; 3 stars also no tier-3 hint used. The screen says what would earn the missing stars.
  - The recap can include the player's own values (e.g. "Your 1 kΩ resistor let **7.0 mA** through"), filled from the final snapshot.

### REQ-LES-016 — Progress saved on the device
- **Priority:** Must
- **Statement:** The system shall keep each lesson's best stars and which lessons are finished in `localStorage`, under a versioned key, and keep working if storage is unavailable.
- **Acceptance criteria:**
  - Replaying keeps the best result.
  - A corrupt or newer-version value is ignored with progress starting fresh, never a crash.
  - A "Reset progress" setting clears it (confirmed first).
- **Notes:** The in-progress circuit is not saved; leaving a lesson discards it (named saves are Phase 6, open question 4).

### REQ-LES-017 — Damage in lessons
- **Priority:** Must
- **Statement:** While a lesson is open, the system shall keep the failure system, the "What happened?" card and the Permanent damage setting working as in the workbench.
- **Acceptance criteria:** Burning out a part in a lesson shows the card and loses the second star; Replace works; with Permanent damage off a would-have-failed event still loses the second star.

## Content

### REQ-LES-018 — Chapters 1–4
- **Priority:** Must
- **Statement:** The system shall ship these 19 lessons, each with intro, objectives or steps, three hints with a ghost layout (except 1.1, which builds nothing), a recap, the listed detectors, and the fixtures of REQ-LES-008. Chapter 1 and lessons 2.1–2.2 are steps lessons; the rest are checklists.

**Chapter 1 — Getting started** (amendment 1; replaces the old Chapter 1)

| Id | Title | The one idea | Steps (summary) | Detectors |
|---|---|---|---|---|
| 1.1 | Meet the breadboard | Holes in a strip are connected; the two halves and the rails are separate | Figure of the board's parts; point at a marked hole to see its strip; point at the other half of the row (not connected); point at a rail; add a wire joining the halves and point again | — |
| 1.2 | Close the loop | Current needs a complete loop; Run starts the simulation | Battery, resistor and LED locked; add one wire between the marked holes; press Run and see the LED light; take the wire out and see it go dark | one strip |
| 1.3 | Which way round? | An LED only lights one way round | Circuit locked except an LED placed backwards; Run, nothing lights; flip the LED; it lights | LED backwards |
| 1.4 | Your first light | Placing a two-leg part across two strips | Battery, resistor and wire locked; place the LED with its legs in the marked rows; Run | LED backwards, one strip |
| 1.5 | Why the resistor? | Without a resistor the current is too high and the LED burns out | Swap the resistor for a wire and Run: the LED burns out (on purpose); replace the LED and put a resistor back; it lights and survives | LED backwards |
| 1.6 | Power rails | The rails carry power along the board | Battery locked on the rails; build resistor, LED and wire from the rails, in rows of the player's choosing, with no marked holes | wrong rail, LED backwards, one strip |
| 1.7 | Jumper wires | Wires join strips that are far apart | Battery and LED locked in separate strips; join them with a resistor and wires | one strip |
| 1.8 | From scratch | Putting it all together | Empty board: battery, LEDs, resistors (220 Ω–1 kΩ), wires; light an LED with nothing over its rating | all of the above |

**Chapters 2–4** (unchanged from the approved table, apart from steps in 2.1–2.2)

| Id | Title | Parts the player gets | Objectives (summary) | Detectors |
|---|---|---|---|---|
| 2.1 | Measuring volts | Multimeter; battery locked | Steps: open the meter, choose V, probes on the marked rails; meter reads 8.8–9.1 V | — |
| 2.2 | Measuring amps | Multimeter; LED circuit locked, with the wire to the − rail left out | Steps: choose A, probes across the marked gap; meter reads 14–16 mA | ammeter in parallel |
| 2.3 | Choosing a resistor | 9 V battery, red LED, resistors 220 Ω–2.2 kΩ, wires | LED1 current 5–10 mA | LED backwards, one strip |
| 2.4 | Bright but safe | 4 × AA pack, red LED, resistors 100 Ω–1 kΩ, wires | LED1 current 15–20 mA, no damage | LED backwards |
| 3.1 | Resistors in series | Red LED, two 470 Ω resistors, wires, meter; battery locked | R1 and R2 in series with LED1; LED1 lit; meter reads across R1 | one strip |
| 3.2 | LEDs in series | 2 red LEDs, resistors, wires; battery locked | LED1 and LED2 in series, both lit | LED backwards, one strip |
| 3.3 | LEDs in parallel | 2 LEDs, 2 resistors, wires; battery locked | LED1 and LED2 in parallel branches, each with its own resistor, both lit | LED backwards, one strip |
| 4.1 | Push to light | Pushbutton, LED, 470 Ω, wires; battery locked | LED1 lit while S1 pressed, dark while released | not across channel, LED backwards |
| 4.2 | On and off | Slide switch, LED, 470 Ω, wires; battery locked | LED1 lit in one switch position, dark in the other | LED backwards, one strip |
| 4.3 | Either button (OR) | 2 pushbuttons, LED, 470 Ω, wires; battery locked | LED1 lit if S1 or S2 pressed, dark if neither | not across channel |
| 4.4 | Both buttons (AND) | 2 pushbuttons, LED, 470 Ω, wires; battery locked | LED1 lit only while S1 and S2 are both pressed | not across channel |

- **Acceptance criteria:**
  - Every lesson loads without validation errors and passes REQ-LES-008.
  - Text follows product D1 (about age 12 and up), REQ-LES-025 and the guidelines' text rules. All 19 lessons' text is rewritten against REQ-LES-025, including Chapters 2–4, which may assume only what Chapter 1 taught.
  - Each recap explains the physics with numbers (e.g. 2.3: (9 V − 2 V) ÷ 1 kΩ = 7 mA).
- **Notes:** Titles, part counts and ranges can be tuned in design without a requirement change; adding or removing a lesson is a change here.

### REQ-LES-019 — End-to-end lesson
- **Priority:** Must
- **Statement:** The system shall have an E2E test that plays one lesson start to finish on desktop and on mobile-touch.
- **Acceptance criteria:** On both projects:
  - Lesson 1.1 (Meet the breadboard): every step by touch or mouse, including pointing at marked holes, to the completion screen.
  - Lesson 1.4 (Your first light): open all three hints, place the LED backwards and see the mistake hint, fix it, run, see the step finish, reach the completion screen with 2 stars (tier 3 used), and see the stars in the list after returning.

## Interface

### REQ-UI-010 — Lesson surfaces follow the guidelines
- **Priority:** Must
- **Statement:** The system shall build the lesson list, intro, lesson panel, step card, board markers, board figures, hint stack, mistake card, ghost toggle and completion screen from the UI guidelines' components and tokens, adding any new component kind to guidelines §3 first.
- **Acceptance criteria:** The token lint passes; the exit review shows each new surface at 1280 × 800 and 375 × 812 against the checklist (REQ-UI-009); every control works by keyboard alone and by touch with 44 px targets.
- **Notes:** Likely new kinds: objective checklist row, star rating, lesson list row, hint stack. Named in the design.

---

## Open questions (proposed answers in **bold**)
1. **Settling time:** an objective must hold for 0.5 s of sim time before it ticks. **Yes** — stops flicker passes, short enough not to feel slow.
2. **Free build before Phase 6:** keep today's workbench reachable from the lesson list as "Free build" (all parts, no saving). **Yes** — Phase 6 turns it into the real sandbox.
3. **Unlocking:** lessons unlock in order, with an "Unlock all lessons" setting for hobbyists and teachers. **Yes.**
4. **Leaving a lesson mid-way:** the circuit is discarded (with a confirm if anything was placed); only progress and stars are kept. **Yes** — saving work-in-progress comes with Phase 6 saves.
5. **Hint cost:** only tier 3 costs a star (D3); tiers 1–2 free, mistake hints free. **Yes.**
6. **Damage with Permanent damage off:** a would-have-failed event still costs the second star. **Yes** — otherwise turning damage off is a star loophole.
7. **Measuring lessons (2.1, 2.2, 3.1):** add a `meter-reading` objective so measuring itself is checked. **Yes** — not in the architecture's draft list, so design adds it to architecture §4.6.
8. **Lesson count:** 15 lessons for Chapters 1–4 as in REQ-LES-018. **Yes** — about 3–4 per chapter keeps each lesson to one idea. *(Amendment 1: 19 lessons; Chapter 1 has 8 because each covers one beginner idea.)*

**Amendment 1**

9. **Pointing on desktop:** desktop already highlights a hole's connections on hover; a `point` step counts hovering for 0.5 s, and touch counts press and hold. **Yes** — no new gesture to learn.
10. **Going back:** finished steps can be re-read but not redone; Restart starts over. **Yes** — keeps steps simple.
11. **Stars in 1.1:** it has no hints or ghost, so finishing gives 3 stars. **Yes.**
12. **Old Chapter 1:** its lessons move to 1.4, 1.6, 1.7 and 1.8 with their ids unchanged, so any stars move with them. Nothing has been released, so no progress migration. **Yes.**
13. **Steps outside Chapter 1:** only 2.1 and 2.2 (the first meter lessons) use steps; later lessons stay checklists so players practice working without guidance. **Yes.**
14. **Step tips:** each step may have a free one-line tip (shown with the step) in addition to the lesson's three hints. **Yes** — beginners get stuck on single steps, not whole lessons.
15. **Damage setting in 1.5:** with Permanent damage off the LED doesn't burn out, but the would-have-failed card still finishes the step (REQ-LES-024). **Yes.**

## Traceability

| REQ ID | Priority | Design section | Tasks | Tests | Status |
|---|---|---|---|---|---|
| REQ-LES-001 | Must | design §3, §4, §10.3 | T2, T10, T15 | `src/lessons/schema.test.ts`, `src/lessons/text.test.ts`, `src/lessons/load.test.ts`, `src/ui/lesson/lesson.test.tsx` | Done |
| REQ-LES-002 | Must | design §2 | T12 | `src/lessons/docs.test.ts` | Done |
| REQ-LES-003 | Must | design §4, §6 | T4, T7 | `src/lessons/content.test.ts`, `src/lessons/load.test.ts`, `src/lessons/schema.test.ts` | Done |
| REQ-LES-004 | Must | design §4, §5.2 | T4, T5 | `src/lessons/evaluate.test.ts`, `src/lessons/settle.test.ts`, `tests/unit/boundaries.test.ts` | Done |
| REQ-LES-005 | Must | design §3, §5.2, §5.3 | T1, T3, T5 | `src/lessons/evaluate.test.ts`, `src/lessons/load.test.ts`, `src/lessons/schema.test.ts`, `src/lessons/settle.test.ts`, `src/sim/engine.test.ts` | Done |
| REQ-LES-006 | Must | design §5.1 | T1, T5 | `src/lessons/bind.test.ts`, `src/lessons/evaluate.test.ts` | Done |
| REQ-LES-007 | Must | design §5.3 | T5 | `src/lessons/settle.test.ts` | Done |
| REQ-LES-008 | Must | design §7 | T7, T12 | `src/lessons/content.test.ts` | Done |
| REQ-LES-009 | Must | design §5.6 | T6, T9, T10, T13 | `src/lessons/progress.test.ts`, `src/store/lessonSession.test.ts`, `src/ui/lesson/lesson.test.tsx`, `tests/e2e/lessons.spec.ts` | Done |
| REQ-LES-010 | Must | design §4, §5.6 | T8, T9, T10, T13 | `src/store/editorLocks.test.ts`, `src/store/lessonFrame.test.ts`, `src/store/lessonSession.test.ts`, `tests/e2e/lessons.spec.ts` | Done |
| REQ-LES-011 | Must | design §5.7 | T9, T10 | `src/lessons/text.test.ts`, `src/store/lessonSession.test.ts`, `src/ui/lesson/lesson.test.tsx` | Done |
| REQ-LES-012 | Must | design §4, §5.5 | T9, T10 | `src/store/lessonSession.test.ts` | Done |
| REQ-LES-013 | Must | design §4 | T9, T10, T11 | `src/lessons/content.test.ts`, `src/lessons/load.test.ts`, `src/store/lessonSession.test.ts`, `src/ui/lesson/lesson.test.tsx` | Done |
| REQ-LES-014 | Must | design §5.4 | T3, T6, T9, T10 | `src/catalog/conformance.test.ts`, `src/lessons/detectors.test.ts`, `src/store/lessonSession.test.ts` | Done |
| REQ-LES-015 | Must | design §5.5 | T6, T9, T10 | `src/lessons/content.test.ts`, `src/lessons/recap.test.ts`, `src/lessons/stars.test.ts`, `src/store/lessonSession.test.ts`, `src/ui/lesson/lesson.test.tsx` | Done |
| REQ-LES-016 | Must | design §3, §4 | T6, T9, T10 | `src/lessons/progress.test.ts`, `src/store/lessonSession.test.ts`, `src/ui/lesson/lesson.test.tsx` | Done |
| REQ-LES-017 | Must | design §5.2, §5.5 | T5, T9 | `src/lessons/evaluate.test.ts`, `src/store/lessonSession.test.ts` | Done |
| REQ-LES-018 | Must | design §2, §10.8 | T12, T20 | `src/lessons/content.test.ts` | Done |
| REQ-LES-019 | Must | design §7, §10.9 | T13, T21 | `tests/e2e/lessons.spec.ts` | Done |
| REQ-LES-020 | Must | design §10.3, §10.5, §10.6 | T15, T16, T18, T19 | `src/lessons/steps.test.ts`, `src/lessons/evaluate.test.ts`, `src/store/lessonSteps.test.ts`, `src/ui/lesson/lesson.test.tsx`, `tests/e2e/lessons.spec.ts` | Done |
| REQ-LES-021 | Must | design §10.2, §10.5 | T18, T19 | `src/render/LessonMarkerLayer.test.tsx`, `src/render/viewport.test.ts`, `src/store/lessonSteps.test.ts`, `tests/e2e/lessons.spec.ts` | Done |
| REQ-LES-022 | Must | design §10.3–10.5, §10.7; ADR-013 | T15–T18 | `src/lessons/load.test.ts`, `src/lessons/evaluate.test.ts`, `src/lessons/steps.test.ts`, `src/store/lessonSteps.test.ts` | Done |
| REQ-LES-023 | Must | design §10.2, §10.6 | T15, T19 | `src/render/BoardFigure.test.tsx`, `src/lessons/load.test.ts`, `tests/e2e/lessons.spec.ts` | Done |
| REQ-LES-024 | Must | design §10.5 | T16, T18 | `src/lessons/steps.test.ts`, `src/store/lessonSteps.test.ts` | Done |
| REQ-LES-025 | Must | design §10.8 | T20 | `src/lessons/content.test.ts`, `src/lessons/docs.test.ts` | Done |
| REQ-UI-010 | Must | design §UI, §5.7, §10.2 | T1, T10, T13, T14, T19, T21 | `src/ui/lesson/lesson.test.tsx`, exit review screenshots | Done |
