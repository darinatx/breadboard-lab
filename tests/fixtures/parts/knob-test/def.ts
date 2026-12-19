// Test-only part: a resistance set by a slider input (Phase 7a design §5.8; REQ-INS-025).
import { definePart } from '../../../../src/catalog/define.ts';

export default definePart({
  kind: 'knob-test',
  category: 'passive',
  name: 'Knob test part',
  description: 'A test-only resistance set by a slider.',
  pins: [
    { id: 'x', label: 'X' },
    { id: 'y', label: 'Y' },
  ],
  labelPrefix: 'K',
  ratings: { maxPower: 0.25 },
  footprint: { x: { dx: 0, dy: 0 }, y: { dx: 3, dy: 0 } },
  maxSpan: 6,
  inputs: [
    {
      key: 'ohms',
      label: 'Resistance',
      type: 'number',
      min: 100,
      max: 1000,
      step: 10,
      default: 500,
      unit: 'Ω',
    },
  ],
  variants: [{ defId: 'knob-test-1k', name: 'Knob test part', short: 'Knob', params: {} }],
});
