# Phase 4 — Failure system: Tasks

**Status:** Complete (approved 2026-12-15)
**Design:** [design.md](design.md)
**Last updated:** 2026-12-15

## Changelog
| Date | Change | Reason |
|---|---|---|
| 2026-12-15 | Phase 4 approved at exit review. | Product owner |
| 2026-12-15 | Initial list | Design approved |
| 2026-12-15 | T3 also updates the LED reverse test (−4 V) and reference R8. | Phase 2 spec change for 5 V breakdown |

Each task is roughly one commit. Failing tests first.

- [x] **T1 — Part ratings and failure data** (design §3): `Ratings`, `FailureDef`, `thermal` on `PartDef`; variant ratings and battery capacity; data for every part; conformance checks.
  - REQs: REQ-FAIL-001 · Tests: `src/catalog/conformance.test.ts`
- [x] **T2 — Thermal module** (§4, §5): load from a reading and ratings; exact heat integration and failure time; battery charge and open-circuit voltage.
  - REQs: REQ-FAIL-002, 009 · Tests: `src/sim/thermal/heat.test.ts`, `src/sim/thermal/charge.test.ts`
- [x] **T3 — Junction breakdown** (§7): `bv` on the shared junction; LED 5 V, diode 50 V; LED reverse test at −4 V; R8 expects ≈ 8.2 mA.
  - REQs: REQ-FAIL-005 · Tests: `src/catalog/junction.test.ts`
- [x] **T4 — Engine clock, damage and events** (§6): `advance`, `reset`, damage map across loads, open and scale effects through `buildNetlist` options, failure events with evidence, damage-off, snapshot fields; every row of the §4 table as a document test.
  - REQs: REQ-SIM-018, REQ-FAIL-002…009, 016 · Tests: `src/sim/engine.test.ts`, `src/sim/thermal/failures.test.ts`
- [x] **T5 — Fuse part and meter fuse** (§3, §6): `src/parts/fuse/` (def, model, visual, tests); meter-current rating and `fuse` state; `replaceMeterFuse`.
  - REQs: REQ-FAIL-010, 011, REQ-CMP-012 · Tests: `src/parts/fuse/fuse.test.ts`, `src/sim/instruments/meter.test.ts`
- [x] **T6 — Worker protocol v3 and clock** (§8): new messages; `clock.ts` with injected timers; host replays damage and the setting.
  - REQs: REQ-SIM-018, REQ-FAIL-019 · Tests: `src/worker/clock.test.ts`, `src/worker/handler.test.ts`, `src/worker/host.test.ts`
- [x] **T7 — Store and Replace** (§9): `replacePart` command; `damage`, `failures`, `simTime`, `damageEnabled` in the bridge; Reset; accessible names.
  - REQs: REQ-FAIL-003, 012, 015, 016 · Tests: `src/circuit/commands.test.ts`, `src/store/simBridge.test.ts`
- [x] **T8 — Card text** (§11): `failureText.ts` for every cause, numbers checked against hand calculations.
  - REQs: REQ-FAIL-014 · Tests: `src/ui/failureText.test.ts`
- [x] **T9 — UI** (§11): FailureCard, inspector limits and heat bar, Replace in menus, meter `FUSE`, Settings switch.
  - REQs: REQ-FAIL-011, 014…016, REQ-INS-011 · Tests: `src/ui/format.test.ts`, `tests/e2e/failure.spec.ts`, `tests/e2e/inspector.spec.ts`, `tests/e2e/meter.spec.ts`
- [x] **T10 — Board looks and effects** (§10): damaged and heated part visuals, stress outline, flash and smoke, reduced motion.
  - REQs: REQ-FAIL-004, 007, 008, 010, 012, 017 · Tests: `src/parts/*/visual.test.tsx`, `src/render/stress.test.tsx`
- [x] **T11 — Sounds** (§12): pop, crackle, snap, looping sizzle; mute.
  - REQs: REQ-FAIL-013 · Tests: `src/audio/failSounds.test.ts`
- [x] **T12 — Demo, performance and exit** (§14): failure checks in `sim:demo`; 30-part benchmark; full E2E; traceability; gate.
  - REQs: REQ-FAIL-018, 019 · Tests: `src/sim/perf.test.ts`, `sim:demo`
