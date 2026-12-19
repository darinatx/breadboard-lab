# Breadboard Lab — Architecture

**Status:** Approved 2026-12-14 (Phase 0) · living document
**Last updated:** 2026-12-15

## Changelog
| Date | Change | Reason |
|---|---|---|
| 2026-12-14 | Initial draft | Phase 0 |
| 2026-12-14 | Components become self-registering part folders (`src/parts/`); new `mcu/` module and mixed-signal co-simulation (§5.5); mobile-first interaction and layout (§7); Playwright desktop + mobile projects. | Product owner request: extensible components, microcontrollers, phone support |
| 2026-12-14 | New pure module `src/circuit/` holds the circuit document types (was `store/`); batteries modelled as Norton equivalents; diode/LED series resistance via an internal node; the engine learns conducting paths from each part (`Device.paths`). | Phase 2 design (approved) |
| 2026-12-15 | Lessons (§4.6): steps lessons, step-only check kinds (`info`, `point`, `action`, `damaged`) read app events passed in as data (ADR-013); board figures. | Phase 5 design amendment 1 (approved) |
| 2026-12-15 | Lessons (§4.6): roles declared per lesson, `meter-reading` and `connection` objectives, conditional cases over inputs, `frequency` reserved for Phase 7a; role binding resolved (§8 Q5); `lessons/` is pure and evaluated on the main thread from snapshots (ADR-012); snapshots carry `pinNodes`. | Phase 5 design (approved) |
| 2026-12-14 | Circuit document gains wire `color` and `bendPoints`, part `rotation`, required `label` and optional battery `body` (§4.3); parts declare footprints and label prefixes; edits go through pure commands in `circuit/commands.ts`; the multimeter is simulated in the worker as hidden instrument parts with power on/off and protocol v2 (ADR-009); snapshots carry a `meter` reading (§4.5). | Phase 3 design (approved) |
| 2026-12-14 | Visual registry moved from `catalog/` to `render/` so `catalog/` stays pure and lint-enforceable. | Found while writing the Phase 0 boundary lint rules |
| 2026-12-19 | §9 Traceability: Musts of a phase not yet started (no `tasks.md`) are listed as planned, not failures. | CI failed on Phase 7a2's approved, unstarted requirements |

Related decisions: [ADR-001 Rendering](decisions/ADR-001-rendering-svg.md) · [ADR-002 Simulation in a Web Worker](decisions/ADR-002-simulation-web-worker.md) · [ADR-003 Numerical methods](decisions/ADR-003-numerical-methods.md) · [ADR-004 State & undo](decisions/ADR-004-state-store-and-undo.md) · [ADR-005 UI framework](decisions/ADR-005-ui-framework.md) · [ADR-006 Part folders](decisions/ADR-006-part-folders.md) · [ADR-007 Microcontroller runtime](decisions/ADR-007-microcontroller-runtime.md) · [ADR-008 Mobile & touch](decisions/ADR-008-mobile-and-touch.md)

---

## 1. Principles

1. **The simulation is the source of truth.** Lessons, instruments, the inspector and failure visuals all read simulation results. Nothing fakes a reading.
2. **Pure core, thin shell.** Board connectivity, the simulation engine, failure physics, objective evaluation and save migrations are pure TypeScript with no DOM access, so they run in Node under Vitest and in a Web Worker.
3. **Data over code.** Components, lessons and the board layout are data. Adding a resistor value or a lesson needs no code change; a new *kind* of electrical behavior does.
4. **The circuit document is the one thing we save.** Everything else (netlist, layout geometry, simulation state) is derived from it.
5. **Never crash on user wiring — or user programs.** Every engine entry point returns a result type; bad circuits produce diagnostics, not exceptions. Microcontroller programs run under an instruction budget in simulated time, so they cannot hang anything.
6. **One component, one folder.** Everything about a component kind lives in its part folder and registers itself. The engine, renderer and UI never switch on component kind.
7. **Touch-first, works everywhere.** Every interaction is designed for a finger on a phone first, then enhanced for mouse and keyboard.

## 2. Module map

