import { definePart } from '../../catalog/define.ts';

const FUSES = [
  [100, 3],
  [250, 1],
  [500, 0.4],
] as const;

/** Fast-blow glass fuses (REQ-FAIL-010, REQ-CMP-012; Phase 4 design §3). */
export default definePart({
  kind: 'fuse',
  category: 'protection',
  name: 'Fuse',
  description:
    'Protects a circuit: it conducts normally, but too much current melts its thin wire and opens the circuit.',
  pins: [
    { id: '1', label: '1' },
    { id: '2', label: '2' },
  ],
  thermal: { tau: 0.5 },
  failure: { kind: 'blown', effect: 'open', sound: 'snap' },
  labelPrefix: 'F',
  footprint: { '1': { dx: 0, dy: 0 }, '2': { dx: 4, dy: 0 } },
  maxSpan: 8,
  defaultVariant: 'fuse-250ma',
  variants: FUSES.map(([ma, ohms]) => ({
    defId: `fuse-${ma}ma`,
    name: `${ma} mA fast-blow fuse`,
    short: `${ma} mA`,
    params: { resistance: ohms },
    ratings: { maxCurrent: ma / 1000 },
  })),
});
