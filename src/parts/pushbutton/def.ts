import { definePart } from '../../catalog/define.ts';

/** Four-leg momentary tactile button (REQ-CMP-009). */
export default definePart({
  kind: 'pushbutton',
  category: 'io',
  name: 'Pushbutton',
  description:
    'Joins its two rows only while pressed. The two legs in the same row are always joined.',
  pins: [
    { id: '1a', label: '1a' },
    { id: '1b', label: '1b' },
    { id: '2a', label: '2a' },
    { id: '2b', label: '2b' },
  ],
  labelPrefix: 'S',
  ratings: { maxCurrent: 0.05 },
  // Straddles the channel: 1a in row e, 1b in row f of the same column; side 2 two rows over.
  footprint: {
    '1a': { dx: 0, dy: 0 },
    '1b': { dx: 0, dy: -3 },
    '2a': { dx: 2, dy: 0 },
    '2b': { dx: 2, dy: -3 },
  },
  // Side 1 (1a, 1b) and side 2 (2a, 2b) on one strip are always joined (REQ-LES-014).
  separatePins: {
    pairs: [
      ['1a', '2a'],
      ['1a', '2b'],
      ['1b', '2a'],
      ['1b', '2b'],
    ],
    mistake: 'not-across-channel',
  },
  inputs: [{ key: 'pressed', label: 'Pressed', type: 'boolean', default: false }],
  variants: [
    {
      defId: 'pushbutton-tactile',
      name: 'Pushbutton',
      short: 'Tactile',
      params: { rContact: 0.05 },
    },
  ],
});