```
src/
  core/          Shared primitives: units, ids, Result<T,E>, math helpers, seeded RNG
  board/         Breadboard geometry, hole addressing, board nets, connectivity queries
  circuit/       Circuit document types and a builder for tests/demos (pure)
  parts/         One folder per component kind (ADR-006)
    resistor/
      def.ts         Definition data: pins, params, variants (E12 values), ratings, failure, category
      model.ts       Electrical model: stamps, limiting, state, readings   (pure, no UI)
      visual.tsx     SVG rendering of the part (incl. damage looks)        (UI side)
      resistor.test.ts
    led/ battery/ … mcu-uno/ …
  catalog/       Pure registries built from parts/*: defs and models (the visual registry lives in render/)
  sim/           Simulation engine — ZERO UI deps
    netlist/       Circuit document → Netlist (node merging, ground selection)
    mna/           Matrix assembly, LU solver
    analysis/      Operating point, transient stepping, convergence fallbacks
    thermal/       Ratings, stress, thermal accumulation, damage transitions  (Phase 4)
    measure/       Virtual instrument math: voltmeter, ammeter, ohmmeter, probes
    cosim/         Mixed-signal scheduler that steps digital devices alongside the analog solver (Phase 8)
  mcu/           Microcontroller runtime — ZERO UI deps (Phase 8, ADR-007)
    ir/            Program format shared by blocks and future languages
    compile/       Block workspace → IR
    vm/            IR interpreter with sim-time cost model and instruction budget
    boards/        Board pin maps and peripherals (GPIO, PWM, ADC, serial)
  worker/        Web Worker host + typed message protocol around sim/ and mcu/
  store/         Central app store: circuit document, UI state, commands, undo/redo
  render/        SVG board, parts, wires, highlights; canvas effects overlay
  interact/      Pointer/touch/keyboard tools: place, wire, select, probe, pan/zoom
  lessons/       Lesson schema, loader/validator, objective evaluator, hints, mistake detectors
  persist/       localStorage saves, JSON export/import, URL share, schema migrations
  audio/         Synthesized sound effects, buzzer tone, mute
  ui/            App shell and panels: parts bin, inspector, multimeter, scope, lesson HUD,
                 block editor (Phase 8); responsive layouts and bottom sheets
  main.ts
content/
  lessons/       Lesson data files (JSON), one per lesson, plus chapter index
docs/
  lesson-schema.md  Authoring guide for lesson files (Phase 5)
tests/
  e2e/           Playwright specs
  fixtures/      Reference circuits, lesson solution layouts
```

### 2.1 Dependency rules (enforced by ESLint `import/no-restricted-paths`)

```
            ┌───────────── ui ──────────────┐
            │    interact   render   audio  │
            └───────┬──────────┬────────────┘
                    ▼          ▼
     lessons ──► store ◄── persist
        │          │
        ▼          ▼
      worker ──► sim ──► catalog ──► parts/*/{def,model} ──► board ──► core
        │         ▲
        └──► mcu ─┘ (sim/cosim talks to mcu through the DigitalDevice interface)

      render (visual registry) ──► parts/*/visual
```

- `core` depends on nothing.
- `board`, `catalog`, `sim`, `mcu` and each part's `def.ts`/`model.ts` are pure. **They must not import `store`, `render`, `ui`, `interact`, `audio`, `worker` or any DOM/browser API.**
- A part's `visual.tsx` may import `render` helpers; nothing pure may import a `visual.tsx`. The worker bundle loads only the def and model registries, so visuals never ship into the worker.
- Nothing outside `parts/` may import a specific part folder; everything goes through `catalog` registries.
- `lessons` is pure: it evaluates objectives against plain `SimSnapshot` objects, may import `core`, `board`, `circuit`, `catalog` and `sim` *types* only, and is driven from the store on the main thread (ADR-012).
- `persist` imports `store` types and does migrations as pure functions; only its thin adapter touches `localStorage`/`location`.
- Only `ui`, `render`, `interact` and `audio` touch the DOM.

## 3. Data flow

```
user input ─► interact ─► store.dispatch(command) ─► CircuitDocument (immutable, versioned)
                                     │
                                     ├─► render (SVG reflects document + latest snapshot)
                                     │
                                     └─► worker.postMessage({type:'load', doc})
                                               │   sim/netlist → sim/analysis → sim/thermal
                                               ▼
                         worker.postMessage({type:'snapshot', SimSnapshot}) at ≤ 60 Hz
                                               │
                     store.latestSnapshot ◄────┘
                           │
                           ├─► render (LED glow, damage visuals, stress overlay)
                           ├─► ui (inspector, multimeter, scope traces)
                           ├─► lessons (objective evaluation, mistake detection)
                           └─► audio (pops, sizzles, buzzer)
```

