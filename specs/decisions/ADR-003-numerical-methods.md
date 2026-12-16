# ADR-003: Numerical methods — MNA, dense LU, damped Newton–Raphson, trapezoidal integration

- **Status:** Accepted (2026-12-14)
- **Date:** 2026-12-14
- **Requirements affected:** REQ-SIM (all), GAC-1 (2% DC), GAC-2 (5% transient), GAC-3 (never crash)

## Context
We need a solver that is accurate enough to match hand calculations, handles diodes/LEDs/transistors, simulates RC and 555 timing, and survives any wiring a beginner can produce. Typical circuits have 5–40 nodes; a heavy sandbox circuit has up to ~200.

## Decisions

### 1. Formulation: Modified Nodal Analysis
Unknowns are node voltages plus branch currents for voltage sources (batteries, supplies) and inductors. Each device "stamps" its contribution. Standard, well-documented, and maps cleanly onto a device-model interface.

### 2. Linear solver: dense LU with partial pivoting
At ≤ 200 unknowns, dense LU (`Float64Array`, row-major) is simpler and, at this size, competitive with sparse solvers in JavaScript. Linear time-invariant circuits reuse their factorization until topology or an input changes. **Revisit** (sparse LU) only if the Phase 9 benchmark shows the solver dominating.

### 3. Ideal wires are merged, not simulated
Wires and board nets are merged with union-find when building the netlist. This removes zero-resistance branches (a common source of singular matrices) and shrinks the system.

### 4. Nonlinear devices: Newton–Raphson with safeguards
- Diode/LED: Shockley equation with series resistance; parameters fitted so forward voltages at 20 mA match the catalog (red ≈ 2.0 V, yellow ≈ 2.1 V, green ≈ 2.2 V, blue/white ≈ 3.0–3.2 V).
- Junction-voltage limiting (SPICE-style `pnjlim`) and an overall step damping factor on large updates.
- Convergence: |Δv| < 1 µV + 1e-6·|v| and current residuals within tolerance; max ~50 iterations.
- Fallback chain when NR fails: **gmin stepping** (shunt conductance from 1e-3 S down to 1e-12 S) → **source stepping** (ramp sources 0 → 100%) → report `not-converged` and hold the last good solution.
- A minimum gmin (1e-12 S) from every node to ground is always present so floating nodes stay solvable.

### 5. Transient: trapezoidal rule with backward-Euler start-up, fixed timestep
- Capacitors and inductors use companion models.
- **Trapezoidal** is second-order accurate, which gives margin on GAC-2 at a practical timestep.
- Trapezoidal can ring after discontinuities (switch flip, button press, part failure), so the first 2 steps after any discontinuity use **backward Euler**, which is stable and damps the ringing.
- **Fixed dt per run**, chosen from the circuit: the default is 100 µs; a 555 or RC circuit tightens dt to ≤ 1/200 of its shortest estimated time constant (bounded at 1 µs). The chosen dt is reported in the snapshot.
- Purely DC circuits (no reactive parts) solve one operating point per tick instead of stepping.

### 6. Sources always have internal resistance
Batteries (e.g. 9 V alkaline ≈ 1.5 Ω, AA ≈ 0.15 Ω each), the bench supply and USB all carry an output resistance. Dead shorts therefore give large, finite currents, and parallel sources never form a zero-resistance loop. The bench supply's current limit is modelled as a constant-current mode switch.

## Alternatives considered
- **Backward Euler only:** simpler and very stable but first-order; would need ~10× smaller dt to meet 5% on RC timing, costing performance. Kept for start-up steps only.
- **Variable timestep:** more efficient but makes thermal accumulation and temporal lesson objectives harder to reason about, and the product spec calls for fixed timesteps. Not chosen.
- **Off-the-shelf engine (e.g. ngspice compiled to WASM):** mature, but large, hard to integrate with per-step failure physics and model swaps, and makes the "never crash" guarantee depend on code we don't control. Not chosen.

## Consequences
- ✅ Well-understood methods with textbook references; each piece is unit-testable.
- ✅ Robustness comes from layered fallbacks, and the engine never throws on user circuits.
- ⚠️ Mixed time scales (a 1 Hz blinker plus a kHz buzzer) force a small dt for the whole circuit. Mitigation: the buzzer's audio is synthesized from its measured drive frequency, so the sim doesn't need audio-rate accuracy everywhere; if the sim can't run real-time, it runs slower and shows the ratio.
- ⚠️ Model parameters (LED, transistor) need calibration against datasheet-like curves; captured as reference tests.
