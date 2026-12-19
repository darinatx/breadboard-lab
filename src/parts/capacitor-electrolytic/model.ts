import { capacitorDevice } from '../../catalog/capacitance.ts';
import { defineModel, num } from '../../catalog/define.ts';

/** Capacitance with ESR and leakage (REQ-CMP-014; Phase 7a design §5.7). */
export default defineModel({
  kind: 'capacitor-electrolytic',
  create: (params) =>
    capacitorDevice({
      c: num(params, 'capacitance', 1e-4),
      esr: num(params, 'esr', 0.2),
      gLeak: num(params, 'gLeak', 1e-6),
    }),
});
