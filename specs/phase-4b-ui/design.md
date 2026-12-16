# Phase 4b — Interface clean-up: Design

**Status:** Approved 2026-12-15
**Requirements:** [requirements.md](requirements.md) (approved 2026-12-15)
**Guidelines:** [ui-guidelines.md](../ui-guidelines.md) (approved 2026-12-15) · **ADR:** [ADR-011](../decisions/ADR-011-ui-tokens-and-components.md)
**Last updated:** 2026-12-15

## Changelog
| Date | Change | Reason |
|---|---|---|
| 2026-12-15 | Initial draft | Requirements approved |
| 2026-12-15 | Approved as proposed. | Product owner |
| 2026-12-15 | §6 Part info: values never wrap instead of a 260 px popover. | The bin panel (220 px, scrolling) clips a wider popover |
| 2026-12-15 | §6 Board: glow capped at 1.5× (was 2×) with less opacity. | The old glow already peaked near 2×, so a 2× cap alone would not fix A13 |

## 1. Overview
Three layers, in order. First the **tokens** (one `:root` block) and the **lint** that keeps every UI rule on them. Then a small **kit** of shared components from guidelines §3. Then each **surface** is rebuilt from the kit, one audit finding at a time. Behavior is unchanged apart from the Help bug (A11); every existing E2E test keeps passing, with selectors updated where markup changes.

## 2. Affected modules
| Module | Change | REQ IDs |
|---|---|---|
| `src/ui/app.css` | New `:root` tokens; every UI rule rewritten on them; part and breadboard rules fenced as exempt | UI-001, 002 |
| `scripts/ui-lint.ts` (new), `package.json` | Token lint, run by `npm run check` | UI-001 |
| `src/ui/kit/` (new) | `Panel`, `SettingRow`, `Section`, `Tile`, `Keycap`, `Segmented`, `IconButton` | UI-001…007 |
| `src/ui/App.tsx`, `controls.tsx` | Grouped toolbar; Run/Stop as the main action; running indicator; Split rails removed from the header; "Controls" becomes Help | UI-002, 004 |
| `src/ui/Settings.tsx` | Settings panel (wide) / sheet (phone) with sections and setting rows | UI-003 |
| `src/ui/ControlsTip.tsx`, `controlsTip.ts` | Help panel with sections and keycaps; first-click bug | UI-005 |
| `src/ui/Multimeter.tsx` | Title, OFF, labelled docks, no sound button, fitted phone sheet | UI-006 |
| `src/ui/PartsBin.tsx`, `partFacts.ts`, `FailureCard.tsx`, `controls.tsx` (menu), `Inspector.tsx`, `format.ts` | Rows instead of bullets; card stripe; menu sizes and keycaps; pin names | UI-007 |
| `src/render/viewport.ts`, `src/parts/led/visual.tsx` | Fit margin; glow cap | UI-008 |
| `CLAUDE.md`, `specs/templates/design.md` | Guidelines rule and screenshot review | UI-009 |

## 3. Tokens (`:root` in `app.css`)
Existing names map onto the new roles so the change is mechanical: `--panel` → `--surface-1`, `--line` stays, `--accent` stays.

```css
/* Space */  --space-1: 4px; --space-2: 8px; --space-3: 12px; --space-4: 16px; --space-5: 24px; --space-6: 32px;
/* Type */   --text-xs: 12px; --text-sm: 13px; --text-md: 14px; --text-lg: 16px; --text-xl: 20px;
/* Radius */ --radius-sm: 6px; --radius-md: 10px; --radius-lg: 14px;
/* Color */  --bg: #1d2330; --surface-1: #262d3c; --surface-2: #2e3647; --line: #364054;
             --fg: #e8ecf3; --muted: #9aa4b5;
             --accent: #ffb020; --on-accent: #1d1a12;
             --ok: #5fd38d; --warn: #ff9f43; --danger: #ff5d52;
/* Other */  --shadow: 0 8px 24px rgb(0 0 0 / 0.4); --touch: 44px; --touch-fine: 32px;
```

