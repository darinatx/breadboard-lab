/**
 * Shockley junction with series resistance, shared by diode-like part models
 * (Phase 2 design §5.1, §5.2). Pure.
 */
import type { StampContext } from './define.ts';

/** Thermal voltage at 300 K. */
export const VT = 0.025852;
/** Conductance always present across a junction (design §5.1). */
export const JUNCTION_GMIN = 1e-12;
const MAX_EXP = 80;

export interface JunctionParams {
  /** Forward voltage at iRef, including the series-resistance drop. */
  vRef: number;
  iRef: number;
  /** Ideality factor. */
  n: number;
  /** Series resistance, Ω. */
  rs: number;
  /** Reverse breakdown voltage (Phase 4 design §7); none when absent. */
  bv?: number;
}

/** Reverse current at exactly −bv (Phase 4 design §7). */
export const BREAKDOWN_CURRENT = 1e-3;

/** e^x, continued linearly beyond MAX_EXP so values and slopes stay finite. */
function safeExp(x: number): { e: number; de: number } {
  if (x <= MAX_EXP) {
    const e = Math.exp(x);
    return { e, de: e };
  }
  const e0 = Math.exp(MAX_EXP);
  return { e: e0 * (1 + x - MAX_EXP), de: e0 };
}

/** SPICE-style junction voltage limiting. */
export function pnjlim(vNew: number, vOld: number, nvt: number, vCrit: number): number {
  if (vNew > vCrit && Math.abs(vNew - vOld) > 2 * nvt) {
    if (vOld > 0) {
      const arg = 1 + (vNew - vOld) / nvt;
      return arg > 0 ? vOld + nvt * Math.log(arg) : vCrit;
    }
    return nvt * Math.log(vNew / nvt);
  }
  return vNew;
}

export interface Junction {
  readonly is: number;
  readonly rs: number;
  begin(): void;
  /** Stamps the junction between local terminals a (p side) and c (n side) at the limited guess. */
  stamp(ctx: StampContext, a: number, c: number): void;
  /** Junction current (a → c) at junction voltage v, including the gmin leak. */
  current(v: number): number;
}

export function createJunction(p: JunctionParams): Junction {
  const nvt = p.n * VT;
  const is = p.iRef / (Math.exp((p.vRef - p.iRef * p.rs) / nvt) - 1);
  const vCrit = nvt * Math.log(nvt / (Math.SQRT2 * is));
  let vOld = 0;
  const bv = p.bv;
  const vCritB = nvt * Math.log(nvt / (Math.SQRT2 * BREAKDOWN_CURRENT));
  /** Breakdown term: −I_BV·e^(−(v + bv)/nVt) and its slope (zero without bv). */
  const breakdown = (v: number): { i: number; g: number } => {
    if (bv === undefined) return { i: 0, g: 0 };
    const { e, de } = safeExp(-(v + bv) / nvt);
    return { i: -BREAKDOWN_CURRENT * e, g: (BREAKDOWN_CURRENT * de) / nvt };
  };
  const current = (v: number) => is * (safeExp(v / nvt).e - 1) + JUNCTION_GMIN * v + breakdown(v).i;
  return {
    is,
    rs: p.rs,
    begin() {
      vOld = 0;
    },
    stamp(ctx, a, c) {
      let vj = pnjlim(ctx.v(a) - ctx.v(c), vOld, nvt, vCrit);
      // The same limiting, mirrored about −bv, for the breakdown side.
      if (bv !== undefined) vj = -pnjlim(-vj - bv, -vOld - bv, nvt, vCritB) - bv;
      vOld = vj;
      const { e, de } = safeExp(vj / nvt);
      const b = breakdown(vj);
      const i = is * (e - 1) + JUNCTION_GMIN * vj + b.i;
      const g = (is * de) / nvt + JUNCTION_GMIN + b.g;
      ctx.conductance(a, c, g);
      ctx.current(a, c, i - g * vj);
    },
    current,
  };
}
