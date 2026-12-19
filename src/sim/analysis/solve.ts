/**
 * DC operating point: Newton–Raphson with damping, then gmin stepping, then source
 * stepping (Phase 2 design §7; REQ-SIM-006, 007, 008). Pure; never throws.
 */
import type { InputMap, PartId } from '../../circuit/document.ts';
import type { DeviceReading, SolutionView, StampContext, StepInfo } from '../../catalog/define.ts';
import {
  clearSystem,
  createSystem,
  factorDense,
  factorOrdered,
  minimumDegreeOrder,
  solveLu,
  type DenseSystem,
  type Lu,
} from '../mna/dense.ts';
import type { Netlist } from '../netlist/build.ts';
import type { Topology } from './topology.ts';

/** Always present from every node to its island reference (REQ-SIM-007). */
export const GMIN = 1e-12;
/** Across each dead-end branch (`Topology.ties`); carries no current in the exact solution. */
export const G_TIE = 1e-3;
const MAX_STEP = 1; // volts, damping limit when nonlinear devices exist
const KCL_ABS = 1e-9;
const KCL_REL = 1e-6;

export interface SolveOptions {
  maxIterations: number;
  /** How reactive parts stamp (Phase 7a design §5.1; ADR-016). Default `dc`. */
  step?: StepInfo;
  /** A device's state by its index in `net.devices`, for reactive and discrete parts. */
  stateOf?: (k: number) => Float64Array | undefined;
  /** Stiff capacitors (τ under 10 steps) always step with `be` (design §5.2). */
  stiff?: (k: number) => boolean;
  /** Starting node voltages (the previous step), by node id. */
  guess?: Float64Array;
  /**
   * Each device's inputs and state, by index, when the caller keeps them between solves (the
   * stepped path): the kept stamping then matches them by identity. Otherwise built from
   * `inputsOf` and `stateOf`.
   */
  inputs?: readonly InputMap[];
  states?: readonly (Float64Array | undefined)[];
  /** Linear circuits: the matrix is reused while `cacheKey` matches (ADR-016). */
  cache?: LuCache;
  cacheKey?: string;
  /**
   * The stepped path (design §5.3, Solver speed): nonlinear circuits reuse the cached
   * factorization too (chord Newton), and a solve may finish after one iteration. Needs `cache`.
   */
  chord?: boolean;
}

/** A factorization kept between solves of a linear circuit whose matrix hasn't changed. */
export interface LuCache {
  key: string | null;
  lu: Lu | null;
  /** Factorizations done (lets tests confirm reuse). */
  factors: number;
  /** The matrix, kept so a solve allocates none. */
  sys: DenseSystem | null;
  /** The stamping, kept while the key holds and every input and state is the same object. */
  assembly: {
    key: string;
    net: Netlist;
    sys: DenseSystem;
    inputs: readonly InputMap[];
    states: readonly (Float64Array | undefined)[];
    asm: Assembler;
  } | null;
}

export const createLuCache = (): LuCache => ({
  key: null,
  lu: null,
  factors: 0,
  sys: null,
  assembly: null,
});

const sameItems = <T>(a: readonly T[], b: readonly T[]): boolean =>
  a === b || (a.length === b.length && a.every((x, i) => x === b[i]));

/** Chord Newton refactors when an update isn't below this fraction of the one before. */
const CHORD_RATE = 0.25;

const DC: StepInfo = { method: 'dc', h: 0 };

export interface SolveResult {
  converged: boolean;
  method: 'newton' | 'gmin-stepping' | 'source-stepping' | 'failed';
  /** Voltage of every node (pin and internal), by node id. */
  voltages: Float64Array;
  readings: DeviceReading[];
  kclResidual: number;
  /** Newton iterations over every pass. */
  iterations: number;
  /** LU factorizations done. */
  factors: number;
}

/** The KCL check at an accepted solution, reused for the result. */
interface Check {
  voltages: Float64Array;
  readings: DeviceReading[];
  residual: number;
}

interface Pass {
  ok: boolean;
  x: Float64Array<ArrayBuffer>;
  check?: Check;
}

