# Phase 3 — Interaction & instruments: Design

**Status:** Approved 2026-12-14
**Requirements:** [requirements.md](requirements.md)
**Last updated:** 2026-12-15

## Changelog
| Date | Change | Reason |
|---|---|---|
| 2026-12-14 | Initial draft | Phase 3 |
| 2026-12-14 | Approved with open questions 1–2 as proposed; ADR-009 accepted. | Product owner |
| 2026-12-15 | Implementation refinements, no requirement change: (1) pointers snap to the hole whose grid cell contains them (§4), not within 0.49 units; (2) the inspector floats over the board at every width, the phone selection bar floats above the toolbar, and zoom sits top-right on wide screens (§10), so the board never resizes under a pointer; (3) a sheet lowered to peek for a drag returns to its height after the drop (§10); (4) the app exposes its store as `window.__bbl` for E2E setup (§13). | Found while implementing: pointer clicks a few px off a hole were dropped, and layout shifts moved the board between press and release. |
| 2026-12-15 | Compact parts bin (§10): one row per part with a value menu (`ValueMenu.tsx`, shared with the inspector), LED color dots and resistor bands from new `VariantDef.short` / `swatch` and `PartDef.defaultVariant` fields; descriptions move into the part-info popover, opened by hover or long-press; the info button, swatch row and segmented control are removed; panel 280 → 220 px. | Product owner design review (REQ-INT-001, 003 updated) |
| 2026-12-15 | Leg-by-leg placing for two-leg parts (§4 `legsAt`, §5 `placePartLegs`, §6 `first` in the placing tool, §9 taps, Enter and bin drop); ghost stretches from the first leg; banner names the next leg. | Product owner request (REQ-INT-004 updated) |
| 2026-12-15 | Rotate only for parts with more than two legs; new Flip (`flipPart`, F key, `PartDef.polarized`) for LED, diode and battery in the inspector, context menu and phone selection bar (§4, §5, §10). | Product owner decision (REQ-INT-009, 011, 017, 020, MOB-008) |
| 2026-12-15 | The floating inspector moves to the board's left edge when it would cover the selected item (§10). No requirement change. | Product owner, Phase 3 exit demo: the inspector hid the wire it was showing |
| 2026-12-15 | Inspector stopped view (§10): status moves to the second row; ratings show as tiles instead of a bulleted list. No requirement change. | Product owner, Phase 4 exit demo |
| 2026-12-15 | Compact inspector (§10): one header row with icon actions, readings and pin voltages as small tiles at 3 significant figures, limits inside the reading tiles; panel about half as tall, 260 px wide; a tile is never narrower than its value, so tiles wrap rather than overflow. No requirement change. | Product owner, Phase 4 exit demo: the inspector was too bulky |
| 2026-12-15 | Inspector voltage and current are shown as magnitudes for parts without polarity (§10). No requirement change. | Product owner, Phase 3 exit demo: a resistor showed −7.07 mA |
| 2026-12-15 | Meter display resolution: `meterText` shows readings under 0.1 mV or 0.1 µA as zero (§10). | REQ-INS-005 changelog entry of the same date |
| 2026-12-15 | Keyboard actuation: P presses or flips the selected part via a shared `actuate.ts`; keyup and blur release (§9.3). | REQ-INS-004 and REQ-INT-017 changelog entry of the same date |
| 2026-12-15 | §5, §8: body drags commit `moveBody` within `BODY_REACH`; the battery visual falls back to `defaultBody`. | Requirements changed: Phase 5 exit-review demo: in every lesson the battery's body covered rows a–b, and it couldn't be moved off them; the product owner chose to draw it off the board and let it be dragged |
| 2026-12-15 | §8: LED signs, bent anode leg and bolder flat edge. | REQ-CMP-010 changed: Phase 5 exit-review demo: on the board you couldn't tell an LED's anode from its cathode, so a backwards LED didn't look backwards, though the lessons talk about its long and short legs; the product owner chose all three cues |
| 2026-12-15 | §8: LED signs are strokes centered in the gap next to each leg's hole. | REQ-CMP-010 changed: Phase 5 exit-review demo: the LED's + reached over the next hole along |
| 2026-12-15 | §10: the bin's part icon shows the chosen variant's swatch; the bin's value menu drops its own swatch. | Phase 5 exit-review demo: in an 800 px window the resistor row was 18 px too wide, so its name showed as "Re…"; wrapping onto two lines looked wrong, and the product owner chose to move the swatch into the icon |
| 2026-12-16 | Probe docks and the wire inspector name holes readably (`holeName`). | Phase 5 exit-review demo: in lesson 2.1 the probe chips read "bottom+:5" and "bottom-:5", and the wire inspector "bottom-:9": internal keys a beginner can't read |
| 2026-12-16 | §10: `VariantDef.icon` text on the bin icon; battery packs' short labels read "4 × AA · 6 V". | Phase 5 exit-review demo: in lesson 2.4 the bin's battery icon said "9V" beside "AA×4 · 6 V", while the intro said "4 × AA pack" |
| 2026-12-16 | §8: slide switch letters A and B. | Phase 5 exit-review demo: 4.2 says "at A" and "at B", but nothing on the switch showed which leg or position was A |
| 2026-12-16 | §9: latching a pushbutton. `actuate.ts` keeps the latched set per store; a latched button counts only while its `pressed` input is still true, so Reset and Restart clear it. P twice within `DOUBLE_TAP_MS` latches too. | Phase 5 exit-review demo: lessons 4.3 (OR) and 4.4 (AND) need both buttons held at once, which no mouse, finger or key could do; product owner chose "Double-click to latch" |

