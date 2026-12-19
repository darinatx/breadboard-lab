# ADR-017: Oscilloscope sampling in the worker

- **Status:** Accepted (2026-12-16)
- **Date:** 2026-12-16
- **Requirements affected:** REQ-INS-021, REQ-INS-022, REQ-INS-023

## Context
The scope needs voltages at every solve, which can be up to a million a second. Snapshots reach the main thread about 20 times a second. DC circuits are solved only when something changes, yet a button toggled every 5 ms must still show clean 100 Hz edges. ADR-009 put instruments in the worker as hidden parts.

## Options
1. **Send raw samples to the main thread.** Up to 10⁶ values a second; too much traffic. Rejected.
2. **Force the stepped path whenever the scope is on.** This makes every DC circuit pay for thousands of solves a second just to draw flat lines. Rejected.
3. **A pure scope module in `src/sim/instruments/` fed after every solve, treating each sample as held until the next (piecewise constant).** It decimates into 500 min/max columns, triggers on the raw stream, computes readouts there, and puts the finished frame in the snapshot. Chosen.

On loading the circuit:
- (a) Hidden 10 MΩ probe parts, like the voltmeter: without a placed ground clip there's no hole for the other end.
- (b) Ideal probes that only observe. Chosen.

## Decision
Option 3 with ideal probes. Probe voltage = v(probe node) − v(clip node), or against the island's 0 V reference when the clip isn't placed (product D2). The worker sends a `ScopeFrame` (two `Float32Array` pairs of 500 columns, with readouts and trigger state) in each snapshot, buffers transferred. Display settings (V/div, offset) stay on the main thread.

## Consequences
- ✅ DC circuits get exact edges with no extra solves; transient circuits get every step.
- ✅ Readouts (including frequency, which Phase 7b lessons will check) come from the same samples the engine solved, testable without a DOM.
- ⚠️ Ideal probes differ from a real 10 MΩ probe by under 1% for source resistances up to 100 kΩ; documented in the scope's help.
- ⚠️ A frame is about 8 KB per snapshot; fine at 20 Hz.
- Revisit if a lesson needs probe loading to be visible, or if Phase 7c's logic analyzer reuses this buffer for more channels.
