import { defineModel, num } from '../../../../src/catalog/define.ts';

export default defineModel({
  kind: 'ohmic-test',
  create(params) {
    const g = 1 / num(params, 'resistance', 1);
    return {
      internalNodes: 0,
      nonlinear: false,
      paths: () => [[0, 1]],
      stamp: (ctx) => ctx.conductance(0, 1, g),
      reading: (v) => {
        const i = (v.v(0) - v.v(1)) * g;
        return { pinCurrents: [i, -i], current: i, power: (i * i) / g };
      },
    };
  },
});
