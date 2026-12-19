/**
 * The DC engine: load a document, set inputs, switch power, configure the meter, solve
 * (Phase 2 design §8; Phase 3 design §7), and advance the sim clock with heat, damage and
 * battery charge (Phase 4 design §6; ADR-010). Pure.
 */
import { DEFAULT_TAU, ratingsOf } from '../catalog/define.ts';
import type { Catalog } from '../catalog/index.ts';
import { normalizeInput } from '../catalog/inputs.ts';
import type { CircuitDocument, InputMap, InputValue, PartId } from '../circuit/document.ts';
import { err, ok, type Result } from '../core/result.ts';
import type { StepInfo } from '../catalog/define.ts';
import {
  createLuCache,
  solveOperatingPoint,
  stepFor,
  theveninResistances,
  type SolveResult,
} from './analysis/solve.ts';
import { chooseStep, DEFAULT_STEP } from './analysis/timestep.ts';
import { analyzeTopology, type Topology } from './analysis/topology.ts';
import { createScope, type ScopeConfig } from './instruments/scope.ts';
import type { HoleKey } from '../board/keys.ts';
import {
  CONTINUITY_MAX,
  METER_PART_ID,
  OHM_MAX,
  OHMMETER_PART_ID,
  ohmsFrom,
  type MeterConfig,
  type MeterReading,
} from './instruments/meter.ts';
import { buildNetlist, type Netlist } from './netlist/build.ts';
import type { Damage, Diagnostic, FailureEvent, PartReading, SimSnapshot } from './snapshot.ts';
import { chargeVoltageFactor, coulombs } from './thermal/charge.ts';
import { advanceHeat, loadOf, timeToFail } from './thermal/heat.ts';

export type InputError =
  | { code: 'unknown-part'; partId: PartId }
  | { code: 'unknown-input'; partId: PartId; key: string }
  | { code: 'invalid-value'; partId: PartId; key: string };

export interface EngineOptions {
  maxIterations?: number;
  /** Chord Newton on the stepped path (design §5.3, Solver speed). Default on; tests turn it off to compare. */
  chord?: boolean;
}

/** Stepped-path solver counts, so tests can see the speed-ups at work (REQ-SIM-024). */
export interface SolverStats {
  steps: number;
  iterations: number;
  factors: number;
}

export interface Engine {
  load(doc: CircuitDocument, revision: number): void;
  setInput(
    partId: PartId,
    key: string,
    value: InputValue,
    revision: number,
  ): Result<void, InputError>;
  /** Power off removes every non-instrument source from the solve (Phase 3 §7.1). Default on. */
  setPowered(on: boolean, revision: number): void;
  setMeter(meter: MeterConfig | null, revision: number): void;
  /** The oscilloscope's probes, timebase and trigger; null turns it off (REQ-INS-021). */
  setScope(scope: ScopeConfig | null): void;
  solve(): SimSnapshot;
  /** Advances sim time by `dt` seconds: heat, failures, battery drain (REQ-SIM-018). */
  advance(dt: number): SimSnapshot;
  /** As `advance`, without building a snapshot (budgeted chunks; ADR-016). */
  run(dt: number): void;
  /** The next steps restart with backward Euler (Resume after Pause; REQ-SIM-019). */
  discontinuity(): void;
  /** Sim time and heat to 0, batteries full; damage stays (REQ-FAIL-003). */
  reset(): SimSnapshot;
  /** Off: parts heat and warn but never break (REQ-FAIL-016). Default on. */
  setDamageEnabled(on: boolean): void;
  /** Replaces the damage map (worker restart, new document, Replace). */
  setDamage(damage: Readonly<Record<PartId, Damage>>): void;
  /** Puts a new fuse in the meter's amps mode (REQ-FAIL-011). */
  replaceMeterFuse(): void;
  /** Netlist builds so far (lets tests confirm setInput doesn't rebuild). */
  readonly buildCount: number;
  /** Stepped-path solver counts since the engine was made. */
  readonly solverStats: Readonly<SolverStats>;
  /** Running now takes the stepped path (a capacitor, powered; ADR-016). */
  readonly transient: boolean;
  /** Stamps later snapshots with a message's revision (worker protocol v4). */
  setRevision(revision: number): void;
}

/** One part's load during a constant interval (Phase 4 design §4). */
interface PartLoad {
  s: number;
  quantity: 'current' | 'power' | 'voltage';
  /** |I|, |P| or |V| for the quantity, and its rating. */
  value: number;
  rating: number;
  current: number;
  voltage: number;
  reverseRated: boolean;
}

/** The current overload of one part: when it started and its peak. */
interface Episode {
  start: number;
  peak: PartLoad;
}

/** Longest interval between battery-charge checkpoints, seconds (design §5). */
const CHARGE_CHECK = 1;
/** Guard on segments per advance call (design §6). */
const MAX_SEGMENTS = 10_000;

const allFinite = (xs: Iterable<number>): boolean => {
  for (const x of xs) if (!Number.isFinite(x)) return false;
  return true;
};

const blank = (): PartReading => ({
  included: false,
  complete: false,
  pinVoltages: {},
  pinCurrents: {},
  current: 0,
  power: 0,
  outputs: {},
});

interface Solved {
  snapshot: Omit<SimSnapshot, 'revision'>;
  net: Netlist;
  topo: Topology | null;
  /** Every node's voltage (pin and internal), for committing state; null when not solved. */
  voltages: Float64Array | null;
}

