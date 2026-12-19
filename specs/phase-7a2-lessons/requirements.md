# Phase 7a2 — Chapters 5–8: Requirements

**Status:** Approved 2026-12-16 (with the Phase 7a requirements, open questions 1–9 as proposed). Design starts when Phase 7a is Complete.
**Roadmap entry:** [roadmap.md](../roadmap.md#phase-7a2--chapters-58)
**Last updated:** 2026-12-16

## Changelog
| Date | Change | Reason |
|---|---|---|
| 2026-12-16 | Moved from the Phase 7a requirements (drafted and approved there) when the phase was split. IDs unchanged. | Phase 7a open question 1 |

## Scope
Chapters 5–8 — voltage dividers, sensors, diodes (including an AND gate built from two diodes) and capacitors — built on the Phase 7a parts, sliders, scope and Pause/Step/speed controls. Adds objectives that check behaviour over time, five mistake detectors, 16 lessons and two end-to-end lessons. Conventions are those of the [Phase 7a requirements](../phase-7a-transient/requirements.md#conventions) and of Phase 5 (REQ-LES-001…025).

## Out of scope
- `frequency` objectives — Phase 7b.
- Any part, instrument or control not in Phase 7a.

## Requirements

### REQ-LES-026 — Objectives over time
- **Priority:** Must
- **Statement:** The system shall add the objective kinds `after-event` and `scope-capture`, and extend `conditional` to slider inputs:
  - `after-event` — after an input event (a button released, a switch moved), a nested objective holds for at least a minimum sim time and/or stops holding within a maximum (e.g. "LED1 stays lit 2–4 s after S1 is released").
  - `scope-capture` — the player's scope shows a role's pin on a given channel with peak-to-peak in [min, max] (teaches using the scope, as `meter-reading` teaches the meter).
  - `conditional` accepts slider states as cases (e.g. LDR at "dark" and at "bright", pot at 0% and 100%); a lesson names which values count as each case.
- **Acceptance criteria:**
  - Each kind has met, not-met and edge-value unit tests, using sim time from snapshots, not wall time, so tests at any speed agree.
  - `after-event` shows a live readout in the lesson panel ("LED1 stayed lit 1.4 s, need 2–4 s").
  - The validator still rejects `frequency` with "not available yet" (moved to Phase 7b).

### REQ-LES-027 — New mistake detectors
- **Priority:** Must
- **Statement:** The system shall add these detectors (REQ-LES-014 rules), each with met and not-met tests:
  1. **Electrolytic backwards** — reverse-biased by more than 0.5 V while running.
  2. **Pot as two-leg resistor** — the wiper isn't connected, so the knob does nothing.
  3. **Zener backwards** — a Zener meant to regulate is forward-biased, so its output sits near 0.7 V.
  4. **No resistor with the pot** — an LED is in series with only a pot, so turning it to one end burns the LED (shown before it burns, once the knob passes 80% load).
  5. **Scope probe not on the part** — a `scope-capture` objective's role pin isn't on the probe's node after 5 s of running.

### REQ-LES-028 — Chapters 5–8
- **Priority:** Must
- **Statement:** The system shall ship these 16 lessons, each with intro, objectives or steps, three hints with a ghost layout, a recap with the player's numbers, the listed detectors and the fixtures of REQ-LES-008 (driving sliders and events for conditional and timed objectives).

| Id | Title | The one idea | Objectives (summary) | Detectors |
|---|---|---|---|---|
| 5.1 | Splitting the voltage | Two equal resistors halve the voltage | Steps: battery locked; build two 1 kΩ in series; meter reads 4.3–4.7 V at the middle | one strip |
| 5.2 | Uneven split | Bigger resistor, bigger share: Vout = V × R2 ÷ (R1 + R2) | Midpoint reads 2.6–3.2 V, resistors from 220 Ω–4.7 kΩ | one strip |
| 5.3 | The potentiometer | A pot is a divider you can turn | Meter on the wiper; conditional: pot at 0% reads under 0.5 V, at 100% over 8.5 V | pot as two-leg |
| 5.4 | Dimmer | A pot sets the current; a fixed resistor keeps it safe | Conditional: pot at one end LED1 under 2 mA, at the other 10–20 mA; no damage | no resistor with pot, LED backwards |
| 6.1 | Meet the LDR | Light changes its resistance | Steps (unpowered): meter in Ω across the LDR; read it dark, then bright | — |
| 6.2 | A light meter | An LDR in a divider turns light into a voltage | Conditional: dark output over 6 V, bright under 2 V | one strip |
| 6.3 | Night-light | An LDR across the LED steals its current when bright | Conditional: LED1 lit when dark, dark when bright; no damage (no transistor yet; Chapter 9 builds a better one) | LED backwards |
| 6.4 | Warm warning | A thermistor's resistance falls as it warms | Conditional: at 0 °C LED1 under 2 mA, at 60 °C over 5 mA; no damage | LED backwards |
| 7.1 | The diode's drop | A diode passes current one way and takes about 0.7 V | Diode in series with LED1, LED1 lit; meter across the diode reads 0.6–0.8 V | LED backwards |
| 7.2 | Protection diode | A diode stops a backwards battery from doing harm | Steps: add the diode; flip the battery; LED1 stays dark and nothing is damaged; flip back, it lights | — |
| 7.3 | Holding steady | A Zener holds its voltage while the supply changes | Bench supply; conditional: supply at 8 V and at 12 V, Zener output 4.8–5.4 V | Zener backwards |
| 7.4 | An AND gate from diodes | Two diodes and a resistor make AND | Two slide switches as inputs; LED1 lit only when both are on; tries all four cases | LED backwards |
| 8.1 | Charging up | A capacitor fills slowly through a resistor | Steps: 10 kΩ + 1000 µF; watch the meter rise; reads over 5.7 V (one τ) then over 8.5 V | electrolytic backwards |
| 8.2 | Fade out | A charged capacitor keeps an LED lit after the button lets go | After S1 released, LED1 stays lit at least 1 s; no damage | electrolytic backwards, LED backwards |
| 8.3 | The oscilloscope | The scope draws voltage over time | Steps: open the scope, probe the capacitor, press and release S1; scope capture Vpp over 3 V | scope probe not on part, electrolytic backwards |
| 8.4 | Pick the time | τ = R × C sets how long | LED1 stays lit 2–4 s after S1 is released, from a choice of R and C; no damage | electrolytic backwards |

- **Acceptance criteria:**
  - Every lesson loads without validation errors and passes REQ-LES-008 (≥ 2 distinct solutions, ≥ 1 near miss, through the real engine).
  - Text follows product D1, REQ-LES-025 and the guidelines' text rules; the first lesson that uses each new action (turning a pot, moving a slider, Pause/Step/speed, the scope, flipping a capacitor) says how for touch and mouse.
  - Each recap explains the physics with the player's numbers (e.g. 5.2: 9 V × 470 ÷ (1000 + 470) = 2.88 V; 8.4: τ = 22 kΩ × 100 µF = 2.2 s).
  - Lessons with timed objectives play correctly at any speed (fixtures run at 1× and 10×).
- **Notes:** Titles, part choices and ranges can be tuned in design without a requirement change; adding or removing a lesson is a change here.

### REQ-LES-029 — End-to-end lesson
- **Priority:** Must
- **Statement:** The system shall have E2E tests that play lessons 5.4 and 8.3 start to finish on desktop and mobile-touch.
- **Acceptance criteria:** 5.4: turn the pot both ways by drag (mouse) and touch, see both cases tick, finish with 2 stars. 8.3: open the scope, place the probe, press and release the button, see the curve, finish.

## Traceability

| REQ ID | Priority | Design section | Tasks | Tests | Status |
|---|---|---|---|---|---|
| REQ-LES-026 | Must | | | | Not started |
| REQ-LES-027 | Must | | | | Not started |
| REQ-LES-028 | Must | | | | Not started |
| REQ-LES-029 | Must | | | | Not started |
