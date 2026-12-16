# Phase 1 — Breadboard model & rendering: Design

**Status:** Approved 2026-12-14 · implemented
**Requirements:** [requirements.md](requirements.md)
**Last updated:** 2026-12-14

## Changelog
| Date | Change | Reason |
|---|---|---|
| 2026-12-14 | Initial draft | Phase 1 |
| 2026-12-14 | Adaptive controls: wheel classifier (§5.2), trackpad scroll pans, keyboard (§5.3), controls tip (§8); open question 2 resolved. | Product owner: no mouse; intuitive on any device |
| 2026-12-14 | Implementation notes: (1) hit tolerance capped at 0.49 units, not 0.5, so a point exactly between two holes matches neither (§3.2); (2) viewport updates are applied immediately rather than coalesced per frame — each is one `transform` attribute change, which the browser already paints once per frame (§5.3); (3) `lostpointercapture` is not used for resets because it fires when one finger of a pinch lifts; `pointercancel` and window blur still reset (§9); (4) a touch press doesn't track movement inside the 10 px slop, so a pan that starts includes the slop and the board tracks the finger exactly (§5.1); (5) the controls tip sits at the top of the board area on every layout, including phones, which keeps it clear of the zoom buttons (§8). | Found during implementation |
| 2026-12-15 | Hole readout names rails by color, sign and screen side (`describeHole` takes the rotation). | REQ-BB-016 changed in the Phase 5 exit-review demo |
| 2026-12-15 | The readout's count is the highlight's: `describeHole` takes the number of highlighted holes. | REQ-BB-016 changed in the Phase 5 exit-review demo |
| 2026-12-15 | Viewport functions take optional scene bounds (§4); the store passes the board plus any battery body. | REQ-BB-011 changed: Phase 5 exit-review demo: in every lesson the battery's body covered rows a–b, and it couldn't be moved off them; the product owner chose to draw it off the board and let it be dragged |
| 2026-12-15 | §4 panel changes keep the view (`keepOnScreen`, pending home); §7 `setArea(size, change)` and `interacted()`. | REQ-BB-011 changed: Phase 5 exit-review demo: opening Parts in lesson 1.4 refitted the board and halved the zoom, because a panel opening was treated like the window shrinking; the product owner asked for side panels to leave the view alone everywhere, not a lesson-only rule |

## 1. Overview

The board is a pure, precomputed model (`src/board/`): every hole has a key, an integer grid position and a board net. Rendering is one SVG whose content sits under a single view transform (scale, translation, and a 90° rotation in portrait). Pointer input is handled once at the SVG root: screen points are mapped back to board units and hit-tested with `board.holeAt`, so there are no per-hole listeners (ADR-001). Gestures (hover, pan, wheel zoom, pinch, press-and-hold, double-tap) are a pure state machine driven by Pointer Events, so they are unit-testable without a browser (ADR-008). A small store holds the board settings, the view, and the highlighted hole (ADR-004, ADR-005).

## 2. Affected modules

| Module | New files | REQ IDs |
|---|---|---|
| `src/board/` (pure) | `keys.ts`, `geometry.ts`, `board.ts`, `index.ts` | REQ-BB-001…008 |
| `src/render/` | `viewport.ts` (pure math), `BoardSvg.tsx`, `boardLayers.tsx` | REQ-BB-009…013, REQ-MOB-002, 003, 006, 007 |
| `src/interact/` | `gestures.ts` (pure state machine), `useBoardInput.ts` (DOM binding) | REQ-BB-012, 013, 015, REQ-MOB-002…005 |
| `src/store/` | `appStore.ts` | REQ-BB-010, 011, 015, REQ-MOB-006 |
| `src/ui/` | `App.tsx` (layout), `Toolbar.tsx`, `ZoomControls.tsx`, `HoleReadout.tsx`, `holeText.ts` (pure), `app.css` | REQ-BB-010, 014, 016, REQ-MOB-001 |

No new ADRs. This design applies ADR-001 (SVG + math hit-testing), ADR-004 (central store), ADR-005 (Preact + signals) and ADR-008 (touch-first).

## 3. Board model (`src/board/`)

### 3.1 Keys — REQ-BB-001, 002, 007

