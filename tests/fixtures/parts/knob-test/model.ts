import { defineModel } from '../../../../src/catalog/define.ts';

export default defineModel({
  kind: 'knob-test',
  create() {
    const g = (inputs: Readonly<Record<string, unknown>>) => 1 / Number(inputs['ohms'] ?? 500);
    return {
      internalNodes: 0,
      nonlinear: false,
      paths: () => [[0, 1]],
      stamp: (ctx, inputs) => ctx.conductance(0, 1, g(inputs)),
      reading: (v, inputs) => {
        const i = (v.v(0) - v.v(1)) * g(inputs);
        return { pinCurrents: [i, -i], current: i, power: (i * i) / g(inputs) };
      },
    };
  },
});
