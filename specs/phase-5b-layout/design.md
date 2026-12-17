# Phase 5b — Tidy boards: overlap and wires: Design

**Status:** Approved 2026-12-16, with open questions 1–3 as proposed.
**Requirements:** [requirements.md](requirements.md)
**Last updated:** 2026-12-16

## Changelog
| Date | Change | Reason |
|---|---|---|
| 2026-12-16 | Initial draft | Requirements approved 2026-12-16 |
| 2026-12-16 | Approved with open questions 1–3 as proposed: Tidy in the wire-mode banner and on T; hover lifts an item; routes never go under bodies. | Product owner |
| 2026-12-17 | The router's two timing tests (route under 16 ms, Tidy under 500 ms) skip on shared CI runners, as the simulator's do; they still run locally at every gate. | CI: Tidy took 618 ms on a GitHub runner with no code change |
| 2026-12-16 | Picking uses `itemsAt` (body rects, legs, wire paths) instead of `elementsFromPoint`; `tidyWires` takes body rects and a skip set instead of the catalog; `addWire` takes an optional route. | Implementation (T4, T7): pure, unit-testable picking; `circuit/` can't import visuals; locked lesson wires must not move |
| 2026-12-16 | Probes score the whole probe length (4.2) instead of 1.5 units, and keep their usual lean on a tie instead of straight up. | Implementation (T11): a 1.5-unit check let the grip still cover a dome; keeping the familiar lean means probes only move when they must |
| 2026-12-16 | Routing is a shortest path over a visibility graph (ends plus the corners of grown obstacles) instead of A* on the row-and-column grid; Tidy sorts by straight-line length. | REQ-LAY-007 changed after the exit-review demo (direct routes) |
| 2026-12-16 | Crossing outline length follows the lower wire's width and the crossing angle instead of a fixed ±0.45. | Exit-review demo: the fixed band ran past the lower wire and over a free hole |
| 2026-12-16 | **Other side** renamed **Move to other side** and added to the part inspector as a secondary Button. | REQ-LAY-006 change after the exit-review demo |
| 2026-12-16 | **Move to other side** removed; a bend handle on a selected LED's dome moves only the dome (stored in `PlacedPart.body`, within 3 units of the legs), the legs drawn bent to it; new visual hook `bodyAt`; the inspector stays compact. | REQ-LAY-006 changed after the exit-review demo |
| 2026-12-16 | Bend handle design approved as written. | Product owner |
| 2026-12-16 | Bend handle's hit circle drawn under the LED, so it never covers the dome (found in T16: on a phone a 22 px circle overlapped the dome and blocked taps on it); the anode reaches 0.1 into the dome with a 0.4 knee so it stays the longer leg (REQ-CMP-010). | T16 implementation |
| 2026-12-16 | Bend handle drawn as a move grip (light disc with a four-way arrow) instead of a yellow bend dot, 1.4 units from the dome's center (was 1.25) so the larger grip clears the dome. | Exit-review demo: the user found the yellow dot unclear |
| 2026-12-16 | Slanted bodies are covered by a row of small rectangles along their length, not one bounding box. | Exit-review demo: a slanted R1's single box covered a32, so a wire from a32 had no route |

## 1. Overview
Every part visual gains a pure `bodyRects()` that says where its body sits in board units. A body that lies straight along a row or column is one rectangle; a slanted one (a resistor leaning from a rail) is a short row of small rectangles along its length, each at most half a pitch long, so the boxes hug the slant instead of one big box claiming the holes beside it. Those rectangles drive everything else: the router steers wires around them, the content test checks lessons for overlap, LEDs and probes lean toward free space, and the focus layer knows what to fade. Drawing becomes a fixed stack of layers, so ends always sit above bodies and labels above wires, with the focused item lifted to its own layer. Wires gain a `routed` flag; a new pure router in `src/circuit/route.ts` finds row-and-column paths with A* on the hole grid. Picking under the pointer lists every item whose body, leg or wire is under the point, so a repeated tap can walk down the stack.