/** Window for heat, drain and discrete updates on the stepped path (design §5.4). */
const THERMAL_WINDOW = 1e-3;
/** Longest DC segment when a part has discrete state (USB cut-off timing; REQ-CMP-020). */
const DISCRETE_WINDOW = 1e-2;

export function createEngine(catalog: Catalog, options: EngineOptions = {}): Engine {
  const maxIterations = options.maxIterations ?? 100;
  const chord = options.chord ?? true;
  const solverStats: SolverStats = { steps: 0, iterations: 0, factors: 0 };
  let doc: CircuitDocument | null = null;
  let work: CircuitDocument | null = null;
  let net: Netlist | null = null;
  let revision = 0;
  let buildCount = 0;
  let powered = true;
  let meter: MeterConfig | null = null;
  const inputs = new Map<PartId, Record<string, InputValue>>();

  // Phase 4 runtime state (ADR-010): never part of the document or its history.
  let simTime = 0;
  let damageEnabled = true;
  const heat = new Map<PartId, number>();
  const damage = new Map<PartId, Damage>();
  /** Remaining charge in coulombs, for batteries that have been used. */
  const charge = new Map<PartId, number>();
  const episodes = new Map<PartId, Episode>();
  /** Damage off: parts that already warned this overload (re-armed below heat 0.5). */
  const warned = new Set<PartId>();
  let lastLoads = new Map<PartId, PartLoad>();
  let meterFuseBlown = false;
  let events: FailureEvent[] = [];
  // Phase 7a (ADR-016): per-part device state, and the stepped path's bookkeeping.
  const state = new Map<PartId, Float64Array>();
  let transient = false;
  let h = DEFAULT_STEP;
  let stiff = new Set<PartId>();
  let stiffVersion = 0;
  let hasDiscrete = false;
  let discreteVersion = 0;
  let stepDirty = true;
  let beLeft = 2;
  let debt = 0;
  let inputsVersion = 0;
  let lastVoltages: Float64Array | null = null;
  const luCache = createLuCache();
  /** The instantaneous solve once per heat window on the stepped path keeps its own (§5.3). */
  const holdCache = createLuCache();
  /**
   * Each device's inputs and state for the main netlist, kept between solves so the solver can
   * keep its stamping (design §5.3, Solver speed). State arrays are only replaced by `rebuild`,
   * which bumps `buildCount`; inputs by `setInput` (`inputsVersion`) and `load` (a rebuild).
   */
  let solveArrays: {
    net: Netlist;
    build: number;
    inputsVersion: number;
    inputs: InputMap[];
    states: (Float64Array | undefined)[];
  } | null = null;
  const arraysFor = (n: Netlist) => {
    const a = solveArrays;
    if (a && a.net === n && a.build === buildCount && a.inputsVersion === inputsVersion) return a;
    const stOf = stateFor(n);
    solveArrays = {
      net: n,
      build: buildCount,
      inputsVersion,
      inputs: n.devices.map((d) => inputsOf(d.partId)),
      states: n.devices.map((_, k) => stOf(k)),
    };
    return solveArrays;
  };
  /** The stepped solve's cache key, rebuilt only when one of its parts changes. */
  let stepKey = { parts: [] as (number | string)[], key: '' };
  const stepKeyFor = (method: string): string => {
    const parts = [buildCount, inputsVersion, method, h, stiffVersion, discreteVersion];
    if (parts.some((p, i) => p !== stepKey.parts[i])) stepKey = { parts, key: parts.join(':') };
    return stepKey.key;
  };
  /** Reactive devices of the current netlist, for the commit after each step. */
  let reactives: { net: Netlist; list: { k: number; d: Netlist['devices'][number] }[] } | null =
    null;
  let topoCache: { net: Netlist; key: string; topo: Topology } | null = null;
  let omit = new Set<PartId>();
  // Oscilloscope (ADR-017): fed after every solve, read into each snapshot.
  const scope = createScope();
  let scopeNodes: { net: Netlist; cfg: ScopeConfig; nodes: [number, number, number] } | null = null;
  let overrides: Record<PartId, Record<string, number | string>> = {};

  const inputsOf = (partId: PartId): InputMap => inputs.get(partId) ?? {};
  const defOf = (defId: string) => {
    const e = catalog.variant(defId);
    return e.ok ? e.value.def : null;
  };

  const entryOf = (id: PartId) => {
    const placed = doc?.parts[id] ?? work?.parts[id];
    const e = placed ? catalog.variant(placed.defId) : null;
    return e?.ok ? e.value : null;
  };
  const fullCharge = (id: PartId): number | null => {
    const c = entryOf(id)?.variant.params['capacityMah'];
    return typeof c === 'number' && c > 0 ? coulombs(c) : null;
  };
  const socOf = (id: PartId): number | null => {
    const full = fullCharge(id);
    return full === null ? null : (charge.get(id) ?? full) / full;
  };

  /** Damage and charge as netlist options (Phase 4 design §5, §6). */
  const computeEffects = () => {
    omit = new Set();
    overrides = {};
    if (!doc) return;
    for (const id of Object.keys(doc.parts)) {
      const e = entryOf(id);
      if (!e) continue;
      const o: Record<string, number | string> = {};
      const effect = e.def.failure?.effect;
      if (damage.has(id) && effect === 'open') {
        omit.add(id);
        continue;
      }
      // 'model': the part rebuilds itself as damaged (Zener short, pot side; ADR-016).
      if (damage.has(id) && effect === 'model') o['damaged'] = damage.get(id)?.detail ?? 'yes';
      else if (damage.has(id) && effect && typeof effect === 'object')
        for (const [k, f] of Object.entries(effect.scale)) {
          const v = e.variant.params[k];
          if (typeof v === 'number') o[k] = v * f;
        }
      const soc = socOf(id);
      const v0 = e.variant.params['voltage'];
      if (soc !== null && soc < 1 && typeof v0 === 'number')
        o['voltage'] = v0 * chargeVoltageFactor(soc);
      if (Object.keys(o).length > 0) overrides[id] = o;
    }
  };

  const defaultsFor = (partId: PartId): Record<string, InputValue> => {
    const placed = doc?.parts[partId];
    const def = placed ? defOf(placed.defId) : null;
    const out: Record<string, InputValue> = {};
    for (const i of def?.inputs ?? []) out[i.key] = i.default;
    return out;
  };

  /** The user's document minus switched-off sources. */
  const withoutSources = (d: CircuitDocument): CircuitDocument => ({
    ...d,
    parts: Object.fromEntries(
      Object.entries(d.parts).filter(([, p]) => {
        const def = defOf(p.defId);
        return !(def?.source && !def.instrument);
      }),
    ),
  });

  const withInstrument = (
    d: CircuitDocument,
    id: string,
    defId: string,
    m: MeterConfig,
  ): CircuitDocument => ({
    ...d,
    parts: {
      ...d.parts,
      [id]: { id, defId, label: id, rotation: 0, pinHoles: { red: m.red, black: m.black } },
    },
  });

  const probesPlaced = (m: MeterConfig | null): m is MeterConfig & { red: string; black: string } =>
    m !== null && m.red !== null && m.black !== null;

  /** Working document for the main solve; rebuilt whenever doc, power or meter change. */
  const rebuild = () => {
    if (!doc) return;
    let w = powered ? doc : withoutSources(doc);
    const fuseOpen = meter?.mode === 'A' && meterFuseBlown;
    if (powered && probesPlaced(meter) && (meter.mode === 'V' || meter.mode === 'A') && !fuseOpen) {
      w = withInstrument(
        w,
        METER_PART_ID,
        meter.mode === 'V' ? 'meter-voltage' : 'meter-current',
        meter,
      );
    }
    work = w;
    computeEffects();
    net = buildNetlist(w, catalog, { omit, overrides });
    buildCount++;
    transient = net.devices.some((d) => d.device.reactive);
    hasDiscrete = net.devices.some((d) => d.device.discrete);
    for (const d of net.devices) {
      const size = d.device.reactive?.stateSize ?? d.device.discrete?.stateSize ?? 0;
      const st = state.get(d.partId);
      if (size > 0 && (!st || st.length !== size)) state.set(d.partId, new Float64Array(size));
    }
    lastVoltages = null;
  };

  /** A discontinuity: two backward-Euler steps and a fresh step choice (design §5.3). */
  const disturb = () => {
    beLeft = 2;
    stepDirty = true;
  };

  const stateFor =
    (n: Netlist) =>
    (k: number): Float64Array | undefined => {
      const d = n.devices[k];
      return d && (d.device.reactive || d.device.discrete) ? state.get(d.partId) : undefined;
    };

  /** How reactive parts stamp outside a step: as charged sources, or open when unpowered. */
  const instant = (): StepInfo => ({
    method: transient ? (powered ? 'hold' : 'open') : 'dc',
    h: 0,
  });

  /** Topology, cached for the main netlist until an input changes (design §5.3). */
  const topologyFor = (n: Netlist, reactiveSources: boolean): Topology => {
    if (n !== net) return analyzeTopology(n, inputsOf, { reactiveSources });
    const key = `${inputsVersion}:${reactiveSources}`;
    if (topoCache && topoCache.net === n && topoCache.key === key) return topoCache.topo;
    const topo = analyzeTopology(n, inputsOf, { reactiveSources });
    topoCache = { net: n, key, topo };
    return topo;
  };

  const active = (step: StepInfo) => step.method !== 'dc' && step.method !== 'open';

  function solveNet(n: Netlist, ids: readonly PartId[], step: StepInfo = instant()): Solved {
    const parts: Record<PartId, PartReading> = {};
    for (const id of ids) parts[id] = blank();
    const diagnostics: Diagnostic[] = [...n.diagnostics];
    const topo = topologyFor(n, active(step));
    diagnostics.push(...topo.diagnostics);

    if (!topo.powered) {
      diagnostics.push({ code: 'no-power-source' });
      const zeroed = fillZeros(parts, n);
      // Parts with state still report it (a stopped capacitor's charge; REQ-SIM-022).
      const stOf = stateFor(n);
      n.devices.forEach((d, k) => {
        const st = stOf(k);
        const z = zeroed[d.partId];
        if (st && z)
          z.outputs = { ...d.device.reading({ v: () => 0 }, inputsOf(d.partId), st).outputs };
      });
      return {
        snapshot: {
          status: 'no-circuit',
          nodeVoltages: new Array<number>(n.pinNodeCount).fill(0),
          parts: zeroed,
          diagnostics,
        },
        net: n,
        topo,
        voltages: null,
      };
    }

    const result = solveOperatingPoint(n, topo, inputsOf, {
      maxIterations,
      step,
      stateOf: stateFor(n),
      // On the stepped path, the last step is a close guess for the instantaneous solve, and
      // chord Newton keeps its factorization from window to window (§5.3, Solver speed).
      ...(step.method === 'hold' && n === net && chord
        ? {
            ...(lastVoltages ? { guess: lastVoltages } : {}),
            inputs: arraysFor(n).inputs,
            states: arraysFor(n).states,
            cache: holdCache,
            cacheKey: `${buildCount}:${inputsVersion}:hold:${discreteVersion}`,
            chord: true,
          }
        : {}),
    });
    const status: SimSnapshot['status'] = result.converged ? 'ok' : 'not-converged';
    if (result.method === 'gmin-stepping') diagnostics.push({ code: 'gmin-stepping' });
    if (result.method === 'source-stepping') diagnostics.push({ code: 'source-stepping' });
    if (!result.converged) diagnostics.push({ code: 'not-converged' });

    const nodeVoltages = Array.from(result.voltages.subarray(0, n.pinNodeCount));
    n.devices.forEach((d, k) => {
      const r = result.readings[k];
      if (!r) return;
      const pinVoltages: Record<string, number> = {};
      const pinCurrents: Record<string, number> = {};
      d.def.pins.forEach((p, i) => {
        pinVoltages[p.id] = result.voltages[d.terminals[i] as number] as number;
        pinCurrents[p.id] = r.pinCurrents[i] ?? 0;
      });
      parts[d.partId] = {
        included: true,
        complete: topo.complete.has(d.partId),
        pinVoltages,
        pinCurrents,
        current: r.current,
        power: r.power,
        outputs: { ...r.outputs },
      };
    });

    const snapshot = { status, nodeVoltages, parts, diagnostics };
    if (!snapshotFinite(snapshot)) {
      return {
        snapshot: {
          status: 'not-converged',
          nodeVoltages: nodeVoltages.map(() => 0),
          parts: fillZeros(parts, n, true),
          diagnostics: diagnostics.some((x) => x.code === 'not-converged')
            ? diagnostics
            : [...diagnostics, { code: 'not-converged', detail: 'non-finite result' }],
        },
        net: n,
        topo,
        voltages: null,
      };
    }
    return { snapshot, net: n, topo, voltages: result.voltages };
  }

  /** True if the hole sits in a node whose island contains a power source. */
  const holePowered = (solved: Solved, hole: string): boolean => {
    if (!solved.topo) return false;
    const node = solved.net.nodeHoles.findIndex((holes) => holes.includes(hole));
    return node >= 0 && solved.topo.nodePowered[node] === true;
  };

  function meterReading(main: Solved): MeterReading | undefined {
    if (!meter || meter.mode === 'off' || !doc) return undefined;
    const mode = meter.mode;
    if (!probesPlaced(meter)) return { mode, state: 'no-probe', value: null };

    if (mode === 'A' && meterFuseBlown) return { mode, state: 'fuse', value: null };
    if (mode === 'V' || mode === 'A') {
      const r = main.snapshot.parts[METER_PART_ID];
      if (!powered || !r || !r.included) return { mode, state: 'ok', value: 0 };
      const value =
        mode === 'V' ? (r.pinVoltages['red'] ?? 0) - (r.pinVoltages['black'] ?? 0) : r.current;
      return { mode, state: 'ok', value };
    }

    // Ω and continuity: powered parts can't be measured (REQ-INS-008).
    if (powered && (holePowered(main, meter.red) || holePowered(main, meter.black))) {
      return {
        mode,
        state: 'powered',
        value: null,
        ...(mode === 'continuity' ? { continuity: false } : {}),
      };
    }
    const ohmDoc = withInstrument(withoutSources(doc), OHMMETER_PART_ID, 'ohmmeter-1ma', meter);
    const n = buildNetlist(ohmDoc, catalog, { omit, overrides });
    const solved = solveNet(n, Object.keys(ohmDoc.parts), { method: 'open', h: 0 });
    const r = solved.snapshot.parts[OHMMETER_PART_ID];
    const entry = catalog.variant('ohmmeter-1ma');
    const params = entry.ok ? entry.value.variant.params : {};
    const i = typeof params['testCurrent'] === 'number' ? params['testCurrent'] : 1e-3;
    const rp = typeof params['rParallel'] === 'number' ? params['rParallel'] : 1e9;
    const v = typeof r?.outputs['voltage'] === 'number' ? r.outputs['voltage'] : NaN;
    const ohms = solved.snapshot.status === 'ok' && r?.included ? ohmsFrom(v, i, rp) : Infinity;
    const state = ohms >= rp / 2 ? 'open' : ohms > OHM_MAX ? 'over' : 'ok';
    return {
      mode,
      state,
      value: state === 'ok' ? ohms : null,
      ...(mode === 'continuity' ? { continuity: state === 'ok' && ohms < CONTINUITY_MAX } : {}),
    };
  }

  const tauOf = (id: PartId): number => entryOf(id)?.def.thermal?.tau ?? DEFAULT_TAU;

  function solveMain(): Solved | null {
    if (!doc || !net || !work) return null;
    return solveNet(net, Object.keys(work.parts));
  }

  /** Each document part's load from a solution (Phase 4 design §4). */
  function loadsOf(main: Solved): Map<PartId, PartLoad> {
    const out = new Map<PartId, PartLoad>();
    for (const d of main.net.devices) {
      if (!doc?.parts[d.partId] && d.partId !== METER_PART_ID) continue;
      const r = main.snapshot.parts[d.partId];
      if (!r?.included) continue;
      const rt = ratingsOf(d.def, d.variant);
      const pins = d.def.pins;
      const v = (pin: string | undefined) => (pin ? (r.pinVoltages[pin] ?? 0) : 0);
      const voltage = v(pins[0]?.id) - v(pins[pins.length - 1]?.id);
      const s = loadOf(rt, { current: r.current, power: r.power, voltage });
      const byPower = !!rt.maxPower && Math.abs(r.power) / rt.maxPower >= s && s > 0;
      const vRating = voltage >= 0 ? rt.maxWorkingVoltage : rt.maxReverseWorkingVoltage;
      const byVoltage = !byPower && !!vRating && (voltage / vRating) ** 2 >= s && s > 0;
      out.set(d.partId, {
        s,
        quantity: byPower ? 'power' : byVoltage ? 'voltage' : 'current',
        value: byPower ? Math.abs(r.power) : byVoltage ? Math.abs(voltage) : Math.abs(r.current),
        rating: (byPower ? rt.maxPower : byVoltage ? vRating : rt.maxCurrent) ?? 0,
        current: r.current,
        voltage,
        reverseRated: rt.maxReverseVoltage !== undefined,
      });
    }
    return out;
  }

  /** The first power source in a part's island, for the card's arithmetic. */
  function sourceFor(main: Solved, partId: PartId): FailureEvent['source'] {
    const topo = main.topo;
    const dev = main.net.devices.find((d) => d.partId === partId);
    if (!topo || !dev) return undefined;
    const ref = topo.referenceOf[dev.terminals[0] ?? -1];
    for (const d of main.net.devices) {
      if (!d.def.source || d.def.instrument) continue;
      if (topo.referenceOf[d.terminals[0] ?? -1] !== ref) continue;
      const p = { ...d.variant.params, ...overrides[d.partId] };
      // A bench supply's voltage is its slider (Phase 7a; REQ-CMP-019).
      const emf = p['voltage'] ?? inputsOf(d.partId)['voltage'];
      const rInternal = p['rInternal'];
      if (typeof emf === 'number' && typeof rInternal === 'number') return { emf, rInternal };
    }
    return undefined;
  }

  /** The snapshot for a solution: every document part, Phase 4 fields, pending events. */
  function snapshotOf(main: Solved | null): SimSnapshot {
    const out = events;
    events = [];
    if (!doc || !main) {
      return {
        revision,
        status: 'no-circuit',
        nodeVoltages: [],
        parts: {},
        diagnostics: [],
        simTime,
        events: out,
      };
    }
    const reading = meterReading(main);
    // Pin node ids for lesson topology checks (Phase 5 design §3); -1: not in a pin node.
    const nodeOfHole = new Map(main.net.nodeHoles.flatMap((hs, n) => hs.map((h) => [h, n])));
    const nodeAt = (hole: string | null | undefined): number =>
      hole ? (nodeOfHole.get(hole) ?? -1) : -1;
    // Every part of the user's document appears; instruments never do.
    const parts: Record<PartId, PartReading> = {};
    for (const [id, placed] of Object.entries(doc.parts)) {
      let r = main.snapshot.parts[id] ?? blank();
      if (omit.has(id)) {
        // Failed open: shown in the circuit with no current, at its holes' voltages.
        const pinVoltages: Record<string, number> = {};
        const pinCurrents: Record<string, number> = {};
        for (const [pin, hole] of Object.entries(placed.pinHoles)) {
          const n = nodeAt(hole);
          pinVoltages[pin] = n < 0 ? 0 : (main.snapshot.nodeVoltages[n] ?? 0);
          pinCurrents[pin] = 0;
        }
        r = { ...blank(), included: true, pinVoltages, pinCurrents };
      }
      const h = heat.get(id) ?? 0;
      const load = lastLoadOf(main, id);
      const soc = socOf(id);
      const d = damage.get(id);
      parts[id] = {
        ...r,
        outputs: soc === null ? r.outputs : { ...r.outputs, charge: soc },
        heat: h,
        load,
        pinNodes: Object.fromEntries(
          Object.entries(placed.pinHoles).map(([pin, hole]) => [pin, nodeAt(hole)]),
        ),
        ...(d ? { damage: d } : {}),
      };
    }
    return {
      revision,
      ...main.snapshot,
      parts,
      ...(reading ? { meter: reading } : {}),
      ...(meter ? { probeNodes: { red: nodeAt(meter.red), black: nodeAt(meter.black) } } : {}),
      simTime,
      step: transient && powered ? h : 0,
      ...(scope.config ? { scope: scope.frame() } : {}),
      events: out,
    };
  }

  const lastLoadOf = (main: Solved, id: PartId): number => {
    const r = main.snapshot.parts[id];
    const e = entryOf(id);
    return r?.included && e ? loadOf(ratingsOf(e.def, e.variant), r) : 0;
  };

  interface Plan {
    loads: Map<PartId, PartLoad>;
    ids: PartId[];
    /** Length of the segment, seconds: the end, a charge checkpoint, or the first failure. */
    step: number;
    failing: PartId[];
  }

  /** Loads from a solution, and how long they can be held (Phase 4 design §4). */
  function planSegment(main: Solved, maxStep: number): Plan {
    const loads = main.snapshot.status === 'ok' ? loadsOf(main) : lastLoads;
    lastLoads = loads;
    const ids = Object.keys(doc?.parts ?? {}).sort();
    if (work?.parts[METER_PART_ID] || heat.has(METER_PART_ID)) ids.push(METER_PART_ID);

    // The next event: a failure, a charge checkpoint, or the end of the step.
    let step = maxStep;
    for (const id of ids) {
      const i = Math.abs(loads.get(id)?.current ?? 0);
      const full = fullCharge(id);
      if (full === null || i < 1e-12) continue;
      const q = charge.get(id) ?? full;
      if (q <= 0) continue;
      const next = Math.max(0, Math.ceil((q / full) * 100 - 1e-9) - 1);
      step = Math.min(step, CHARGE_CHECK, (q - (next / 100) * full) / i);
    }
    let first = Infinity;
    const times = new Map<PartId, number>();
    for (const id of ids) {
      const e = entryOf(id);
      if (!e?.def.failure || damage.has(id) || warned.has(id)) continue;
      const t = timeToFail(heat.get(id) ?? 0, loads.get(id)?.s ?? 0, tauOf(id));
      times.set(id, t);
      first = Math.min(first, t);
    }
    const failing: PartId[] = [];
    if (first <= step) {
      step = first;
      for (const [id, t] of times) if (t <= first + 1e-12 * Math.max(1, first)) failing.push(id);
    }
    return { loads, ids, step, failing };
  }

  /**
   * Heat, battery drain and failures over `step` seconds starting at `t0`, with `simTime`
   * already at the end. `fire`: the planned failures happen (the full segment ran).
   */
  function applySegment(
    main: Solved,
    plan: Plan,
    t0: number,
    step: number,
    fire: boolean,
  ): { damaged: boolean; drained: boolean; drainedPercent: boolean } {
    const { loads, ids } = plan;
    for (const id of ids) {
      const load = loads.get(id);
      const s = load?.s ?? 0;
      if (load && s > 1) {
        const ep = episodes.get(id);
        if (!ep) episodes.set(id, { start: t0, peak: load });
        else if (load.value > ep.peak.value) ep.peak = load;
      } else episodes.delete(id);
      const h0 = heat.get(id) ?? 0;
      if (h0 !== 0 || s !== 0) heat.set(id, advanceHeat(h0, s, tauOf(id), step));
    }
    let drained = false;
    let drainedPercent = false;
    for (const id of ids) {
      const i = Math.abs(loads.get(id)?.current ?? 0);
      const full = fullCharge(id);
      if (full === null || i < 1e-12) continue;
      const q = charge.get(id) ?? full;
      if (q <= 0) continue;
      const next = Math.max(0, q - i * step);
      charge.set(id, next);
      drained = true;
      if (Math.floor((next / full) * 100) !== Math.floor((q / full) * 100)) drainedPercent = true;
    }

    let damaged = false;
    for (const id of fire ? plan.failing : []) {
      const e = entryOf(id);
      const failure = e?.def.failure;
      const load = loads.get(id);
      if (!e || !failure || !load) continue;
      const ep = episodes.get(id) ?? { start: t0, peak: load };
      const peak = ep.peak;
      const source = sourceFor(main, id);
      events.push({
        partId: id,
        kind: failure.kind,
        cause: causeOf(peak),
        at: simTime,
        wouldHave: !damageEnabled,
        quantity: peak.quantity,
        peak: peak.value,
        rating: peak.rating,
        overloadSeconds: simTime - ep.start,
        partVoltage: peak.voltage,
        ...(source ? { source } : {}),
      });
      if (damageEnabled && id === METER_PART_ID) {
        meterFuseBlown = true;
        episodes.delete(id);
        damaged = true;
      } else if (damageEnabled) {
        const detail = failure.effect === 'model' ? detailOf(main, id) : undefined;
        damage.set(id, { kind: failure.kind, at: simTime, ...(detail ? { detail } : {}) });
        episodes.delete(id);
        damaged = true;
      } else warned.add(id);
    }
    for (const id of [...warned]) if ((heat.get(id) ?? 0) < 0.5) warned.delete(id);
    return { damaged, drained, drainedPercent };
  }

  /** The 'model' failure detail from the solution at the failure (ADR-016). */
  function detailOf(main: Solved, id: PartId): string | undefined {
    const d = main.net.devices.find((x) => x.partId === id);
    const v = main.voltages;
    if (!d?.device.failureDetail || !v) return undefined;
    return d.device.failureDetail({ v: (i) => v[d.terminals[i] as number] ?? 0 }, inputsOf(id));
  }

  /**
   * Discrete parts' slow state (the USB cut-off) over `dt` seconds at a solution (ADR-016).
   * Returns true if any changed, so the circuit must be solved again.
   */
  function updateDiscrete(n: Netlist, v: Float64Array | null, dt: number): boolean {
    if (!hasDiscrete || !v) return false;
    let changed = false;
    for (const d of n.devices) {
      const st = state.get(d.partId);
      if (!d.device.discrete || !st) continue;
      const view = { v: (i: number) => v[d.terminals[i] as number] ?? 0 };
      if (d.device.discrete.update(view, inputsOf(d.partId), dt, st)) changed = true;
    }
    if (changed) discreteVersion++;
    return changed;
  }

  /** Probe nodes for a netlist: −1 where a probe is absent or its strip has no part. */
  function probeNodesOf(n: Netlist, cfg: ScopeConfig): [number, number, number] {
    if (scopeNodes && scopeNodes.net === n && scopeNodes.cfg === cfg) return scopeNodes.nodes;
    const nodeOf = (hole: string | null): number => {
      if (!hole) return -1;
      return n.nodeHoles.findIndex((hs) => hs.includes(hole as HoleKey));
    };
    const nodes: [number, number, number] = [
      nodeOf(cfg.channels[0].probe),
      nodeOf(cfg.channels[1].probe),
      nodeOf(cfg.ground),
    ];
    scopeNodes = { net: n, cfg, nodes };
    return nodes;
  }

  /** Probe voltages at a solution, at sim time `t` (design §5.6): ideal probes, observe only. */
  function pushScope(t: number, n: Netlist | null, v: Float64Array | null): void {
    const cfg = scope.config;
    if (!cfg) return;
    const nodes = n ? probeNodesOf(n, cfg) : ([-1, -1, -1] as const);
    const at = (node: number) => (node >= 0 && v ? (v[node] ?? 0) : 0);
    const ground = at(nodes[2]);
    const ch = (k: 0 | 1) => {
      const c = cfg.channels[k];
      return c.on && c.probe ? at(nodes[k]) - ground : null;
    };
    scope.push(t, [ch(0), ch(1)]);
  }

  /** Today's path: one operating point per event segment (Phase 4 design §6). */
  function dcRun(dt: number): Solved | null {
    let main = solveMain();
    if (!main || !doc) return main;
    let remaining = Math.max(0, dt);
    let segments = 0;
    while (remaining > 1e-12 && segments++ < MAX_SEGMENTS) {
      main ??= solveMain();
      if (!main) break;
      const plan = planSegment(
        main,
        hasDiscrete ? Math.min(remaining, DISCRETE_WINDOW) : remaining,
      );
      const t0 = simTime;
      pushScope(t0, main.net, main.voltages);
      simTime += plan.step;
      remaining -= plan.step;
      const r = applySegment(main, plan, t0, plan.step, true);
      const switched = updateDiscrete(main.net, main.voltages, plan.step);
      if (r.damaged) disturb();
      if (r.damaged || r.drained) {
        rebuild();
        main = null;
      } else if (switched) main = null;
    }
    return main;
  }

  /** Picks the fixed step from the capacitors' time constants (design §5.2). */
  function chooseH(): void {
    stepDirty = false;
    if (!net) return;
    const topo = topologyFor(net, true);
    const caps = theveninResistances(net, topo, inputsOf, stateFor(net), lastVoltages);
    const choice = chooseStep(caps);
    h = choice.h;
    stiff = new Set(choice.stiff.map((i) => caps[i]?.partId as PartId));
    stiffVersion++;
  }

  /** One fixed step, committing every reactive part's state (design §5.3). */
  function stepOnce(): SolveResult | null {
    if (!net) return null;
    const step: StepInfo = { method: beLeft > 0 ? 'be' : 'trap', h };
    const n = net;
    const isStiff = (k: number) => stiff.has(n.devices[k]?.partId ?? '');
    const be: StepInfo = { method: 'be', h };
    const { inputs: inputArray, states: stateArray } = arraysFor(n);
    const r = solveOperatingPoint(n, topologyFor(n, true), inputsOf, {
      maxIterations,
      step,
      inputs: inputArray,
      states: stateArray,
      stiff: isStiff,
      ...(lastVoltages ? { guess: lastVoltages } : {}),
      cache: luCache,
      cacheKey: stepKeyFor(step.method),
      chord,
    });
    solverStats.steps++;
    solverStats.iterations += r.iterations;
    solverStats.factors += r.factors;
    beLeft = Math.max(0, beLeft - 1);
    if (!r.converged) {
      // Hold the state and restart gently (design §6).
      beLeft = 2;
      return r;
    }
    const v = r.voltages;
    if (reactives?.net !== n)
      reactives = {
        net: n,
        list: n.devices.flatMap((d, k) => (d.device.reactive ? [{ k, d }] : [])),
      };
    for (const { k, d } of reactives.list) {
      const st = state.get(d.partId);
      if (!st || !d.device.reactive) continue;
      const t = d.terminals;
      d.device.reactive.commit(
        { v: (i) => v[t[i] as number] ?? 0 },
        inputsOf(d.partId),
        stepFor(step, be, isStiff, k),
        st,
      );
      for (let i = 0; i < st.length; i++) if (!Number.isFinite(st[i])) st.fill(0);
    }
    lastVoltages = v;
    return r;
  }

  /** The stepped path: whole steps with a time debt, heat in 1 ms windows (design §5.3, §5.4). */
  function steppedRun(dt: number): void {
    if (!net || !doc) return;
    if (stepDirty) chooseH();
    debt += Math.max(0, dt);
    let steps = Math.floor(debt / h + 1e-9);
    debt = Math.max(0, debt - steps * h);
    while (steps > 0) {
      const main = solveMain();
      if (!main) break;
      const plan = planSegment(main, Math.min(THERMAL_WINDOW, steps * h));
      const n = Math.max(1, Math.min(steps, Math.ceil(plan.step / h - 1e-9)));
      const t0 = simTime;
      for (let i = 0; i < n; i++) {
        stepOnce();
        pushScope(t0 + (i + 1) * h, net, lastVoltages);
      }
      simTime = t0 + n * h;
      steps -= n;
      const r = applySegment(main, plan, t0, n * h, n * h >= plan.step - 1e-12);
      const switched = updateDiscrete(net, lastVoltages, n * h);
      if (r.damaged || r.drainedPercent) rebuild();
      if (r.damaged || switched) {
        disturb();
        const left = steps * h;
        chooseH();
        steps = Math.floor(left / h + 1e-9);
        debt += Math.max(0, left - steps * h);
      }
    }
  }

  /** Advances time on whichever path fits the circuit; returns the last DC solution. */
  function run(dt: number): Solved | null {
    if (transient && powered) {
      steppedRun(dt);
      return null;
    }
    return dcRun(dt);
  }

  const causeOf = (peak: PartLoad): FailureEvent['cause'] =>
    peak.quantity === 'voltage'
      ? peak.voltage < 0
        ? 'reverse-polarity'
        : 'overvoltage'
      : peak.quantity === 'power'
        ? 'overpower'
        : peak.reverseRated && peak.current < 0
          ? 'reverse-breakdown'
          : 'overcurrent';

  return {
    get transient() {
      return transient && powered;
    },

    setRevision(rev) {
      revision = rev;
    },

    get solverStats() {
      return solverStats;
    },

    get buildCount() {
      return buildCount;
    },

    load(next, rev) {
      doc = next;
      revision = rev;
      // Heat belongs to parts in the circuit; damage and charge outlive undo (ADR-010).
      for (const m of [heat, episodes, state])
        for (const id of [...m.keys()]) if (!next.parts[id] && id !== METER_PART_ID) m.delete(id);
      disturb();
      // Keep inputs for parts that still exist; defaults for new ones.
      for (const id of [...inputs.keys()]) if (!next.parts[id]) inputs.delete(id);
      for (const id of Object.keys(next.parts))
        inputs.set(id, { ...defaultsFor(id), ...inputs.get(id) });
      rebuild();
    },

    setInput(partId, key, value, rev) {
      const placed = doc?.parts[partId];
      const def = placed ? defOf(placed.defId) : null;
      if (!placed || !def) return err({ code: 'unknown-part', partId });
      const inputDef = def.inputs?.find((i) => i.key === key);
      if (!inputDef) return err({ code: 'unknown-input', partId, key });
      const v = normalizeInput(inputDef, value);
      if (v === null) return err({ code: 'invalid-value', partId, key });
      inputs.set(partId, { ...inputsOf(partId), [key]: v });
      revision = rev;
      inputsVersion++;
      disturb();
      return ok(undefined);
    },

    setPowered(on, rev) {
      revision = rev;
      if (on === powered) return;
      powered = on;
      if (on) disturb();
      rebuild();
    },

    setScope(next) {
      scope.configure(next);
    },

    setMeter(next, rev) {
      revision = rev;
      meter = next;
      rebuild();
    },

    solve() {
      return snapshotOf(solveMain());
    },

    advance(dt) {
      const main = run(dt);
      return snapshotOf(main ?? solveMain());
    },

    run(dt) {
      run(dt);
    },

    discontinuity() {
      disturb();
    },

    reset() {
      simTime = 0;
      // Time starts again at 0: the screen starts empty.
      const scopeCfg = scope.config;
      scope.configure(null);
      scope.configure(scopeCfg);
      heat.clear();
      charge.clear();
      state.clear();
      debt = 0;
      disturb();
      episodes.clear();
      warned.clear();
      lastLoads = new Map();
      rebuild();
      return snapshotOf(solveMain());
    },

    replaceMeterFuse() {
      meterFuseBlown = false;
      heat.delete(METER_PART_ID);
      warned.delete(METER_PART_ID);
      rebuild();
    },

    setDamageEnabled(on) {
      damageEnabled = on;
      if (!on) return;
      // Re-arm every part (REQ-FAIL-016). Still overloaded past its limit: it fails at the
      // next advance. Only cooling down: held just below the limit, so it never fails.
      for (const id of warned) {
        const h = heat.get(id) ?? 0;
        if (h >= 1 && !((lastLoads.get(id)?.s ?? 0) > 1)) heat.set(id, 1 - 1e-6);
      }
      warned.clear();
    },

    setDamage(next) {
      // A replaced part is a new part: its charge and other state start fresh (REQ-SIM-022).
      for (const id of damage.keys()) if (!next[id]) state.delete(id);
      disturb();
      damage.clear();
      for (const [id, d] of Object.entries(next)) damage.set(id, d);
      rebuild();
    },
  };
}

/** Included parts with all-zero readings (unpowered circuits, or a non-finite result). */
function fillZeros(
  parts: Record<PartId, PartReading>,
  net: Netlist,
  keepComplete = false,
): Record<PartId, PartReading> {
  const out = { ...parts };
  for (const d of net.devices) {
    const zeros = Object.fromEntries(d.def.pins.map((p) => [p.id, 0]));
    out[d.partId] = {
      included: true,
      complete: keepComplete ? (parts[d.partId]?.complete ?? false) : false,
      pinVoltages: { ...zeros },
      pinCurrents: { ...zeros },
      current: 0,
      power: 0,
      outputs: {},
    };
  }
  return out;
}

function snapshotFinite(s: Omit<SimSnapshot, 'revision'>): boolean {
  if (!allFinite(s.nodeVoltages)) return false;
  for (const p of Object.values(s.parts)) {
    if (
      !allFinite([
        p.current,
        p.power,
        ...Object.values(p.pinVoltages),
        ...Object.values(p.pinCurrents),
      ])
    )
      return false;
    for (const o of Object.values(p.outputs))
      if (typeof o === 'number' && !Number.isFinite(o)) return false;
  }
  return true;
}
