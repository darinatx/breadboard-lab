import { definePart } from '../../catalog/define.ts';

/** 10 kΩ NTC thermistor, B = 3950 (REQ-CMP-017). */
export default definePart({
  kind: 'thermistor',
  category: 'io',
  name: 'Thermistor',
  description:
    'A resistor that changes with temperature: 10 kΩ at 25 °C, less when warmer, more when colder. Either way round.',
  pins: [
    { id: '1', label: 'Leg 1' },
    { id: '2', label: 'Leg 2' },
  ],
  ratings: { maxPower: 0.1 },
  failure: { kind: 'burned-out', effect: 'open', sound: 'pop' },
  labelPrefix: 'TH',
  footprint: { '1': { dx: 0, dy: 0 }, '2': { dx: 1, dy: 0 } },
  maxSpan: 3,
  sidedBody: true,
  inputs: [
    {
      key: 'temperature',
      label: 'Temperature',
      type: 'number',
      min: -20,
      max: 100,
      step: 1,
      default: 25,
      unit: '°C',
    },
  ],
  variants: [
    {
      defId: 'thermistor-10k',
      name: '10 kΩ thermistor (NTC)',
      short: '10 kΩ NTC',
      params: { r25: 10000, beta: 3950 },
    },
  ],
});
