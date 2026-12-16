# Breadboard Lab

A breadboard simulator and electronics course that runs in the browser, on a desktop or a phone. You place real-looking parts on a breadboard, wire them up, press **Run**, and a circuit simulator decides what happens: LEDs light, meters read real values, and parts that get too much current fail and tell you why.

There is no backend: everything, including the simulation, runs in the page.

## What works today

- **Breadboard:** a full-size board with power rails, zoom and pan, and connection highlighting.
- **Parts:** 9 V and AA batteries, resistors (61 values), LEDs in several colors, diodes, a fuse, slide switches and pushbuttons.
- **Simulation:** a DC circuit solver in a Web Worker that never blocks the page.
- **Building:** place, move, rotate and delete parts; draw, bend and recolor wires; undo and redo. Everything works by mouse, by keyboard and by touch.
- **Multimeter:** volts, amps, ohms and continuity, with probes you put in holes.
- **Failures:** LEDs burn out, resistors overheat, fuses blow, and a card explains what went wrong.
- **Lessons:** 19 guided lessons in four chapters, checked by the simulation:
  1. **The breadboard:** first light, wires, rails, polarity and why the resistor is there.
  2. **Measuring:** volts, amps, choosing a resistor, bright but safe.
  3. **Series and parallel:** resistors and LEDs.
  4. **Switches and logic:** pushbuttons, slide switches, OR and AND.

Next on the [roadmap](specs/roadmap.md): tidier boards (Phase 5b), then a sandbox with saving and sharing, capacitors and an oscilloscope, transistors and ICs, and microcontrollers programmed with blocks.

## Getting started

Requires **Node 22.18 or newer** (the scripts in `scripts/` run TypeScript directly).

```bash
npm install
npx playwright install chromium   # once, for the end-to-end tests
npm run dev                        # then open the URL it prints
```

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Start the dev server |
| `npm run build` | Type-check and build into `dist/` |
| `npm run preview` | Serve the production build |
| `npm run check` | Lint (including module-boundary rules), format check, UI token lint, and type-check |
| `npm test` | Unit tests (Vitest) |
| `npm run e2e` | End-to-end tests (Playwright), in a desktop and a mobile-touch project |
| `npm run trace` | Requirement → test traceability report |
| `npm run sim:demo` | Solve the reference circuits and print expected vs simulated values |
| `npm run lessons:schema` | Regenerate the lesson JSON schema |

Development-only page: `/dev/sim-harness.html` drives the simulation worker directly (used by the E2E tests).

## How the project is organized

```
src/
  sim/        circuit solver: pure TypeScript, no UI, store, worker or DOM imports
  worker/     runs the simulation off the main thread
  circuit/    the circuit document, board geometry and netlist
  parts/      one folder per part kind: def, model, visual and tests
  catalog/    finds the parts and their variants
  render/     SVG drawing of the board, parts and wires
  interact/   pointer, touch and keyboard gestures
  store/      app state (Preact signals), undo and redo
  lessons/    lesson loading, validation and goal checking
  ui/         the Preact components
content/lessons/  the lessons, as JSON
specs/            requirements, designs, ADRs, roadmap, UI guidelines
tests/e2e/        Playwright tests
```

**Adding a part:** create `src/parts/<kind>/` with `def.ts` (`definePart`), `model.ts` (`defineModel`) and `visual.tsx` (`defineVisual`). The catalog finds it automatically, and a conformance test checks it. Nothing outside `parts/` imports a specific part ([ADR-006](specs/decisions/ADR-006-part-folders.md)).

**Adding a lesson:** write a JSON file in `content/lessons/`, list it in `index.json`, and follow [`docs/lesson-schema.md`](docs/lesson-schema.md). The content tests check the writing rules, and every lesson must be solved by at least two layout fixtures.

## How it's built

The project is **spec-driven**: every feature starts as numbered requirements in [`specs/`](specs/), then a design, then tasks, then test-first code. Every test names the requirement it covers, and `npm run trace` reports any requirement without a test. Start with [`specs/roadmap.md`](specs/roadmap.md) and [`specs/product.md`](specs/product.md); significant choices are recorded as [ADRs](specs/decisions/).

Stack: TypeScript, Vite, Preact with signals, SVG rendering, a Web Worker for the simulation, Vitest and Playwright.