## 1. Overview

```
 pointer / keyboard ──► interact/ (pure gesture machine + DOM binding)
                              │ effects: select, drag preview, commit, menu, actuator…
                              ▼
 store/  doc + history ◄── circuit/commands.ts (pure edits, validated)
         editor state (tool, selection, drag preview, meter, sheets)
         sim bridge ──► worker (load / setInput / setPowered / setMeter) ──► snapshot (+ meter reading)
                              │
 render/ board layers + wires + part visuals (parts/*/visual.tsx) + probes + ghost + magnifier
 ui/     parts bin, inspector, multimeter, toolbars, bottom sheets, context menu, notices
```

Three rules hold everything together:
1. **The document changes only through pure commands** (`circuit/commands.ts`), each `(doc, args) → Result<doc, EditError>`. The store commits a successful result as one history entry (ADR-004).
2. **Drags are previews.** While dragging, the board renders a *preview document*; nothing is committed, and the simulation isn't touched until the drop.
3. **The worker owns every electrical answer**, including the multimeter (new ADR-009). The UI shows snapshots and never computes voltages itself.

## 2. Affected modules

| Module | Files (new unless noted) | REQ IDs |
|---|---|---|
| `src/catalog/define.ts` (changed) | `PartDef` gains `labelPrefix`, `footprint`, `maxSpan`, `flexibleLeads`, `hidden`, `instrument`; `defineVisual` contract lives in `render/` | CMP-011 |
| `src/parts/<kind>/` | `visual.tsx` for all six kinds; `resistor/bands.ts`; def updates; new hidden `meter` and `ohmmeter` folders | CMP-010, 011, INS-006…009 |
| `src/circuit/` (pure) | `document.ts` (changed), `occupancy.ts`, `placement.ts`, `commands.ts`, `labels.ts` | INT-004, 007…010, 012…015, 018 |
| `src/sim/` (pure, changed) | `engine.ts` (`setPowered`, `setMeter`), `instruments/meter.ts`, `snapshot.ts` (`meter`) | INS-001, 005…009 |
| `src/worker/` (changed) | `protocol.ts` (v2), `handler.ts`, `host.ts` | INS-001, 004…009 |
| `src/store/` | `appStore.ts` (composes slices), `history.ts`, `editor.ts`, `simBridge.ts` | INT-006, 015, INS-001…004 |
| `src/interact/` | `gestures.ts` (extended), `targets.ts`, `useBoardInput.ts` (changed), `useBinDrag.ts`, `keyboard.ts` | INT-004…012, 014, 017, INS-004 |
| `src/render/` | `visualRegistry.ts`, `PartsLayer.tsx`, `WiresLayer.tsx`, `ProbesLayer.tsx`, `GhostLayer.tsx`, `Magnifier.tsx`, `BoardSvg.tsx` (changed) | CMP-010, INT-005, 016, INS-003, 005 |
| `src/ui/` | `PartsBin.tsx`, `PartInfo.tsx`, `Inspector.tsx`, `Multimeter.tsx`, `RunControls.tsx`, `Toolbar.tsx`, `SelectionBar.tsx`, `BottomSheet.tsx`, `ContextMenu.tsx`, `Notice.tsx`, `format.ts`, `search.ts`, `App.tsx`/`app.css` (changed), `controlsTip.ts` (changed) | INT-001…003, 011, 017, 018, INS-005, 010, MOB-008, 009 |
| `src/audio/` | `beep.ts` | INS-009 |
| Specs | [ADR-009](../decisions/ADR-009-instruments-in-worker.md) (new, Proposed); architecture §4.3, §4.5, §7 updated on approval | INS-005…009 |

## 3. Document and part-definition changes

### 3.1 Circuit document (`src/circuit/document.ts`)