export function solveOperatingPoint(
  net: Netlist,
  topo: Topology,
  inputsOf: (partId: PartId) => InputMap,
  options: SolveOptions,
): SolveResult {
  const n = topo.unknowns;
  const cache = options.cache;
  let sys: DenseSystem;
  if (cache?.sys?.n === n) sys = cache.sys;
  else {
    sys = createSystem(n);
    if (cache) cache.sys = sys;
  }
  const inputs = options.inputs ?? net.devices.map((d) => inputsOf(d.partId));
  const unknownOf = topo.unknownOf;
  const stepInfo = options.step ?? DC;
  const stateOf = options.stateOf ?? (() => undefined);
  const states = options.states ?? net.devices.map((_, k) => stateOf(k));
  const key = options.cacheKey;
  const canCache = cache !== undefined && key !== undefined;
  // The key covers the step method, h and the stiff set; the rest is checked by identity.
  const kept = cache?.assembly;
  let asm: Assembler;
  if (
    canCache &&
    kept &&
    kept.key === key &&
    kept.net === net &&
    kept.sys === sys &&
    sameItems(kept.inputs, inputs) &&
    sameItems(kept.states, states)
  )
    asm = kept.asm;
  else {
    asm = createAssembler(sys, net, topo, inputs, states, stepInfo, options.stiff);
    if (canCache) cache.assembly = { key, net, sys, inputs, states, asm };
  }
  const nonlinear = asm.nonlinear;
  let iterations = 0;
  let factors = 0;
  const factor = (): Lu | null => {
    factors++;
    return factorDense(sys);
  };
  /** A factorization to keep: unknowns in a fill-reducing order (design §5.3, Solver speed). */
  const factorKept = (): Lu | null => {
    factors++;
    return factorOrdered(sys, asm.order());
  };

  const voltagesFrom = (x: Float64Array): Float64Array => {
    const v = new Float64Array(net.nodeCount);
    for (let node = 0; node < net.nodeCount; node++) {
      const u = unknownOf[node] as number;
      v[node] = u < 0 ? 0 : (x[u] as number);
    }
    return v;
  };

  /** Largest |Σ current| at any pin node, and the tolerance for this circuit. */
  const kcl = (v: Float64Array, readings: DeviceReading[]): { residual: number; tol: number } => {
    const sum = asm.kclSum;
    sum.fill(0);
    let biggest = 0;
    for (let k = 0; k < readings.length; k++) {
      const t = (net.devices[k] as (typeof net.devices)[number]).terminals;
      const pc = (readings[k] as DeviceReading).pinCurrents;
      for (let p = 0; p < pc.length; p++) {
        const i = pc[p] as number;
        const node = t[p] as number;
        sum[node] = (sum[node] as number) + i;
        const ai = Math.abs(i);
        if (ai > biggest) biggest = ai;
      }
    }
    let residual = 0;
    for (let node = 0; node < net.pinNodeCount; node++) {
      if ((unknownOf[node] as number) < 0) continue; // reference absorbs the gmin leak
      const leak = GMIN * (v[node] as number);
      const r = Math.abs((sum[node] as number) + leak);
      if (r > residual) residual = r;
    }
    return { residual, tol: Math.max(KCL_ABS, KCL_REL * biggest) };
  };

  /** x + LU⁻¹·(b − A·x): one chord step with a factorization of a nearby matrix. */
  const correct = (lu: Lu, x: Float64Array): Float64Array<ArrayBuffer> | null => {
    const r = asm.rhs;
    asm.residual(x, r);
    const d = solveLu(lu, r);
    if (!d) return null;
    for (let i = 0; i < n; i++) d[i] = (d[i] as number) + (x[i] as number);
    return d;
  };
  const assemble = (x: Float64Array, gShunt: number, scale: number) =>
    asm.assemble(x, gShunt, scale);
  const readingsAt = (v: Float64Array) => asm.readings(v);

  /**
   * One Newton–Raphson run from x0. With `chord`, a nonlinear circuit starts from the cached
   * factorization and refactors only when convergence slows (design §5.3, Solver speed).
   */
  const newton = (
    x0: Float64Array,
    gShunt: number,
    scale: number,
    maxIter: number,
    chord = false,
  ): Pass => {
    asm.begin();
    let x: Float64Array<ArrayBuffer> = Float64Array.from(x0);
    const plain = gShunt === 0 && scale === 1;
    // Linear circuits reuse the factorization while the matrix is unchanged; with chord,
    // nonlinear ones reuse it while it still converges fast.
    const cached = canCache && plain && (!nonlinear || chord);
    let refresh = false;
    let previous = Infinity;
    for (let k = 1; k <= maxIter; k++) {
      iterations++;
      assemble(x, gShunt, scale);
      let next: Float64Array<ArrayBuffer> | null;
      if (cached) {
        if (refresh || cache.key !== key || !cache.lu) {
          cache.lu = factorKept();
          cache.key = cache.lu ? key : null;
          cache.factors++;
        }
        // Nonlinear: the kept LU may be from another linearization, so solve for the
        // correction from the residual (chord), not for the new voltages directly.
        next = !cache.lu ? null : nonlinear ? correct(cache.lu, x) : solveLu(cache.lu, sys.b);
      } else {
        const lu = factor();
        next = lu ? solveLu(lu, sys.b) : null;
      }
      if (!next) return { ok: false, x };
      let maxDelta = 0;
      let small = true;
      for (let i = 0; i < n; i++) {
        const d = Math.abs((next[i] as number) - (x[i] as number));
        if (d > maxDelta) maxDelta = d;
        if (d >= 1e-6 + 1e-6 * Math.abs(next[i] as number)) small = false;
      }
      if (nonlinear && maxDelta > MAX_STEP) {
        const f = MAX_STEP / maxDelta;
        for (let i = 0; i < n; i++)
          next[i] = (x[i] as number) + f * ((next[i] as number) - (x[i] as number));
      }
      x = next;
      // A nonlinear solve normally needs a second iteration to confirm the linearization; the
      // stepped path's guess is the previous step, so the KCL check below is enough (§5.3).
      if (small && (k >= 2 || !nonlinear || (chord && plain))) {
        if (!plain) return { ok: true, x };
        const voltages = voltagesFrom(x);
        const readings = readingsAt(voltages);
        const { residual, tol } = kcl(voltages, readings);
        if (residual < tol) return { ok: true, x, check: { voltages, readings, residual } };
      }
      // Chord: once an update isn't shrinking fast, refactor every iteration (plain Newton).
      if (chord && nonlinear && k >= 2 && maxDelta > CHORD_RATE * previous) refresh = true;
      previous = maxDelta;
    }
    return { ok: false, x };
  };

  const finish = (
    x: Float64Array,
    converged: boolean,
    method: SolveResult['method'],
    check?: Check,
  ): SolveResult => {
    const voltages = check?.voltages ?? voltagesFrom(x);
    const readings = check?.readings ?? readingsAt(voltages);
    return {
      converged,
      method,
      voltages,
      readings,
      kclResidual: check?.residual ?? kcl(voltages, readings).residual,
      iterations,
      factors,
    };
  };

  const zero = new Float64Array(n);
  const maxIter = options.maxIterations;
  const start = new Float64Array(n);
  if (options.guess)
    for (let node = 0; node < net.nodeCount; node++) {
      const u = unknownOf[node] as number;
      const g = options.guess[node];
      if (u >= 0 && g !== undefined && Number.isFinite(g)) start[u] = g;
    }

  // 1. Plain Newton–Raphson, from the previous solution when there is one.
  const chord = options.chord === true && canCache && nonlinear;
  const direct = newton(start, 0, 1, maxIter, chord);
  if (direct.ok) return finish(direct.x, true, 'newton', direct.check);
  if (chord) {
    // A chord solve that fails gets one plain Newton try before the fallbacks (§5.3).
    cache.key = null;
    const again = newton(start, 0, 1, maxIter);
    if (again.ok) return finish(again.x, true, 'newton', again.check);
  }

  // 2. gmin stepping: 1e-2 S down by decades, then the plain problem.
  let x: Float64Array<ArrayBuffer> = zero;
  let gminOk = true;
  for (let g = 1e-2; g >= 1e-12; g /= 10) {
    const p = newton(x, g, 1, Math.max(maxIter, 100));
    if (!p.ok) {
      gminOk = false;
      break;
    }
    x = p.x;
  }
  if (gminOk) {
    const p = newton(x, 0, 1, Math.max(maxIter, 100));
    if (p.ok) return finish(p.x, true, 'gmin-stepping', p.check);
  }

  // 3. Source stepping: 0 → 1 with adaptive steps.
  let good: Float64Array<ArrayBuffer> = Float64Array.from(zero);
  let scale = 0;
  let step = 0.1;
  const first = newton(good, 0, 0, Math.max(maxIter, 100));
  if (first.ok) {
    good = first.x;
    while (scale < 1 && step >= 1e-4) {
      const target = Math.min(1, scale + step);
      const p = newton(good, 0, target, Math.max(maxIter, 100));
      if (p.ok) {
        good = p.x;
        scale = target;
        step = Math.min(step * 2, 0.25);
      } else {
        step /= 2;
      }
    }
    if (scale >= 1) {
      const p = newton(good, 0, 1, Math.max(maxIter, 100));
      if (p.ok) return finish(p.x, true, 'source-stepping', p.check);
    }
  }

  // 4. Give up with the last good solution.
  return finish(scale > 0 ? good : zero, false, 'failed');
}

