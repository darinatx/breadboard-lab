# Phase 7a — Transient analysis, passives & sensors: Requirements

**Status:** Approved 2026-12-16, with open questions 1–9 as proposed.
**Roadmap entry:** [roadmap.md](../roadmap.md#phase-7a--transient-analysis-passives--sensors--chapters-58)
**Last updated:** 2026-12-18

## Changelog
| Date | Change | Reason |
|---|---|---|
| 2026-12-16 | Initial draft | Phase 7a start |
| 2026-12-16 | REQ-FAIL-022: the bench supply tops out at 15 V (REQ-CMP-019), so the 20 V case is the bench supply at 15 V in series with the USB supply's 5 V. Behavior unchanged. | Found in T8 |
| 2026-12-16 | REQ-SIM-020 change below approved. | Product owner |
| 2026-12-16 | REQ-SIM-020: the step's floor is 10 µs, not 1 µs; a capacitor whose time constant is under 100 µs is stepped with backward Euler (it settles within a step or two, with no ringing) and does not set the step. Example criterion updated. | A 1 µs floor made any small capacitor across a supply run 10⁶ steps per sim second for as long as it sits there (a 47 µF can across 18 V: 20 s of sim took minutes), and at h ≫ τ the trapezoidal rule rings for ever (1 nF across the battery). Found in T6 |
| 2026-12-16 | REQ-SIM-021: the slowest reference circuit is 1 MΩ + 1000 µF, τ ≈ 91 s once the can's own leakage (REQ-CMP-014) is counted; leakage caps any electrolytic's τ at 100 s. Tolerance unchanged. | Found in T5 |
| 2026-12-16 | Approved with open questions 1–9 as proposed. REQ-LES-026…029 moved to the new Phase 7a2; `frequency` objectives move to Phase 7b; REQ-CMP-021 (inductor) declined and kept in the backlog. | Product owner |
| 2026-12-18 | Traceability filled in for the exit review (T17): every Must and Should row Done, with its tasks and tests from `npm run trace`; REQ-CMP-021 stays Declined. REQ-LES-026…029 are not in this table (moved to Phase 7a2). Requirement text unchanged. | Exit review |
| 2026-12-18 | REQ-INT-001 (Phase 3) lists the bin's categories as Power, Passive, Semiconductors, Input; Protection was added in Phase 4 and this phase adds **Capacitors** (both capacitors, with the short row names "Ceramic" and "Electrolytic"). The bin's groups are now Power, Passive, Capacitors, Protection, Semiconductors, Input. Recorded here instead of editing the Phase 3 file; REQ-INT-001's intent (every part by category, one compact row, name never cut off) is unchanged. | T17 exit review: the electrolytic's bin row ran 54 px past the 240 px desktop bin; product owner, 2026-12-18, exit review |
| 2026-12-18 | Traceability: the T17 exit-review tests added to REQ-INS-021, 024, 025 and REQ-UI-011. | Exit review |

## Scope
Until now every circuit is solved as DC: the moment something changes, the board jumps to its new steady state. This phase gives the simulator time. Capacitors charge and discharge through real resistances, solved step by step (trapezoidal integration with backward-Euler start-up, ADR-003 §5), within 5% of theory (GAC-2). New parts arrive as part folders: ceramic and electrolytic capacitors, a potentiometer, a light-dependent resistor and a thermistor (each with a slider the player moves while running), a Zener diode, an adjustable bench supply and a USB 5 V supply. Electrolytics fail when put in backwards or over their voltage. A two-channel oscilloscope shows voltages over time, and Pause, Step and a speed control let the player slow time down. A part card can be pinned to watch one part while working on others (deferred from Phase 6b). Chapters 5–8, which use all of this, are Phase 7a2.

## Out of scope
- **Inductor** — kept in the backlog (open question 6); REQ-CMP-021 is declined.
- **Chapters 5–8 and their objective kinds** — Phase 7a2 (open question 1).
- **Transistors, 555, buzzer, motor, logic chips** — Phases 7b and 7c.
- **`frequency` lesson objectives** — moved to Phase 7b with the 555 (open question 5). The scope's frequency readout still ships here.
- **Signal / function generator, AC sources** — product non-goal (mains/AC); a clock source is a backlog logic tool.
- **Variable timestep** — ADR-003 fixes the step per run.
- **Multimeter AC or capacitance modes** — the meter stays DC (REQ-INS-005); the scope is the time-domain tool.
- **Scope features beyond the list in REQ-INS-021…023** — no math channels, FFT, XY mode, cursors, saving traces or more than two channels.
- **Phase 6b demo leftovers** and other backlog items, unless one blocks a requirement below.

## Conventions
- **Transient circuit:** a circuit with at least one capacitor (or other part whose model has state over time). Every other circuit keeps solving one DC operating point per tick (ADR-003 §5) and behaves exactly as today.
- **τ (time constant):** R × C for one resistor and one capacitor; used in tests and lesson recaps.
- **Slider input:** a part setting the player can change while running, like a pushbutton (REQ-SIM-011): pot position, LDR light level, thermistor temperature, bench supply volts and current limit. Changing one is not an undo step, as with pressing a button today.
- **Pause:** the run is frozen with its last results still shown (new; open question 2). **Stop** keeps its meaning from REQ-INS-001 and REQ-FAIL-003.
- Values in acceptance criteria are hobby-datasheet figures and can be tuned in design without a requirement change, provided the stated tolerances still hold.
- Every requirement holds at 1280 × 800 by mouse and keyboard and at 375 × 812 by touch (ADR-008), and follows [`ui-guidelines.md`](../ui-guidelines.md). New kinds of UI component (scope screen, slider, pin control) are added to the guidelines before they are built (ADR-011).
- Every E2E acceptance criterion runs in both the `desktop` and `mobile-touch` Playwright projects unless it names one input type.

---

## Simulation over time (REQ-SIM)

### REQ-SIM-019 — Transient integration
- **Priority:** Must
- **Statement:** While a transient circuit runs, the system shall advance it in fixed time steps using the trapezoidal rule, using backward Euler for the first two steps after the start of a run and after every discontinuity (an edit, a button, switch or slider change, a part failing, Replace).
- **Acceptance criteria:**
  - A unit test shows trapezoidal alone rings after a switch flip on an RC circuit and the backward-Euler start-up removes it: no step overshoots the final value by more than 1%.
  - Kirchhoff's current law holds at every step of a transient run (extends REQ-SIM-008), in a property test over generated RC networks.
  - Circuits with no capacitor take the DC path and give identical snapshots to today's engine (regression test on every reference circuit of REQ-SIM-005).
  - Same document, inputs and steps always give identical results (REQ-SIM-018 determinism holds for transient runs).

### REQ-SIM-020 — Choosing the time step
- **Priority:** Must
- **Statement:** When a run starts or the circuit changes, the system shall choose one fixed time step for the circuit: 100 µs by default, tightened to at most 1/200 of the shortest estimated time constant it must follow, and never below 10 µs; a capacitor whose time constant is under 100 µs (10 steps at that floor) is too fast to follow, so it settles within a step or two without ringing and does not set the step; the step in use is reported in the snapshot.
- **Acceptance criteria:**
  - 1 kΩ + 100 µF (τ = 100 ms) runs at 100 µs; 1 kΩ + 100 nF (τ = 100 µs) runs at 10 µs (bounded) and reports it.
  - 1 nF straight across the 9 V battery (τ ≈ 1.5 ns) settles to 9 V within two steps and stays there with no ringing.
  - An estimate the engine can't make (no resistor in the capacitor's path) falls back to the default and never errors.

