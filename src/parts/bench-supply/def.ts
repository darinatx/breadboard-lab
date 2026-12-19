import { definePart } from '../../catalog/define.ts';

/** Adjustable bench supply: 0–15 V with a 10 mA–1 A current limit (REQ-CMP-019). */
export default definePart({
  kind: 'bench-supply',
  category: 'power',
  name: 'Bench supply',
  description:
    'An adjustable power supply. Set the voltage, and a current limit it will never go over: if the circuit asks for more, the voltage drops instead (CC).',
  pins: [
    { id: '+', label: '+ (red)' },
    { id: '-', label: '− (black)' },
  ],
  source: { plus: '+', minus: '-' },
  polarized: true,
  // Rated at its largest limit; no failure: it limits instead (REQ-FAIL-020).
  ratings: { maxCurrent: 1 },
  labelPrefix: 'PS',
  footprint: { '+': { dx: 0, dy: 0 }, '-': { dx: 0, dy: 1 } },
  flexibleLeads: true,
  inputs: [
    {
      key: 'voltage',
      label: 'Voltage',
      type: 'number',
      min: 0,
      max: 15,
      step: 0.1,
      default: 5,
      unit: 'V',
    },
    {
      key: 'limit',
      label: 'Current limit',
      type: 'number',
      min: 0.01,
      max: 1,
      step: 0.01,
      default: 0.5,
      unit: 'A',
      // Its card reads current against this limit, not the 1 A rating (design §2).
      rating: 'maxCurrent',
    },
  ],
  variants: [
    {
      defId: 'bench-supply-15v',
      name: 'Bench supply (0–15 V, 1 A)',
      short: '0–15 V',
      icon: '15V',
      params: { rInternal: 0.05 },
    },
  ],
});
