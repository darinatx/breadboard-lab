# Breadboard Lab — UI guidelines

**Status:** Approved 2026-12-15
**Applies to:** everything under `src/ui/` and `src/render/` that isn't a part's own drawing. Part visuals (`src/parts/*/visual.tsx`) and the breadboard's own colors keep their realistic palette.
**Decision record:** [ADR-011](decisions/ADR-011-ui-tokens-and-components.md)

## Changelog
| Date | Change | Reason |
|---|---|---|
| 2026-12-15 | Initial draft, from the UI audit in [phase-4b-ui](phase-4b-ui/requirements.md) | Product owner: "some of the UI looks awful" |
| 2026-12-15 | Approved as proposed. | Product owner |
| 2026-12-15 | Added `--shadow-up` and `--scrim` tokens, and the Icon and Status pill components. | Needed while building Phase 4b |
| 2026-12-15 | Status pill: stacks with the mode banner in the board's top-left corner instead of overlapping it. | Phase 5 exit-review demo: pressing Run in wire mode put "Running" on top of the wire-mode banner |
| 2026-12-15 | Status pill and mode banner: in a narrow board area they move below the zoom buttons at full width. | Phase 5 exit-review demo: with the parts bin open in an 800 px window, the placing banner was squeezed to about 60 px, one word per line |
| 2026-12-15 | Hole readout: full width in a narrow board area when no multimeter card is showing. | Phase 5 exit-review demo: with the bin open, the readout wrapped onto four lines |
| 2026-12-15 | Added the Bin row component: one line, the name never cut off; the icon shows the chosen value, so the value menu has no swatch. | Phase 5 exit-review demo: in lesson 1.8 at 800 px, the resistor's name showed as "Re…" beside its value menu |
| 2026-12-15 | Step card: no separate Run reminder; the step text says it. | Phase 5 exit-review demo: lesson 1.2 asked for Run twice |
| 2026-12-15 | Board marker outlines fit the part as drawn, not just its pins. | Phase 5 exit-review demo: lesson 1.2's battery outline missed the battery and half the LED was outside its outline |
| 2026-12-15 | Header tool buttons keep their labels at every width (under the icon from 600 to 1099 px); a step card's Next stays in view. | Phase 5 exit-review demo: at 825 px the toolbar showed icons only while steps said "press **Wire**", and Next was below the panel's edge |
| 2026-12-15 | Added Step card, Board marker and Board figure. | Phase 5 design amendment 1 (approved) |
| 2026-12-15 | Added Dialog, List row, Checklist row, Star rating, Hint stack, Lesson strip and Setting row with action. | Phase 5 design (approved) |
| 2026-12-16 | Added the Meter card component: bottom-right, moving to the top-right rather than cover a marked hole. | Phase 5 exit-review demo: in lesson 2.1 at 800 px, the meter card covered both marked rail holes of the step that says "at the marked holes" |
| 2026-12-16 | Text: holes are named as the player sees them; rail holes as "+ rail, row 7", never internal keys. | Phase 5 exit-review demo: in lesson 2.1 the probe chips read "bottom+:5" and "bottom-:5", and the wire inspector "bottom-:9": internal keys a beginner can't read |
| 2026-12-16 | Bin row: the battery icon shows the chosen battery's voltage. | Phase 5 exit-review demo: in lesson 2.4 the bin's battery icon said "9V" beside "AA×4 · 6 V", while the intro said "4 × AA pack" |
| 2026-12-16 | Meter card: always fits inside the board area. | Phase 5 exit-review demo: in lesson 3.1 at 800 px with the bin open, the 300 px card ran 45 px under the bin, hiding its title, Off and half the red probe dock |
| 2026-12-16 | Meter card: probe chip text on one line; the chips stack when they don't fit side by side. | Phase 5 exit-review demo: in the narrowed card in lesson 3.1, "+ rail, row 5" wrapped onto two centred lines |
| 2026-12-16 | Mode banner entry (a second action, e.g. Tidy; short status text); Menu's Here section; Faded state with `--fade`. | Phase 5b design (REQ-LAY-002, 003, 008) |
| 2026-12-16 | **Board handle** row: wire end and bend handles, and an LED's dome bend handle. | Phase 5b design (REQ-LAY-006) |
| 2026-12-16 | Board handle: a body's handle is a **move grip** (light disc, four-way arrow), not a yellow dot like leg and wire ends. | Exit-review demo: the dot didn't read as "hold here to move the LED" |
| 2026-12-16 | Phase 6 design (approved 2026-12-16): Text field, Toast, Selection bar and Selection area components; a one-home-per-setting exception for Permanent damage in the Sandbox. | Phase 6 design (REQ-SBX-002, REQ-INT-021…023, REQ-SAVE-002, 008) |
| 2026-12-16 | Added Selection toolbar; the Selection bar no longer shows a group. | Phase 6 exit review: product owner chose a floating icon bar over the card of text buttons |
| 2026-12-16 | Header groups gain Select, Damage (Sandbox), Repair all and Paste; labels go under the icon up to 1439 px instead of 1099 px. Below 1100 px the Sandbox moves Damage and Repair all into the Circuit menu and drops the header Paste (Cmd/Ctrl+V and the item menu still paste). The selection bar also shows **Paste** with the copied count when nothing is selected. | Phase 6 implementation: at 1280 px the wider header ran past Help and Settings; phones had no other place to paste |
| 2026-12-16 | Phase 6b design (approved 2026-12-16): Reading table component; the Selection toolbar gains **Inspect** on touch. | Phase 6b design (REQ-INS-012…018) |
| 2026-12-16 | Reading table: pointing at a row outlines its part on the board (Board marker part outline). | Phase 6b exit demo: the focus treatment alone was invisible when nothing overlapped the part |

