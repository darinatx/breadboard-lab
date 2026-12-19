/**
 * Capacitor companion model shared by capacitor part models (Phase 7a design §5.3; ADR-016).
 * The series ESR is folded into a Norton equivalent, so no internal node is needed. Pure.
 *
 * State: [0] v, the voltage across the capacitance (first pin positive); [1] i, the branch
 * current from the first pin to the second at the last committed step.
 */
import type { Device, SolutionView, StampContext, StepInfo } from './define.ts';

export interface CapacitorParams {
  /** Farads. */
  c: number;
  /** Equivalent series resistance, Ω (never 0). */
  esr: number;
  /** Leakage conductance across the terminals, S. */
  gLeak: number;
}

/** Conductance and source voltage of the branch for one step; g = 0 when it's open. */
export function companion(
  p: CapacitorParams,
  step: StepInfo,
  state: Float64Array,
): { g: number; vEq: number } {
  const v = state[0] ?? 0;
  const i = state[1] ?? 0;
  switch (step.method) {
    case 'hold':
      return { g: 1 / p.esr, vEq: v };
    case 'be':
      return { g: 1 / (step.h / p.c + p.esr), vEq: v };
    case 'trap':
      return { g: 1 / (step.h / (2 * p.c) + p.esr), vEq: v + (i * step.h) / (2 * p.c) };
    default:
      return { g: 0, vEq: v };
  }
}

/** A two-terminal capacitor device. */
export function capacitorDevice(p: CapacitorParams): Device {
  // The branch as last stamped, so readings agree with the solve exactly (KCL check).
  let g = 0;
  let vEq = 0;
  const vab = (s: SolutionView) => s.v(0) - s.v(1);
  return {
    internalNodes: 0,
    nonlinear: false,
    // A capacitor passes changing current, so it closes a circuit for topology purposes.
    paths: () => [[0, 1]],
    stamp(ctx: StampContext) {
      g = 0;
      if (p.gLeak > 0) ctx.conductance(0, 1, p.gLeak);
    },
    reactive: {
      stateSize: 2,
      capacitances: () => [{ a: 0, b: 1, c: p.c }],
      stampState(ctx, _inputs, step, state) {
        ({ g, vEq } = companion(p, step, state));
        if (g === 0) return;
        ctx.conductance(0, 1, g);
        // A source of vEq with + at the first pin, behind 1/g.
        ctx.current(1, 0, g * vEq);
      },
      commit(view, _inputs, step, state) {
        if (step.method !== 'be' && step.method !== 'trap') return;
        const c = companion(p, step, state);
        const v = vab(view);
        const i = c.g * (v - c.vEq);
        state[0] = v - i * p.esr;
        state[1] = i;
      },
    },
    reading(view, _inputs, state) {
      const v = vab(view);
      const iCap = g === 0 ? 0 : g * (v - vEq);
      const i = iCap + p.gLeak * v;
      const stored = state ? (state[0] ?? 0) : v;
      return {
        pinCurrents: [i, -i],
        current: i,
        power: v * i,
        outputs: {
          voltage: stored,
          energy: 0.5 * p.c * stored * stored,
          reverse: stored < -0.1,
        },
      };
    },
  };
}
