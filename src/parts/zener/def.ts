import { definePart } from '../../catalog/define.ts';

/** Zener voltage and its dynamic resistance (design §5.7). */
const ZENERS = [
  { vz: 3.3, rz: 5, code: '3V3' },
  { vz: 5.1, rz: 10, code: '5V1' },
  { vz: 9.1, rz: 15, code: '9V1' },
];

/** Zener diode: a diode forward, a steady voltage in reverse (REQ-CMP-018). */
export default definePart({
  kind: 'zener',
  category: 'semiconductor',
  name: 'Zener diode',
  description:
    'Conducts forward like a diode. Backwards, it holds its Zener voltage: use it with a resistor to make a steady voltage.',
  pins: [
    { id: 'anode', label: 'Anode' },
    { id: 'cathode', label: 'Cathode (band)' },
  ],
  polarized: true,
  ratings: { maxPower: 0.5 },
  // Real Zeners usually fail short (REQ-FAIL-020).
  failure: { kind: 'burned-out', effect: 'model', sound: 'pop' },
  labelPrefix: 'D',
  footprint: { anode: { dx: 0, dy: 0 }, cathode: { dx: 4, dy: 0 } },
  maxSpan: 8,
  defaultVariant: 'zener-5v1',
  variants: ZENERS.map(({ vz, rz, code }) => ({
    defId: `zener-${code.toLowerCase()}`,
    name: `${vz} V Zener diode`,
    short: `${vz} V`,
    icon: code,
    // Forward: the 1N4001-like diode's parameters (REQ-CMP-006).
    params: { vRef: 0.7, iRef: 0.01, n: 1.9, rs: 0.05, vz, rz, code },
  })),
});