```ts
export type Column = 'a' | 'b' | 'c' | 'd' | 'e' | 'f' | 'g' | 'h' | 'i' | 'j';
export type RailId = 'top+' | 'top-' | 'bottom+' | 'bottom-';
export type HoleAddress =
  | { kind: 'strip'; row: number; col: Column }      // row 1..63
  | { kind: 'rail'; rail: RailId; index: number };   // index 1..50
export type HoleKey = string;                        // canonical: "c10", "top+:7"

export type BoardError = { code: 'invalid-hole-key'; key: string } | { code: 'unknown-board-net'; net: string };

export function parseHoleKey(key: string): Result<HoleAddress, BoardError>;
export function formatHoleKey(a: HoleAddress): HoleKey;
```

Parsing is strict: lowercase column, no leading zeros, integer rows/indexes in range. Anything else is `invalid-hole-key`.

### 3.2 Geometry — REQ-BB-002, 008

All holes sit on the integer grid, in board units, landscape (rotation 0), with y pointing down as in SVG.

| Element | x | y |
|---|---|---|
| Terminal row n (1–63) | n | — |
| `top+` rail | rail x (below) | 0 |
| `top-` rail | rail x | 1 |
| Row numbers (top) | n | 2 (label only) |
| Columns `j i h g f` | n | 3, 4, 5, 6, 7 |
| Center channel | — | 8–9 (no holes) |
| Columns `e d c b a` | n | 10, 11, 12, 13, 14 |
| Row numbers (bottom) | n | 15 (label only) |
| `bottom-` rail | rail x | 16 |
| `bottom+` rail | rail x | 17 |

- `e{n}` (y = 10) and `f{n}` (y = 7) are 3 units apart, satisfying REQ-BB-008.
- **Rail x:** for index i (1–50), group g = ⌊(i−1)/5⌋, k = (i−1) mod 5, x = 3 + 6g + k. Groups span 5 holes 1 unit apart, with a 1-unit empty slot between groups (REQ-BB-002). The rails span x = 3…61, centered on the 63 rows like a real board.
- Column letters are drawn at x = −0.5 and x = 64.5. The board outline (`BOARD_BOUNDS`) is x ∈ [−1.5, 65.5], y ∈ [−1, 18], i.e. 67 × 19 units.

**Hit-testing:** because every hole is on the integer grid, `holeAt(x, y, tol)` rounds to the nearest grid point, looks it up in a `Map<"x,y", HoleKey>`, and returns it only if the Euclidean distance ≤ `tol`. O(1). `tol` is clamped to ≤ 0.5 so a point can never match two holes.

### 3.3 Connectivity — REQ-BB-003…007

```ts
export interface BoardSpec { splitRails: boolean }
export type BoardNetId = string;   // "strip:10:ae", "strip:10:fj", "rail:top+", "rail:top+:1-25", "rail:top+:26-50"

export interface Board {
  readonly spec: BoardSpec;
  holes(): readonly HoleKey[];                                   // all 830, stable order
  position(h: HoleKey): Result<{ x: number; y: number }, BoardError>;
  holeAt(x: number, y: number, tol: number): HoleKey | null;
  boardNetOf(h: HoleKey): Result<BoardNetId, BoardError>;
  holesInBoardNet(n: BoardNetId): Result<readonly HoleKey[], BoardError>;
  areConnected(a: HoleKey, b: HoleKey): Result<boolean, BoardError>;
  boardNets(): readonly BoardNetId[];
}
export function createBoard(spec: BoardSpec): Board;
```

`createBoard` precomputes `Map<HoleKey, BoardNetId>`, `Map<BoardNetId, HoleKey[]>` and the position maps once (~830 entries; well under 1 ms). Boards are immutable; toggling split rails creates a new one. No method throws; invalid input returns an error result.

## 4. View transform (`src/render/viewport.ts`, pure) — REQ-BB-011, 012, 013, REQ-MOB-002, 003, 006, 007

```ts
export interface Viewport {
  rotation: 0 | 90;     // 90 = portrait: board rotated clockwise, row 1 at the top
  scale: number;        // CSS px per board unit
  tx: number; ty: number;   // CSS px
}
// screen = T(tx, ty) · S(scale) · R(rotation) · board
export function toScreen(v: Viewport, p: Point): Point;
export function toBoard(v: Viewport, p: Point): Point;
export function orientationFor(area: Size): 0 | 90;                    // 90 when area.h > area.w
export function fit(area: Size, rotation: 0 | 90): Viewport;            // centered, whole BOARD_BOUNDS visible
// Every viewport function takes an optional last `bounds: Rect` (default BOARD_BOUNDS). The store
// passes sceneBounds(bodies): the board plus a 3 × 1.5-unit half-box around each battery body.
export function zoomAt(v: Viewport, factor: number, screenPt: Point, area: Size): Viewport;
export function panBy(v: Viewport, dx: number, dy: number, area: Size): Viewport;
export function clamp(v: Viewport, area: Size): Viewport;
export function zoomLevel(v: Viewport, area: Size): number;            // scale / fit scale (1 … 12)
```