```ts
export type Rotation = 0 | 90 | 180 | 270;
export type WireColor = 'red' | 'black' | 'blue' | 'green' | 'yellow' | 'orange' | 'white' | 'purple';

export interface PlacedPart {
  id: PartId;                 // "p1", "p2", … never reused within a document
  defId: string;
  label: string;              // "R1", "LED1" — required from Phase 3
  rotation: Rotation;         // drives the visual's orientation
  pinHoles: Record<string, HoleKey | null>;
  body?: { x: number; y: number };   // board units; only parts with flexible leads (battery)
}
export interface Wire {
  id: WireId;                 // "w1", …
  from: HoleKey; to: HoleKey;
  color: WireColor;
  bendPoints: { x: number; y: number }[];   // visual only
}
```

`schemaVersion` stays 1: nothing has been saved yet (saving arrives in Phase 6). The Phase 2 builder fills the new fields with defaults so existing tests keep working.

### 3.2 Part definitions (`PartDef` additions)

```ts
labelPrefix: string;                          // "R", "LED", "D", "B", "SW", "S"
footprint: Record<string /*pinId*/, { dx: number; dy: number }>;  // board units from pin 1, rotation 0
maxSpan?: number;                             // board units between the two legs (two-leg parts)
flexibleLeads?: boolean;                      // battery: leads go anywhere; body drawn separately
hidden?: boolean;                             // not shown in the parts bin (instruments)
instrument?: boolean;                         // never removed by setPowered(false)
```

| Kind | Footprint (pin: dx, dy) | Notes |
|---|---|---|
| battery | `+` 0,0 · `−` 0,1 | `top+:n` and `top-:n` are at the same x; flexible leads, body default 3 units outside the rails |
| resistor | `1` 0,0 · `2` 4,0 | maxSpan 8 |
| diode | `anode` 0,0 · `cathode` 4,0 | maxSpan 8 |
| led | `anode` 0,0 · `cathode` 1,0 | maxSpan 3 |
| slide-switch | `a` 0,0 · `common` 1,0 · `b` 2,0 | |
| pushbutton | `1a` 0,0 · `1b` 0,−3 · `2a` 2,0 · `2b` 2,−3 | straddles the channel: e-row and f-row (e.g. e10, f10, e12, f12) |

## 4. Placement geometry (`src/circuit/placement.ts`, `occupancy.ts`) — REQ-INT-004, 007…009, 012

- **Pin positions** come from `board.position(hole)`. **Placing** at anchor hole H with rotation r: each pin's point = pos(H) + rot_r(dx, dy), snapped with `holeAt(x, y, 0.25)`; any miss → invalid. A **pointer** (tap, click, drag point) snaps to the hole whose grid cell (±0.5 units on each axis) contains it — `nearestHole` — so the nearest hole wins; over a gap or off the board there's no hole. Rotation is clockwise in board coordinates (y down): rot90(dx, dy) = (−dy, dx).
- **Moving** by a drag: the board-space delta between the press point and the current point is rounded to whole units, then each pin's point is shifted and snapped the same way. Rails have gaps every five holes, so a move that lands a rail pin in a gap is invalid, as on a real board.
- **Rotating** in place turns every pin's offset from pin 1 by 90° and snaps. Offered only for parts with more than two legs (REQ-INT-009).
- **Flipping** (REQ-INT-020) swaps the holes of a two-leg part's legs and adds 180° to its rotation; always valid, since the same two holes stay used. Offered for parts whose definition sets `polarized: true` (LED, diode, battery).
- **Leg by leg** (REQ-INT-004): `legsAt(doc, def, first, second)` for two-leg parts snaps both points; valid if both holes exist, are free and differ, and (unless `flexibleLeads`) the distance between them is between 1 and `maxSpan`, the same rule as a leg bend. The recorded `rotation` is the quarter turn closest to the angle from the footprint's pin offset to the actual one, so a later Rotate turns from there.
- **Leg bend** (REQ-INT-008): the moved leg snaps to the hole under the pointer; valid if free and the distance to the other leg is between 1 and `maxSpan`.
- **Occupancy:** `occupancy(doc, except?)` maps each hole to the leg or wire end in it, skipping the item being edited. Probes aren't in the document, so they never occupy holes.
- **Validity** = every pin snapped and every target hole free. The ghost's style and the commit both use the same function, so what looks placeable is placeable.

## 5. Commands (`src/circuit/commands.ts`, pure) — REQ-INT-004, 007…010, 012…015, 018

