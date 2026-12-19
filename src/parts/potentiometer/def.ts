import { definePart } from '../../catalog/define.ts';

const VALUES = [1000, 10000, 100000];
const words = (r: number) => (r >= 1e3 ? `${r / 1e3} kΩ` : `${r} Ω`);

/** Linear potentiometer with a wiper the player turns while running (REQ-CMP-015). */
export default definePart({
  kind: 'potentiometer',
  category: 'passive',
  name: 'Potentiometer',
  description:
    'A resistor with a third leg, the wiper, that slides along it. Turn the knob to share the resistance between the two ends.',
  pins: [
    { id: 'a', label: 'End A' },
    { id: 'wiper', label: 'Wiper' },
    { id: 'b', label: 'End B' },
  ],
  labelPrefix: 'RV',
  // Track power, both sides together (REQ-FAIL-020).
  ratings: { maxPower: 0.1 },
  // Fails on whichever side ran hotter; that side goes open (design §5.7).
  failure: { kind: 'burned-out', effect: 'model', sound: 'pop' },
  footprint: { a: { dx: 0, dy: 0 }, wiper: { dx: 1, dy: 0 }, b: { dx: 2, dy: 0 } },
  inputs: [
    {
      key: 'position',
      label: 'Position',
      type: 'number',
      min: 0,
      max: 100,
      step: 1,
      default: 50,
      unit: '%',
      knob: true,
    },
  ],
  defaultVariant: 'pot-10k',
  variants: VALUES.map((r) => ({
    defId: `pot-${r >= 1e3 ? `${r / 1e3}k` : r}`,
    name: `${words(r)} potentiometer`,
    short: words(r),
    icon: r >= 1e3 ? `${r / 1e3}k` : String(r),
    params: { resistance: r },
  })),
});
