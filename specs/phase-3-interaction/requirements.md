# Phase 3 — Interaction & instruments: Requirements

**Status:** Approved 2026-12-14 · Implemented, in exit review
**Roadmap entry:** [roadmap.md](../roadmap.md#phase-3--interaction--instruments)
**Last updated:** 2026-12-15

## Changelog
| Date | Change | Reason |
|---|---|---|
| 2026-12-14 | Initial draft | Phase 3 start |
| 2026-12-14 | Approved with open questions 1–5 as proposed. Step/speed moved to Phase 7a and multi-select/copy-paste to Phase 6 in the roadmap. | Product owner |
| 2026-12-15 | Traceability filled in: every requirement implemented and tested. No requirement changed. | Phase 3 exit |
| 2026-12-15 | Compact parts bin: REQ-INT-001 rows show name, icon and chosen value (description moves to part info), value menus with LED color dots and resistor bands; REQ-INT-003 uses long-press on touch instead of an info button. | Product owner design review during the Phase 3 exit demo |
| 2026-12-15 | REQ-INT-004: two-leg parts (resistor, diode, LED, battery) are placed leg by leg, the second leg in any direction within the part's span; same hole or Enter gives the default layout. | Product owner request during the Phase 3 exit demo |
| 2026-12-15 | REQ-INT-009 limited to parts with more than two legs; new REQ-INT-020 Flip for LED, diode and battery; REQ-INT-011, 017 and MOB-008 updated to match. | Product owner decision during the Phase 3 exit demo |
| 2026-12-15 | REQ-INS-005: the meter display has a resolution (0.1 mV, 0.1 µA); smaller readings show as zero. | Product owner request during the Phase 3 exit demo: an open circuit read −0.008118 nA |
| 2026-12-15 | REQ-INS-004 and REQ-INT-017: P holds a selected pushbutton and flips a selected slide switch, so buttons work without a pointer. | Product owner request during the Phase 3 exit demo |
| 2026-12-15 | REQ-INT-017: shortcuts are listed in the Help panel as keycaps (was the controls tip). | Phase 4b UI clean-up (REQ-UI-005) |
| 2026-12-15 | REQ-INT-011: menu items stay 44 px for touch, 32 px with a fine pointer, and show shortcuts as keycaps. | Phase 4b UI clean-up (REQ-UI-007), approved design |
| 2026-12-15 | REQ-INT-007: dragging a battery's body moves only the body. REQ-CMP-011: the body is drawn off the board by default, also when a circuit stores no body. | Phase 5 exit-review demo: in every lesson the battery's body covered rows a–b, and it couldn't be moved off them; the product owner chose to draw it off the board and let it be dragged |
| 2026-12-15 | REQ-CMP-010: LEDs show + and − beside their legs, a longer bent anode leg and a clear flat edge on the cathode side. | Phase 5 exit-review demo: on the board you couldn't tell an LED's anode from its cathode, so a backwards LED didn't look backwards, though the lessons talk about its long and short legs; the product owner chose all three cues |
| 2026-12-15 | REQ-CMP-010: an LED's + and − sit in the gap right next to their leg's hole, never over another hole. | Phase 5 exit-review demo: the LED's + reached over the next hole along |
| 2026-12-15 | REQ-INT-001: opening or closing the bin leaves the view alone (REQ-BB-011). | Phase 5 exit-review demo: opening Parts in lesson 1.4 refitted the board and halved the zoom, because a panel opening was treated like the window shrinking; the product owner asked for side panels to leave the view alone everywhere, not a lesson-only rule |
| 2026-12-15 | REQ-INT-001: opening a lesson or free build resets the bin to its default for the window width. | Phase 5 exit-review demo: the bin, opened in lesson 1.4 in an 800 px window, stayed open into 1.5 and left the board a 265 px strip, so the lesson could only be framed at whole-board zoom |
| 2026-12-16 | REQ-CMP-010: a slide switch shows A and B beside its outer legs. | Phase 5 exit-review demo: 4.2 says "at A" and "at B", but nothing on the switch showed which leg or position was A |
| 2026-12-16 | REQ-INS-004: double-click, double-tap or double-P latches a pushbutton down; one more press lets it go. | Phase 5 exit-review demo: lessons 4.3 (OR) and 4.4 (AND) need both buttons held at once, which no mouse, finger or key could do; product owner chose "Double-click to latch" |

## Scope
Building and measuring a circuit by hand on any device: a parts bin; placing, moving, rotating and deleting parts; drawing, recoloring, bending and deleting wires; undo/redo; running and stopping the simulation with live results on the board (LEDs light, switches and buttons work); a multimeter (volts, amps, ohms, continuity) with probes you put in holes; and an inspector for the selected part. Each Phase 2 part gets its visual (`visual.tsx` in its folder). Everything works with mouse, trackpad, keyboard and touch, on a phone in portrait.

## Out of scope
- **Step and speed controls** — DC circuits have no time to step through yet. Proposed: move them to Phase 7a with transient analysis (open question 1).
- **Multi-select, copy/paste** — proposed for Phase 6, Sandbox (open question 2).
- **Stress bar in the inspector, damage, heat, smoke** — Phase 4 (ratings aren't used until then).
- **Saving circuits, autosave, import/export** — Phase 6. Reloading the page starts an empty board.
- **Oscilloscope** — Phase 7a.
- **Current-flow animation, LED glow effects beyond a lit/unlit look with brightness, sound effects** other than the continuity beep — Phase 9 polish.
- **Keyboard-only placement and wiring** (moving between holes with arrow keys) — Phase 9, accessibility.

## Conventions
- **Hole occupancy:** like a real breadboard, a hole holds at most one leg or wire end. An *occupied* hole is not a valid target for another leg, wire end or probe tip.
- **Footprint:** the hole offsets of a part's pins relative to its first pin at rotation 0, defined in its part folder (e.g. resistor: pin 2 four rows to the right of pin 1; LED: anode and cathode in adjacent rows; pushbutton: four legs straddling the channel).
- **Valid placement:** every pin lands on an existing, unoccupied hole.
- **Tap / click:** a press and release with less than 10 px movement (Phase 1 slop). **Long-press:** 400 ms hold without moving (Phase 1).
- **Running / stopped:** the simulation is either running (power on, live results) or stopped (power off, nothing flows).
- Every E2E acceptance criterion runs in both the `desktop` and `mobile-touch` Playwright projects unless it names one input type (ADR-008).

---

## Parts and visuals (REQ-CMP)

### REQ-CMP-010 — Part visuals
- **Priority:** Must
- **Statement:** The system shall draw every Phase 2 part kind from a `visual.tsx` in its part folder, showing its legs in the holes it occupies and its current state.
- **Acceptance criteria:**
  - Each kind (battery, resistor, diode, LED, slide switch, pushbutton) has a `visual.tsx` that the render layer finds through the visual registry (ADR-006); a conformance test checks every registered kind has one.
  - Resistors show color bands that encode their value correctly (unit test over all 61 values); LEDs show their color and which leg is which: a **+** beside the anode's hole and a **−** beside the cathode's (in the rails' sign colors, upright at every board rotation, in the gap right next to the leg's hole and never over another hole), an anode leg drawn longer with a bend, and a flat edge on the cathode side of the dome; diodes show a cathode band; the slide switch shows its position; the pushbutton shows when it's pressed.
  - A slide switch shows an **A** and a **B** beside its outer legs, on its body in the gap just beyond each leg's hole, upright at every board rotation; the handle sits toward the letter of its position.
  - Each leg is drawn ending in the center of its hole at every rotation.

### REQ-CMP-011 — Footprints and labels
- **Priority:** Must
- **Statement:** Each part definition shall declare a default footprint and a label prefix, and the system shall label placed parts automatically.
- **Acceptance criteria:**
  - Footprints exist for every kind; a battery's footprint places its `+` and `−` leads in adjacent rail holes (`top+:n`, `top-:n`).
  - A battery's body is drawn off the board, 3 holes beyond the rails its leads are in, until the player moves it; it never covers holes by default. This holds for circuits that store no body position (lessons, older saves).
  - New parts get the lowest free label for their prefix: `B1`, `R1`, `R2`, `D1`, `LED1`, `SW1`, `S1`; deleting `R1` and adding a resistor reuses `R1`.

---

## Building (REQ-INT)

### REQ-INT-001 — Parts bin
- **Priority:** Must
- **Statement:** The system shall provide a parts bin listing every catalog part by category (Power, Passive, Semiconductors, Input) with its name, an icon and its chosen value, one compact row per part. The description is part of the part information (REQ-INT-003).
- **Acceptance criteria:**
  - The bin lists all six Phase 2 kinds under the right categories; the test fixture part never appears.
  - On a wide screen the bin is a side panel; on a phone it's a bottom sheet opened from the toolbar. Opening or closing it never changes the zoom or moves the board on screen (REQ-BB-011). On a wide screen it starts open when the window is at least 1,024 px wide and closed otherwise; the player's choice lasts until a lesson or free build is opened, which resets it to that default.
  - Kinds with several variants offer a value menu on the row before placing: resistor value (all 61, default 470 Ω), LED color (default red), battery type (default 9 V). Kinds with one variant show its type as text.
  - LED colors show a color dot, and resistor values show their color bands, in the row and in the menu.

### REQ-INT-002 — Search the parts bin
- **Priority:** Must
- **Statement:** When the player types in the parts-bin search box, the system shall show only parts whose name, description or variant name matches, and preselect the matching variant.
- **Acceptance criteria:**
  - "470" shows the resistor with 470 Ω preselected; "green" shows the LED with green preselected; "batt" shows the battery; "zzz" shows a "No parts match" message.
  - Matching ignores case; "k" units match ("4.7k" finds 4.7 kΩ).

### REQ-INT-003 — Part information
- **Priority:** Should
- **Statement:** The system shall show a part's full description and key values (e.g. forward voltage, internal resistance) on hover with a mouse, and on an info button or long-press on touch.
- **Acceptance criteria:**
  - Hovering a bin entry for 500 ms (desktop) or long-pressing it (mobile-touch) shows the details; they close on pointer leave, tap elsewhere or Escape.

### REQ-INT-004 — Place a part
- **Priority:** Must
- **Statement:** When the player picks a part from the bin, the system shall show a ghost of it that snaps to holes, and place it where the player drops or taps if the placement is valid.
- **Acceptance criteria:**
  - **Two-leg parts (resistor, diode, LED, battery) are placed leg by leg:** clicking or tapping a hole places the first leg there, and the mode banner names that leg (e.g. "anode (+, long leg)"). The part then stretches from that leg to the pointer, and a second click or tap on another hole puts the other leg there, in any direction, so no rotation is needed. The second hole must be free and within the part's span (any distance for battery leads). Clicking or tapping the first hole again, or pressing Enter, places the part in its default layout.
  - **Parts with more legs** (slide switch, pushbutton): clicking or tapping a hole places the part with its first pin there; R rotates the ghost first.
  - **Desktop:** clicking an entry enters placing mode; dragging an entry onto the board places a part with more legs, or sets the first leg of a two-leg part.
  - **Touch:** tapping an entry closes the sheet and enters placing mode; dragging an entry onto the board works as on desktop.
  - While placing, the ghost snaps to the nearest hole and is drawn in a "can't place" style over an invalid placement; dropping there places nothing.
  - Escape or a Cancel button leaves placing mode without changes; after the first leg, Escape goes back to choosing the first leg.
  - After placing, the new part is selected and every pin is recorded in its hole (`pinHoles`).

### REQ-INT-005 — Touch precision
- **Priority:** Must
- **Statement:** While a finger drags a part, leg, wire end or probe, the system shall draw it offset above the finger and show a magnifier of the target hole, so the finger never hides where it will land.
- **Acceptance criteria:**
  - In the mobile-touch project the dragged item is drawn at least 40 CSS px above the touch point, and a magnifier showing the snapped hole and its key is visible while dragging and gone after release.
  - Releasing places the item at the hole shown in the magnifier.

### REQ-INT-006 — Select
- **Priority:** Must
- **Statement:** When the player clicks or taps a part or wire, the system shall select it; clicking or tapping empty board clears the selection.
- **Acceptance criteria:**
  - The selection is outlined; one item at a time is selected; Escape clears it.
  - Selecting doesn't change the circuit or the undo history.

### REQ-INT-007 — Move a part
- **Priority:** Must
- **Statement:** When the player drags a part, the system shall move all its legs together, snapping to holes, and keep the move only if the new placement is valid.
- **Acceptance criteria:**
  - Dragging a resistor three rows to the right moves both pins three rows; dropping on an invalid spot returns it to where it was.
  - One-finger drag on a part moves it; one-finger drag on empty board still pans (REQ-MOB-003).
  - A battery is the exception: dragging its body moves only the body, in whole holes, anywhere up to 5 holes past the board's edge, on or off the board. Its leads stay in their holes and stretch to follow. Its leads move one at a time (REQ-INT-008).

### REQ-INT-008 — Bend a leg
- **Priority:** Should
- **Statement:** When the player drags the end of one leg of a two-leg part, the system shall move only that leg, within the part's maximum span.
- **Acceptance criteria:**
  - A resistor leg can be moved so it spans from 1 to 8 holes (straight-line distance in board units); beyond that the ghost shows "can't place".
  - A battery lead can be moved to any free hole.

### REQ-INT-009 — Rotate
- **Priority:** Must
- **Statement:** When the player rotates a selected part with more than two legs (slide switch, pushbutton) with the R key, toolbar button or context menu, the system shall turn it 90° clockwise about its first pin if the result is valid. Two-leg parts are placed leg by leg (REQ-INT-004) and adjusted by dragging a leg (REQ-INT-008), so Rotate isn't offered for them and R does nothing.
- **Acceptance criteria:**
  - Four rotations return the part to its original holes.
  - A rotation that would put a pin off the board or in an occupied hole is refused with a brief message, and the part stays as it was.
  - Pressing R while placing a part with more than two legs rotates the ghost.
  - With a resistor, diode, LED or battery selected, no Rotate button or menu item is shown.

### REQ-INT-010 — Delete
- **Priority:** Must
- **Statement:** When the player deletes the selected part or wire (Delete or Backspace key, toolbar button or context menu), the system shall remove it.
- **Acceptance criteria:**
  - After deletion the item is gone from the board and the document, and its holes are free.

### REQ-INT-011 — Context menu
- **Priority:** Must
- **Statement:** When the player long-presses a part or wire on touch, or right-clicks it with a mouse or trackpad, the system shall open a menu with the actions that apply (Rotate or Flip where they apply, Delete, Inspect, and for wires a color choice).
- **Acceptance criteria:**
  - With touch each menu item is at least 44 × 44 CSS px; with a mouse or trackpad (fine pointer) items are at least 32 px tall. Items show their keyboard shortcut as a keycap. The menu closes on choice, tap elsewhere or Escape.
  - Long-press on an empty hole still highlights connected holes (REQ-MOB-004).

### REQ-INT-012 — Draw a wire
- **Priority:** Must
- **Statement:** While wire mode is on (toolbar button or W key), when the player drags from one free hole to another, or clicks or taps one free hole and then another, the system shall add a wire between them.
- **Acceptance criteria:**
  - Both gestures create one wire whose `from` and `to` are the two holes; a wire to the same hole or to an occupied hole is not created.
  - A rubber-band preview follows the pointer from the first hole; Escape or Cancel abandons it.
  - Wire mode stays on until turned off, so several wires can be drawn in a row; its button shows when it's on.
  - In wire mode, panning still works by two-finger trackpad scroll, two-finger touch, keyboard, and dragging that starts on empty board away from holes (farther than half a hole from any hole).

### REQ-INT-013 — Wire colors
- **Priority:** Must
- **Statement:** The system shall give each new wire a color and let the player change a selected wire's color.
- **Acceptance criteria:**
  - Eight colors are available: red, black, blue, green, yellow, orange, white, purple.
  - A new wire is red if either end is in a `+` rail hole, black if either end is in a `−` rail hole, otherwise the color last chosen in the wire palette (initially green).
  - Changing color is one undoable edit.

### REQ-INT-014 — Edit wire ends and bends
- **Priority:** Should
- **Statement:** When the player drags a selected wire's end, the system shall move that end to another free hole; when the player drags the middle of a selected wire, the system shall add a bend point, and dragging a bend point moves it.
- **Acceptance criteria:**
  - After moving an end, the wire's connectivity follows the new hole.
  - Bend points are visual only: adding or moving one doesn't change the netlist or the simulation result.
  - Double-clicking or double-tapping a bend point removes it.

### REQ-INT-015 — Undo and redo
- **Priority:** Must
- **Statement:** The system shall let the player undo and redo every change to the circuit (place, move, bend, rotate, delete, add wire, recolor, edit wire, change variant), with Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z or Ctrl+Y, and toolbar buttons.
- **Acceptance criteria:**
  - A property-based test of random edit sequences shows that undoing all of them restores the initial document exactly, and redoing all of them restores the final one.
  - A drag counts as one edit, however far it moves.
  - Selection, viewport, run state, switch and button positions and meter settings are not part of the history.
  - At least 200 edits can be undone; a new edit after undo clears the redo stack.
  - The buttons are disabled when there's nothing to undo or redo.

### REQ-INT-016 — Highlight across wires
- **Priority:** Must
- **Statement:** When the player hovers or long-presses a hole, the system shall highlight every hole connected to it through the board and through wires.
- **Acceptance criteria:**
  - With a wire from `c10` to `c20`, hovering `a10` highlights the 10 holes of strips 10 a–e and 20 a–e.
  - Parts (including closed switches) don't extend the highlight; it shows wiring, not current paths.

### REQ-INT-017 — Keyboard shortcuts
- **Priority:** Should
- **Statement:** The system shall provide keyboard shortcuts for the main actions and list them in the Help panel.
- **Acceptance criteria:**
  - R rotate, F flip, Delete/Backspace delete, W wire mode, Escape cancel or deselect, Ctrl/Cmd+Z undo, Ctrl/Cmd+Shift+Z and Ctrl+Y redo, Space run/stop when the board has focus, M meter on/off, P press (hold) the selected pushbutton or flip the selected slide switch.
  - Shortcuts don't fire while typing in the search box.
  - The Help panel (REQ-BB-019) adds the building controls for the detected input type, shortcuts shown as keycaps.

### REQ-INT-018 — Change a part's value
- **Priority:** Should
- **Statement:** When a resistor, LED or battery is selected, the system shall let the player change its variant (value, color, type) from the inspector without moving it.
- **Acceptance criteria:**
  - Changing 470 Ω to 1 kΩ keeps the same holes and label, re-solves, and is one undoable edit.

---

## Running and instruments (REQ-INS)

### REQ-INS-001 — Run and stop
- **Priority:** Must
- **Statement:** The system shall provide a Run/Stop control; while running, the system shall send every circuit change to the simulation and show the results; while stopped, nothing is powered.
- **Acceptance criteria:**
  - Starting: stopped. Pressing Run (button or Space) lights the LED in 9 V → 470 Ω → red LED within 500 ms; pressing Stop turns it off.
  - While running, editing the circuit (move, delete, add wire, change value) updates the results without pressing Run again; no re-solve happens in the middle of a drag, only when it's dropped.
  - The control's state is announced to screen readers (`aria-pressed`) and visible at all screen sizes.

### REQ-INS-002 — Reset
- **Priority:** Must
- **Statement:** When the player presses Reset, the system shall stop the simulation and return every switch and button to its default position, without changing the circuit.
- **Acceptance criteria:**
  - After Reset the document is unchanged, the simulation is stopped, the slide switch is at `a` and buttons are released.

### REQ-INS-003 — Live results on the board
- **Priority:** Must
- **Statement:** While running, the system shall show each part's state from the latest snapshot: LEDs lit with brightness from the simulation, and switches and buttons in their current positions.
- **Acceptance criteria:**
  - An LED's visual exposes its brightness (`data-brightness`) equal to the snapshot's within 1%, and looks lit only when the snapshot says `lit`.
  - Snapshots older than the latest change are never shown (REQ-SIM-014).
  - If the simulation can't converge, a non-blocking notice says so, and the last good results stay visible.

### REQ-INS-004 — Operate switches and buttons
- **Priority:** Must
- **Statement:** When the player presses a pushbutton's cap, the system shall hold it pressed until release; when the player taps or clicks a slide switch's handle, the system shall flip it — whether running or stopped.
- **Acceptance criteria:**
  - In R9 (9 V → pushbutton → 470 Ω → LED) while running, holding the cap lights the LED and releasing turns it off, by mouse and by touch.
  - Pressing the cap never starts a drag of the part; dragging the rest of the part body moves it.
  - Switch and button positions are not undoable edits (REQ-INT-015) and are sent with `setInput`, not a reload.
  - By keyboard: with a pushbutton selected, holding P holds it pressed until P is released (or the window loses focus); with a slide switch selected, pressing P flips it. Key repeat doesn't flip a switch again.
  - **Latching:** a double-click or double-tap on a pushbutton's cap (or pressing P twice quickly with it selected) latches it: it stays pressed after the second release, so the player can hold two buttons at once. The next press and release of that cap (or of P) lets it go. Losing window focus or pressing Stop never lets go of a latched button; Reset and Restart do, as they put every input back to its default. A slide switch never latches: a double-click flips it twice. Tested by mouse, touch and keyboard, including two latched buttons lighting an LED only when both are down.

### REQ-INS-005 — Multimeter
- **Priority:** Must
- **Statement:** The system shall provide a multimeter with a mode selector (Off, V, A, Ω, continuity), a display, and red and black probes that the player places in holes.
- **Acceptance criteria:**
  - The meter is a floating panel on wide screens and a bottom sheet on phones; its probes are drawn on the board with leads.
  - Each probe tip snaps to a hole by drag (with the touch precision of REQ-INT-005) and can be put back in the meter; a probe may share a hole with a leg or wire (it touches the metal, it doesn't take the hole).
  - The display shows the reading with auto-ranging units and 4 significant figures (e.g. `14.90 mA`, `4.500 V`, `2.200 kΩ`), `OL` when over range or open, and `- - - -` when a probe isn't placed.
  - Like a real meter, the display has a resolution of 0.1 mV in V mode and 0.1 µA in A mode: smaller readings show as zero with no sign (`0.000 V`, `0.000 A`), so calculation noise never appears.

### REQ-INS-006 — Measure voltage
- **Priority:** Must
- **Statement:** In V mode while running, the multimeter shall read the voltage of the red probe's node relative to the black probe's node, loading the circuit like a 10 MΩ resistor.
- **Acceptance criteria:**
  - Across the R2 divider's lower resistor it reads within 2% of 4.500 V; with the probes swapped it reads negative.
  - While stopped it reads `0.000 V`.

### REQ-INS-007 — Measure current
- **Priority:** Must
- **Statement:** In A mode while running, the multimeter shall act as a 0.1 Ω connection between its probes and read the current flowing into the red probe and out of the black probe.
- **Acceptance criteria:**
  - With R1 built with a gap between the resistor and the LED, and the probes bridging the gap (red on the resistor side), it reads within 2% of 14.85 mA and the LED lights; reversed probes read negative.
  - Connected straight across a battery, it reads the short-circuit current (the meter has no fuse until Phase 4).

### REQ-INS-008 — Measure resistance
- **Priority:** Must
- **Statement:** In Ω mode, the multimeter shall read the resistance between its probes when no power source is connected to the probed parts, and otherwise show that the circuit must be unpowered.
- **Acceptance criteria:**
  - A lone 2.2 kΩ resistor reads within 2% of 2.200 kΩ; 2.2 kΩ ∥ 4.7 kΩ reads within 2% of 1.499 kΩ; an open reads `OL`.
  - If the probes' nodes connect (through any parts or wires) to a battery and the simulation is running, the display shows `PWR` and a hint "Stop the simulation or disconnect the battery to measure resistance".
  - While stopped, resistance is measured with all batteries treated as off (open).

### REQ-INS-009 — Continuity
- **Priority:** Must
- **Statement:** In continuity mode, the multimeter shall show whether its probes are connected through less than 50 Ω, with a visible indicator and a beep.
- **Acceptance criteria:**
  - Probes in the same strip, or joined by a wire or a pressed button: indicator on. Through 470 Ω, or open: off.
  - The beep is a synthesized tone that plays while connected and respects a mute setting; the indicator works with sound muted (E2E checks the indicator only).
  - Same "unpowered only" rule as Ω mode.

### REQ-INS-010 — Inspector
- **Priority:** Must
- **Statement:** When a part is selected, the system shall show an inspector with its label, name and value, and while running its pin voltages, current, power and state.
- **Acceptance criteria:**
  - For R1's LED while running: label `LED1`, "Red LED", voltage across it, current within 2% of 14.85 mA, power, and "Lit" with its brightness as a percentage (snapshot brightness × 100, rounded).
  - A part not in a complete circuit shows "Not part of a complete circuit"; a part with a leg not in a hole shows "Not plugged in".
  - Values update with each new snapshot; while stopped they show "Simulation stopped".
  - The inspector is a side panel on wide screens and a bottom sheet on phones, and can be closed.

---

## Mobile (REQ-MOB)

### REQ-MOB-008 — Phone toolbar for building
- **Priority:** Must
- **Statement:** On a phone, the system shall provide a bottom toolbar with Parts, Wire, Run/Stop, Undo, Redo, Meter and, when something is selected, Rotate or Flip where they apply and Delete, each with a touch target of at least 44 × 44 CSS px.
- **Acceptance criteria:**
  - All toolbar buttons are visible and reachable at 360 × 640 and 390 × 844 in portrait without horizontal scrolling.

### REQ-MOB-009 — Bottom sheets
- **Priority:** Must
- **Statement:** On a phone, the system shall show the parts bin, inspector and multimeter as bottom sheets that can be dragged between peek, half and full heights and closed, leaving the board usable above them.
- **Acceptance criteria:**
  - Each sheet opens at half height; dragging its handle changes the height; at peek height the board remains pannable above it.
  - Only one sheet is open at a time; opening another closes the first.

---

## Exit scenario (REQ-INT, REQ-INS)

### REQ-INT-019 — Build and measure end to end
- **Priority:** Must
- **Statement:** A player shall be able to build 9 V → 470 Ω → red LED from the parts bin, run it, and read the LED current on the multimeter, on desktop and on a phone.
- **Acceptance criteria:**
  - An E2E test, using only the UI in both Playwright projects: places a 9 V battery, a 470 Ω resistor and a red LED from the bin; adds the wires; runs; places the meter in A mode in series with the LED; reads within 2% of 14.85 mA; sees the LED lit; then undoes every edit back to an empty board.

### REQ-INT-020 — Flip a polarized part
- **Priority:** Should
- **Statement:** When the player flips a selected LED, diode or battery (F key, inspector button, context menu or phone selection bar), the system shall swap the holes of its two legs, so a part put in backwards can be turned around in place.
- **Acceptance criteria:**
  - Flipping swaps the two legs' holes and keeps the label and value; flipping twice restores the original; each flip is one undo step.
  - Flip isn't offered for resistors (no polarity) or for parts with more than two legs.

---

## Open questions (for the product owner)

1. **Step and speed controls.** The roadmap puts play/pause/step/reset and a speed control in Phase 3. With DC only, there's no time to step through or speed up. Proposed: Phase 3 ships Run/Stop and Reset; Step and Speed move to Phase 7a with transient analysis (roadmap change).
2. **Multi-select and copy/paste.** The product scope lists them under interaction, but the Phase 3 roadmap entry doesn't. Proposed: Phase 6 (Sandbox), where bigger circuits make them worthwhile (roadmap change).
3. **Editing while running.** Proposed: allowed, with results updating live — seeing the LED go out when you pull a wire is the point. (Some simulators lock editing while running.)
4. **One leg per hole.** Proposed: enforced, as on a real breadboard. Probes are the exception (they touch the metal).
5. **Ω while running.** Proposed: blocked with `PWR` and a hint, as a real meter would give a wrong reading; while stopped, batteries count as disconnected so you can measure in place.

## Traceability

| REQ ID | Priority | Design section | Tasks | Tests | Status |
|---|---|---|---|---|---|
| REQ-CMP-010 | Must | design §8 | T6 | `src/parts/resistor/bands.test.ts`, `src/render/visualRegistry.test.ts`, `tests/e2e/parts.spec.ts` | Done |
| REQ-CMP-011 | Must | design §3.2, §5 | T1, T3 | `src/catalog/conformance.test.ts`, `src/circuit/labels.test.ts` | Done |
| REQ-INT-001 | Must | design §10 | T8, T11 | `src/catalog/conformance.test.ts`, `src/parts/resistor/bands.test.ts`, `src/ui/search.test.ts`, `tests/e2e/bin.spec.ts` | Done |
| REQ-INT-002 | Must | design §10 | T8 | `src/ui/search.test.ts`, `tests/e2e/bin.spec.ts` | Done |
| REQ-INT-003 | Should | design §10 | T8, T11 | `src/ui/partFacts.test.ts`, `tests/e2e/bin.spec.ts` | Done |
| REQ-INT-004 | Must | design §4, §5, §6, §9 | T2, T5, T7, T8, T12 | `src/circuit/commands.test.ts`, `src/circuit/placement.test.ts`, `src/interact/editGestures.test.ts`, `src/interact/keyboard.test.ts`, `src/store/editor.test.ts`, `src/ui/placingText.test.ts`, `tests/e2e/place.spec.ts` | Done |
| REQ-INT-005 | Must | design §8, §9 | T6, T7 | `tests/e2e/place.spec.ts` | Done |
| REQ-INT-006 | Must | design §6, §9 | T5, T7 | `src/interact/editGestures.test.ts`, `src/store/editor.test.ts`, `tests/e2e/edit.spec.ts` | Done |
| REQ-INT-007 | Must | design §4, §5, §9 | T2, T3, T7 | `src/circuit/commands.test.ts`, `src/circuit/placement.test.ts`, `src/interact/editGestures.test.ts`, `src/store/editor.test.ts`, `tests/e2e/edit.spec.ts` | Done |
| REQ-INT-008 | Should | design §4, §5 | T2, T3, T7 | `src/circuit/commands.test.ts`, `src/circuit/placement.test.ts`, `tests/e2e/edit.spec.ts` | Done |
| REQ-INT-009 | Must | design §4, §5 | T2, T3, T7, T13 | `src/circuit/commands.test.ts`, `src/circuit/placement.test.ts`, `src/store/editor.test.ts`, `tests/e2e/edit.spec.ts` | Done |
| REQ-INT-010 | Must | design §5 | T3, T7 | `src/circuit/commands.test.ts`, `src/store/editor.test.ts`, `tests/e2e/edit.spec.ts` | Done |
| REQ-INT-011 | Must | design §9, §10 | T7, T8 | `src/interact/editGestures.test.ts`, `tests/e2e/edit.spec.ts` | Done |
| REQ-INT-012 | Must | design §5, §9 | T3, T5, T7 | `src/circuit/commands.test.ts`, `src/interact/editGestures.test.ts`, `src/store/editor.test.ts`, `tests/e2e/wire.spec.ts` | Done |
| REQ-INT-013 | Must | design §5 | T3, T8 | `src/circuit/commands.test.ts`, `tests/e2e/wire.spec.ts` | Done |
| REQ-INT-014 | Should | design §5, §8, §9 | T3, T5, T7 | `src/circuit/commands.test.ts`, `src/interact/editGestures.test.ts`, `src/store/editor.test.ts`, `tests/e2e/wire.spec.ts` | Done |
| REQ-INT-015 | Must | design §6 | T5 | `src/store/history.test.ts`, `tests/e2e/edit.spec.ts` | Done |
| REQ-INT-016 | Must | design §8 | T2, T6 | `src/circuit/connectivity.test.ts`, `src/store/simBridge.test.ts`, `tests/e2e/highlight.spec.ts` | Done |
| REQ-INT-017 | Should | design §9.3 | T7, T8 | `src/interact/keyboard.test.ts`, `src/ui/controlsTip.test.ts`, `tests/e2e/edit.spec.ts`, `tests/e2e/run.spec.ts` | Done |
| REQ-INT-018 | Should | design §5, §10 | T3, T8 | `src/circuit/commands.test.ts`, `tests/e2e/edit.spec.ts` | Done |
| REQ-INT-019 | Must | design §13 | T9 | `tests/e2e/build-and-measure.spec.ts` | Done |
| REQ-INT-020 | Should | design §4, §5, §10 | T13 | `src/circuit/commands.test.ts`, `src/interact/keyboard.test.ts`, `src/store/editor.test.ts`, `tests/e2e/edit.spec.ts` | Done |
| REQ-INS-001 | Must | design §6, §7.1 | T4, T5, T8 | `src/sim/instruments/meter.test.ts`, `src/store/simBridge.test.ts`, `src/worker/handler.test.ts`, `tests/e2e/run.spec.ts` | Done |
| REQ-INS-002 | Must | design §6 | T5, T8 | `src/store/simBridge.test.ts`, `tests/e2e/run.spec.ts` | Done |
| REQ-INS-003 | Must | design §8 | T5, T6 | `tests/e2e/run.spec.ts` | Done |
| REQ-INS-004 | Must | design §6, §9 | T5, T7 | `src/interact/editGestures.test.ts`, `src/store/simBridge.test.ts`, `tests/e2e/run.spec.ts`, `src/interact/keyboard.test.ts` | Done |
| REQ-INS-005 | Must | design §7.2, §8, §10 | T4, T8 | `src/sim/instruments/meter.test.ts`, `src/store/editor.test.ts`, `src/ui/format.test.ts`, `src/worker/handler.test.ts`, `tests/e2e/meter.spec.ts` | Done |
| REQ-INS-006 | Must | design §7.2 | T4, T8 | `src/sim/instruments/meter.test.ts`, `tests/e2e/meter.spec.ts` | Done |
| REQ-INS-007 | Must | design §7.2 | T4, T8 | `src/sim/instruments/meter.test.ts`, `src/store/simBridge.test.ts`, `tests/e2e/build-and-measure.spec.ts` | Done |
| REQ-INS-008 | Must | design §7.2 | T4, T8 | `src/sim/instruments/meter.test.ts`, `tests/e2e/meter.spec.ts` | Done |
| REQ-INS-009 | Must | design §7.2, §11 | T4, T8 | `src/audio/beep.test.ts`, `src/sim/instruments/meter.test.ts`, `tests/e2e/meter.spec.ts` | Done |
| REQ-INS-010 | Must | design §10 | T8 | `src/ui/format.test.ts`, `tests/e2e/inspector.spec.ts`, `src/ui/inspectorSide.test.ts`, `src/ui/inspectorValues.test.ts` | Done |
| REQ-MOB-008 | Must | design §10 | T8 | `tests/e2e/phone.spec.ts` | Done |
| REQ-MOB-009 | Must | design §10 | T8 | `tests/e2e/phone.spec.ts` | Done |