| Command | Args | Errors |
|---|---|---|
| `placePart` | defId, anchor hole, rotation | `invalid-placement`, `unknown-part` |
| `placePartLegs` | defId, first point, second point (two-leg parts) | `invalid-placement`, `span`, `unknown-part` |
| `movePart` | partId, delta (units) | `invalid-placement` |
| `moveLeg` | partId, pinId, hole | `invalid-placement`, `span` |
| `moveBody` | partId, point (kept within `BODY_REACH` = 5 units of `BOARD_BOUNDS`) | — |
| `rotatePart` | partId (parts with more than two legs) | `invalid-placement`, `not-rotatable` |
| `flipPart` | partId (polarized two-leg parts) | `not-flippable` |
| `setVariant` | partId, defId (same kind) | `unknown-part` |
| `deleteItem` | partId or wireId | `not-found` |
| `addWire` | from, to, color | `same-hole`, `occupied` |
| `moveWireEnd` | wireId, end, hole | `same-hole`, `occupied` |
| `setWireColor` | wireId, color | `not-found` |
| `addBend` / `moveBend` / `removeBend` | wireId, index, point | `not-found` |

- Ids are `p<n>` / `w<n>` with n one more than the largest in the document. Labels use the lowest free number for the prefix (`labels.ts`).
- **Wire color rule** (REQ-INT-013) is a pure function `defaultWireColor(from, to, paletteColor)`.
- Every command returns a new document with structural sharing, so unchanged parts keep their identity and the parts layer re-renders only what changed.

## 6. Store (`src/store/`) — REQ-INT-006, 015, INS-001…004

`createAppStore` composes the Phase 1 view slice with three new slices. All state is in signals; only actions write.

**History** (`history.ts`, pure):
```ts
interface History { past: CircuitDocument[]; present: CircuitDocument; future: CircuitDocument[] }
commit(h, doc) · undo(h) · redo(h) · canUndo/canRedo   // past capped at 200 (oldest dropped)
```
`commit` ignores a document identical to `present` (e.g. a drag dropped where it started).

**Editor** (`editor.ts`):
```ts
tool: { kind: 'select' } | { kind: 'placing'; defId: string; rotation: Rotation; first: HoleKey | null }
    | { kind: 'wiring'; from: HoleKey | null }
selection: { kind: 'part' | 'wire'; id: string } | null
preview: { doc: CircuitDocument; valid: boolean; focus: HoleKey | null } | null   // drag in progress
wirePalette: WireColor
meter: { mode: 'off' | 'V' | 'A' | 'ohm' | 'continuity'; red: HoleKey | null; black: HoleKey | null; probeDrag: … }
sheet: 'bin' | 'inspector' | 'meter' | null; sheetHeight: 'peek' | 'half' | 'full'
notice: { text: string; id: number } | null
```
Actions: `startPlacing`, `cancel`, `select`, `beginDrag(target)`, `updateDrag(boardPoint)`, `endDrag()`, `rotateSelected`, `deleteSelected`, `setWireColor`, `setVariant`, `undo`, `redo`, `setMeterMode`, `setProbe`, `openSheet`, … A failed command shows a notice ("Can't rotate here: a leg would land in a used hole") and leaves the document unchanged.

**Simulation bridge** (`simBridge.ts`):
- `running` signal (starts false), `inputs` (partId → key → value), `snapshot` (latest delivered), `converged` flag.
- An effect posts `load(history.present)` whenever the committed document changes (reference check), `setPowered(running)`, `setMeter(meterConfig)` when the meter mode or probes change, and `setInput` for button/switch changes. Previews are never sent.
- `reset()`: running ← false, inputs ← {}, then `setPowered(false)` and the default inputs reloaded (REQ-INS-002).
- Inputs for deleted parts are dropped; inputs aren't in history (REQ-INT-015).
- The bridge takes the host as a parameter so unit tests use the in-process host (Phase 2).

## 7. Engine and worker additions — REQ-INS-001, 005…009 (ADR-009)

### 7.1 Power
`engine.setPowered(on)`: when off, parts whose definition has `source` and not `instrument` are left out of the netlist, so the snapshot shows status `no-circuit` with every reading zero. LEDs go dark because the snapshot says so, not because the UI hides them.

