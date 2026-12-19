import { definePart } from '../../catalog/define.ts';

/** Light-dependent resistor (REQ-CMP-016). */
export default definePart({
  kind: 'ldr',
  category: 'io',
  name: 'Light sensor (LDR)',
  description:
    'A resistor that changes with light: about 1 MΩ in the dark, 10 kΩ in room light and 200 Ω in bright light. Either way round.',
  pins: [
    { id: '1', label: 'Leg 1' },
    { id: '2', label: 'Leg 2' },
  ],
  ratings: { maxPower: 0.1 },
  failure: { kind: 'burned-out', effect: 'open', sound: 'pop' },
  labelPrefix: 'LDR',
  footprint: { '1': { dx: 0, dy: 0 }, '2': { dx: 1, dy: 0 } },
  maxSpan: 3,
  sidedBody: true,
  inputs: [
    {
      key: 'light',
      label: 'Light',
      type: 'number',
      min: 0,
      max: 100,
      step: 1,
      default: 50,
      unit: '%',
      words: [
        { at: 0, text: 'Dark' },
        { at: 25, text: 'Dim' },
        { at: 50, text: 'Room light' },
        { at: 75, text: 'Bright' },
        { at: 100, text: 'Sunlight' },
      ],
    },
  ],
  variants: [{ defId: 'ldr-gl5528', name: 'Light sensor (LDR)', short: 'LDR', params: {} }],
});
