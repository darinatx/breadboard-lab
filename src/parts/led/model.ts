import { defineModel, num } from '../../catalog/define.ts';
import { createJunction } from '../../catalog/junction.ts';

export const NOMINAL_CURRENT = 0.02;
export const LIT_THRESHOLD = 0.0005;

/** Terminals: 0 anode, 1 cathode, 2 internal. Outputs brightness and lit (REQ-CMP-007). */
export default defineModel({
  kind: 'led',
  create(params) {
    const j = createJunction({
      vRef: num(params, 'vRef'),
      iRef: num(params, 'iRef', NOMINAL_CURRENT),
      n: num(params, 'n', 2),
      rs: num(params, 'rs', 2),
      ...(typeof params['bv'] === 'number' ? { bv: params['bv'] } : {}),
    });
    const gs = 1 / j.rs;
    return {
      internalNodes: 1,
      nonlinear: true,
      paths: () => [[0, 1]],
      beginSolve: () => j.begin(),
      stamp(ctx) {
        ctx.conductance(0, 2, gs);
        j.stamp(ctx, 2, 1);
      },
      reading(s) {
        const i = j.current(s.v(2) - s.v(1));
        return {
          pinCurrents: [i, -i],
          current: i,
          power: i * (s.v(0) - s.v(1)),
          outputs: { brightness: Math.max(i, 0) / NOMINAL_CURRENT, lit: i >= LIT_THRESHOLD },
        };
      },
    };
  },
});