These rules exist so every screen looks like part of one app. A UI change that breaks a rule needs this file changed first, with a changelog row, just like a spec.

## 1. Principles

1. **The board comes first.** Panels, cards and menus stay small, sit at the edges and never cover the part they describe.
2. **The same thing looks the same everywhere.** A switch, a reading, a section heading or a close button has one look in every panel, on every screen size.
3. **Color means something.** Amber is for "selected / on / the main action". Green, amber and red are for ok / warning / danger. Nothing else is colored.
4. **One main action per surface.** At most one filled (primary) button in a panel, card or sheet.
5. **Quiet by default.** Muted labels, plain values, no boxes around things that aren't controls, no bullet lists.
6. **Touch, keyboard and trackpad are equal.** Every control is reachable and usable by each (ADR-008).

## 2. Tokens

All sizes and colors come from the custom properties in `:root` of `src/ui/app.css`. No other values are allowed in UI CSS. `npm run check` enforces this (§9).

**Spacing:** `--space-1` 4 px · `--space-2` 8 px · `--space-3` 12 px · `--space-4` 16 px · `--space-5` 24 px · `--space-6` 32 px.

**Type:** one family (system UI), two weights (400 and 600).

| Token | Size | Use |
|---|---|---|
| `--text-xs` | 12 px | captions, tile labels, hints |
| `--text-sm` | 13 px | secondary text, menu shortcuts |
| `--text-md` | 14 px | body, buttons, rows (default) |
| `--text-lg` | 16 px | panel titles, part label |
| `--text-xl` | 20 px | the meter display and large readings only |

**Radius:** `--radius-sm` 6 px (tiles, chips, keycaps) · `--radius-md` 10 px (buttons, inputs, menus) · `--radius-lg` 14 px (panels, sheets, cards).

**Color roles:**

| Token | Use |
|---|---|
| `--bg` | app background |
| `--surface-1` | panels, sheets, cards, toolbar |
| `--surface-2` | tiles, inputs, hovered rows (one step lighter) |
| `--line` | borders and dividers (1 px) |
| `--fg` | primary text |
| `--muted` | labels, hints, secondary text |
| `--accent` / `--on-accent` | selected, active, "on", primary button |
| `--ok` · `--warn` · `--danger` | status only: in-limit, near-limit, over-limit or damaged |

**Elevation:** floating panels, menus and cards use `--shadow`; sheets use `--shadow-up`, the same shadow pointing up. `--scrim` dims what is behind a modal (none today).

**Touch size:** `--touch` 44 px for every control on coarse pointers; with a fine pointer, icon buttons and menu rows may be 32 px (`--touch-fine`).

## 3. Components

Each of these has one implementation (a component or a CSS class) and every surface uses it. New UI is built from these; a new kind of control needs a row here first.

