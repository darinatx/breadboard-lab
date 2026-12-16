# Phase 2 — Simulation engine core (DC): Design

**Status:** Approved 2026-12-14
**Requirements:** [requirements.md](requirements.md)
**Last updated:** 2026-12-14

## Changelog
| Date | Change | Reason |
|---|---|---|
| 2026-12-14 | Initial draft | Phase 2 |
| 2026-12-14 | Approved, with open questions 1–2 as proposed. | Product owner |
| 2026-12-14 | Implementation notes: LED Rs 10 Ω → 2 Ω (with 10 Ω, R7 came out 3% above the nominal-Vf hand calculation; 2 Ω gives +1.3%); no warm start between solves (determinism, REQ-SIM-012); KCL is part of the convergence test; resistor count 73 → 61 (requirements changelog); snapshot builder in `tests/helpers/` rather than per-test. | T4–T8 |
| 2026-12-14 | File placement: the shared junction model is `src/catalog/junction.ts` (diode and LED both use it, and parts may not import each other); the pure-check glob typing is `types/pure-glob.d.ts`; the demo's report function is `src/sim/reference/demo.ts` because vite-node doesn't expose the script path for an entry check. The worker replies to a rejected `setInput` with an error *and* a snapshot for that revision, so the host never waits on it. | T9–T10 |
| 2026-12-15 | §4: LED reverse current quoted at −4 V; the junction gains Phase 4's breakdown term. | REQ-CMP-007 changelog entry of the same date |
| 2026-12-15 | §7: dead-end ties — 10⁻³ S across every bridge of a non-source part, listed by `analyzeTopology` as `ties`. | REQ-SIM-007 changelog entry of the same date |

## 1. Overview

A circuit document (parts with pins in holes, wires) goes through four pure steps, each in its own module:

```
CircuitDocument ──► netlist (union-find over board nets + wires) ──► devices (from part models)
        ──► nodal analysis + Newton–Raphson (dense LU, limiting, fallbacks) ──► SimSnapshot
```

The engine object holds the current netlist, device instances and input values, so an input change (button press) re-solves without rebuilding. Batteries are modelled as Norton equivalents (a current source V/R in parallel with conductance 1/R) — electrically identical at the terminals to "V in series with R", but with no extra unknowns and no way to form a singular voltage-source loop. With no ideal voltage sources in Phase 2, the matrix holds node voltages only; the stamping API already has branch-current support ready for Phase 7a (ADR-003).

## 2. Affected modules

| Module | Files | REQ IDs |
|---|---|---|
| `src/circuit/` (new, pure) | `document.ts` (types), `builder.ts` (test/demo helper for building documents) | SIM-001, 002 |
| `src/parts/<kind>/` (pure) | `battery`, `resistor`, `diode`, `led`, `slide-switch`, `pushbutton`: `def.ts`, `model.ts`, `<kind>.test.ts` | CMP-001, 004–009 |
| `src/catalog/` (pure) | `define.ts` (`definePart`, `defineModel`, types), `catalog.ts` (`createCatalog`), `discover.ts` (`import.meta.glob`), `index.ts` (default catalog) | CMP-001, 002, 003 |
| `src/sim/` (pure) | `netlist/build.ts`, `netlist/unionFind.ts`, `mna/dense.ts` (matrix + LU), `devices/stamp.ts` (stamp context, junction helpers), `analysis/solve.ts` (NR + fallbacks), `analysis/topology.ts` (islands, references, complete flag), `engine.ts`, `snapshot.ts` (types), `reference/circuits.ts` (R1–R12) | SIM-001…013, 016 |
| `src/worker/` | `protocol.ts`, `handler.ts` (pure message handler), `sim.worker.ts` (entry), `host.ts` (main-thread host with revisions and restart) | SIM-014, 015 |
| `dev/` | `sim-harness.html`, `sim-harness.ts` (dev-server only; not in the production build) | SIM-014 |
| `scripts/` | `sim-demo.ts` | SIM-017 |
| Config | `tsconfig.pure.json` (+ `src/circuit`, catalog glob typing), `eslint.config.js` (+ `src/circuit` as pure), `package.json` (`sim:demo`; devDependencies `fast-check`, `vite-node`) | SIM-016, 009, 017 |