- Edits that change topology (place, move, delete, wire) send a full new document; the worker rebuilds the netlist. Circuits are small (hundreds of pins), so rebuilds are cheap (target < 2 ms).
- Interactive inputs that don't change topology (button pressed, slider moved, switch toggled) send a small `setInput` message and keep the existing netlist and simulation state.
- Simulation state that must survive edits (capacitor charge, thermal heat, damage) is keyed by component id and carried over across netlist rebuilds where the component still exists.

## 4. Core data models

TypeScript sketches. Field names are indicative; each phase's `design.md` finalizes the types it introduces.

### 4.1 Board (`board/`)

Units: **1 board unit = 1 hole pitch (0.1 in / 2.54 mm).** All geometry is in board units; rendering scales via the SVG viewBox.

```ts
type Column = 'a'|'b'|'c'|'d'|'e'|'f'|'g'|'h'|'i'|'j';
type RailId = 'top+' | 'top-' | 'bottom+' | 'bottom-';

type HoleAddress =
  | { kind: 'strip'; row: number /* 1..63 */; col: Column }
  | { kind: 'rail'; rail: RailId; index: number /* 1..50 */ };

type HoleKey = string;            // canonical string: "a12", "top+:7"

interface BoardSpec {
  rows: 63;
  railHolesPerRail: 50;           // 10 groups of 5, as on a full-size 830-point board
  splitRails: boolean;            // if true, each rail is two board nets (indices 1–25, 26–50)
}

type BoardNetId = string;         // "strip:12:L", "strip:12:R", "rail:top+", "rail:top+:1"

interface Board {
  spec: BoardSpec;
  holes(): Iterable<HoleKey>;
  position(h: HoleKey): { x: number; y: number };   // board units
  holeAt(x: number, y: number, tolerance: number): HoleKey | null;   // math hit-test
  boardNetOf(h: HoleKey): BoardNetId;
  holesInBoardNet(n: BoardNetId): readonly HoleKey[];
}
```

Connected-hole highlighting at the board level uses `holesInBoardNet`. Once wires exist (Phase 3), highlighting extends across wires using the netlist's node merge.

### 4.2 Parts and the component catalog (`parts/`, `catalog/`)

Component kinds are **open**: a kind is just the id of a part folder. Registries are built at build time with Vite's `import.meta.glob` over `src/parts/*/def.ts`, `*/model.ts` and `*/visual.tsx`, so adding a folder is all it takes (ADR-006).

```ts
type ComponentKind = string;      // e.g. 'resistor', 'led', 'mcu-uno' — the part folder name

// parts/<kind>/def.ts
export default definePart({
  kind: 'resistor',
  variants: E12.map(r => ({ defId: `resistor-${r}`, name: formatOhms(r), params: { resistance: r } })),
  category: 'passive',
  pins: [...], ratings: {...}, failure: 'fail-open', description: '...',
  inspector: [{ key: 'current', label: 'Current', unit: 'A' }, ...],   // what the inspector shows
  inputs: [],                     // interactive controls (e.g. pushbutton press, LDR light slider)
});

// parts/<kind>/model.ts
export default defineModel({ kind: 'resistor', create(params): DeviceModel { ... } });

// parts/<kind>/visual.tsx
export default defineVisual({ kind: 'resistor', Body: ResistorSvg, legs: 'stretch' });
```

A catalog test checks every folder: def, model and visual all present, pins agree, ratings are positive, and the part simulates in a minimal test circuit without errors.

interface PinDef {
  id: string;                     // "anode", "cathode", "1".."8", "b", "c", "e"
  label: string;
  offset: { dx: number; dy: number };   // board units from the part origin, rotation 0
}

interface Ratings {
  maxCurrent?: number;            // A, continuous
  maxVoltage?: number;            // V
  maxPower?: number;              // W
  reverseBreakdown?: number;      // V
  thermal?: { tau: number; failAt: number };   // see §6; finalized in Phase 4
}

