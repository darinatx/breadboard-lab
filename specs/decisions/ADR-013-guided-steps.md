# ADR-013: Guided steps can be finished by what the player did, not only by the circuit

- **Status:** Accepted
- **Date:** 2026-12-15
- **Requirements affected:** REQ-LES-004, REQ-LES-020, REQ-LES-022, REQ-LES-024

## Context
Phase 5 checks lessons only against the simulation (ADR-012, product principle "checked by simulation, never by layout"). Amendment 1 adds lessons for complete beginners. Their first steps teach the board and the app: "point at this hole and see its strip", "press Run", "read this and press Next". None of these change the circuit, so the simulation can't see them. Steps also need to stay finished once done ("light the LED", then "take the wire out"), which a checklist that re-evaluates everything every tick can't express.

## Options
1. *Keep checks circuit-only;* teach the board with text and figures alone. Keeps the rule pure, but beginners never practise pointing at holes or pressing Run with feedback, which is what the product owner asked for.
2. *Let the UI tick steps directly* (a button handler marks a step done). Simple, but lesson logic leaks into components, isn't testable headless, and fixtures can't replay it.
3. *Pass app events to the pure evaluator as data.* The session records what the player did (highlighted holes, actions, Next presses, failure events) in an `AppEvents` value; a pure step machine in `src/lessons/steps.ts` reads it alongside the snapshot. Fixtures replay the same events headless.

## Decision
Option 3.
- `EvalContext` gains optional `events: AppEvents`. New check kinds `point`, `action` and `info` read only events; `damaged` reads the snapshot and failure events.
- These kinds are allowed **only** at the top level of a `steps` lesson; the validator rejects them in checklists and inside `all` / `any` / `conditional`. They never look at where parts are, so "never by layout" still holds.
- A steps lesson evaluates only its current step; finished steps stay finished for the attempt.
- Damage a `damaged` step asked for is *expected* and costs no star.

## Consequences
- The evaluator stays pure and Node-testable; step fixtures replay `events` through the same `step()` the app uses.
- The store and editor emit a small set of action events (`onAction`); new actions are a schema change.
- `point` settles on wall-clock time, not sim time, so it works while stopped; tests inject `now`.
- Risk: authors overuse app-event steps instead of circuit checks. Mitigation: they're limited to steps lessons, and the "Writing for beginners" checklist asks that every building step be checked by the circuit. Revisit if steps lessons spread beyond Chapter 1 and 2.1–2.2.
