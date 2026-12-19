import { defineModel, num } from '../../catalog/define.ts';
import { BREAKDOWN_CURRENT, createJunction, VT } from '../../catalog/junction.ts';

/** The current at which the Zener voltage is specified, A. */
export const ZENER_TEST_CURRENT = 0.01;
/** A damaged Zener is a short (REQ-FAIL-020). */
export const SHORT_OHMS = 1;

/**
 * Terminals: 0 anode, 1 cathode, 2 forward junction's inner node, 3 breakdown branch's inner node.
 * Forward: the diode's junction behind Rs. Reverse: a breakdown-only junction (ideality 1) behind
 * Rz, its knee placed so the branch drops exactly Vz at the test current (design §5.7).
 */
export default defineModel({
  kind: 'zener',
  create(params) {
    if (params['damaged'] !== undefined) {
      const g = 1 / SHORT_OHMS;
      return {
        internalNodes: 2,
        nonlinear: false,
        paths: () => [[0, 1]],
        stamp: (ctx) => ctx.conductance(0, 1, g),
        reading(s) {
          const i = (s.v(0) - s.v(1)) * g;
          return { pinCurrents: [i, -i], current: i, power: i * i * SHORT_OHMS };
        },
      };
    }
    const vz = num(params, 'vz', 5.1);
    const rz = num(params, 'rz', 10);
    const fwd = createJunction({
      vRef: num(params, 'vRef'),
      iRef: num(params, 'iRef'),
      n: num(params, 'n', 1),
      rs: num(params, 'rs', 0.05),
    });
    // bv: the breakdown junction's own drop at the test current is bv + Vt·ln(I/I_BV).
    const bv = vz - ZENER_TEST_CURRENT * rz - VT * Math.log(ZENER_TEST_CURRENT / BREAKDOWN_CURRENT);
    // Its forward side is kept negligible: 1 nA at 0.7 V would still be dwarfed by `fwd`.
    const rev = createJunction({ vRef: 2, iRef: 1e-6, n: 1, rs: rz, bv });
    const gs = 1 / fwd.rs;
    const gz = 1 / rz;
    return {
      internalNodes: 2,
      nonlinear: true,
      paths: () => [[0, 1]],
      beginSolve() {
        fwd.begin();
        rev.begin();
      },
      stamp(ctx) {
        ctx.conductance(0, 2, gs);
        fwd.stamp(ctx, 2, 1);
        ctx.conductance(1, 3, gz);
        rev.stamp(ctx, 0, 3);
      },
      reading(s) {
        const i = fwd.current(s.v(2) - s.v(1)) + rev.current(s.v(0) - s.v(3));
        return { pinCurrents: [i, -i], current: i, power: i * (s.v(0) - s.v(1)) };
      },
    };
  },
});
