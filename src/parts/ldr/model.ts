import { defineModel } from '../../catalog/define.ts';
import type { InputMap } from '../../circuit/document.ts';

/** The curve (REQ-CMP-016): log R is piecewise linear in light through these points. */
export const LDR_CURVE: readonly (readonly [light: number, ohms: number])[] = [
  [0, 1e6],
  [50, 1e4],
  [100, 200],
];

export const lightOf = (inputs: InputMap): number => {
  const l = Number(inputs['light'] ?? 50);
  return Number.isFinite(l) ? Math.min(100, Math.max(0, l)) : 50;
};

/** Resistance at a light level 0–100 %. */
export function ldrOhms(light: number): number {
  const l = Math.min(100, Math.max(0, light));
  for (let k = 1; k < LDR_CURVE.length; k++) {
    const [l0, r0] = LDR_CURVE[k - 1] as readonly [number, number];
    const [l1, r1] = LDR_CURVE[k] as readonly [number, number];
    if (l <= l1) {
      const t = (l - l0) / (l1 - l0);
      return Math.exp(Math.log(r0) + t * (Math.log(r1) - Math.log(r0)));
    }
  }
  return (LDR_CURVE.at(-1) as readonly [number, number])[1];
}

export default defineModel({
  kind: 'ldr',
  create() {
    const g = (inputs: InputMap) => 1 / ldrOhms(lightOf(inputs));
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
          outputs: { resistance: 1 / gi, light: lightOf(inputs) },
        };
      },
    };
  },
});