| Component | Rules |
|---|---|
| **Button** | Variants: primary (filled accent), secondary (outlined), ghost (text only), icon (square, `aria-label`). Label in sentence case, verb first, 1–2 words. A disabled button stays in place and dims (Undo with nothing to undo), so the layout never jumps. |
| **Panel** | `--surface-1`, `--radius-lg`, `--space-4` padding, `--space-3` between sections. Header row: title (`--text-lg`, 600) left, icon actions right, Close last. |
| **Sheet** (phone) | Same content component as the desktop panel. Height fits the content up to the half or full snap; never a half-empty sheet. Drag handle, title, Close. |
| **Section heading** | `--text-xs`, 600, `--muted`, sentence case, `--space-4` above. |
| **Setting row** | Full width. Label (`--text-md`) and optional one-line hint (`--text-xs`, `--muted`) stacked on the left; the switch right-aligned. Rows separated by `--line`. Never wrapped side by side, never centered. |
| **Switch** | One size. Accent when on. The row's label is its accessible name. |
| **Segmented control** | For 2–5 exclusive choices (meter mode). Equal widths, the chosen segment filled. |
| **Tile** | `--surface-2`, `--radius-sm`, `--space-1`/`--space-2` padding. Label (`--text-xs`, `--muted`) over value (`--text-md`, 600). Never narrower than its value; tiles wrap instead. |
| **Row (label / value)** | Label left in `--muted`, value right, tabular numbers. Replaces every bullet list. |
| **Menu / popover** | `--surface-1`, `--radius-md`, `--shadow`. Rows `--touch` tall on touch, 32 px with a fine pointer. A row may show its shortcut as a keycap on the right. A board item's menu may end with a **Here** section (Section heading) listing every part and wire under that point, the selected one marked with a check. |
| **Mode banner** | Floating `--surface-1` panel at the board's top-left (below the zoom buttons when narrow), `--accent` outline: the mode's instruction (`--text-sm`), then at most two Buttons on the right, secondary then ghost (e.g. **Tidy** then **Done** in wire mode). A short Status text may replace the instruction for 2 s, then the instruction returns. |
| **Keycap** | `--surface-2`, `--radius-sm`, `--text-xs`, monospace digits. Every shortcut is shown as a keycap, never as prose. |
| **Card** (notification) | A panel with a status stripe or icon in its status color; headline in `--fg`, not colored text; one primary action. |
| **Icon** | One 20 × 20 stroke set (`src/ui/kit/icons.tsx`), `currentColor`, decorative (`aria-hidden`); the button carries the name. Stop is the one filled icon (`--danger`). |
| **Meter card** | The multimeter as a floating Panel, 300 px wide, at the board's bottom-right (desktop; a sheet on phones). It always fits inside the board area: where that is narrower, the card narrows to it, less `--space-3` each side. Each probe chip's text stays on one line, left-aligned; when the two chips don't fit side by side, they stack. It never covers a lesson's marked hole: when it would, it sits at the top-right, below the zoom buttons. |
| **Status pill** | Small `--surface-1` pill with a colored dot, e.g. "Running" at the board's top-left; never interactive. It shares that corner with the mode banner ("Wire mode: drag or tap two holes"): the two stack, pill first, `--space-2` apart, and never overlap. When the board area is too narrow to fit them beside the zoom buttons (480 px or less on a wide screen, e.g. with the parts bin open in a small window), the stack moves below the zoom buttons and takes the area's full width, so the banner is never squeezed. The hole readout at the bottom-left ("c12 — row 12, a–e") follows the same rule: in a narrow board area it may use the full width, unless the multimeter card holds the bottom-right corner. |
| **Status text** | `--text-sm`; colored only with `--ok`, `--warn` or `--danger`. |
| **Dialog** | A modal Panel, centered, at most 480 px wide on wide screens; a full-height Sheet on phones. Title, body, actions right-aligned with one primary. Esc and Close dismiss unless it's a required choice. Focus is trapped and returns to the opener. |
| **List row** | Full width, at least `--touch` tall, `--space-3` padding. Leading icon or number, title (`--text-md`) over a one-line subtitle (`--text-xs`, `--muted`), trailing meta (stars, lock) right-aligned. The whole row is one button; a locked row is disabled with the reason in its subtitle. |
| **Bin row** | A parts-bin entry on one line: part icon, name (`--text-md`), then at the right the value menu (resistor value, LED color) and, in a lesson, the count ("1 left", `--text-xs`, `--warn` at 0). The icon is drawn in the chosen value (the resistor's bands, the LED's color, the battery's voltage), so the bin's value menu shows text and a chevron only, no swatch. The name is never cut off. Icon and name are the tap-and-drag target. |
| **Checklist row** | Status icon (empty circle → `--ok` check), text (`--text-md`), optional live line under it (Status text). Not interactive; a tick is announced through the live region. |
| **Star rating** | Three 16 px stars: earned filled `--accent`, missing outlined `--muted`. Accessible name "2 of 3 stars". Never interactive. |
| **Hint stack** | Hint cards in tier order, each headed "Hint 1/2/3" (Section heading) with body text; the newest is last and scrolled into view. |
| **Lesson strip** (phone) | A Status-pill-style bar under the header: tick count ("1 of 2") and the next unmet objective on one line, ellipsized. Tapping it opens the lesson sheet. |
| **Setting row with action** | A Setting row whose right side is a secondary Button instead of a Switch (e.g. Reset progress). |
| **Step card** | Section heading "Step 2 of 6"; step text (`--text-md`); optional Board figure; optional tip in Status text (`--muted`); live line as in Checklist row. No separate Run reminder: a circuit step's own text says to press **Run**. An info step ends with **Next** as the one primary Button, which stays in view: when the panel scrolls, it sticks to the panel's bottom edge. Finished steps sit above it as compact Checklist rows. |
| **Board handle** | A round grip on a selected board item: a wire's ends, a wire's bends, an LED's dome bend handle. A wire's end and bend handles are 0.4-unit dots with an `--accent` ring, above the item. A handle that moves a part's body (an LED's dome) must not look like those dots, which mark holes and ends: it is a **move grip**, a 0.5-unit `--fg` disc with an `--accent` ring and a four-way arrow in `--bg` inside. Its hit area is at least 22 CSS px in radius at any zoom, so it is `--touch` across on a phone. Shown only while the item is selected, never while something is being dragged. |
| **Text field** | Full width, `--touch` tall on touch, `--surface-2`, `--radius-sm`, `--space-2` padding, `--text-md`. Label above (`--text-xs`, 600), one-line hint or error below (Status text). Focus is the 2 px accent ring. Read-only fields select all on focus (a share link). |
| **Toast** | A small `--surface-1` panel with `--shadow`, bottom center above the toolbar or selection bar, never over the selected item: one sentence (`--text-sm`) and at most one ghost Button (**Undo**, **Export**). Stays 4 s, or 10 s with an action; announced through the live region; one at a time, a new one replaces the old. |
| **Selection bar** | The phone's row above the toolbar while one item is selected: Buttons for it, secondary style, one line: its actions (Replace, Rotate or Flip, Delete, Inspect or Color, **Select more**). Nothing selected but something copied: "2 copied" and **Paste**. A group uses the Selection toolbar instead. |
| **Selection toolbar** | Floats over the board while two or more items are selected, on every screen: a `--surface-1` pill (`--radius-lg`, 1 px `--line`, `--shadow`, `--space-1` padding) centered `--space-2` above the selection as drawn, or below it when there's no room; kept inside the board area and never over the selection. The count ("3 selected", `--text-sm`, `--muted`), then icon Buttons **Copy**, **Cut**, **Duplicate**, a 1 px divider, **Delete**, which turns `--danger` on hover and focus. On touch, **Inspect** comes first, before Copy (it opens the inspector sheet with the Reading table; wide screens show the inspector on their own). Fine pointer: icon only, `--touch-fine` square, the name and shortcut as its tooltip and accessible name. Touch: `--touch` tall, icon with its name under it (`--text-xs`). Hidden while dragging, pasting or drawing an area. `role="toolbar"`, arrow keys move between its Buttons. |
| **Reading table** | A group's readings in the inspector (Phase 6b). Heading: the count ("3 parts selected", Section heading style but `--text-md`), then a Segmented control **Board order** / **Nearest limit**. **Wide:** a real `<table>` with column headers Part, Current, Power, Load, Heat; the panel widens to 360 px for it. Part cell: label (`--text-md`, 600) over name and value (`--text-xs`, `--muted`); number cells right-aligned, tabular numbers, 3 significant figures; Load is the percentage over its limit ("of 20 mA", `--text-xs`, `--muted`) in its status color from §6; Heat is a 40 px meter. Clicking the Load header sorts by it. **Phone:** a list, one List-row-height row per part on two lines: label and name on the first with any status right-aligned, then "14.9 mA · 104 mW · 74% of 20 mA" (`--text-sm`) with the heat meter. Each row is one button (wide: the Part cell's button, the row's hover and click go to it); arrow keys move between rows. Pointing at a row (hover, keyboard focus, a held finger) outlines its part on the board with the Board marker part outline. A damaged or idle part's row shows its status (Status text) across the reading cells. Rows are separated by `--line`; the heading stays in view while the rows scroll. |
| **Selection area** | On the board, not a control: the rectangle (Shift-drag) or lasso (Select mode) being drawn, a 1 px dashed `--accent` outline over a 10% `--accent` fill. Gone on release; `aria-hidden`. |
| **Board marker** | On the board, not a control: a hole ring in `--accent`, pulsing over 1.2 s (static under reduced motion); a part outline as a dashed rounded rectangle around the part as drawn (body, legs and leads), measured from the board, with the pins' box as a fallback. Never takes input, `aria-hidden`; the step text names the same place in words. |
| **Board figure** | A cropped drawing of the real board inside a Dialog, Step card or Sheet: full available width, at most 240 px tall, numbered badges (20 px circles, `--accent` fill, `--on-accent` digits) on their targets, and a numbered caption list under it, which is also its text alternative. Never interactive. |

