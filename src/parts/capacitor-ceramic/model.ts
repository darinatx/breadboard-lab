import { capacitorDevice } from '../../catalog/capacitance.ts';
import { defineModel, num } from '../../catalog/define.ts';

/** Ideal capacitance with a 10 mΩ ESR (REQ-CMP-013; Phase 7a design §5.7). */
export default defineModel({
  kind: 'capacitor-ceramic',
  create: (params) =>
    capacitorDevice({
      c: num(params, 'capacitance', 1e-7),
      esr: num(params, 'esr', 0.01),
      gLeak: 0,
    }),
});
