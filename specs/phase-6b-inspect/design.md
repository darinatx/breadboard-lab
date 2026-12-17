# Phase 6b — Inspect a selection: Design

**Status:** Approved 2026-12-16, with open questions 1–4 as proposed.
**Requirements:** [requirements.md](requirements.md)
**Last updated:** 2026-12-16

## Changelog
| Date | Change | Reason |
|---|---|---|
| 2026-12-16 | Initial draft | Requirements approved 2026-12-16 |
| 2026-12-16 | Approved with open questions 1–4 as proposed: shown automatically on wide screens; board order while stopped; any group gets the view (REQ-INS-012 reworded); 360 px panel for a group. UI guideline additions approved. | Product owner |
| 2026-12-16 | §5.4: a row's part also gets the Board marker part outline, through a `pointed` signal in `store/groupInspect.ts` and `LessonMarkers` in `BoardSvg`. | Product owner, Phase 6b exit demo (REQ-INS-016 updated) |

## 1. Overview
The editor already keeps a group selection (`editor.group`, a `SelectionSet`) beside the single `selection`. Today the inspector reads only `selection`, so a group gets the floating Selection toolbar and no inspector. This phase adds a **group view** of the inspector, built from one pure function: `groupRows(…)` turns the document, catalog, selection set, latest snapshot and damage into one plain row per part (formatted strings, load, heat, status). A small store slice, `store/groupInspect.ts`, holds the chosen sort order, the throttled row order and the **way back** to a group after opening one of its parts. `GroupInspector.tsx` draws the rows as a table on wide screens and a list on phones (the new **Reading table** component). The single-part and wire cards are unchanged except for a **Back to N selected** button when they were opened from a group. Nothing changes in the simulation, the document, saves or undo.

