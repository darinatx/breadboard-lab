# Phase 6b — Inspect a selection: Tasks

**Status:** Complete (approved 2026-12-16)
**Design:** [design.md](design.md)
**Last updated:** 2026-12-16

## Changelog
| Date | Change | Reason |
|---|---|---|
| 2026-12-16 | Initial list | Design approved |
| 2026-12-16 | T7 done: exit review and demo; Phase 6b approved. At the demo REQ-INS-016 gained a part outline on the board (pointed signal, `LessonMarkers` in a `row-pointer` group). | Product owner |
| 2026-12-16 | T1–T6 done. `groupRows` also exports `DAMAGE_TEXT`, `partStatus` and `acrossOf` from `inspectorValues.ts`, shared with the part card; the Segmented control gains a disabled option; a new `inspect` icon. Row focus points at the part only for keyboard focus (`:focus-visible`), because a tap focuses the button after the finger lifts. The benchmark measures row building and rendering without a DOM. | Implementation |

Each task is roughly one commit. Failing tests first.

- [x] **T1 — Rows** (§3, §5.1, §5.5): `ui/groupRows.ts` — `groupRows`, `loadOf`, `byBoardOrder`, `countText`; `acrossOf` in `ui/inspectorValues.ts`, used by the part card.
  - REQs: REQ-INS-012, 013, 017 · Tests: `src/ui/groupRows.test.ts`
- [x] **T2 — Sorting** (§5.2): `sortRows`, `reorder` (1,000 ms hold, set changes, stopped); property test: an overloaded part sorts first.
  - REQs: REQ-INS-014 · Tests: `src/ui/groupRows.test.ts`
- [x] **T3 — Store slice and the way back** (§5.3): `store/groupInspect.ts`; `editor.selectSet`; `returnTo` cleared by other selection changes; `appStore.inspectGroup`.
  - REQs: REQ-INS-014, 015 · Tests: `src/store/groupInspect.test.ts`
- [x] **T4 — Group view** (§5.4, §5.6, §5.7): `ui/GroupInspector.tsx` (table / list, sort control, wire line and list, row hover → `hoverItem`, press-and-hold); `Inspector.tsx` routing and **Back to N selected**; `App.tsx` panel for groups (360 px, side from the group's box); touch **Inspect** on the Selection toolbar; CSS with tokens only.
  - REQs: REQ-INS-012, 013, 015, 016, 017 · Tests: `src/ui/GroupInspector.test.tsx`
- [x] **T5 — Benchmark** (§5.6): 100 parts, 50 snapshots, median < 8 ms; skipped when `CI` is set.
  - REQs: REQ-INS-018 · Tests: `src/ui/GroupInspector.bench.test.tsx`
- [x] **T6 — E2E** (§7): select the 9 V → 470 Ω → LED circuit, run, read both currents within 2%, sort, open a row and come back, wires-only list; desktop and mobile-touch.
  - REQs: REQ-INS-012…017 · Tests: `tests/e2e/group-inspector.spec.ts`
- [x] **T7 — Exit review**: check, unit, E2E, trace; a 20-part selection at 1280 × 800 and 375 × 812 against the guidelines' checklist; demo.
