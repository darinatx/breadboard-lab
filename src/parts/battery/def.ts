import { definePart } from '../../catalog/define.ts';

/** Batteries: ideal source in series with internal resistance (REQ-CMP-004). */
export default definePart({
  kind: 'battery',
  category: 'power',
  name: 'Battery',
  description: 'A battery: a voltage source with a little internal resistance.',
  pins: [
    { id: '+', label: '+' },
    { id: '-', label: '−' },
  ],
  source: { plus: '+', minus: '-' },
  polarized: true,
  failure: { kind: 'overheated', effect: { scale: { rInternal: 20 } }, sound: 'sizzle' },
  labelPrefix: 'B',
  footprint: { '+': { dx: 0, dy: 0 }, '-': { dx: 0, dy: 1 } },
  flexibleLeads: true,
  defaultVariant: 'battery-9v',
  variants: [
    {
      defId: 'battery-9v',
      name: '9 V battery',
      short: '9 V',
      icon: '9V',
      params: { voltage: 9, rInternal: 1.5, capacityMah: 500 },
      ratings: { maxCurrent: 1 },
    },
    {
      defId: 'battery-aa2',
      name: '2 × AA pack (3 V)',
      short: '2 × AA · 3 V',
      icon: '3V',
      params: { voltage: 3, rInternal: 0.3, capacityMah: 2000 },
      ratings: { maxCurrent: 2 },
    },
    {
      defId: 'battery-aa4',
      name: '4 × AA pack (6 V)',
      short: '4 × AA · 6 V',
      icon: '6V',
      params: { voltage: 6, rInternal: 0.6, capacityMah: 2000 },
      ratings: { maxCurrent: 2 },
    },
  ],
});
