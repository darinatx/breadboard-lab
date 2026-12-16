# Breadboard Lab — Product Specification

**Status:** Approved 2026-12-14 (Phase 0)
**Owner:** Product owner (you) · **Author:** Claude
**Last updated:** 2026-12-15

## Changelog
| Date | Change | Reason |
|---|---|---|
| 2026-12-14 | Initial draft | Phase 0 |
| 2026-12-14 | Added microcontrollers (block-based now, Arduino-style C++ later), developer-extensible component format, and full phone support. Removed the matching non-goals. New areas REQ-MCU and REQ-MOB, goals G6–G8, GAC-6. Curriculum gains a microcontroller chapter before the capstone. | Product owner request |
| 2026-12-14 | §8 open questions resolved as decisions D1–D6 (all proposed defaults). | Product owner decision |
| 2026-12-15 | Logic ICs added to the catalog for a new Phase 7c; new Chapter 12 "Digital building blocks"; microcontrollers move to Ch. 13 and the capstone to Ch. 14; G2 now 14 chapters. See roadmap changelog. | Product owner request (approved 2026-12-15) |
| 2026-12-15 | Gates built from basic parts in §4.3 — Ch. 7 diode AND gate, Ch. 9 one-transistor NOT gate, Ch. 11 opener building a NAND from switches, then two transistors, then the 74HC00. See roadmap changelog. | Product owner request (approved 2026-12-15) |

---

## 1. Vision

Breadboard Lab is a browser-based electronics simulator and learning game. Players place real-looking components on a virtual solderless breadboard, wire them up, and watch the circuit behave as it would on a real bench, including failing the way it would when built wrong.

**The core promise: the simulation is real.** Readings come from solving the circuit, not from a script. Lesson objectives are checked against what the circuit actually does (voltages, currents, LED states, frequencies), never against a pre-drawn layout, so any working solution passes.

## 2. Users

| Persona | Description | What they need |
|---|---|---|
| **Curious beginner** (primary) | Teen or adult with no electronics background, maybe holding a starter kit. | A guided path, forgiving hints, failures that teach instead of punish. |
| **Hobbyist** | Has built a few circuits and wants to try ideas without frying parts. | A sandbox with a full part set, honest measurements, saves. |
| **Student** | Taking an intro electronics or physics course. | Ohm's law, dividers, RC timing and transistors shown with numbers they can check by hand. |
| **Educator** (secondary) | Teaches a class and may want to write lessons. | Lessons stored as documented data files, shareable circuits. |

Devices: **phones, tablets and desktops are all first-class.** Lessons and the sandbox are fully usable on a phone in portrait (≥ 360 px wide) with touch, on a tablet, and on a desktop with mouse and keyboard.

## 3. Goals

- **G1 — Realism.** Correct circuits read within ~2% of hand calculation (DC) and ~5% (transient timing). Wrong circuits misbehave the way real ones do.
- **G2 — Learning by doing.** A 14-chapter curriculum takes a beginner from "what is a breadboard" to a 555 blinker, NAND-based logic, digital building blocks (counters, multiplexers, shift registers) and a block-programmed microcontroller.
- **G3 — Safe failure.** Blowing up an LED is a lesson, not a dead end: every failure explains the physics with the actual numbers, and parts can be replaced.
- **G4 — Robustness.** No wiring, however wrong (dead shorts, floating parts, loops of sources), crashes or freezes the app.
- **G5 — Freedom.** A sandbox with every component, saves, export/import and sharing.
- **G6 — Extensibility.** The developer adds a new component by adding one self-contained part folder (definition, electrical model, visual, tests), with no edits to the engine, renderer or UI.
- **G7 — Microcontrollers.** Players program a microcontroller on the breadboard with drag-and-drop blocks and watch it drive the same realistic circuit. The design leaves room for Arduino-style C++ later.
- **G8 — Anywhere.** Every lesson and the sandbox work on a phone in portrait, on a tablet and on a desktop.

## 4. Scope

Requirement areas and their ID prefixes. Each phase's `requirements.md` writes the numbered, testable requirements; this section is the source material and scope boundary.

