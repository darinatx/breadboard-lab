# ADR-014: Board layering and wire routing

- **Status:** Accepted (2026-12-16)
- **Date:** 2026-12-16
- **Requirements affected:** REQ-LAY-001…011

## Context
Phase 5b must guarantee that no part body hides a leg end or wire end, lift a focused item above the rest, and route wires along rows and columns around bodies. Today each part's visual draws its body and its leg ends together inside one group, in document order, and nothing outside a visual knows where its body is. Wires are straight lines with optional hand-placed bends.

## Options
**Ends above bodies**
1. Draw each part twice (once with ends hidden, once with only ends). Needs every visual to support two modes.
2. A generic ends layer: one dot per pin and wire end, drawn at the hole after all bodies; the visuals' own leg-end dots are hidden in the body layer but keep their hit regions. Visuals don't change, and the guarantee holds by construction.
3. Sort parts so bodies never cover other parts' legs. Impossible in general when bodies overlap.

**Knowing where bodies are**
1. Measure the rendered SVG (`getBBox`). Needs a DOM, so the router and lesson tests couldn't be pure.
2. Each visual declares `bodyRects(pins, part)` in board units. Pure and testable; one more function per part kind, checked by the conformance test.

**Routing**
1. Straight lines only, with Tidy straightening bends. Doesn't avoid bodies.
2. A* on the hole grid with direction in the state (bend penalty) and crossing costs. The grid is small (about 64 × 18), so it is fast enough to run on every new wire.
3. A general orthogonal-connector library. More than we need, and a dependency in pure code.

## Decision
A fixed layer stack in `BoardSvg` with a generic ends layer (option 2), `bodyRects` on every visual (option 2), and A* on the hole grid in pure `src/circuit/route.ts` (option 2), which takes plain rectangles so `circuit/` keeps no render imports.

## Consequences
- Every new part kind must provide `bodyRects`; the conformance test enforces it.
- Visuals can no longer rely on drawing on top of another part's legs.
- Routing is visual only, so it can never change a circuit; a property test compares netlists before and after Tidy.
- If boards get much bigger (backlog: multiple boards), A* may need a coarser grid or a cache; revisit then.

## Amendment 2026-12-16
Routing changed from A* on the hole grid (row-and-column runs) to a shortest path over a visibility graph: the two ends plus the corners of every body (grown by the clearance) and occupied hole. Routes are straight when nothing is in the way and otherwise bend just past corners, at any angle. Product owner, after the exit-review demo: right-angle routes covered lines of free holes and took long detours. Routing stays pure in `src/circuit/route.ts` and visual only. Phase 5b design §5 has the details.