### 7.2 Meter
`engine.setMeter(config | null)` with `config = { mode, red: HoleKey | null, black: HoleKey | null }`. The snapshot gains:
```ts
meter?: { mode; state: 'ok' | 'no-probe' | 'open' | 'over' | 'powered'; value: number | null; continuity?: boolean }
```
- **V and A** (REQ-INS-006, 007): the engine adds a hidden part to its working copy of the document between the probe holes: `meter-voltage` (10 MΩ) or `meter-current` (0.1 Ω). It's an ordinary part folder (`src/parts/meter/`, `hidden`, `instrument`, pins `red`, `black`), so it's solved exactly like any other part. Reading: V = v(red) − v(black); A = current into `red`. Probes may share holes with legs because the engine has no occupancy rule.
- **Ω and continuity** (REQ-INS-008, 009): a second solve on a copy of the document with all non-instrument sources removed and an `ohmmeter` part between the probes. That part is a 1 mA test current source in parallel with 1 GΩ. R = V / (1 mA − V / 1 GΩ). Above 40 MΩ → `over` (`OL`); no conducting path → `open`. Continuity = R < 50 Ω.
- **Powered check** (REQ-INS-008): while running, if either probe hole belongs to a node in an island that contains a source, the state is `powered`. Topology gains `poweredNode(node)`; holes map to nodes through `nodeHoles`.
- **No probe placed** → `no-probe` (`- - - -`). Meter mode off → no meter work at all.

### 7.3 Protocol v2
`PROTOCOL_VERSION = 2`; new messages `{ type: 'setPowered', revision, on }` and `{ type: 'setMeter', revision, meter }`. Both bump the revision like the others, and the host replays them after a crash.

## 8. Rendering (`src/render/`) — REQ-CMP-010, INT-005, 016, INS-003, 005

**SVG layers**, bottom to top:
1. Board base and holes (Phase 1, memoized).
2. Highlight (Phase 1).
3. Wires.
4. Parts.
5. Probes and their leads.
6. Ghost or preview overlay.
7. Wire rubber band.
8. Magnifier (screen space).

The board content (layers 1–5) is one group, `#scene`.

**Visual contract** (`visualRegistry.ts`, ADR-006):
```ts
export interface PartVisualProps {
  part: PlacedPart; def: PartDef; variant: VariantDef;
  pins: Record<string, Point>;          // board-unit hole centers
  reading: PartReading | null;          // null while stopped or for a ghost
  inputs: InputMap;
  appearance: 'normal' | 'selected' | 'ghost' | 'ghost-invalid';
}
export interface PartVisual {
  kind: string;
  Body(props: PartVisualProps): VNode;   // body + legs, in board units
  Icon(props: { variant: VariantDef }): VNode;   // for the parts bin
}
export const defineVisual = (v: PartVisual) => v;
```
- Registry: `import.meta.glob('../parts/*/visual.tsx')`. A test checks every non-hidden kind has a visual.
- **Hit regions:** each visual marks its elements with `data-part-id` and `data-region="body" | "leg:<pinId>" | "actuator"`. Wires carry `data-wire-id` with an invisible 1.2-unit-wide hit stroke, plus `data-region="end:from|to" | "bend:<i>"` handles when selected. Probes carry `data-probe="red|black"`.
- **Look of each part:**
  - Resistor: color bands from `bands.ts`, computed for all 61 values with gold tolerance.
  - LED: a dome in its color, with a dark flat edge on the cathode side of its rim. The anode leg is drawn longer, with a bend; the cathode leg is straight. A `+` (class `part__sign--plus`, `--bb-plus`) and a `−` (`--bb-minus`) are drawn as strokes 0.32 units long, centered in the gap 0.5 units beyond the anode's and the cathode's hole along the line of the legs (holes are 0.5 units square, so the gap is clear), and turned upright by CSS when the board is rotated. When lit, an inner fill with opacity `0.35 + 0.65 × min(brightness, 1)`, and `data-brightness` set from the snapshot.
  - Diode: body with a cathode band.
  - Slide switch: the handle sits at `a` or `b`. A white **A** and **B** (class `part__letter`) sit on the body half a hole beyond each outer leg, along the line of the legs, so they never cover a hole or the handle; they stay upright when the board turns.
  - Pushbutton: the cap is drawn sunken when pressed. A latched button also carries `data-latched="true"`.
  - Battery: a 9 V box or AA pack at `body`, with lead curves to its holes. With no stored `body` it uses `defaultBody(pins)` (`circuit/placement.ts`), the same rule as placement: 3 units beyond the rails, off the board.
  - Dragging a battery's body (a part with `flexibleLeads`) is a body drag: the editor moves `body` by whole units, clamped to `BODY_REACH`, leaves `pinHoles` alone and commits `moveBody`. A lesson's locked battery may still have its body moved: it changes nothing in the circuit.
- **Highlight across wires** (REQ-INT-016): `highlightedHoles` becomes a computed union-find over board nets and the committed wires (pure helper in `circuit/`).
- **Ghost / preview:** the preview document renders through the same layers. The moving item is drawn with `appearance: 'ghost' | 'ghost-invalid'` (translucent, red when invalid).
- **Touch offset and magnifier** (REQ-INT-005):
  - **Offset:** for touch drags the snapping point is the finger point moved 48 CSS px up the screen, then converted with `toBoard`.
  - **Magnifier:** a 96 px circle, 3× the current scale, drawn about 72 px above the finger. It is clipped to a circle, renders `<use href="#scene">` centred on the snapped hole, and shows the hole key underneath. It isn't shown for mouse drags.