/** A device's method on a step: stiff capacitors use `be` where the step uses `trap`. */
export function stepFor(
  step: StepInfo,
  be: StepInfo,
  stiff: ((k: number) => boolean) | undefined,
  k: number,
): StepInfo {
  return step.method === 'trap' && stiff?.(k) ? be : step;
}

/** The matrix, right-hand side and current guess that a solve's stampers share. */
interface StampWork {
  a: Float64Array;
  b: Float64Array;
  n: number;
  x: Float64Array;
  /** Matrix entries ever written: only these need clearing, and the residual visits only these. */
  mask: Uint8Array;
  grew: boolean;
}

const touch = (w: StampWork, p: number) => {
  if (w.mask[p] === 0) {
    w.mask[p] = 1;
    w.grew = true;
  }
};

/** One device's stamping context: a class, so making one per device is cheap. */
class Stamper implements StampContext {
  sourceScale = 1;
  private readonly us: Int32Array;
  private readonly w: StampWork;
  constructor(us: Int32Array, w: StampWork) {
    this.us = us;
    this.w = w;
  }
  v(i: number): number {
    const ui = this.us[i] as number;
    return ui < 0 ? 0 : (this.w.x[ui] as number);
  }
  conductance(a: number, c: number, g: number): void {
    const ua = this.us[a] as number;
    const uc = this.us[c] as number;
    const w = this.w;
    const { a: A, n } = w;
    if (ua >= 0) {
      const p = ua * n + ua;
      touch(w, p);
      A[p] = (A[p] as number) + g;
    }
    if (uc >= 0) {
      const p = uc * n + uc;
      touch(w, p);
      A[p] = (A[p] as number) + g;
    }
    if (ua >= 0 && uc >= 0) {
      const p = ua * n + uc;
      const q = uc * n + ua;
      touch(w, p);
      touch(w, q);
      A[p] = (A[p] as number) - g;
      A[q] = (A[q] as number) - g;
    }
  }
  current(a: number, c: number, i: number): void {
    const ua = this.us[a] as number;
    const uc = this.us[c] as number;
    const b = this.w.b;
    if (ua >= 0) b[ua] = (b[ua] as number) - i;
    if (uc >= 0) b[uc] = (b[uc] as number) + i;
  }
}

