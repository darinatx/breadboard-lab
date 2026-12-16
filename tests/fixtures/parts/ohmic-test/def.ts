// Test-only part: proves a new folder is discovered with no other change (REQ-CMP-002).
import { definePart } from '../../../../src/catalog/define.ts';

export default definePart({
  kind: 'ohmic-test',
  category: 'passive',
  name: 'Ohmic test part',
  description: 'A test-only two-terminal resistance.',
  pins: [
    { id: 'x', label: 'X' },
    { id: 'y', label: 'Y' },
  ],
  labelPrefix: 'X',
  ratings: { maxPower: 0.25 },
  footprint: { x: { dx: 0, dy: 0 }, y: { dx: 3, dy: 0 } },
  maxSpan: 6,
  variants: [
    {
      defId: 'ohmic-test-250',
      name: '250 Ω test part',
      short: '250 Ω',
      params: { resistance: 250 },
    },
  ],
});
