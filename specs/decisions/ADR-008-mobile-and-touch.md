# ADR-008: Mobile-first responsive layout and touch interaction

- **Status:** Accepted (2026-12-14)
- **Date:** 2026-12-14
- **Requirements affected:** REQ-MOB (all), REQ-INT, REQ-INS, REQ-LES (HUD), REQ-PERF, GAC-6

## Context
Phones in portrait must be fully supported for lessons and the sandbox. A full-size breadboard is ~65 holes long, so on a 390 px wide phone each hole is ~5 px at fit-to-screen — far too small to tap. Panels that sit beside the board on desktop (parts bin, inspector, multimeter, lesson HUD, block editor) don't fit beside it on a phone. Hover doesn't exist on touch.

## Options
1. **Desktop-first, adapt later** (Phase 9). Cheapest now, but every interaction built in Phases 1–8 would assume hover, precise pointers and side panels, and would need reworking.
2. **Separate mobile UI.** Two UIs to build and test.
3. **One responsive UI, designed touch-first,** with mouse and keyboard enhancements.

## Decision
Option 3, applied from Phase 1.

**Layout:** breakpoints on the app container's width:
- *Phone* (< 600 px): board fills the screen; a bottom toolbar holds the main tools; every panel is a **bottom sheet** with peek, half and full heights. Only one sheet is open at a time.
- *Tablet* (600–1024 px): one docked side panel plus sheets.
- *Desktop* (> 1024 px): docked side panels as in the original design.

**Precision on small screens:**
- Editing works zoomed in: zoom is unlimited up to ~12× and pinch-to-zoom is fast. When a drag starts at a zoom where holes are < 44 px apart, the app auto-zooms around the finger.
- While dragging a part, wire end or probe, its ghost is drawn **offset above the finger** with a **magnifier loupe** showing the target hole; it snaps to the nearest valid hole and highlights the strip it would join.
- Tap a part in the parts bin, then tap the board to place it, as an alternative to dragging.

**Gestures:** one finger on empty board pans; two fingers pinch-zoom and pan; one finger on a part drags it; press-and-hold opens the part's context menu and shows connected holes (the touch equivalent of hover); double-tap zooms to fit.

**Platform details:** Pointer Events for all input; `touch-action: none` on the board only; `100dvh` and safe-area insets; state survives orientation change; no hover-only features.

**Testing:** Playwright runs every E2E spec in a desktop project and a mobile-touch project (390 × 844, `hasTouch`, mobile user agent) from Phase 1 onward (GAC-6). Real-device checks on iOS Safari and Android Chrome happen at Phase 9.

## Consequences
- ✅ Touch is never an afterthought; each phase's exit already covers phones.
- ✅ One codebase and one set of tests.
- ⚠️ Every phase carries a bit more UI work (sheets, gestures). Accepted by the product owner.
- ⚠️ Playwright touch emulation doesn't fully reproduce real-device behavior (e.g. iOS Safari quirks); covered by a manual real-device checklist at Phase 9.
- ⚠️ Performance on mid-range phones is the tightest budget; SVG layer simplification during gestures (ADR-001) matters more.
