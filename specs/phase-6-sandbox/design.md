# Phase 6 — Sandbox: Design

**Status:** Approved 2026-12-16, with open questions 1–5 as proposed.
**Requirements:** [requirements.md](requirements.md)
**Last updated:** 2026-12-16

## Changelog
| Date | Change | Reason |
|---|---|---|
| 2026-12-16 | Initial draft | Requirements approved 2026-12-16 |
| 2026-12-16 | Approved with open questions 1–5 as proposed; requirement wording updated to match (REQ-SBX-002, REQ-INT-021, 022, 023). | Product owner |
| 2026-12-16 | Rev. 2 at the exit review: a floating **Selection toolbar** replaces the group inspector and the phone selection bar's group row (REQ-INT-022 updated). | Product owner: the card of text buttons looked heavy; chose a floating icon bar |
| 2026-12-16 | Implementation notes: group commands (`moveItems`, `deleteItems`, `copyItems`, `pasteItems`, `replaceParts`) live in `circuit/selection.ts` beside the selection set. The paste ghost is held by its middle, not its top-left. A group drag moves by the pointer's movement (no touch offset, as for the paste ghost). Wide screens show a group in the inspector's place (count, Copy, Cut, Duplicate, Delete). The selection bar offers **Paste** when nothing is selected and something is copied. Below 1100 px the Sandbox's Damage and Repair all move into the Circuit menu and the header Paste goes (UI guidelines updated first). A shared link pasted into an open tab (hash change) is read too. The context menu ignores the click that follows the long-press that opened it. | Found while building and in the browser check: the header ran past Help at 1280 px; a taller menu moved under the finger, and the finger's lift chose an item |

## 1. Overview
A new pure module, `src/save/`, owns everything about circuits at rest: the version-2 save file (JSON), its validator, the migration chain, and the compact link codec. The in-memory `CircuitDocument` does **not** change: board numbers live only in the file and link formats, converted at the boundary, so lesson files and every existing command keep working (ADR-015). A new store slice, `store/circuits.ts`, keeps the player's circuit library in localStorage, autosaves the open circuit, and turns storage failures into messages. "Free build" becomes the Sandbox screen, which always has one open circuit. The editor's single selection grows into a selection set (parts, whole wires and single wire ends) with new pure commands to move, delete, copy and paste groups. Repair all is the Phase 4 Replace, applied to every damaged part inside one history commit.

## 2. Affected modules
| Module | Change | REQ IDs |
|---|---|---|
| `save/format.ts` (new) | Version-2 save-file types and schema; `toSaveFile`, `fromSaveFile` (document ⇄ file) | SAVE-004, 005, 009 |
| `save/migrate.ts` (new) | Ordered migrations; `loadSaveFile(json)`: parse, size and depth guard, migrate, validate, check against the catalog | SAVE-004, 007 |
| `save/link.ts` (new) | Compact link codec: `encodeLink(file) → bytes`, `decodeLink(bytes) → file`; varints, hole numbering, 1/16 rounding, CRC-32 | SAVE-008, 009 |
| `save/variantCodes.json` (new) + `scripts/variant-codes.ts` | Append-only table: link code → `defId` | SAVE-008 |
| `core/schemaKit.ts` (moved) | `lessons/schemaKit.ts` moves to `core/` so saves and lessons share it; lessons import from the new place | SAVE-007 |
| `board/keys.ts` | `holeIndex(key)`, `holeAtIndex(i)`: 0…629 strip holes row by row, 630…829 rail holes | SAVE-008 |
| `circuit/commands.ts` | `moveItems`, `deleteItems`, `copyItems`, `pasteItems`, `replaceParts` | INT-022, 023, SBX-003 |
| `circuit/selection.ts` (new) | `SelectionSet`; `itemsInArea(doc, rects, polygon)` | INT-021 |
| `store/editor.ts` | Selection set (`selection` stays as the single item for the inspector); `pasting` tool; clipboard; `repairAll`; `loadCircuit` | INT-021…023, SBX-003 |
| `store/circuits.ts` (new) | Library: index, open, new, rename, duplicate, delete/undo, import, share; autosave; storage errors | SAVE-001…003, 006, 008 |
| `store/lessonSession.ts` | Screen `{ kind: 'sandbox' }` replaces `'free'`; the in-memory free stash goes; remembered `'free'` opens the Sandbox | SBX-001 |
| `store/simBridge.ts` | `setInputs(map)` to restore switch states on load; inputs signal exposed for autosave | SAVE-001 |
| `store/appStore.ts` | Wires the library; `repairAll()`; `KeyValueStorage` gains `removeItem` and `keys()` | SBX-003, SAVE-002 |
| `interact/gestures.ts`, `useBoardInput.ts`, `keyboard.ts` | Shift/Cmd-click toggle; Shift-drag box; Select mode lasso and tap toggle; group drag; paste ghost; Cmd/Ctrl+A, C, X, V, D | INT-021…023 |
| `render/sceneLayers.tsx` | Selection area (box or lasso path); focus treatment on every selected item; group ghost | INT-021…023 |
| `ui/App.tsx`, `ui/controls.tsx` | Title becomes the Circuit menu button; Select tool; Damage toggle and Repair all in the Run group (wide); selection bar for groups | SBX-001…003, INT-021, 022 |
| `ui/Circuits.tsx` (new) | My circuits panel/sheet; rename dialog; share dialog; open-link dialog | SAVE-002, 006, 008 |
| `ui-guidelines.md` | New components and one rule exception (see below) | all UI |

