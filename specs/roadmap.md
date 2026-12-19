# Breadboard Lab — Roadmap

**This file is the single source of truth for phase order and status.** Read it at the start of every work session. Changes to phase order or scope are made here first and need product-owner approval.

**Last updated:** 2026-12-16

## Status legend
Not started · Spec in review · Design in review · In progress · In exit review · Complete

## Current position
**Phase 4b — Interface clean-up: Complete** (approved 2026-12-15). **Phase 5 — Lesson framework + Chapters 1–4: Complete** (approved 2026-12-16; amendment 1: a beginner-first Chapter 1) ([requirements](phase-5-lessons/requirements.md), approved 2026-12-15). [Requirements and audit](phase-4b-ui/requirements.md), [UI guidelines](ui-guidelines.md), [ADR-011](decisions/ADR-011-ui-tokens-and-components.md). Phase 4 is Complete (approved 2026-12-15); **Phase 5b — Tidy boards: Complete** (approved 2026-12-16; [requirements](phase-5b-layout/requirements.md), [design](phase-5b-layout/design.md), [tasks](phase-5b-layout/tasks.md), [ADR-014](decisions/ADR-014-board-layering-and-wire-routing.md)). **Phase 6 — Sandbox: Complete** (approved 2026-12-16; [requirements](phase-6-sandbox/requirements.md), [design](phase-6-sandbox/design.md), [tasks](phase-6-sandbox/tasks.md), [ADR-015](decisions/ADR-015-save-and-link-formats.md)). **Phase 6b — Inspect a selection: Complete** (approved 2026-12-16) ([requirements](phase-6b-inspect/requirements.md) and [design](phase-6b-inspect/design.md) approved 2026-12-16; [tasks](phase-6b-inspect/tasks.md)). **Phase 7a — Transient analysis, passives & sensors: Complete** (approved 2026-12-18) ([requirements](phase-7a-transient/requirements.md) and [design](phase-7a-transient/design.md) approved 2026-12-16; [tasks](phase-7a-transient/tasks.md)). **Phase 7a2 — Chapters 5–8: Not started** ([requirements](phase-7a2-lessons/requirements.md) approved 2026-12-16).

## Summary

| # | Phase | Goal | Status | Areas | Depends on | Spec folder |
|---|---|---|---|---|---|---|
| 0 | Foundation & specs | Agree vision, plan and architecture; scaffold the repo. | Complete | REQ-NFR | — | [phase-0-foundation](phase-0-foundation/), [product](product.md), [architecture](architecture.md), [ADRs](decisions/) |
| 1 | Breadboard model & rendering | A correct, navigable, connection-aware breadboard on every screen size. | Complete | REQ-BB, REQ-MOB (shell, zoom/pan) | 0 | [phase-1-breadboard](phase-1-breadboard/) |
| 2 | Simulation engine core (DC) | Solve DC circuits accurately, never crash, and add parts as folders. | Complete | REQ-SIM, REQ-CMP (DC parts, part-folder format) | 0, 1 | [phase-2-sim-dc](phase-2-sim-dc/) |
| 3 | Interaction & instruments | Build and measure a working circuit by hand, by mouse or touch. | Complete | REQ-INT, REQ-INS, REQ-MOB (touch editing) | 1, 2 | [phase-3-interaction](phase-3-interaction/) |
| 4 | Failure system | Parts fail realistically and explain why. | Complete | REQ-FAIL | 2, 3 | [phase-4-failure](phase-4-failure/) |
| 4b | Interface clean-up | Every screen follows one set of UI rules, on desktop and phone. | Complete | REQ-UI | 4 | [phase-4b-ui](phase-4b-ui/) |
| 5 | Lesson framework + Ch. 1–4 | Guided lessons checked by simulation. | Complete | REQ-LES | 3, 4, 4b | [phase-5-lessons](phase-5-lessons/) |
| 5b | Tidy boards: overlap and wires | Nothing on the board hides anything else, and wires stay neat. | Complete | REQ-LAY | 5 | [phase-5b-layout](phase-5b-layout/) |
| 6 | Sandbox | Free building with saves and sharing. | Complete | REQ-SBX, REQ-SAVE, REQ-INT | 3, 4, 5b | [phase-6-sandbox](phase-6-sandbox/) |
| 6b | Inspect a selection | See and compare every selected part's readings at once. | Complete | REQ-INS | 6 | [phase-6b-inspect](phase-6b-inspect/) |
| 7a | Transient analysis, passives & sensors | Time-domain behavior with capacitors, sensors and the oscilloscope. | Complete | REQ-SIM (transient), REQ-CMP, REQ-INS (scope), REQ-FAIL, REQ-UI | 5, 6, 6b | [phase-7a-transient](phase-7a-transient/) |
| 7a2 | Chapters 5–8 | Lessons on dividers, sensors, diodes and capacitors. | Not started | REQ-LES | 7a | [phase-7a2-lessons](phase-7a2-lessons/) |
| 7b | Active components & ICs + Ch. 9–11 | Transistors, 555, logic and output devices. | Not started | REQ-CMP, REQ-FAIL, REQ-LES | 7a, 7a2 | — |
| 7c | Logic ICs + Ch. 12 | Gates, selectors, memory, counting and displays as real chips. | Not started | REQ-CMP, REQ-FAIL, REQ-LES | 7b | — |
| 8 | Microcontrollers (blocks) + Ch. 13–14 | Program a microcontroller with blocks to drive real circuits. | Not started | REQ-MCU, REQ-LES | 7c | — |
| 9 | Polish & hardening | Fast, accessible, delightful, audited on desktop and phone. | Not started | REQ-UX, REQ-A11Y, REQ-PERF, REQ-MOB (final pass) | 8 | — |

**Entry criteria for every phase after Phase 0:** the previous phase is marked Complete and approved by the product owner.

**Every phase follows the gate workflow:** requirements → *approval* → design → *approval* → tasks (summary, then proceed) → implement test-first → exit review with demo → *approval*.

**Cross-cutting rules for every phase from 1 on:**
- **Mobile is built in, not bolted on.** Every UI a phase adds must work by touch on a phone in portrait. Every E2E spec runs in a desktop project and a mobile-touch project (GAC-6).
- **Components are part folders.** Every component a phase adds follows the part-folder format from Phase 2 (ADR-006).

---

## Phase details

