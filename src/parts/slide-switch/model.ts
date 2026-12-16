import { defineModel, num } from '../../catalog/define.ts';

/** Terminals: 0 a, 1 common, 2 b. */
export default defineModel({
  kind: 'slide-switch',
  create(params) {
    const g = 1 / num(params, 'rContact', 0.05);
    const throwOf = (inputs: Readonly<Record<string, unknown>>) =>
      inputs['position'] === 'b' ? 2 : 0;
    return {
      internalNodes: 0,
      nonlinear: false,
      paths: (inputs) => [[1, throwOf(inputs)]],
      stamp: (ctx, inputs) => ctx.conductance(1, throwOf(inputs), g),
      reading(s, inputs) {
        const t = throwOf(inputs);
        const i = (s.v(1) - s.v(t)) * g;
        const pinCurrents = [0, i, 0];
        pinCurrents[t] = -i;
        return { pinCurrents, current: i, power: (i * i) / g };
      },
    };
  },
});