### 2.1 Architecture changes (applied to architecture.md on approval)
- **New pure module `src/circuit/`** for the circuit document types, so the engine, store, persistence and lessons can all share them without the engine importing the store (architecture §4.3 placed them in `store/`).
- **Battery model** is a Norton equivalent (§5.1).
- **Diode/LED series resistance** uses an internal node (§5.1).

## 3. Circuit document (`src/circuit/document.ts`) — REQ-SIM-001, 002

```ts
export type PartId = string;
export type WireId = string;

export interface CircuitDocument {
  schemaVersion: 1;
  board: BoardSpec;                       // { splitRails }
  parts: Record<PartId, PlacedPart>;
  wires: Record<WireId, Wire>;
}
export interface PlacedPart {
  id: PartId;
  defId: string;                          // permanent variant id, e.g. "resistor-470"
  label?: string;                         // e.g. "R1"
  pinHoles: Record<string, HoleKey | null>;   // pin id → hole, null = not inserted
}
export interface Wire { id: WireId; from: HoleKey; to: HoleKey }
export type InputValue = boolean | string | number;
```

Fields only the UI needs (rotation, wire color and bend points) are added in Phase 3. `builder.ts` offers a compact way to write circuits in tests, the demo and the harness:

```ts
const c = circuit()
  .part('B1', 'battery-9v', { '+': 'top+:1', '-': 'top-:1' })
  .part('R1', 'resistor-470', { '1': 'top+:5', '2': 'a10' })
  .part('D1', 'led-red', { anode: 'b10', cathode: 'b12' })
  .wire('c12', 'top-:10')
  .build();
```

## 4. Part folders and catalog — REQ-CMP-001…003

### 4.1 Definitions

```ts
export interface PinDef { id: string; label: string }
export type InputDef =
  | { key: string; label: string; type: 'boolean'; default: boolean }
  | { key: string; label: string; type: 'enum'; values: readonly string[]; default: string };
export interface VariantDef { defId: string; name: string; params: Record<string, number | string> }

export interface PartDef {
  kind: string;                           // = folder name
  category: 'power' | 'passive' | 'semiconductor' | 'io' | 'ic';
  name: string;
  description: string;
  pins: readonly PinDef[];
  variants: readonly VariantDef[];
  inputs?: readonly InputDef[];
  ratings?: Record<string, number>;       // unused until Phase 4
  isSource?: boolean;                     // batteries: used for references and the complete flag
  sourcePins?: { plus: string; minus: string };
}
export const definePart = (d: PartDef): PartDef => d;
export const defineModel = (m: PartModel): PartModel => m;
```

### 4.2 Models

```ts
export interface PartModel {
  kind: string;
  /** Creates one device instance for a placed part. */
  create(params: Record<string, number | string>): Device;
}

export interface Device {
  readonly internalNodes: number;          // extra nodes the device needs (e.g. diode series-R node)
  readonly branches: number;               // extra current unknowns (0 in Phase 2)
  readonly nonlinear: boolean;
  /** Conducting paths between pins for the given inputs (topology, complete flag). */
  paths(inputs: InputMap): readonly (readonly [number, number])[];
  /** Adds this device's linear or linearized contribution at the current guess. */
  stamp(ctx: StampContext, inputs: InputMap): void;
  /** Called once before each Newton–Raphson solve; resets limiting state. */
  beginSolve?(): void;
  reading(view: SolutionView, inputs: InputMap): DeviceReading;
}

export interface StampContext {
  /** Global unknown index of local terminal i (pins first, then internal nodes); -1 = reference. */
  node(i: number): number;
  v(i: number): number;                    // current-guess voltage of local terminal i
  conductance(a: number, b: number, g: number): void;
  current(a: number, b: number, i: number): void;   // current i flowing from a to b through the source
  sourceScale: number;                     // 0…1, used by source stepping
}

export interface DeviceReading {
  pinCurrents: number[];                   // into the part at each pin, in def pin order
  current: number;                         // per the requirements' sign conventions
  power: number;
  outputs?: Record<string, number | boolean>;   // e.g. { brightness, lit }, { terminalVoltage, internalPower }
}
```

