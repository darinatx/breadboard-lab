# ADR-011: UI built from shared tokens and components, enforced by a lint

- **Status:** Accepted (2026-12-15)
- **Date:** 2026-12-15
- **Requirements affected:** REQ-UI-001…009

## Context
Each panel was styled on its own as the phases added them. `src/ui/app.css` (about 1,580 lines) now has 19 font sizes, 11 corner radii and about 40 hard-coded colors, and the same idea (a setting, a reading, a status) looks different in each panel. The product owner found several screens awkward or ugly. Upcoming phases add many screens (lessons, sandbox, scope), so the drift would grow.

## Options
1. **Fix screens one by one.** Cheap now, but nothing stops the drift returning.
2. **Adopt a component library or CSS framework** (e.g. a utility framework). Consistent, but a new dependency and build step, a large rewrite, and its look still has to be tuned to the app.
3. **Our own small token set and component classes, plus a lint.** Tokens as CSS custom properties in `:root`, a short list of component classes and Preact components, a written guideline, and a check script that fails the build on raw values.

## Decision
Option 3. Tokens live in `:root` of `src/ui/app.css`; components are the ones listed in `specs/ui-guidelines.md` §3; `scripts/ui-lint.ts` runs in `npm run check` and rejects raw colors and sizes in UI CSS (part visuals and breadboard colors are exempt). The guidelines are a spec: changing them follows the same changelog rule.

## Consequences
- Every new screen starts from the same pieces, and reviews have a checklist.
- A one-time clean-up (Phase 4b) touches most UI CSS; E2E selectors that rely on class names may need updating.
- The lint is deliberately simple (pattern matching); a justified exception is marked `/* ui-lint: allow — reason */`.
- Revisit if a light theme or a second visual style is needed: the color roles already allow it.