### Phase 0 — Foundation & specs
- **Goal:** Shared understanding of what we're building and how, plus an empty but fully wired project.
- **Status:** Complete (approved 2026-12-14)
- **Deliverables:**
  - `specs/product.md` — vision, users, scope, non-goals, glossary, global acceptance criteria
  - `specs/roadmap.md` — this file
  - `specs/architecture.md` — modules, boundaries, core data models
  - `specs/decisions/ADR-001…008` — rendering, worker, numerical methods, state & undo, UI framework, part folders, microcontroller runtime, mobile & touch
  - `specs/templates/` — requirements, design, tasks and ADR templates
  - *(after approval)* Repo scaffold: Vite + TS app shell, Vitest, Playwright with desktop and mobile-touch projects, ESLint + Prettier, `npm run check`, `npm test`, `npm run e2e`, module-boundary lint rules, traceability script
- **Entry criteria:** None.
- **Exit criteria:**
  - Product spec, roadmap and architecture approved; ADRs accepted.
  - `npm run dev` serves an empty app shell.
  - `npm run check` passes; `npm test` and `npm run e2e` (both Playwright projects) run and pass placeholder tests.
  - Importing a UI module from `src/sim/` fails lint.
- **Areas:** REQ-NFR
- **Note:** product.md and architecture.md serve as Phase 0's design. A short [requirements.md](phase-0-foundation/requirements.md) gives the scaffold's checks REQ-NFR IDs so they are traceable like every other phase; tasks are in [tasks.md](phase-0-foundation/tasks.md).

