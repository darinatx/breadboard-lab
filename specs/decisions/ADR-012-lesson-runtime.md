# ADR-012: Lesson runtime — pure evaluator on the main thread, schema from one declaration

- **Status:** Accepted
- **Date:** 2026-12-15
- **Requirements affected:** REQ-LES-001, REQ-LES-003, REQ-LES-004, REQ-LES-005, REQ-LES-007, REQ-LES-014

## Context
Phase 5 checks lesson objectives against what the simulation does. Two choices shape the code: **where** evaluation runs (the simulation is in a Web Worker, ADR-002; the UI and store are on the main thread), and **how** lesson files are validated. Architecture §4.6 asks for a JSON Schema "generated from these types", but the project has only two runtime dependencies (Preact, signals) and no schema tooling.

Evaluation needs the lesson, the role binding, the input history, hint use and failure events: mostly main-thread state. Snapshots are small (tens of parts) and already arrive on the main thread about 20 times a second.

## Options
**Where evaluation runs**
1. *In the worker,* next to the engine. Evaluation sees every timestep, but the worker would need the lesson, inputs and hint state, a second message protocol, and the worker would grow a dependency on lesson logic.
2. *On the main thread, from snapshots.* The pure evaluator runs in a store effect per snapshot. Settling at 0.5 s is far coarser than the snapshot interval (≤ 50 ms), so nothing is missed. No protocol change.

**Validation**
1. *Ajv + a TypeScript-to-JSON-Schema generator.* Standard, but adds about 120 kB of runtime and a build step, for one small format.
2. *Hand-written types, validator and schema.* No dependencies, but three copies that can drift.
3. *One declaration* (a small builder: `obj`, `str`, `num`, `arr`, `union`, `lit`) that infers the TypeScript type, validates at runtime with field paths in errors, and emits `lesson.schema.json`. About 200 lines, no dependency, one source of truth; a test fails if the checked-in schema is stale.

## Decision
- Evaluation runs **on the main thread** in `src/store/lessonSession.ts`, calling pure functions in `src/lessons/`, which import `board`, `circuit`, `catalog` and `core`, and `sim` types only. Lint puts `src/lessons/**` in the pure zone.
- The engine adds `pinNodes` to each `PartReading` so topology checks (series, parallel) come from the snapshot instead of a second netlist build.
- Lesson validation uses **one declaration** (option 3) in `src/lessons/schema.ts`. Catalog and role checks that a JSON Schema can't express run after it in `load.ts`.
- Solution fixtures run headless in Vitest against the real engine using `advance(dt)`, through the same `step` function the app uses.

## Consequences
- Lesson logic is testable in Node with no worker, store or DOM, and deterministic.
- The worker stays unchanged apart from `pinNodes`.
- If a later objective needs sub-tick timing (Phase 7a `frequency`), it may need data from the worker (for example a per-part on/off edge log in the snapshot). Revisit then; the evaluator's inputs can grow without moving it.
- The schema builder is ours to maintain. If lesson files grow much richer (Phase 8 programs), reconsider Ajv.