## UI components used
- **Title as Circuit menu** — the header title ("Circuit 3") becomes a ghost Button with a chevron that opens a **Menu / popover**: My circuits, New, Rename, Duplicate, Share, Export, Import. On phones the same Menu opens as a Sheet and also holds the **Damage** Setting row and **Repair all** (the phone toolbar has no room; open question 2).
- **My circuits** — a **Panel** at most 480 px wide (desktop) / full-height **Sheet** (phone). Header actions **New** (primary) and **Import** (secondary). Each circuit is a **List row**: name, subtitle "12 parts · 3 min ago", trailing icon Button (⋯) opening a Menu: Open, Rename, Duplicate, Export, Delete. The open circuit is marked with a check. Unreadable entries are rows with subtitle "Can't open" and only Export raw and Delete.
- **Rename**, **Delete**, **Open shared circuit?**, **Share** — **Dialogs**. Rename uses a new **Text field**. Share shows the link in a read-only Text field with **Copy** (primary) and, where the browser offers it, **Share…**; when too big, the text says so and the primary is **Export**.
- **Toast** (new) — "Deleted *Circuit 2*" with **Undo**, bottom center above the toolbar, 10 s; also "Link copied", "Couldn't save on this device" (with **Export**).
- **Selection toolbar** (new, rev. 2) — for a group, on every screen: a floating pill just above the selection (below it when there's no room) with the count and icon Buttons **Copy**, **Cut**, **Duplicate**, then **Delete** after a divider. Icon-only with a tooltip naming the shortcut on a fine pointer; icon with a small label under it on touch. It replaces the group inspector (wide) and the group row of the selection bar (phone). Its place is pure (`ui/selectionToolbar.ts`: the selection's screen box → left/top in the board area).
- **Selection bar** (existing, now documented) — the phone's row above the toolbar for one selected item, and "2 copied" with **Paste** when nothing is selected.
- **Selection area** (new, board) — Shift-drag rectangle or Select-mode lasso: `--accent` 1 px dashed outline, `--accent` at 10% fill; `aria-hidden`.
- **Select tool** — a tool Button in the Build group (wide): Parts, Wire, **Select**, Meter. On phones Select mode starts from the selection bar's **Select more** Button and from the long-press menu's **Select several**; it ends with **Done** in the **Mode banner** ("Select: drag around parts or tap them").
- **Paste** — **Mode banner** "Paste: click where it goes" (mouse) / "Paste: drag it into place" with **Place** (secondary) and **Cancel** (ghost) on touch.
- **Damage** toggle — a tool Button in the Run group (wide) with `aria-pressed`, label **Damage on** / **Damage off**. This duplicates the Settings switch, which §4 "one home per setting" forbids, so the guidelines gain a named exception (open question 1).
- **Repair all** — a secondary Button in the Run group, shown only while something is damaged; also in the "What happened?" **Card** when two or more parts are damaged.

