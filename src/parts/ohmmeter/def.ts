import { definePart } from '../../catalog/define.ts';

/**
 * Multimeter in Ω / continuity mode: a 1 mA test current out of the red probe, in parallel
 * with 1 GΩ. Solved with every battery removed (ADR-009). Hidden; never saved.
 */
export default definePart({
  kind: 'ohmmeter',
  category: 'instrument',
  name: 'Ohmmeter',
  description: 'The multimeter in resistance mode, as the circuit sees it.',
  pins: [
    { id: 'red', label: 'Red probe' },
    { id: 'black', label: 'Black probe' },
  ],
  source: { plus: 'red', minus: 'black' },
  labelPrefix: 'M',
  footprint: { red: { dx: 0, dy: 0 }, black: { dx: 1, dy: 0 } },
  flexibleLeads: true,
  hidden: true,
  instrument: true,
  variants: [
    { defId: 'ohmmeter-1ma', name: 'Ohmmeter', params: { testCurrent: 1e-3, rParallel: 1e9 } },
  ],
});
