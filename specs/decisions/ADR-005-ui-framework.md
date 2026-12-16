# ADR-005: Preact with signals for the UI

- **Status:** Accepted (2026-12-14)
- **Date:** 2026-12-14
- **Requirements affected:** REQ-INT, REQ-INS, REQ-LES (UI panels), REQ-PERF, REQ-A11Y

## Context
The brief specifies TypeScript + Vite but no UI framework. The app has substantial UI beyond the board: a searchable parts bin, inspector, multimeter, oscilloscope, lesson HUD with hints, completion screens, settings, save dialogs. Live values (voltages, stress bars) update up to 60 times a second, so updates must be fine-grained and not re-render whole trees.

## Options
- **Vanilla TS + hand-rolled DOM:** no dependency, but a lot of bespoke code for panels, lists and dialogs; harder to keep accessible.
- **React:** largest ecosystem; heavier runtime; 60 Hz live values need care (memoization, external stores).
- **Preact + @preact/signals:** React-compatible API at ~4 KB; signals update only the text/attribute nodes that read them, ideal for live readings.
- **Solid:** excellent fine-grained performance; smaller ecosystem and a less familiar mental model.

## Decision
Use **Preact** with **@preact/signals** for UI panels and for the SVG board components. The store (ADR-004) exposes signals for `doc`, `ui` and `sim` slices. Live readings bind directly to snapshot signals so a new snapshot updates only the affected text and attribute nodes.

Pure modules (`core`, `board`, `catalog`, `sim`, `lessons` evaluator, `persist` migrations) do not import Preact.

## Consequences
- ✅ Small bundle, familiar JSX, good accessibility patterns, works with Vite out of the box.
- ✅ Fine-grained updates suit a 60 Hz simulation feed.
- ⚠️ Some React libraries need `preact/compat`; we expect to need few third-party UI libraries.
- ⚠️ If the parts layer becomes a bottleneck, hot paths can bypass components and update SVG attributes directly from a signal effect; this is a local optimization, not a framework change.
