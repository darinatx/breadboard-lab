import { defineModel, num } from '../../catalog/define.ts';

/** Terminals: 0 1a, 1 1b, 2 2a, 3 2b. */
export default defineModel({
  kind: 'pushbutton',
  create(params) {
    const g = 1 / num(params, 'rContact', 0.05);
    const pressed = (inputs: Readonly<Record<string, unknown>>) => inputs['pressed'] === true;
    return {
      internalNodes: 0,
      nonlinear: false,
      paths: (inputs) =>
        pressed(inputs)
          ? [
              [0, 1],
              [2, 3],
              [0, 2],
            ]
          : [
              [0, 1],
              [2, 3],
            ],
      stamp(ctx, inputs) {
        ctx.conductance(0, 1, g);
        ctx.conductance(2, 3, g);
        if (pressed(inputs)) ctx.conductance(0, 2, g);
      },
      reading(s, inputs) {
        const i01 = (s.v(0) - s.v(1)) * g;
        const i23 = (s.v(2) - s.v(3)) * g;
        const i02 = pressed(inputs) ? (s.v(0) - s.v(2)) * g : 0;
        return {
          pinCurrents: [i01 + i02, -i01, i23 - i02, -i23],
          current: i02,
          power: (i01 * i01 + i23 * i23 + i02 * i02) / g,
        };
      },
    };
  },
});