## 9. Input (`src/interact/`) — REQ-INT-004…012, 014, 017, INS-004

### 9.1 Targets
`targets.ts` resolves a pointer-down to a target, using the DOM element under the pointer (`closest('[data-part-id]')`, …) and `holeAt` for holes:
`part(id, region)` · `wire(id, region)` · `probe(color)` · `hole(key, free)` · `empty`.

### 9.2 Gesture machine additions
The Phase 1 pure machine gains a `target` on press and a `tool` in its context. New states and effects:

| State | Event | Next / effect | REQ |
|---|---|---|---|
| idle, select tool | down on part body / leg / wire end / bend / probe | pressingItem(target) | INT-007, 008, 014, INS-005 |
| pressingItem | move > slop | draggingItem; `beginDrag(target)` | INT-007 |
| pressingItem | up (tap) | `tap(target)` → select (or bend removal on double tap) | INT-006, 014 |
| pressingItem (touch) | timer 400 ms | `contextMenu(target)` | INT-011 |
| draggingItem | move | `updateDrag(boardPoint ± touch offset)` | INT-005, 007 |
| draggingItem | up | `endDrag()` → commit if valid, else revert | INT-007 |
| draggingItem | cancel / 2nd finger | `cancelDrag()` | — |
| idle | down on actuator | `actuator(partId, down)`; up/cancel → `actuator(partId, up)`. A down within `DOUBLE_TAP_MS` of the last release of the same part ends with `latch(partId)` instead of a release. A down on a latched cap (`ctx.latched(partId)`) sends nothing and its up sends the release | INS-004 |
| idle | mouse contextmenu on item | `contextMenu(target)` | INT-011 |
| idle, select tool | down on empty or a hole | Phase 1 behavior (pan, hold-highlight, tap clears the selection) | INT-006 |
| idle, placing | move (mouse) | `updateGhost(point)` | INT-004 |
| idle, placing | tap / click on board | `placeAt(point)`: for a two-leg part the first tap sets `first`, the second places with `placePartLegs` (same hole → default layout); Enter places the default layout | INT-004 |
| idle, wiring | down on free hole | wiringDrag(from) (rubber band) | INT-012 |
| wiringDrag | up on another free hole after moving | `addWire(from, to)` | INT-012 |
| wiringDrag | up without moving | wiring tool `from = hole`; next tap on a free hole adds the wire | INT-012 |
| idle, wiring | down more than 0.5 units from any hole | pan (Phase 1) | INT-012 |

Pinch, two-finger pan, wheel and keyboard are unchanged in every tool.

### 9.3 Other inputs
- **Bin drag** (`useBinDrag.ts`): a pointer-down on a bin entry is captured. Once it moves past the slop over the board area, the editor enters placing with a ghost following the pointer (touch offset applies). Releasing over the board places the part, or for a two-leg part enters placing with its first leg at the drop hole; releasing elsewhere cancels.
- **Keyboard** (`keyboard.ts`, REQ-INT-017): one keydown handler on the document. It ignores events from `input`, `textarea` and `select`. Space is only handled when the board has focus, so buttons keep their Space key. Phase 1 zoom and pan keys are unchanged. P actuates the selected part through `actuate.ts`, the same helper pointer presses use: a keydown presses a pushbutton (or flips a slide switch, ignoring key repeat) and the P keyup, or a window blur, releases the held button; a matching `handleEditKeyUp` is registered for keyup.

## 10. UI and layout (`src/ui/`) — REQ-INT-001…003, 011, 018, INS-001, 002, 005, 010, MOB-008, 009

**Wide layout (container width ≥ 600 px):**
- **Header:** title, Run/Stop and Reset, Undo and Redo, Wire mode, Meter, Controls, split rails.
- **Left panel (220 px, collapsible):** the parts bin.
- **Right panel:** the inspector, shown while something is selected. It floats over the board's right side at every width, so selecting never resizes the board. If it would cover the selected part or wire, it floats at the board's left edge instead (re-checked when the selection, document or view changes); if both sides would cover it, it stays right.
- **Multimeter:** a floating card in the board area's bottom-right.
- Zoom controls float at the board's top-right (the meter card takes the bottom-right).

**Phone layout (container width < 600 px):**
- **Header:** title, Controls, Settings.
- **Bottom toolbar** (REQ-MOB-008):
  - **Buttons:** Parts, Wire, Meter, Run/Stop, Reset, Undo, Redo. That's seven buttons, each at least 48 px wide at 360 px.
  - **Selection bar:** when something is selected, a row floating just above the toolbar (over the board's bottom edge, so the board doesn't resize) shows Rotate or Flip where they apply, Delete, Inspect and, for wires, a color button. The requirement's "toolbar with Rotate and Delete when something is selected" is met by this row, which is part of the toolbar region.
