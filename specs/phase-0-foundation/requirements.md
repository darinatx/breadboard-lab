# Phase 0 — Foundation: Requirements

**Status:** Approved 2026-12-14 (derived from the approved Phase 0 exit criteria in [roadmap.md](../roadmap.md#phase-0--foundation--specs) and [architecture.md](../architecture.md) §2.1, §9)
**Last updated:** 2026-12-14

## Changelog
| Date | Change | Reason |
|---|---|---|
| 2026-12-14 | Initial version | Give the scaffold's checks traceable IDs |
| 2026-12-19 | REQ-NFR-005: Musts of a phase not yet started (no `tasks.md`) are listed as planned and don't fail the trace. | Phase 7a's PR committed Phase 7a2's approved requirements before that phase started; CI failed on them |

## Scope
The repository scaffold: build, lint/format/type-check, test harnesses, module-boundary enforcement, traceability tooling and an empty responsive app shell. No product features.

## Requirements

### REQ-NFR-001 — One command checks code quality
- **Priority:** Must
- **Statement:** The system shall provide `npm run check`, which runs ESLint, a Prettier format check, and TypeScript type-checking for the app and for the pure modules, and exits non-zero if any of them fails.
- **Acceptance criteria:**
  - **Given** the scaffold, **when** `npm run check` runs, **then** it exits 0.
  - The `check` script invokes `eslint`, `prettier --check`, `tsc -p tsconfig.json` and `tsc -p tsconfig.pure.json`.

### REQ-NFR-002 — Pure modules cannot import UI code
- **Priority:** Must
- **Statement:** If a file in `src/core`, `src/board`, `src/catalog`, `src/sim`, `src/mcu`, or a part's `def.ts`/`model.ts` imports from `store`, `render`, `ui`, `interact`, `audio`, `worker`, Preact, or a part `visual`, then lint shall report an error.
- **Acceptance criteria:**
  - **Given** a file at `src/sim/x.ts` importing `preact`, **when** linted, **then** a `no-restricted-imports` error is reported. Same for `../store/…` and `../ui/…`.
  - **Given** a file at `src/parts/led/model.ts` importing `./visual`, **then** an error is reported.
  - **Given** a file at `src/ui/x.tsx` importing `preact`, **then** no boundary error is reported.
  - **Given** a file outside `src/parts` and `src/catalog` importing `../parts/led/def`, **then** an error is reported (ADR-006).

### REQ-NFR-003 — Pure modules compile without browser APIs
- **Priority:** Must
- **Statement:** The system shall type-check pure modules against a configuration with no DOM library, so use of `document`, `window` or other browser globals fails type-checking.
- **Acceptance criteria:**
  - **Given** a pure-module file using `document`, **when** checked with `tsconfig.pure.json` settings, **then** tsc fails with "Cannot find name 'document'".
  - **Given** a pure-module file using only ES features, **then** tsc passes.

### REQ-NFR-004 — Test harnesses for unit and E2E on desktop and phone
- **Priority:** Must
- **Statement:** The system shall provide `npm test` (Vitest) and `npm run e2e` (Playwright), where Playwright runs every spec in a `desktop` project and a `mobile-touch` project (390 × 844, touch, mobile user agent).
- **Acceptance criteria:**
  - `npm test` runs and passes.
  - **Given** the app shell, **when** `npm run e2e` runs, **then** a spec that loads the app and sees the "Breadboard Lab" heading passes in both projects.

### REQ-NFR-005 — Traceability report
- **Priority:** Must
- **Statement:** The system shall provide `npm run trace`, which lists every requirement ID from `specs/phase-*/requirements.md` with its priority and the test files that reference it, lists test titles that contain no REQ ID, and exits non-zero if a Must requirement has no test or a test title has no REQ ID. A phase not yet started (its folder has no `tasks.md`) lists its untested Musts as *planned*; they don't fail the trace.
- **Acceptance criteria:**
  - **Given** requirements text with a Must requirement and test source referencing it, **then** the report marks it covered.
  - **Given** a Must requirement no test references, **then** it is reported as uncovered and the exit code is 1.
  - **Given** a test `it('does a thing')` with no REQ ID, **then** it is reported.
  - **Given** an untested Must in a phase folder with no `tasks.md`, **then** it is reported as planned and the exit code stays 0.

### REQ-NFR-006 — Responsive app shell
- **Priority:** Should
- **Statement:** The app shell shall render without horizontal scrolling at viewport widths from 360 px up, and set a mobile viewport meta tag.
- **Acceptance criteria:**
  - **Given** a 360 px wide viewport, **when** the app loads, **then** `document.documentElement.scrollWidth` ≤ the viewport width.

## Traceability

| REQ ID | Priority | Design | Tasks | Tests | Status |
|---|---|---|---|---|---|
| REQ-NFR-001 | Must | architecture §9 | T1, T2, T6 | `tests/unit/scaffold.test.ts`; `npm run check` exits 0 (2026-12-14) | Passing |
| REQ-NFR-002 | Must | architecture §2.1, ADR-006 | T2 | `tests/unit/boundaries.test.ts` | Passing |
| REQ-NFR-003 | Must | architecture §2.1 | T2 | `tests/unit/purity.test.ts` | Passing |
| REQ-NFR-004 | Must | architecture §9, ADR-008 | T3, T4 | `tests/e2e/shell.spec.ts` (desktop + mobile-touch), `tests/unit/scaffold.test.ts` | Passing |
| REQ-NFR-005 | Must | architecture §9 | T5 | `tests/unit/trace.test.ts` | Passing |
| REQ-NFR-006 | Should | ADR-008 | T1, T4 | `tests/e2e/shell.spec.ts` | Passing |
