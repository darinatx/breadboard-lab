# Phase 2 — Simulation engine core (DC): Requirements

**Status:** Approved 2026-12-14
**Roadmap entry:** [roadmap.md](../roadmap.md#phase-2--simulation-engine-core-dc)
**Last updated:** 2026-12-14

## Changelog
| Date | Change | Reason |
|---|---|---|
| 2026-12-14 | Initial draft | Phase 2 start |
| 2026-12-14 | Approved. | Product owner |
| 2026-12-14 | REQ-CMP-005: 73 → 61 values, multipliers 10⁰…10⁴. The old wording (×10⁵) ran to 8.2 MΩ and listed 1 MΩ twice; the stated range 10 Ω–1 MΩ is unchanged. | Arithmetic error found by the conformance test (T8) |
| 2026-12-15 | REQ-CMP-007: reverse blocking checked at −4 V instead of −5 V; R8 expects ≈ 8.2 mA reverse through the 5 V breakdown. | Phase 4 REQ-FAIL-005 (LED reverse breakdown at its 5 V rating) contradicted both; product owner chose to keep 5 V breakdown |
| 2026-12-15 | REQ-SIM-007: dead-end branches must not stop convergence (new acceptance criterion). | Phase 3 exit demo: with an LED left dangling behind an open button, the solver failed to converge in Chrome (Node passed), so Ω mode read OL across a 1 kΩ resistor |

## Scope
A headless DC simulation engine (`src/sim/`) that turns a circuit document (parts with pins in holes, plus wires) into a netlist and solves it with Modified Nodal Analysis and Newton–Raphson, robustly enough that no wiring can crash it. The part-folder format (ADR-006) and the first parts: batteries, resistors, diodes, LEDs, a slide switch and a pushbutton. The engine runs in a Web Worker behind a typed message protocol (ADR-002).

## Out of scope
- Placing parts or wires in the UI, play/pause/step and speed, instruments (Phase 3). Phase 2 circuits are built in code and test fixtures.
- Part visuals (Phase 3). Part folders in this phase have `def.ts` and `model.ts`; `visual.tsx` becomes required in Phase 3.
- Ratings, heat and damage (Phase 4). Diode and LED reverse breakdown is not modelled yet: reverse current stays tiny.
- Capacitors, transients and time-dependent behavior (Phase 7a). Each solve is a DC operating point.
- Saving circuits (Phase 6).

## Conventions
- **Units:** SI throughout (V, A, Ω, W).
- **Current sign:** for a two-terminal part, `current` is positive flowing into its first pin and out of its second (resistor pin 1→2, diode/LED anode→cathode). For a battery, positive current flows *out of* `+` through the external circuit.
- **Power:** `power` is power dissipated in the part (always ≥ 0 for passive parts). For a battery it's the power delivered to the external circuit; its internal heating is reported separately as `internalPower`.
- **"Within X%"** compares a reading against the expected value: |reading − expected| ≤ X% × |expected|.

---

## Part folders and catalog (REQ-CMP)

### REQ-CMP-001 — Part folder format
- **Priority:** Must
- **Statement:** The system shall define each component kind in its own folder under `src/parts/<kind>/`, containing a definition (`def.ts`) and an electrical model (`model.ts`), each created with `definePart` / `defineModel`.
- **Acceptance criteria:**
  - Every Phase 2 component kind (battery, resistor, diode, led, slide-switch, pushbutton) has such a folder.
  - A definition declares: kind, category, display name, description, pins (id, label), variants (each with a permanent `defId` and parameters) and interactive inputs where relevant. Ratings fields may be present but are unused until Phase 4.

### REQ-CMP-002 — Folders are discovered automatically
- **Priority:** Must
- **Statement:** The system shall discover part folders automatically, so that adding a component kind needs no change to any file outside its folder.
- **Acceptance criteria:**
  - **Given** a test-only fixture part folder (a two-terminal "ohmic test part" with a resistance parameter) placed in the test fixtures parts directory, **when** the catalog is built in test mode, **then** the part is registered and simulates correctly in a circuit (Ohm's law within 0.1%), with no other file changed to include it.
  - The fixture part is never included in a production build.
  - Lookups of an unknown `defId` or kind return an error result, never throw.

### REQ-CMP-003 — Conformance check for every part
- **Priority:** Must
- **Statement:** The system shall check every registered part folder for completeness and basic electrical sanity.
- **Acceptance criteria:**
  - For every registered kind: both files are present, the kind names match, the model's terminals match the definition's pins, every variant has a unique permanent `defId`, and numeric parameters are finite.
  - For every variant: placed alone across a 9 V battery through 1 kΩ, a solve completes with status `ok`, no NaN or infinite values, and a KCL residual below 1 nA at every node.

### REQ-CMP-004 — Batteries
- **Priority:** Must
- **Statement:** The system shall provide batteries as an ideal voltage source in series with an internal resistance: 9 V (1.5 Ω), AA ×2 pack (3.0 V, 0.3 Ω) and AA ×4 pack (6.0 V, 0.6 Ω), with `+` and `−` pins.
- **Acceptance criteria:**
  - Open-circuit terminal voltage equals the nominal voltage within 0.1%.
  - With a 100 Ω load, terminal voltage equals V × 100 / (100 + R_int) within 0.1%.
  - Readings include `current` (out of `+`), terminal voltage, `power` delivered, and `internalPower` (I² × R_int).

### REQ-CMP-005 — Resistors
- **Priority:** Must
- **Statement:** The system shall provide resistors in every E12 value from 10 Ω to 1 MΩ (61 values), each a variant with its own `defId` (e.g. `resistor-470`).
- **Acceptance criteria:**
  - Exactly 61 resistor variants exist, matching the E12 series (10, 12, 15, 18, 22, 27, 33, 39, 47, 56, 68, 82 × 10⁰…10⁴, plus 1 MΩ).
  - Across 9 V for each value, current = V_terminal / R within 0.1%, and `power` = I² R within 0.1%.

### REQ-CMP-006 — Standard diode
- **Priority:** Must
- **Statement:** The system shall provide a general-purpose silicon diode (1N4001-like) with `anode` and `cathode` pins, modelled by the Shockley equation with series resistance.
- **Acceptance criteria:**
  - Forward voltage at 10 mA is 0.70 V ± 0.03 V; at 1 mA it is lower than at 10 mA, and at 100 mA higher.
  - With −5 V across it, |current| < 1 µA.

### REQ-CMP-007 — LEDs
- **Priority:** Must
- **Statement:** The system shall provide 5 mm LEDs in red, yellow, green, blue and white with `anode` and `cathode` pins, and forward voltages at 20 mA of 2.0, 2.1, 2.2, 3.0 and 3.1 V respectively.
- **Acceptance criteria:**
  - For each color, the forward voltage at 20 mA is the nominal value ± 0.05 V, and forward voltage rises with current.
  - With −4 V across an LED, |current| < 1 µA. (Beyond −5 V it breaks down: REQ-FAIL-005.)
  - Readings include `brightness` = forward current / 20 mA (0 when current ≤ 0, not capped) and `lit` = forward current ≥ 0.5 mA.

### REQ-CMP-008 — Slide switch
- **Priority:** Must
- **Statement:** The system shall provide a single-pole, double-throw slide switch with pins `a`, `common` and `b` and an input `position` (`a` or `b`, default `a`), connecting `common` to the selected throw through 0.05 Ω and leaving the other throw open.
- **Acceptance criteria:**
  - In position `a`, the resistance common↔a is 0.05 Ω (within 1%) and common↔b carries < 1 nA with 9 V across it; vice versa in position `b`.

### REQ-CMP-009 — Pushbutton
- **Priority:** Must
- **Statement:** The system shall provide a momentary four-leg tactile pushbutton with pins `1a`, `1b`, `2a`, `2b`, where `1a`–`1b` and `2a`–`2b` are always joined internally (0.05 Ω), and an input `pressed` (default false) that joins side 1 to side 2 through 0.05 Ω while true.
- **Acceptance criteria:**
  - Released: `1a`↔`1b` is 0.05 Ω; side 1 ↔ side 2 carries < 1 nA with 9 V across it.
  - Pressed: side 1 ↔ side 2 is 0.05 Ω (within 1%).

## Netlist (REQ-SIM)

### REQ-SIM-001 — Building the netlist
- **Priority:** Must
- **Statement:** The system shall build a netlist from a circuit document by merging each board net (Phase 1) with every other board net joined by a wire, assigning each inserted pin to the merged node of its hole.
- **Acceptance criteria:**
  - Two pins in the same 5-hole strip share a node; pins in different strips joined by a wire share a node; pins in strips joined only through a part do not.
  - With split rails on, the two halves of a rail are different nodes unless a wire joins them.
  - Node ids are dense integers; for each node the netlist lists the holes it contains.
  - Building is deterministic: the same document gives an identical netlist.

### REQ-SIM-002 — Parts that aren't fully inserted
- **Priority:** Must
- **Statement:** If any pin of a part is not in a hole, then the system shall leave that part out of the solve and report a `part-not-inserted` diagnostic naming the part.
- **Acceptance criteria:**
  - A resistor with one pin unplaced gets no reading other than `complete: false`, and the diagnostic lists its part id.
  - Invalid hole keys in a document are reported as `invalid-hole` diagnostics and treated as not inserted; they never throw.

### REQ-SIM-003 — Reference node (ground)
- **Priority:** Must
- **Statement:** The system shall use the `−` terminal node of the first power source (by part id order) as 0 V; each electrically separate island with a source gets its own reference at its first source's `−` node (product decision D2).
- **Acceptance criteria:**
  - In a single-battery circuit, the battery `−` node reads 0 V and `+` reads its terminal voltage.
  - Two separate battery circuits on one board each read correctly relative to their own `−`.
  - If the document has no power source, the snapshot status is `no-circuit` and every node reads 0 V.

### REQ-SIM-004 — Complete-circuit flag
- **Priority:** Must
- **Statement:** The system shall mark each part `complete: true` only if it lies on a closed path through the circuit and its island contains a power source; otherwise `complete: false`.
- **Acceptance criteria:**
  - In 9 V → 470 Ω → LED → back to 9 V, every part is complete.
  - A resistor with one end in an otherwise empty strip is not complete.
  - A circuit with no battery: no part is complete.

## Solving (REQ-SIM)

### REQ-SIM-005 — Accuracy on reference circuits (GAC-1)
- **Priority:** Must
- **Statement:** The system shall solve the reference circuits below to within 2% of the hand-calculated values.
- **Acceptance criteria:** each row is one test; hand calculations use the nominal battery voltage and internal resistance, and the nominal diode/LED forward voltage.

| # | Circuit | Expected (hand calculation) |
|---|---|---|
| R1 | 9 V → 470 Ω → red LED | I = (9 − 2.0) / (470 + 1.5) = 14.85 mA; LED lit |
| R2 | 9 V across 10 kΩ + 10 kΩ divider | V_mid = 9 × 10 000 / 20 001.5 = 4.4997 V |
| R3 | 9 V → 1 kΩ → (2.2 kΩ ∥ 4.7 kΩ) | I = 9 / 2500.05 = 3.5999 mA; V across the pair = 5.3946 V |
| R4 | Wire directly across a 9 V battery | I = 9 / 1.5 = 6.000 A; terminal voltage ≈ 0 V |
| R5 | Two 9 V batteries in series → 1 kΩ | I = 18 / 1003 = 17.946 mA |
| R6 | 9 V → 1 kΩ → diode (forward) | I = (9 − 0.7) / 1001.5 = 8.288 mA |
| R7 | AA ×4 → 330 Ω → green LED | I = (6 − 2.2) / 330.6 = 11.49 mA |
| R8 | 9 V → 470 Ω → red LED reversed | 5 V breakdown (REQ-FAIL-005): I ≈ (9 − 5.13) / 471.5 = 8.22 mA reverse; LED not lit |
| R9 | 9 V → pushbutton → 470 Ω → red LED | released: \|I\| < 1 µA; pressed: as R1 |
| R10 | 9 V → slide switch (common) → throw a: 1 kΩ, throw b: 2.2 kΩ, both returning to `−` | position a: I = 8.987 mA; position b: I = 4.088 mA |
| R11 | 9 V → 1 kΩ with its far end in an empty strip | \|I\| < 1 nA; resistor not complete |
| R12 | 9 V and AA ×2 in parallel (`+` to `+`, `−` to `−`) | circulating I = (9 − 3) / (1.5 + 0.3) = 3.333 A |

### REQ-SIM-006 — Nonlinear convergence and fallbacks
- **Priority:** Must
- **Statement:** The system shall solve circuits with diodes and LEDs using Newton–Raphson with junction-voltage limiting and damping; if that fails to converge, it shall retry with gmin stepping and then source stepping; and if those fail, it shall report `not-converged`, keep the last good solution, and never throw.
- **Acceptance criteria:**
  - All reference circuits converge with status `ok` without needing a fallback.
  - Convergence means every node voltage changes by less than 1 µV + 10⁻⁶ × |V| between iterations and the KCL residual is below 1 nA at every node.
  - A test that forces Newton–Raphson to fail (iteration limit 1) shows the fallback chain running, ending in `ok` or `not-converged`, with a matching diagnostic.

### REQ-SIM-007 — Floating nodes and singular systems
- **Priority:** Must
- **Statement:** The system shall keep the system of equations solvable when nodes float or parts connect only to themselves, by adding a 10⁻¹² S conductance from every node to the reference.
- **Acceptance criteria:**
  - Circuits with floating parts, parts whose pins all share one node, and parts in islands with no source all solve without error, and every reported value is finite.
  - The added conductance changes reference-circuit results by less than 0.01%.
  - Parts on a dead-end branch (one that carries no current because removing it splits the circuit, such as an LED whose other leg meets only an open button) never stop the solve from converging: with the button open, every combination of a 100 Ω–100 kΩ resistor, each LED color and either LED direction converges, and Ω mode reads the resistor within 0.1%.

### REQ-SIM-008 — Kirchhoff's current law holds
- **Priority:** Must
- **Statement:** When a solve reports status `ok`, the currents into every node shall sum to zero.
- **Acceptance criteria:**
  - For every reference circuit and every fuzz case with status `ok`, the summed current at each node is below 1 nA in magnitude (or 10⁻⁶ of the largest current in the circuit, whichever is larger).

### REQ-SIM-009 — No crash on any wiring (GAC-3)
- **Priority:** Must
- **Statement:** The system shall return a result for any circuit document without throwing, producing NaN or infinite values, or taking excessive time.
- **Acceptance criteria:**
  - A property-based test of 1,000 random documents (up to 40 parts of any Phase 2 kind, including the fixture part, with pins in random holes, repeated holes, unplaced pins and invalid hole keys; up to 40 random wires including wires to the same hole; random inputs; split rails on or off) never throws, never reports NaN or infinity, and finishes each solve within 200 ms.
  - The test uses a fixed seed and prints the seed and shrunk counterexample on failure.

### REQ-SIM-010 — Shorted sources are diagnosed
- **Priority:** Should
- **Statement:** If a power source's `+` and `−` are in the same node, then the system shall report a `source-shorted` diagnostic naming it.
- **Acceptance criteria:**
  - Circuit R4 reports `source-shorted` for the battery; R1 reports none.

### REQ-SIM-011 — Interactive inputs
- **Priority:** Must
- **Statement:** When an interactive input changes (pushbutton `pressed`, switch `position`), the system shall re-solve without rebuilding the netlist and report the new results in the next snapshot.
- **Acceptance criteria:**
  - Pressing then releasing the pushbutton in R9 switches the LED current between R1's value and < 1 µA.
  - Setting an input that doesn't exist on a part, or on an unknown part id, returns an error result and leaves the circuit unchanged.

### REQ-SIM-012 — Snapshot contents
- **Priority:** Must
- **Statement:** The system shall report each solve as a snapshot containing: a revision number, status (`ok`, `not-converged`, `no-circuit`), node voltages, and for each part its pin voltages, `current`, `power`, `complete`, and model-specific outputs (e.g. LED `brightness` and `lit`), plus the list of diagnostics.
- **Acceptance criteria:**
  - Every part in the document appears in the snapshot, including excluded ones (with `complete: false`).
  - Values follow the Conventions above.
  - Solving the same document and inputs twice gives identical snapshots (determinism).

### REQ-SIM-013 — Solve time
- **Priority:** Should
- **Statement:** The system shall solve typical circuits fast enough to recompute on every edit.
- **Acceptance criteria:**
  - A generated 100-part circuit (resistors and LEDs in a ladder across rails, 9 V) builds and solves in under 20 ms (median of 10 runs) under Vitest on the development machine.

## Worker (REQ-SIM)

### REQ-SIM-014 — Engine in a Web Worker
- **Priority:** Must
- **Statement:** The system shall run the engine in a Web Worker that accepts `load` (document + revision) and `setInput` messages and replies with `snapshot` messages carrying the revision they were computed for; the main-thread host shall ignore snapshots older than the latest revision it sent.
- **Acceptance criteria:**
  - In a browser (E2E, via a development-only harness page), loading R1 into the worker returns a snapshot whose LED current is within 2% of 14.85 mA, and pressing the pushbutton in R9 via `setInput` returns the updated current.
  - Unit test with an in-process host: if snapshots for revisions 3 and then 2 arrive, only revision 3 is delivered.
  - Messages are typed and include a protocol version; a message with an unknown type or version gets an `error` reply and doesn't stop the worker.

### REQ-SIM-015 — Worker failure recovery
- **Priority:** Should
- **Statement:** If the worker crashes, then the host shall start a new worker, reload the latest document and inputs, and report a non-fatal `worker-restarted` event.
- **Acceptance criteria:**
  - Unit test with a simulated worker crash: the host creates a new worker, re-sends the latest `load` and inputs, and emits `worker-restarted` once.

### REQ-SIM-016 — Engine stays pure
- **Priority:** Must
- **Statement:** The engine (`src/sim/`), the catalog (`src/catalog/`) and part `def.ts`/`model.ts` files shall not use UI code or browser APIs.
- **Acceptance criteria:**
  - `npm run check` passes with the Phase 0 boundary lint rules and `tsconfig.pure.json` covering these paths (REQ-NFR-002, REQ-NFR-003).
  - The engine test suite runs under Node with no DOM environment.

### REQ-SIM-017 — Headless demo
- **Priority:** Should
- **Statement:** The system shall provide `npm run sim:demo`, which solves every reference circuit and prints each expected value, the engine's value and the percentage difference.
- **Acceptance criteria:**
  - The command exits 0 and prints one line per reference circuit, each marked pass or fail against REQ-SIM-005's tolerance.

---

## Traceability

| REQ ID | Priority | Design section | Tasks | Tests | Status |
|---|---|---|---|---|---|
| REQ-CMP-001 | Must | design §4.1, §4.2 | T2, T4 | src/catalog/catalog.test.ts, src/catalog/conformance.test.ts | Passing |
| REQ-CMP-002 | Must | design §4.3 | T2 | src/catalog/catalog.test.ts | Passing |
| REQ-CMP-003 | Must | design §4.4 | T8 | src/catalog/conformance.test.ts, src/catalog/catalog.test.ts | Passing |
| REQ-CMP-004 | Must | design §5.1 | T4 | src/parts/battery/battery.test.ts | Passing |
| REQ-CMP-005 | Must | design §5.1 | T4 | src/parts/resistor/resistor.test.ts | Passing |
| REQ-CMP-006 | Must | design §5.1, §5.2 | T4 | src/parts/diode/diode.test.ts | Passing |
| REQ-CMP-007 | Must | design §5.1, §5.2 | T4 | src/parts/led/led.test.ts | Passing |
| REQ-CMP-008 | Must | design §5.1 | T4 | src/parts/slide-switch/slide-switch.test.ts | Passing |
| REQ-CMP-009 | Must | design §5.1 | T4 | src/parts/pushbutton/pushbutton.test.ts | Passing |
| REQ-SIM-001 | Must | design §3, §6 | T1, T5 | src/sim/netlist/build.test.ts | Passing |
| REQ-SIM-002 | Must | design §6 | T5 | src/sim/netlist/build.test.ts | Passing |
| REQ-SIM-003 | Must | design §6 | T5 | src/sim/analysis/topology.test.ts | Passing |
| REQ-SIM-004 | Must | design §6 | T5 | src/sim/analysis/topology.test.ts, src/sim/reference/reference.test.ts | Passing |
| REQ-SIM-005 | Must | design §5, §7 | T8 | src/sim/reference/reference.test.ts | Passing |
| REQ-SIM-006 | Must | design §7 | T3, T6 | src/sim/analysis/solve.test.ts, src/sim/reference/reference.test.ts | Passing |
| REQ-SIM-007 | Must | design §7 | T6 | src/sim/analysis/solve.test.ts, src/sim/reference/reference.test.ts | Passing |
| REQ-SIM-008 | Must | design §7 | T6, T8 | src/sim/reference/reference.test.ts, src/sim/fuzz.test.ts | Passing |
| REQ-SIM-009 | Must | design §7, §10 | T8 | src/sim/fuzz.test.ts | Passing |
| REQ-SIM-010 | Should | design §6 | T5 | src/sim/reference/reference.test.ts | Passing |
| REQ-SIM-011 | Must | design §8 | T7 | src/sim/engine.test.ts | Passing |
| REQ-SIM-012 | Must | design §8 | T7 | src/sim/engine.test.ts | Passing |
| REQ-SIM-013 | Should | design §7 | T8 | src/sim/perf.test.ts | Passing |
| REQ-SIM-014 | Must | design §9 | T9 | src/worker/handler.test.ts, src/worker/host.test.ts, tests/e2e/sim-worker.spec.ts | Passing |
| REQ-SIM-015 | Should | design §9 | T9 | src/worker/host.test.ts | Passing |
| REQ-SIM-016 | Must | design §2 | T1 | tests/unit/boundaries.test.ts, npm run check | Passing |
| REQ-SIM-017 | Should | design §2, §11 | T10 | tests/unit/simDemo.test.ts | Passing |