## 4. Layout

- **Edges:** text and controls in a panel share one left edge. Labels are never centered.
- **Header and toolbar:** controls are grouped (Build: Parts, Wire, Select, Meter · Run: Run/Stop, Reset, in the Sandbox Damage, and Repair all while something is damaged · Edit: Undo, Redo, Paste), with `--space-3` between groups and `--space-1` inside. Settings and Help sit at the right. Settings belong in Settings only; the header has no setting switches. Every tool button shows its label on screen at every width, because lessons name the buttons ("press **Wire**"): wide screens put the label beside the icon; from 600 to 1439 px the label goes under the icon in `--text-xs`, as on the phone toolbar. Only the back button and Help and Settings may hide their labels there.
- **One home per setting.** A setting appears in one place (Settings). Other surfaces may link to it, not duplicate it. **Exception:** Permanent damage also appears as a toggle Button (**Damage on** / **Damage off**) in the Sandbox's Run group from 1100 px and in its Circuit menu below that, because players flip it while experimenting; both places show the same state.
- **Floating panels** sit at a board edge, never overlap each other or the zoom controls, and move aside rather than cover the selected item.
- **Board fit** leaves at least `--space-4` on every side.
- **Phone:** one sheet open at a time; sheets size to their content.

## 5. Text

- Sentence case everywhere. No ending period on labels, buttons or headings; hints and sentences end with one.
- Numbers: value, thin space, unit (`14.9 mA`), 3 significant figures in panels, 4 on the meter.
- Labels are 1–2 words. Help is short lines grouped under headings, not paragraphs.
- Name things the same everywhere (e.g. "Permanent damage", "Split rails").
- Holes are named as the player sees them: a strip hole by its column and row (`c12`), a rail hole by its sign and the row it sits beside (`+ rail, row 7`). Internal keys (`bottom+:5`) never appear in the UI.