/** A device's view of a solution's node voltages, for its reading. */
class ReadingView implements SolutionView {
  volts: Float64Array = new Float64Array(0);
  private readonly t: readonly number[];
  constructor(t: readonly number[]) {
    this.t = t;
  }
  v(i: number): number {
    return this.volts[this.t[i] as number] as number;
  }
}

/** The stamping and readings of one circuit, reusable while nothing about it changes. */
export interface Assembler {
  /** Stamps every device into the system at the unknowns `x`, with a shunt and source scale. */
  assemble(x: Float64Array, gShunt: number, scale: number): void;
  /** out = b − A·x, over the matrix entries ever stamped. */
  residual(x: Float64Array, out: Float64Array): void;
  /** Every device's reading at node voltages `v`. */
  readings(v: Float64Array): DeviceReading[];
  /** A fill-reducing elimination order for the stamped pattern, for factorizations kept long. */
  order(): Int32Array;
  /** Starts a Newton run: devices that limit their steps forget the last one. */
  begin(): void;
  /** Some device is nonlinear. */
  readonly nonlinear: boolean;
  /** Scratch: KCL sums by node, and the chord residual. */
  readonly kclSum: Float64Array;
  readonly rhs: Float64Array;
}

/**
 * Builds the stamping for a solve (Phase 2 design §7; Phase 7a design §5.1, §5.3, Solver speed):
 * each device's context is made once, and the matrix's pattern is tracked so clearing it and
 * the chord residual visit only stamped entries. A Newton iteration allocates nothing.
 */
