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

## Delegating work by effort level

The main session plans, keeps the phase gates, talks to the product owner and runs demos. It hands substantial work to one of the agents in `.claude/agents/`, each of which runs at a fixed effort level. Choose without asking:

| Agent | Effort | Use for |
|---|---|---|
| `sim-engineer` | xhigh | Anything under `src/sim/`; writing or changing an ADR; architecture across sim/worker/store; debugging after a first fix attempt failed |
| `phase-builder` | high | Drafting requirements, design or task specs; test-first implementation of approved tasks outside `src/sim/`; new UI components; new parts that need real modelling; store, worker, protocol or save-format changes |
| `chore-runner` | medium | Lint and type fixes, REQ ID renames, spec status and changelog updates, small UI tweaks the guidelines already decide, a part that copies an existing one |

Rules for delegating:
- If the work spans tiers, use the higher one, or split it into separate briefs that don't touch the same files.
- Do it yourself, without delegating: quick questions, reading a few files, edits of a few lines, git work, and demo or exit-review walkthroughs (these go one step per turn with the product owner).
- The brief names the phase, the spec files and the task IDs, and says what done looks like. Don't paste spec content; the agent reads it.
- Approval gates stay here. A subagent drafts a spec or implements tasks within a gate; the main session then reviews the result, checks `npm run check` itself, and stops for the product owner's approval where CLAUDE.md requires it.
- If an agent reports that a spec looks wrong, or `chore-runner` reports a task is beyond it, take that to the product owner or re-brief the next tier up. Don't let the agent push through.
- In the message before each delegation, say in one line which agent you're using and why.
