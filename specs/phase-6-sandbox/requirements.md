# Phase 6 — Sandbox: Requirements

**Status:** Approved 2026-12-16, with open questions 1–9 as proposed.
**Roadmap entry:** [roadmap.md](../roadmap.md#phase-6--sandbox)
**Last updated:** 2026-12-16

## Changelog
| Date | Change | Reason |
|---|---|---|
| 2026-12-16 | Initial draft | Phase 6 start |
| 2026-12-16 | REQ-SAVE-008: share links use a compact link encoding (numbered parts and holes, defaults left out, routed wires re-routed on opening, a check against cut-off links); the "fits in a link" target rises from 20 parts and 25 wires to 100 parts and 100 routed wires. REQ-SAVE-009: in links only, hand bends and free body positions round to 1/16 of a hole, and routed wires must re-route identically. Open question 8 decided. | Product owner: fit larger circuits into a 2,000-character link |
| 2026-12-16 | Approved with open questions 1–9 as proposed: all parts in the Sandbox; automatic saving; damage not saved; files with unknown parts refused; in-app clipboard only; multi-select, copy/paste and Repair all in lessons too; no group rotate; 2,000-character compact links; no "Open in Sandbox" yet. | Product owner |
| 2026-12-16 | REQ-INT-022: the group action bar floats beside the selection on every screen, instead of sitting where the inspector would (and above the toolbar on phones). | Product owner, at the exit review: the card of text buttons looked heavy; chose a floating icon bar |
| 2026-12-16 | REQ-SAVE-008, 009: links store every wire's bends (rounded to 1/16 of a hole) instead of re-routing routed wires on opening; the size target becomes 100 parts and 100 wires with up to one bend each. | Design: a route depends on what was on the board when it was drawn, so re-routing a finished board gives different paths; product owner chose to store all bends |
| 2026-12-16 | REQ-SBX-002: on phones the damage toggle is in the Circuit menu. REQ-INT-021: areas select a wire whole when both ends are inside, one end when one is; Select mode on phones starts from the selection bar or long-press menu. REQ-INT-022: delete leaves single-end wires. REQ-INT-023: touch paste uses **Place**; single-end wires aren't copied. | Phase 6 design open questions 1–5, approved by the product owner |

## Scope
"Free build" becomes the **Sandbox**: every part, no objectives, and circuits that keep themselves. The player can keep many named circuits on the device, export and import them as files, and share most of them as a compact link. Bigger builds get multi-select (including a touch lasso and tap-to-add), copy/paste, Repair all, and the damage switch on the sandbox's own toolbar. The save format is versioned with tested migrations, and records which board every leg and wire end sits on (always board 1 for now), so more boards can be added later without a migration.

## Out of scope
- More than one breadboard, or other board sizes (backlog). The format only makes room for them.
- Cloud saves, accounts, or link shortening: there is no backend (product §6).
- Saving undo history, the selection, or a lesson's in-progress circuit (lessons still discard work on leaving; Phase 5 open question 4).
- Saving permanent damage (open question 3).
- Auto-generated schematic view (backlog).
- Rotating or flipping a multi-selection as a group (open question 7).
- An installable or offline app (backlog).

## Conventions
- **Circuit:** one sandbox build: its document (parts, wires, board), switch and button states, and the multimeter's mode and probe holes.
- **Save file:** the JSON form of a circuit, the same in localStorage, exported files and share links.
- **Selection set:** the parts and wires currently selected; one item is the Phase 3 single selection.
- **Board-aware position:** a hole key plus a board number (always 1 in this phase).
- Every requirement holds at 1280 × 800 by mouse and keyboard and at 375 × 812 by touch (ADR-008), and follows [`ui-guidelines.md`](../ui-guidelines.md). New kinds of UI component (the circuits list, the lasso, the selection action bar) are added to the guidelines before they are built (ADR-011).

## Sandbox

### REQ-SBX-001 — Sandbox replaces Free build
- **Priority:** Must
- **Statement:** The system shall offer a Sandbox, reachable from the lesson list where Free build is today, in which every part in the catalog can be added, in any number, with no objectives.
- **Acceptance criteria:**
  - **Given** a player with no lesson progress, **when** they open the Sandbox, **then** the bin shows every catalog part and none is locked or counted.
  - The workbench title shows the open circuit's name instead of "Free build".
  - Lesson-only controls (objectives, hints, Restart, markers) do not appear.
- **Notes:** The roadmap says "all unlocked parts"; product §4.1 says all parts are available in the sandbox. This draft follows product.md (open question 1).

### REQ-SBX-002 — Damage switch on the toolbar
- **Priority:** Must
- **Statement:** While the Sandbox is open, the system shall show the permanent-damage setting (REQ-FAIL-016) as a toggle on the workbench toolbar (wide screens) or in the Circuit menu (phones), as well as in Settings.
- **Acceptance criteria:**
  - **Given** the Sandbox, **when** the player turns the toolbar switch off, **then** the Settings switch shows off too, and the setting persists as today.
  - The switch states its meaning in words ("Damage on" / "Damage off"), not only by color.
  - Turning it back on behaves as REQ-FAIL-016 already defines.

### REQ-SBX-003 — Repair all
- **Priority:** Must
- **Statement:** When at least one part is damaged, the system shall offer **Repair all**, which replaces every damaged part in one undoable edit.
- **Acceptance criteria:**
  - **Given** three damaged parts, **when** the player chooses Repair all, **then** all three are undamaged, keep their holes and values, and their "What happened?" cards close.
  - One Undo brings all three damaged parts back; Redo repairs them again.
  - If the simulation is running, Repair all stops it first, as Replace does (REQ-FAIL-015).
  - With no damaged parts the control is hidden (or disabled, per the guidelines).
- **Notes:** Repair all also appears in lessons wherever Replace does (open question 6).

## Multi-select and copy/paste

### REQ-INT-021 — Select several items
- **Priority:** Must
- **Statement:** The system shall let the player select several parts and wires at once, by mouse, keyboard and touch.
- **Acceptance criteria:**
  - **Mouse:** Shift-click (or Cmd/Ctrl-click) adds or removes a part or wire; Shift-dragging on empty board draws a rectangle.
  - **Areas** (rectangle or lasso) select every part whose body they meet or that has a leg end inside them; a wire with both ends inside is selected whole, and a wire with one end inside has just that end selected (it stretches when the set moves, REQ-INT-022).
  - **Keyboard:** Cmd/Ctrl+A selects everything on the board; Escape clears the selection.
  - **Touch:** Select mode, started from **Select more** in the selection bar or **Select several** in the long-press menu (wide screens also have a **Select** tool); while it is on, a one-finger drag draws a lasso and taps add or remove items; two-finger pan and pinch still work. Turning Select off keeps the selection.
  - The selection set is drawn with the focus treatment from REQ-LAY-002 on every item, and a count ("3 selected") is shown.
  - Plain click or tap on one item still selects just that item; on empty board it clears the selection (REQ-INT-006 unchanged).
  - Selecting is not an undoable edit.

### REQ-INT-022 — Act on the selection
- **Priority:** Must
- **Statement:** While two or more items are selected, the system shall move and delete them together, each as one undoable edit.
- **Acceptance criteria:**
  - Dragging any selected item moves the whole set by the same whole number of holes; the drop is refused (nothing moves) if any leg or wire end would land off the board or in an occupied hole outside the set.
  - Wires with both ends in the set move with it, keeping their bends; a wire with one end in the set is stretched (its other end stays), and a routed wire is re-routed (REQ-LAY-007).
  - Delete, Backspace, the context menu and the selection action bar delete the selected parts and whole wires; a wire with only one end selected stays.
  - The action bar (Copy, Cut, Duplicate, Delete) floats beside the selection on every screen, never covering it, and follows it when the view moves.

### REQ-INT-023 — Copy, cut, paste and duplicate
- **Priority:** Must
- **Statement:** The system shall copy the selection set and paste it as new parts and wires that the player then places, by mouse, keyboard and touch.
- **Acceptance criteria:**
  - Cmd/Ctrl+C, X, V and D, the context menu and the action bar offer Copy, Cut, Paste and Duplicate.
  - Pasting shows the copied items as a ghost, snapping by whole holes. With a mouse it follows the pointer and a click drops it; by touch it starts in the middle of the view, a drag moves it, and **Place** in the mode banner drops it. It drops only where every leg and wire end is free, and the ghost shows invalid where it isn't. Escape or **Cancel** cancels.
  - Pasted parts get new ids and labels (the next free R*, LED*, …), keep their values, rotation, body side and switch states, and are undamaged.
  - Wires with only one end selected are not copied.
  - Paste is one undoable edit. Cut is a copy plus one undoable delete.
  - The clipboard is kept in memory for the session and survives switching circuits (so parts can be copied between circuits). It does not use the system clipboard (open question 5).

## Saving circuits

### REQ-SAVE-001 — Circuits keep themselves
- **Priority:** Must
- **Statement:** While a sandbox circuit is open, the system shall save it to the device after every committed edit and every switch change, without the player asking.
- **Acceptance criteria:**
  - **Given** a circuit with parts and wires, **when** the page is reloaded, **then** the same circuit opens with the same parts, wires, bends, switch states and meter setup.
  - Saving happens within 1 s of the edit and never blocks input (measured: no main-thread task over 50 ms from a save of the 100-part reference circuit).
  - Drag previews and the simulation's live state are not saved.
- **Notes:** Replaces the in-memory Free build stash. Open question 2 asks whether the player should press Save instead.

### REQ-SAVE-002 — My circuits
- **Priority:** Must
- **Statement:** The system shall keep a list of the player's circuits, from which they can create, open, rename, duplicate and delete them.
- **Acceptance criteria:**
  - Each entry shows its name, when it was last changed, and how many parts it has.
  - **New** creates an empty circuit named "Circuit 1", "Circuit 2", … and opens it.
  - Names are 1–60 characters, trimmed; duplicate names are allowed.
  - Delete asks for confirmation and names the circuit; the list offers Undo for 10 s afterwards.
  - Opening the Sandbox opens the last circuit used, or a new one if there is none.
  - Works by touch at 375 × 812 (the list is a full-height sheet on phones).

### REQ-SAVE-003 — Storage problems never lose work silently
- **Priority:** Must
- **Statement:** If the device refuses a save (storage full, blocked or unavailable), then the system shall keep the circuit open and editable, tell the player in words, and offer to export it.
- **Acceptance criteria:**
  - A test storage that throws on write leaves the app running, shows the message, and the circuit is unchanged.
  - A stored entry that can't be read appears in the list as "Can't open" with Export raw and Delete, and does not stop other circuits loading.
  - Storage without localStorage (private modes) still allows building, with a note that circuits won't be kept.

### REQ-SAVE-004 — Versioned format with migrations
- **Priority:** Must
- **Statement:** The system shall write every save file with a format version, and shall load any earlier version by running it through an ordered chain of migrations to the current one.
- **Acceptance criteria:**
  - Each migration is a pure function from version n to n + 1, with a fixture file of version n and its expected result, tested.
  - Today's in-memory document (`schemaVersion: 1`) is version 1; this phase's format is version 2.
  - A file from a newer version is refused with "This circuit was made with a newer version of Breadboard Lab", not partly loaded.
  - Lesson files keep loading unchanged (they are migrated on load or stay a separate format; design decides).

### REQ-SAVE-005 — Board-aware positions
- **Priority:** Must
- **Statement:** The save format shall record, for every leg end, wire end, meter probe and body position, which board it is on.
- **Acceptance criteria:**
  - Every such position in a version-2 file carries a board number; the board list in the file has exactly one board, number 1, with its spec (split rails).
  - A file naming a board that does not exist is refused as malformed (REQ-SAVE-007).
  - A unit test shows that a file with two boards is *representable* in the format's schema (so adding boards later needs no migration), even though this phase refuses to load it with "This circuit uses more boards than this version supports".

### REQ-SAVE-006 — Export and import files
- **Priority:** Must
- **Statement:** The system shall export a circuit as a `.json` file and import such a file as a new circuit, on desktop and phone.
- **Acceptance criteria:**
  - Export downloads (or shares, where the phone offers a share sheet) `<name>.breadboard.json`, which is a version-2 save file.
  - Import uses a file picker; on desktop, dropping a file on the workbench also imports it.
  - An imported circuit is added to My circuits under its own name (with " (2)" if the name is taken) and opened; it never overwrites an existing circuit.
  - Import of a file exported by this phase round-trips exactly (REQ-SAVE-009).

### REQ-SAVE-007 — Malformed input never crashes
- **Priority:** Must
- **Statement:** If a file, link or stored entry is malformed, then the system shall refuse it with a plain message and leave the open circuit unchanged.
- **Acceptance criteria:**
  - Refused cases, each with a test: not JSON; not an object; missing or wrong format marker; unknown or newer version; wrong types; unknown part kind or variant; unknown pin; invalid hole key or board; two legs or wire ends in one hole where that isn't allowed; ids that collide; more than 5 MB; deeply nested or huge arrays.
  - A fuzz test (at least 1,000 random and mutated files) never throws out of the loader, never hangs (each load < 200 ms), and every result is either a valid circuit or a refusal.
  - The message says what went wrong in one sentence (e.g. "This file isn't a Breadboard Lab circuit", "It uses a part this version doesn't have: *xyz*").
- **Notes:** Open question 4 asks whether unknown parts should instead be dropped with a warning.

### REQ-SAVE-008 — Share a circuit as a compact link
- **Priority:** Must
- **Statement:** When the player chooses Share, the system shall encode the circuit in a compact link format that opens it in anyone's copy of the app, if the link is short enough; otherwise it shall offer export instead.
- **Acceptance criteria:**
  - The circuit travels in the URL fragment (after `#`), so it is never sent to a server.
  - The fragment uses a **compact link encoding**, not the save file's JSON:
    - part variants are numbered from a fixed table that only ever grows (a number is never reused or reassigned);
    - holes are numbered by board and position, not written as hole keys;
    - labels, ids and values equal to the default are left out and rebuilt on opening;
    - every wire carries its ends, its "routed" flag and its bend points, rounded to 1/16 of a hole (wires are never re-routed on opening, so the link doesn't depend on how the router works);
    - the result is packed into bytes and written in URL-safe characters, with its own version number and a check that catches cut-off or altered links.
  - Links up to 2,000 characters are allowed (open question 8); above that, Share says the circuit is too big for a link and offers Export.
  - A circuit with 100 parts and 100 wires, each wire with at most one bend, fits in a link (measured in a test, with the measured part count reported at the exit review).
  - A link made by an older link version still opens (its decoder is kept and tested with a fixture link), and a link from a newer version is refused as in REQ-SAVE-004.
  - Share copies the link (and opens the phone's share sheet where available) and confirms in words.
  - Opening a link shows "Open shared circuit *name*?"; yes adds it to My circuits as a new circuit and opens it; the fragment is then removed from the address bar. A malformed link is refused as in REQ-SAVE-007.

### REQ-SAVE-009 — Round-trips are exact
- **Priority:** Must
- **Statement:** Save then load, export then import, and share then open shall each give back exactly the circuit that went in.
- **Acceptance criteria:**
  - A property test over generated circuits (at least 500; up to 60 parts and 80 wires, every part kind, rotations, flipped and bent parts, bend points, routed flags, switch states, meter setups, split rails) finds no difference after save → load.
  - The same property holds for share link → open, for every generated circuit whose link fits, with one allowed difference: bend points and free body positions come back rounded to the nearest 1/16 of a hole, and every wire keeps its "routed" flag.
  - Migrating a version-1 document and saving it gives a version-2 file that loads to the same circuit.
  - Bend points survive save → load and export → import with full precision.

## Open questions
1. **Which parts in the Sandbox?** The roadmap says "all unlocked parts" (unlocked by lessons); product §4.1 says all parts. **Decided:** all parts — the sandbox is for hobbyists too, and locking would push them through lessons first. Roadmap wording fixed to match.
2. **Save automatically, or press Save?** **Decided:** automatic (REQ-SAVE-001), like a notes app; there's no unsaved state to lose and no "Leave?" prompt. Undo covers mistakes.
3. **Save damage?** Phase 4 left this to Phase 6. **Decided:** no — a loaded or shared circuit starts with every part whole. Simpler format; a burnt LED isn't something people share on purpose.
4. **Unknown parts in a file:** refuse the whole file, or load the rest and list what was dropped? **Decided:** refuse. Until parts are removed from the catalog (none are planned), an unknown part only comes from a newer version or a hand-edited file.
5. **System clipboard:** should Copy also put the circuit on the system clipboard, so it can be pasted between browser tabs or into a chat? **Decided:** not now — in-app clipboard only. Share links cover passing circuits around. Backlog item.
6. **Multi-select, copy/paste and Repair all in lessons:** **Decided:** yes, wherever editing is allowed; Paste respects the lesson's bin allowance and locked parts (a paste that would exceed it is refused with a message).
7. **Rotate or flip a selection as a group:** **Decided:** not in this phase (backlog). Single-item rotate and flip are unchanged.
8. **Link length limit:** 2,000 characters keeps links safe in chat apps, email and older browsers; modern browsers accept far more. **Decided:** 2,000, with the compact link encoding (REQ-SAVE-008), so a build of about 100 parts and 100 wires with up to one bend each fits; the measured count is shown at the exit review.
9. **Lesson → Sandbox:** offer "Open in Sandbox" on a lesson's circuit? **Decided:** not in this phase (backlog); easy to add on top of saves.

## Traceability

| REQ ID | Priority | Design section | Tasks | Tests | Status |
|---|---|---|---|---|---|
| REQ-SBX-001 | Must | §5.9 | T6, T12, T14 | store/circuits, lessonSession; e2e sandbox, lessons | Done |
| REQ-SBX-002 | Must | §UI components | T12, T14 | ui/controls; e2e sandbox | Done |
| REQ-SBX-003 | Must | §5.8 | T10, T12, T14 | circuit/selection, store/simBridge, ui/controls; e2e sandbox | Done |
| REQ-INT-021 | Must | §5.5 | T7, T11, T12, T14 | circuit/selection, interact/editGestures, store/multiselect; e2e multiselect, edit | Done |
| REQ-INT-022 | Must | §5.6 | T8, T11, T14 | circuit/selection, store/multiselect; e2e multiselect | Done |
| REQ-INT-023 | Must | §5.7 | T9, T11, T12, T14 | circuit/selection, store/multiselect, interact/editGestures; e2e multiselect, edit | Done |
| REQ-SAVE-001 | Must | §5.1 | T2, T6, T14 | save/format, store/circuits; e2e saves | Done |
| REQ-SAVE-002 | Must | §UI components | T6, T13, T14 | store/circuits, ui/circuits; e2e saves | Done |
| REQ-SAVE-003 | Must | §6 | T6, T13 | store/circuits, ui/circuits | Done |
| REQ-SAVE-004 | Must | §3, §5.2 | T2, T3 | save/format, save/migrate | Done |
| REQ-SAVE-005 | Must | §3 | T2, T3 | save/format, save/migrate | Done |
| REQ-SAVE-006 | Must | §5.10 | T6, T13, T14 | store/circuits; e2e saves | Done |
| REQ-SAVE-007 | Must | §5.2 | T3, T4, T14 | save/migrate, save/fuzz, save/link; e2e saves | Done |
| REQ-SAVE-008 | Must | §5.3, §5.4, §5.10 | T1, T5, T13, T14 | save/link, save/variantCodes, store/shareLink; e2e share | Done |
| REQ-SAVE-009 | Must | §5.3 | T2, T4, T5 | save/format, save/roundtrip, save/link | Done |
