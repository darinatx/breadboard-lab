# ADR-010: Event-exact heat integration on a worker clock; damage kept beside the document

- **Status:** Accepted (2026-12-15)
- **Date:** 2026-12-15
- **Requirements affected:** REQ-SIM-018, REQ-FAIL-002, 003, 009, 015, 016, 018, 019; Phase 6 saving (later)

## Context
Phase 4 adds time: parts heat while overloaded and fail once heat reaches 1. Three forces pull on the design.

1. **Exactness.** Failures must happen at a predictable sim time ("no-resistor LED within 1 s", "2× survives 0.5 s"), identically on every run (REQ-SIM-012), and 10 minutes of sim time must run in seconds in tests.
2. **Cost.** Until Phase 7a there are no capacitors: between events (an input change, a failure, a battery's voltage moving) the circuit doesn't change, so solving it 60 times a second is wasted work, and the worker must stay well inside its budget on a phone (REQ-FAIL-019).
3. **Undo.** Damage is something that happened, not an edit (REQ-FAIL-015): Undo must never repair or damage a part, but Replace must be undoable.

## Options
**Integration**
1. **Fixed small steps** (e.g. 1 ms), solving the circuit each step. Simple and ready for Phase 7a transients, but failure times are only accurate to a step, 10 min of sim time is 600,000 solves, and short overloads (a fuse blowing in 2 ms) need tiny steps.
2. **Event-exact integration.** Heat follows `dH/dt = (s − H)/τ`. While the load `s` is constant, `H(t) = s + (H₀ − s)·e^(−t/τ)` exactly, and the moment it reaches 1 is `t* = τ·ln((s − H₀)/(s − 1))`. The engine solves once, jumps straight to the next event (the earliest failure, the end of the step, or a battery-drain checkpoint), applies it, re-solves and continues. Exact to floating point, independent of step size, and almost free for steady circuits.

**Where damage lives**
1. **In the document** (`PlacedPart.damage`). Saves would carry it for free, but every damage event must be written into every history entry, or Undo would repair parts, and the worker would have to edit the store's document.
2. **Beside the document**, as a map from part id to damage, owned by the engine and mirrored in the store. Undo can't touch it by construction. Replace is an ordinary undoable edit that swaps in a healthy part under a **new part id**; undoing it brings back the old, still-damaged id. This matches architecture §4.3, which already lists damage, heat and sim time as runtime-only state.

## Decision
- **Event-exact integration** in a new pure module `src/sim/thermal/` called from `engine.advance(dt)`. Load is piecewise constant between events; battery drain adds a checkpoint at most every 1 s of sim time and whenever charge crosses 1%. Phase 7a will add fixed-step transient analysis *inside* this loop for circuits with reactive parts; circuits without them keep the event-exact path.
- **The worker owns the real-time clock:** while powered it calls `advance(elapsed)` every 50 ms of wall time (clamped to 250 ms after a stall), and posts a snapshot only when something visible changed or at least every 250 ms. `src/sim/` never reads a clock.
- **Damage lives beside the document**, keyed by part id: authoritative in the engine, mirrored in the store's `damage` signal, re-sent by the host after a worker restart. The map is cleared only when a different document is loaded (`resetDocument`), never by load-after-edit.

## Consequences
- Failure timing tests are exact and fast; the Phase 4 exit criteria run in milliseconds.
- Replace changes the part's id. The label (e.g. "LED1") is kept, so the player sees the same part; nothing player-facing uses ids.
- Phase 6 decides whether saves include the damage map (architecture §4.3 says runtime-only; a lesson-progress save might want it).
- Phase 7a must merge its fixed-step transient loop with the event loop. The thermal module is written against "load over an interval", so it works with either.
- Revisit if a part's load can change continuously without a reactive element (for example a heat-dependent resistance); that would need checkpoints like battery drain.