## 3. Data models / types
```ts
// save/format.ts — version 2, the file on disk, in localStorage and (re-encoded) in links. ADR-015.
export const SAVE_FORMAT = 'breadboard-lab-circuit';
export const SAVE_VERSION = 2;
/** A position on a board: board number (1 for now) and hole (REQ-SAVE-005). */
interface Pos { board: number; hole: HoleKey }
/** A free point (bend, battery body), in that board's units (REQ-SAVE-005). */
interface BoardPoint { board: number; x: number; y: number }
interface SaveFileV2 {
  format: typeof SAVE_FORMAT;
  version: 2;
  name: string;                       // 1–60 chars (REQ-SAVE-002)
  savedAt: string;                    // ISO time
  boards: { n: number; splitRails: boolean }[];   // exactly [{ n: 1, … }] in this phase
  parts: {
    id: string; defId: string; label: string; rotation: Rotation;
    pins: Record<string, Pos | null>;
    body?: BoardPoint; bodySide?: 1 | -1;
  }[];
  wires: { id: string; from: Pos; to: Pos; color: WireColor; bends: BoardPoint[]; routed?: true }[];
  inputs: Record<string, Record<string, InputValue>>;   // only values set by the player
  meter: { mode: MeterMode; red: Pos | null; black: Pos | null };
}
// Version 1 is today's CircuitDocument JSON (schemaVersion: 1) with no envelope; migrate 1 → 2
// wraps it, names it "Imported circuit", and puts every position on board 1.

// store/circuits.ts — localStorage layout
// 'bbl.circuits.index' → { v: 1; last: string | null; items: { id; name; updatedAt; parts }[] }
// 'bbl.circuit.<id>'   → a SaveFileV2 string. The index is rebuilt from the entries if unreadable.

// circuit/selection.ts
interface SelectionSet {
  parts: ReadonlySet<PartId>;
  wires: ReadonlySet<WireId>;                 // whole wires
  ends: ReadonlySet<`${WireId}:${'from' | 'to'}`>;  // one end of a wire, from an area (REQ-INT-022)
}
// editor: `selection` (Selection | null) becomes computed: the one item when the set holds exactly
// one part or whole wire and no ends, else null — so the inspector and every Phase 3–5 use stay.

// circuit/commands.ts — clipboard content, positions relative to its top-left hole
interface Fragment {
  parts: PlacedPart[]; wires: Wire[];          // ids local to the fragment
  inputs: Record<PartId, Record<string, InputValue>>;
}

// editor Tool gains
| { kind: 'selecting' }                          // touch Select mode
| { kind: 'pasting'; fragment: Fragment; offset: { dx: number; dy: number } | null }
```

## 4. Interfaces
- `toSaveFile(doc, inputs, meter, name, now) → SaveFileV2` and `fromSaveFile(file) → { doc, inputs, meter, name }` — pure, exact inverses (SAVE-009).
- `loadSaveFile(text: string, catalog) → Result<SaveFileV2, LoadError>` — never throws; `LoadError` has a `code` and the player-facing `message` (SAVE-004, 007).
- `encodeLink(file, catalog) → Uint8Array`; `decodeLink(bytes, catalog) → Result<SaveFileV2, LoadError>` — pure; the store adds `deflate-raw` (CompressionStream) and base64url, injected so tests run in Node (SAVE-008).
- `linkFor(file) → Promise<{ ok: true; url: string } | { ok: false; reason: 'too-long'; length: number }>` in `store/circuits.ts` (SAVE-008).
- Editor: `selectOnly(ref)`, `toggleSelected(ref)`, `selectArea(points[])`, `selectAll()`, `clearSelection()`, `moveSelected(dx, dy)`, `deleteSelected()` (now the set), `copy()`, `cut()`, `startPaste()`, `duplicate()`, `placePaste(offset)`, `cancelPaste()`, `repairAll(): string[]`, `loadCircuit(doc)` (SBX-003, INT-021…023).
- Circuits store: `list`, `current`, `openSandbox()`, `newCircuit()`, `open(id)`, `rename(id, name)`, `duplicate(id)`, `remove(id)`, `undoRemove()`, `exportFile(id)`, `importFile(file)`, `share()`, `openFromHash(hash)`, `status` (last storage error).
- App store: `repairAll()` stops the simulation, calls `editor.repairAll()`, drops the failure cards and tells the lesson session about each replacement, as `replacePart` does today (SBX-003).

## 5. Algorithms

### 5.1 Autosave (REQ-SAVE-001, 003)
An effect watches the committed document, the inputs and the meter. On a change it schedules one write 300 ms later (a burst of edits writes once); `pagehide` and `visibilitychange → hidden` flush at once. The write is `toSaveFile` → `JSON.stringify` → `setItem(entry)` → update the index. Drag previews never reach the committed document, so they are never saved. A thrown write sets `status` to the error and shows the Toast with **Export**; the open circuit is untouched and the next change tries again. With no `localStorage`, the library runs in memory and the header shows "Not kept on this device" once.

