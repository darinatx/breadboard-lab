# Architecture Decision Records

One file per significant decision: `ADR-NNN-short-title.md`, using [the template](../templates/adr.md). ADRs are never deleted; a reversed decision is marked *Superseded* and links to its replacement.

| ADR | Title | Status |
|---|---|---|
| [001](ADR-001-rendering-svg.md) | SVG for the board, with a canvas overlay for effects | Accepted |
| [002](ADR-002-simulation-web-worker.md) | Run the simulation in a Web Worker | Accepted |
| [003](ADR-003-numerical-methods.md) | MNA, dense LU, damped Newton–Raphson, trapezoidal integration | Accepted |
| [004](ADR-004-state-store-and-undo.md) | Central store, immutable document, snapshot-history undo | Accepted |
| [005](ADR-005-ui-framework.md) | Preact with signals for the UI | Accepted |
| [006](ADR-006-part-folders.md) | Components are self-registering part folders | Accepted |
| [007](ADR-007-microcontroller-runtime.md) | Microcontrollers: block programs → IR → sim-time VM | Accepted |
| [008](ADR-008-mobile-and-touch.md) | Mobile-first responsive layout and touch interaction | Accepted |
| [009](ADR-009-instruments-in-worker.md) | Instruments are simulated in the worker as hidden parts | Accepted |
| [010](ADR-010-sim-clock-and-damage.md) | Event-exact heat integration on a worker clock; damage kept beside the document | Accepted |
| [011](ADR-011-ui-tokens-and-components.md) | UI built from shared tokens and components, enforced by a lint | Accepted |
| [012](ADR-012-lesson-runtime.md) | Lesson runtime: pure evaluator on the main thread, schema from one declaration | Accepted |
| [013](ADR-013-guided-steps.md) | Guided steps can be finished by what the player did, not only by the circuit | Accepted |
| [014](ADR-014-board-layering-and-wire-routing.md) | Board layering and wire routing | Accepted |
| [015](ADR-015-save-and-link-formats.md) | Save file and share link formats | Accepted |
| [016](ADR-016-stateful-devices-and-stepping.md) | Stateful devices, fixed-step transient path and real-time pacing | Accepted |
| [017](ADR-017-oscilloscope-sampling.md) | Oscilloscope sampling in the worker | Accepted |