### Phase 1 — Breadboard model & rendering
- **Goal:** A correct, navigable breadboard on phone, tablet and desktop.
- **Scope:** Board geometry and hole addressing; connectivity model (strips, rails, split-rail option); SVG rendering; responsive app shell (phone portrait, tablet, desktop layouts); zoom and pan by wheel, trackpad, pinch and two-finger drag; highlighting all connected holes on hover (mouse) or press-and-hold (touch).
- **Entry criteria:** Phase 0 Complete.
- **Exit criteria:** Connectivity fully unit-tested (every hole's board net verified, split and unsplit rails); highlighting verified in E2E on desktop and mobile-touch; pinch zoom verified on mobile-touch; `npm run check` green.
- **Areas:** REQ-BB, REQ-MOB · **Depends on:** 0

### Phase 2 — Simulation engine core (DC)
- **Goal:** An accurate, crash-proof DC engine, usable headless, with the part-folder format in place.
- **Scope:** Part-folder format and registries (ADR-006); netlist builder (board nets + wires + pins → nodes); MNA assembly and dense LU solver; Newton–Raphson with limiting, damping, gmin/source-stepping fallbacks; part folders for wire, battery (with internal resistance), resistor, diode, LED, switch/pushbutton; handling of opens, shorts, floating nodes and singular matrices; Web Worker host and message protocol.
- **Entry criteria:** Phase 1 Complete.
- **Exit criteria:** Reference circuits match hand calculation within 2% (GAC-1); a property-based fuzz test of random netlists produces no exception, NaN or hang (GAC-3); engine has no UI imports; a test-only fixture part added purely as a new folder is discovered and simulates correctly with no other file changed.
- **Areas:** REQ-SIM, REQ-CMP · **Depends on:** 0, 1

### Phase 3 — Interaction & instruments
- **Goal:** A player can build and measure a circuit by hand, with mouse or touch.
- **Status:** Complete (approved 2026-12-15)
- **Scope:** Parts bin (searchable, categorized, info on hover or long-press; bottom sheet on phones); placement with snapping and visible leg insertion; touch placement with an offset ghost and magnifier; leg-by-leg placement of two-leg parts; rotation of multi-leg parts; flipping polarized parts; wiring with colors and bendable paths; select/delete; undo/redo; run/stop and reset (step and speed moved to Phase 7a); multimeter (V, A, Ω, continuity) with touch-draggable probes; inspector; pushbutton pressable during sim; keyboard shortcuts.
- **Entry criteria:** Phase 2 Complete.
- **Exit criteria:** E2E test builds 9 V → 470 Ω → red LED from the parts bin, runs it, and reads the LED current on the multimeter within 2% of hand calculation, **in both the desktop and the mobile-touch project**; undo/redo restores every edit.
- **Areas:** REQ-INT, REQ-INS, REQ-MOB · **Depends on:** 1, 2

### Phase 4 — Failure system
- **Goal:** Realistic, explained, recoverable failures.
- **Scope:** Ratings on all Phase 2 parts, shown in the inspector beside each live value (e.g. "14.9 mA of 20 mA max", amber near the limit, red past it); thermal accumulation model; damage states and their electrical effect (e.g. failed-open); failure visuals and sounds; "What happened?" cards with real numbers; replace component; damage-off setting; battery short heating and drain; fuse (part and behavior).
- **Entry criteria:** Phase 3 Complete.
- **Exit criteria:** Each in-scope failure mode has a reproducing test; removing the resistor from 9 V → 470 Ω → LED burns the LED within 1 s sim time; a 470 Ω-limited LED runs 10 min sim time without failing.
- **Areas:** REQ-FAIL · **Depends on:** 2, 3

### Phase 4b — Interface clean-up
- **Goal:** Every screen follows one set of UI rules, on desktop and phone.
- **Scope:** Shared design tokens and components ([UI guidelines](ui-guidelines.md)); a token lint in `npm run check`; fixes for each finding of the 2026-12-15 UI audit (Settings, toolbar grouping, help, multimeter, part info, failure card, context menu, board framing, LED glow); screenshot review added to every exit review. No new features.
- **Entry criteria:** Phase 4 Complete.
- **Exit criteria:** The token lint passes; every audit finding is fixed or explicitly deferred by the product owner; each surface is shown at 1280 × 800 and 375 × 812 and passes the guidelines' checklist.
- **Areas:** REQ-UI · **Depends on:** 4

### Phase 5 — Lesson framework + Chapters 1–4
- **Goal:** Guided lessons checked by the simulation.
- **Status:** Complete (approved 2026-12-16)
- **Scope:** Lesson data schema and its documentation; lesson loader and validator; objective evaluator (state, range, temporal objectives); three-tier hints and ghost overlay; contextual mistake detection (LED backwards, both legs in one strip, wrong rail, part not straddling the channel, ammeter in parallel); progress and stars; completion screen with "Why this works"; Chapters 1–4. Amendment 1: guided step-by-step lessons with board markers, exploration steps and board figures, and a Chapter 1 written for complete beginners (8 lessons, 19 in all).
- **Entry criteria:** Phase 4b Complete.
- **Exit criteria:** Each lesson is solved by ≥ 2 distinct layout fixtures in automated tests (GAC-4); each hint tier and each mistake detector has a test; one lesson is played end-to-end in E2E on desktop and mobile-touch.
- **Areas:** REQ-LES · **Depends on:** 3, 4

### Phase 5b — Tidy boards: overlap and wires
- **Goal:** However crowded a build gets, the player can always see where every leg and wire goes in, reach every part and wire, and keep wires neat.
- **Status:** Complete (approved 2026-12-16): T1–T16 done; all 11 requirements covered ([requirements](phase-5b-layout/requirements.md) and [design](phase-5b-layout/design.md) approved 2026-12-16)
- **Scope:**
  - **Leg ends always visible:** every part's bodies are drawn first and every leg end and wire end above them, so no body hides which hole something is in.
  - **The focused item on top:** the selected, hovered or dragged part or wire draws above the rest, and whatever it overlaps fades.
  - **Reaching what's underneath:** a tap or click acts on the top item; a second tap on the same spot (or a long-press menu on touch) picks the item beneath.
  - **Bodies lean into free space:** parts drawn to one side of their legs (an LED's dome, a capacitor) choose the side with more empty holes when placed, and keep it when flipped; the player can drag a handle on the body to bend the legs and put it anywhere they reach. The player can still move a battery body where they like (Phase 5 demo fix).
  - **Neat wires:** wires take the most direct path, straight when nothing is in the way and bending just past part bodies and occupied holes otherwise; a short wire between neighbouring holes stays a short straight jumper. Dragging a wire's middle still adds a bend by hand.
  - **Tidy:** one action re-routes every wire (undoable).
  - **Crossings:** where wires cross, the upper one has a gap or outline so the two read as separate.
  - **Wire colors:** new wires take a sensible color from their ends (red from +, black from −); the player can still choose.
  - **Lessons:** starting circuits and ghosts follow the same rules, and a content test keeps them free of overlap.
  - **Board labels stay readable:** row numbers and column letters draw above wires and bodies (Phase 5 demo).
  - **Probes don't hide what they measure:** a probe's handle leans toward free space (Phase 5 demo).
- **Entry criteria:** Phase 5 Complete.
- **Exit criteria:**
  - In a property test over generated builds, no leg end or wire end is covered by any part body.
  - In every lesson's starting circuit and ghost, no two part bodies overlap.
  - Auto-routed wires never cross a part body or an occupied hole, across a set of generated layouts.
  - Tidy is one undo step and changes no connection (the netlist is identical before and after).
  - Selecting the item underneath works by mouse and by touch, in E2E on desktop and mobile-touch.
  - A 20-part, 30-wire reference build is shown at 1280 × 800 and 375 × 812 and passes the guidelines' checklist.
- **Areas:** REQ-LAY (new) · **Depends on:** 5
- **Open questions for the requirements step:** route new wires automatically, or keep hand-drawn wires and offer Tidy; whether leaning bodies may also move off the board (like the battery); how far wire routing may detour before it gives up and draws straight.

### Phase 6 — Sandbox
- **Goal:** Free building that's easy to keep and share.
- **Scope:** Sandbox mode with all parts; named saves (localStorage); JSON export/import; URL sharing for small circuits; versioned save format and migrations; multi-select (including touch lasso/tap-to-add); copy/paste; repair all; damage toggle exposed in sandbox. The save format records which board each part, leg and wire end sits on (always board 1 for now), so multiple boards can be added later without breaking saves or needing a migration.
- **Entry criteria:** Phase 5b Complete.
- **Exit criteria:** Property-based test: save → load round-trips any generated circuit exactly; URL share round-trips; import rejects malformed files without crashing.
- **Areas:** REQ-SBX, REQ-SAVE · **Depends on:** 3, 4, 5b

### Phase 6b — Inspect a selection
- **Goal:** When several parts are selected, the player can see and compare all their readings at once, and find the part nearest its limit.
- **Status:** Complete (approved 2026-12-16)
- **Scope:** With two or more parts selected, the inspector (side panel on wide screens, bottom sheet on phones) shows a table with one row per part: label, name and value, and while running its current, power and how close it is to its limit, with heat. Rows sort by board order or by nearest limit. A row opens that part's own card, with a way back to the group; pointing at a row highlights its part on the board. Selected wires are summed up in one line. Works in the Sandbox and in lessons, wherever multi-select does.
- **Entry criteria:** Phase 6 Complete.
- **Exit criteria:**
  - E2E: select the 9 V → 470 Ω → LED circuit, run it, and read the LED's and resistor's currents from the table within 2% of hand calculation, on desktop and mobile-touch.
  - Sorting by nearest limit puts an overloaded part first, in a unit test over generated selections.
  - Row → part card → back restores the same selection, by mouse, keyboard and touch.
  - A 20-part selection is shown at 1280 × 800 and 375 × 812 and passes the guidelines' checklist.
- **Areas:** REQ-INS · **Depends on:** 6
- **Open questions for the requirements step:** pinned part cards (watch one part while selecting others); which wires to list; a cap on rows for very large selections.

### Phase 7a — Transient analysis, passives & sensors
- **Goal:** Time-domain behavior with capacitors, sensors and the oscilloscope.
- **Status:** Complete, approved 2026-12-18 ([requirements](phase-7a-transient/requirements.md) and [design](phase-7a-transient/design.md) approved 2026-12-16; [tasks](phase-7a-transient/tasks.md))
- **Scope:** Transient integration (trapezoidal with backward-Euler start-up); capacitors (ceramic, electrolytic) and their failure modes; potentiometer; LDR and thermistor with sliders; Zener diode; bench supply (voltage and current limit) and USB 5 V; oscilloscope with trigger and readouts (including frequency); Pause, Step and sim-speed controls (moved from Phase 3); pinned part cards (from Phase 6b); slider inputs on part cards. Chapters 5–8 moved to Phase 7a2; the inductor stays in the backlog.
- **Entry criteria:** Phase 6b Complete.
- **Exit criteria:** RC time constant within 5% of theory (GAC-2); electrolytic reverse-polarity and overvoltage failures reproduced by tests; an RC charging curve captured on the scope in E2E on desktop and mobile-touch; each new surface shown at 1280 × 800 and 375 × 812 against the guidelines' checklist.
- **Areas:** REQ-SIM, REQ-CMP, REQ-INS, REQ-FAIL, REQ-UI · **Depends on:** 5, 6, 6b

### Phase 7a2 — Chapters 5–8
- **Goal:** Lessons on voltage dividers, sensors, diodes and capacitors, using the Phase 7a parts and instruments.
- **Status:** Not started ([requirements](phase-7a2-lessons/requirements.md) approved 2026-12-16 with Phase 7a; design starts when 7a is Complete)
- **Scope:** Objectives over time (`after-event`, `scope-capture`, slider cases in `conditional`); five new mistake detectors; 16 lessons in Chapters 5–8, including the diode AND gate (7.4); E2E play of lessons 5.4 and 8.3.
- **Entry criteria:** Phase 7a Complete.
- **Exit criteria:** Chapters 5–8 pass their multi-solution tests (GAC-4), including timed objectives at 1× and 10×; lessons 5.4 and 8.3 play through in E2E on desktop and mobile-touch.
- **Areas:** REQ-LES · **Depends on:** 7a

### Phase 7b — Active components & ICs + Chapters 9–11
- **Goal:** Transistors, timers, logic and output devices.
- **Scope:** NPN, PNP, N-MOSFET and their failure modes (overcurrent, missing base resistor, missing flyback diode); motor; buzzer (audio); 7-segment display; RGB LED; 555 timer; 74HC00; IC over-voltage failure; Chapters 9–11 (transistors, 555, logic gates). Chapter 9 gains a lesson building a NOT gate from one transistor; Chapter 11 opens by building a NAND gate from basic parts in three steps — from two switches, then from two NPN transistors, then the same logic in the 74HC00. `frequency` lesson objectives (moved from Phase 7a).
- **Entry criteria:** Phase 7a2 Complete.
- **Exit criteria:** 555 astable frequency within 5% of theory (GAC-2); each new failure mode has a reproducing test; Chapters 9–11 pass their multi-solution tests.
- **Areas:** REQ-CMP, REQ-FAIL, REQ-LES · **Depends on:** 7a, 7a2

### Phase 7c — Logic ICs + Chapter 12
- **Goal:** Players build real digital circuits from logic chips: gates, selectors, memory, counters and displays.
- **Scope:**
  - **Gates:** 74HC04 (6× NOT), 74HC08 (4× AND), 74HC32 (4× OR), 74HC86 (4× XOR). (74HC00 stays in Phase 7b with Chapter 11.)
  - **Data selection:** 74HC157 (4× 2-to-1 mux), 74HC151 (8-to-1 mux), 74HC138 (3-to-8 decoder/demux), 74HC4051 (8-channel analog mux, modeled as switches with realistic on-resistance).
  - **Memory and counting:** 74HC74 (2× D flip-flop), CD4017 (decade counter with 10 outputs), 74HC595 (8-bit shift register with output latch).
  - **Display:** CD4511 (BCD to 7-segment decoder/driver).
  - Each chip is one part folder (ADR-006), reusing the IC electrical model, supply-pin behavior and over-voltage failure from Phase 7b. Inputs follow the 74HC/CD4000 thresholds; outputs have realistic drive strength; unconnected (floating) inputs behave unpredictably, as on a real chip.
  - **Chapter 12 — Digital building blocks:** check the gates against the NAND-built versions from Ch. 11; a half adder from XOR + AND; selecting an input with a mux; lighting 1 of 8 LEDs with the 138; a push-on/push-off button with a flip-flop; a 555 + CD4017 LED chaser; a 0–9 counter shown on a 7-segment display with the CD4511.
- **Entry criteria:** Phase 7b Complete.
- **Exit criteria:**
  - Every chip's logic function is tested against its datasheet truth table for all input combinations (gates, mux, decoder, 4511) or input sequences (flip-flop, counter, shift register).
  - Clocked chips change state only on the correct clock edge, verified in transient tests.
  - 74HC4051 on-resistance and pass-through voltage within 5% of the modeled datasheet value.
  - Each chip's over-voltage failure has a reproducing test, as do any new failure modes the requirements add.
  - A 555 + CD4017 LED chaser runs in E2E on desktop and mobile-touch.
  - A reference board with 10 logic chips simulates in real time on desktop. (Phone budgets are checked in Phase 9.)
  - Chapter 12 passes its multi-solution tests.
- **Areas:** REQ-CMP, REQ-FAIL, REQ-LES · **Depends on:** 7b
- **Open questions for the requirements step:** behavioral pin models vs. gate-level models for the counter and shift register; whether a logic probe or clock source is needed for the lessons (currently in the backlog).

### Phase 8 — Microcontrollers (blocks) + Chapters 13–14
- **Goal:** Players program a microcontroller with blocks and it drives the same realistic circuits.
- **Scope:** Generic Uno-like dev board as a part folder (GPIO, PWM, analog inputs, 5 V/3.3 V/GND pins, onboard LED); mixed-signal co-simulation (ADR-007); GPIO electrical models (output drive resistance, input thresholds, pull-ups, ADC); pin and chip ratings and failures; block editor (touch-friendly, full-screen sheet on phones) with a generated code view; block → program compiler and an interpreter that runs in simulated time with an instruction budget; serial monitor; programs saved with the circuit; Chapter 13 (microcontrollers) and Chapter 14 (capstone challenges).
- **Entry criteria:** Phase 7c Complete.
- **Exit criteria:**
  - A blink program at 1 Hz blinks within 5% of 1 Hz in sim time.
  - A PWM-faded LED's average current matches duty × full current within 5%.
  - A button read by an input pin with pull-up changes program behavior within one loop iteration.
  - An infinite loop with no wait does not freeze the UI (E2E) and the board reports it as running.
  - Programs round-trip through save/load exactly.
  - Building and running a blink program works in E2E on desktop and mobile-touch.
  - Chapters 13–14 pass multi-solution tests.
- **Areas:** REQ-MCU, REQ-LES · **Depends on:** 7c

### Phase 9 — Polish & hardening
- **Goal:** Fast, accessible, delightful, audited.
- **Scope:** Glow, spin, current-flow animation, heat overlay; sound with mute; accessibility (color-blind wires, text resistor values, keyboard operability); final phone/tablet pass (safe areas, orientation changes, on-screen keyboard); performance (60 fps desktop with 100+ parts, ≥ 30 fps floor on a mid-range phone); cross-browser checks (Chrome, Firefox, Safari, iOS Safari, Android Chrome); final spec audit.
- **Entry criteria:** Phase 8 Complete.
- **Exit criteria:** Traceability green for every Must requirement in every phase; performance budgets met on the reference benchmark circuit on desktop and phone; deferred items documented in the backlog.
- **Areas:** REQ-UX, REQ-A11Y, REQ-PERF, REQ-MOB · **Depends on:** 8

---

## Deferred / Backlog

Items intentionally outside the current plan. Moving one into a phase is a roadmap change.

| Item | Source | Notes |
|---|---|---|
| Phase 5 demo leftovers | Phase 5 exit review | The completion card covers the meter reading; a lesson's framing with the bin open can show unpowered rails; Restart doesn't turn a sideways board upright; leaving a finished lesson while running asks "Leave?"; lesson wording (2.2's fuse, "drops / sees 2 V", the 4.x hints' "input row" and "output row"). |
| **Arduino-style C++ programming** | Product owner (future) | Two routes, decided by an ADR when scheduled: (a) an in-browser compiler for an Arduino-like subset of C++ that targets the same program format as blocks — no backend, smaller scope; (b) true AVR chip emulation running real compiled code — most authentic, but compiling C++ in the browser means a very large WebAssembly toolchain, and the no-backend rule rules out server compiling. ADR-007 keeps the runtime interface open for either. |
| More microcontroller boards (e.g. Pico-like, ESP-like) | Product owner | Each is a part folder plus pin map; may need 3.3 V logic lessons. |
| Servo motor, tone/speaker blocks | Phase 8 candidates | Decide in Phase 8 requirements. |
| Installable PWA / offline mode | Mobile support | Cheap to add once the app is stable. |
| Op-amp | Product spec (stretch) | Could fit Phase 7b if time allows. |
| Inductor | Product spec (optional) | Was *Could* in Phase 7a; kept in the backlog (Phase 7a requirements, open question 6). No Chapter 5–8 lesson needs it. |
| Auto-generated schematic view | Sandbox stretch | Needs a layout algorithm. |
| Wire current animation | Architecture | Wires are ideal (merged nodes), so per-wire current needs extra work. See architecture §8. |
| Lesson editor UI | Non-goal for now | Lessons are authored as data files. |
| Localization | Non-goal for now | Keep strings centralizable. |
| Resistor tolerance (±5%) realism setting | Phase 2 design | Values are exact so readings match hand calculations. |
| **Logic set A — More gates and buffers** | Product owner (logic roadmap) | 74HC02 (NOR), 74HC10 (3-input NAND), 74HC11 (3-input AND), 74HC14 (Schmitt-trigger inverters: debouncing, simple oscillators), 74HC125 (tri-state buffers, shared-bus idea), 74HC245 (8-bit bus transceiver). |
| **Logic set B — Arithmetic and comparison** | Product owner (logic roadmap) | 74HC283 (4-bit adder), 74HC85 (4-bit comparator), a 181-style ALU (CMOS versions are rare, so likely a generic, unbranded ALU part). |
| **Logic set C — More flip-flops and latches** | Product owner (logic roadmap) | 74HC73 / 74HC107 / 74HC109 (JK flip-flops), 74HC75 (transparent latches), 74HC273 / 74HC373 / 74HC374 (8-bit registers and latches). |
| **Logic set D — More counters** | Product owner (logic roadmap) | 74HC161 / 74HC163 (synchronous, loadable 4-bit), 74HC193 (up/down), 74HC390 (dual decade), CD4040 (12-stage ripple), CD4060 (counter with built-in oscillator), CD4026 (counter with 7-segment driver). |
| **Logic set E — More shift registers** | Product owner (logic roadmap) | 74HC165 (parallel in, serial out: read 8 buttons), 74HC164, CD4021. |
| **Logic set F — Encoders and decoders** | Product owner (logic roadmap) | 74HC148 (priority encoder, keypads), 74HC139 (dual 2-to-4), 74HC154 (4-to-16, 24 pins). |
| **Logic set G — Timing chips** | Product owner (logic roadmap) | 556 (dual 555), 74HC123 (one-shot), CD4047 (oscillator / one-shot). |
| **Logic set H — Interface and analog-to-digital** | Product owner (logic roadmap) | CD4066 (analog switches), 74HC4053 (3× 2-channel analog switch), ULN2003 (Darlington driver for motors and relays), LM393 (comparator), optocoupler, R-2R resistor-ladder DAC, a simple ADC chip. |
| **Logic set I — Logic families** | Product owner (logic roadmap) | 74LS (TTL) and CD4000 (CMOS) versions beside 74HC: different supply ranges, thresholds and drive, so mixing families or 3.3 V and 5 V logic fails realistically. Plays to the analog engine's strength. |
| **Logic set J — Breadboard computer** | Product owner (logic roadmap) | Small SRAM (e.g. 62256) and EEPROM (e.g. 28C16) chips; with sets B, C, D and F, lets players build a simple 8-bit computer. Needs 24–28-pin chips, several boards and faster digital simulation (see next row). |
| **Fast digital simulation** | Logic roadmap | Large logic builds (sets C, D, J) may be too slow if every chip is solved at analog level, especially on phones. Needs an ADR on mixed simulation (event-driven digital core whose pins stay real electrical parts) before those sets are scheduled. |
| **Logic tools** | Logic roadmap | Logic probe (high / low / pulsing), clock / pulse generator, multi-channel logic analyzer, and a debounced-button option to teach switch bounce. Some may be pulled into Phase 7c if its lessons need them. |
| Phase 6b demo leftovers | Phase 6b exit review | A group spanning the whole board leaves the inspector panel nowhere to move aside (it covers part of the group at 1280 px); on phones the Selection toolbar can sit over the Running pill when the group fills the board; "What happened?" cards cover the inspector sheet on phones; the failure card says "1 times its 20 mA limit" for 1.05×; an idle part keeps an empty heat bar (row and card alike). |
| Group rotate/flip, system-clipboard copy, "Open in Sandbox" from a lesson | Phase 6 requirements (open questions 5, 7, 9) | Small additions on top of Phase 6 multi-select, clipboard and saves. |
| **Multiple breadboards and board sizes** | Product owner | Add a second or third board; half-size and mini boards; snap boards side by side; wires between boards; link power rails across boards; pan a larger workspace on a phone. Electrically simple (more board nets); the work is the interface and saves. Schedule before logic set J, or earlier if the Phase 8 capstone needs it. Relies on the board-aware save format from Phase 6. |

## Changelog

| Date | Change | Reason | Approved |
|---|---|---|---|
| 2026-12-14 | Roadmap created from the initial phased plan. Phase 0 set to *Spec in review*. Exit criteria made measurable. Fuse moved into Phase 4; bench supply and USB 5 V placed in Phase 7. Phase 7 split proposed but **not applied**. | Phase 0 | Approved 2026-12-14 |
| 2026-12-14 | **Mobile:** full phone support made a cross-cutting rule from Phase 1; Phases 1, 3 gain touch scope; all E2E runs on a mobile-touch project too. **Components:** part-folder format added to Phase 2 with a fixture-part exit check. **Microcontrollers:** new Phase 8 (block-programmed Uno-like board, Ch. 12 microcontrollers, Ch. 13 capstone moved here); Polish renumbered to Phase 9; Phase 7 now covers Ch. 5–11. Arduino-style C++ added to the backlog. | Product owner request | Approved 2026-12-14 |
| 2026-12-14 | Phase 0 specs approved; status → *In progress*. Added a short Phase 0 `requirements.md` (REQ-NFR-001…006) so scaffold checks are traceable. Phase 7 split still not applied (awaiting a decision). | Approval; traceability | N/A — no scope or order change |
| 2026-12-14 | Phase 0 → *In exit review*: scaffold built; check, unit, E2E (desktop + mobile-touch) and trace all pass. Spec fix: visual registry lives in `render/`, not `catalog/` (architecture.md, ADR-006). | Phase 0 exit | Approved 2026-12-14 |
| 2026-12-14 | Phase 0 → *Complete*. Phase 7 split into **7a** (transient, passives, sensors, supplies, scope; Ch. 5–8) and **7b** (transistors, MOSFET, motor, buzzer, 7-segment, RGB LED, 555, logic; Ch. 9–11); Phase 8 now depends on 7b. Phase 1 → *Spec in review*. | Product owner decisions | Approved 2026-12-14 |
| 2026-12-14 | Phase 1 → *In exit review*. Scope unchanged apart from the approved adaptive-controls amendment (REQ-BB-017…019). | Phase 1 exit | Approved 2026-12-14 |
| 2026-12-14 | Phase 1 → *Complete*. Phase 2 → *Spec in review*. | Product owner approval | Approved 2026-12-14 |
| 2026-12-14 | Phase 2 → *Exit review*. Scope unchanged; REQ-CMP-005 count corrected (73 → 61, same 10 Ω–1 MΩ range). | Phase 2 exit | Approved 2026-12-14 |
| 2026-12-14 | Phase 2 → *Complete*. Phase 3 → *Spec in review*. | Product owner approval | Approved 2026-12-14 |
| 2026-12-14 | Step and speed controls moved from Phase 3 to Phase 7a (DC has no time to step). Multi-select and copy/paste confirmed in Phase 6, not Phase 3. Phase 3 → *Design in review*. | Phase 3 requirements approval | Approved 2026-12-14 |
| 2026-12-15 | Phase 3 → *Exit review*. Scope unchanged. | Phase 3 exit | Approved 2026-12-15 |
| 2026-12-15 | Phase 3 scope: leg-by-leg placement for two-leg parts, rotation limited to multi-leg parts, and a Flip action for polarized parts (REQ-INT-004, 009, 020). Compact parts bin (REQ-INT-001, 003). | Product owner requests during the exit demo | Approved 2026-12-15 |
| 2026-12-15 | Phase 4 scope: the inspector shows each part's limits beside its live values (current for LEDs and diodes, power for resistors, reverse voltage where it applies). | Product owner, Phase 3 exit demo | Approved 2026-12-15 |
| 2026-12-15 | Phase 3 → *Complete*, after the exit demo (fixes during the demo: inspector placement, meter resolution, P key for buttons and switches, solver dead-end ties). | Product owner approval | Approved 2026-12-15 |
| 2026-12-15 | Phase 4 → *Spec in review*. Scope unchanged. | Phase 4 start | Approved 2026-12-15 |
| 2026-12-15 | Phase 4 requirements approved (open questions 1–8 as proposed). Phase 4 → *Design in review*. | Phase 4 requirements approval | Approved 2026-12-15 |
| 2026-12-15 | Phase 4 design approved, ADR-010 accepted. Phase 4 → *In progress*. | Phase 4 design approval | Approved 2026-12-15 |
| 2026-12-15 | Phase 4 → *In exit review*. Scope unchanged. Spec fixes during build: 5 V LED reverse breakdown changes R8 and REQ-CMP-007 (approved); Settings button shown at every width. | Phase 4 exit | Approved 2026-12-15 |
| 2026-12-15 | Phase 4 → *Complete*, after the exit demo (fixes during the demo: compact inspector with tiles, Replace stops the simulation, damage shown as status, turning damage back on fails still-overloaded parts). | Product owner approval | Approved 2026-12-15 |
| 2026-12-15 | New Phase 4b — Interface clean-up, between 4 and 5, from a UI audit; Phase 5 now depends on 4b. UI guidelines and ADR-011 proposed. | Product owner request | Approved 2026-12-15 |
| 2026-12-15 | Phase 4b requirements, UI guidelines and ADR-011 approved as proposed. Phase 4b → *Design in review*. | Product owner | Approved 2026-12-15 |
| 2026-12-15 | Phase 4b design approved. Phase 4b → *In progress*. | Product owner | Approved 2026-12-15 |
| 2026-12-15 | Phase 4b → *Exit review*: tasks T1–T11 done; check, 788 unit, 137 E2E, trace and sim:demo pass. | Implementation | Approved 2026-12-15 |
| 2026-12-15 | Phase 4b → *Complete*; exit review approved. Phase 5 may start. | Product owner | Approved 2026-12-15 |
| 2026-12-15 | Phase 5 → *Spec in review*. Scope unchanged (frequency objectives stay with Phase 7a; "Free build" keeps today's workbench until Phase 6). | Phase 5 start | Approved 2026-12-15 |
| 2026-12-15 | Phase 5 requirements approved (open questions 1–8 as proposed). Phase 5 → *Design in review*. | Phase 5 requirements approval | Approved 2026-12-15 |
| 2026-12-15 | Phase 5 design approved, ADR-012 accepted. Phase 5 → *In progress*. | Product owner | Approved 2026-12-15 |
| 2026-12-15 | Phase 5 → *In exit review*. 15 lessons (the approved table had 15 rows, not 14). | Implementation complete | Superseded by the next row |
| 2026-12-15 | Phase 5 scope extended (amendment 1): guided steps, board markers, exploration steps, board figures, learning-by-breaking, and a new 8-lesson Chapter 1 for complete beginners. Phase 5 → *Spec in review*; one exit review at the end. | Product owner, at the exit demo: lesson 1.1 didn't explain the breadboard or how the app works | Approved 2026-12-15 |
| 2026-12-15 | Amendment 1 requirements approved (open questions 9–15 as proposed). Phase 5 → *Design in review*. | Product owner | Approved 2026-12-15 |
| 2026-12-15 | Amendment 1 design and ADR-013 approved. Phase 5 → *In progress*. | Product owner | Approved 2026-12-15 |
| 2026-12-15 | Phase 5 → *In exit review*: amendment 1 built (T14–T21). Chapter 1 is eight beginner lessons; 2.1 and 2.2 are guided steps. Check, unit, E2E (desktop + mobile-touch) and trace pass. | Phase 5 exit (amendment 1) | Awaiting approval |
| 2026-12-15 | New Phase 7c, Logic ICs + Chapter 12 (74HC04, 08, 32, 86, 157, 151, 138, 4051, 74, 595, CD4017, CD4511), between 7b and 8. Phase 8 now depends on 7c; microcontrollers become Ch. 13 and the capstone Ch. 14. Logic sets A–J, fast digital simulation and logic tools added to the backlog. | Product owner request | Approved 2026-12-15 |
| 2026-12-15 | Gates built from basic parts — Ch. 7 diode AND gate (Phase 7a), Ch. 9 one-transistor NOT gate (Phase 7b), Ch. 11 opener building a NAND from switches, then from two transistors, then the 74HC00 (Phase 7b). No new parts; Chapter 4 and Phase 5 unchanged. Lesson requirements are written when 7a and 7b start. | Product owner: show how a gate is built before using the chip | Approved 2026-12-15 |
| 2026-12-15 | New Phase 5b — Tidy boards: overlap and wires, between 5 and 6 (leg ends always visible, focused item on top, reaching items underneath, bodies leaning into free space, routed wires, Tidy, crossings). Phase 6 now depends on 5b. | Product owner, Phase 5 exit demo: lesson 1.3's LED overlapped its resistor, and crowded builds will make a mess of the board | Approved 2026-12-15 |
| 2026-12-15 | Phase 6 save format records each item's board (board 1 for now). Backlog gains "Multiple breadboards and board sizes", scheduled before logic set J or when the Phase 8 capstone needs it. | Product owner: plan for builds that outgrow one board | Approved 2026-12-15 |
| 2026-12-16 | Phase 5 → *Complete*. The exit-review demo played every lesson by hand on desktop; fixes found there went through specs and tests first (bin icons, meter card placement, readable rail-hole names, slide-switch A/B letters, latching pushbuttons for two-button lessons, lesson text). Noted, not fixed: the completion card covers the meter reading; 2.2's recap mentions a fuse without explaining it; the red probe body can cover an LED; "drops / sees 2 V" is unexplained (2.3, 3.2, 3.3); 3.3 with the bin open frames unpowered rails; leaving a finished lesson while running asks "Leave?"; Restart doesn't turn a sideways board upright; 4.x hints say "input row" and "output row"; a second finger can't hold a second button. | Phase 5 exit review | Product owner |
| 2026-12-16 | Phase 5b → *Spec in review*: requirements drafted (REQ-LAY-001…011). | Phase 5b start | — |
| 2026-12-16 | Phase 5b requirements approved. Scope gains readable board labels and probes that don't hide parts (from the Phase 5 demo); the other Phase 5 demo leftovers go to the backlog. | Phase 5b requirements review | Product owner, 2026-12-16 |
| 2026-12-16 | Phase 5b → *Design in review*: design and ADR-014 (layer stack, `bodyRects`, A* routing) drafted. | Phase 5b requirements approved | — |
| 2026-12-16 | Phase 5b design and ADR-014 approved; → *In progress*. | Phase 5b design review | Product owner, 2026-12-16 |
| 2026-12-16 | Phase 5b → *Exit review*: T1–T12 implemented and tested (check, 1207 unit, 200 E2E, trace 160/160). | Phase 5b tasks done | — |
| 2026-12-16 | Phase 5b scope: routed wires take the most direct path (any angle, bending just past bodies) instead of row-and-column runs with right-angle bends. | Product owner, Phase 5b exit demo: right-angle routes covered lines of free holes | Approved 2026-12-16 |
| 2026-12-16 | Phase 5b scope: a part's one-sided body (LED dome) can be bent anywhere its legs reach with a handle, replacing a two-way side switch. | Product owner, Phase 5b exit demo | Approved 2026-12-16 |
| 2026-12-16 | Phase 5b → *Complete*: exit review approved (check, 1223 unit, 202 E2E, trace 160/160). | Phase 5b exit review | Product owner, 2026-12-16 |
| 2026-12-16 | CI added: a GitHub Actions workflow (`.github/workflows/ci.yml`) runs `npm run check`, unit tests, the trace and the E2E specs (desktop and mobile-touch) on every pull request and push to `main`. The specs already treated CI as a gate (lesson schema, perf skips), but no phase had set it up. | Product owner, after PR #1 opened with no checks | Approved 2026-12-16 |
| 2026-12-16 | Phase 6 → *Spec in review*: requirements drafted (REQ-SBX-001…003, REQ-INT-021…023, REQ-SAVE-001…009). Scope unchanged; open question 1 proposes fixing "all unlocked parts" to "all parts" to match product §4.1. | Phase 6 start | — |
| 2026-12-16 | Phase 6 requirements: share links use a compact encoding so about 100 parts and 100 routed wires fit in 2,000 characters (REQ-SAVE-008, 009). Within the roadmap's "URL sharing for small circuits"; no scope change. | Product owner | Product owner, 2026-12-16 |
| 2026-12-16 | Phase 6 requirements approved (open questions 1–9 as proposed). Scope wording: "all unlocked parts" → "all parts" (product §4.1). Rotate/flip a multi-selection, system-clipboard copy and "Open in Sandbox" from a lesson go to the backlog. Phase 6 → *Design in review*. | Phase 6 requirements approval | Product owner, 2026-12-16 |
| 2026-12-16 | Phase 6 requirements: share links store every wire's bends (rounded to 1/16 hole) rather than re-routing on opening; target 100 parts and 100 wires with up to one bend each (REQ-SAVE-008, 009). No scope change. | Design found re-routing can't reproduce a route | Product owner, 2026-12-16 |
| 2026-12-16 | Phase 6 design and ADR-015 (save file and share link formats) drafted; UI guidelines gain proposed Text field, Toast, Selection bar and Selection area, and a damage-toggle exception. Design open questions 1–4 would reword REQ-SBX-002, REQ-INT-021 and 023. | Phase 6 requirements approved | — |
| 2026-12-16 | Phase 6 design and ADR-015 approved (open questions 1–5 as proposed); UI guideline additions approved. Phase 6 → *In progress*. | Phase 6 design review | Product owner, 2026-12-16 |
| 2026-12-16 | Phase 6 → *Exit review*: T1–T14 and T16 done (check, 1326 unit, 228 E2E, trace 175/175). At the review the group's card and phone row became a floating Selection toolbar (REQ-INT-022 reworded). No scope change. | Phase 6 tasks done; product owner at the demo | Product owner, 2026-12-16 |
| 2026-12-16 | Phase 6 → *Complete*. | Exit review and demo | Approved 2026-12-16 |
| 2026-12-16 | New Phase 6b — Inspect a selection, between 6 and 7a; Phase 7a now also depends on 6b. Phase 6b → *Spec in review*: requirements drafted (REQ-INS-012…018). | Product owner: inspect several parts at once before the next phase | Phase added: product owner, 2026-12-16; requirements awaiting approval |
| 2026-12-16 | Phase 6b requirements approved (open questions 1–5 as proposed; pinned cards to be revisited in the Phase 7a requirements). Phase 6b → *Design in review*. | Phase 6b requirements approval | Product owner, 2026-12-16 |
| 2026-12-16 | Phase 6b design drafted (group view of the inspector, `ui/groupRows.ts`, `store/groupInspect.ts`); UI guidelines gain a proposed Reading table and touch **Inspect** on the Selection toolbar. No ADR. Design open question 3 would reword REQ-INS-012. | Phase 6b requirements approved | — |
| 2026-12-16 | Phase 6b design approved (open questions 1–4 as proposed; REQ-INS-012 reworded to any group); UI guideline additions approved. Phase 6b → *In progress*. | Phase 6b design review | Product owner, 2026-12-16 |
| 2026-12-16 | Phase 6b → *Exit review*: T1–T6 done (check, 1357 unit, 238 E2E, trace 182/182). REQ-INS-013's LED load is checked within 2% of 74% (the simulated LED shows 75%). No scope change. | Phase 6b tasks done | — |
| 2026-12-16 | Phase 6b exit demo: REQ-INS-016 gains a part outline on the board for the pointed-at row. No scope change. | Product owner at the exit demo | Product owner, 2026-12-16 |
| 2026-12-16 | Phase 6b → *Complete*. Demo leftovers (panel overlap on board-wide groups, phone toolbar over the Running pill, failure cards over the inspector sheet, "1 times" wording, empty heat bar on idle parts) go to the backlog. Phase 7a may start. | Exit review and demo | Approved 2026-12-16 |
| 2026-12-16 | Phase 7a → *Spec in review*: [requirements](phase-7a-transient/requirements.md) drafted (REQ-SIM-019…024, REQ-CMP-013…021, REQ-FAIL-020…023, REQ-INS-019…025, REQ-LES-026…029, REQ-UI-011). Open questions propose splitting the lessons into a Phase 7a2 and moving `frequency` objectives to 7b; neither applied yet. | Phase 7a start | Requirements awaiting approval |
| 2026-12-16 | Phase 7a requirements approved with open questions 1–9 as proposed. **Split:** Chapters 5–8 move to a new **Phase 7a2** (REQ-LES-026…029, [requirements](phase-7a2-lessons/requirements.md)), between 7a and 7b; 7b now depends on 7a2. `frequency` objectives move from 7a to 7b. The inductor stays in the backlog. 7a's exit criteria gain an E2E scope capture and the screenshot review. Phase 7a → *Design in review*. | Phase 7a requirements approval | Product owner, 2026-12-16 |
| 2026-12-16 | Phase 7a [design](phase-7a-transient/design.md) drafted, with [ADR-016](decisions/ADR-016-stateful-devices-and-stepping.md) and [ADR-017](decisions/ADR-017-oscilloscope-sampling.md) proposed. | Phase 7a design | Design awaiting approval |
| 2026-12-16 | Phase 7a design approved with open questions 1–5 as proposed; ADR-016 and ADR-017 accepted. Phase 7a → *In progress*. | Phase 7a design approval | Product owner, 2026-12-16 |
| 2026-12-16 | Phase 7a T11: REQ-SIM-024's 0.8 s bench missed at first (about 2.1 s). The product owner chose to tune the solver now rather than move it to Phase 9 (overriding design open question 4), so Phase 9 doesn't gather performance work. No scope change. | Phase 7a T11 bench | Product owner, 2026-12-16 |
| 2026-12-18 | Phase 7a → *Exit review*: T1–T16 done (check, 1787 unit, 266 E2E, trace: every Phase 7a Must and Should covered; REQ-CMP-021 declined; REQ-LES-026…029 in 7a2). The RC capture runs in E2E on desktop and mobile-touch. Header cut-offs changed with the product owner on 2026-12-16 and 2026-12-17 (Time menu absorbs; always fit; Shift + Instruments below 700). No scope change. | Phase 7a tasks done | — |
| 2026-12-18 | Phase 7a → *Complete*. At the exit review the product owner changed: the Time menu (one action row with icons, a Value select for the step size, a Speed slider); bin icons for every part, Fit with off-board parts, a Capacitors bin group; part cards (sheets sit on the selection bar, full names, the supply's current against its set limit, sliders send once a frame); the scope (screen first, a compact probe line, the board slides clear of every instrument card at its own size); pinned cards collapse to rows when the column is short, and the pin line shows the reading its percentage is of. RC capture: within 0.3% of theory at 1–3 τ. Final checks: check, 1863 unit, 300 E2E. | Exit review and demo | Approved 2026-12-18 |
