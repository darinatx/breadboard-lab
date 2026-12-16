import { defineModel, num } from '../../catalog/define.ts';

export const OHMMETER_TEST_CURRENT = 1e-3;
export const OHMMETER_R_PARALLEL = 1e9;

/** Terminals: 0 red, 1 black. Current source pushes testCurrent out of red. */
export default defineModel({
  kind: 'ohmmeter',
  create(params) {
    const i = num(params, 'testCurrent', OHMMETER_TEST_CURRENT);
    const g = 1 / num(params, 'rParallel', OHMMETER_R_PARALLEL);
    return {
      internalNodes: 0,
      nonlinear: false,
      paths: () => [[0, 1]],
      stamp(ctx) {
        ctx.conductance(0, 1, g);
        ctx.current(1, 0, i * ctx.sourceScale);
      },
      reading(s) {
        const v = s.v(0) - s.v(1);
        const out = i - v * g; // current out of red into the circuit
        return { pinCurrents: [-out, out], current: out, power: v * out, outputs: { voltage: v } };
      },
    };
  },
});
