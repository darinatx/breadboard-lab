import { defineModel, num } from '../../catalog/define.ts';
import type { InputMap } from '../../circuit/document.ts';

/** Neither side of the track ever reaches 0 Ω (REQ-CMP-015). */
export const MIN_FRACTION = 0.01;

/** Position 0…1 from the input (0–100 %). */
export const positionOf = (inputs: InputMap): number => {
  const p = Number(inputs['position'] ?? 50);
  return Number.isFinite(p) ? Math.min(1, Math.max(0, p / 100)) : 0.5;
};

/** Resistances A–wiper and wiper–B at a position 0…1 (design §5.7). */
export function sides(r: number, p: number): { ra: number; rb: number } {
  return { ra: r * Math.max(p, MIN_FRACTION), rb: r * Math.max(1 - p, MIN_FRACTION) };
}

/**
 * Terminals: 0 A, 1 wiper, 2 B. Two conductances. Damaged ('model' failure): `damaged` names
 * the side that burned, 'a' or 'b', and that side is open (REQ-FAIL-020).
 */
export default defineModel({
  kind: 'potentiometer',
  create(params) {
    const r = num(params, 'resistance', 10000);
    const damaged = params['damaged'];
    const openA = damaged === 'a' || damaged === 'yes';
    const openB = damaged === 'b';
    const g = (inputs: InputMap) => {
      const { ra, rb } = sides(r, positionOf(inputs));
      return { ga: openA ? 0 : 1 / ra, gb: openB ? 0 : 1 / rb };
    };
    return {
      internalNodes: 0,
      nonlinear: false,
      paths: () => {
        const out: [number, number][] = [];
        if (!openA) out.push([0, 1]);
        if (!openB) out.push([1, 2]);
        return out;
      },
      stamp(ctx, inputs) {
        const { ga, gb } = g(inputs);
        if (ga > 0) ctx.conductance(0, 1, ga);
        if (gb > 0) ctx.conductance(1, 2, gb);
      },
      reading(s, inputs) {
        const { ga, gb } = g(inputs);
        const va = s.v(0) - s.v(1);
        const vb = s.v(1) - s.v(2);
        const ia = va * ga;
        const ib = vb * gb;
        return {
          pinCurrents: [ia, ib - ia, -ib],
          // The larger of the two side currents, signed as it flows through the track.
          current: Math.abs(ia) >= Math.abs(ib) ? ia : ib,
          power: va * ia + vb * ib,
          outputs: { position: Math.round(positionOf(inputs) * 100) },
        };
      },
      failureDetail(s, inputs) {
        const { ga, gb } = g(inputs);
        const pa = (s.v(0) - s.v(1)) ** 2 * ga;
        const pb = (s.v(1) - s.v(2)) ** 2 * gb;
        return pa >= pb ? 'a' : 'b';
      },
    };
  },
});
