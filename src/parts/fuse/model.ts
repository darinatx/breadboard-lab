import { defineModel, num } from '../../catalog/define.ts';

/** An intact fuse is a small resistance; blown, the engine leaves it out (open). */
export default defineModel({
  kind: 'fuse',
  create(params) {
    const r = num(params, 'resistance', 1);
    const g = 1 / r;
    return {
      internalNodes: 0,
      nonlinear: false,
      paths: () => [[0, 1]],
      stamp: (ctx) => ctx.conductance(0, 1, g),
      reading(s) {
        const i = (s.v(0) - s.v(1)) * g;
        return { pinCurrents: [i, -i], current: i, power: i * i * r };
      },
    };
  },
});