## 2. Affected modules
| Module | Change | REQ IDs |
|---|---|---|
| `ui/groupRows.ts` (new, pure) | `GroupRow` type; `groupRows(input)`; `loadOf(ratings, values)`; `byBoardOrder` (labels compared naturally); `sortRows(rows, order)`; `reorder(prev, rows, order, now)`; `countText(set)` | INS-012, 013, 014, 017 |
| `ui/inspectorValues.ts` | `acrossOf(def, reading)`: the voltage across a two-pin part, now shared by the card and the table | INS-013 |
| `store/groupInspect.ts` (new) | Signals `order` (`'board' \| 'load'`), `rowIds` (throttled order) and `returnTo` (`SelectionSet \| null`); `openItem(item)`, `back()`; an effect that drops `returnTo` when the selection becomes anything else | INS-014, 015 |
| `store/editor.ts` | Exposes `selectSet(set)` (today's internal `setSelected`), so the way back can restore a whole set | INS-015 |
| `store/appStore.ts` | Creates the slice; `inspectGroup()` opens the inspector sheet on phones | INS-012, 015 |
| `ui/GroupInspector.tsx` (new) | Heading with count and sort control; table (wide) or list (phone); wire summary line or wire list; "Simulation stopped" note; row hover and press-and-hold set `editor.hoverItem` | INS-012…018 |
| `ui/Inspector.tsx` | Routes a group to `GroupInspector`; part and wire cards show **Back to N selected** when `returnTo` is set; uses `acrossOf` | INS-012, 015 |
| `ui/App.tsx` | The inspector panel shows for a group as well as a single item; its side is chosen from the group's screen box (`groupBoardBox`, as the toolbar does); the panel gets `side--group` (360 px) for the table | INS-012 |
| `ui/controls.tsx` | Selection toolbar: **Inspect** first on touch | INS-012 |
| `ui/app.css` | `.side--group` width; reading table and list styles, tokens only | INS-012 |
| `ui-guidelines.md` | **Reading table** component; Selection toolbar gains **Inspect** on touch (proposed, see §8) | all |

No changes to `src/sim/`, `src/circuit/`, `src/save/`, `src/render/` or any part folder, and the editor only exposes a method it already has. `src/render/BoardSvg.tsx` already lifts `editor.hoverItem` when nothing single is selected, which is exactly the group case (REQ-INS-016).

## UI components used
- **Panel** (wide) / **Sheet** (phone) — the existing inspector containers. On wide screens the panel is 360 px while it shows a group (260 px for a single item), and it moves to the side away from the group as it does today for one item. It never overlaps the Selection toolbar: the toolbar sits above or below the group, the panel beside it.
- **Reading table** (new) — heading, sort control, rows; table on wide screens, list on phones. See the guidelines row.
- **Segmented control** — **Board order** / **Nearest limit** in the heading.
- **Status text** — "Simulation stopped" once under the heading; a row's "Not plugged in", "Not part of a complete circuit" or damage (`--danger`).
- **Button** (ghost) — **Back to 5 selected** at the top of a part or wire card, with a back chevron Icon.
- **Selection toolbar** (changed) — **Inspect** first, touch only.
- **Row (label / value)** — the wire summary line ("4 wires").
- **List row** — a wire in a wires-only selection: color swatch, "Wire", "c12 → + rail, row 7".

## 3. Data models / types
```ts
// ui/groupRows.ts
export type SortOrder = 'board' | 'load';

export interface Load {
  key: 'current' | 'power' | 'reverse';
  fraction: number;            // 0.74 for 14.85 mA of 20 mA
  level: 'ok' | 'warn' | 'over';
  max: string;                 // "20 mA", from limitRows
}

export interface GroupRow {
  id: PartId;
  label: string;               // "LED1"
  name: string;                // variant name, "Red LED"
  /** Live values, or null when stopped, waiting, idle or damaged. */
  live: { current: string; power: string; load: Load | null } | null;
  heat: number | null;         // heatShown(): null for no bar
  status: string | null;       // "Not plugged in", "Burned out", … (same words as the card)
  damaged: boolean;
}

export interface GroupView {
  heading: string;             // "3 parts, 4 wires selected"
  rows: GroupRow[];            // board order
  wireLine: string | null;     // "4 wires, 1 wire end" when there are parts too
  wires: { id: WireId; color: WireColor; ends: string }[]; // only when there are no parts
  stopped: boolean;
}

// store/groupInspect.ts
export interface GroupInspect {
  order: Signal<SortOrder>;
  /** Row ids in display order; re-sorted by load at most once a second. */
  rowIds: ReadonlySignal<readonly PartId[]>;
  /** The group a card was opened from (REQ-INS-015). */
  returnTo: ReadonlySignal<SelectionSet | null>;
  openItem(item: ItemRef): void;
  back(): void;
}
```
None of this is saved or part of undo history (ADR-004, as for the selection set).

## 4. Interfaces
- `groupRows(input: { doc; catalog; set: SelectionSet; running: boolean; snapshot: SimSnapshot | null; damage: Record<PartId, Damage> }): GroupView` — pure, no signals.
- `reorder(prev: { ids: PartId[]; at: number }, rows: GroupRow[], order: SortOrder, now: number): { ids: PartId[]; at: number }` — pure; the slice calls it with `performance.now()`, tests with fixed times.
- `createGroupInspect(editor, now = () => performance.now()): GroupInspect`.
- `AppStore.inspectGroup()` — opens the inspector sheet on phones; no-op on wide screens.

## 5. Algorithms

### 5.1 Rows (REQ-INS-012, 013)
For each part id in the set, in board order: look up the variant, ratings, reading and damage exactly as `PartInspector` does today, so a row and the card never disagree. The status precedence is the card's: damage, then "Simulation stopped" (shown once for the table, not per row), "Waiting for the simulation…", "Not plugged in", "Not part of a complete circuit". When a part is live, current is `si(shownValue(def, reading.current), 'A', SHORT)`, power `si(reading.power, 'W', SHORT)`, and `heat = heatShown(…)` (a cooling part keeps its bar even when idle).

**Load** is the `limitRows(ratings, { current, power, across: acrossOf(def, reading) })` row with the largest `fraction`; ties go in the order current, power, reverse. With no rows (no future unrated part), load is null and the cell shows "—". The level thresholds are `limitRows`'s own (warn from 0.8, over above 1), so the table's colors match the card's tiles.

**Board order** compares labels by prefix, then number as a number (`LED2` before `LED10`), then id, so the order is stable.

### 5.2 Sorting (REQ-INS-014)
`order` starts as `'board'` and lives in memory only (it resets on reload). When `order` is `'load'`, rows are sorted by load fraction, highest first; rows with no live load (stopped, idle, damaged, unrated) come after them in board order. To keep rows still while they're being read, `reorder` returns the previous order unchanged unless at least 1,000 ms have passed since the last sort, the order was just changed, or the set's members changed (added ids go at the end until the next sort, removed ones disappear at once). While stopped, nothing has a load, so the table is in board order and **Nearest limit** is disabled; the player's choice is kept and applies again on Run (§8, question 2).

### 5.3 Opening a part and coming back (REQ-INS-015)
`openItem(item)` stores the current set in `returnTo`, then `editor.select(item)`. A card shows **Back to N selected** while `returnTo` is set and the selection is still that one item. `back()` calls `editor.selectSet(returnTo)` (whole wires and single ends included) and clears it. An effect clears `returnTo` as soon as the selection becomes anything other than the opened item or the restored set, so Escape, a board click or a new area selection all drop the way back. These are selection changes, never history entries.

### 5.4 Pointing at a row (REQ-INS-016)
A row's `pointerenter` and keyboard `focus` set `editor.hoverItem` to its part; `pointerleave`, `blur` and the group view unmounting clear it (only if it still names that part, so the board's own hover isn't stomped). With a group selected, `editor.selection` is null, so `BoardSvg`'s focus already falls back to `hoverItem`: the part draws on top and its neighbors fade. Because that changes nothing visible when nothing overlaps the part, the slice also keeps `pointed` (the row's part id, set and cleared with `hoverItem` by the row actions only), and `BoardSvg` draws the Board marker part outline around it, reusing `LessonMarkers` (measured as drawn, `pointer-events: none`, `aria-hidden`) in a `row-pointer` group. On touch, a press held 300 ms sets it until the finger lifts and then does not open the part; a shorter tap opens it (§5.3).

### 5.5 Wires (REQ-INS-017)
`countText` builds the heading: parts, wires and wire ends, plural-aware, joined with commas ("3 parts, 4 wires selected", "2 wires, 1 wire end selected"). With parts present, the wires appear only as one line under the rows. With no parts, each whole wire is a List row (color swatch, "Wire", ends named by `holeName`); choosing one goes through `openItem` like a part. Single wire ends are counted but not listed (there's nothing to open).

The group view shows for any group, so one part plus wires gets a one-row table. That is wider than REQ-INS-012's "two or more parts"; see §8, question 3.

### 5.6 Keeping it quick (REQ-INS-018)
`groupRows` is a `computed` over the snapshot, document, set and damage. Each row renders through a memoized `GroupRowView` whose props are the row's strings and numbers, so a snapshot that changes only some parts re-renders only those rows. No row virtualization: 100 two-line rows are a few hundred DOM nodes, and the threshold test (§7) will show whether that holds; virtualization is the fallback if it doesn't.

### 5.7 Where it shows
- **Wide screens:** the inspector panel shows whenever `selection` or `group` is set (today: `selection` only). For a group, `inspectorSide` gets the group's screen box (`groupBoardBox` → `toScreen`, already used by the Selection toolbar). The panel's × clears the selection, as it does for one item (§8, question 1).
- **Phones:** the inspector sheet is opened by **Inspect** on the Selection toolbar (touch), as one item is opened by **Inspect** on the Selection bar. If the sheet is already open when a group forms, it switches to the group view.
- **Lessons:** no special case. The group view appears wherever multi-select does; locked parts are listed and can be opened like any other.

## 6. Error handling
- A part in the set that has left the document (deleted mid-update) or whose variant is unknown is skipped, as `PartInspector` returns null today; the editor already prunes removed ids from the group.
- A snapshot without a reading for a part shows "Waiting for the simulation…" for that row, as the card does.
- `back()` with a `returnTo` whose items have since gone restores only those that remain; with none left it clears the selection.

## 7. Test strategy
| REQ ID | Level | Test file | Notes |
|---|---|---|---|
| INS-012 | unit, E2E | `ui/groupRows.test.ts`, `ui/GroupInspector.test.tsx`, `e2e/group-inspector.spec.ts` | count heading, board order (LED2 before LED10), table semantics (wide) and list (phone) |
| INS-013 | unit, E2E | `ui/groupRows.test.ts`, `e2e/group-inspector.spec.ts` | 9 V → 470 Ω → LED: LED1 and R1 currents within 2% of 14.85 mA, LED1 load 74% of 20 mA; damaged, idle, cooling and stopped rows; same status words as the card |
| INS-014 | unit, property, E2E | `ui/groupRows.test.ts`, `e2e/group-inspector.spec.ts` | an overloaded part sorts first over generated selections (fast-check); `reorder` holds for 999 ms and re-sorts at 1,000; set changes; stopped disables Nearest limit |
| INS-015 | unit, E2E | `store/groupInspect.test.ts`, `e2e/group-inspector.spec.ts` | open → back restores the exact set incl. wire ends; Escape and board clicks drop it; by mouse, keyboard (Enter, arrows) and touch |
| INS-016 | unit, E2E | `ui/GroupInspector.test.tsx`, `e2e/group-inspector.spec.ts` | hover and focus set `hoverItem`; leave clears it; press-and-hold on mobile-touch doesn't open the part |
| INS-017 | unit, E2E | `ui/groupRows.test.ts`, `e2e/group-inspector.spec.ts` | heading forms; wire line; wires-only list with `holeName` ends; opening a wire and coming back |
| INS-018 | unit (benchmark) | `ui/GroupInspector.bench.test.tsx` | 100 parts, 50 snapshots: median update < 8 ms, desktop project only (skipped when `CI` is set, like the timing tests in `circuit/route.test.ts`) |

Every E2E spec runs in the desktop and mobile-touch projects (ADR-008). The exit review shows the group view of a 20-part selection at 1280 × 800 and 375 × 812 against the guidelines' checklist.

## 8. Open questions
1. **Show the group view automatically on wide screens?** At the Phase 6 exit review you replaced the group's card of text buttons with the floating toolbar because it looked heavy. That card held actions, not readings, but a panel appearing for every group (even just to copy it) could feel the same. **Proposed:** show it automatically, as for one item, because the table is the point of selecting several parts while running; the × closes it by clearing the selection, as today. The alternative is on demand only: **Inspect** on the toolbar on every screen, and the panel stays closed until pressed.
2. **Sorting while stopped.** Nothing has a load when stopped. **Proposed:** board order, **Nearest limit** disabled, and the chosen order comes back on Run. REQ-INS-014's "the chosen order stays while the selection changes" still holds.
3. **One part plus wires.** REQ-INS-012 starts at two parts, so one part with three wires would show nothing. **Proposed:** the group view shows for any group (two or more items, or any wire end): one part plus wires is a one-row table with the wire line. REQ-INS-012's statement is reworded to "When the selection set holds two or more items, or any wire end, … one row per selected part".
4. **A wider panel.** Five columns don't fit the 260 px inspector. **Proposed:** 360 px while showing a group, back to 260 px for one item; the guidelines row records it.

If 3 is accepted, the REQ-INS-012 rewording goes in with the design approval and is logged in the requirements changelog.

## 9. ADRs
None. This is a new view over existing state; no architectural choice changes. ADR-004 is unaffected: the sort order and the way back stay outside undo history, like the selection set.