## 2. Affected modules
| Module | Change | REQ IDs |
|---|---|---|
| `circuit/document.ts` | `PlacedPart.bodySide`, `Wire.routed` (optional, so old documents load unchanged); a sided part's dome may use the existing `PlacedPart.body` | LAY-006, 007, 011 |
| `circuit/route.ts` (new) | Pure router: `routeWire`, `tidyRoutes` | LAY-007, 008 |
| `circuit/commands.ts` | `addWire` takes an optional route; `tidyWires`; `setBodySide`; `bendBody` (dome within reach); bending by hand clears `routed` | LAY-006, 007, 008 |
| `circuit/layout.ts` (new) | Pure geometry on plain rects: `occupiedHoles`, `freeSide`, `rectsOverlap` | LAY-005, 006, 007, 011 |
| `render/layout.ts` (new) | `bodyRectsOf(doc, catalog)`: each part's body rects, through the visual registry | LAY-002, 006, 007, 011 |
| `render/visual.ts` | `PartVisual.bodyRects(pins, part)` | LAY-001, 002, 006, 011 |
| `render/visual.ts` | `PartVisual.bodyAt?(pins, part)`: where a sided body's center is drawn | LAY-006 |
| `parts/*/visual.tsx` | Each kind implements `bodyRects`; the LED's dome is drawn at `body` when set, else from `bodySide`, legs bent to reach it | LAY-001, 006 |
| `render/BoardSvg.tsx`, `sceneLayers.tsx`, `boardLayers.tsx` | Fixed layer stack; `EndsLayer`; `FocusLayer`; labels move above wires; crossing outlines | LAY-001, 002, 004, 009 |
| `render/sceneLayers.tsx` `Probe` | Handle angle from `freeSide` | LAY-005 |
| `render/pick.ts`, `useBoardInput.ts` | `itemsAt(doc, catalog, p)` (all items under a point); repeat tap cycles; hover item | LAY-002, 003 |
| `store/editor.ts`, `interact/targets.ts`, `gestures.ts` | `hoverItem` signal; route on wire commit; `tidy()`; status notice; a part's `dome` region drags the body only | LAY-002, 006, 007, 008 |
| `render/sceneLayers.tsx` `FocusLayer` | The bend handle on a selected sided part | LAY-006 |
| `ui/controls.tsx` (context menu), `ui/App.tsx` (mode banner) | Item list in the menu; Tidy in the wire-mode banner | LAY-003, 008 |
| `lessons/` content test | Body overlap in starts and ghosts; `route: true` on lesson wires | LAY-011 |
| `ui-guidelines.md` | `--fade` opacity; mode banner gains a secondary action; menu item list | LAY-002, 003, 008 |