| Prefix | Area | Summary of scope |
|---|---|---|
| `REQ-BB` | Breadboard | Full-size board: 63 rows × two banks of 5-hole strips (a–e, f–j), a center channel, two power rails per side (+ red, − blue). Strips connect internally; the channel separates banks; rails run lengthwise. Optional **split rails**. Hover a hole to highlight every hole electrically connected to it. Zoom, pan, snap-to-hole, legs visibly inserted. |
| `REQ-CMP` | Components | Each component defined as data: pins, electrical model, ratings (max current, voltage, power, reverse breakdown), failure behavior. Catalog in §4.1. A new component is added as one self-contained part folder that registers itself; new values of an existing kind (e.g. another resistor value or LED color) are data only. |
| `REQ-MCU` | Microcontrollers | A generic microcontroller dev board (Uno-like: digital I/O, PWM outputs, analog inputs, 5 V and 3.3 V pins; no real-product branding) that sits on or beside the breadboard. Its pins are real circuit elements (output drive strength, input thresholds, pull-ups, pin current ratings that can be exceeded and damage the chip). Programmed with drag-and-drop blocks that also show as readable code; programs run in simulated time and are saved with the circuit. A runaway program (infinite loop) can never freeze the app. Arduino-style C++ is a later addition (backlog). |
| `REQ-MOB` | Mobile & responsive | Phone portrait (≥ 360 px), phone landscape, tablet and desktop layouts. Touch-first interaction: tap-to-place, drag with an offset ghost and magnifier so the finger doesn't hide the hole, pinch zoom, two-finger pan, long-press for context actions, touch targets ≥ 44 px. Panels become bottom sheets on phones. Smooth on a mid-range phone. |
| `REQ-SIM` | Simulation engine | Netlist from board connectivity; Modified Nodal Analysis; Newton–Raphson for nonlinear parts with damping and fallbacks; transient analysis for reactive parts at a fixed timestep; batteries with internal resistance; graceful handling of opens, floating nodes, shorts and singular matrices; live recompute without freezing the UI. |
| `REQ-FAIL` | Failure simulation | Power/current/voltage tracked against ratings with thermal accumulation (brief overloads survive, sustained ones don't). Failure modes in §4.2. "What happened?" card with real numbers, "Replace component", and a setting to disable permanent damage. |
| `REQ-INT` | Interaction | Parts bin (searchable, categorized, hover descriptions with ratings), placement with snapping, rotation, wiring with colors and bendable paths, selection, multi-select, copy/paste, delete, undo/redo, keyboard shortcuts, mouse and touch. |
| `REQ-INS` | Instruments | Multimeter (DC V, DC A in series, Ω unpowered only, continuity beep), oscilloscope (1–2 channels), inspector (live V, I, P and a stress bar against ratings), play/pause/step/reset and a sim-speed control. |
| `REQ-LES` | Lessons | Chapters → lessons; lessons are data files with a documented schema. Intro, starting state, restricted parts bin, objectives evaluated against simulation state, three-tier hints, contextual mistake hints, completion screen with stars and a "Why this works" recap. Curriculum in §4.3. |
| `REQ-SBX` | Sandbox | All components, unlimited, no objectives. Damage toggle, "repair all". Stretch: auto-generated schematic view. |
| `REQ-SAVE` | Persistence | Named saves in localStorage, JSON export/import, URL sharing for small circuits, versioned save format with migrations, lesson progress. |
| `REQ-UX` | UX & polish | Glowing LEDs, spinning motors, optional current-flow animation, heat/stress overlay, sound effects with mute. |
| `REQ-A11Y` | Accessibility | Color-blind-friendly wire option, resistor values readable as text, keyboard operability of panels, readable contrast. |
| `REQ-PERF` | Performance | 60 fps UI and a smooth simulation with 100+ placed components on desktop; smooth interaction (≥ 30 fps floor, 60 fps target) on a mid-range phone. Simulation pauses when the tab is hidden. |
| `REQ-NFR` | Engineering | TypeScript + Vite SPA with no backend; `npm run check` (lint, format, types) green at every gate; simulation module has zero UI dependencies; traceability of every Must requirement to a passing test. |

### 4.1 Component catalog

Components unlock progressively in lessons; all are available in the sandbox.

| Category | Components |
|---|---|
| Power | 9 V battery; AA pack (2× and 4×); adjustable bench supply (voltage and current limit); USB 5 V |
| Passive | Resistors (E12 values, readable color bands, ¼ W); potentiometer; photoresistor (LDR) with an in-game light slider; thermistor with a temperature slider; ceramic capacitor; electrolytic capacitor (polarized); inductor *(Could)* |
| Semiconductors | Standard diode; Zener diode; LEDs in red, green, yellow, blue and white with correct forward voltages; RGB LED (common cathode); NPN transistor (2N2222-like); PNP transistor; N-channel MOSFET |
| Input/Output | Pushbutton (momentary, clickable during sim); slide/toggle switch; buzzer (audible tone); small DC motor (spins, speed ∝ current); 7-segment display; fuse |
| ICs | 555 timer; logic gate chip (74HC00 quad NAND); op-amp *(Could)* |
| Logic ICs (Phase 7c) | Gates: 74HC04 (NOT), 74HC08 (AND), 74HC32 (OR), 74HC86 (XOR). Data selection: 74HC157 (2-to-1 mux), 74HC151 (8-to-1 mux), 74HC138 (3-to-8 decoder), 74HC4051 (8-channel analog mux). Memory and counting: 74HC74 (D flip-flop), CD4017 (decade counter), 74HC595 (shift register). Display: CD4511 (BCD to 7-segment). More logic sets are in the roadmap backlog. |
| Microcontrollers | Generic Uno-like dev board (block-programmed). More boards (e.g. a Pico-like board) can be added later as part folders. |
| Wires | Jumper wires hole-to-hole, selectable colors, bendable paths |

### 4.2 Failure modes

| Failure | Visible result | Electrical result |
|---|---|---|
| LED without resistor (overcurrent) | Bright flash, pop, smoke, darkened lens | Open circuit until replaced |
| LED reverse-biased beyond breakdown | Pop, darkened lens | Open |
| Resistor over power rating | Glows, smokes, chars | Open |
| Short across a battery | Heating, sizzle | Battery drains and is damaged (raised internal resistance / dead) |
| Electrolytic reverse polarity or overvoltage | Bulges, pops | Open (or short — decided in Phase 7a spec) |
| Transistor overcurrent, missing base resistor, missing flyback diode | Overheats | Fails (short or open — decided in Phase 7b spec) |
| Fuse exceeded | Blows | Open, protecting the circuit |
| IC over supply voltage | Dies | Outputs stop working |
| Microcontroller pin overcurrent (e.g. LED with no resistor on a GPIO pin, pin shorted to ground) | Chip heats | That pin dies; sustained abuse kills the chip |

### 4.3 Curriculum

1. Breadboard basics · 2. Ohm's law · 3. Series & parallel · 4. Switches & buttons · 5. Voltage dividers · 6. Sensors (LDR night-light) · 7. Diodes (polarity, protection, Zener; an AND gate from diodes) · 8. Capacitors (RC, fade, scope) · 9. Transistors as switches (incl. flyback diode; a one-transistor NOT gate) · 10. The 555 timer · 11. Logic gates (opens by building a NAND from switches, then from two transistors, then the 74HC00; then gates built from NAND) · 12. Digital building blocks (half adder, multiplexers, decoders, flip-flops, 555 + 4017 LED chaser, 0–9 counter on a 7-segment display) · 13. Microcontrollers (blink, read a button, PWM fade, read a sensor, drive a transistor) · 14. Capstone open-ended challenges (some using a microcontroller)

## 5. Global acceptance criteria

These apply across all phases and are carried into each phase's requirements.

| ID | Criterion | How it is verified |
|---|---|---|
| **GAC-1** | Correct-circuit DC readings are within 2% of hand calculation. | Reference-circuit tests in the engine suite. |
| **GAC-2** | Transient timing (RC time constant, 555 frequency) is within 5% of theory. | Reference-circuit tests (Phases 7a and 7b). |
| **GAC-3** | No crash or freeze on any wiring, including dead shorts, disconnected parts and source loops. | Property-based fuzz tests of random netlists; E2E smoke on pathological boards. |
| **GAC-4** | Every lesson accepts more than one valid layout. | Each lesson ships with ≥ 2 distinct solution fixtures that must pass. |
| **GAC-5** | Every Must requirement traces to at least one passing test. | Traceability table at each phase gate. |
| **GAC-6** | Every user flow that has an E2E test also passes on a phone viewport (390 × 844, touch). | Playwright runs each E2E spec in a desktop project and a mobile-touch project from Phase 1 on. |

## 6. Non-goals

Out of scope for the whole product unless the roadmap is changed:

- **Mains/AC power** and AC small-signal analysis (no wall outlets, transformers, frequency sweeps).
- **SPICE import/export** or professional-grade accuracy beyond the GAC thresholds.
- **PCB layout**, soldering, or perfboard.
- **Backend services:** accounts, cloud saves, multiplayer, leaderboards, analytics, a lesson marketplace. (This also rules out server-side compiling; see the Arduino-style C++ backlog item.)
- **In-app component editor.** Components are added by the developer as part folders.
- **Very small screens** below 360 px wide, and smartwatches.
- **Native app-store apps.** It's a web app; installing it as a PWA is a backlog item.
- **Teacher dashboards / classroom management.** Educators can author lesson files; there is no in-app lesson editor.
- **Localization.** English only for now; strings are kept centralizable so it can be added later.
- **Exact replicas of specific real products' branding.** Parts are generic look-alikes (e.g. "2N2222-like").

## 7. Glossary

| Term | Meaning |
|---|---|
| **Hole** | One socket on the breadboard, addressed by row and column (e.g. `a12`) or rail position. |
| **Strip** | A 5-hole group in one row of one bank (a–e or f–j), connected internally. |
| **Bank** | One side of the center channel: columns a–e or f–j. |
| **Center channel** | The gap between banks; DIP chips straddle it. It breaks strip connections. |
| **Rail** | A long row of holes along a board edge carrying + (red) or − (blue). |
| **Split rail** | A rail broken in the middle into two unconnected halves. |
| **Board net** | A set of holes the board itself connects (one strip, or one rail or half-rail). |
| **Pin / leg** | A component terminal; inserted into one hole. |
| **Footprint** | The pattern of holes a component's pins occupy, given position and rotation. |
| **Wire** | A jumper connecting two holes; electrically ideal. |
| **Node** | A set of electrically joined pins after merging board nets and wires; one unknown voltage in the solver. |
| **Ground (reference node)** | The node defined as 0 V for solving and display. |
| **Netlist** | The solver's input: nodes plus device instances with their pins mapped to nodes. |
| **MNA** | Modified Nodal Analysis: builds a linear system from node voltages plus extra unknowns for voltage-source currents. |
| **Stamp** | A device's contribution to the MNA matrix and right-hand side. |
| **Newton–Raphson (NR)** | Iterative method for solving nonlinear devices by linearizing around the current guess. |
| **Operating point (DC)** | The steady-state solution with capacitors open and inductors shorted. |
| **Transient analysis** | Time-stepped simulation for circuits with capacitors/inductors or time-varying inputs. |
| **Timestep (dt)** | The fixed simulated time between solver steps. |
| **Sim time** | Simulated seconds elapsed; may run faster or slower than wall-clock time. |
| **Tick** | One UI-visible update of simulation results (one or more timesteps). |
| **Rating** | A component's limit: max current, voltage, power, reverse breakdown. |
| **Stress** | A measured quantity as a fraction of its rating (1.0 = at the limit). |
| **Thermal accumulation** | Modelled heating over time so brief overloads survive and sustained ones fail. |
| **Damage state** | A component's health: healthy, stressed, failed (with failure kind). |
| **Inspector** | Panel showing live V, I, P and stress for a selected component. |
| **Objective** | A lesson goal evaluated against simulation state (e.g. "LED1 is lit"). |
| **Hint tier** | One of three escalating hints: nudge → pointer → near-explicit / ghost overlay. |
| **Contextual hint** | A hint triggered by detecting a common mistake (e.g. LED backwards). |
| **Parts bin** | The palette of components available to place. |
| **Circuit document** | The serializable description of what is on the board (parts, positions, wires, settings). |
| **Snapshot** | Simulation results for one tick: node voltages, device currents/powers, damage states. |
| **Part folder** | The self-contained unit that adds one component kind: definition, electrical model, visual, tests. |
| **Microcontroller (MCU)** | A programmable chip on a dev board; here, a simulated board whose pins are real circuit elements. |
| **GPIO** | General-purpose input/output pin: drives high or low as an output, or senses voltage as an input. |
| **PWM** | Pulse-width modulation: switching a pin on and off quickly, with the on-fraction (duty cycle) setting average power, e.g. LED brightness. |
| **ADC** | Analog-to-digital converter: turns a pin's voltage into a number (0–1023 for 0–5 V on the Uno-like board). |
| **Block program** | A program built from drag-and-drop blocks; compiled to the same internal form a future text language would use. |
| **Mixed-signal simulation** | Running the analog circuit solver and the microcontroller's program together, kept in step by sim time. |
| **Bottom sheet** | A panel that slides up from the bottom of a phone screen (parts bin, inspector, meter). |

## 8. Product decisions

Resolved 2026-12-14 (product owner accepted all proposed defaults).

| # | Topic | Decision | Applies from |
|---|---|---|---|
| D1 | Age target | Beginners about 12 and up: plain language, terms explained on first use, never talking down to adults. | Phase 5 |
| D2 | 0 V reference | The negative terminal of the first power source is 0 V. The multimeter reads relative to its black probe. | Phase 2 |
| D3 | Stars | 1 star: all objectives met. 2 stars: also no component damaged. 3 stars: also no tier-3 hint used. | Phase 5 |
| D4 | Sound | Synthesized in the browser (pop, sizzle, beep, buzzer tone); no recorded samples. | Phase 4 |
| D5 | Microcontroller board look | Generic board in the familiar Uno-like shape and pin layout; no logos or real product names. | Phase 8 |
| D6 | First block set | Pin mode, digital read/write, analog read, PWM write, wait, if/else, repeat/forever, variables, math and comparison, serial print. Tone and servo stay in the backlog. | Phase 8 |
