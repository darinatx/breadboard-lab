# Phase 3 — Interaction & instruments: Tasks

**Status:** Complete (approved 2026-12-15)
**Design:** [design.md](design.md)
**Last updated:** 2026-12-15

## Changelog
| Date | Change | Reason |
|---|---|---|
| 2026-12-14 | Initial list | Design approved |
| 2026-12-15 | All tasks done; gate passes. Design refinements (pointer snapping, floating inspector and selection bar, collapsible parts panel, sheet height restored after drags, `window.__bbl` E2E hook) logged in design.md. | Phase 3 exit |
| 2026-12-15 | Added T11, compact parts bin. | Product owner design review |
| 2026-12-15 | Added T12, leg-by-leg placing. | Product owner request |
| 2026-12-15 | Added T13, Rotate only for multi-leg parts and Flip for polarized parts. | Product owner decision |
| 2026-12-15 | Added T14, meter display resolution. | Product owner request |
| 2026-12-15 | Added T15, keyboard press for pushbuttons and switches. | Product owner request |
| 2026-12-15 | Added T16, solver dead-end ties (a Phase 2 spec change found in the exit demo). | Product owner approval |
| 2026-12-15 | Phase 3 exit approved. | Product owner |

- [x] **T1 — Part definitions and document** (design §3): footprints, label prefixes, spans, hidden/instrument flags; document fields; builder defaults.
  - REQs: REQ-CMP-011 · Tests: `src/catalog/conformance.test.ts`, `src/circuit/labels.test.ts`
- [x] **T2 — Placement, occupancy, connectivity** (§4, §8)
  - REQs: REQ-INT-004, 007, 008, 009, 016 · Tests: `src/circuit/placement.test.ts`, `src/circuit/connectivity.test.ts`
- [x] **T3 — Commands** (§5)
  - REQs: REQ-INT-004, 007…010, 012…014, 018 · Tests: `src/circuit/commands.test.ts`
- [x] **T4 — Engine power, meter and ohmmeter parts, protocol v2** (§7)
  - REQs: REQ-INS-001, 005…009 · Tests: `src/sim/instruments/meter.test.ts`, `src/worker/*.test.ts`
- [x] **T5 — Store: history, editor, sim bridge** (§6)
  - REQs: REQ-INT-006, 015, REQ-INS-001…004 · Tests: `src/store/*.test.ts`
- [x] **T6 — Visuals, registry and board layers** (§8)
  - REQs: REQ-CMP-010, REQ-INT-005, 016, REQ-INS-003, 005 · Tests: `src/render/visualRegistry.test.ts`, `src/parts/resistor/bands.test.ts`
- [x] **T7 — Input: targets, gestures, bin drag, keyboard** (§9)
  - REQs: REQ-INT-004…012, 014, 017, REQ-INS-004 · Tests: `src/interact/*.test.ts`
- [x] **T8 — UI: bin, search, info, inspector, meter, run controls, toolbars, sheets, menu, notices, sound** (§10, §11)
  - REQs: REQ-INT-001…003, 011, 018, REQ-INS-001, 002, 005, 009, 010, REQ-MOB-008, 009 · Tests: `src/ui/*.test.ts`
- [x] **T9 — E2E specs in both projects** (§13)
  - REQs: all Phase 3 · Tests: `tests/e2e/*.spec.ts`
- [x] **T10 — Gate run, traceability, roadmap, demo**
- [x] **T11 — Compact parts bin** (design §10): `short`/`swatch`/`defaultVariant` on part defs; `ValueMenu` with keyboard and touch; rows; long-press info; inspector uses `ValueMenu`; bin and helper E2E updated; gate re-run.
- [x] **T12 — Leg-by-leg placing** (design §4, §5, §6, §9): `legsAt` + `placePartLegs` with unit tests; editor two-step placing, Enter, Escape, bin drop; stretching ghost; banner names the leg; E2E for click and touch; gate re-run.
- [x] **T13 — Rotate for multi-leg parts, Flip for polarized parts** (design §4, §5, §10): `polarized` on LED, diode, battery; `flipPart` and the `not-rotatable` guard with unit tests; F key; inspector, context menu and selection bar show Rotate or Flip; E2E updated; gate re-run.
- [x] **T14 — Meter display resolution** (design §10): `meterText` shows readings under 0.1 mV or 0.1 µA as zero, with no sign; unit test first; gate re-run.
  - REQs: REQ-INS-005 · Tests: `src/ui/format.test.ts`
- [x] **T15 — Keyboard press for pushbuttons and switches** (design §9.3): move pointer actuation into `src/interact/actuate.ts`; P keydown/keyup and blur; controls tip lists P; unit tests first, then a desktop E2E; gate re-run.
  - REQs: REQ-INS-004, REQ-INT-017 · Tests: `src/interact/keyboard.test.ts`, `tests/e2e/run.spec.ts`
- [x] **T16 — Solver dead-end ties** (Phase 2 design §7): `analyzeTopology` lists bridges of non-source parts as `ties`; `solve.ts` adds 10⁻³ S across each; unit tests first (topology ties, 100-variant dangling-LED sweep), then an E2E for the demo circuit's Ω reading; full gate and `sim:demo`.
  - REQs: REQ-SIM-006, REQ-SIM-007, REQ-INS-008 · Tests: `src/sim/analysis/deadEnds.test.ts`, `tests/e2e/meter.spec.ts`