interface ComponentDef {
  defId: string;                  // "resistor-470", "led-red-5mm", "battery-9v"
  kind: ComponentKind;
  name: string;
  category: 'power' | 'passive' | 'semiconductor' | 'io' | 'ic' | 'wire';
  description: string;            // parts-bin hover text
  pins: PinDef[];
  footprint: 'fixed' | 'stretchable';   // stretchable: 2-lead parts whose legs bend to span holes
  params: Record<string, number | string>;   // e.g. { resistance: 470 }, { vf: 2.0, color: 'red' }
  ratings: Ratings;
  failure: FailureBehaviorRef;    // which failure behavior applies; visuals keyed by kind
  visual: VisualRef;              // SVG symbol id + color params (e.g. resistor bands derived from value)
  offBoard?: boolean;             // batteries/supplies sit off-board and connect via leads
}
```

Resistor color bands are derived from `params.resistance`; the readable text value comes from the same source.

### 4.3 Circuit document (`circuit/`) — the saved thing

```ts
interface CircuitDocument {
  schemaVersion: number;
  board: BoardSpec;
  parts: Record<PartId, PlacedPart>;
  wires: Record<WireId, Wire>;
  settings: { damageEnabled: boolean; ambientLight?: number; ambientTempC?: number };
}

interface PlacedPart {
  id: PartId;                     // stable, e.g. "p_7f3a"
  defId: string;
  label: string;                  // user-facing reference, e.g. "LED1", "R2"
  pinHoles: Record<string /* pinId */, HoleKey | null>;   // null = not inserted (dangling)
  rotation: 0 | 90 | 180 | 270;
  paramOverrides?: Record<string, number | string>;       // e.g. bench-supply voltage
  program?: McuProgram;           // microcontrollers only: { language: 'blocks', workspace: BlocksJson, ir: IrProgram }
}

interface Wire {
  id: WireId;
  from: HoleKey;
  to: HoleKey;
  color: WireColor;
  bendPoints: { x: number; y: number }[];   // board units; purely visual
}
```

Pin → hole mapping is stored explicitly (not just origin + rotation) so stretched two-lead parts and off-board leads are representable, and so connectivity never depends on render geometry.

Runtime-only state (not saved): input states (button pressed, slider values may be saved per lesson), damage state, thermal state, simulation time.

### 4.4 Netlist (`sim/netlist/`)

```ts
type NodeId = number;             // 0 = ground/reference

interface Netlist {
  nodeCount: number;
  ground: NodeId;
  nodeHoles: HoleKey[][];         // which holes each node contains (for highlighting & probing)
  devices: DeviceInstance[];
  diagnostics: Diagnostic[];      // e.g. floating parts, no source present
}

interface DeviceInstance {
  partId: PartId;
  model: ModelKind;               // resolved from ComponentDef.kind
  nodes: NodeId[];                // ordered per model's terminal order
  params: Record<string, number>;
}
```

Build steps: (1) union-find over board nets; (2) union wire endpoints; (3) assign each inserted pin to its node; (4) drop nodes with no device pins; (5) pick ground (§5.3); (6) emit devices. Parts with any pin not inserted are excluded and reported as a diagnostic.

### 4.5 Simulation snapshot (`sim/` → everyone)

```ts
interface SimSnapshot {
  seq: number;
  simTime: number;                // s
  status: 'ok' | 'not-converged' | 'no-circuit';
  nodeVoltages: Float64Array;     // indexed by NodeId
  parts: Record<PartId, PartReading>;
  events: SimEvent[];             // damage events, fuse blown, convergence warnings since last snapshot
  meter?: MeterReading;           // Phase 3: multimeter reading computed in the worker (ADR-009)
}

interface PartReading {
  pinVoltages: Record<string, number>;
  current: number;                // A, through the principal path (sign convention per model)
  power: number;                  // W dissipated
  stress: number;                 // max over ratings of value/rating (0..∞)
  damage: DamageState;
  complete: boolean;              // false → inspector shows "not a complete circuit"
  outputs?: Record<string, number>;   // model-specific: LED brightness 0..1, motor rpm, buzzer Hz
}

type DamageState =
  | { state: 'healthy' }
  | { state: 'stressed'; heat: number }
  | { state: 'failed'; mode: FailureMode; at: number; evidence: FailureEvidence };