- **Fit (REQ-BB-011):** scale = min(area.w / boardW, area.h / boardH) for the rotated board bounds, centered. At 390 × 740 (phone board area) the rotated fit is ~11.0 px/unit vs ~5.8 unrotated (1.9×, REQ-MOB-007).
- **Zoom limits (REQ-BB-012):** scale is clamped to [fitScale, 12 × fitScale].
- **Zoom around a point:** the board point under `screenPt` is computed with `toBoard` before scaling and translation is solved so it maps back to `screenPt`; then `clamp`.
- **Pan clamp (REQ-BB-013):** on each screen axis, the overlap between the board's screen rectangle and the area must be ≥ min(0.2 × area length, board screen length); translation is adjusted to the nearest value that satisfies this.
- **Panel opened or closed (REQ-BB-011):** the app reports the board area's size, its top-left on the page, and whether the window itself changed size. If the window didn't change, a panel did: keep `rotation` and `scale`, move `tx`/`ty` by the area's top-left shift so the board stays still on screen (`keepOnScreen`), then clamp. A home view (load, Fit, opening a lesson, the scene growing) leaves a **pending home** that the next area change re-applies instead, so a panel that opens with the new view is allowed for; any pointer down or key press, or any zoom or pan, clears it.
- **Resize / orientation (REQ-BB-011, REQ-MOB-006):** when the window changes size: if the player hasn't navigated yet, refit. Otherwise keep the board point at the old area's center at the new center, keep `zoomLevel` (so a rotation flip keeps the relative zoom), switch `rotation` to `orientationFor(newArea)`, then clamp.
- **Text stays upright (REQ-MOB-007):** in portrait, each label is drawn with a counter-rotation about its own anchor.

## 5. Input and gestures

### 5.1 State machine (`src/interact/gestures.ts`, pure)

Input events are normalized to `{ type: 'down' | 'move' | 'up' | 'cancel', id, pointerType: 'mouse' | 'touch' | 'pen', x, y, t, buttons }`, plus `{ type: 'wheel', x, y, deltaY, deltaMode, ctrlKey }` and `{ type: 'timer' }`. The reducer `step(state, event, ctx) → { state, effects }` returns effects the binding layer applies: `setViewport`, `setHover(hole | null)`, `startTimer(ms)`, `cancelTimer`, `fit`. `ctx` provides the current viewport, area and `holeAt` (via `toBoard`).

| State | Event | Next / effect | REQ |
|---|---|---|---|
| idle | mouse move, no buttons | hover = hole under pointer (or null) | BB-015 |
| idle | mouse leaves board | hover = null | BB-015 |
| idle | wheel, Ctrl/⌘ held (incl. trackpad pinch) | zoomAt(factor) — see 5.2 | BB-012 |
| idle | wheel, classified mouse wheel | zoomAt(factor) | BB-012 |
| idle | wheel, classified trackpad | panBy(−deltaX, −deltaY) | BB-017 |
| idle | mouse down (left; also trackpad click) | mousePanning | BB-013 |
| mousePanning | move | panBy(delta) | BB-013 |
| mousePanning | up / cancel | idle | — |
| idle | touch down (1st) | pressing; startTimer(400) | MOB-003/004 |
| pressing | move > 10 px | touchPanning; cancelTimer | MOB-003, MOB-004 |
| pressing | timer | holding; hover = hole under finger | MOB-004 |
| pressing | up within 250 ms | tap → if previous tap < 300 ms ago and < 20 px away: fit | MOB-005 |
| touchPanning | move | panBy(delta) | MOB-003 |
| holding | move | (stays; highlight follows the original hole) | MOB-004 |
| holding / pressing / touchPanning | up / cancel | idle; hover = null | MOB-004 |
| any touch state | 2nd touch down | pinching(start pointers, start viewport); cancelTimer; hover = null | MOB-002 |
| pinching | move | viewport = pinch(start, current) | MOB-002 |
| pinching | one finger up | touchPanning with the remaining finger | MOB-002/003 |