`--warn` is orange, not the accent's amber, so "near the limit" never reads as "selected" (A2). All new colors meet 4.5:1 on `--surface-1` for text.

## 4. Token lint (`scripts/ui-lint.ts`) — REQ-UI-001
- Reads every `.css` file under `src/ui` and `src/render`.
- Skips the `:root` block and any region between `/* ui-lint: exempt-start <reason> */` and `/* ui-lint: exempt-end */`. Part visuals, the breadboard and board effects (glow, smoke, stress) sit in such regions, since their colors are physical, not UI.
- In every other declaration it fails on: a hex color, `rgb(`/`hsl(` color, or a `px`/`rem`/`em` length in `font-size`, `border-radius`, `gap`, `margin*`, `padding*`, `width`/`height` of controls (`min-height`, `min-width`). Allowed: `0`, `1px` borders, percentages, `var(--…)`, `calc()` of tokens, and a line ending in `/* ui-lint: allow — <reason> */`.
- Prints `file:line  property: value  → use a token` and exits 1. `npm run check` runs it after `prettier`.
- Pure core (`lintCss(text): Finding[]`) with unit tests.

## 5. Kit (`src/ui/kit/`)
| Component | Markup / props | Notes |
|---|---|---|
| `Panel` | `{ title, actions?, onClose?, children }` → `<section class="panel">` with `.panel__head` (title left, actions, Close last) | Used by Settings, Help, Multimeter, Inspector (wide) |
| `Section` | `{ title, children }` → heading `.section__title` + body | Settings and Help |
| `SettingRow` | `{ label, hint?, checked, onChange }` → full-width `role="switch"` row: text left, track right | Replaces `.switch` chips |
| `Tile` | `{ label, value, … }` | Moves the inspector tile here; used by part info too |
| `Keycap` | `{ keys: string[] }` → `<kbd>` per key | Help, context menu |
| `Segmented` | `{ options, value, onChange, label }` → `role="radiogroup"` | Meter modes |
| `IconButton` | `{ label, icon, onClick }` | `aria-label` required by type |

`BottomSheet` stays the phone container; on phones a `Panel`'s content renders inside it, so both sizes share one component (guidelines §3, Sheet).

## 6. Surfaces

**Toolbar (A2, A4, A5) — REQ-UI-002, 004.**
- Groups: **Build** (Parts, Wire, Meter) · **Run** (Run/Stop, Reset) · **Edit** (Undo, Redo); at the right, **Help** (`?`) and **Settings** (gear), icon + label on wide screens.
- Run is a primary button (filled accent) while stopped; while running it shows **Stop** as a secondary button with a red square, and the board area shows a small "Running" status pill (green dot) at its top-left. Tool toggles use an accent outline when on, never a fill.
- The Split rails switch leaves the header (it lives in Settings).
- Phone bottom toolbar: same groups, separated by a 1 px divider; every button stays 44 px.

**Settings (A3, A5) — REQ-UI-003.** Wide: a `Panel` (340 px) anchored under the Settings button, closing on Escape, outside click or Close. Phone: the same content in a sheet sized to its content. Sections and rows:
- **Board** — Split rails · "Each rail breaks in the middle, like many real boards."
- **Simulation** — Permanent damage · "Off: parts heat and warn but never break."
- **Sound** — Sound effects · "Failure sounds and the meter's continuity beep."

The meter's Sound button is removed; the header switch is removed. E2E proves each setting has exactly one control in the DOM.

