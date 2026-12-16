import { defineModel, num } from '../../catalog/define.ts';

/** Norton equivalent: current V/R into +, conductance 1/R across (Phase 2 design §5.1). */
export default defineModel({
  kind: 'battery',
  create(params) {
    const v = num(params, 'voltage');
    const r = num(params, 'rInternal', 1);
    const g = 1 / r;
    return {
      internalNodes: 0,
      nonlinear: false,
      paths: () => [[0, 1]],
      stamp(ctx) {
        ctx.conductance(0, 1, g);
        ctx.current(1, 0, (v * ctx.sourceScale) / r);
      },
      reading(s) {
        const vt = s.v(0) - s.v(1);
        const iOut = (v - vt) / r;
        return {
          pinCurrents: [-iOut, iOut],
          current: iOut,
          power: vt * iOut,
          outputs: { terminalVoltage: vt, internalPower: iOut * iOut * r },
        };
      },
    };
  },
});
