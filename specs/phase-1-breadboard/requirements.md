# Phase 1 — Breadboard model & rendering: Requirements

**Status:** Approved 2026-12-14 (incl. adaptive-controls amendment)
**Roadmap entry:** [roadmap.md](../roadmap.md#phase-1--breadboard-model--rendering)
**Last updated:** 2026-12-14

## Changelog
| Date | Change | Reason |
|---|---|---|
| 2026-12-14 | Initial draft | Phase 1 start |
| 2026-12-14 | Approved. REQ-BB-013 pan limit restated per axis (at least 20% of the board area's width and of its height stay overlapped by the board) so it is well defined and testable. | Found while designing the pan clamp |
| 2026-12-14 | Controls made adaptive to the input device: REQ-BB-012 rewritten (pinch / ctrl-scroll / mouse wheel zoom), REQ-BB-013 covers click-drag on any pointer; new REQ-BB-017 (trackpad two-finger scroll pans), REQ-BB-018 (keyboard zoom and pan), REQ-BB-019 (controls tip). | Product owner: no mouse on their computer; controls must be intuitive on any device |
| 2026-12-15 | REQ-BB-019: the tip becomes the Help panel (sections of action and control rows, shortcuts as keycaps) and the help button is named "Help" instead of "Controls". | Phase 4b UI clean-up (REQ-UI-005), approved design |
| 2026-12-15 | REQ-BB-016: rails are named by color, sign and the screen side they are on, not "Top" and "Bottom". | Phase 5 exit-review demo: with the board upright, "Top + rail" named a rail on the right edge; the product owner chose to fix it |
| 2026-12-15 | REQ-BB-016: the readout's count matches the highlight, wires included. | Phase 5 exit-review demo: lesson 1.1 lit ten holes and said so, while the readout said "5 holes connected"; the product owner chose to fix it |
| 2026-12-15 | REQ-BB-011: fit and the pan limits include any battery body drawn off the board. | Phase 5 exit-review demo: in every lesson the battery's body covered rows a–b, and it couldn't be moved off them; the product owner chose to draw it off the board and let it be dragged |
| 2026-12-15 | REQ-BB-011: a side panel opening or closing leaves the zoom and the board's place on screen unchanged. | Phase 5 exit-review demo: opening Parts in lesson 1.4 refitted the board and halved the zoom, because a panel opening was treated like the window shrinking; the product owner asked for side panels to leave the view alone everywhere, not a lesson-only rule |

## Scope
A correct model of a full-size 830-point breadboard and how its holes connect (strips, center channel, rails, optional split rails); an SVG rendering of it inside a responsive app shell; zoom and pan by mouse, trackpad and touch; and highlighting of every hole connected to the one under the pointer (hover) or finger (press-and-hold).

## Out of scope
- Placing components, wires, and highlighting across wires (Phase 3).
- Anything electrical beyond which holes the board itself connects (Phase 2).
- Keyboard navigation between holes (Phase 9, accessibility).
- Saving the view or the split-rail setting (Phase 6).
- Formal performance budgets (Phase 9). Phase 1 only has to feel smooth in the demo.

## Conventions
- **Hole keys:** terminal holes are `<column><row>`, e.g. `a1`, `j63`. Rail holes are `<rail>:<index>`, e.g. `top+:7`, where rail is `top+`, `top-`, `bottom+` or `bottom-` and index is 1–50.
- **Board units:** 1 unit = 1 hole pitch (0.1 in / 2.54 mm). All geometry below is in board units.
- **Orientation (rotation 0):** rows 1–63 run left to right. Column `j` is at the top of the terminal area, `a` at the bottom. The `top` rails are above `j`, the `bottom` rails below `a`. In each pair, `+` (red) is on the outer edge and `−` (blue) on the inner side.

---

## Board model (pure, `src/board/`)

### REQ-BB-001 — Terminal holes
- **Priority:** Must
- **Statement:** The system shall model 630 terminal holes: 63 rows (1–63) × 10 columns (`a`–`j`), each with a unique hole key.
- **Acceptance criteria:**
  - Enumerating terminal holes yields exactly 630 unique keys, `a1`…`j63`.
  - Parsing a key and formatting it back gives the same key for all 630 holes.

### REQ-BB-002 — Rail holes
- **Priority:** Must
- **Statement:** The system shall model four power rails (`top+`, `top-`, `bottom+`, `bottom-`) of 50 holes each, arranged in 10 groups of 5.
- **Acceptance criteria:**
  - Enumerating rail holes yields exactly 200 unique keys; the board has 830 holes in total.
  - Within a rail, holes in the same group of 5 are 1 unit apart, and consecutive groups are separated by a 1-unit gap (2 units between the last hole of one group and the first of the next).

### REQ-BB-003 — Terminal strips connect
- **Priority:** Must
- **Statement:** The system shall place holes `a`–`e` of the same row in one board net, and holes `f`–`j` of the same row in another board net.
- **Acceptance criteria:**
  - For every row n, `a{n}`…`e{n}` share one board net containing exactly those 5 holes; likewise `f{n}`…`j{n}`.
  - There are exactly 126 terminal-strip board nets.

### REQ-BB-004 — Center channel and rows are separate
- **Priority:** Must
- **Statement:** The system shall not connect holes across the center channel or across different rows.
- **Acceptance criteria:**
  - For every row n, `e{n}` and `f{n}` are not connected.
  - For every pair of different rows, no hole of one is connected to a hole of the other.

### REQ-BB-005 — Rails run lengthwise
- **Priority:** Must
- **Statement:** While split rails are off, the system shall place all 50 holes of each rail in one board net, separate from the other rails and from all terminal strips.
- **Acceptance criteria:**
  - `top+:1` and `top+:50` are connected; `top+:1` and `top-:1` are not; `top+:1` and `j1` are not.
  - With split rails off, there are exactly 4 rail board nets of 50 holes each.

### REQ-BB-006 — Split rails
- **Priority:** Must
- **Statement:** While split rails are on, the system shall divide each rail into two board nets: holes 1–25 and holes 26–50.
- **Acceptance criteria:**
  - With split rails on: `top+:25` and `top+:26` are not connected; `top+:1` and `top+:25` are connected; `top+:26` and `top+:50` are connected; this holds for all four rails.
  - With split rails on, there are exactly 8 rail board nets of 25 holes each.
  - Split rails are off by default.

### REQ-BB-007 — Connectivity queries
- **Priority:** Must
- **Statement:** The system shall answer, for any hole, which board net it belongs to and which holes share that net, and whether two holes are connected.
- **Acceptance criteria:**
  - For every hole h, `holesInBoardNet(boardNetOf(h))` contains h.
  - `areConnected(a, b)` is true exactly when a and b have the same board net.
  - If a query is given an invalid key (e.g. `k1`, `a64`, `top+:0`, `""`), then it returns an error result and does not throw.

### REQ-BB-008 — Hole geometry and hit-testing
- **Priority:** Must
- **Statement:** The system shall give every hole a position in board units and shall find the hole nearest a point within a tolerance.
- **Acceptance criteria:**
  - Adjacent holes in a strip are exactly 1 unit apart; `e{n}` and `f{n}` are 3 units apart (the center channel); no two holes share a position.
  - For every hole h, `holeAt(position(h), 0.3)` returns h.
  - A point at least 0.5 units from every hole (e.g. midway between `a1` and `a2`, then 0.5 units toward `b`) returns no hole with tolerance 0.3.
  - Points in the center channel or outside the board return no hole.

## Rendering (`src/render/`, `src/ui/`)

### REQ-BB-009 — Board rendering
- **Priority:** Must
- **Statement:** The system shall render the board as SVG showing all 830 holes, the center channel, row numbers (at least every 5th row) and column letters, red `+` and blue `−` rail markings, and a visible gap between rail groups.
- **Acceptance criteria:**
  - The rendered board contains exactly 830 hole elements, each carrying its hole key (e.g. a `data-hole` attribute).
  - Hole elements' positions match the model's geometry (checked for a sample including `a1`, `j63`, `top+:1`, `bottom-:50`).
  - The board is drawn with vector graphics only (no raster images), so it stays sharp at every zoom level.

### REQ-BB-010 — Split-rail setting and its look
- **Priority:** Must
- **Statement:** The system shall offer a "Split rails" setting, and while it is on, the system shall draw a visible break in each rail's red and blue lines between holes 25 and 26.
- **Acceptance criteria:**
  - **Given** the board, **when** the player turns on "Split rails", **then** a break marker appears on each of the four rails and connectivity follows REQ-BB-006.
  - Turning the setting off removes the markers and restores REQ-BB-005 connectivity.

### REQ-BB-011 — Initial view fits the board
- **Priority:** Must
- **Statement:** When the app loads, the system shall show the whole board fitted to the available board area, centered.
- **Acceptance criteria:**
  - On load at 1280 × 800, 1024 × 768 and 390 × 844, all four board corners are inside the board area.
  - A battery body drawn off the board counts as part of what is fitted: Fit shows it whole, and panning can always reach it.
  - If the window is resized before the player has zoomed or panned, the board is refitted.
  - Opening or closing a side panel (Parts, a lesson's panel) never changes the zoom or the board's orientation: the board stays where it is on screen and the panel takes the space at its side. The board only pans if it would otherwise leave the board area entirely. The one exception is a panel that opens together with a new view (opening a lesson, Fit): that view is fitted to the area left once the panel is there, until the player next touches, clicks or types.

## Zoom and pan

### REQ-BB-012 — Zoom with pinch, ctrl-scroll or a mouse wheel
- **Priority:** Must
- **Statement:** When the player pinches on a trackpad, scrolls with Ctrl or ⌘ held, or turns a mouse wheel over the board, the system shall zoom in or out around the pointer position.
- **Acceptance criteria:**
  - A trackpad pinch (delivered by browsers as Ctrl + wheel events, or as Safari gesture events) zooms; spreading fingers zooms in.
  - Scrolling with Ctrl or ⌘ held zooms, with a mouse or a trackpad.
  - A wheel event stream classified as a notched mouse wheel (see design) zooms without a modifier.
  - The board point under the pointer stays under the pointer (within 1 CSS px) after a zoom step.
  - Zoom is limited between the fit-to-board scale (minimum) and 12× that scale (maximum).
  - The page itself does not scroll or zoom while zooming the board (including the browser's own Ctrl + wheel page zoom).

### REQ-BB-013 — Click-and-drag pan
- **Priority:** Must
- **Statement:** When the player presses and drags on the board with a mouse or trackpad (click-drag), the system shall pan the view by the drag distance.
- **Acceptance criteria:**
  - Dragging 100 px right moves the board content 100 px right (within 1 px).
  - The view cannot be panned so far that the board leaves the visible area: on each axis, the board overlaps at least 20% of the board area's length on that axis, or the board's whole extent on that axis if it is smaller.

### REQ-BB-014 — Zoom controls
- **Priority:** Should
- **Statement:** The system shall provide on-screen zoom in, zoom out and fit-to-board buttons.
- **Acceptance criteria:**
  - Zoom in/out change the scale by a fixed step around the center of the board area, within the REQ-BB-012 limits.
  - Fit-to-board restores the REQ-BB-011 view.
  - Each button has an accessible name and is at least 44 × 44 CSS px.

### REQ-BB-017 — Two-finger trackpad scroll pans
- **Priority:** Must
- **Statement:** When the player scrolls with two fingers on a trackpad over the board (no Ctrl or ⌘ held), the system shall pan the view in the direction of the scroll, in both axes.
- **Acceptance criteria:**
  - A scroll stream classified as a trackpad (see design) with deltaX = 30, deltaY = −20 moves the board content 30 px left and 20 px down (content follows the fingers the same way a scrolled page does), within 1 px, under the REQ-BB-013 limits.
  - The page does not scroll.
  - Once a trackpad has been detected, plain scrolling keeps panning (it does not switch to zooming mid-gesture).

### REQ-BB-018 — Keyboard zoom and pan
- **Priority:** Should
- **Statement:** While the board has keyboard focus, the system shall zoom in on `+` or `=`, zoom out on `-`, fit the board on `0`, and pan by 10% of the board area per press of an arrow key.
- **Acceptance criteria:**
  - Each key does its action exactly once per press, with the same limits as the zoom buttons and REQ-BB-013.
  - The board can receive focus with Tab and shows a visible focus ring.

### REQ-BB-019 — Controls tip
- **Priority:** Should
- **Statement:** When the board is first shown on a device, the system shall show a short, dismissible tip describing the zoom and pan controls for the input the player is using; the tip shall stay available from a help button.
- **Acceptance criteria:**
  - The tip is the Help panel (Phase 4b design §6): rows of action and control under View, Build and Simulate.
  - On a touch device View reads like "Zoom — Pinch · Move — Drag · See connections — Press and hold a hole".
  - Otherwise it reads like "Zoom — Pinch or Ctrl/⌘ + scroll, + − · Move — Two-finger scroll or drag · See connections — Point at a hole" (with "Scroll wheel" once a mouse wheel is detected).
  - Dismissing the tip keeps it hidden on later visits (stored locally); the help button ("Help", accessible name, ≥ 44 × 44 px) shows it again.
  - The tip never covers the zoom buttons.

## Highlighting connected holes

### REQ-BB-015 — Hover highlight
- **Priority:** Must
- **Statement:** While the mouse pointer is over a hole, the system shall highlight every hole in that hole's board net and no others.
- **Acceptance criteria:**
  - Hovering `c10` highlights exactly `a10`…`e10` (5 holes).
  - Hovering `top+:3` highlights all 50 `top+` holes with split rails off, and only `top+:1`…`top+:25` with split rails on.
  - When the pointer moves off the hole (into empty board or off the board), no holes stay highlighted.
  - The highlight style is distinguishable without relying on color alone (e.g. a ring plus a color change).

### REQ-BB-016 — Hole readout
- **Priority:** Should
- **Statement:** While a hole is highlighted, the system shall show a text readout naming it and what it connects to.
- **Acceptance criteria:**
  - Hovering `c10` shows text like "c10 — row 10, a–e (5 holes connected)".
  - Hovering `top+:3` shows text like "Red + rail (top), hole 3 (50 holes connected)", or 25 with split rails on. A rail is named by its color and sign, then the screen side it is on as drawn: top or bottom on a flat board, right or left when the board is upright.
  - The number of holes connected is the number the highlight shows, so it includes holes joined by wires (REQ-INT-016): with a wire from `c10` to `f10`, `a10` reads "10 holes connected".
  - The readout is in an ARIA live region so screen readers announce it.

## Mobile & touch (REQ-MOB)

### REQ-MOB-001 — Responsive app shell
- **Priority:** Must
- **Statement:** The system shall lay out the app for phone (< 600 px wide), tablet (600–1024 px) and desktop (> 1024 px) widths, with the board area filling the space not used by the header and toolbar.
- **Acceptance criteria:**
  - At 360 × 740, 390 × 844, 768 × 1024 and 1280 × 800 the page has no horizontal or vertical page scrolling, and the board area is at least 60% of the viewport height (portrait phone) or 70% of the viewport (others).
  - Controls respect safe-area insets (`env(safe-area-inset-*)`).

### REQ-MOB-002 — Pinch zoom and two-finger pan
- **Priority:** Must
- **Statement:** When the player places two fingers on the board, the system shall zoom by the change in finger distance around the fingers' midpoint and pan by the midpoint's movement.
- **Acceptance criteria:**
  - Spreading two fingers from 100 px to 200 px apart doubles the scale (within REQ-BB-012 limits), and the board point under the starting midpoint stays under the midpoint.
  - The browser's own page zoom is not triggered by pinching on the board.

### REQ-MOB-003 — One-finger pan
- **Priority:** Must
- **Statement:** When the player drags one finger on the board, the system shall pan the view by the drag distance.
- **Acceptance criteria:**
  - A one-finger drag of 100 px moves the board content 100 px (within 1 px), under the same limits as REQ-BB-013.
  - The page does not scroll during the drag.

### REQ-MOB-004 — Press-and-hold highlight
- **Priority:** Must
- **Statement:** When the player presses and holds one finger on a hole for 400 ms without moving more than 10 px, the system shall highlight that hole's board net (as in REQ-BB-015) until the finger lifts.
- **Acceptance criteria:**
  - Holding on `c10` for 400 ms highlights `a10`…`e10`; lifting the finger clears the highlight.
  - If the finger moves more than 10 px before 400 ms, the gesture becomes a pan (REQ-MOB-003) and nothing is highlighted.
  - While highlighted, the REQ-BB-016 readout is shown.

### REQ-MOB-005 — Double-tap to fit
- **Priority:** Should
- **Statement:** When the player double-taps the board, the system shall return to the fit-to-board view.
- **Acceptance criteria:**
  - After zooming in, a double-tap (two taps within 300 ms, within 20 px) restores the REQ-BB-011 view.

### REQ-MOB-006 — Orientation and resize
- **Priority:** Should
- **Statement:** When the viewport size or orientation changes, the system shall keep the board point at the center of the board area at the center.
- **Acceptance criteria:**
  - Changing from 390 × 844 to 844 × 390 after zooming keeps the previously centered board point within 5 px of the new center, and the zoom level is kept (within REQ-BB-012 limits).

### REQ-MOB-007 — Portrait board orientation
- **Priority:** Should
- **Statement:** While the board area is taller than it is wide, the system shall draw the board rotated 90° (rows running top to bottom), keeping all text upright.
- **Acceptance criteria:**
  - At 390 × 844, the board's long axis is vertical and the fitted board is at least 1.5× larger on screen than it would be unrotated.
  - Row numbers and column letters read upright.
  - Hit-testing and highlighting work identically in both orientations.
- **Notes:** This makes a phone in portrait far more usable (the board is ~65 holes long). The design may propose dropping it to Could if it complicates Phase 3 part rendering.

---

## Traceability

| REQ ID | Priority | Design section | Tasks | Tests | Status |
|---|---|---|---|---|---|
| REQ-BB-001 | Must | design §3.1 | T1 | `src/board/keys.test.ts` | Passing |
| REQ-BB-002 | Must | design §3.1, §3.2 | T1, T2 | `src/board/geometry.test.ts`, `src/board/keys.test.ts` | Passing |
| REQ-BB-003 | Must | design §3.3 | T3 | `src/board/board.test.ts` | Passing |
| REQ-BB-004 | Must | design §3.3 | T3 | `src/board/board.test.ts` | Passing |
| REQ-BB-005 | Must | design §3.3 | T3 | `src/board/board.test.ts` | Passing |
| REQ-BB-006 | Must | design §3.3 | T3 | `src/board/board.test.ts` | Passing |
| REQ-BB-007 | Must | design §3.1, §3.3 | T1, T3 | `src/board/board.test.ts`, `src/board/keys.test.ts` | Passing |
| REQ-BB-008 | Must | design §3.2 | T2 | `src/board/geometry.test.ts` | Passing |
| REQ-BB-009 | Must | design §6 | T7, T9 | `tests/e2e/board.spec.ts` | Passing |
| REQ-BB-010 | Must | design §6, §7, §8 | T6, T7, T8 | `src/store/appStore.test.ts`, `tests/e2e/board.spec.ts` | Passing |
| REQ-BB-011 | Must | design §4, §7 | T4, T6 | `src/render/viewport.test.ts`, `src/store/appStore.test.ts`, `tests/e2e/view.spec.ts` | Passing |
| REQ-BB-012 | Must | design §4, §5.2 | T4, T5, T7 | `src/interact/gestures.test.ts`, `src/interact/wheel.test.ts`, `src/render/viewport.test.ts`, `tests/e2e/view.spec.ts` | Passing |
| REQ-BB-013 | Must | design §4, §5 | T4, T5 | `src/interact/gestures.test.ts`, `src/render/viewport.test.ts`, `tests/e2e/view.spec.ts` | Passing |
| REQ-BB-014 | Should | design §8 | T8 | `tests/e2e/view.spec.ts` | Passing |
| REQ-BB-015 | Must | design §5, §6, §7 | T5, T7 | `src/interact/gestures.test.ts`, `tests/e2e/highlight.spec.ts` | Passing |
| REQ-BB-016 | Should | design §8 | T6, T8 | `src/ui/holeText.test.ts`, `tests/e2e/highlight.spec.ts` | Passing |
| REQ-BB-017 | Must | design §5 | T5 | `src/interact/gestures.test.ts`, `src/interact/wheel.test.ts`, `tests/e2e/view.spec.ts` | Passing |
| REQ-BB-018 | Should | design §5.3, §8 | T7 | `tests/e2e/view.spec.ts` | Passing |
| REQ-BB-019 | Should | design §5.2, §8 | T6, T8 | `src/store/appStore.test.ts`, `src/ui/controlsTip.test.ts`, `tests/e2e/view.spec.ts` | Passing |
| REQ-MOB-001 | Must | design §8 | T8 | `tests/e2e/layout.spec.ts` | Passing |
| REQ-MOB-002 | Must | design §4, §5 | T4, T5 | `src/interact/gestures.test.ts`, `tests/e2e/touch.spec.ts`, `tests/e2e/view.spec.ts` | Passing |
| REQ-MOB-003 | Must | design §4, §5 | T5 | `src/interact/gestures.test.ts`, `tests/e2e/touch.spec.ts` | Passing |
| REQ-MOB-004 | Must | design §5 | T5 | `src/interact/gestures.test.ts`, `tests/e2e/highlight.spec.ts`, `tests/e2e/touch.spec.ts` | Passing |
| REQ-MOB-005 | Should | design §5 | T5 | `src/interact/gestures.test.ts`, `tests/e2e/touch.spec.ts` | Passing |
| REQ-MOB-006 | Should | design §4, §7 | T4, T6 | `src/render/viewport.test.ts`, `tests/e2e/touch.spec.ts` | Passing |
| REQ-MOB-007 | Should | design §4, §6 | T4, T7 | `src/render/viewport.test.ts`, `tests/e2e/layout.spec.ts` | Passing |
