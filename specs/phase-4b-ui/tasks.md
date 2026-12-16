# Phase 4b — Interface clean-up: Tasks

**Status:** Complete (approved 2026-12-15)
**Design:** [design.md](design.md)
**Last updated:** 2026-12-15

## Changelog
| Date | Change | Reason |
|---|---|---|
| 2026-12-15 | Initial list | Design approved |
| 2026-12-15 | T1–T11 done; REQ-BB-019, REQ-INT-011 and REQ-INT-017 updated (Help panel, pointer-sized menu rows); design §6 part info and glow adjusted. Exit review. | Implementation |
| 2026-12-15 | Exit review approved; Phase 4b Complete. | Product owner |

## Tasks
Each task is test-first; `npm run check` passes after each.

- [x] **T1 — Tokens** (§3): new `:root` tokens; every UI rule in `app.css` rewritten on them; part, breadboard and board-effect rules fenced as exempt.
  - REQs: REQ-UI-001, 002 · Tests: `scripts/ui-lint.test.ts` (run against `app.css`)
- [x] **T2 — Style check** (§4): `scripts/ui-lint.ts` with a pure `lintCss`; wired into `npm run check`.
  - REQs: REQ-UI-001 · Tests: `scripts/ui-lint.test.ts`
- [x] **T3 — Kit** (§5): `src/ui/kit/` Panel, Section, SettingRow, Tile, Keycap, Segmented, IconButton.
  - REQs: REQ-UI-001…007 · Tests: `src/ui/kit/kit.test.tsx`
- [x] **T4 — Toolbar** (§6): groups; Run primary, Stop secondary; running pill; Split rails out of the header; Help and Settings at the right; phone toolbar groups.
  - REQs: REQ-UI-002, 004 · Tests: `tests/e2e/ui.spec.ts`
- [x] **T5 — Settings** (§6): panel (wide) / sheet (phone), sections and setting rows; meter Sound button removed.
  - REQs: REQ-UI-003 · Tests: `tests/e2e/ui.spec.ts`
- [x] **T6 — Help** (§6): `helpSections`; Help panel with keycaps; first-click bug reproduced and fixed.
  - REQs: REQ-UI-005 · Tests: `src/ui/help.test.ts`, `tests/e2e/ui.spec.ts`
- [x] **T7 — Multimeter** (§6): title, OFF, Segmented modes, probes always shown with hint; fitted phone sheet.
  - REQs: REQ-UI-006 · Tests: `tests/e2e/ui.spec.ts`, `tests/e2e/meter.spec.ts`
- [x] **T8 — Small surfaces** (§6): part info rows; failure card stripe and layout; context menu sizes and keycaps; "Leg 1/2".
  - REQs: REQ-UI-007 · Tests: `src/ui/partFacts.test.ts`, `src/ui/format.test.ts`, `tests/e2e/ui.spec.ts`
- [x] **T9 — Board** (§6): fit margin and phone zoom inset; LED glow cap.
  - REQs: REQ-UI-008 · Tests: `src/render/viewport.test.ts`, `src/parts/led/visual.test.tsx`
- [x] **T10 — Process** (§7): CLAUDE.md lines; design template section.
  - REQs: REQ-UI-009 · Tests: trace
- [x] **T11 — Gate and review**: full unit and E2E (desktop + mobile-touch), trace, check; screenshots of every surface at 1280 × 800 and 375 × 812 against the checklist; roadmap update; exit review.
  - REQs: all
