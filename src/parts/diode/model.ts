import { defineModel, num } from '../../catalog/define.ts';
import { createJunction } from '../../catalog/junction.ts';

/** Terminals: 0 anode, 1 cathode, 2 internal node between Rs and the junction. */
export default defineModel({
  kind: 'diode',
  create(params) {
    const j = createJunction({
      vRef: num(params, 'vRef'),
      iRef: num(params, 'iRef'),
      n: num(params, 'n', 1),
      rs: num(params, 'rs', 0.01),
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
        return { pinCurrents: [i, -i], current: i, power: i * (s.v(0) - s.v(1)) };
      },
    };
  },
});
