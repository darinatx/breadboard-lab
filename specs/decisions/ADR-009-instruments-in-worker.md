# ADR-009: Instruments are simulated in the worker as hidden parts

- **Status:** Accepted (2026-12-14)
- **Date:** 2026-12-14
- **Requirements affected:** REQ-INS-005…009 (multimeter), later REQ-INS oscilloscope (Phase 7a), REQ-LES objectives that read the meter (Phase 5)

## Context
A multimeter changes the circuit it measures: an ammeter is a near-zero resistance in series, a voltmeter a large resistance in parallel, an ohmmeter a small test source with the power removed. Readings must come from the same solve as everything else, or lessons checking "the meter reads 14.85 mA" would disagree with the board.

## Options
1. **Compute readings on the main thread** from snapshot node voltages. Cheap for volts, but can't model the ammeter (it must be in the circuit) or the ohmmeter (needs its own solve), and would put electrical logic in the UI.
2. **Make probes real parts in the document.** Readings fall out of the normal solve, but probes would occupy holes, appear in undo and saves, and the ohmmeter's "power off" solve still needs special handling.
3. **Meter configuration sent to the worker; the engine adds hidden instrument parts to its working copy of the document.** Probes stay out of the document and undo; the instrument models are ordinary part folders flagged `hidden` and `instrument`; the ohmmeter runs a second solve with sources removed.

## Decision
Option 3. The worker protocol gains `setMeter` and `setPowered` (protocol v2); snapshots carry a `meter` reading. Instrument parts live in `src/parts/meter/` and `src/parts/ohmmeter/`, never appear in the parts bin, and aren't removed when power is off.

## Consequences
- ✅ One source of truth for every number on screen; the engine stays generic (instruments are just parts).
- ✅ The oscilloscope (Phase 7a) can follow the same pattern with a high-impedance probe part.
- ⚠️ Ω and continuity cost a second solve while the meter is in those modes (small circuits: well under a millisecond).
- ⚠️ Meter readings are not saved with the circuit; lessons that need a meter reading set the meter through the lesson's start state (Phase 5).