### 5.2 Loading anything (REQ-SAVE-004, 005, 007)
Same path for storage, files and links:
1. Size guard: text over 5 MB is refused before parsing.
2. `JSON.parse` in a `try`; non-objects refused.
3. Depth and size guard: a walk refuses depth over 12 or more than 2,000 parts, 4,000 wires or 64 bends per wire.
4. Detect version: an object with `schemaVersion: 1` and no `format` is version 1; otherwise `format` must match and `version` must be a positive integer. A version above `SAVE_VERSION` is refused ("…made with a newer version…").
5. Run migrations `n → n + 1` up to 2, each pure.
6. Validate with the schema (the shared `schemaKit`).
7. Semantic checks against the catalog: every `defId` known, every pin id belongs to its kind, every board number exists (only board 1), every hole key parses, no two legs or wire ends in one hole, unique ids, labels non-empty. More than one board gives "This circuit uses more boards than this version supports".
8. Return the file, or the first problem as one sentence.

### 5.3 Compact link (REQ-SAVE-008, 009; ADR-015)
Fragment: `#c` + link version (`1`) + `.` + base64url(deflate-raw(body + CRC-32(body))).

Body, byte-oriented so deflate still finds repeats; integers are LEB128 varints, signed ones zigzag:
- Header: name (length + UTF-8), board count and each board's flags (split rails). Holes are numbered across all boards (board 2's holes follow board 1's), so a position costs no board byte while one board exists.
- Parts, in id order: variant code (from `variantCodes.json`); a flags byte (rotation, body side, has body, label kind, has inputs); each pin in the kind's pin order — the first as hole number + 1 (0 = not inserted), later ones as a signed delta from the first; label only when it isn't the one `nextLabel` would rebuild (its number, or the full text); body as a 1/16-hole delta from pin 1; non-default inputs packed in the kind's input order (a bit for a boolean, an index for an enum).
- Wires, in id order: `from` as hole number, `to` as a delta; a byte for color (3 bits), routed (1 bit) and bend count (4 bits, 15 = a varint follows); each bend as a 1/16-hole delta from the previous point.
- Meter: mode, red and black as hole numbers + 1.

Decoding builds a `SaveFileV2` (ids `p1…`, `w1…` in order; labels rebuilt with `nextLabel` unless stored) and sends it through steps 6–7 of §5.2, so a link is checked exactly like a file. Round-trip equality for links compares circuits with ids renumbered in order and bends and bodies rounded (SAVE-009).

**Size estimate** (to be measured, task T5): a two-leg part ≈ 5 bytes, a wire with one bend ≈ 7 bytes, so 100 parts and 100 wires ≈ 1,250 bytes before deflate ≈ 1,700 characters, under the 2,000 limit. If the measured size misses, the fallback is bit-packing instead of bytes (ADR-015).

### 5.4 Variant codes (REQ-SAVE-008)
`save/variantCodes.json` maps code → `defId` and only grows. A unit test fails, naming `npm run variant-codes`, when a catalog variant has no code. To catch a code being changed or reused, every code ever issued is also listed in `save/variantCodes.lock.txt`, and a second test fails if a line there changed or disappeared, or disagrees with the JSON. The script appends new variants in catalog order. Nothing imports a part folder (ADR-006).

### 5.5 Selecting several (REQ-INT-021)
- Shift- or Cmd/Ctrl-click on an item toggles it in the set; a plain click selects only it; a click on empty board clears it (REQ-INT-006).
- Shift-drag that starts on empty board draws a rectangle; in Select mode (touch) a one-finger drag draws a lasso polygon. On release, `itemsInArea` adds: every part whose body rects meet the area or that has a leg end inside it; every wire with **both** ends inside it, whole; every wire with **one** end inside it, as that end only. A rectangle is a four-point polygon.
- In Select mode a tap toggles the item under it (the top one, REQ-LAY-003); two fingers still pan and pinch; **Done** ends the mode and keeps the set.
- Cmd/Ctrl+A selects every part and wire; Escape clears the set (or cancels a paste first).
- Selecting never touches history.