## 6. State and feedback

- **Selected / active:** accent outline (tools) or accent fill (segments, switches). Running uses the same active style on Run/Stop plus a running indicator on the board, so it never looks like just another toggle.
- **Hover** lightens to `--surface-2`; **focus** is a 2 px accent ring, always visible with the keyboard.
- **Disabled** is 45% opacity and not focusable.
- **Faded** (board items under a focused one): `--fade` opacity (35%); leg and wire ends never fade.
- **Status:** within limit `--ok`, from 80% `--warn`, over limit or damaged `--danger`.

## 7. Motion

150 ms ease-out for panels, sheets and menus; no motion over 300 ms except board effects. Everything respects `prefers-reduced-motion`.

## 8. Accessibility

Text contrast at least 4.5:1 (3:1 for large text and icons). Icon-only buttons have `aria-label`. Panels and sheets are labelled regions or dialogs. Every new surface is checked with the keyboard alone.

## 9. Enforcement

1. **Automated (`npm run check`):** a token lint (`scripts/ui-lint.ts`) fails on raw colors, `font-size`, `border-radius`, `gap`, `margin` or `padding` values outside `:root` in UI CSS, except `0` and values marked `/* ui-lint: allow — reason */`.
2. **Screenshot review:** each phase's exit review shows every new or changed surface at 1280 × 800 and 375 × 812, checked against §10.
3. **Specs:** a design doc that adds UI names the components from §3 it uses; a new component is added to §3 first.

## 10. Review checklist

- [ ] Built only from §3 components and §2 tokens.
- [ ] One primary action; color used only for state.
- [ ] Labels left-aligned, sentence case, 1–2 words; no bullet lists.
- [ ] Nothing overlaps (panels, zoom, cards, the selected item).
- [ ] Phone: sheet fits its content; every control 44 px.
- [ ] Keyboard: reachable, visible focus, Escape closes.
- [ ] No setting duplicated outside Settings.
