import { definePart } from '../../catalog/define.ts';

const COLORS = [
  ['red', 'Red', 2.0, '#ff3b3b'],
  ['yellow', 'Yellow', 2.1, '#ffd23b'],
  ['green', 'Green', 2.2, '#3bd96b'],
  ['blue', 'Blue', 3.0, '#3b8bff'],
  ['white', 'White', 3.1, '#f4f7ff'],
] as const;

/** 5 mm LEDs; forward voltage at 20 mA per color (REQ-CMP-007). */
export default definePart({
  kind: 'led',
  category: 'semiconductor',
  name: 'LED',
  description:
    'Light-emitting diode. Lights when current flows from the long leg (anode) to the short leg (cathode).',
  pins: [
    { id: 'anode', label: 'Anode (+, long leg)' },
    { id: 'cathode', label: 'Cathode (−, short leg)' },
  ],
  ratings: { maxCurrent: 0.02, maxReverseVoltage: 5 },
  failure: { kind: 'burned-out', effect: 'open', sound: 'pop' },
  polarized: true,
  sidedBody: true,
  labelPrefix: 'LED',
  footprint: { anode: { dx: 0, dy: 0 }, cathode: { dx: 1, dy: 0 } },
  maxSpan: 3,
  defaultVariant: 'led-red',
  variants: COLORS.map(([id, name, vf, hex]) => ({
    defId: `led-${id}`,
    name: `${name} LED`,
    params: { color: id, vRef: vf, iRef: 0.02, n: 2, rs: 2, bv: 5 },
    short: name,
    swatch: [hex],
  })),
});
