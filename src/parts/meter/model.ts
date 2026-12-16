import { defineModel, num } from '../../catalog/define.ts';

/** A resistance between the probes; current is positive into the red probe. */
export default defineModel({
  kind: 'meter',
  create(params) {
    const r = num(params, 'resistance', 10e6);
    const g = 1 / r;
    return {
      internalNodes: 0,
      nonlinear: false,
      paths: () => [[0, 1]],
      stamp: (ctx) => ctx.conductance(0, 1, g),
      reading(s) {
        const v = s.v(0) - s.v(1);
        const i = v * g;
        return { pinCurrents: [i, -i], current: i, power: v * i, outputs: { voltage: v } };
      },
    };
  },
});