`paths` is how the engine learns which pins conduct to each other without knowing the part kind: a resistor returns `[[0,1]]`; a pushbutton returns `[[0,1],[2,3]]` plus `[0,2]` while pressed; a slide switch returns `[common, selected]`. This keeps the engine free of `switch (kind)` (ADR-006).

### 4.3 Discovery — REQ-CMP-002

- `discover.ts` calls `import.meta.glob('../parts/*/def.ts', { eager: true, import: 'default' })` and the same for `model.ts`, and passes both maps to the pure `createCatalog(defs, models)`.
- `createCatalog` checks each kind has both a def and a model with matching `kind`, indexes variants by `defId`, and returns lookups as `Result`s (`unknown-def`, `unknown-kind`). Duplicate `defId`s or kinds are reported as catalog errors (caught by the conformance test).
- **Test catalog:** `tests/helpers/testCatalog.ts` globs `src/parts/*` *and* `tests/fixtures/parts/*` into one catalog. A new fixture folder is picked up with no other change; production code never imports the test helper, so fixtures are never in a production build.
- **Typing:** `import.meta.glob` is typed by Vite's client types, which the no-DOM pure config doesn't load; a one-line ambient declaration (`src/catalog/glob.d.ts`) types just `import.meta.glob` for the pure check.
- Node scripts can't evaluate `import.meta.glob`, so `npm run sim:demo` runs through `vite-node`.

### 4.4 Conformance test — REQ-CMP-003

`src/catalog/conformance.test.ts` iterates the test catalog: kinds match, `model.create(params).paths` only references valid pin indexes, every variant's numeric params are finite, `defId`s are unique, and each variant solved in the standard harness circuit (9 V battery → 1 kΩ → part's first and last pins → back) gives status `ok`, finite readings and KCL residual < 1 nA.

## 5. Device models (`src/parts/`) — REQ-CMP-004…009

### 5.1 Equations

| Part | Model | Parameters (per variant) |
|---|---|---|
| Battery | Norton: current source V·s/R from `−` to `+` internally, conductance 1/R between `+` and `−` (s = source scale). Reading: I_out = (V − (v₊ − v₋))/R; terminal V; power = v_term × I_out; internalPower = I_out² R. `isSource`. | 9 V: V=9, R=1.5 · AA×2: V=3, R=0.3 · AA×4: V=6, R=0.6 |
| Resistor | Conductance 1/R. | R from E12 list (61 variants) |
| Diode, LED | Shockley junction I = Is(e^(V/nVt) − 1) between an internal node and the cathode, series resistance Rs from the anode to the internal node, plus 10⁻¹² S across the junction. Is is derived from the nominal point: Is = I_ref / (e^((V_ref − I_ref·Rs)/(n·Vt)) − 1), so the forward voltage at I_ref is exact by construction. Vt = 25.85 mV (300 K). | Diode: V_ref 0.70 V @ 10 mA, n 1.9, Rs 0.05 Ω · LEDs: V_ref 2.0/2.1/2.2/3.0/3.1 V @ 20 mA, n 2.0, Rs 2 Ω |
| Slide switch | Conductance 1/0.05 Ω between `common` and the selected throw. | position input |
| Pushbutton | 1/0.05 Ω for `1a`–`1b` and `2a`–`2b`; plus `1a`–`2a` while pressed. | pressed input |

