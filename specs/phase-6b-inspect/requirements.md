# Phase 6b — Inspect a selection: Requirements

**Status:** Approved 2026-12-16, with open questions 1–5 as proposed.
**Roadmap entry:** [roadmap.md](../roadmap.md#phase-6b--inspect-a-selection)
**Last updated:** 2026-12-16

## Changelog
| Date | Change | Reason |
|---|---|---|
| 2026-12-16 | Initial draft | Product owner: inspect several parts at once before Phase 7a |
| 2026-12-16 | Approved with open questions 1–5 as proposed: no pinned cards this phase (revisit in Phase 7a); wires summed up, listed only when alone; no row cap; current, power and load columns; works in lessons too. | Product owner |
| 2026-12-16 | REQ-INS-012: the group view shows for any group (two or more items, or any wire end), so one part with wires gets a one-row table. | Phase 6b design open question 3, approved by the product owner |
| 2026-12-16 | REQ-INS-013: the LED's load is checked within 2% of 74%, not as exactly 74%; the simulated LED draws slightly more than the 14.85 mA hand calculation and shows 75%. | Found in T1: the exact figure contradicted the 2% tolerance used for its current |
| 2026-12-16 | REQ-INS-016: the pointed-at part is also outlined (Board marker part outline). The focus treatment alone changes nothing visible when no other item overlaps the part. | Product owner, Phase 6b exit demo: hovering LED3's row showed no change on the board |

## Scope
Today the inspector shows one part or wire; with two or more items selected (Phase 6 multi-select) it shows nothing. This phase gives a selection its own inspector view: a table with one row per selected part, showing each part's value and, while running, its current, power and how close it is to its limit, with heat. Rows can be sorted so the part nearest its limit comes first, a row opens that part's own card (with a way back), and pointing at a row highlights its part on the board. Selected wires are summed up in one line. It works wherever multi-select works: the Sandbox and lessons.

## Out of scope
- Pinned part cards that stay on screen while other things are selected (open question 1).
- Changing values for the whole selection at once, e.g. setting every selected resistor to 1 kΩ (backlog: an editing feature with its own undo rules).
- Per-wire current: wires are ideal (architecture §8; backlog "Wire current animation").
- Exporting or copying the table's numbers.
- Readings over time (graphs, min/max): Phase 7a brings time-varying values and the oscilloscope.
- Changes to the floating selection toolbar (REQ-INT-022) or to the single-part and single-wire inspector (REQ-INS-010, REQ-INS-011), apart from the way back in REQ-INS-015.

## Conventions
- **Group inspector:** the inspector's view when the selection set (Phase 6) holds two or more items, or any single wire end.
- **Load:** for a part with ratings, its rated value closest to its limit, as a share of that limit (e.g. an LED at 14.9 mA of 20 mA is 75%). Uses the same ratings and the same amber (from 80%) and red (above 100%) as REQ-INS-011. Every part in today's catalog is rated; a future part without ratings shows "—" for load.
- **Board order:** parts ordered by label as shown on the board (B1, D1, LED1, LED2, R1, R2, …), numbers compared as numbers.
- Every requirement holds at 1280 × 800 by mouse and keyboard and at 375 × 812 by touch (ADR-008), and follows [`ui-guidelines.md`](../ui-guidelines.md). The reading table and its phone form are a new kind of UI component and are added to the guidelines before they are built (ADR-011).

## Requirements

### REQ-INS-012 — Group inspector
- **Priority:** Must
- **Statement:** When the selection set holds two or more items, or any wire end, the system shall show in the inspector a heading with the count ("3 parts selected") and one row per selected part with its label, name and value.
- **Acceptance criteria:**
  - **Given** the 9 V → 470 Ω → red LED circuit with all three parts selected, **when** the inspector is open, **then** it reads "3 parts selected" and lists B1 (9 V battery), LED1 (Red LED) and R1 (470 Ω resistor), one row each, in board order.
  - Adding or removing an item from the selection updates the rows at once; going back to one item shows that item's normal card (REQ-INS-010); clearing the selection shows the empty message as today.
  - On wide screens it is the side panel and on phones the bottom sheet, the same places as the single-part inspector, and it can be closed the same way. It never covers the floating selection toolbar.
  - On phones each row folds onto two lines (label and name on the first, readings on the second), so no row scrolls sideways at 375 px.
  - With more rows than fit, the list scrolls inside the panel or sheet; the heading stays visible.
  - A screen reader reads it as a table with column headers (wide) or a list whose items name each value (phone).
- **Notes:** Selections of one part, or of one wire, are unchanged.

### REQ-INS-013 — Live readings in the group
- **Priority:** Must
- **Statement:** While the simulation runs, each row of the group inspector shall show the part's current, power and load with a heat bar, and while stopped it shall show "Simulation stopped" once for the table.
- **Acceptance criteria:**
  - **Given** the 9 V → 470 Ω → red LED circuit selected and running, **then** LED1's and R1's rows each show a current within 2% of 14.85 mA, and LED1's load is within 2% of the hand-calculated 74% of 20 mA (the simulated LED shows 75%; amber at 80% and above, red above 100%, as REQ-INS-011).
  - Values update with each new snapshot, at the same rate as the single-part inspector.
  - A part with heat shows a heat bar in its row, from cool to failing, and keeps it while cooling (REQ-INS-011 rule).
  - A damaged part's row shows its damage, worded as on its card, in place of live values; a part not in a complete circuit or not plugged in shows the same short status as its card (REQ-INS-010).
  - Stopped, rows show label, name and value only, under one "Simulation stopped" note.

### REQ-INS-014 — Sort by nearest limit
- **Priority:** Must
- **Statement:** The system shall let the player sort the group inspector's rows by board order or by load, highest first.
- **Acceptance criteria:**
  - **Given** a running selection where one part is above its rating, **when** the player sorts by load, **then** that part's row is first; parts with no load come last, in board order.
  - The sort is chosen by a control in the heading (wide: also by clicking the Load column header), works by mouse, keyboard and touch, and says which order is active in words.
  - While sorted by load, rows reorder at most once per second, so a row being read doesn't jump under the pointer or finger.
  - The chosen order stays while the selection changes and resets to board order when the app reloads.
- **Notes:** The point of the table on a big build is "what's about to burn?"

### REQ-INS-015 — Open a part and come back
- **Priority:** Must
- **Statement:** When the player chooses a row, the system shall select that part alone, show its normal card, and offer a way back that restores the previous selection set.
- **Acceptance criteria:**
  - **Given** five parts selected, **when** the player clicks, taps or presses Enter on LED1's row, **then** LED1 alone is selected, its card shows, and a **Back to 5 selected** control sits at the top of the card.
  - Choosing Back restores exactly the five-part set (and any wires or wire ends it held), with the table in the same sort order.
  - Escape on the card, or selecting anything else, drops the way back; selection changes are not undo steps (as today).
  - Works by mouse, keyboard (rows are focusable, arrow keys move between them) and touch.

### REQ-INS-016 — Row and board point at each other
- **Priority:** Should
- **Statement:** While the pointer is over a row, or a row has keyboard focus, the system shall outline its part on the board and give it the focus treatment (REQ-LAY-002).
- **Acceptance criteria:**
  - **Given** a ten-part selection, **when** the pointer rests on R3's row, **then** a dashed accent outline surrounds R3 as drawn (the Board marker part outline), and R3 is drawn on top with its neighbors faded, as when hovering R3 itself; moving off the row removes the outline and restores the board.
  - The outline shows even when nothing overlaps the part, so the row's part can always be found.
  - On touch, pressing and holding a row does the same until the finger lifts (a tap still opens the part, REQ-INS-015).

### REQ-INS-017 — Wires in a selection
- **Priority:** Must
- **Statement:** When the selection set holds wires or wire ends, the system shall sum them up in one line below the parts ("4 wires, 1 wire end"), and when it holds only wires, list each wire with its color and two ends.
- **Acceptance criteria:**
  - **Given** three parts and four wires selected, **then** the heading reads "3 parts, 4 wires selected" and one line below the rows reads "4 wires".
  - **Given** only three wires selected, **then** the inspector lists each with its color swatch and ends named as the player sees them (ui-guidelines, text rules: "+ rail, row 7"); choosing one opens its wire card with the way back of REQ-INS-015.

### REQ-INS-018 — Big selections stay quick
- **Priority:** Should
- **Statement:** With 100 parts selected and running, the system shall update the group inspector for a new snapshot without slowing the board.
- **Acceptance criteria:**
  - Measurable threshold: updating the table for one snapshot of a 100-part selection takes under 8 ms (median of 50 updates) in the desktop project's benchmark test.
  - All rows are reachable by scrolling; none is dropped (open question 3).

## Open questions
1. **Pinned part cards:** a pin on a part's card keeps its live readings on screen while the player selects other things. Useful for watching one part while editing another, more so once values change over time. **Decided:** not in this phase; add it to the Phase 7a requirements, where readings move.
2. **Wires in the table:** wires carry no current of their own to show (ideal wires). **Decided:** a one-line summary when parts are selected too, and a list only when nothing but wires is selected (REQ-INS-017).
3. **Cap on rows:** **Decided:** no cap; the list scrolls, and REQ-INS-018 keeps 100 rows quick. Sorting by load brings the rows that matter to the top.
4. **Which columns:** **Decided:** current, power and load for every part. Voltage across a part is left out of the table (it means different things for a battery, a switch and an LED) and stays on each part's card.
5. **In lessons:** **Decided:** yes, wherever multi-select works (as Phase 6 open question 6).

## Traceability

| REQ ID | Priority | Design section | Tasks | Tests | Status |
|---|---|---|---|---|---|
| REQ-INS-012 | Must | §5.1, §5.7 | T1, T4, T6 | `ui/groupRows.test.ts`, `ui/GroupInspector.test.tsx`, `ui/controls.test.tsx`, `store/groupInspect.test.ts`; e2e group-inspector | Done |
| REQ-INS-013 | Must | §5.1 | T1, T4, T6 | `ui/groupRows.test.ts`, `ui/GroupInspector.test.tsx`; e2e group-inspector | Done |
| REQ-INS-014 | Must | §5.2 | T2, T3, T6 | `ui/groupRows.test.ts`, `store/groupInspect.test.ts`, `ui/GroupInspector.test.tsx`; e2e group-inspector | Done |
| REQ-INS-015 | Must | §5.3 | T3, T4, T6 | `store/groupInspect.test.ts`, `ui/GroupInspector.test.tsx`; e2e group-inspector | Done |
| REQ-INS-016 | Should | §5.4 | T4, T6 | `ui/GroupInspector.test.tsx`; e2e group-inspector | Done |
| REQ-INS-017 | Must | §5.5 | T1, T4, T6 | `ui/groupRows.test.ts`, `ui/GroupInspector.test.tsx`; e2e group-inspector | Done |
| REQ-INS-018 | Should | §5.6 | T5 | `ui/GroupInspector.bench.test.tsx` | Done |