## UI components used
- **Context menu** (Menu / popover): REQ-LAY-003 adds a "Here" section heading listing the items under the point as List rows, the selected one marked.
- **Bend handle** (board handle, as a selected wire's bend handles, REQ-INT-014): REQ-LAY-006 adds one beside a selected LED's dome. Drawn as the guidelines' **move grip** (`board-handle--grip`: a 0.5-unit light disc, accent ring, four-way arrow), so it doesn't read as one more leg or wire end; its invisible hit circle is at least 22 CSS px in radius at any zoom, so it is `--touch` across. The hit circle is drawn under the LED, so where it overlaps the dome (on a phone, zoomed out) the dome takes the touch and a tap still selects or moves the whole part. The guidelines get a **Board handle** row first, covering wire ends, wire bends and this one.
- No inspector change: the inspector stays as compact as before.
- **Mode banner**: in wire mode it gains a secondary Button, **Tidy**, beside Done. This is a new use of the banner (a second action), added to the guidelines first.
- **Status text** in the banner for "No tidy route; drawn straight." (2 s, then the banner's own text returns).
- No new component kinds. One new token: `--fade` (opacity of items under a focused one).

## 3. Data models / types
```ts
// circuit/document.ts
interface PlacedPart {
  // …existing fields
  /** Which side of its legs a one-sided body sits on: 1 = left of the first pin → second pin
   *  direction, -1 = right. Absent = the kind's default (REQ-LAY-006). */
  bodySide?: 1 | -1;
}
interface Wire {
  // …existing fields
  /** True when bendPoints came from the router; a hand bend clears it (REQ-LAY-007). */
  routed?: boolean;
}

// render/visual.ts
interface Rect { x: number; y: number; w: number; h: number } // board units
interface PartVisual {
  kind: string;
  Body(props: PartVisualProps): VNode;
  /** Where the body is drawn, legs excluded, in board units (REQ-LAY-001). Pure. */
  bodyRects(pins: Readonly<Record<string, Point>>, part: PlacedPart): Rect[];
}

// circuit/route.ts
interface RouteInput {
  from: HoleKey;
  to: HoleKey;
  blocked: ReadonlySet<HoleKey>; // occupied holes, other than the two ends
  bodies: readonly Rect[];
  others: readonly Point[][]; // already-routed wires, for the crossing cost
}
type Route = { ok: true; bends: Point[] } | { ok: false };

// lessons/schema.ts: a starting wire may say { …, "route": true }
```

## 4. Interfaces
- `routeWire(input: RouteInput): Route` — REQ-LAY-007. Pure, in `circuit/` (no UI imports).
- `tidyRoutes(doc, rects): Record<WireId, Point[]>` — REQ-LAY-008. Routes every wire, shortest first.
- `tidyWires(doc, bodies, skip): EditResult` — one command, so one undo step; changes only `bendPoints` and `routed`; wires in `skip` (locked in a lesson) stay as they are. It takes plain body rects because `circuit/` can't use visuals; the editor gets them through its `bodyRects` option.
- `addWire(doc, from, to, color, route?)` — given the router's bends, the wire is marked `routed`.
- `bodyRectsOf(doc, catalog): Map<PartId, Rect[]>` — uses each kind's `bodyRects` through the visual registry. Lives in `render/` since it needs visuals; `circuit/route.ts` takes plain rects so `sim` and `circuit` stay pure.
- `freeSide(at: Point, along: Point, rects, occupied): 1 | -1` — counts empty holes within 2 units on each side; ties go to the default side (REQ-LAY-005, 006).
- `editor.tidy()`, `editor.otherSide(partId)`, `editor.hoverItem` (signal).
- `itemsAt(doc, catalog, p): Item[]` in `render/pick.ts`: parts whose body rects or leg ends (within 0.35) contain the point, last placed first, then wires within 0.35, last drawn first. Pure, so it is unit-tested; `cyclePick(list, selected)` picks the next one.

## 5. Algorithms
**Layer stack (REQ-LAY-001, 002, 004, 009).** `BoardSvg` draws, bottom to top:
1. board base and hole grid; 2. highlights, solution ghost; 3. wire lines (with crossing outlines); 4. part bodies (each part's visual, with its leg-end dots hidden by CSS in this layer); 5. **ends**: one dot per part pin and wire end, drawn generically at the hole, `pointer-events: none` (the visuals' own invisible leg regions stay for hit-testing); 6. **labels**: row numbers and column letters, each on a board-colored rounded backing; 7. stress and effects; 8. **focus**: the focused part or wire drawn again on top, with its ends; 9. probes; 10. placing ghost.
Leg ends are visible by construction; the property test renders generated builds and checks paint order.

**Focus (REQ-LAY-002).** The focused item is the drag target, else the selection, else `hoverItem` (mouse only). It renders in layer 8; in layers 3–4 its normal copy is skipped. Every other part whose body rects intersect the focused item's rects, and every wire whose segments pass within 0.4 units of them, gets class `is-faded` (`opacity: var(--fade)`). Ends (layer 5) never fade.

**Picking (REQ-LAY-003).** On a tap (not a double), `itemsAt(p)` lists items top first. If the last tap was within 6 px, select the item after the currently selected one (wrapping); otherwise select the first. A double tap keeps its current meaning, as before. The context menu adds the list under a "Here" heading when it has more than one item.

**Routing (REQ-LAY-007).** A shortest path over a visibility graph. Obstacles: every body rect grown by 0.25 (the clearance), and a 0.9 × 0.9 square around every occupied hole other than the two ends. A wire (0.3 wide) can pass midway between two neighbouring occupied holes and still clear both leg ends (radius 0.3); with 1 × 1 squares, neighbours sealed every gap, even diagonal ones, and Tidy on the 60-part benchmark took about 700 ms instead of under 100 ms. Graph nodes: the two ends plus each obstacle's corners, pushed 0.02 further out diagonally so a path can run along an edge without touching it; nodes outside the board or inside another obstacle are dropped. Two nodes are joined when the segment between them meets no obstacle. A segment from an end that sits inside a body's clearance only has to miss the body itself; an end under a body has no route. Cost of a path: its length, +0.5 per bend, +1 per crossing with another wire's segment. A* with edges found lazily as nodes are expanded. The heuristic is 1.2 × (the straight-line distance to the far end plus the crossings that straight line would make); it can overestimate, which keeps the search small on crowded boards at the price of an occasional slightly longer route. To stay fast, the search first uses only the corners inside the box spanning the two ends grown by 3 units, checked against every obstacle that meets that box, and widens to the whole board only if that finds nothing. Bends are rounded to 0.01 units; the path's bends become `bendPoints`; `routed: true`. If nothing is found, the wire is added straight with the notice. Benchmarked in the unit tests with a 60-part, 100-wire board.

**When routing runs.** On wire commit (drawn by drag or two taps) and on Tidy, never on load and never when parts move: existing documents and lesson wires keep their shape (open question 3). Dragging a bend or the line clears `routed`.

**Tidy (REQ-LAY-008).** Sort wires by straight-line length, shortest first; route each with the others routed so far as `others`; one `tidyWires` command. Hand-bent wires are re-routed too (open question 2). The netlist is unaffected by construction (holes don't change); a property test compares netlists.

**Crossings (REQ-LAY-009).** For each pair of wires, find segment intersections (both are polylines). The later wire in draw order is "upper"; at each crossing, under its stroke, draw a board-colored stroke 1.6× wider, running just far enough each side of the point to cover the lower wire: (half the wire width + 0.06) ÷ sin of the crossing angle, at most 0.6 units for shallow crossings.

**Body side (REQ-LAY-006).** On placement of a part whose kind has a one-sided body (LED now; capacitor in 7a), compute `freeSide` from the midpoint of its legs and store `bodySide`; the dome is drawn 1.1 units from that midpoint on that side, as now. `flipPart` swaps pins and also negates `bodySide`, so the body stays on the same side of the board.

**Bending the body (REQ-LAY-006).** The dome's place, once the player moves it, is stored in the existing `PlacedPart.body` (board units, absolute, as the battery's body), which wins over `bodySide`. So: moving the part shifts `body` with it, as it already does for the battery; flipping keeps `body`, so the dome stays put; old documents and lesson files without `body` draw as before.
- *Handle.* When a part whose def has `sidedBody` is selected (and nothing is being dragged), `FocusLayer` draws a handle (`data-region="dome"`) 1.4 units from the dome's center, on the side away from the legs' midpoint (straight out from the legs when the dome sits on them). The visual supplies the dome's center through `bodyAt(pins, part)`, so nothing outside `parts/` knows it is an LED (ADR-006).
- *Drag.* `targets.ts` maps a part's `dome` region to a new drag target `{ kind: 'body', partId }`. `dragUpdate` moves the dome by the pointer's movement (not snapped: rounded to 0.1 units), then clamps it: within 3 units of the legs' midpoint (pulled back along the line from the midpoint if further), and inside `BOARD_BOUNDS` less the dome's radius. The ghost is the part drawn with the new `body`; the handle follows. On touch, the handle is drawn the usual 48 px above the finger (REQ-INT-005); no magnifier, as it doesn't land on a hole. Release commits `bendBody(doc, partId, point)`: one undo step. A tap on the handle with no movement changes nothing.
- *Locked parts.* As with a locked battery's body (REQ-LES-010), the editor lets a `body` drag through on a locked part, since only the drawing changes.
- *Legs.* The LED visual draws each leg from its hole to the dome: the cathode straight to 0.3 inside the dome; the anode, the long leg, to 0.1 inside it, with one knee a third of the way along, set 0.4 units off the straight line on the side away from the cathode, so it stays visibly longer (REQ-CMP-010) so the two legs stay told apart. Both leg strokes are under the dome, as now. The + and − marks stay by the holes.
- *Everything else follows `bodyRects`.* `bodyRects` uses `bodyAt`, so focus, fading, picking, probes and Tidy see the dome where it is; wires already drawn keep their shape.
- **Move to other side** and `otherSide` (command, editor method, menu row, inspector button) are removed.

**Probes (REQ-LAY-005).** `probeLean(at, bodies, color)` in `circuit/layout.ts` picks the handle's direction: the probe's usual lean (red up-left, black up-right) or one of the 8 compass directions, whichever crosses the fewest body rects along the probe's whole drawn length (4.2 units: shaft and grip), the usual lean first on a tie. Recomputed when the probe's hole or the parts change, not while dragging. While a probe is dragged, `fadedByProbe` fades the bodies its usual lean passes over.

**Lesson check (REQ-LAY-011).** The content test loads each lesson's start and ghost, computes `bodyRectsOf`, and fails on any two parts' rects intersecting by more than 0.05 units. Ghost wires and lesson wires with `route: true` are routed at load.

## 6. Error handling
- No route: straight wire plus the notice; never an error.
- A part kind without `bodyRects`: the conformance test fails, so it can't ship; at run time a missing function counts as no body.
- `itemsAt` returning nothing (e.g. a tap on a hit region just outside a body rect): the tapped item is selected, as now.
- Old documents (no `bodySide`, no `routed`): load as today; LEDs use the default side.

## 7. Test strategy
| REQ ID | Test level | Test file | Notes |
|---|---|---|---|
| LAY-001 | property + E2E | `render/layers.test.tsx`, `tests/e2e/layout.spec.ts` | 200 generated builds; paint order of ends vs bodies |
| LAY-002 | unit + E2E | `render/focus.test.tsx`, `layout.spec.ts` | Faded set; select lower of two overlapping parts |
| LAY-003 | unit + E2E | `interact/editGestures.test.ts`, `layout.spec.ts` | Three stacked items cycle; menu list, both projects |
| LAY-004 | unit | `render/layers.test.tsx` | Labels after wires and bodies |
| LAY-005 | unit | `circuit/layout.test.ts` | Handle direction avoids a body |
| LAY-006 | unit + E2E | `circuit/layout.test.ts`, `commands.test.ts`, `layout.spec.ts` | Free side chosen; flip keeps side; handle drag moves only the dome, clamped to reach and board; move carries it; flip keeps it; locked LED bendable; undo |
| LAY-007 | property + unit | `circuit/route.test.ts` | 200 layouts: row/column only, no body, no occupied hole; straight jumper; timing |
| LAY-008 | property + E2E | `circuit/route.test.ts`, `layout.spec.ts` | Netlist identical; one undo; timing |
| LAY-009 | unit | `render/crossings.test.ts` | Outline only near crossings |
| LAY-010 | unit | `circuit/commands.test.ts` | Existing behavior, now tested against the requirement |
| LAY-011 | content | `lessons/content.test.ts` | Starts and ghosts free of overlap |

## 8. Open questions
1. **Tidy's place:** proposed in the wire-mode banner (beside Done), plus the key **T**, so the toolbar keeps its size on a phone. The alternative is a toolbar button on desktop and a menu item on the phone.
2. **Hover focus on desktop:** proposed yes (REQ-LAY-002 asks for it). It may feel busy while moving the mouse across a crowded board; if so, the design can add a short delay (150 ms) before hover lifts an item.
3. **Routing around bodies only, or also under them?** Real jumper wires go under parts all the time. Proposed: avoid bodies (as the requirement says), since a hidden wire is what this phase is removing.

## 9. ADRs
- **ADR-014 — Board layering and wire routing:** the fixed layer stack with a generic ends layer, `bodyRects` on every visual, and A* on the hole grid in pure `circuit/` code. Written with this design.