Pen is treated like touch. A third finger is ignored.

### 5.2 Gesture math

- **Wheel: one event type, three devices (REQ-BB-012, REQ-BB-017).** Browsers report a mouse wheel, a two-finger trackpad scroll and a trackpad pinch all as `wheel` events. A pure classifier, `classifyWheel(history, event)`, decides what each one is:
  1. `ctrlKey` or `metaKey` set → **zoom**. Chrome, Edge and Firefox deliver trackpad pinches as Ctrl + wheel on macOS and Windows, so pinch always zooms.
  2. Otherwise, if this session has already seen trackpad-style scrolling → **pan**. The decision is sticky per session, so one gesture never flips mid-way.
  3. Otherwise classify the event: **trackpad** if `deltaX ≠ 0`, or `deltaY` is fractional, or `|deltaY| < 50` in pixel mode; **mouse wheel** if `deltaMode` is lines or pages, or `deltaX = 0` and `|deltaY| ≥ 50` and integral (notched wheels send ~100 or 120 per notch).
  4. Ambiguous cases default to **pan**. A mis-classified smooth-scrolling mouse therefore pans, which is harmless; zoom stays one gesture away (Ctrl/⌘ + scroll, buttons, keys), and the controls tip says so.
  - Zoom factor = exp(−deltaY × k), deltaY normalized to pixels (line mode × 16), k = 0.01 for pinch/Ctrl (small deltas) and 0.0015 for mouse wheels.
  - Pan moves the content by (−deltaX, −deltaY), the same direction a scrolled page moves, so it honors the OS's natural-scrolling setting automatically.
  - Safari doesn't send Ctrl + wheel for pinches; its `gesturestart`/`gesturechange` events are captured and prevented, and their `scale` is applied around the pointer.
  - Classifier output also records the detected input (`touch` / `trackpad` / `mouse`) in the store for the controls tip.
- **Pinch (REQ-MOB-002):** with start fingers p1, p2, start midpoint m0 and start viewport v0, and current fingers q1, q2 with midpoint m: v = clamp(panBy(zoomAt(v0, |q1−q2| / |p1−p2|, m0), m − m0)). Computing from the start state each move avoids drift.

### 5.3 DOM binding (`src/interact/useBoardInput.ts`)

- Pointer Events on the SVG root, with `setPointerCapture` for drags; `touch-action: none` on the SVG only, so the rest of the page behaves normally.
- `wheel` listener registered with `{ passive: false }` and `preventDefault()` (REQ-BB-012: the page must not scroll or zoom). The same for Safari gesture events.
- Moves are coalesced to one viewport update per animation frame.
- **Keyboard (REQ-BB-018):** the SVG has `tabindex="0"` and a visible `:focus-visible` ring. `+`/`=` and `-` call `zoomBy(1.5)` / `zoomBy(1/1.5)`, `0` calls `fitView()`, arrow keys call `panBy` with 10% of the area's width or height. Handled with `keydown` on the SVG, so typing in other inputs is unaffected.
- The timer effect uses `setTimeout`. The reducer never reads the clock itself; it uses event timestamps, which keeps it deterministic in tests.

## 6. Rendering (`src/render/`) — REQ-BB-009, 010, 015, REQ-MOB-007

```
<svg class="board" role="img" aria-label="Breadboard" width=100% height=100%>
  <g transform={viewMatrix}>
    <BoardBase/>        memoized: outline, channel, rail stripes (with split markers), labels
    <HoleGrid/>         memoized: 830 <rect data-hole="c10" x y width=0.5 height=0.5 rx=0.08>
    <HighlightLayer/>   only the highlighted holes: <rect data-highlight-hole="c10"> ring + fill
  </g>
</svg>
```

