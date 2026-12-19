import { defineModel, num } from '../../catalog/define.ts';

/** Overload time before the port turns off, s (design §5.7). */
export const TRIP_AFTER = 0.05;
/** Time with the overload gone before it turns back on, s. */
export const RESET_AFTER = 0.5;
/** A load above this is "the overload is gone", Ω. */
export const CLEAR_OHMS = 10;
/** Series resistance while turned off, Ω. */
export const TRIPPED_OHMS = 1000;

/** State slots. */
const OVERLOAD = 0;
const TRIPPED = 1;
const CLEAR = 2;

/**
 * Terminals: 0 +, 1 −. A Norton source; tripped, 1 kΩ more in series (REQ-CMP-020). Discrete
 * state: overload time, tripped (0/1) and clear time.
 */
export default defineModel({
  kind: 'usb-supply',
  create(params) {
    const v = num(params, 'voltage', 5);
    const r = num(params, 'rInternal', 0.2);
    const limit = num(params, 'limit', 0.5);
    const gOn = 1 / r;
    const gOff = 1 / (r + TRIPPED_OHMS);
    const tripped = (state?: Float64Array) => (state?.[TRIPPED] ?? 0) > 0;
    const out = (vt: number, state?: Float64Array) => (v - vt) * (tripped(state) ? gOff : gOn);
    return {
      internalNodes: 0,
      nonlinear: false,
      paths: () => [[0, 1]],
      stamp(ctx) {
        ctx.conductance(0, 1, gOn);
        ctx.current(1, 0, v * gOn * ctx.sourceScale);
      },
      discrete: {
        stateSize: 3,
        stampState(ctx, _inputs, state) {
          if (!tripped(state)) return;
          // From 0.2 Ω to 1000.2 Ω: the difference of the two Norton stamps.
          ctx.conductance(0, 1, gOff - gOn);
          ctx.current(1, 0, v * (gOff - gOn) * ctx.sourceScale);
        },
        update(s, _inputs, dt, state) {
          const vt = s.v(0) - s.v(1);
          const i = out(vt, state);
          if (!tripped(state)) {
            state[OVERLOAD] = i > limit ? (state[OVERLOAD] ?? 0) + dt : 0;
            if ((state[OVERLOAD] ?? 0) >= TRIP_AFTER - 1e-12) {
              state[TRIPPED] = 1;
              state[OVERLOAD] = 0;
              state[CLEAR] = 0;
              return true;
            }
            return false;
          }
          const load = i > 1e-12 ? vt / i : Infinity;
          state[CLEAR] = load > CLEAR_OHMS ? (state[CLEAR] ?? 0) + dt : 0;
          if ((state[CLEAR] ?? 0) >= RESET_AFTER - 1e-12) {
            state[TRIPPED] = 0;
            state[CLEAR] = 0;
            return true;
          }
          return false;
        },
      },
      reading(s, _inputs, state) {
        const vt = s.v(0) - s.v(1);
        const i = out(vt, state);
        const off = tripped(state);
        const load = i > 1e-12 ? vt / i : Infinity;
        // What the load would draw with the port on: the card's "asked for" (REQ-CMP-020).
        const wouldDraw = off ? v / (r + load) : Math.max(i, 0);
        return {
          pinCurrents: [-i, i],
          current: i,
          power: vt * i,
          outputs: { terminalVoltage: vt, tripped: off, wouldDraw, limit },
        };
      },
    };
  },
});
