# Breadboard Lab — working rules

This project is **spec-driven**. Specs in `/specs` are the source of truth.

- At the start of every session, read `specs/roadmap.md` to confirm the current phase and status.
- Do not write implementation code for anything not covered by an approved spec.
- Phase gates: requirements → stop for approval → design → stop for approval → tasks (summarize, then proceed) → implement test-first → exit review with a runnable demo → stop for approval.
- If implementation shows a spec is wrong: stop, update requirements → design → tasks first, log the change in the file's changelog, then continue. Never silently diverge.
- Phase order or scope changes go in `roadmap.md` first and need the product owner's approval.
- Significant architectural choices get an ADR in `specs/decisions/` (template in `specs/templates/adr.md`).
- Every test title references at least one REQ ID, e.g. `it('REQ-BB-003: …')`.
- `npm run check` must pass at every gate; every Must requirement needs at least one passing test.
- `src/sim/` must never import UI, store, worker or DOM code.
- Each component kind is one folder in `src/parts/<kind>/` (def, model, visual, tests); nothing outside `parts/` imports a specific part (ADR-006).
- Every UI must work by touch on a phone in portrait; every E2E spec runs in both the desktop and mobile-touch Playwright projects (ADR-008).
- UI follows `specs/ui-guidelines.md` (tokens, components, checklist); `npm run check` rejects raw colors and sizes in UI CSS. A new kind of UI component is added to the guidelines first (ADR-011).
- Every exit review shows each new or changed surface at 1280 × 800 and 375 × 812, checked against the guidelines' checklist.
