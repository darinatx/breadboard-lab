# Phase 4b — Interface clean-up: Requirements

**Status:** Approved 2026-12-15
**Roadmap entry:** [roadmap.md](../roadmap.md#phase-4b--interface-clean-up)
**Last updated:** 2026-12-15

## Changelog
| Date | Change | Reason |
|---|---|---|
| 2026-12-15 | Initial draft from the UI audit below | Product owner asked for a UI audit and rules before Phase 5 |
| 2026-12-15 | Approved as proposed. | Product owner |
| 2026-12-15 | Traceability filled in; all findings A1–A14 addressed. | Implementation |

## Scope
Bring every existing surface in line with the new [UI guidelines](../ui-guidelines.md): shared tokens and components, then a fix for each audit finding below, on desktop and phone. No new features and no behavior changes, except the one bug found (A11).

## Out of scope
- New screens (lessons, sandbox: later phases build on the guidelines).
- Changing part visuals or the breadboard's look (except the LED glow, A13).
- Light theme.

## Audit (2026-12-15)

Screens checked at 1280 × 800 and 375 × 812: header and toolbar, parts bin and part info, board and zoom, inspector (running, stopped, damaged), context menu, value menu, multimeter, failure card, Settings, Controls help.

| # | Where | Finding | Severity |
|---|---|---|---|
| A1 | Everywhere | No shared scale: 19 font sizes, 11 corner radii, about 40 hard-coded colors and ad-hoc spacing in `app.css`. Panels look related but not the same. | High |
| A2 | Everywhere | Amber means everything: active tool, Run/Stop, primary buttons, near-limit warnings and the selected value. "Stop" looks like the Parts and Meter toggles. | High |
| A3 | Settings | Desktop shows a phone-style bottom sheet. Switches wrap side by side as chips; "Permanent damage" is centered with its hint squeezed under it; no sections. | High |
| A4 | Header | Nine equal buttons in one row with no grouping; Run, the main action, doesn't stand out. "Split rails" is a setting sitting among the tools. | Medium |
| A5 | Settings, meter, header | Settings are duplicated: Split rails in the header and Settings; Sound on the meter and in Settings. | Medium |
| A6 | Controls help | A paragraph of shortcuts: no headings, "Keys:" twice, shortcuts written as prose instead of keycaps. On phones it covers the zoom buttons. | Medium |
| A7 | Multimeter | No title on desktop; the display is blank when Off; the probe docks don't say what to do; the "Sound on" button duplicates Settings. Phone: half-height sheet that is mostly empty, and the probe docks are off-screen. | Medium |
| A8 | Part info | Bullet list; a value wraps leaving "mA" alone on a line. | Low |
| A9 | Failure card | Three text colors (red headline, white body, green fix); the card sits over the middle of the board. | Low |
| A10 | Context menu | 44 px rows with a mouse look oversized; no shortcuts shown. | Low |
| A11 | Controls help | **Bug:** the first click on Controls after closing another sheet does nothing. | Medium |
| A12 | Board | Desktop fit leaves no margin on the right; phone: a part at the board edge sits under the zoom buttons. | Low |
| A13 | Board | A heavily overloaded LED's glow grows into a large disc covering the board. | Low |
| A14 | Inspector | Resistor pin tiles are labelled "1" and "2". | Low |

## Requirements

### REQ-UI-001 — Shared tokens
- **Priority:** Must
- **Statement:** The system shall style all UI from the tokens in the guidelines §2, and `npm run check` shall fail on a raw color or size outside them.
- **Acceptance criteria:** the token lint passes on `src/ui` and `src/render` UI CSS; a raw `#hex` or `px` size added to a UI rule fails `npm run check`. (A1)

### REQ-UI-002 — Color carries meaning
- **Priority:** Must
- **Statement:** The system shall use the accent only for selected, active, on and primary, and green, amber and red only for status.
- **Acceptance criteria:** Run and Stop are visually distinct from tool toggles and a running indicator shows on the board; warning levels use `--warn`, not the accent. (A2)

### REQ-UI-003 — Settings panel
- **Priority:** Must
- **Statement:** Settings shall be a panel on wide screens and a sheet on phones, with sections (Board, Sound, Simulation) of full-width setting rows: label and hint left, switch right.
- **Acceptance criteria:** at both sizes every row's label is left-aligned and its switch right-aligned; no setting appears anywhere else. (A3, A5)

### REQ-UI-004 — Grouped toolbar
- **Priority:** Must
- **Statement:** The toolbar shall group its controls (Build, Run, Edit) with Settings and Help at the right, and show Run/Stop as the main action.
- **Acceptance criteria:** groups are separated; Split rails moves to Settings; phone toolbar keeps every control at 44 px. (A4, A5)

### REQ-UI-005 — Help panel
- **Priority:** Should
- **Statement:** The Controls help shall list gestures and shortcuts under headings (View, Build, Simulate), with shortcuts as keycaps, and open on the first click every time.
- **Acceptance criteria:** one click opens it after any other sheet was closed; on phones it doesn't cover other controls. (A6, A11)

### REQ-UI-006 — Multimeter panel
- **Priority:** Should
- **Statement:** The meter shall have a title, show "OFF" when off, label its probe docks ("Drag a probe onto the board"), take its sound setting from Settings only, and size its phone sheet to its content with the probe docks visible.
- **Acceptance criteria:** at 375 × 812 the sheet shows display, modes and docks without empty space. (A7)

### REQ-UI-007 — Consistent small surfaces
- **Priority:** Should
- **Statement:** Part info, the failure card and the context menu shall use the guideline components: rows instead of bullets, one status color per card, menu rows sized to the pointer with shortcuts as keycaps.
- **Acceptance criteria:** no `<ul>` bullet lists in UI; the card's headline is `--fg` with a `--danger` stripe; menu rows are 32 px with a fine pointer and 44 px with touch. (A8, A9, A10, A14)

### REQ-UI-008 — Board framing and glow
- **Priority:** Could
- **Statement:** Board fit shall leave a margin on every side and keep clear of floating controls; an overloaded LED's glow shall be capped at twice its normal size.
- **Acceptance criteria:** after Fit, the board is at least 16 px from each edge of the board area; the glow radius never exceeds 2× the lit radius. (A12, A13)

### REQ-UI-009 — Screenshot review
- **Priority:** Must
- **Statement:** Every phase exit review from now on shall include screenshots of new or changed surfaces at 1280 × 800 and 375 × 812, checked against the guidelines' checklist.
- **Acceptance criteria:** CLAUDE.md lists the guidelines and this review step. (Process)

## Traceability

| REQ ID | Priority | Design section | Tasks | Tests | Status |
|---|---|---|---|---|---|
| REQ-UI-001 | Must | design.md §3, §4, §5 | T1, T2, T3 | `tests/unit/uiLint.test.ts`, `src/ui/kit/kit.test.tsx`, `tests/unit/process.test.ts` | Done |
| REQ-UI-002 | Must | design.md §3, §6 Toolbar | T1, T4 | `tests/e2e/ui.spec.ts` | Done |
| REQ-UI-003 | Must | design.md §6 Settings | T5 | `tests/e2e/ui.spec.ts`, `src/ui/kit/kit.test.tsx`, `tests/e2e/board.spec.ts` | Done |
| REQ-UI-004 | Must | design.md §6 Toolbar | T4 | `tests/e2e/ui.spec.ts` | Done |
| REQ-UI-005 | Should | design.md §6 Help | T6 | `src/ui/help.test.ts`, `src/store/appStore.test.ts`, `tests/e2e/ui.spec.ts`, `tests/e2e/view.spec.ts` | Done |
| REQ-UI-006 | Should | design.md §6 Multimeter | T7 | `tests/e2e/ui.spec.ts`, `src/ui/kit/kit.test.tsx` | Done |
| REQ-UI-007 | Should | design.md §6 Part info, card, menu, pins | T8 | `src/ui/partFacts.test.ts`, `src/ui/format.test.ts`, `tests/e2e/bin.spec.ts`, `tests/e2e/failure.spec.ts`, `tests/e2e/edit.spec.ts` | Done |
| REQ-UI-008 | Could | design.md §6 Board | T9 | `src/render/viewport.test.ts`, `src/parts/led/visual.test.tsx`, `tests/e2e/view.spec.ts` | Done |
| REQ-UI-009 | Must | design.md §7 | T10, T11 | `tests/unit/process.test.ts` | Done |