### 5.6 Moving, deleting (REQ-INT-022)
`moveItems(doc, set, dx, dy)`: dx, dy are whole board units (one hole pitch). Every leg end of a selected part, both ends of a selected wire and each selected single end moves by (dx, dy) and must land exactly on a hole (`holeAt` with zero tolerance) that is free or freed by the same move; otherwise the result is an error and nothing moves. Bends of whole wires shift with them; a wire with one end moving keeps its bends if hand-bent, and is re-routed if `routed` (REQ-LAY-007). Bodies (battery, bent LED dome) shift too. One commit.
`deleteItems` removes the selected parts and whole wires; single ends are not deleted (their wire stays). One commit.

### 5.7 Copy, paste, duplicate (REQ-INT-023)
- `copyItems(doc, set, inputs)` → a `Fragment` of the selected parts and whole wires (single ends are left out), shifted so its top-left hole is (0, 0), with their set inputs. Kept in the editor (memory, survives opening another circuit; not the system clipboard).
- `startPaste()` switches to the `pasting` tool. Mouse: the ghost follows the pointer, snapped to holes; a click calls `placePaste`. Touch: the ghost appears at the view's center; a one-finger drag moves it by the finger's movement (not under it, ADR-008); **Place** commits. Escape or **Cancel** leaves paste mode.
- `pasteItems(doc, fragment, offset, reserved)` gives each part a fresh id (`nextId`, skipping damaged ids) and label (`nextLabel` per prefix, in fragment order), copies values, rotation, body side and bends, and refuses if any end lands off a hole or on an occupied one. The ghost shows invalid in that case. Inputs are copied to the new ids. Pasted parts are undamaged (new ids). One commit.
- In a lesson, `pasteItems` is refused with "Not enough parts left for that" when the fragment's parts exceed the allowance, and wires when the lesson has no wire tool (open question 6 of the requirements).
- `cut()` = copy + `deleteItems`. `duplicate()` = paste of the selection without touching the clipboard.

### 5.8 Repair all (REQ-SBX-003)
`replaceParts(doc, ids, reserved)` folds `replacePart` over every damaged part id, collecting old → new ids; the editor commits the final document once. Undo restores the old ids, whose damage is still in the damage map (ADR-010), so they show damaged again; Redo repairs them again.

### 5.9 Sandbox screen (REQ-SBX-001)
`openSandbox()` opens the index's `last` circuit, or creates "Circuit 1". Opening a circuit calls `editor.loadCircuit` (a `resetDocument`, so damage clears and history starts fresh), then `sim.setInputs` and the meter state. The bin's allowance is null and nothing is locked, as Free build is today. A remembered last screen of `'free'` opens the Sandbox.

### 5.10 Share and open (REQ-SAVE-008)
**Share**: build the link; if it is over 2,000 characters, the dialog says "This circuit is too big for a link" with **Export**; otherwise copy it with `navigator.clipboard`, offer `navigator.share` where it exists, and show "Link copied". **Opening**: at start-up, a hash starting `#c` is decoded; a refusal shows the message in a Dialog and opens the lesson list; success asks "Open shared circuit *name*?" and **Open** adds it to the library (" (2)" on a name clash) and opens the Sandbox. Either way `history.replaceState` removes the hash.

## 6. Error handling
| What | What the player sees |
|---|---|
| Storage full or refused on save | Toast "Couldn't save on this device" with **Export**; the circuit stays open and editable (SAVE-003) |
| No localStorage | "Not kept on this device" once; building works (SAVE-003) |
| A stored circuit can't be read | Its row says "Can't open" with Export raw and Delete; the others load (SAVE-003) |
| Index unreadable | Rebuilt from the `bbl.circuit.*` entries, silently |
| File or link malformed / newer / unknown part / too many boards | Dialog with one sentence from §5.2; the open circuit unchanged (SAVE-007) |
| Link too long | Share dialog offers Export (SAVE-008) |
| Link cut off or altered | CRC fails → "This link is incomplete. Ask for it again." |
| Clipboard write refused | The link stays selected in the Share dialog's Text field to copy by hand |
| Group move or paste doesn't fit | Ghost invalid; on drop nothing changes and the status says "Doesn't fit there" |
| Paste exceeds a lesson's allowance | Status "Not enough parts left for that" |

