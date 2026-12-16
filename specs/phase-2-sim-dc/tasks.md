# Phase 2 — Simulation engine core (DC): Tasks

**Status:** Complete (approved 2026-12-14)
**Design:** [design.md](design.md)
**Last updated:** 2026-12-14

## Changelog
| Date | Change | Reason |
|---|---|---|
| 2026-12-14 | Initial list | Design approved |
| 2026-12-14 | T4 resistor test asserts 61 variants (requirements change). | T8 |

- [x] **T1 — Config and circuit document** (design §2, §3): `src/circuit` pure in lint and tsconfig; `fast-check`, `vite-node`; document types and builder.
  - REQs: REQ-SIM-001, REQ-SIM-016 · Tests: `tests/unit/boundaries.test.ts`
- [x] **T2 — Catalog and discovery** (§4): `definePart`, `defineModel`, `createCatalog`, glob discovery, test catalog, fixture part.
  - REQs: REQ-CMP-001, 002 · Tests: `src/catalog/catalog.test.ts`
- [x] **T3 — Dense LU and stamp context** (§5.2, §7)
  - REQs: REQ-SIM-006, 007 · Tests: `src/sim/mna/dense.test.ts`
- [x] **T4 — Part folders** (§5): battery, resistor, diode, led, slide-switch, pushbutton.
  - REQs: REQ-CMP-004…009 · Tests: `src/parts/*/*.test.ts`
- [x] **T5 — Netlist and topology** (§6)
  - REQs: REQ-SIM-001…004, 010 · Tests: `src/sim/netlist/build.test.ts`, `src/sim/analysis/topology.test.ts`
- [x] **T6 — Solver and fallbacks** (§7)
  - REQs: REQ-SIM-006, 007, 008 · Tests: `src/sim/analysis/solve.test.ts`
- [x] **T7 — Engine and snapshot** (§8)
  - REQs: REQ-SIM-011, 012 · Tests: `src/sim/engine.test.ts`
- [x] **T8 — Conformance, reference circuits, fuzz, perf** (§4.4, §11)
  - REQs: REQ-CMP-003, REQ-SIM-005, 008, 009, 013 · Tests: `src/catalog/conformance.test.ts`, `src/sim/reference/reference.test.ts`, `src/sim/fuzz.test.ts`, `src/sim/perf.test.ts`
- [x] **T9 — Worker protocol, handler, host, harness** (§9)
  - REQs: REQ-SIM-014, 015 · Tests: `src/worker/*.test.ts`, `tests/e2e/sim-worker.spec.ts`
- [x] **T10 — Demo script** (§2)
  - REQs: REQ-SIM-017 · Tests: `tests/unit/simDemo.test.ts`
- [x] **T11 — Gate run, traceability, roadmap, demo**
