# Phase 5b — Tidy boards: overlap and wires: Requirements

**Status:** Approved 2026-12-16, with open questions 1–6 as proposed.
**Roadmap entry:** [roadmap.md](../roadmap.md#phase-5b--tidy-boards-overlap-and-wires)
**Last updated:** 2026-12-16

## Changelog
| Date | Change | Reason |
|---|---|---|
| 2026-12-16 | Initial draft | Phase 5b start |
| 2026-12-16 | Approved with open questions 1–6 as proposed: new wires are routed as drawn; Tidy re-routes hand-bent wires too; existing boards and lesson wires keep their shape; repeat taps cycle down as well as the menu list; REQ-LAY-004 and 005 join the roadmap scope; the other Phase 5 demo items go to the backlog. | Product owner |
| 2026-12-16 | REQ-LAY-006: flipping keeps the body's side (it swaps the legs, as the roadmap says); a menu action moves the body across. | The draft said flipping moves the body, contradicting the roadmap's "keep it when flipped" |
| 2026-12-16 | Headings: groups at `##`, requirements at `###`, as in the other phases. No wording changed. | The traceability script reads `### REQ-…` headings and was skipping all eleven |
| 2026-12-16 | REQ-LAY-007: routes are direct (straight, or bending just past a body's corner, at any angle) instead of row-and-column runs with right-angle bends; preference is shortest first. Convention "Routed wire" updated. | Exit-review demo: right-angle routes covered lines of free holes and took long detours; product owner approved the change |
| 2026-12-16 | REQ-LAY-006: the control is named **Move to other side** (was "Other side") and is in the inspector as well as the menu. | Exit-review demo: "Other side" didn't say what it does, and the inspector, which opens on every tap, didn't offer it |
| 2026-12-16 | REQ-LAY-006: **Move to other side** is replaced by a bend handle on the dome: dragging it moves only the dome, within the legs' reach, and the legs bend to follow. Approved 2026-12-16 with open questions 7–9 as proposed (handle, free placement, keyboard later). | Product owner, exit-review demo: wants to place the LED as freely as bending a wire |

## Scope
However crowded a build gets, the player can always see which hole every leg and wire goes into, reach every part and wire, and keep wires neat. This phase changes how the board is drawn and how wires are shaped. It does not change the circuit model, the simulation or the lessons' goals.

## Out of scope
- Moving parts automatically, or suggesting where to place them.
- More than one breadboard, or other board sizes (backlog).
- Schematic views, or wire length and slack.
- Saving and sharing (Phase 6).

## Conventions
- **Body:** the drawn shape of a part apart from its legs: an LED's dome, a resistor's body, a button's square, a battery's case.
- **Leg end:** the dot where a part's leg goes into a hole. **Wire end:** the same for a wire.
- **Focused item:** the selected part or wire, the one under a mouse pointer, or the one being dragged.
- **Routed wire:** a wire drawn as straight segments at any angle, bending only where it has to pass a part body or an occupied hole.
- Every requirement holds at 1280 × 800 and at 375 × 812 by touch (ADR-008), and follows [`ui-guidelines.md`](../ui-guidelines.md).

## Seeing every connection

### REQ-LAY-001 — Leg and wire ends always visible
- **Priority:** Must
- **Statement:** The system shall draw every part body below every leg end and wire end, so no body hides which hole a leg or wire is in.
- **Acceptance criteria:**
  - **Given** any build, **when** it is drawn, **then** every leg end and wire end is painted after every part body and every wire's line.
  - A property test over generated builds (at least 200, up to 30 parts and 40 wires each) finds no leg end or wire end whose center is covered by a part body drawn above it.
  - A leg end or wire end stays visible while its own part or wire is being dragged.
- **Notes:** Bodies can still overlap each other; that is the player's choice. Only the ends must show.

### REQ-LAY-002 — The focused item on top
- **Priority:** Must
- **Statement:** While a part or wire is focused, the system shall draw it above everything else on the board and fade the parts and wires it overlaps.
- **Acceptance criteria:**
  - **Given** two overlapping parts, **when** the lower one is selected, **then** it draws on top and the other fades (one faded opacity, added to the guidelines), until the selection ends.
  - Hovering with a mouse does the same while the pointer stays on the item; touch has no hover.
  - Faded items keep their leg ends at full strength (REQ-LAY-001).
  - Focus never changes the circuit, and is not an undoable edit.

### REQ-LAY-003 — Reaching what's underneath
- **Priority:** Must
- **Statement:** When the player taps or clicks a spot where several parts or wires overlap, the system shall act on the top one; a second tap or click on the same spot shall pick the next one down, in turn.
- **Acceptance criteria:**
  - **Given** three items under one point, **when** the player taps there three times (each tap more than the double-tap time apart), **then** the selection moves to each in turn, top to bottom, then back to the top.
  - The long-press menu on touch (and the right-click menu) lists every part and wire under that point by name (e.g. "R1 · 470 Ω resistor", "Red wire"), and choosing one selects it.
  - A second tap within the double-tap time keeps its current meaning (e.g. latching a pushbutton, REQ-INS-004; removing a bend, REQ-INT-014).
  - Works in both Playwright projects.

### REQ-LAY-004 — Board labels stay readable
- **Priority:** Should
- **Statement:** The system shall keep the row numbers and column letters readable whatever is drawn over them.
- **Acceptance criteria:**
  - **Given** a wire or part body crossing a row number or column letter, **when** the board is drawn, **then** the label is drawn above it, on a small backing in the board's color.
  - A labels test finds every row number and column letter painted after every wire and body.
- **Notes:** Proposed addition from the Phase 5 demo (a wire covered the row labels). Needs the roadmap change in open question 5.

### REQ-LAY-005 — Probes don't hide what they measure
- **Priority:** Should
- **Statement:** While a meter probe is in a hole, the system shall draw its body so it doesn't hide the part it is measuring.
- **Acceptance criteria:**
  - A probe's handle leans away from the nearest part body, toward the side with the most free space.
  - A probe over a part body fades it like a focused item (REQ-LAY-002) only while the probe is being dragged.
- **Notes:** Proposed addition from the Phase 5 demo (the red probe covered an LED). Needs the roadmap change in open question 5.

## Parts

### REQ-LAY-006 — Bodies lean into free space, and bend where the player puts them
- **Priority:** Should
- **Statement:** When the player places a part whose body sits to one side of its legs (an LED's dome, later a capacitor), the system shall put the body on the side with more empty holes nearby; and when the player drags the body's bend handle, the system shall move only the body, keeping the legs in their holes and drawing them bent to reach it.
- **Acceptance criteria:**
  - **Given** an LED placed with free holes on its left and other parts on its right, **then** its dome is drawn on the left.
  - **Given** an LED is selected, **then** a bend handle shows beside its dome, at least `--touch` to touch on a phone, like a selected wire's bend handles (REQ-INT-014).
  - **When** the player drags the bend handle, **then** the dome follows it and each leg is drawn from its hole to the dome; the legs stay in their holes, so the circuit is unchanged.
  - The dome can go at most 3 hole pitches from the midpoint of its two leg holes (the legs' reach) and never off the board; dragging further holds it at that limit.
  - Dragging the dome itself, not the handle, still moves the whole part (REQ-INT-007); the dome keeps the same place relative to its legs.
  - Flipping the part (which swaps its legs) keeps the dome where it is.
  - Each handle drag is one undo step.
  - The dome may be put over another part; fading (REQ-LAY-002) and picking (REQ-LAY-003) treat it as they treat any overlap. Wires already drawn keep their shape; Tidy routes around the dome where it now is.
  - A lesson's locked LED can still have its dome bent, as a locked battery's body can still be dragged (REQ-INT-007); this changes only the drawing.
  - Where the dome sits is saved in the document, so the same build always looks the same. Documents and lesson files that give only a side (`bodySide`) load with the dome in its usual place on that side.
  - A battery's body can still be dragged anywhere the player likes (Phase 5 demo fix); this requirement doesn't move it.
- **Notes:** Replaces the **Move to other side** control: the handle can put the dome on either side, or anywhere the legs reach.

## Wires

### REQ-LAY-007 — Routed wires
- **Priority:** Must
- **Statement:** When the player draws a new wire, the system shall route it as directly as it can: straight between its two holes when nothing is in the way, otherwise with as few short detours as needed to pass around part bodies and occupied holes.
- **Acceptance criteria:**
  - A wire whose straight line between its holes clears every part body and occupied hole stays one straight segment, at whatever angle that takes.
  - Otherwise, the route bends just past the corners of what is in the way, keeping a small gap (about a quarter of a hole pitch) from each body.
  - Across a set of at least 200 generated layouts, no routed wire crosses a part body or passes over an occupied hole other than its own ends (it keeps at least 0.45 hole pitch from the hole's center, so it clears the leg end).
  - Routes prefer the shortest path. A bend or a crossing with another wire is taken only when it saves length: each counts as half a hole pitch and one hole pitch of extra length respectively.
  - **If** no route exists, **then** the wire is drawn straight, as today, with a short notice: "No tidy route; drawn straight."
  - Dragging a wire's middle still adds a bend by hand (REQ-INT-014); a wire the player has bent by hand is never re-routed except by Tidy.
  - Routing a new wire on a board with 60 parts and 100 wires takes under 16 ms on the reference laptop.
  - Routing changes only the drawing: the wire's two holes, and so the circuit, are unchanged.

### REQ-LAY-008 — Tidy
- **Priority:** Must
- **Statement:** When the player chooses Tidy, the system shall re-route every wire on the board.
- **Acceptance criteria:**
  - Tidy is one undo step.
  - The netlist is identical before and after (checked in a property test).
  - Tidy finishes in under 500 ms on a board with 60 parts and 100 wires.
  - Tidy is reachable by mouse, keyboard and touch; where it sits in the toolbar is settled in the design and added to the guidelines first.

### REQ-LAY-009 — Readable crossings
- **Priority:** Should
- **Statement:** Where two wires cross, the system shall draw the upper one with a thin outline in the board's color, so the two read as separate wires that don't connect.
- **Acceptance criteria:**
  - The outline shows only where the wires cross, not along the whole wire.
  - A crossing never looks like a joint: nothing is drawn at the crossing point that looks like a leg end or wire end.

### REQ-LAY-010 — Wire colors from their ends
- **Priority:** Should
- **Statement:** When the player draws a wire from or to a + rail, the system shall make it red; from or to a − rail, black; otherwise, the color last chosen.
- **Acceptance criteria:**
  - The player can still recolor any wire, and that color is kept.
  - A wire with + at one end and − at the other is red (and is a short circuit the failure system reports).
- **Notes:** This already works (`defaultWireColor`); this phase only adds the requirement and its tests.

## Lessons

### REQ-LAY-011 — Lessons follow the same rules
- **Priority:** Must
- **Statement:** The system shall draw every lesson's starting circuit and solution ghost by the same rules.
- **Acceptance criteria:**
  - A content test finds no two part bodies overlapping in any lesson's starting circuit or ghost.
  - Ghost wires are routed (REQ-LAY-007).
  - Starting wires in lesson files keep the shape the file gives them; a lesson file can mark a wire to be routed instead.

## Open questions
1. **Route new wires automatically, or only on Tidy?** Proposed: route every new wire as it is drawn (REQ-LAY-007). The alternative keeps wires straight until the player chooses Tidy.
2. **Should Tidy re-route wires the player bent by hand?** Proposed: yes, since Tidy is one undo step away from being undone.
3. **Existing boards and lesson files:** proposed to keep their wires as they are, routing only new wires and Tidy, so nothing changes under the player.
4. **The cycle-through tap (REQ-LAY-003):** proposed as above. The alternative is only the long-press or right-click list, which is less discoverable on desktop.
5. **Roadmap additions:** REQ-LAY-004 (labels) and REQ-LAY-005 (probes) come from the Phase 5 demo and aren't in the roadmap's 5b scope yet. Proposed: add both.
6. **Other Phase 5 demo items** (the completion card covering the meter reading, framing that shows unpowered rails, Restart not turning a sideways board upright): proposed to leave them out of 5b, as they aren't about overlap or wires, and keep them in the roadmap's backlog.
7. **Bend handle or direct drag (REQ-LAY-006)?** Proposed: a handle beside the dome, shown when the LED is selected, so dragging the dome itself still moves the whole part as everywhere else. The alternative makes the dome itself the bend grip, as a battery's body is, and moves the LED only by its legs, which are small to grab on a phone.
8. **Free or snapped?** Proposed: the dome goes wherever it is dropped (to 0.1 hole pitch), so it can sit between holes. The alternative snaps it to whole holes, as the battery's body does.
9. **Keyboard:** proposed to leave the handle pointer- and touch-only for now, as wire bend handles are, and add keyboard access with Phase 6's accessibility pass.

## Traceability

| REQ ID | Priority | Design section | Tasks | Tests | Status |
|---|---|---|---|---|---|
| REQ-LAY-001 | Must | design §3, §5 Layer stack | T1, T2 | `src/render/layers.test.tsx` (200 builds), `src/render/layout.test.ts`, `src/render/visualRegistry.test.ts`, `tests/e2e/layout.spec.ts` | Done |
| REQ-LAY-002 | Must | design §5 Focus | T3 | `src/render/focus.test.ts`, `src/render/layers.test.tsx`, `tests/e2e/layout.spec.ts` | Done |
| REQ-LAY-003 | Must | design §5 Picking | T4 | `src/render/pick.test.ts`, `tests/e2e/layout.spec.ts` | Done |
| REQ-LAY-004 | Should | design §5 Layer stack | T2 | `src/render/layers.test.tsx`, `tests/e2e/layout.spec.ts` | Done |
| REQ-LAY-005 | Should | design §5 Probes | T11 | `src/circuit/layout.test.ts`, `src/render/focus.test.ts`, `tests/e2e/layout.spec.ts` | Done |
| REQ-LAY-006 | Should | design §3, §5 Body side, Bending the body | T5, T10, T12, T16 | `src/circuit/layout.test.ts`, `src/circuit/commands.test.ts`, `src/render/layout.test.ts`, `src/store/editor.test.ts`, `tests/e2e/layout.spec.ts` | Done |
| REQ-LAY-007 | Must | design §3, §5 Routing, When routing runs | T5, T6, T7 | `src/circuit/route.test.ts`, `src/circuit/commands.test.ts`, `src/store/editor.test.ts`, `tests/e2e/layout.spec.ts` | Done |
| REQ-LAY-008 | Must | design §5 Tidy | T7 | `src/circuit/commands.test.ts` (200 builds), `src/circuit/route.test.ts`, `src/store/editor.test.ts`, `src/interact/keyboard.test.ts`, `src/ui/help.test.ts`, `tests/e2e/layout.spec.ts` | Done |
| REQ-LAY-009 | Should | design §5 Crossings | T8 | `src/render/crossings.test.ts`, `tests/e2e/layout.spec.ts` | Done |
| REQ-LAY-010 | Should | design — | T9 | `src/circuit/commands.test.ts`, `src/store/editor.test.ts` | Done |
| REQ-LAY-011 | Must | design §5 Lesson check | T12 | `src/render/lessonLayout.test.ts`, `src/render/ghostRoutes.test.ts`, `src/store/editor.test.ts` | Done |
