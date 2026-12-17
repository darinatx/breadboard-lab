# Phase 5b — Tidy boards: overlap and wires: Tasks

**Status:** Complete (approved 2026-12-16)
**Design:** [design.md](design.md)
**Last updated:** 2026-12-16

## Changelog
| Date | Change | Reason |
|---|---|---|
| 2026-12-16 | Initial list | Design approved |
| 2026-12-16 | T4 uses `itemsAt` (design changelog) | Implementation |
| 2026-12-16 | T14 added: direct routes (REQ-LAY-007 change) | Exit-review demo |
| 2026-12-16 | T15 added: Move to other side in the inspector (REQ-LAY-006 change) | Exit-review demo |
| 2026-12-16 | T15 replaced by T16: dome bend handle (REQ-LAY-006 changed again) | Exit-review demo |
| 2026-12-16 | T13 done: exit review approved. Demo fixes: move-grip handle look, slanted bodies covered by a row of small boxes. | Product owner, 2026-12-16 |

Each task is roughly one commit. Failing tests first.

- [x] **T1 — `bodyRects` on every visual** (§3, ADR-014): `PartVisual.bodyRects`; each part kind implements it; `render/layout.ts` `bodyRectsOf`; conformance test requires it.
  - REQs: REQ-LAY-001, 011 · Tests: `src/render/visualRegistry.test.ts`, `src/render/layout.test.ts`
- [x] **T2 — Layer stack and ends layer** (§5 Layer stack): bodies, then a generic ends layer, then labels on backings; visuals' own leg dots hidden in the body layer but still hit-testable.
  - REQs: REQ-LAY-001, 004 · Tests: `src/render/layers.test.tsx` (property, 200 builds), `tests/e2e/layout.spec.ts`
- [x] **T3 — Focus layer and fading** (§5 Focus): `editor.hoverItem`; focused item lifted; overlapping items `is-faded` with `--fade`.
  - REQs: REQ-LAY-002 · Tests: `src/render/focus.test.tsx`, `tests/e2e/layout.spec.ts`
- [x] **T4 — Picking under the pointer** (§5 Picking): `itemsAt`; repeat tap cycles; menu's Here section.
  - REQs: REQ-LAY-003 · Tests: `src/interact/editGestures.test.ts`, `tests/e2e/layout.spec.ts`
- [x] **T5 — Document fields** (§3): optional `PlacedPart.bodySide` and `Wire.routed`; hand bends clear `routed`; old documents load unchanged.
  - REQs: REQ-LAY-006, 007 · Tests: `src/circuit/document.test.ts`, `src/circuit/commands.test.ts`
- [x] **T6 — Router** (§5 Routing): `circuit/route.ts` A*; straight jumpers; blocked holes and bodies; crossing cost; no-route result; timing.
  - REQs: REQ-LAY-007 · Tests: `src/circuit/route.test.ts` (property, 200 layouts)
- [x] **T7 — Route on commit, Tidy, notice** (§5 When routing runs, Tidy): editor routes new wires; `tidyWires` command; Tidy in the wire-mode banner and on T; "No tidy route" notice.
  - REQs: REQ-LAY-007, 008 · Tests: `src/store/editor.test.ts`, `src/circuit/route.test.ts`, `tests/e2e/layout.spec.ts`
- [x] **T8 — Crossings** (§5 Crossings): board-colored outline under the upper wire near each crossing.
  - REQs: REQ-LAY-009 · Tests: `src/render/crossings.test.ts`
- [x] **T9 — Wire colors** : tests for the existing rule against the requirement.
  - REQs: REQ-LAY-010 · Tests: `src/circuit/commands.test.ts`
- [x] **T10 — Body side** (§5 Body side): `freeSide`; LED dome follows `bodySide`; flip keeps the side; **Other side** in the menu.
  - REQs: REQ-LAY-006 · Tests: `src/circuit/layout.test.ts`, `src/circuit/commands.test.ts`, `tests/e2e/layout.spec.ts`
- [x] **T11 — Probe handles** (§5 Probes): handle direction avoids bodies.
  - REQs: REQ-LAY-005 · Tests: `src/circuit/layout.test.ts`
- [x] **T12 — Lessons** (§5 Lesson check): content test for body overlap in starts and ghosts; `route: true` on lesson wires; ghost wires routed.
  - REQs: REQ-LAY-011 · Tests: `src/lessons/content.test.ts`
- [x] **T14 — Direct routes** (§5 Routing, changed): visibility-graph router replaces the grid A*; straight lines at any angle; bends just past corners; property test over 200 layouts; timing.
  - REQs: REQ-LAY-007, 008 · Tests: `src/circuit/route.test.ts`, `src/store/editor.test.ts`, `tests/e2e/layout.spec.ts`
- [x] ~~**T15 — Move to other side**~~ (replaced by T16 before review).
- [x] **T16 — Dome bend handle** (§5 Bending the body): remove Move to other side (menu row, inspector button and its CSS, `otherSide` command and editor method, the 340 px inspector allowance and its design notes, the guidelines' 4-word button rule); guidelines' **Board handle** row; `bodyAt` on the LED visual; `bendBody` command with reach and board clamps; `body` drag target from the `dome` region (locked parts too); handle in `FocusLayer` with a 22 px hit radius; LED legs bent to the dome.
  - REQs: REQ-LAY-006 · Tests: `src/circuit/commands.test.ts`, `src/store/editor.test.ts`, `src/render/layout.test.ts`, `src/render/layers.test.tsx`, `tests/e2e/layout.spec.ts`
- [x] **T13 — Exit review**: `npm run check`, unit, E2E, trace; each changed surface at 1280 × 800 and 375 × 812 against the guidelines' checklist; demo.
