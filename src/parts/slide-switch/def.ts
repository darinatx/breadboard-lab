import { definePart } from '../../catalog/define.ts';

/** SPDT slide switch (REQ-CMP-008). */
export default definePart({
  kind: 'slide-switch',
  category: 'io',
  name: 'Slide switch',
  description: 'Connects the middle pin to one side or the other.',
  pins: [
    { id: 'a', label: 'A' },
    { id: 'common', label: 'Common' },
    { id: 'b', label: 'B' },
  ],
  labelPrefix: 'SW',
  ratings: { maxCurrent: 0.3 },
  footprint: { a: { dx: 0, dy: 0 }, common: { dx: 1, dy: 0 }, b: { dx: 2, dy: 0 } },
  inputs: [{ key: 'position', label: 'Position', type: 'enum', values: ['a', 'b'], default: 'a' }],
  variants: [
    { defId: 'slide-switch-spdt', name: 'Slide switch', short: 'SPDT', params: { rContact: 0.05 } },
  ],
});
