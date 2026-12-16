import { definePart } from '../../catalog/define.ts';

/** General-purpose silicon diode, 1N4001-like (REQ-CMP-006). */
export default definePart({
  kind: 'diode',
  category: 'semiconductor',
  name: 'Diode',
  description: 'Lets current flow one way only (anode to cathode), dropping about 0.7 V.',
  pins: [
    { id: 'anode', label: 'Anode' },
    { id: 'cathode', label: 'Cathode' },
  ],
  polarized: true,
  ratings: { maxCurrent: 1, maxReverseVoltage: 50 },
  failure: { kind: 'burned-out', effect: 'open', sound: 'pop' },
  labelPrefix: 'D',
  footprint: { anode: { dx: 0, dy: 0 }, cathode: { dx: 4, dy: 0 } },
  maxSpan: 8,
  variants: [
    {
      defId: 'diode-1n4001',
      name: 'Diode (1N4001-like)',
      short: '1N4001',
      params: { vRef: 0.7, iRef: 0.01, n: 1.9, rs: 0.05, bv: 50 },
    },
  ],
});