export function createAssembler(
  sys: DenseSystem,
  net: Netlist,
  topo: Topology,
  inputs: readonly InputMap[],
  states: readonly (Float64Array | undefined)[],
  stepInfo: StepInfo,
  stiff?: (k: number) => boolean,
): Assembler {
  const n = sys.n;
  const A = sys.a;
  const b = sys.b;
  const unknownOf = topo.unknownOf;
  const beInfo: StepInfo = { method: 'be', h: stepInfo.h };
  // The system may hold another circuit's entries: start from a clean one.
  clearSystem(sys);
  const work: StampWork = {
    a: A,
    b,
    n,
    x: new Float64Array(n),
    mask: new Uint8Array(n * n),
    grew: true,
  };
  for (let i = 0; i < n; i++) touch(work, i * n + i);
  const devices = net.devices.map((d, k) => {
    const us = new Int32Array(d.terminals.length);
    for (let i = 0; i < us.length; i++) us[i] = unknownOf[d.terminals[i] as number] as number;
    return {
      device: d.device,
      ctx: new Stamper(us, work),
      view: new ReadingView(d.terminals),
      input: inputs[k] as InputMap,
      state: states[k],
      step: stepFor(stepInfo, beInfo, stiff, k),
    };
  });
  const ties = topo.ties.map((t) => ({
    ua: unknownOf[t.a] as number,
    ub: unknownOf[t.b] as number,
  }));
  for (const { ua, ub } of ties) {
    if (ua >= 0) touch(work, ua * n + ua);
    if (ub >= 0) touch(work, ub * n + ub);
    if (ua >= 0 && ub >= 0) {
      touch(work, ua * n + ub);
      touch(work, ub * n + ua);
    }
  }
  // The pattern by row (for the residual) and as flat positions (for clearing).
  let rowStart = new Int32Array(n + 1);
  let cols = new Int32Array(0);
  let flat = new Int32Array(0);
  const index = () => {
    const c: number[] = [];
    for (let i = 0; i < n; i++) {
      rowStart[i] = c.length;
      for (let j = 0; j < n; j++) if (work.mask[i * n + j] === 1) c.push(j);
    }
    rowStart[n] = c.length;
    cols = Int32Array.from(c);
    flat = new Int32Array(c.length);
    for (let i = 0; i < n; i++)
      for (let j = rowStart[i] as number; j < (rowStart[i + 1] as number); j++)
        flat[j] = i * n + (cols[j] as number);
    work.grew = false;
    ordered = null;
  };
  let ordered: Int32Array | null = null;
  rowStart = new Int32Array(n + 1);
  index();

  const beginners = net.devices.filter((d) => d.device.beginSolve).map((d) => d.device);
  return {
    nonlinear: net.devices.some((d) => d.device.nonlinear),
    kclSum: new Float64Array(net.nodeCount),
    rhs: new Float64Array(n),
    begin() {
      for (const d of beginners) d.beginSolve?.();
    },
    assemble(x, gShunt, scale) {
      work.x = x;
      for (let j = 0; j < flat.length; j++) A[flat[j] as number] = 0;
      b.fill(0);
      for (const d of devices) {
        d.ctx.sourceScale = scale;
        d.device.stamp(d.ctx, d.input);
        if (d.state && d.device.reactive)
          d.device.reactive.stampState(d.ctx, d.input, d.step, d.state);
        if (d.state && d.device.discrete) d.device.discrete.stampState(d.ctx, d.input, d.state);
      }
      const g = GMIN + gShunt;
      for (let i = 0; i < n; i++) A[i * n + i] = (A[i * n + i] as number) + g;
      for (const { ua, ub } of ties) {
        if (ua >= 0) A[ua * n + ua] = (A[ua * n + ua] as number) + G_TIE;
        if (ub >= 0) A[ub * n + ub] = (A[ub * n + ub] as number) + G_TIE;
        if (ua >= 0 && ub >= 0) {
          A[ua * n + ub] = (A[ua * n + ub] as number) - G_TIE;
          A[ub * n + ua] = (A[ub * n + ua] as number) - G_TIE;
        }
      }
      if (work.grew) index();
    },
    residual(x, out) {
      for (let i = 0; i < n; i++) {
        let r = b[i] as number;
        const row = i * n;
        for (let j = rowStart[i] as number; j < (rowStart[i + 1] as number); j++) {
          const c = cols[j] as number;
          r -= (A[row + c] as number) * (x[c] as number);
        }
        out[i] = r;
      }
    },
    order() {
      return (ordered ??= minimumDegreeOrder(n, rowStart, cols));
    },
    readings(v) {
      return devices.map((d) => {
        d.view.volts = v;
        return d.device.reading(d.view, d.input, d.state);
      });
    },
  };
}