```

`FailureEvidence` holds the numbers the "What happened?" card quotes (peak current, rating, ratio, duration).

### 4.6 Lessons (`lessons/`, `content/lessons/`)

```ts
interface Lesson {
  id: string;                     // "ch1-01-first-light"
  chapter: number;
  order: number;
  title: string;
  intro: Text;                    // **bold**, *italic*, [ROLE] chips, {{ROLE.value}} placeholders
  start: { doc: CircuitDocument; locked: string[]; meter?: MeterMode };
  roles: Record<string, { kind: string; part?: PartId }>;
  bin: { defId: string; max?: number }[];
  tools: { wire: boolean; meter: boolean };
  objectives: { id: string; text: Text; check: Objective }[];
  hints: [Hint, Hint, Hint & { ghost: { parts: PlacedPart[]; wires: Wire[] } }];
  detectors: DetectorId[];
  recap: Text;                    // "Why this works"
}

type Objective =
  | { kind: 'part-state'; role: string; state: 'lit'; value: boolean }
  | { kind: 'range'; quantity: 'current'; role: string; min: number; max: number }
  | { kind: 'range'; quantity: 'voltage'; plus: PinRef; minus: PinRef; min: number; max: number }
  | { kind: 'meter-reading'; mode: 'V' | 'A' | 'ohm'; min: number; max: number }
  | { kind: 'connection'; relation: 'series' | 'parallel'; roles: [string, string] }
  | { kind: 'connection'; relation: 'same-node'; pins: [PinRef, PinRef] }
  | { kind: 'conditional'; inputs: { role: string; key: string }[]; cases: { values: InputValue[]; then: Objective }[] }
  | { kind: 'no-damage' }
  | { kind: 'all' | 'any'; of: Objective[] };