## 7. Test strategy
| REQ ID | Level | Test file | Notes |
|---|---|---|---|
| SBX-001 | unit, E2E | `store/lessonSession.test.ts`, `e2e/sandbox.spec.ts` | all variants in the bin; title; remembered `'free'` |
| SBX-002 | unit, E2E | `ui/controls.test.tsx`, `e2e/sandbox.spec.ts` | toolbar and Settings stay in step |
| SBX-003 | unit, E2E | `circuit/commands.test.ts`, `store/editor.test.ts`, `e2e/sandbox.spec.ts` | one undo; stops a running sim |
| INT-021 | unit, E2E | `circuit/selection.test.ts`, `interact/gestures.test.ts`, `e2e/multiselect.spec.ts` | box (desktop), lasso and tap (mobile-touch) |
| INT-022 | unit, property | `circuit/commands.test.ts` | move never leaves two ends in one hole (fast-check) |
| INT-023 | unit, E2E | `circuit/commands.test.ts`, `e2e/multiselect.spec.ts` | labels, inputs, lesson allowance |
| SAVE-001 | unit, E2E | `store/circuits.test.ts`, `e2e/saves.spec.ts` | reload keeps the circuit; 50 ms budget measured in unit with the 100-part reference |
| SAVE-002 | unit, E2E | `store/circuits.test.ts`, `e2e/saves.spec.ts` | new, rename, duplicate, delete + undo |
| SAVE-003 | unit | `store/circuits.test.ts` | throwing storage, null storage, corrupt entry, corrupt index |
| SAVE-004 | unit | `save/migrate.test.ts` | fixture per migration; newer version refused |
| SAVE-005 | unit | `save/format.test.ts` | board on every position; two boards representable, refused on load |
| SAVE-006 | E2E | `e2e/saves.spec.ts` | export download, import via picker (both projects); drop (desktop) |
| SAVE-007 | unit, property | `save/migrate.test.ts`, `save/fuzz.test.ts` | every refusal case; ≥ 1,000 random and mutated inputs, < 200 ms each |
| SAVE-008 | unit, E2E | `save/link.test.ts`, `e2e/share.spec.ts` | 100-part / 100-wire size; old-version fixture link; CRC; open from URL |
| SAVE-009 | property | `save/roundtrip.test.ts` | ≥ 500 generated circuits: file exact, link up to ids and 1/16 rounding; v1 migration |

The circuit generator (`save/arbitrary.ts`, fast-check) builds valid circuits by placing random catalog variants and wires into free holes, with random rotations, flips, bodies, bends, routed flags, inputs, meter setups and split rails.

## 8. Open questions
1. **Damage toggle vs. "one home per setting".** The approved REQ-SBX-002 puts the damage switch on the toolbar; ui-guidelines §4 says a setting lives only in Settings. **Proposed:** add a named exception to §4 — "Permanent damage also appears as a toggle in the Sandbox toolbar, because players flip it while experimenting; both show the same state." The alternative is to drop the toolbar toggle and keep only Settings, which changes REQ-SBX-002.
2. **Phone placement.** The phone toolbar already holds seven buttons at 375 px. **Proposed:** on phones the Damage switch and Repair all go in the Circuit menu (one tap on the title); REQ-SBX-002 is reworded "on the workbench toolbar (wide) or the Circuit menu (phone)".
3. **Wire ends in an area selection.** The approved REQ-INT-021 says an area selects wires "whose line it touches", but REQ-INT-022 and 023 talk about wires with "one end in the set", which only exists if an area can catch a single end. **Proposed:** an area selects a wire whole when both its ends are inside, and just that end when one is (§5.5), so a lassoed cluster keeps its wires to the rails when moved. REQ-INT-021 reworded to match; delete and copy leave single ends alone (§5.6, §5.7).
4. **Paste by touch.** REQ-INT-023 says "a click or tap drops it"; on touch a tap on the board can't also be the drag that positions the ghost. **Proposed:** the touch ghost starts at the view's center, a drag moves it, and **Place** in the mode banner drops it. REQ-INT-023 reworded.
5. **Where Select lives on phones.** **Proposed:** no new toolbar button; **Select more** in the selection bar and **Select several** in the long-press menu start Select mode (§UI components).

If 1–4 are accepted, the requirement wording changes go in with the design approval and are logged in the requirements changelog.

## 9. ADRs
- **ADR-015 (new): Save file and share link formats** — a separate, board-aware file format converted at the boundary; byte-oriented compact links with an append-only variant-code table; deflate and CRC-32.
- **ADR-012 (affected):** the schema kit moves from `lessons/` to `core/`; lesson schemas unchanged.
- **ADR-004 (affected):** the selection set, clipboard and circuit library stay outside undo history, like the single selection.
- **ADR-010 (affected):** damage still lives beside the document and is never saved (requirements open question 3).