- **Zoom buttons:** they leave the toolbar and float, stacked, at the board's right edge.
- **Sheets** (REQ-MOB-009): the parts bin, inspector and meter open as sheets.

**`BottomSheet`:**
- **Heights:** peek (88 px), half (50% of the shell) and full (90%).
- **Moving between heights:** drag the handle with pointer capture; it snaps to the nearest height on release. The handle also has keyboard support: Enter cycles the heights.
- **Closing:** a close button.
- **Board access:** the board area isn't covered above the sheet, so panning still works there.
- **One sheet at a time:** opening a sheet closes the other.
- **Drags from a sheet:** dragging a part or probe out of a sheet lowers it to peek so the board shows; after the drop it returns to its previous height.

**Parts bin:**
- **Categories:** `PartDef.category` maps to the requirement's groups (`power`, `passive`, `semiconductor`, `io` → Power, Passive, Semiconductors, Input).
- **Search** (`search.ts`, pure, REQ-INT-002):
  - Matching uses lower-case tokens from the name, description and variant names.
  - Values are normalized, so "4.7k" becomes 4700 and matches `resistor-4700`.
  - A match on a variant preselects that variant.
- **Rows:** one 36 px row per part: icon, name, and on the right the chosen value. The icon (`PartIcon`) is drawn from the chosen variant's `swatch` (bands on the resistor, the dome's color on the LED), so in the bin the value menu shows no swatch of its own. No description in the row. Clicking or tapping the row picks the part up; dragging it places it on the board.
- **Value menu** (`ValueMenu.tsx`, also used by the inspector): a borderless, content-width button (value text and a small chevron, plus the variant's swatch except in the bin; an outline only on hover or focus) that opens a custom listbox popover. Each option shows its swatch and label, and the chosen one has a tick. Arrow keys move, Enter or Space picks, Escape closes. The popover is positioned against the viewport so the scrolling panel doesn't clip it; options are at least 44 px tall on touch. Kinds with one variant show the variant's `short` label as grey text instead.
- **Variant display data** comes from the part definition, so the bin never names a kind (ADR-006): `VariantDef.short` (e.g. "470 Ω", "Red", "9 V", "1N4001") and `VariantDef.swatch`, a list of CSS colors: one color draws a dot (LED), several draw bands (resistor). `VariantDef.icon` is short text drawn on the bin icon (a battery's "9V", "6V"), so no icon has a value fixed in its drawing. A battery pack's `short` names it the way lessons do: "4 × AA · 6 V". `PartDef.defaultVariant` names the default (470 Ω, red, 9 V).
- **Part info** (REQ-INT-003): a popover below the row with the description and key values read from variant params (e.g. "Forward voltage 2.0 V at 20 mA", "Internal resistance 1.5 Ω"). It opens after hovering a row for 500 ms with a mouse, or on a long-press (500 ms without moving) on touch; it closes on pointer leave, tap elsewhere or Escape.

**Inspector** (compact layout, rev. 2):
- **Header row:** label (bold) and name, then icon buttons for Flip or Rotate, Delete and (on wide screens) Close, each with its name as `aria-label`. The panel has no separate "Inspector" title bar; the panel keeps `aria-label="Inspector"`.
- **Second row:** the variant chooser (REQ-INT-018) and, for parts with outputs, the state ("Lit 75%").
- **Readings:** voltage, current and power as three small tiles (label above, value below), 3 significant figures with SI prefixes. Pin voltages as a row of small tiles in the same style, one per pin, labelled with the pin's short name and sign (e.g. "Anode +", "1"), so 2- and 4-pin parts read the same way.
- **Shows:** label, name, a variant chooser, pin voltages, current, power and outputs, all formatted by `format.ts`. Voltage (pin 1 minus pin 2) and current keep their sign for polarized parts (LED, diode, battery), where a negative value means reverse; parts without polarity (resistor, switches) show them as positive magnitudes, since their pin order is arbitrary.
- **Status:** "Simulation stopped", "Not plugged in" (`included: false`) or "Not part of a complete circuit", as muted text on the second row beside the variant chooser, where the state shows while running. While stopped, the part's ratings show as tiles in the readings' style ("Max current" over "20 mA").

**Multimeter:**
- **Mode dial:** a `radiogroup` of five 44 px buttons.
- **Display:** the reading, or `OL`, `PWR` or `- - - -` (REQ-INS-005). `meterText` in `format.ts` shows readings under the resolution (1e-4 V, 1e-7 A) as zero.
- **Continuity:** an indicator for continuity mode.
- **Probe docks:** drag a probe out onto the board; tap a dock to return that probe. A placed probe's dock, and the wire inspector's title, name holes with `holeName` (`src/ui/holeText.ts`): `c12`, or `+ rail, row 7` for a rail hole (guidelines §5).
- **Mute toggle:** shared with Settings and persisted under `bbl.sound.muted`.

**Notices:** a polite `aria-live` toast for refused edits and for not-converged results, auto-dismissed after 4 s.

**Run controls:** a toggle button with `aria-pressed`, plus Reset (REQ-INS-001, 002).

**Context menu** (REQ-INT-011):
- **Position:** anchored at the press point and kept inside the shell.
- **Items:** Rotate (parts with more than two legs) or Flip (polarized parts), Delete, Inspect; for wires, Color with 8 swatches. The inspector shows the same Rotate or Flip button. Every item is 44 px tall.

## 11. Sound (`src/audio/beep.ts`) — REQ-INS-009
- **Tone:** a lazily created `AudioContext` drives a 2 kHz square oscillator through a gain of 0.05. It starts when continuity becomes true and stops when it becomes false.
- **When it plays:** never before the first user gesture, and never while muted. It's wrapped in an interface so tests can use a recording fake.

## 12. Error handling
- **Refused edits:** commands never throw. A refused edit shows a notice and leaves the document unchanged.
- **Invalid drag drop:** the preview is discarded.
- **Not converged:** the snapshot is kept; a notice appears and the last good readings stay visible (REQ-INS-003).
- **Worker restart** (Phase 2): the bridge shows a short "Simulation restarted" notice.

## 13. Test strategy

| REQ ID | Level | Where |
|---|---|---|
| CMP-010 | Unit (registry, bands) + E2E | `src/render/visualRegistry.test.ts`, `src/parts/resistor/bands.test.ts`, `tests/e2e/parts.spec.ts` |
| CMP-011 | Unit | `src/circuit/labels.test.ts`, `src/catalog/conformance.test.ts` (footprints) |
| INT-001, 002, 003 | Unit (search) + E2E | `src/ui/search.test.ts`, `tests/e2e/bin.spec.ts` |
| INT-004, 005 | Unit (placement) + E2E | `src/circuit/placement.test.ts`, `tests/e2e/place.spec.ts` (magnifier: mobile-touch) |
| INT-006…010, 018 | Unit (commands, gestures) + E2E | `src/circuit/commands.test.ts`, `src/interact/gestures.test.ts`, `tests/e2e/edit.spec.ts` |
| INT-011 | E2E | `tests/e2e/edit.spec.ts` |
| INT-012…014 | Unit + E2E | `src/circuit/commands.test.ts`, `tests/e2e/wire.spec.ts` |
| INT-015 | Property (fast-check) + E2E | `src/store/history.test.ts`, `src/store/editor.test.ts`, `tests/e2e/edit.spec.ts` |
| INT-016 | Unit + E2E | `src/circuit/connectivity.test.ts`, `tests/e2e/highlight.spec.ts` (extended) |
| INT-017 | Unit + E2E | `src/interact/keyboard.test.ts`, `tests/e2e/edit.spec.ts` |
| INT-019 | E2E | `tests/e2e/build-and-measure.spec.ts` |
| INS-001…004 | Unit (bridge) + E2E | `src/store/simBridge.test.ts`, `tests/e2e/run.spec.ts` |
| INS-005…009 | Unit (engine meter) + E2E | `src/sim/instruments/meter.test.ts`, `src/worker/handler.test.ts`, `tests/e2e/meter.spec.ts` |
| INS-010 | E2E | `tests/e2e/inspector.spec.ts` |
| MOB-008, 009 | E2E (mobile-touch at 360 × 640 and 390 × 844) | `tests/e2e/phone.spec.ts` |

**E2E helpers:** `place(defId, hole)` and `wire(a, b)` use the UI paths for each project. Specs whose subject isn't building may load a circuit through the `window.__bbl` store hook as setup. The desktop project clicks or drags; the mobile-touch project taps or uses CDP touch drags. Every spec runs in both projects (ADR-008).

## 14. Open questions
1. ~~**Battery body position.**~~ Approved as proposed. Proposed: drawn just outside the rails next to its leads, moved together with the leads (REQ-INT-007). Dragging a lead end moves only that lead. OK?
2. ~~**Phone selection actions.**~~ Approved as proposed. Proposed: a row above the bottom toolbar with Rotate, Delete, Inspect (and Color for wires), rather than squeezing nine buttons into one row at 360 px. OK?
