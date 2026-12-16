# ADR-001: SVG for the board, with a canvas overlay for effects

- **Status:** Accepted (2026-12-14)
- **Date:** 2026-12-14
- **Requirements affected:** REQ-BB (rendering, zoom/pan, hover highlight, leg insertion), REQ-INT (drag/drop), REQ-UX (glow, smoke), REQ-PERF

## Context
The board must look crisp at any zoom, support smooth drag/drop of parts and wires, highlight connected holes on hover, show legs inserted into holes, and animate effects (LED glow, smoke, sparks). A full board has ~830 holes; a heavy sandbox circuit has 100+ parts and similar numbers of wires. Target: 60 fps on a mid-range laptop and a tablet.

## Options

| | SVG | Canvas 2D | WebGL (e.g. PixiJS) |
|---|---|---|---|
| Crisp zoom | Native (vector, one viewBox transform) | Must redraw at device-pixel scale on every zoom | Must manage resolution / re-rasterize text |
| Hit-testing & events | DOM events per element; accessible | Manual | Manual (library helps) |
| Styling (glow, bands, wire colors) | CSS + SVG filters | Manual drawing code | Shaders / filters |
| Accessibility & E2E testability | Elements are inspectable; Playwright can target them | Opaque bitmap | Opaque |
| Many short-lived particles | Slow (DOM churn) | Fast | Fastest |
| Dependency weight | None | None | Large |

## Decision
Render the board, parts, wires and highlights in **SVG**, with all geometry in board units (1 unit = 1 hole pitch) under a single viewBox transform for zoom and pan. Use a **transparent `<canvas>` overlay**, kept aligned with the SVG transform, for particle effects (smoke, sparks) and optional current-flow dots.

Performance measures:
- The hole grid is a static, memoized layer that never re-renders.
- Hover and drop targets use math hit-testing (`board.holeAt(x, y)`), not one listener per hole.
- Highlights draw into a separate small layer (only the highlighted holes).
- Pan/zoom changes one `transform` attribute; during gestures, expensive filters (glow blur) may be simplified.

## Consequences
- ✅ Crisp at any zoom with no resolution management; text (resistor values, labels) stays sharp.
- ✅ Parts are DOM elements: easy styling, accessible names, Playwright can assert on them (helps REQ-BB hover-highlight E2E).
- ✅ No rendering dependency.
- ⚠️ SVG filter-based glow can be costly with many lit LEDs; mitigation: radial-gradient glow instead of blur filters, measured in Phase 9.
- ⚠️ Two rendering surfaces must stay in sync on pan/zoom; covered by one shared transform source in the store.
- Revisit if the Phase 9 benchmark (100+ parts at 60 fps) fails after optimization; the fallback is moving the parts layer to Canvas while keeping SVG for UI overlays.