### REQ-SIM-021 — RC timing within 5% (GAC-2)
- **Priority:** Must
- **Statement:** The system shall reproduce RC charging and discharging within 5% of theory.
- **Acceptance criteria:** Reference tests through the real engine with `advance(dt)`:
  - 9 V (1.5 Ω internal) → 10 kΩ → 100 µF: capacitor voltage at t = τ is 63.2% of its final value ± 5%; at t = 5τ above 99%.
  - The same capacitor discharging through 10 kΩ: 36.8% at t = τ ± 5%.
  - A τ from 1 ms to 100 s (four reference circuits) meets the same bound; this is the roadmap's exit criterion.
  - An RC + LED fade circuit (Chapter 8 lesson) matches a hand-stepped reference within 5% in the time the LED drops below "lit".

### REQ-SIM-022 — Charge carries across edits
- **Priority:** Must
- **Statement:** The system shall keep each capacitor's charge as part state: it holds across Stop and Run, across edits that keep the capacitor placed, and is cleared to 0 V by Reset, Replace, deleting the part or loading a circuit.
- **Acceptance criteria:**
  - Charge a 100 µF to 9 V, take the battery out while running: the capacitor keeps its voltage apart from leakage through what is still connected; put a 1 kΩ across it and it discharges with τ = 100 ms ± 5%.
  - Moving a charged capacitor to other holes keeps its charge (it's the same part); undoing the move does too.
  - Saved circuits don't store charge (as with heat, ADR-010); a loaded circuit starts uncharged.
  - The capacitor's inspector card shows its voltage and stored energy while stopped as well as while running.

### REQ-SIM-023 — Real time, faster or slower
- **Priority:** Must
- **Statement:** While running, the system shall advance sim time at the chosen speed (REQ-INS-020); if the engine cannot keep up, it shall run slower than chosen rather than skip time, and show the actual ratio.
- **Acceptance criteria:**
  - At 1×, 2 s of real time advances 2 s ± 5% of sim time (REQ-SIM-018); at 0.1×, 0.2 s ± 5%; at 10×, 20 s ± 5% for a circuit that keeps up.
  - A circuit made to need more steps than the device can compute in real time shows "Running at 0.4× (too busy)" or similar, keeps the board responsive (no input waits more than 100 ms), and never jumps sim time forward.
  - Heat, battery drain and capacitor charge use sim time, so a failure at 10× happens after the same sim seconds as at 1×.

### REQ-SIM-024 — Transient circuits stay quick
- **Priority:** Should
- **Statement:** The system shall run typical transient circuits in real time on the development machine.
- **Acceptance criteria:**
  - A 40-part circuit with 5 capacitors at 10 µs steps advances 1 s of sim time in under 0.8 s of wall time under Vitest (median of 5).
  - GAC-3 fuzz tests (REQ-SIM-009) include capacitors, the pot, sensors, Zener and both supplies: no crash, no `NaN` in any snapshot.

---

## New parts (REQ-CMP)

Each part is one folder in `src/parts/<kind>/` (def, model, visual, tests, ADR-006), passes the conformance check (REQ-CMP-003), has ratings (REQ-FAIL-001), a bin entry with information (REQ-INT-003) and a visual that reads at phone size. Nothing outside `parts/` imports a specific part.

### REQ-CMP-013 — Ceramic capacitor
- **Priority:** Must
- **Statement:** The system shall provide a non-polarized ceramic capacitor with values 1 nF to 1 µF (E6 steps) and a 50 V rating.
- **Acceptance criteria:**
  - Modeled as an ideal capacitance (with a minimum series resistance small enough not to change REQ-SIM-021 results); the value is printed on the body as a three-digit code (e.g. `104`) and in words in the inspector ("100 nF").
  - Its value can be changed in place (REQ-INT-018); it can't be flipped (no polarity).

### REQ-CMP-014 — Electrolytic capacitor
- **Priority:** Must
- **Statement:** The system shall provide a polarized electrolytic capacitor with values 1 µF to 1000 µF (E6 steps), a voltage rating per value (16 V or 25 V, printed on the can), and a stripe marking the − leg.
- **Acceptance criteria:**
  - It can be flipped (REQ-INT-020 extends to it); the − leg is visible at phone size.
  - The inspector shows capacitance, voltage rating, voltage across it and polarity ("Backwards: − leg is more positive") when reverse-biased.
  - Small leakage (a parallel resistance of at least 1 MΩ per 100 µF) so a charged can left alone slowly discharges, as a real one does.

### REQ-CMP-015 — Potentiometer
- **Priority:** Must
- **Statement:** The system shall provide a three-leg linear potentiometer (1 kΩ, 10 kΩ, 100 kΩ) whose wiper position, 0–100%, the player turns while running.
- **Acceptance criteria:**
  - Resistance from end leg A to the wiper is position × value, wiper to end leg B is the rest, each with a 1% minimum so neither ever reaches 0 Ω; checked within 1% at 0, 25, 50, 75 and 100%.
  - The knob turns by dragging on the board (mouse or touch), by a slider on its card, and by arrow keys when selected; the position shows on the knob and the card.
  - Rated 0.1 W across its track; legs fit three adjacent rows.

### REQ-CMP-016 — Light-dependent resistor (LDR)
- **Priority:** Must
- **Statement:** The system shall provide an LDR whose resistance follows a light slider from dark to bright sunlight.
- **Acceptance criteria:**
  - Resistance about 1 MΩ in the dark, about 10 kΩ at room light and about 200 Ω in bright light, smooth and decreasing between (log scale); each point within 5% of the curve in the part folder.
  - The light level is set per LDR from its card while running or stopped; the board shows the light level on or by the part.
  - Rated 0.1 W.

### REQ-CMP-017 — Thermistor
- **Priority:** Must
- **Statement:** The system shall provide a 10 kΩ NTC thermistor (B = 3950) whose resistance follows a temperature slider from −20 °C to 100 °C.
- **Acceptance criteria:**
  - 10 kΩ ± 1% at 25 °C; follows the B-equation within 1% at 0 °C and 60 °C.
  - The temperature is set from its card; the board shows it on or by the part.
  - Rated 0.1 W. Its own heating from current is not modeled (the slider is the temperature).

### REQ-CMP-018 — Zener diode
- **Priority:** Must
- **Statement:** The system shall provide Zener diodes of 3.3 V, 5.1 V and 9.1 V that conduct forward like a diode and hold their Zener voltage in reverse.
- **Acceptance criteria:**
  - With 12 V → 470 Ω → 5.1 V Zener (reverse), the Zener holds 5.1 V ± 3%; at 8 V supply still within 5.1 V ± 5%.
  - Forward, it behaves like the standard diode (REQ-CMP-006) within 5%.
  - Rated 0.5 W; looks like a small glass diode with a band, distinct from the 1N4001-like diode; can be flipped.

### REQ-CMP-019 — Bench supply
- **Priority:** Must
- **Statement:** The system shall provide an adjustable bench supply with a voltage setting of 0–15 V and a current limit of 10 mA–1 A that the player changes while running, showing its output voltage, current and mode (CV or CC).
- **Acceptance criteria:**
  - Constant-voltage mode: output equals the setting within 1% up to the limit (0.05 Ω output resistance).
  - Constant-current mode: a load that would draw more than the limit gets the limit within 2%, voltage falls to match, and the display shows **CC**; a dead short across it draws the limit and nothing fails.
  - It sits beside the board like the batteries, with red and black leads into holes; it is a source for the 0 V reference (product D2).
  - Its controls (two sliders with − / + steps of 0.1 V and 10 mA) are on its card and work by keyboard and touch; its display is readable at phone size.

### REQ-CMP-020 — USB 5 V supply
- **Priority:** Must
- **Statement:** The system shall provide a USB 5 V supply (5.0 V, 0.2 Ω) with a 500 mA limit that cuts the output off when exceeded and turns it back on once the overload is removed.
- **Acceptance criteria:**
  - Open-circuit 5.0 V ± 1%; a 100 Ω load reads 4.99 V ± 1%.
  - Shorting it cuts output to 0 V within 0.1 s of sim time; the card says why ("USB port turned off: 25 A asked for, 0.5 A allowed"); removing the short restores 5 V within 1 s. It is never damaged.

### REQ-CMP-021 — Inductor
- **Priority:** Could — **declined** 2026-12-16 (open question 6); kept in the roadmap backlog.

---

## Failures (REQ-FAIL)

### REQ-FAIL-020 — Ratings for the new parts
- **Priority:** Must
- **Statement:** The system shall give every new part a rating and, where it can be exceeded in normal play, a failure.
- **Acceptance criteria:**

  | Part | Rating | Fails when | Becomes |
  |---|---|---|---|
  | Ceramic capacitor | 50 V | over 50 V (unreachable on today's supplies; rating shown only) | — |
  | Electrolytic | its printed voltage; −1 V reverse | REQ-FAIL-021, -022 | open (open question 3) |
  | Potentiometer | 0.1 W | over power, with heat (REQ-FAIL-002) | open between the overloaded leg and the wiper |
  | LDR, thermistor | 0.1 W | over power, with heat | open |
  | Zener | 0.5 W | over power, with heat | short (as real Zeners usually fail) |
  | Bench supply, USB | their current limits | never: they limit or cut off | — |

  - Each failure appears on the board, in the "What happened?" card (REQ-FAIL-014) with real numbers and a fix, and in Replace and Repair all.
  - A pot turned to 0 Ω in series with an LED and no fixed resistor burns the LED (not the pot) — a test pins this classic mistake.

### REQ-FAIL-021 — Electrolytic in backwards
- **Priority:** Must
- **Statement:** If an electrolytic capacitor is reverse-biased by more than 1 V, then the system shall heat it at a rate that grows with the reverse voltage, and when it fails show it bulging and popping and make it open.
- **Acceptance criteria:**
  - A 100 µF 16 V can put backwards straight across 9 V fails within 5 s of sim time; at −0.5 V it never fails (10 min run).
  - The card names the cause and the fix: "C1 was in backwards: its − leg was 9.0 V above its + leg. Electrolytics only take a voltage one way round. Turn it so the striped leg goes to −."
  - Reproduced in the failure test suite (REQ-FAIL-018).

### REQ-FAIL-022 — Electrolytic over voltage
- **Priority:** Must
- **Statement:** If an electrolytic capacitor's voltage exceeds its rating, then the system shall heat it at a rate that grows with the excess, and when it fails show it bulging and popping and make it open.
- **Acceptance criteria:**
  - A 16 V can on the bench supply at 15 V never fails; raised to 20 V on a 16 V can (the bench supply at 15 V plus the USB supply's 5 V in series) it fails within 10 s of sim time; at 18 V (on the 25 V can) it never fails.
  - The card gives the numbers and the fix ("use a can rated above 20 V, or lower the supply").
  - Reproduced in the failure test suite.

### REQ-FAIL-023 — Charging currents are not failures
- **Priority:** Must
- **Statement:** The system shall let short charging surges pass without damage where a real part would survive them.
- **Acceptance criteria:**
  - 1000 µF straight across the 9 V battery: the surge (about 6 A for a few ms) does not damage the battery or the capacitor and shows no failure card.
  - A charged 1000 µF shorted with a wire does not damage the capacitor (it is rated for it in this game); a test pins the choice.

---

## Instruments and controls (REQ-INS)

### REQ-INS-019 — Pause and Step
- **Priority:** Must
- **Statement:** The system shall offer Pause beside Run/Stop, which freezes sim time with the last results still shown on the board and instruments, and while paused a Step control that advances sim time by the chosen step size (1 ms, 10 ms or 100 ms) and shows the result.
- **Acceptance criteria:**
  - Paused, the LED stays lit, the meter and scope keep their readings, and a "Paused at 1.234 s" label shows sim time; edits while paused are re-solved but time doesn't advance until Step or Run.
  - Step at 10 ms on the 10 kΩ + 100 µF reference advances sim time by exactly 10 ms and the capacitor voltage matches REQ-SIM-021's curve.
  - Space toggles Run/Pause (Stop stays on its button); `.` steps while paused; both have touch targets ≥ 44 px and are announced to screen readers.
  - Stop and Reset keep their meanings (REQ-INS-001, REQ-INS-002, REQ-FAIL-003) — see open question 2.

### REQ-INS-020 — Speed control
- **Priority:** Must
- **Statement:** The system shall let the player choose the sim speed: 0.01×, 0.1×, 0.25×, 1×, 2×, 5× or 10×, shown beside Run and kept until the app reloads.
- **Acceptance criteria:**
  - The chosen speed and, when it can't be met, the actual ratio (REQ-SIM-023) are shown in words ("Running at 0.1×").
  - Works in lessons and the Sandbox; a lesson may set a starting speed.
  - On phones the speed is one control in the toolbar's run group, not a second row.

### REQ-INS-021 — Oscilloscope
- **Priority:** Must
- **Statement:** The system shall provide a two-channel oscilloscope with a probe per channel and one shared ground clip, each placed in holes like the meter's probes, showing each channel's voltage over time on a grid.
- **Acceptance criteria:**
  - A floating panel on wide screens and a bottom sheet on phones, like the meter; it can be open at the same time as the meter and the inspector without covering the run controls.
  - Channel 1 is yellow and channel 2 cyan (from the token palette), with probes and leads drawn on the board in the same colors; each channel can be turned off.
  - With the ground clip not placed, channels read against 0 V (product D2) and the panel says so; placed, they read against the clip.
  - Controls: time per division (100 µs to 10 s, 1-2-5 steps), volts per division per channel (10 mV to 5 V), vertical position per channel, and **Auto** which picks both for the current signal.
  - The trace draws from the snapshots' sim time at the engine's step, so a 10 ms RC curve has no visible steps at 1 ms/div; it scrolls when no trigger is set.
  - Readings with no probe placed show "No probe"; a paused run freezes the trace.

### REQ-INS-022 — Trigger
- **Priority:** Should
- **Statement:** The system shall let the player trigger the scope on a rising or falling edge of either channel at a chosen level, in Auto (free-run when no edge) or Single (capture once, then hold) mode.
- **Acceptance criteria:**
  - Single on a rising edge at 1 V, then pressing a button that charges a capacitor: the screen holds the whole charging curve starting at the trigger point.
  - The trigger level shows as a marker on the screen and can be dragged by mouse or touch.

### REQ-INS-023 — Scope readouts
- **Priority:** Must
- **Statement:** The system shall show, for each channel, its maximum, minimum, peak-to-peak and average voltage over the screen and, when the signal repeats, its frequency and period.
- **Acceptance criteria:**
  - On a test signal made by toggling a switch every 5 ms of sim time, frequency reads 100 Hz ± 1% and period 10.00 ms.
  - On a non-repeating signal, frequency shows "—".
  - Readouts use the meter's units and figures (REQ-INS-005) and are announced on request to screen readers (not on every update).

### REQ-INS-024 — Pin a part card
- **Priority:** Should
- **Statement:** The system shall let the player pin a part's card so its live readings stay on screen while other things are selected (Phase 6b open question 1).
- **Acceptance criteria:**
  - A pin control on the part card; a pinned card shows its live values (REQ-INS-010) and heat, labeled with its part, and stays when the selection changes.
  - Up to 2 pinned cards on wide screens (beside the inspector), 1 on phones (a compact strip above the bottom sheet's peek); pinning a third replaces the oldest.
  - Unpinning, deleting the part or leaving a lesson removes it; pointing at a pinned card outlines its part (as REQ-INS-016).

### REQ-INS-025 — Slider inputs on part cards
- **Priority:** Must
- **Statement:** The system shall show each slider input (pot position, LDR light, thermistor temperature, bench supply volts and limit) on its part's card as a labeled slider with value in words and − / + buttons, usable while running and stopped.
- **Acceptance criteria:**
  - Moving a slider re-solves without rebuilding the netlist (REQ-SIM-011) and counts as a discontinuity (REQ-SIM-019); it is not an undo step.
  - Works by drag, keyboard (arrows, Page Up/Down, Home/End) and touch with a 44 px thumb; the value is announced.
  - The value is saved with the circuit (it's a setting, like switch position) and restored on load.
  - Locked lesson parts' sliders still work (as buttons do, REQ-LES-010), unless the lesson fixes the value.

---

## Lessons
REQ-LES-026…029 (objectives over time, new detectors, Chapters 5–8, E2E lessons) moved to [Phase 7a2](../phase-7a2-lessons/requirements.md) on approval (open question 1).

---

## Interface (REQ-UI)

### REQ-UI-011 — New surfaces follow the guidelines
- **Priority:** Must
- **Statement:** The system shall build the scope panel, slider inputs, run controls (Pause, Step, speed), pinned cards and the new parts' visuals from the UI guidelines' tokens and components, adding the new component kinds to guidelines §3 first.
- **Acceptance criteria:** The token lint passes; the exit review shows each new surface at 1280 × 800 and 375 × 812 against the checklist (REQ-UI-009); every control works by keyboard alone and by touch with 44 px targets.

---

## Open questions (all decided 2026-12-16 as proposed in **bold**)
1. **Phase size.** This is the largest phase so far: a new solver mode, 8 part kinds, two failure modes, a scope, new run controls, pinned cards and 16 lessons. **Proposed: split it, as 5/5b and 6/6b were — 7a keeps the engine, parts, failures and instruments (REQ-SIM, CMP, FAIL, INS, UI here; exit criteria GAC-2 and the electrolytic failures); a new Phase 7a2 "Chapters 5–8" takes REQ-LES-026…029 and depends on 7a.** Needs a roadmap change. If declined, the phase stays whole and the tasks file schedules a mid-phase demo of the engine and instruments.
2. **Pause vs Stop.** Today Stop freezes time and heat but shows nothing powered. **Proposed: add Pause (frozen, results still shown, Step available); Stop and Reset keep their meanings; capacitors keep their charge on Stop and lose it on Reset (REQ-SIM-022).** Alternative: turn Stop itself into Pause, which changes REQ-INS-001.
3. **How a failed electrolytic behaves.** Product §4.2 leaves "open or short" to this phase. **Proposed: open** — a vented can measures open or nearly so, and a short would cascade into battery-short failures that hide the lesson. 
4. **Scope ground.** **Proposed: one shared ground clip, optional; unplaced, channels read against 0 V and the panel says so** — teaches that a scope measures against a reference without making beginners place three probes.
5. **`frequency` objectives.** Phase 5 left them for 7a, but nothing in Chapters 5–8 oscillates. **Proposed: move to Phase 7b with the 555; the scope's frequency readout ships here.** Needs a roadmap note.
6. **Inductor (Could).** **Proposed: leave it in the backlog;** no Chapter 5–8 lesson uses it, and it adds a model and failure case.
7. **USB overload.** **Proposed: a resettable cut-off (REQ-CMP-020), never damaged** — like a real port's protection, and a beginner's laptop port shouldn't "die" in a game.
8. **Pinned cards.** **Proposed: Should, 2 on wide screens and 1 on phones (REQ-INS-024).**
9. **Speeds.** **Proposed: 0.01× to 10× (REQ-INS-020).** Faster than 10× helps long RC lessons but risks the "running slower" message on phones; revisit in Phase 9.

## Traceability

| REQ ID | Priority | Design section | Tasks | Tests | Status |
|---|---|---|---|---|---|
| REQ-SIM-019 | Must | §5.1, §5.3 | T1, T2, T5 | `catalog/capacitance.test.ts`, `sim/engine.transient.test.ts` | Done |
| REQ-SIM-020 | Must | §5.2 | T4, T16 | `sim/analysis/timestep.test.ts`, `sim/engine.transient.test.ts`; e2e scope | Done |
| REQ-SIM-021 | Must | §5.3 | T5, T16 | `sim/reference/transient.test.ts`; e2e scope, time | Done |
| REQ-SIM-022 | Must | §5.1, §5.3 | T5, T12, T16 | `catalog/capacitance.test.ts`, `parts/capacitor-ceramic/capacitor-ceramic.test.ts`, `parts/capacitor-electrolytic/capacitor-electrolytic.test.ts`, `sim/engine.transient.test.ts`, `sim/reference/transient.test.ts`, `store/simBridge.test.ts`, `ui/inspectorValues.test.ts`; e2e time | Done |
| REQ-SIM-023 | Must | §5.5 | T10, T13, T16 | `ui/controls.test.tsx`, `ui/runStatus.test.ts`, `worker/clock.test.ts`; e2e time | Done |
| REQ-SIM-024 | Should | §5.3, §8 Q4 | T2, T11 | `sim/analysis/solve.test.ts`, `sim/fuzz.test.ts`, `sim/mna/dense.test.ts`, `sim/perf.test.ts` | Done |
| REQ-CMP-013 | Must | §5.7 | T3 | `catalog/catalog.test.ts`, `parts/capacitor-ceramic/capacitor-ceramic.test.ts`, `ui/search.test.ts`; e2e bin | Done |
| REQ-CMP-014 | Must | §5.7 | T3, T12 | `parts/capacitor-electrolytic/capacitor-electrolytic.test.ts`, `sim/reference/transient.test.ts`, `ui/format.test.ts`; e2e scope | Done |
| REQ-CMP-015 | Must | §5.7, §5.8 | T7, T12, T16 | `interact/editGestures.test.ts`, `interact/knob.test.ts`, `parts/potentiometer/potentiometer.test.ts`; e2e sliders | Done |
| REQ-CMP-016 | Must | §5.7 | T7, T16 | `parts/ldr/ldr.test.ts`; e2e sliders | Done |
| REQ-CMP-017 | Must | §5.7 | T7, T16 | `parts/thermistor/thermistor.test.ts`; e2e sliders | Done |
| REQ-CMP-018 | Must | §5.7 | T7, T8 | `parts/zener/zener.test.ts` | Done |
| REQ-CMP-019 | Must | §5.7 | T8, T12, T16 | `parts/bench-supply/bench-supply.test.ts`, `ui/SliderRow.test.tsx`; e2e sliders | Done |
| REQ-CMP-020 | Must | §5.7 | T8, T12 | `parts/usb-supply/usb-supply.test.ts` | Done |
| REQ-CMP-021 | Could | — | — | — | Declined |
| REQ-FAIL-020 | Must | §5.4, §5.7 | T6, T7 | `catalog/conformance.test.ts`, `parts/ldr/ldr.test.ts`, `parts/potentiometer/potentiometer.test.ts`, `parts/thermistor/thermistor.test.ts`, `parts/zener/zener.test.ts` | Done |
| REQ-FAIL-021 | Must | §5.4, §5.7 | T6 | `parts/capacitor-electrolytic/capacitor-electrolytic.test.ts`, `sim/thermal/failures.test.ts`, `sim/thermal/heat.test.ts`, `ui/failureText.test.ts`, `ui/format.test.ts` | Done |
| REQ-FAIL-022 | Must | §5.4, §5.7 | T6, T8 | `sim/thermal/failures.test.ts`, `sim/thermal/heat.test.ts`, `ui/failureText.test.ts`, `ui/format.test.ts` | Done |
| REQ-FAIL-023 | Must | §5.4 | T5 | `sim/engine.transient.test.ts` | Done |
| REQ-INS-019 | Must | §5.5, §2.1 | T10, T13, T16 | `interact/keyboard.test.ts`, `sim/analysis/timestep.test.ts`, `store/simBridge.test.ts`, `ui/controls.test.tsx`, `ui/help.test.ts`, `ui/runStatus.test.ts`, `worker/clock.test.ts`, `worker/handler.test.ts`, `worker/host.test.ts`; e2e lessons, scope, time | Done |
| REQ-INS-020 | Must | §5.5, §2.1 | T10, T13, T16 | `store/simBridge.test.ts`, `ui/controls.test.tsx`, `ui/runStatus.test.ts`, `worker/clock.test.ts`, `worker/handler.test.ts`; e2e lessons, time | Done |
| REQ-INS-021 | Must | §5.6, §2.1 | T9, T14, T16, T17 | `interact/probes.test.ts`, `sim/engine.transient.test.ts`, `sim/instruments/scope.test.ts`, `store/scope.test.ts`, `ui/Oscilloscope.test.tsx`, `ui/controls.test.tsx`, `ui/help.test.ts`, `ui/runStatus.test.ts`, `worker/handler.test.ts`, `ui/BottomSheet.test.ts`; e2e lessons, scope, ui, scope-fit, scope-view | Done |
| REQ-INS-022 | Should | §5.6 | T9, T14, T16 | `sim/engine.transient.test.ts`, `sim/instruments/scope.test.ts`, `store/scope.test.ts`, `ui/Oscilloscope.test.tsx`, `worker/host.test.ts`, `worker/protocol.test.ts`; e2e scope | Done |
| REQ-INS-023 | Must | §5.6 | T9, T14, T16 | `sim/engine.transient.test.ts`, `sim/instruments/scope.test.ts`, `store/scope.test.ts`, `ui/Oscilloscope.test.tsx`; e2e scope | Done |
| REQ-INS-024 | Should | §5.9, §2.1 | T15, T16, T17 | `store/pins.test.ts`, `ui/PinnedCards.test.tsx`, `ui/pinFit.test.ts`, `ui/Inspector.test.tsx`; e2e pins, pin-rows, card-fit | Done |
| REQ-INS-025 | Must | §5.8, §2.1 | T1, T12, T16, T17 | `catalog/inputs.test.ts`, `parts/potentiometer/potentiometer.test.ts`, `sim/engine.test.ts`, `ui/SliderRow.test.tsx`, `ui/inspectorValues.test.ts`, `worker/host.test.ts`, `ui/controls.test.tsx`; e2e sliders, time | Done |
| REQ-UI-011 | Must | §2.1 | T12, T14, T15, T17 | `ui/Oscilloscope.test.tsx`, `ui/PinnedCards.test.tsx`, `ui/SliderRow.test.tsx`, `ui/controls.test.tsx`, `ui/runStatus.test.ts`, `tests/unit/uiLint.test.ts`, `ui/Inspector.test.tsx`, `ui/pinFit.test.ts`; e2e lessons, scope, ui, card-fit, pin-rows, scope-fit | Done |
