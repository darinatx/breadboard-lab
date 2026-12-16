# Phase 0 — Foundation: Tasks

**Status:** Complete (2026-12-14)
**Design:** [architecture.md](../architecture.md), ADR-001…008
**Last updated:** 2026-12-14

## Changelog
| Date | Change | Reason |
|---|---|---|
| 2026-12-14 | Initial list | Phase 0 approved |

- [x] **T1 — Repo and app shell**
  - `git init`; `package.json`; Vite + TypeScript (strict) + Preact; `index.html` with mobile viewport meta; minimal responsive shell showing "Breadboard Lab".
  - REQs: REQ-NFR-001, REQ-NFR-006
- [x] **T2 — Lint, format, type-check, boundaries**
  - ESLint (flat config, typescript-eslint) with `no-restricted-imports` boundary rules; Prettier; `tsconfig.json` (app, DOM) and `tsconfig.pure.json` (no DOM) ; `npm run check`.
  - REQs: REQ-NFR-001, REQ-NFR-002, REQ-NFR-003
  - Tests: `tests/unit/boundaries.test.ts`, `tests/unit/purity.test.ts`
- [x] **T3 — Vitest**
  - `vitest.config.ts`, `npm test`.
  - REQs: REQ-NFR-004
- [x] **T4 — Playwright with desktop and mobile-touch projects**
  - `playwright.config.ts`, Chromium, dev server; `tests/e2e/shell.spec.ts`.
  - REQs: REQ-NFR-004, REQ-NFR-006
- [x] **T5 — Traceability script**
  - `scripts/trace.ts`, `npm run trace`.
  - REQs: REQ-NFR-005
  - Tests: `tests/unit/trace.test.ts`
- [x] **T6 — Scaffold test and gate run**
  - `tests/unit/scaffold.test.ts` (check script composition); run check, test, e2e, trace; update traceability table and roadmap.
  - REQs: REQ-NFR-001