- **HoleGrid** re-renders only when the board changes (split rails don't move holes, so in practice only once). Holes are 0.5-unit rounded squares, like real breadboard sockets.
- **Rail stripes:** a red line beside each `+` rail and a blue line beside each `−` rail, running the rail's full length. When split rails are on, both lines break in the middle: the break sits at x = 32 (between index 25 at x = 31 and index 26 at x = 33), drawn as a gap in both lines plus a small "split" tick (REQ-BB-010).
- **Highlight (REQ-BB-015):** each highlighted hole gets a ring 0.15 units outside the hole in a high-contrast accent plus a lighter fill, so it doesn't rely on color alone. The layer is keyed by board net, so moving within one strip doesn't re-render.
- **View matrix** is a single `transform` attribute computed from the viewport signal (`matrix(a b c d e f)`), so pan and zoom never re-render the hole grid.
- **Labels:** row numbers every 5th row plus row 1 at y = 2 and y = 15; column letters at both ends. In portrait, each label carries `rotate(-90, x, y)`.
- Colors are CSS custom properties on the SVG (board body, hole, rail red/blue, highlight) for Phase 9 theming.

## 7. Store (`src/store/appStore.ts`) — REQ-BB-010, 011, 015, REQ-MOB-006

Signals (ADR-005), all written only through the store's actions (ADR-004):

| Signal | Type | Notes |
|---|---|---|
| `boardSpec` | `BoardSpec` | `{ splitRails: false }` by default. Becomes part of `CircuitDocument.board` in Phase 3. |
| `board` | computed `Board` | `createBoard(boardSpec)` |
| `area` | `Size` | from a `ResizeObserver` on the board area |
| `viewport` | `Viewport` | |
| `hasNavigated` | `boolean` | set by any zoom/pan; cleared by fit |
| `hoveredHole` | `HoleKey \| null` | |
| `highlightedHoles` | computed | holes in `boardNetOf(hoveredHole)`, empty if null |

Actions: `setSplitRails(on)`, `setArea(size, change?)` (fit or preserve per §4; `change` gives the area's top-left and whether the window resized), `interacted()` (clears a pending home), `applyViewport(v)`, `fitView()`, `zoomBy(factor)` (around area center, for buttons), `setHover(h)`.

## 8. UI layout (`src/ui/`) — REQ-MOB-001, REQ-BB-014, 016

| | Phone (< 600 px) | Tablet (600–1024) | Desktop (> 1024) |
|---|---|---|---|
| Header (48 px) | title, settings button | title, Split rails switch | title, Split rails switch |
| Board area | fills the rest | fills the rest | fills the rest |
| Zoom controls (−, +, fit) | bottom toolbar (56 px + safe area) | floating, bottom-right | floating, bottom-right |
| Split rails switch | in a settings sheet opened from the header | header | header |
| Hole readout | overlay above the toolbar | overlay, bottom-left | overlay, bottom-left |
| Controls tip and "Controls" help button | tip above the toolbar; button in header | tip top-center over the board; button in header | tip top-center over the board; button in header |

- Layout uses CSS grid on the shell (`grid-template-rows: auto 1fr auto`) and container queries on the shell width, so the breakpoints follow the app's size.
- The page is `100dvh` with `overflow: hidden`; safe-area insets pad the header and toolbar.
- On a 390 × 844 phone the board area is ~740 px tall (88% of the viewport), above the 60% minimum.
- **Split rails switch:** a `<button role="switch" aria-checked>` labelled "Split rails", ≥ 44 px tall. The phone settings sheet is a simple bottom sheet with that one switch for now; it becomes the general sheet component in Phase 3.
- **Zoom buttons:** "Zoom in", "Zoom out", "Fit board" as accessible names, 44 × 44 px minimum. Step factor 1.5.
- **Controls tip (REQ-BB-019):** a small card with one line per control, chosen from the detected input: touch (from `pointerType` or `matchMedia('(pointer: coarse)')` before any input), otherwise trackpad wording, switching to mouse-wheel wording if the classifier sees a notched wheel. A close button dismisses it and stores `bbl.tip.controls.dismissed` in `localStorage`; the "Controls" button in the header reopens it. It's placed so it never covers the zoom buttons.
- **Hole readout (REQ-BB-016):** text from a pure `describeHole(board, key)` in `holeText.ts`: `"c10 — row 10, a–e (5 holes connected)"`, `"Red + rail (top), hole 3 (50 holes connected)"`, or 25 with split rails on. `describeHole(board, key, rotation, connected)` takes the number of highlighted holes (board strips plus wires, the same `connectedHoles` list the highlight draws) and the view's rotation: at 90° the top rails are drawn on the right and the bottom rails on the left. Rendered in an `aria-live="polite"` region, empty when nothing is highlighted.

## 9. Error handling

- Board queries return `Result`s; UI code treats an error as "no hole" and never throws.
- A zero-sized board area (e.g. during first layout) skips fitting until the area has a positive size; viewport functions return the input unchanged rather than producing NaN or Infinity.
- `pointercancel`, `lostpointercapture` and window `blur` reset the gesture state to idle and clear any highlight.
- Unknown pointer types fall back to touch behavior.

## 10. Test strategy

| REQ ID | Level | Test file | What it checks |
|---|---|---|---|
| REQ-BB-001, 002 | Unit | `src/board/keys.test.ts`, `geometry.test.ts` | counts, round-trips, rail spacing and gaps |
| REQ-BB-003…006 | Unit (exhaustive) | `src/board/board.test.ts` | every hole's net, net sizes and counts, both rail modes |
| REQ-BB-007 | Unit | `src/board/board.test.ts` | membership, `areConnected` ⇔ same net over all pairs within sampled sets, invalid keys return errors |
| REQ-BB-008 | Unit | `src/board/geometry.test.ts` | spacing, channel width, unique positions, `holeAt` round-trip for all 830, misses |
| REQ-BB-009 | E2E | `tests/e2e/board.spec.ts` | 830 `[data-hole]`, sampled positions vs. model, no `<image>` |
| REQ-BB-010 | E2E + unit | `tests/e2e/board.spec.ts` | toggle shows/hides 4 split markers; highlight follows split connectivity |
| REQ-BB-011, MOB-006 | Unit + E2E | `src/render/viewport.test.ts`, `tests/e2e/view.spec.ts` | fit at 3 sizes, refit before navigation, center kept after |
| REQ-BB-012, 013, 017 | Unit + E2E (desktop) | `viewport.test.ts`, `gestures.test.ts`, `wheel.test.ts`, `view.spec.ts` | classifier on recorded mouse, trackpad-scroll and pinch event streams; sticky trackpad mode; point under cursor fixed ≤ 1 px; limits; pan distance and direction; clamp |
| REQ-BB-018 | E2E (desktop) | `view.spec.ts` | Tab focuses board; each key acts once |
| REQ-BB-019 | Unit + E2E | `src/ui/controlsTip.test.ts`, `view.spec.ts` | wording per input; dismissal remembered; help button reopens |
| REQ-BB-014 | E2E | `view.spec.ts` | buttons zoom by the step, fit restores, accessible names, ≥ 44 px |
| REQ-BB-015 | E2E (desktop) | `tests/e2e/highlight.spec.ts` | hover `c10` → exactly 5, `top+:3` → 50 or 25, clears on leave |
| REQ-BB-016 | Unit + E2E | `src/ui/holeText.test.ts`, `highlight.spec.ts` | text, live region |
| REQ-MOB-001 | E2E | `tests/e2e/layout.spec.ts` | 4 viewport sizes: no page scroll, board-area share |
| REQ-MOB-002…005 | Unit + E2E (mobile-touch) | `gestures.test.ts`, `tests/e2e/touch.spec.ts` | pinch scale and midpoint, 1-finger pan, hold vs. pan threshold, double-tap fit |
| REQ-MOB-007 | Unit + E2E (mobile-touch) | `viewport.test.ts`, `layout.spec.ts` | rotation chosen, ≥ 1.5× size, labels upright, highlight works rotated |

**Touch in Playwright.** Playwright only has a `tap()` helper, so press-and-hold, drag and pinch use a small helper (`tests/e2e/helpers/touch.ts`) that sends multi-touch events through the Chrome DevTools Protocol (`Input.dispatchTouchEvent`). This works in the Chromium-based projects; real-device checks come in Phase 9.

**Which project runs what.** Mouse-only tests (hover, wheel, mouse drag) are skipped in the mobile-touch project, and touch-only tests are skipped in desktop, each with a note naming the equivalent test. Shared flows (rendering, split rails, zoom buttons, layout) run in both. This is how GAC-6 applies to input-specific behavior: every flow has a passing equivalent on the phone.

## 11. Open questions

1. ~~**Portrait rotation direction.**~~ Approved 2026-12-14: clockwise, row 1 at the top, column `j` on the right.
2. ~~**Wheel without ctrl.**~~ Resolved 2026-12-14: adaptive. Trackpad pinch and Ctrl/⌘ + scroll zoom, two-finger trackpad scroll pans, a notched mouse wheel zooms; keyboard and buttons work everywhere; a tip explains the controls for the detected device (§5.2, §8).
3. ~~**REQ-BB-013 wording.**~~ Approved 2026-12-14 (per-axis 20% overlap).
