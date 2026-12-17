# Phase 6 — Sandbox: Tasks

**Status:** Complete (approved 2026-12-16)
**Design:** [design.md](design.md)
**Last updated:** 2026-12-16

## Changelog
| Date | Change | Reason |
|---|---|---|
| 2026-12-16 | Initial list | Design approved |
| 2026-12-16 | T15 done: exit review and demo; Phase 6 approved. | Product owner |
| 2026-12-16 | T16 added: floating Selection toolbar for groups. | Product owner at the exit review |
| 2026-12-16 | T1–T14 done. Group commands live in `circuit/selection.ts`, not `commands.ts`; component tests are hook-free (`controls.test.tsx`, `circuits.test.tsx`), the dialogs are covered by E2E. | Implementation |

Each task is roughly one commit. Failing tests first.

- [x] **T1 — Shared schema kit and hole numbering** (§2): move `lessons/schemaKit.ts` to `core/`; `holeIndex` / `holeAtIndex` in `board/keys.ts`.
  - REQs: REQ-SAVE-007, 008 · Tests: `src/board/keys.test.ts`
- [x] **T2 — Save file v2** (§3, §4): `save/format.ts` types and schema; `toSaveFile` / `fromSaveFile`; a board on every position.
  - REQs: REQ-SAVE-004, 005 · Tests: `src/save/format.test.ts`
- [x] **T3 — Loader and migrations** (§5.2): `save/migrate.ts` `loadSaveFile`; 1 → 2 migration with fixture; every refusal case and message.
  - REQs: REQ-SAVE-004, 005, 007 · Tests: `src/save/migrate.test.ts`
- [x] **T4 — Generator, round-trip and fuzz** (§7): `save/arbitrary.ts`; ≥ 500 circuits round-trip; ≥ 1,000 fuzzed inputs never throw, < 200 ms each.
  - REQs: REQ-SAVE-007, 009 · Tests: `src/save/roundtrip.test.ts`, `src/save/fuzz.test.ts`
- [x] **T5 — Variant codes and link codec** (§5.3, §5.4): `variantCodes.json` + lock + script; `encodeLink` / `decodeLink`; CRC; deflate + base64url wrapper; measured size of the 100/100 circuit; link round-trip property.
  - REQs: REQ-SAVE-008, 009 · Tests: `src/save/link.test.ts`, `src/save/variantCodes.test.ts`, `src/save/roundtrip.test.ts`
- [x] **T6 — Circuit library and autosave** (§5.1, §5.9): `store/circuits.ts`; index; autosave with flush; storage errors; `sim.setInputs`; Sandbox screen replaces Free build.
  - REQs: REQ-SBX-001, REQ-SAVE-001, 002, 003 · Tests: `src/store/circuits.test.ts`, `src/store/lessonSession.test.ts`
- [x] **T7 — Selection set and area selection** (§5.5): `circuit/selection.ts`; editor set with computed `selection`; toggle, area, all, clear.
  - REQs: REQ-INT-021 · Tests: `src/circuit/selection.test.ts`, `src/store/editor.test.ts`
- [x] **T8 — Group move and delete** (§5.6): `moveItems`, `deleteItems`; property test.
  - REQs: REQ-INT-022 · Tests: `src/circuit/commands.test.ts`, `src/store/editor.test.ts`
- [x] **T9 — Copy, cut, paste, duplicate** (§5.7): `copyItems`, `pasteItems`; `pasting` tool; lesson allowance.
  - REQs: REQ-INT-023 · Tests: `src/circuit/commands.test.ts`, `src/store/editor.test.ts`
- [x] **T10 — Repair all** (§5.8): `replaceParts`; editor and app store `repairAll`.
  - REQs: REQ-SBX-003 · Tests: `src/circuit/commands.test.ts`, `src/store/appStore.test.ts`
- [x] **T11 — Gestures and keys** (§5.5–5.7): Shift/Cmd-click, Shift-drag box, Select mode lasso and taps, group drag, paste ghost, shortcuts.
  - REQs: REQ-INT-021…023 · Tests: `src/interact/gestures.test.ts`, `src/interact/keyboard.test.ts`
- [x] **T12 — UI: board and toolbar** (§UI components): selection area, group focus and ghost; Select tool; Damage toggle; Repair all; selection bar; mode banners; Toast.
  - REQs: REQ-SBX-002, 003, REQ-INT-021…023 · Tests: `src/ui/controls.test.tsx`
- [x] **T13 — UI: circuits, share, import** (§5.10): Circuit menu; My circuits; Rename, Delete, Share, Open-link dialogs; Text field; export; import picker and drop.
  - REQs: REQ-SAVE-002, 006, 008 · Tests: `src/ui/circuits.test.tsx`
- [x] **T14 — E2E** (§7): `sandbox`, `multiselect`, `saves`, `share` specs in desktop and mobile-touch.
  - REQs: all · Tests: `tests/e2e/*.spec.ts`
- [x] **T16 — Selection toolbar** (rev. 2): `ui/selectionToolbar.ts` placement (tests first); `SelectionToolbar` with copy, cut, duplicate and trash icons; remove the group inspector and the selection bar's group row; E2E updates; screenshots.

- [x] **T15 — Exit review**: check, unit, E2E, trace; screenshots of every new surface at 1280 × 800 and 375 × 812 against the guidelines' checklist; demo.