LED outputs: `brightness = max(I, 0) / 20 mA`, `lit = I ≥ 0.5 mA`. With these parameters a red LED's reverse current at −4 V is ≈ 10⁻¹¹ A (its 5 V breakdown, Phase 4 design §7, is still far off), and the diode's at −5 V is ≈ 7 nA, both well under 1 µA (REQ-CMP-006/007).

### 5.2 Linearization and limiting
- At each iteration the junction is replaced by its companion model: G = dI/dV at the limited V_j, I_eq = I(V_j) − G·V_j, stamped as a conductance plus a current source.
- **Junction limiting** (SPICE `pnjlim`): if V_j rises by more than 2·n·Vt above the last iteration and exceeds V_crit = n·Vt·ln(n·Vt / (√2·Is)), the step is compressed logarithmically. Each device keeps its last V_j, reset in `beginSolve`.
- The exponent is clamped at 80 (e^80) so no intermediate value overflows, even in a bad iteration.

## 6. Netlist and topology (`src/sim/netlist`, `src/sim/analysis/topology.ts`) — REQ-SIM-001…004, 010

**Build steps** (`buildNetlist(doc, catalog)`):
1. Create the Phase 1 board for `doc.board`; union-find over its board nets.
2. For each wire with two valid hole keys, union their board nets (invalid keys → `invalid-hole` diagnostic; the wire is ignored).
3. For each part in id order: look up its variant (`unknown-part` diagnostic if missing). Each pin's hole must be a valid key; a null or invalid pin excludes the part (`part-not-inserted` / `invalid-hole`).
4. Keep only merged nets that have at least one included pin; number them 0…N−1 in order of first appearance (parts in id order, pins in def order), so numbering is deterministic. Record each node's holes.
5. Create device instances; allocate internal nodes after the pin nodes.

**Islands and references** (REQ-SIM-003): union-find over nodes using every device's `paths` for the current inputs (and the battery's `+`–`−` path). For each island, the reference is the `−` node of its first source by part id; an island with no source uses its lowest-numbered node and is marked unpowered. Reference nodes are left out of the matrix (fixed at 0 V). Islands are re-computed when inputs change, since a switch can join or split them.

