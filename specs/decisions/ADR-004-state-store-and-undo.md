# ADR-004: Central store with an immutable circuit document and command-based undo

- **Status:** Accepted (2026-12-14)
- **Date:** 2026-12-14
- **Requirements affected:** REQ-INT (undo/redo, multi-select, copy/paste), REQ-SAVE (saves, round-trip), REQ-LES (start states), REQ-SIM (document → netlist)

## Context
Many parts of the app read the circuit (renderer, worker, lessons, persistence) and several write it (tools, lessons resetting state, import). We need reliable undo/redo, exact save round-trips, and cheap change detection for re-rendering and re-posting to the worker.

## Options
1. **Mutable objects + observers.** Familiar, but undo needs hand-written inverses everywhere and change detection is error-prone.
2. **Immutable document + snapshot history** (store whole past documents). Trivial undo; memory grows with document size × history length, which is fine here because structural sharing keeps unchanged parts shared.
3. **Immutable document + commands with inverses.** Smaller history, but every command needs a correct inverse.

## Decision
A single **central store** (`src/store/`) holds:
- `doc: CircuitDocument` — immutable; every edit produces a new object with structural sharing (helper functions, no library required; Immer may be adopted if the helpers grow awkward).
- `ui` — selection, active tool, viewport transform, open panels. Not part of undo.
- `sim` — latest snapshot and run state, written only by the worker host. Not part of undo.

Edits go through named **commands** (`placePart`, `moveParts`, `addWire`, `deleteSelection`, `rotate`, …) that are pure functions `(doc, args) → doc`. Undo/redo uses **snapshot history** (option 2): the store keeps past/future stacks of `doc` references, capped at 200 entries. Drags coalesce into one history entry on pointer-up.

Subscribers select slices of state; reference equality on `doc` tells the worker host when to post a new document.

## Consequences
- ✅ Undo/redo is correct by construction; commands are easy to unit-test as pure functions.
- ✅ Saving is serializing `doc`; round-trip exactness is a property test (Phase 6).
- ✅ Lessons can reset to a start state by replacing `doc`.
- ⚠️ All writes must go through commands; enforced by keeping the setter private to `store/`.
- ⚠️ Runtime-only state (damage, heat, input positions) lives in the worker, not the document, so undo doesn't "un-burn" an LED. This is intended: undo reverts what you built, "Replace component" repairs what broke. To confirm with product owner.
