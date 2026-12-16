/**
 * DC operating point: Newton–Raphson with damping, then gmin stepping, then source
 * stepping (Phase 2 design §7; REQ-SIM-006, 007, 008). Pure; never throws.
 */
import type { InputMap, PartId } from '../../circuit/document.ts';
import type { DeviceReading, SolutionView, StampContext } from '../../catalog/define.ts';
import { clearSystem, createSystem, solveDense, type DenseSystem } from '../mna/dense.ts';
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
}

export interface SolveResult {
  converged: boolean;
  method: 'newton' | 'gmin-stepping' | 'source-stepping' | 'failed';
  /** Voltage of every node (pin and internal), by node id. */
  voltages: Float64Array;
  readings: DeviceReading[];
  kclResidual: number;
}

interface Pass {
  ok: boolean;
  x: Float64Array<ArrayBuffer>;
}

export function solveOperatingPoint(
  net: Netlist,
  topo: Topology,
  inputsOf: (partId: PartId) => InputMap,
  options: SolveOptions,
): SolveResult {
  const n = topo.unknowns;
  const sys = createSystem(n);
  const nonlinear = net.devices.some((d) => d.device.nonlinear);
  const inputs = net.devices.map((d) => inputsOf(d.partId));
  const unknownOf = topo.unknownOf;

  const voltagesFrom = (x: Float64Array): Float64Array => {
    const v = new Float64Array(net.nodeCount);
    for (let node = 0; node < net.nodeCount; node++) {
      const u = unknownOf[node] as number;
      v[node] = u < 0 ? 0 : (x[u] as number);
    }
    return v;
  };

  const readingsAt = (v: Float64Array): DeviceReading[] =>
    net.devices.map((d, k) => {
      const view: SolutionView = { v: (i) => v[d.terminals[i] as number] as number };
      return d.device.reading(view, inputs[k] as InputMap);
    });

  /** Largest |Σ current| at any pin node, and the tolerance for this circuit. */
  const kcl = (v: Float64Array, readings: DeviceReading[]): { residual: number; tol: number } => {
    const sum = new Float64Array(net.nodeCount);
    let biggest = 0;
    readings.forEach((r, k) => {
      const t = (net.devices[k] as (typeof net.devices)[number]).terminals;
      r.pinCurrents.forEach((i, p) => {
        const node = t[p] as number;
        sum[node] = (sum[node] as number) + i;
        biggest = Math.max(biggest, Math.abs(i));
      });
    });
    let residual = 0;
    for (let node = 0; node < net.pinNodeCount; node++) {
      if ((unknownOf[node] as number) < 0) continue; // reference absorbs the gmin leak
      const leak = GMIN * (v[node] as number);
      residual = Math.max(residual, Math.abs((sum[node] as number) + leak));
    }
    return { residual, tol: Math.max(KCL_ABS, KCL_REL * biggest) };
  };

  const assemble = (x: Float64Array, gShunt: number, scale: number): void => {
    clearSystem(sys);
    const A = sys.a;
    const b = sys.b;
    for (let k = 0; k < net.devices.length; k++) {
      const d = net.devices[k] as (typeof net.devices)[number];
      const t = d.terminals;
      const u = (i: number) => unknownOf[t[i] as number] as number;
      const ctx: StampContext = {
        sourceScale: scale,
        v: (i) => {
          const ui = u(i);
          return ui < 0 ? 0 : (x[ui] as number);
        },
        conductance(a, c, g) {
          const ua = u(a);
          const uc = u(c);
          if (ua >= 0) A[ua * n + ua] = (A[ua * n + ua] as number) + g;
          if (uc >= 0) A[uc * n + uc] = (A[uc * n + uc] as number) + g;
          if (ua >= 0 && uc >= 0) {
            A[ua * n + uc] = (A[ua * n + uc] as number) - g;
            A[uc * n + ua] = (A[uc * n + ua] as number) - g;
          }
        },
        current(a, c, i) {
          const ua = u(a);
          const uc = u(c);
          if (ua >= 0) b[ua] = (b[ua] as number) - i;
          if (uc >= 0) b[uc] = (b[uc] as number) + i;
        },
      };
      d.device.stamp(ctx, inputs[k] as InputMap);
    }
    const g = GMIN + gShunt;
    for (let i = 0; i < n; i++) A[i * n + i] = (A[i * n + i] as number) + g;
    for (const t of topo.ties) {
      const ua = unknownOf[t.a] as number;
      const ub = unknownOf[t.b] as number;
      if (ua >= 0) A[ua * n + ua] = (A[ua * n + ua] as number) + G_TIE;
      if (ub >= 0) A[ub * n + ub] = (A[ub * n + ub] as number) + G_TIE;
      if (ua >= 0 && ub >= 0) {
        A[ua * n + ub] = (A[ua * n + ub] as number) - G_TIE;
        A[ub * n + ua] = (A[ub * n + ua] as number) - G_TIE;
      }
    }
  };

  /** One Newton–Raphson run from x0. */
  const newton = (x0: Float64Array, gShunt: number, scale: number, maxIter: number): Pass => {
    for (const d of net.devices) d.device.beginSolve?.();
    let x: Float64Array<ArrayBuffer> = Float64Array.from(x0);
    for (let k = 1; k <= maxIter; k++) {
      assemble(x, gShunt, scale);
      const next = solveDense(sys as DenseSystem);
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
      if (small && (k >= 2 || !nonlinear)) {
        if (gShunt > 0 || scale < 1) return { ok: true, x };
        const v = voltagesFrom(x);
        const { residual, tol } = kcl(v, readingsAt(v));
        if (residual < tol) return { ok: true, x };
      }
    }
    return { ok: false, x };
  };

  const finish = (
    x: Float64Array,
    converged: boolean,
    method: SolveResult['method'],
  ): SolveResult => {
    const voltages = voltagesFrom(x);
    const readings = readingsAt(voltages);
    return { converged, method, voltages, readings, kclResidual: kcl(voltages, readings).residual };
  };

  const zero = new Float64Array(n);
  const maxIter = options.maxIterations;

  // 1. Plain Newton–Raphson.
  const direct = newton(zero, 0, 1, maxIter);
  if (direct.ok) return finish(direct.x, true, 'newton');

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
    if (p.ok) return finish(p.x, true, 'gmin-stepping');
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
      if (p.ok) return finish(p.x, true, 'source-stepping');
    }
  }

  // 4. Give up with the last good solution.
  return finish(scale > 0 ? good : zero, false, 'failed');
}
