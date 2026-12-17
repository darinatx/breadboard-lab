# Phase 4 — Failure system: Requirements

**Status:** Approved 2026-12-15
**Roadmap entry:** [roadmap.md](../roadmap.md#phase-4--failure-system)
**Last updated:** 2026-12-15

## Changelog
| Date | Change | Reason |
|---|---|---|
| 2026-12-15 | Initial draft | Phase 4 start |
| 2026-12-15 | Approved with open questions 1–8 as proposed. | Product owner |
| 2026-12-15 | REQ-FAIL-016: what happens to a still-overloaded part when damage is turned back on. | Product owner, Phase 4 exit demo: the LED kept working after damage was switched back on |
| 2026-12-15 | REQ-FAIL-015: Replace while running stops the simulation. | Product owner, Phase 4 exit demo: a replaced LED burned out again at once in the still-faulty circuit |
| 2026-12-15 | REQ-INS-011 example reworded for the compact inspector (limit shown inside the reading tile). Behaviour unchanged. | Product owner, Phase 4 exit demo |
| 2026-12-16 | REQ-INS-011: a part that leaves its circuit keeps its heat bar while it cools. | Product owner: pulled-out parts looked cold at once although the simulator keeps their heat |
| 2026-12-15 | Traceability table filled at exit review: every requirement has passing tests. | Phase 4 exit |
| 2026-12-15 | Out-of-scope note on saving damage reworded to match architecture §4.3 and ADR-010 (damage beside the document). No requirement changed. | Phase 4 design approval (open question 5) |

## Scope
Parts fail the way real ones do, and the app explains why with the real numbers. Every Phase 2 part gets ratings, which the inspector shows beside its live values. While the simulation runs, a simulation clock advances and each part heats up when it's over its rating and cools down when it's within it. Brief overloads survive; sustained ones don't. A part that fails changes electrically (an LED or resistor goes open, a shorted battery is damaged), looks and sounds damaged, and opens a "What happened?" card that says what went wrong in plain words with the actual numbers. The player can replace a damaged part, or switch permanent damage off. A fuse joins the parts bin, and the multimeter's amps range gets the fuse a real one has.

## Out of scope
- **Capacitor, transistor, IC and microcontroller failures** — those parts arrive in Phases 7a, 7b and 8, each with its own failure spec (product §4.2).
- **Step and speed controls** — Phase 7a. Phase 4's clock always runs at real time (open question 1).
- **Repair all** — Phase 6 sandbox (product REQ-SBX). Phase 4 replaces one part at a time.
- **Heat/stress overlay for the whole board, current-flow animation** — Phase 9 polish.
- **Saving damage with a circuit** — saving arrives in Phase 6. Damage is runtime state kept beside the document (architecture §4.3, ADR-010); Phase 6 decides whether saves include it.
- **Stars and "no component damaged" scoring** — Phase 5 (product decision D3).
- **Switch and button contact failure** — they are rated but don't fail in this phase (open question 4).

## Conventions
- **Rating:** the largest continuous load a part handles indefinitely: current for LEDs, diodes, the fuse and batteries; power for resistors; plus a reverse-voltage limit for LEDs and diodes. Values are in each part's folder (ADR-006).
- **Load ratio:** load ÷ rating, using current for current-rated parts and power for power-rated parts.
- **Heat:** a per-part number from 0 (cold) upward that rises while the load ratio is above 1 and falls back toward 0 below it; a part fails when heat reaches 1. The exact model is a design decision; the requirements fix its observable behavior.
- **Sim time:** the simulation clock, in seconds, which advances only while running.
- **Damaged:** a part that has failed. It stays damaged until replaced, even while stopped.
- Every E2E acceptance criterion runs in both the `desktop` and `mobile-touch` Playwright projects unless it names one input type (ADR-008).

---

## Simulation clock and heat

### REQ-SIM-018 — Simulation clock
- **Priority:** Must
- **Statement:** While running, the system shall advance a simulation clock in real time, re-solving the circuit and updating every part's heat at least 20 times per second of sim time; while stopped, the clock shall not advance.
- **Acceptance criteria:**
  - Running for 2 s of real time advances sim time by 2 s ± 5%; stopping freezes it; Reset sets it to 0.
  - The engine advances by explicit time steps (`advance(dt)`), so tests can run 10 minutes of sim time in under 5 seconds of wall time, and the same document, inputs and steps always give identical results (extends REQ-SIM-012).
  - `src/sim/` stays pure: the worker owns the real-time loop (REQ-SIM-016).

### REQ-FAIL-001 — Ratings on every part
- **Priority:** Must
- **Statement:** The system shall give every Phase 2 part a rating defined in its part folder.
- **Acceptance criteria:**
  - LEDs: 20 mA forward current, 5 V reverse voltage. 1N4001 diode: 1 A forward current, 50 V reverse voltage. Resistors: 0.25 W. Batteries: a maximum safe current per variant (9 V: 1 A; AA packs: 2 A). Pushbutton: 50 mA. Slide switch: 300 mA.
  - The conformance test fails for any part kind without ratings.
- **Notes:** Values are typical datasheet figures for hobby parts and can be tuned in design without a requirement change.

### REQ-FAIL-002 — Heat accumulates and dissipates
- **Priority:** Must
- **Statement:** While running, the system shall raise a part's heat while its load ratio is above 1 and lower it while the ratio is at or below 1, so that brief overloads survive and sustained ones fail.
- **Acceptance criteria:**
  - A part at or below its rating never fails: a 470 Ω-limited red LED on 9 V (≈ 15 mA) runs 10 min of sim time without failing (roadmap exit criterion).
  - Removing the resistor from 9 V → 470 Ω → LED burns the LED within 1 s of sim time (roadmap exit criterion).
  - An LED at 2× its rating (40 mA) survives a 0.5 s pulse and fails within 60 s if it continues.
  - Heat rises faster the bigger the overload: time to fail strictly decreases as the load ratio increases (property test).
  - After an overload ends, heat falls back to 0 within 30 s of sim time at no load.

### REQ-FAIL-003 — Stopping and Reset
- **Priority:** Must
- **Statement:** When the simulation is stopped, the system shall freeze heat; when the player presses Reset, the system shall cool every part to 0 heat but leave damaged parts damaged.
- **Acceptance criteria:**
  - Stop then Run continues from the same heat.
  - Reset cools everything and keeps damage; it is still not an undoable edit (REQ-INS-002).

## Failure modes

### REQ-FAIL-004 — LED overcurrent
- **Priority:** Must
- **Statement:** If an LED's heat reaches 1, then the system shall mark it damaged with kind `burned-out`, after which it conducts no current (open).
- **Acceptance criteria:**
  - Visible: just before failing the LED glows brighter than at its rating; on failing it flashes, a short puff of smoke rises, and the lens turns dark.
  - Electrical: the rest of the circuit re-solves with the LED open (no current through it).

### REQ-FAIL-005 — LED reverse breakdown
- **Priority:** Should
- **Statement:** The system shall model an LED's reverse breakdown at its reverse-voltage rating, so that reverse current flows above it and heats the LED like forward current.
- **Acceptance criteria:**
  - A backwards LED in 9 V → 470 Ω → LED stays dark and does not fail (≈ 8.5 mA reverse, below the rating).
  - A backwards LED straight across a 9 V battery fails within 1 s with kind `burned-out` and the card says it broke down in reverse.
- **Notes:** Open question 3.

### REQ-FAIL-006 — Diode overcurrent
- **Priority:** Must
- **Statement:** If a diode's heat reaches 1, then the system shall mark it damaged with kind `burned-out` (open).
- **Acceptance criteria:** A 1N4001 straight across a 9 V battery (forward) fails within 5 s; through 10 Ω it doesn't fail in 10 min (≈ 0.7 A).

### REQ-FAIL-007 — Resistor over power
- **Priority:** Must
- **Statement:** If a resistor's heat reaches 1, then the system shall mark it damaged with kind `burned-out` (open).
- **Acceptance criteria:**
  - Visible: while overloaded, the body glows (more as heat rises) and smokes; on failing it is charred.
  - 100 Ω across 9 V (0.81 W, 3.2×) fails within 30 s; 470 Ω across 9 V (0.17 W) never does.

### REQ-FAIL-008 — Battery short circuit
- **Priority:** Must
- **Statement:** While a battery is above its safe current, the system shall heat it and play a sizzle; if its heat reaches 1, then the system shall mark it damaged with kind `overheated`, multiplying its internal resistance by 20.
- **Acceptance criteria:**
  - A wire straight across a 9 V battery shows heat shimmer and the source-shorted notice within 0.5 s and damages the battery within 10 s.
  - A damaged 9 V battery driving 470 Ω → LED gives visibly less current than a healthy one (the inspector shows both numbers).

### REQ-FAIL-009 — Battery drain
- **Priority:** Should
- **Statement:** While running, the system shall drain each battery by the charge it delivers, lowering its voltage as it empties and reaching 0 V when flat.
- **Acceptance criteria:**
  - Capacities: 9 V 500 mAh; AA packs 2000 mAh. The inspector shows the remaining charge.
  - A 15 mA LED circuit loses less than 1% of a 9 V battery in 10 min of sim time; a steady 100 mA load for 30 min of sim time leaves 90% ± 1% of a 9 V battery.
- **Notes:** Open question 7.

### REQ-FAIL-010 — Fuse
- **Priority:** Must
- **Statement:** The system shall provide a fuse part that conducts with a small resistance and, if its heat reaches 1, blows with kind `blown` (open), protecting the rest of the circuit.
- **Acceptance criteria:**
  - Variants: 100 mA, 250 mA, 500 mA fast-blow. Two legs, placed leg by leg like a resistor (REQ-INT-004).
  - A 250 mA fuse in series with a short across a 9 V battery blows within 0.1 s and the battery is not damaged.
  - At its rating it never blows (10 min); at 2× it blows within 5 s.
  - Visible: the glass blackens and the wire inside shows a gap.
- **Notes:** A new part folder `src/parts/fuse/` (REQ-CMP-012).

### REQ-CMP-012 — Fuse part
- **Priority:** Must
- **Statement:** The system shall include the fuse as a self-contained part folder with def, model, visual and tests, listed in the bin under Protection.
- **Acceptance criteria:** Same conformance checks as every other part (REQ-CMP-001…011 conventions); nothing outside `parts/` imports it (ADR-006).

### REQ-FAIL-011 — Multimeter fuse
- **Priority:** Should
- **Statement:** The system shall give the multimeter's amps mode a 400 mA fuse; if it blows, the meter shows `FUSE` in amps mode until the player replaces it from the meter panel.
- **Acceptance criteria:** Amps probes straight across a 9 V battery blow the meter fuse within 0.1 s and the card explains that an ammeter must go in series; V, Ω and continuity still work.
- **Notes:** Replaces the "no fuse until Phase 4" note in REQ-INS-007.

## Seeing and fixing it

### REQ-FAIL-012 — Damaged parts look damaged
- **Priority:** Must
- **Statement:** The system shall draw a damaged part differently from a healthy one, and the inspector and screen reader shall say it's damaged.
- **Acceptance criteria:** Burned-out LED: dark lens. Burned-out resistor: charred body. Overheated battery: scorched case. Blown fuse: blackened glass. Each damaged part's accessible name ends with ", damaged".

### REQ-FAIL-013 — Failure sounds
- **Priority:** Should
- **Statement:** When a part fails, the system shall play a short synthesized sound for its kind (pop for LEDs and diodes, crackle for resistors, sizzle for batteries, snap for fuses), respecting the mute setting.
- **Acceptance criteria:** One sound per failure event, not repeated while it stays damaged; no sound when muted (shared with REQ-INS-009's mute).

### REQ-FAIL-014 — "What happened?" card
- **Priority:** Must
- **Statement:** When a part fails, the system shall show a "What happened?" card for it that explains the failure in plain words with the real numbers from the simulation.
- **Acceptance criteria:**
  - The card names the part (label and name), the failure kind, the peak load and the rating (e.g. "About 1.9 A flowed through LED1 — 95 times its 20 mA limit"), and how long the overload lasted in sim time.
  - It gives the likely cause and a fix for each failure kind with the numbers worked through, e.g. no current-limiting resistor: "Only the battery's own resistance limited the current: (9 V − 2 V) ÷ 3.5 Ω ≈ 2 A. A 470 Ω resistor would give about 15 mA."
  - Buttons: **Replace** (REQ-FAIL-015) and **Close**. The card doesn't stop the simulation; the rest of the circuit keeps running.
  - Several failures queue as one card each, newest first; the card is a bottom sheet on phones.
  - The card's numbers are within 2% of a hand calculation for the reference failures (LED without resistor, battery short, 100 Ω across 9 V).

### REQ-FAIL-015 — Replace a damaged part
- **Priority:** Must
- **Statement:** When the player chooses Replace on a damaged part (from the card, inspector or context menu), the system shall swap in a healthy part of the same kind and value in the same holes, with heat 0.
- **Acceptance criteria:**
  - Replace is one undoable edit; Undo brings the damaged part back.
  - Replace while running also stops the simulation, so the fault can be fixed before the new part is powered (like unplugging the battery before swapping a part). Replacing the meter fuse does not stop it.
  - Undo and redo of other edits never repair or damage a part: damage is something that happened, not an edit (open question 5).

### REQ-FAIL-016 — Permanent damage setting
- **Priority:** Must
- **Statement:** Where the player has switched permanent damage off in Settings, the system shall keep heating parts and show the same warning visuals and card, worded "would have burned out", but leave the part working and let it cool down.
- **Acceptance criteria:**
  - Setting persisted under `bbl.damage.enabled` (default on); changing it doesn't change existing damage.
  - With damage off, the no-resistor LED shows the card within 1 s and keeps lighting.
  - Turning damage back on while running: a part still past its limit fails at once (a real card, not "would have"); a part no longer overloaded and only cooling down is not damaged.

### REQ-INS-011 — Limits in the inspector
- **Priority:** Must
- **Statement:** While running, the inspector shall show each rated value beside its limit and a heat bar for the selected part.
- **Acceptance criteria:**
  - E.g. a Current reading of "14.9 mA" with "of 20 mA" and a bar beside it; amber from 80% of the limit, red above it.
  - A heat bar from cool to failing; a damaged part shows its damage kind instead of live values.
  - A part that still has heat keeps its heat bar while it cools, even when it is not plugged in or not part of a complete circuit (it has no live values then); the bar goes when the heat reaches 0.
  - Stopped, the inspector still lists the ratings.
- **Notes:** Roadmap scope entry of 2026-12-15.

### REQ-FAIL-017 — Stress warning on the board
- **Priority:** Should
- **Statement:** While a part is above its rating, the system shall show a warning on the board at the part (a pulsing amber outline, turning red as heat passes 0.5).
- **Acceptance criteria:** The 2× LED shows the warning within 0.2 s of sim time; it disappears within 1 s after the overload ends.

## Quality

### REQ-FAIL-018 — Every failure mode is reproducible in tests
- **Priority:** Must
- **Statement:** The system shall have, for each in-scope failure mode, a unit test that reproduces it from a document, and an E2E test for the LED and battery-short cases.
- **Acceptance criteria:** `sim:demo` gains failure checks (no-resistor LED within 1 s, 470 Ω LED survives 10 min, fuse protects a shorted battery).

### REQ-FAIL-019 — Performance with the clock running
- **Priority:** Must
- **Statement:** While running, the system shall keep the board responsive: a circuit of 30 parts advances in real time with interaction latency within REQ-NFR budgets on the reference phone profile.
- **Acceptance criteria:** A 30-part benchmark circuit runs 60 s of sim time in under 6 s of worker time in CI; the main thread never blocks for more than 50 ms because of simulation messages.

---

## Open questions (proposed answers in **bold**)
1. **Clock speed:** sim time runs at real time; no speed control until Phase 7a. **Yes.**
2. **How harsh:** at or below rating never fails; 2× fails within 60 s but survives a 0.5 s pulse; no resistor fails within 1 s. **Yes** — forgiving enough to experiment, fast enough to teach.
3. **Backwards LED:** model reverse breakdown at 5 V, so a backwards LED with a resistor just stays dark (a common beginner mistake that Phase 5 catches with a hint) and only fails when reverse-driven hard. **Yes.**
4. **Switches and buttons:** rated, shown in the inspector, but they don't fail in Phase 4. **Yes** — their failures are rare in practice and hard to show.
5. **Undo and damage:** damage isn't undone by Undo (it happened); Replace is undoable. **Yes.**
6. **Damage off:** parts heat, warn and show the card ("would have burned out") but keep working. **Yes.**
7. **Battery drain:** Should, with realistic capacities so normal play never notices it. **Keep as Should**; drop it if design shows it complicates determinism.
8. **Meter fuse:** Should, 400 mA. **Yes** — "ammeter across a battery" is a classic real mistake worth teaching.

## Traceability

| REQ ID | Priority | Design section | Tasks | Tests | Status |
|---|---|---|---|---|---|
| REQ-SIM-018 | Must | design §6, §8 | T4, T6 | `src/sim/engine.test.ts`, `src/sim/thermal/failures.test.ts`, `src/store/simBridge.test.ts`, `src/worker/clock.test.ts`, `src/worker/handler.test.ts` | Done |
| REQ-FAIL-001 | Must | design §3 | T1 | `src/catalog/conformance.test.ts`, `src/catalog/junction.test.ts` | Done |
| REQ-FAIL-002 | Must | design §4, §5, §6 | T2, T4 | `src/sim/engine.test.ts`, `src/sim/thermal/failures.test.ts`, `src/sim/thermal/heat.test.ts` | Done |
| REQ-FAIL-003 | Must | design §6, §9 | T4, T7 | `src/sim/engine.test.ts`, `src/store/simBridge.test.ts`, `src/worker/handler.test.ts`, `src/worker/host.test.ts` | Done |
| REQ-FAIL-004 | Must | design §6, §10 | T4, T10 | `src/parts/led/visual.test.tsx`, `src/sim/thermal/failures.test.ts`, `src/worker/clock.test.ts`, `tests/e2e/failure.spec.ts` | Done |
| REQ-FAIL-005 | Should | design §7, §6 | T3, T4 | `src/catalog/junction.test.ts`, `src/sim/thermal/failures.test.ts`, `src/ui/failureText.test.ts` | Done |
| REQ-FAIL-006 | Must | design §6 | T4 | `src/sim/thermal/failures.test.ts` | Done |
| REQ-FAIL-007 | Must | design §6, §10 | T4, T10 | `src/parts/resistor/visual.test.tsx`, `src/sim/thermal/failures.test.ts` | Done |
| REQ-FAIL-008 | Must | design §6, §10 | T4, T10 | `src/parts/battery/visual.test.tsx`, `src/sim/thermal/failures.test.ts`, `tests/e2e/failure.spec.ts` | Done |
| REQ-FAIL-009 | Should | design §4, §5, §6 | T2, T4 | `src/sim/thermal/charge.test.ts`, `src/sim/thermal/failures.test.ts` | Done |
| REQ-FAIL-010 | Must | design §3, §6, §10 | T5, T10 | `src/parts/fuse/fuse.test.ts`, `src/parts/fuse/visual.test.tsx`, `src/ui/failureText.test.ts` | Done |
| REQ-CMP-012 | Must | design §3, §6 | T5 | `src/catalog/catalog.test.ts`, `src/parts/fuse/fuse.test.ts`, `tests/e2e/bin.spec.ts` | Done |
| REQ-FAIL-011 | Should | design §3, §6, §11 | T5, T9 | `src/sim/instruments/meter.test.ts`, `src/store/simBridge.test.ts`, `src/ui/failureText.test.ts`, `src/ui/format.test.ts`, `src/worker/host.test.ts`, `tests/e2e/meter.spec.ts` | Done |
| REQ-FAIL-012 | Must | design §9, §10 | T7, T10 | `src/parts/battery/visual.test.tsx`, `src/parts/fuse/visual.test.tsx`, `src/parts/led/visual.test.tsx`, `src/parts/resistor/visual.test.tsx`, `tests/e2e/failure.spec.ts` | Done |
| REQ-FAIL-013 | Should | design §12 | T11 | `src/audio/failSounds.test.ts` | Done |
| REQ-FAIL-014 | Must | design §11 | T8, T9 | `src/store/simBridge.test.ts`, `src/ui/failureText.test.ts`, `src/worker/host.test.ts`, `tests/e2e/failure.spec.ts` | Done |
| REQ-FAIL-015 | Must | design §9, §11 | T7, T9 | `src/circuit/commands.test.ts`, `src/sim/engine.test.ts`, `src/store/simBridge.test.ts`, `src/worker/handler.test.ts`, `src/worker/host.test.ts`, `tests/e2e/failure.spec.ts` | Done |
| REQ-FAIL-016 | Must | design §6, §9, §11 | T4, T7, T9 | `src/sim/engine.test.ts`, `src/store/simBridge.test.ts`, `src/ui/failureText.test.ts`, `src/worker/handler.test.ts`, `src/worker/host.test.ts`, `tests/e2e/failure.spec.ts` | Done |
| REQ-INS-011 | Must | design §11 | T9 | `src/ui/format.test.ts`, `src/ui/inspectorValues.test.ts`, `tests/e2e/inspector.spec.ts` | Done |
| REQ-FAIL-017 | Should | design §10 | T10 | `src/render/stress.test.ts` | Done |
| REQ-FAIL-018 | Must | design §14 | T12 | `tests/unit/simDemo.test.ts` | Done |
| REQ-FAIL-019 | Must | design §8, §14 | T6, T12 | `src/sim/perf.test.ts` | Done |