**Complete flag** (REQ-SIM-004): build a multigraph with one edge per conducting path of every included device (battery: `+`–`−`). A part is complete if its island is powered and at least one of its edges joins two *different* nodes and is not a bridge (Tarjan's bridge-finding, using edge ids so parallel edges are handled). A part whose pins all share one node is therefore not complete (see open question 1).

**Shorted source** (REQ-SIM-010): a source whose `+` and `−` pins are in the same node gets a `source-shorted` diagnostic.

## 7. Solver (`src/sim/mna`, `src/sim/analysis/solve.ts`) — REQ-SIM-005…008

**Unknowns:** all non-reference nodes (pin and internal) plus branch currents (none in Phase 2).

**Assembly:** a dense `Float64Array` matrix and right-hand side, cleared and re-stamped every iteration (circuits are small; re-stamping linear parts costs microseconds). Each node gets 10⁻¹² S to its island's reference (REQ-SIM-007).

**Dead-end ties** (REQ-SIM-007): topology already finds *bridges*, the conducting pin pairs whose removal splits an island. By KCL a bridge carries no current at DC (only the 10⁻¹² S leaks), and a passive part with no current has no voltage across it, so its two nodes are at the same voltage. Without help such a node is held only by the gmin leaks and a junction's tiny reverse current, which leaves its voltage so poorly determined that round-off can stop Newton converging (it failed in Chrome and passed in Node for the same circuit). `analyzeTopology` therefore lists every bridge of a non-source part as a `tie`, and assembly adds 10⁻³ S across each one. In the exact solution the tie carries no current, so results are unchanged (to the order of the gmin leaks), but the node is now firmly defined. Sources are never tied: a battery on a dead end still has its EMF across it.

**LU:** in-place Doolittle with partial pivoting. A pivot below 10⁻¹⁸ × the largest matrix entry is reported as singular (which counts as a failed iteration and triggers the fallbacks), never as an exception.

**Newton–Raphson:**
```
x ← 0   (always a cold start, so the same document and inputs give identical snapshots — REQ-SIM-012)
for k in 1…maxIter (default 100):
    stamp all devices at x; solve A·x' = b
    if singular or any value non-finite → fail
    damp: if max |x' − x| > 1 V, scale the step down to 1 V
    converged if every |Δv| < 1 µV + 1e-6·|v| (and k ≥ 2 when nonlinear devices exist)
                 and the KCL residual at every pin node is below the REQ-SIM-008 tolerance
```
The KCL check uses each device's pin currents (|Σ| < max(1 nA, 10⁻⁶ × largest current)); with Rs-limited junctions a 1 µV step can still leave ~0.4 µA of imbalance, so a step that passes the voltage test but not KCL simply takes one more (quadratically convergent) iteration (REQ-SIM-008).

**Fallback chain** (REQ-SIM-006):
1. **gmin stepping:** add G_shunt from every node to its reference, starting at 10⁻² S and dividing by 10 each step down to 0 (the permanent 10⁻¹² S stays), each solve warm-started from the last. Diagnostic `gmin-stepping`.
2. **Source stepping:** sourceScale from 0 to 1 in steps of 0.1, halving the step on failure (minimum 10⁻⁴). Diagnostic `source-stepping`.
3. **Give up:** status `not-converged`, the last good solution (or zeros) is reported, diagnostic `not-converged`.

`maxIter` is an engine option so a test can force the fallbacks (iteration limit 1).

## 8. Engine API and snapshot (`src/sim/engine.ts`, `snapshot.ts`) — REQ-SIM-011, 012

```ts
export function createEngine(catalog: Catalog, options?: { maxIterations?: number }): Engine;

export interface Engine {
  load(doc: CircuitDocument, revision: number): void;  // rebuild netlist; inputs kept for parts that still exist
  setInput(partId: PartId, key: string, value: InputValue, revision: number): Result<void, InputError>;
  solve(): SimSnapshot;
}

export interface SimSnapshot {
  revision: number;
  status: 'ok' | 'not-converged' | 'no-circuit';
  nodeVoltages: number[];                    // by node id, reference nodes 0
  parts: Record<PartId, PartReading>;
  diagnostics: Diagnostic[];
}
export interface PartReading {
  complete: boolean;
  included: boolean;                         // false when left out (not inserted, unknown part)
  pinVoltages: Record<string, number>;
  pinCurrents: Record<string, number>;
  current: number;
  power: number;
  outputs: Record<string, number | boolean>;
}
export type Diagnostic = {
  code: 'part-not-inserted' | 'invalid-hole' | 'unknown-part' | 'source-shorted' | 'no-power-source'
      | 'gmin-stepping' | 'source-stepping' | 'not-converged';
  partId?: PartId; wireId?: WireId; detail?: string;
};
```

- Excluded parts appear with `included: false`, `complete: false` and zeros.
- `setInput` validates against the part's `InputDef`s (`unknown-part`, `unknown-input`, `invalid-value` errors) and only re-computes islands and re-solves; the netlist is not rebuilt.
- Snapshots are plain data (arrays and records), so they pass through `postMessage` cheaply and compare deterministically in tests.
- `pinCurrents` goes slightly beyond the requirement's list because the KCL tests and the Phase 3 multimeter both need it.

## 9. Worker (`src/worker/`) — REQ-SIM-014, 015

```ts
export const PROTOCOL_VERSION = 1;
export type ToWorker =
  | { v: 1; type: 'load'; revision: number; doc: CircuitDocument }
  | { v: 1; type: 'setInput'; revision: number; partId: PartId; key: string; value: InputValue };
export type FromWorker =
  | { v: 1; type: 'snapshot'; snapshot: SimSnapshot }
  | { v: 1; type: 'error'; revision?: number; message: string };
```

- `handler.ts`: `createHandler(engine)` returns `(msg: unknown) => FromWorker[]`. It validates the shape and version, applies the message, solves, and returns the snapshot. Anything unexpected becomes an `error` reply; the handler never throws. It's pure and unit-tested without a worker.
- `sim.worker.ts`: three lines wiring `self.onmessage` to the handler.
- `host.ts`: `createSimHost(spawn: () => WorkerLike)` where `WorkerLike` is `{ postMessage, terminate, onmessage, onerror }`.
  - Revisions increase by one for every `load` and `setInput`; a snapshot is delivered only if its revision equals the latest sent (older ones are dropped).
  - It remembers the latest document and every input set since, so on `onerror` it terminates the worker, spawns a new one, re-sends the load and inputs, and emits `worker-restarted` (REQ-SIM-015).
  - `createInlineWorker(engine)` implements `WorkerLike` in-process for unit tests (and as a fallback where workers are unavailable).
  - The browser default is `new Worker(new URL('./sim.worker.ts', import.meta.url), { type: 'module' })`.
- **Dev harness:** `dev/sim-harness.html` (served by the dev server at `/dev/sim-harness.html`, not part of the production build, which only builds `index.html`) exposes `window.simHarness.load(name)` and `.setInput(...)` returning the next snapshot, for the REQ-SIM-014 E2E test.

## 10. Error handling

- Every public engine, catalog and netlist function returns a `Result` or a snapshot; user data never causes a throw.
- Non-finite values anywhere in a solve trigger the fallback chain; snapshots are checked for finiteness before being returned (any non-finite value → `not-converged` with zeros).
- If something does throw (a bug), the worker handler catches it, replies `error`, and keeps running; a hard worker crash is handled by the host restart.

## 11. Test strategy

| REQ ID | Level | Test file |
|---|---|---|
| CMP-001, 003 | Unit (all parts) | `src/catalog/conformance.test.ts` |
| CMP-002 | Unit | `src/catalog/catalog.test.ts` (fixture part in `tests/fixtures/parts/ohmic-test/`) |
| CMP-004…009 | Unit per part | `src/parts/<kind>/<kind>.test.ts` |
| SIM-001…004, 010 | Unit | `src/sim/netlist/build.test.ts`, `src/sim/analysis/topology.test.ts` |
| SIM-005 | Reference | `src/sim/reference/reference.test.ts` (R1–R12 from `circuits.ts`) |
| SIM-006, 007 | Unit | `src/sim/analysis/solve.test.ts` (forced iteration limit; floating and self-shorted parts) |
| SIM-008 | Reference + property | `reference.test.ts`, `src/sim/fuzz.test.ts` |
| SIM-009 | Property (fast-check, seed fixed, 1,000 runs) | `src/sim/fuzz.test.ts` |
| SIM-011, 012 | Unit | `src/sim/engine.test.ts` |
| SIM-013 | Benchmark-style unit | `src/sim/perf.test.ts` (median of 10; skipped with a note if `CI` is set) |
| SIM-014 | Unit + E2E | `src/worker/host.test.ts`, `src/worker/handler.test.ts`, `tests/e2e/sim-worker.spec.ts` |
| SIM-015 | Unit | `src/worker/host.test.ts` |
| SIM-016 | Lint/type gate + unit | `npm run check`; existing `tests/unit/boundaries.test.ts` extended to `src/circuit` |
| SIM-017 | Script smoke test | `tests/unit/simDemo.test.ts` (runs the demo's pure function, checks every line passes) |

## 12. Open questions

1. ~~**A part with all its pins in one strip**~~ Approved 2026-12-14 as proposed. (e.g. a resistor with both legs in row 10) carries no current. Proposed: `complete: false`, so the inspector says "not a complete circuit". In Phase 5 a mistake detector will say "both legs are in the same strip". OK?
2. ~~**Resistor tolerance.**~~ Approved 2026-12-14 as proposed (tolerance setting added to the backlog). Real resistors are ±5%; the simulation uses exact values so readings match hand calculations. Proposed: exact values now; tolerance could be an optional realism setting later (backlog). OK?