// 'frequency' is reserved for Phase 7a.
```

Objectives reference parts by **role**, never by position. A role binds to its locked starting part, else to a part labelled with the role's name, else to whichever assignment of same-kind parts meets the most objectives (Phase 5 design §5.1). Probes are part pins (`"R1.a"`), never holes, so any layout passes. An objective must hold for 0.5 s of sim time before it ticks; conditional objectives tick once every case has been shown. Series and parallel checks use the snapshot's `pinNodes`.

Lesson files are validated at load and in CI by one declaration that also yields the TypeScript types and a JSON Schema (ADR-012).

**Steps lessons** (`mode: 'steps'`) show one objective at a time; a finished step stays finished. Their top-level checks may also be step-only kinds that read **app events** the session passes in as data, never the layout (ADR-013): `info` (the player pressed Next), `point` (the highlighted holes include or exclude given holes), `action` (run, stop, place, flip, delete, undo, open the bin or meter) and `damaged` (a role's part failed on purpose, costing no star). Steps may name board markers (holes, roles) and a board figure (Phase 5 design §10).

### 4.7 Saves (`persist/`)

```ts
interface SaveFile {
  format: 'breadboard-lab';
  schemaVersion: number;
  name: string;
  savedAt: string;                // ISO 8601
  circuit: CircuitDocument;
}
```

Migrations are pure `(n) → (n+1)` functions applied in sequence on load. URL sharing encodes a compacted `CircuitDocument` (deflate + base64url) in the URL fragment so nothing is sent to a server; circuits above a size limit fall back to "export file".

## 5. Simulation engine

Details and rationale in [ADR-003](decisions/ADR-003-numerical-methods.md).

### 5.1 Device model interface

```ts
interface DeviceModel {
  terminals: number;
  extraUnknowns?: number;               // voltage-source branch currents, etc.
  stamp(ctx: StampContext, x: Float64Array): void;   // linear or linearized-at-x contribution
  limit?(xNew: Float64Array, xOld: Float64Array): void;   // junction voltage limiting
  accept?(x: Float64Array, dt: number): void;        // commit state after a converged step
  reading(x: Float64Array): PartReading;
}
```

### 5.2 Solve loop (per timestep)
1. Assemble stamps (linear parts cached; nonlinear parts re-stamped each NR iteration).
2. LU-factor and solve (dense with partial pivoting).
3. Apply voltage limiting and damping; check convergence (abs + rel tolerances on voltages and currents).
4. On failure to converge within N iterations: gmin stepping → source stepping → report `not-converged` and keep the last good state. **Never throw.**
5. Accept: update reactive-element state, thermal state, damage transitions; emit events.

### 5.3 Robustness rules
- **Ideal wires** are merged into nodes, not simulated, so they can never form a singular zero-resistance loop.
- **Floating nodes:** every node gets a tiny conductance to ground (gmin, 1e-12 S) so the matrix stays non-singular; readings on nodes with no path to a source are flagged `complete: false`.
- **Shorts:** batteries and supplies always have internal resistance, so a dead short yields a large but finite current.
- **Ideal-source loops** (two supplies in parallel): bench supply and USB are also modelled with small output resistance, so there is no zero-resistance source loop.
- **Ground:** the negative terminal of the first power source (stable order by part id); with no source the status is `no-circuit`. Each disconnected island gets its own reference.
- **Numeric guards:** NaN/Infinity in the solution vector aborts the step and triggers the fallback chain.

### 5.4 Timing
- The worker runs a loop that advances sim time in fixed `dt` steps and posts a snapshot at most every 16 ms.
- Real-time by default (1 s sim per 1 s wall clock), scaled by the speed slider. If the solver can't keep up, sim time slows and the UI shows the actual ratio.
- Pause / step (one tick) / reset are worker messages.
- Purely resistive (linear, time-invariant) circuits reuse one LU factorization until the topology or an input changes.

### 5.5 Microcontrollers: mixed-signal co-simulation (Phase 8; ADR-007)

The microcontroller is a part like any other. Its **model** has two halves:

- **Analog pins.** Each GPIO pin is an MNA element whose shape depends on its mode: output high/low → voltage source with ~25 Ω output resistance (so an LED with no resistor draws a realistic, damaging current); input → high impedance plus optional ~35 kΩ pull-up; analog input → high impedance, sampled by the ADC. Supply pins draw the chip's operating current. Pin and total-chip current ratings feed the failure system like any other part.
- **Digital core.** A `DigitalDevice` running a program in the `mcu` VM.

`sim/cosim/` keeps them in step at every analog timestep:
1. Advance the VM to the current sim time (each instruction costs simulated time; `wait` blocks consume it).
2. The VM reads input pins as logic levels using the threshold voltages (e.g. < 1.5 V low, > 3.0 V high on 5 V logic; in between reads as the previous value) and reads ADC values from node voltages.
3. Pin-mode or output-level changes from the VM are applied as model swaps/parameter changes and marked as a **discontinuity** (backward-Euler restart step, ADR-003).
4. Solve the analog step.

PWM is simulated as real switching at the board's PWM frequency (~490 Hz) when the timestep allows; the chosen approach is confirmed in Phase 8 design.

The VM has an **instruction budget per timestep**. A loop with no `wait` still advances sim time by its instruction cost, so it can never hang the worker.

## 6. Failure system (outline; designed in Phase 4)

- Each part has a heat state `H`: `dH/dt = (load − H) / τ` where load is the largest of `P/Pmax` and `(I/Imax)²` (heat ∝ power); reverse breakdown is modelled in the junction, so reverse current counts as current. Failure occurs when `H` reaches 1, so brief overloads survive and sustained ones don't. Integrated exactly between events (ADR-010; Phase 4 design §4).
- Some limits are instantaneous (e.g. reverse breakdown above a hard limit, fuse I²t).
- A failed part changes its electrical model (e.g. LED → open, resistor → open, fuse → open, battery → high internal resistance). This is a model swap on the next netlist rebuild, keyed by part id.
- `damageEnabled = false` keeps all heat and stress readouts but never enters `failed`.
- `τ` and thresholds per part are calibrated against the Phase 4 exit tests (LED on 9 V with no resistor fails < 1 s; with 470 Ω never fails).

## 7. Rendering & interaction (summary)

See [ADR-001](decisions/ADR-001-rendering-svg.md) and [ADR-005](decisions/ADR-005-ui-framework.md).

- **SVG** for the board, parts and wires, in board units under one viewBox transform for crisp zoom and pan.
- The ~830 holes are drawn from a static, memoized layer that never re-renders; hover and drop targets use **math hit-testing** (`board.holeAt`) rather than per-hole DOM listeners.
- A **canvas overlay** draws transient particle effects (smoke, sparks) where many short-lived shapes would be costly in the DOM.
- Interaction tools are a small state machine (`idle → placing → wiring → probing → selecting`) driven by Pointer Events, which unifies mouse, pen and touch.

**Mobile and touch** (ADR-008):
- **Layouts** by container width: *phone* (< 600 px) — board fills the screen, toolbar at the bottom, every panel (parts bin, inspector, multimeter, lesson HUD, block editor) is a bottom sheet with peek/half/full heights; *tablet* (600–1024 px) — one side panel plus sheets; *desktop* — docked side panels.
- **Gestures:** one finger on empty board pans; two fingers pinch-zoom and pan; one finger on a part drags it; press-and-hold opens a context menu (rotate, delete, inspect) and highlights connected holes; double-tap zooms to fit.
- **Precision:** a dragged part or wire end is drawn offset above the finger with a magnifier loupe showing the target hole, and snaps to the nearest valid hole. Hole hit-tolerance scales with zoom so targets are ≥ 44 CSS px when zoomed in to edit.
- **Hover replacements:** anything shown on hover on desktop (connected holes, part info) is available by press-and-hold on touch.
- **Viewport:** respects safe-area insets, handles orientation changes without losing state, uses `100dvh` so mobile browser bars don't hide controls.

## 8. Known trade-offs and open questions

1. **Per-wire current.** Merging wires into nodes means we don't directly know current through an individual wire. Current-flow animation can be drawn per device and along wires by solving a small flow problem per node after each tick; deferred to Phase 9 (in the backlog).
2. **Ammeter modelling.** The multimeter in current mode is inserted as a small burden resistance (≈ 1 Ω on the mA range, ≈ 0.05 Ω on the 10 A range) between its probes. Placed across a source, it draws a huge current — just like a real meter — and blows its internal fuse (Phase 4).
3. **Ohmmeter on a powered circuit.** Resistance mode injects a 1 mA test current between the probes and reports V/I; if any source is active in the probed island, it shows "circuit is powered" rather than a misleading value.
4. **Timestep selection** for circuits mixing slow (1 Hz blink) and fast (buzzer audio) behavior — see ADR-003. Buzzer audio is synthesized from the measured drive frequency rather than from raw samples.
5. ~~Lesson role binding~~ — resolved in Phase 5 design §5.1: locked part, then label, then the best-scoring assignment.
6. **Arduino-style C++ (future).** The VM's IR is the seam: an Arduino-subset compiler would target the same IR; full AVR emulation would replace the VM behind the same `DigitalDevice` interface. Either fits without changing the analog engine (ADR-007).

## 9. Testing strategy

| Layer | Tool | What |
|---|---|---|
| Unit | Vitest | board connectivity, catalog validation, device stamps, LU, migrations, objective evaluator |
| Reference circuits | Vitest | hand-calculated circuits checked to 2% (DC) / 5% (transient) — GAC-1/2 |
| Property / fuzz | Vitest + fast-check | random netlists never throw, NaN or hang (GAC-3); save round-trips (Phase 6) |
| Lesson solutions | Vitest | ≥ 2 layout fixtures per lesson must satisfy all objectives (GAC-4) |
| Part conformance | Vitest | every part folder is complete and simulates in a minimal circuit (ADR-006) |
| MCU | Vitest | block → IR compiler, VM timing and budget, GPIO electrical behavior (Phase 8) |
| E2E | Playwright | every user flow in two projects: **desktop** (Chromium) and **mobile-touch** (390 × 844, touch, mobile UA) — GAC-6. WebKit/iOS Safari and Firefox added in Phase 9 |

**Traceability:** every test title starts with or contains its REQ IDs, e.g. `it('REQ-BB-003: holes in one strip share a board net', …)`. A script (`npm run trace`) scans test files for REQ IDs, compares them with the requirement IDs in each phase's `requirements.md`, and reports Musts without tests (a phase whose folder has no `tasks.md` yet lists its untested Musts as planned, without failing). The traceability table at the bottom of each `requirements.md` is updated from that report at each gate.

**Scripts (Phase 0 scaffold):**
- `npm run dev` — Vite dev server
- `npm run check` — ESLint (incl. module-boundary rules) + Prettier check + `tsc --noEmit`
- `npm test` — Vitest
- `npm run e2e` — Playwright
- `npm run trace` — traceability report
