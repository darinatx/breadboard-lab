/**
 * The DC engine: load a document, set inputs, switch power, configure the meter, solve
 * (Phase 2 design §8; Phase 3 design §7), and advance the sim clock with heat, damage and
 * battery charge (Phase 4 design §6; ADR-010). Pure.
 */
import { DEFAULT_TAU, ratingsOf } from '../catalog/define.ts';
import type { Catalog, InputDef } from '../catalog/index.ts';
import type { CircuitDocument, InputMap, InputValue, PartId } from '../circuit/document.ts';
import { err, ok, type Result } from '../core/result.ts';
import { solveOperatingPoint } from './analysis/solve.ts';
import { analyzeTopology, type Topology } from './analysis/topology.ts';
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
  solve(): SimSnapshot;
  /** Advances sim time by `dt` seconds: heat, failures, battery drain (REQ-SIM-018). */
  advance(dt: number): SimSnapshot;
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
}

/** One part's load during a constant interval (Phase 4 design §4). */
interface PartLoad {
  s: number;
  quantity: 'current' | 'power';
  /** |I| or |P| for the quantity, and its rating. */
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

function validValue(def: InputDef, value: InputValue): boolean {
  return def.type === 'boolean'
    ? typeof value === 'boolean'
    : typeof value === 'string' && def.values.includes(value);
}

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
}

export function createEngine(catalog: Catalog, options: EngineOptions = {}): Engine {
  const maxIterations = options.maxIterations ?? 100;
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
  let omit = new Set<PartId>();
  let overrides: Record<PartId, Record<string, number>> = {};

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
      const o: Record<string, number> = {};
      const effect = e.def.failure?.effect;
      if (damage.has(id) && effect === 'open') {
        omit.add(id);
        continue;
      }
      if (damage.has(id) && effect && effect !== 'open')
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
  };

  function solveNet(n: Netlist, ids: readonly PartId[]): Solved {
    const parts: Record<PartId, PartReading> = {};
    for (const id of ids) parts[id] = blank();
    const diagnostics: Diagnostic[] = [...n.diagnostics];
    const topo = analyzeTopology(n, inputsOf);
    diagnostics.push(...topo.diagnostics);

    if (!topo.powered) {
      diagnostics.push({ code: 'no-power-source' });
      return {
        snapshot: {
          status: 'no-circuit',
          nodeVoltages: new Array<number>(n.pinNodeCount).fill(0),
          parts: fillZeros(parts, n),
          diagnostics,
        },
        net: n,
        topo,
      };
    }

    const result = solveOperatingPoint(n, topo, inputsOf, { maxIterations });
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
      };
    }
    return { snapshot, net: n, topo };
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
    const solved = solveNet(n, Object.keys(ohmDoc.parts));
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
      const s = loadOf(rt, r);
      const byPower = !!rt.maxPower && Math.abs(r.power) / rt.maxPower >= s && s > 0;
      const pins = d.def.pins;
      const v = (pin: string | undefined) => (pin ? (r.pinVoltages[pin] ?? 0) : 0);
      out.set(d.partId, {
        s,
        quantity: byPower ? 'power' : 'current',
        value: byPower ? Math.abs(r.power) : Math.abs(r.current),
        rating: (byPower ? rt.maxPower : rt.maxCurrent) ?? 0,
        current: r.current,
        voltage: v(pins[0]?.id) - v(pins[pins.length - 1]?.id),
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
      const emf = p['voltage'];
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
      events: out,
    };
  }

  const lastLoadOf = (main: Solved, id: PartId): number => {
    const r = main.snapshot.parts[id];
    const e = entryOf(id);
    return r?.included && e ? loadOf(ratingsOf(e.def, e.variant), r) : 0;
  };

  return {
    get buildCount() {
      return buildCount;
    },

    load(next, rev) {
      doc = next;
      revision = rev;
      // Heat belongs to parts in the circuit; damage and charge outlive undo (ADR-010).
      for (const m of [heat, episodes])
        for (const id of [...m.keys()]) if (!next.parts[id] && id !== METER_PART_ID) m.delete(id);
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
      if (!validValue(inputDef, value)) return err({ code: 'invalid-value', partId, key });
      inputs.set(partId, { ...inputsOf(partId), [key]: value });
      revision = rev;
      return ok(undefined);
    },

    setPowered(on, rev) {
      revision = rev;
      if (on === powered) return;
      powered = on;
      rebuild();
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
      let main = solveMain();
      if (!main || !doc) return snapshotOf(main);
      let remaining = Math.max(0, dt);
      let segments = 0;
      while (remaining > 1e-12 && segments++ < MAX_SEGMENTS) {
        main ??= solveMain();
        if (!main) break;
        const loads = main.snapshot.status === 'ok' ? loadsOf(main) : lastLoads;
        lastLoads = loads;
        const ids = Object.keys(doc.parts).sort();
        if (work?.parts[METER_PART_ID] || heat.has(METER_PART_ID)) ids.push(METER_PART_ID);

        // The next event: a failure, a charge checkpoint, or the end of the step.
        let step = remaining;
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
          for (const [id, t] of times)
            if (t <= first + 1e-12 * Math.max(1, first)) failing.push(id);
        }

        // Integrate over the interval.
        for (const id of ids) {
          const load = loads.get(id);
          const s = load?.s ?? 0;
          if (load && s > 1) {
            const ep = episodes.get(id);
            if (!ep) episodes.set(id, { start: simTime, peak: load });
            else if (load.value > ep.peak.value) ep.peak = load;
          } else episodes.delete(id);
          const h0 = heat.get(id) ?? 0;
          if (h0 !== 0 || s !== 0) heat.set(id, advanceHeat(h0, s, tauOf(id), step));
        }
        let rebuildNeeded = false;
        for (const id of ids) {
          const i = Math.abs(loads.get(id)?.current ?? 0);
          const full = fullCharge(id);
          if (full === null || i < 1e-12) continue;
          const q = charge.get(id) ?? full;
          if (q <= 0) continue;
          charge.set(id, Math.max(0, q - i * step));
          rebuildNeeded = true;
        }
        simTime += step;
        remaining -= step;

        for (const id of failing) {
          const e = entryOf(id);
          const failure = e?.def.failure;
          const load = loads.get(id);
          if (!e || !failure || !load) continue;
          const ep = episodes.get(id) ?? { start: simTime - step, peak: load };
          const peak = ep.peak;
          const source = sourceFor(main, id);
          events.push({
            partId: id,
            kind: failure.kind,
            cause:
              peak.quantity === 'power'
                ? 'overpower'
                : peak.reverseRated && peak.current < 0
                  ? 'reverse-breakdown'
                  : 'overcurrent',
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
            rebuildNeeded = true;
          } else if (damageEnabled) {
            damage.set(id, { kind: failure.kind, at: simTime });
            episodes.delete(id);
            rebuildNeeded = true;
          } else warned.add(id);
        }
        for (const id of [...warned]) if ((heat.get(id) ?? 0) < 0.5) warned.delete(id);
        if (rebuildNeeded) {
          rebuild();
          main = null;
        }
      }
      return snapshotOf(main ?? solveMain());
    },

    reset() {
      simTime = 0;
      heat.clear();
      charge.clear();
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
