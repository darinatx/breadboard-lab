# ADR-002: Run the simulation in a Web Worker

- **Status:** Accepted (2026-12-14)
- **Date:** 2026-12-14
- **Requirements affected:** REQ-SIM (live recompute without freezing), REQ-PERF, REQ-NFR (engine has zero UI deps)

## Context
The engine runs continuously (transient stepping, thermal accumulation) and may hit slow paths: Newton–Raphson fallbacks (gmin/source stepping) on a badly wired circuit, or many small timesteps for a 555 circuit. Any of these on the main thread would drop frames or freeze drag/drop. The engine must also run headless under Vitest.

## Options
1. **Main thread, time-sliced** (do N steps per animation frame). Simple, but one bad convergence case still blocks a frame; budget tuning is fragile.
2. **Web Worker** running the engine loop, communicating by messages.
3. **Worker + SharedArrayBuffer** for zero-copy snapshots. Fastest, but needs cross-origin isolation headers (COOP/COEP), which complicates static hosting.

## Decision
Run the engine in a **dedicated Web Worker** (option 2). The engine itself (`src/sim/`) is plain TypeScript with no worker or DOM APIs; `src/worker/` is a thin host that owns the step loop and the message protocol.

Protocol (typed, versioned discriminated unions):
- Main → worker: `load(doc)`, `setInput(partId, key, value)`, `play`, `pause`, `step`, `reset`, `setSpeed(x)`, `setSettings(...)`, `probe(probeSpec)`.
- Worker → main: `snapshot(SimSnapshot)` at most every 16 ms, `event(SimEvent)`, `diagnostic(...)`, `fatal(error)` (a bug, never expected).

Snapshots carry typed arrays that are **transferred**, not copied. Each `load` carries a document revision; snapshots older than the current revision are dropped on arrival.

For tests and as a fallback, a `InlineSimHost` runs the same loop on the main thread behind the same interface.

## Consequences
- ✅ The UI never blocks on the solver; the worst case is a slower sim, shown in the UI as the sim/real-time ratio.
- ✅ Enforces the engine's isolation from the UI by construction.
- ⚠️ Results lag the UI by one message round-trip (≤ 1 frame). Acceptable; lessons evaluate against snapshots, not the document.
- ⚠️ A full document is posted on each topology edit. Circuits are small (tens of KB), so structured clone is fine; revisit if profiling says otherwise.
- ⚠️ Worker crashes must be surfaced: the host restarts the worker and reloads the current document, and the UI shows a non-blocking notice.
- SharedArrayBuffer (option 3) can be reconsidered in Phase 9 if snapshot transfer shows up in profiles.