**Help (A6, A11) — REQ-UI-005.** "Controls" is renamed **Help**. A `Panel` anchored under its button (wide) or a sheet (phone), never over the zoom controls. `helpSections(input)` (pure, replaces `controlsTipLines`) returns sections **View**, **Build**, **Simulate**, each a list of `{ action, keys?: string[], gesture?: string }`, e.g. `{ action: 'Rotate', keys: ['R'] }`, `{ action: 'Zoom', gesture: 'Pinch' }`. Rows: action left, keycaps or gesture right. The first-visit tip opens this same panel once. **Bug A11:** reproduced first as an E2E test (close Settings, then one click on Help opens it); the cause is found and fixed in that task.

**Multimeter (A7) — REQ-UI-006.** `Panel` titled "Multimeter" with Close. Display shows `OFF` when off. Modes use `Segmented`. Probe docks are always visible, under the heading "Probes", with the hint "Drag a probe onto the board" (or "Tap a probe to put it back" once placed). No sound button. Phone sheet sizes to content (display, modes, probes) with no empty half-sheet.

**Part info (A8) — REQ-UI-007.** `partFacts` returns `{ label, value }[]` (e.g. `{ label: 'Forward voltage', value: '2 V at 20 mA' }`); the popover shows the description, then label/value rows. A value never wraps (a long label wraps instead), so no unit is left alone on a line; the popover keeps the bin's width because the bin panel clips anything wider.

**Failure card (A9) — REQ-UI-007.** A 4 px left stripe in `--danger` (or `--warn` for "would have"); headline in `--fg`, 600; the fix under a small "How to fix" section title in `--fg`, not green. Wide screens: top-left of the board area, max 400 px; phones: unchanged sheet.

**Context menu (A10) — REQ-UI-007.** Rows `--touch-fine` tall with a fine pointer, `--touch` with touch; each row shows its shortcut as a keycap (Rotate `R`, Flip `F`, Delete `Del`); Inspect has none.

**Inspector pins (A14).** `pinShort` turns a bare number into "Leg 1", "Leg 2".

**Board (A12, A13) — REQ-UI-008.** `fit(area, r, margin = 16)` insets the area by the margin on every side before scaling; on phones the right inset also clears the zoom column (56 px). The LED's glow radius is `r_lit × min(1 + 0.2 × over, 1.5)` (at most 1.5×, within the 2× limit) and its opacity at most 0.7; the hot core stays.

## 7. Process — REQ-UI-009
- `CLAUDE.md` gains two lines: "UI follows `specs/ui-guidelines.md`; new UI components are added there first" and "Every exit review shows each new or changed surface at 1280 × 800 and 375 × 812, checked against the guidelines' checklist."
- `specs/templates/design.md` gains a "UI components used" section.

## 8. Testing
| REQ | Tests |
|---|---|
| UI-001 | `scripts/ui-lint.test.ts`: each banned pattern found, each allowed form passes, exempt regions skipped; `npm run check` runs it |
| UI-002 | E2E: Run is `button--primary`, tool toggles aren't filled; running pill shown while running; limit warning uses `--warn` (computed color) |
| UI-003 | E2E (both projects): Settings rows label-left / switch-right by bounding boxes; one control per setting in the whole DOM; panel on wide, sheet on phone |
| UI-004 | E2E: three toolbar groups in order; no Split rails in the header |
| UI-005 | Unit: `helpSections` per input; E2E: close Settings, one click opens Help; keycaps present; no overlap with zoom controls |
| UI-006 | E2E: `OFF` when off; docks visible in every mode; phone sheet height within 16 px of its content |
| UI-007 | Unit: `partFacts` rows, `pinShort` legs; E2E: no `ul` bullets in UI surfaces; card stripe color; menu row height 32 px (desktop) and 44 px (mobile-touch) |
| UI-008 | Unit: `fit` margin and phone zoom inset; LED glow cap |
| UI-009 | Trace references this design; exit review includes the screenshots |

## 9. Risks
- Many E2E selectors use class names (`.switch`, `.tip`); they're updated in the same task as the markup, and role-based selectors are preferred from now on.
- The lint may flag many lines at first; the first task converts `app.css` before the lint is switched on in `npm run check`.
