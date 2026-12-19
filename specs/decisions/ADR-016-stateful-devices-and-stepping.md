# ADR-016: Stateful devices, fixed-step transient path and real-time pacing

- **Status:** Accepted (2026-12-16)
- **Date:** 2026-12-16
- **Requirements affected:** REQ-SIM-019…024, REQ-CMP-013…020, REQ-FAIL-020…023, REQ-INS-019, REQ-INS-020

## Context
ADR-003 §5 chose trapezoidal integration with a backward-Euler start-up and a fixed step per run. It didn't say where state lives, how a step is chosen in practice, how a fixed step meets an exact Step of 10 ms, how heat (ADR-010) is integrated when there are thousands of steps per second, or what happens when the device can't keep up. Part devices are stateless today (`Device.stamp`), and `advance(dt)` solves one operating point per event segment.

## Options
1. **State inside device objects.** Devices are rebuilt on every netlist build (every edit), so charge would be lost on each edit, which breaks REQ-SIM-022. Rejected.
2. **Capacitors as an engine built-in.** This breaks ADR-006: the engine would name a part kind. Rejected.
3. **Optional `reactive` and `discrete` hooks on `Device`, with state owned by the engine per part id** (like heat and battery charge), passed into stamp, commit and reading. Chosen.

For pacing:
- (a) Carry unfinished time to the next tick: the board catches up in jumps.
- (b) Drop the time that didn't fit and report the ratio: the run is honestly slower, never skips (ADR-003's "runs slower and shows the ratio"). Chosen.

## Decision
- `Device.reactive` (`stateSize`, `capacitances`, `stampState`, `commit`) is for parts integrated every step. `Device.discrete` (`stateSize`, `stampState`, `update`) is for slow internal state updated once per interval (the USB port's cut-off). The engine keeps `Map<PartId, Float64Array>`. State survives rebuilds while the part exists and is cleared by Reset, Replace, delete and load. It is not saved (ADR-010).
- Solve methods: `dc` (today), `hold` (state as a source; instantaneous solves), `open` (unpowered, state frozen), `be`, `trap`.
- A netlist with no reactive device keeps today's DC path exactly. One with a reactive device uses the stepped path: a fixed step h from the grid {10, 20, 50, 100} µs, the largest ≤ τmin/200 (10 µs if none is); capacitors with τ under 100 µs are stiff, always use backward Euler and are left out of τmin (amended 2026-12-16, Phase 7a T6). τ is estimated from the Thevenin resistance each capacitor sees, computed with one LU factorization. Time debt carries across calls so sim time is always a whole number of steps, and the grid makes 1, 10 and 100 ms Steps exact.
- Backward Euler for two steps after every discontinuity (run start, edit, input, failure, Replace, Reset, Resume).
- Heat, battery drain and discrete updates use 1 ms windows with loads sampled at the window start, shortened when a failure falls inside the window.
- The worker clock advances `speed × wall time` in budgeted chunks (30 ms of each 50 ms tick) and drops what doesn't fit. Snapshots carry `pace { speed, ratio, busy }`.
- `dense.ts` separates factor and solve, so linear circuits reuse the LU between steps.

## Consequences
- ✅ Charge behaves like a property of the part across edits, Stop and Pause, with no special cases in the UI.
- ✅ DC circuits are untouched (regression-tested), so Phases 2–6 behavior can't drift.
- ✅ Step, speed and lesson timing all use sim time, so results don't depend on the device.
- ⚠️ Nonlinear circuits at very small steps are CPU-heavy. Mitigations: budgeted chunks keep the UI responsive, and the ratio is shown. Sparse LU and NR bypass are deferred to Phase 9 if the REQ-SIM-024 bench misses.
- ⚠️ A 1 ms thermal window means failure times are accurate to about 1 ms, which is fine for thermal τ ≥ 0.1 s.
- Revisit if a part needs inductance (backlog), mixed-signal MCU stepping (ADR-007, Phase 8), or variable steps.
