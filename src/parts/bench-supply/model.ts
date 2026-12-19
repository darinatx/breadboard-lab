import { defineModel, num } from '../../catalog/define.ts';
import type { InputMap } from '../../circuit/document.ts';

/** Width of the limit's knee, as a fraction of the limit (design §5.7). */
export const KNEE = 0.005;
/** The display shows CC above this fraction of the limit. */
export const CC_FRACTION = 0.98;

export const settingsOf = (inputs: InputMap): { v: number; limit: number } => {
  const v = Number(inputs['voltage'] ?? 5);
  const limit = Number(inputs['limit'] ?? 0.5);
  return {
    v: Number.isFinite(v) ? Math.min(15, Math.max(0, v)) : 5,
    limit: Number.isFinite(limit) ? Math.min(1, Math.max(0.01, limit)) : 0.5,
  };
};

/** w·ln(1 + e^(x/w)) without overflow, and its slope (the logistic). */
function softplus(x: number, w: number): { f: number; df: number } {
  const z = x / w;
  if (z > 0) {
    const e = Math.exp(-z);
    return { f: x + w * Math.log1p(e), df: 1 / (1 + e) };
  }
  const e = Math.exp(z);
  return { f: w * Math.log1p(e), df: e / (1 + e) };
}

/**
 * Output current at terminal voltage `vt`: the constant-voltage current (V − vt)/R_out, smoothly
 * capped at the limit (design §5.7). Returns the current and its slope di/dvt.
 */
export function outputCurrent(
  v: number,
  limit: number,
  rOut: number,
  vt: number,
): { i: number; di: number } {
  const icv = (v - vt) / rOut;
  const s = softplus(icv - limit, KNEE * limit);
  return { i: icv - s.f, di: -(1 - s.df) / rOut };
}

/** Terminals: 0 +, 1 −. Never fails: it limits instead (REQ-FAIL-020). */
export default defineModel({
  kind: 'bench-supply',
  create(params) {
    const rOut = num(params, 'rInternal', 0.05);
    return {
      internalNodes: 0,
      nonlinear: true,
      paths: () => [[0, 1]],
      stamp(ctx, inputs) {
        const { v, limit } = settingsOf(inputs);
        const vt0 = ctx.v(0) - ctx.v(1);
        const { i, di } = outputCurrent(v * ctx.sourceScale, limit, rOut, vt0);
        // Linearized: i ≈ i0 + di·(vt − vt0), out of + (as the battery's Norton source).
        const g = Math.max(-di, 1e-9);
        ctx.conductance(0, 1, g);
        ctx.current(1, 0, i + g * vt0);
      },
      reading(s, inputs) {
        const { v, limit } = settingsOf(inputs);
        const vt = s.v(0) - s.v(1);
        const { i } = outputCurrent(v, limit, rOut, vt);
        return {
          pinCurrents: [-i, i],
          current: i,
          power: vt * i,
          outputs: { terminalVoltage: vt, outputCurrent: i, cc: i > CC_FRACTION * limit },
        };
      },
    };
  },
});
