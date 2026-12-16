import { definePart } from '../../catalog/define.ts';

/**
 * Multimeter in V or A mode, added between the probes by the engine (ADR-009).
 * Never shown in the parts bin and never saved in a document.
 */
export default definePart({
  kind: 'meter',
  category: 'instrument',
  name: 'Multimeter',
  description:
    'The multimeter as the circuit sees it: 10 MΩ across in volts mode, 0.1 Ω in series in amps mode.',
  pins: [
    { id: 'red', label: 'Red probe' },
    { id: 'black', label: 'Black probe' },
  ],
  labelPrefix: 'M',
  footprint: { red: { dx: 0, dy: 0 }, black: { dx: 1, dy: 0 } },
  flexibleLeads: true,
  hidden: true,
  instrument: true,
  // Amps mode has a 400 mA fast-blow fuse (REQ-FAIL-011).
  thermal: { tau: 0.5 },
  failure: { kind: 'blown', effect: 'open', sound: 'snap' },
  variants: [
    { defId: 'meter-voltage', name: 'Multimeter (volts)', params: { resistance: 10e6 } },
    {
      defId: 'meter-current',
      name: 'Multimeter (amps)',
      params: { resistance: 0.1 },
      ratings: { maxCurrent: 0.4 },
    },
  ],
});
