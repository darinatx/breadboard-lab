# Phase 1 — Breadboard model & rendering: Tasks

**Status:** Complete (2026-12-14)
**Design:** [design.md](design.md)
**Last updated:** 2026-12-14

## Changelog
| Date | Change | Reason |
|---|---|---|
| 2026-12-14 | Initial list | Design approved |

Each task is roughly one commit. Tests first where practical.

- [x] **T1 — Hole keys** (design §3.1)
  - REQs: REQ-BB-001, REQ-BB-002, REQ-BB-007
  - Tests: `src/board/keys.test.ts`
- [x] **T2 — Geometry and hit-testing** (§3.2)
  - REQs: REQ-BB-002, REQ-BB-008
  - Tests: `src/board/geometry.test.ts`
- [x] **T3 — Board nets and queries, split rails** (§3.3)
  - REQs: REQ-BB-003, 004, 005, 006, 007
  - Tests: `src/board/board.test.ts`
- [x] **T4 — Viewport math** (§4)
  - REQs: REQ-BB-011, 012, 013, REQ-MOB-002, 006, 007
  - Tests: `src/render/viewport.test.ts`
- [x] **T5 — Wheel classifier and gesture state machine** (§5.1, §5.2)
  - REQs: REQ-BB-012, 013, 015, 017, REQ-MOB-002, 003, 004, 005
  - Tests: `src/interact/wheel.test.ts`, `src/interact/gestures.test.ts`
- [x] **T6 — Store and text helpers** (§7, §8)
  - REQs: REQ-BB-010, 011, 016, 019, REQ-MOB-006
  - Tests: `src/ui/holeText.test.ts`, `src/ui/controlsTip.test.ts`
- [x] **T7 — SVG board, input binding, keyboard** (§5.3, §6)
  - REQs: REQ-BB-009, 010, 015, 018, REQ-MOB-007
- [x] **T8 — App layout, toolbar, zoom buttons, settings sheet, readout, controls tip** (§8)
  - REQs: REQ-BB-010, 014, 016, 019, REQ-MOB-001
- [x] **T9 — E2E: board, highlight, view, layout, touch** (§10)
  - Tests: `tests/e2e/board.spec.ts`, `highlight.spec.ts`, `view.spec.ts`, `layout.spec.ts`, `touch.spec.ts`
- [x] **T10 — Gate run, traceability, roadmap, demo**
