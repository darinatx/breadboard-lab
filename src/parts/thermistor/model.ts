import { defineModel, num } from '../../catalog/define.ts';
import type { InputMap } from '../../circuit/document.ts';

const KELVIN = 273.15;
const T25 = 25 + KELVIN;

export const temperatureOf = (inputs: InputMap): number => {
  const t = Number(inputs['temperature'] ?? 25);
  return Number.isFinite(t) ? Math.min(100, Math.max(-20, t)) : 25;
};

/** The B-equation: R = R25 · exp(B (1/T − 1/298.15)), T in kelvin (REQ-CMP-017). */
export const thermistorOhms = (r25: number, beta: number, celsius: number): number =>
  r25 * Math.exp(beta * (1 / (celsius + KELVIN) - 1 / T25));

/** Self-heating is not modeled: the slider is the temperature (REQ-CMP-017). */
export default defineModel({
  kind: 'thermistor',
  create(params) {
    const r25 = num(params, 'r25', 10000);
    const beta = num(params, 'beta', 3950);
    const g = (inputs: InputMap) => 1 / thermistorOhms(r25, beta, temperatureOf(inputs));
    return {
      internalNodes: 0,
      nonlinear: false,
      paths: () => [[0, 1]],
      stamp: (ctx, inputs) => ctx.conductance(0, 1, g(inputs)),
      reading(s, inputs) {
        const gi = g(inputs);
        const v = s.v(0) - s.v(1);
        const i = v * gi;
        return {
          pinCurrents: [i, -i],
          current: i,
          power: v * i,
          outputs: { resistance: 1 / gi, temperature: temperatureOf(inputs) },
        };
      },
    };
  },
});