/** One-off stamping into `sys` (the step choice, `theveninResistances`). */
export function assembleSystem(
  sys: DenseSystem,
  net: Netlist,
  topo: Topology,
  inputs: readonly InputMap[],
  states: readonly (Float64Array | undefined)[],
  stepInfo: StepInfo,
  x: Float64Array,
  gShunt: number,
  scale: number,
  stiff?: (k: number) => boolean,
): void {
  createAssembler(sys, net, topo, inputs, states, stepInfo, stiff).assemble(x, gShunt, scale);
}

/**
 * The resistance each capacitance sees, with every capacitor shorted through its ESR (`hold`)
 * and the circuit linearized at `voltages` (Phase 7a design §5.2). Infinity where nothing
 * conducts. Order: devices in netlist order, then each device's `capacitances()`.
 */
export function theveninResistances(
  net: Netlist,
  topo: Topology,
  inputsOf: (partId: PartId) => InputMap,
  stateOf: (k: number) => Float64Array | undefined,
  voltages: Float64Array | null,
): { partId: PartId; c: number; r: number }[] {
  const entries: { k: number; a: number; b: number; c: number }[] = [];
  net.devices.forEach((d, k) => {
    for (const e of d.device.reactive?.capacitances() ?? []) entries.push({ k, ...e });
  });
  if (entries.length === 0) return [];
  const n = topo.unknowns;
  const sys = createSystem(n);
  const inputs = net.devices.map((d) => inputsOf(d.partId));
  const states = net.devices.map((_, k) => stateOf(k));
  const x = new Float64Array(n);
  if (voltages)
    for (let node = 0; node < net.nodeCount; node++) {
      const u = topo.unknownOf[node] as number;
      if (u >= 0) x[u] = voltages[node] ?? 0;
    }
  const HOLD: StepInfo = { method: 'hold', h: 0 };
  // Each capacitor is left out (open) while the others are shorted through their ESR.
  const luFor = new Map<number, ReturnType<typeof factorDense>>();
  const factorWithout = (k: number) => {
    if (!luFor.has(k)) {
      const without = states.map((st, j) => (j === k ? undefined : st));
      assembleSystem(sys, net, topo, inputs, without, HOLD, x, 0, 1);
      luFor.set(k, factorDense(sys));
    }
    return luFor.get(k) ?? null;
  };
  return entries.map((e) => {
    const d = net.devices[e.k] as (typeof net.devices)[number];
    const ua = topo.unknownOf[d.terminals[e.a] as number] as number;
    const ub = topo.unknownOf[d.terminals[e.b] as number] as number;
    const lu = factorWithout(e.k);
    if (!lu || (ua < 0 && ub < 0)) return { partId: d.partId, c: e.c, r: Infinity };
    const b = new Float64Array(n);
    if (ua >= 0) b[ua] = 1;
    if (ub >= 0) b[ub] = -1;
    const v = solveLu(lu, b);
    if (!v) return { partId: d.partId, c: e.c, r: Infinity };
    const r = (ua >= 0 ? (v[ua] as number) : 0) - (ub >= 0 ? (v[ub] as number) : 0);
    return { partId: d.partId, c: e.c, r };
  });
}
