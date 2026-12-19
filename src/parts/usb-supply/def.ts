import { definePart } from '../../catalog/define.ts';

/** USB 5 V supply with a resettable 500 mA cut-off (REQ-CMP-020). */
export default definePart({
  kind: 'usb-supply',
  category: 'power',
  name: 'USB 5 V supply',
  description:
    'Power from a USB port: 5 V, up to 0.5 A. Ask for more and the port turns itself off until the overload is gone.',
  pins: [
    { id: '+', label: '+ (5 V)' },
    { id: '-', label: '− (GND)' },
  ],
  source: { plus: '+', minus: '-' },
  polarized: true,
  // Rated at its limit; no failure: it turns off instead (REQ-FAIL-020).
  ratings: { maxCurrent: 0.5 },
  labelPrefix: 'USB',
  footprint: { '+': { dx: 0, dy: 0 }, '-': { dx: 0, dy: 1 } },
  flexibleLeads: true,
  variants: [
    {
      defId: 'usb-5v',
      name: 'USB 5 V supply (0.5 A)',
      short: 'USB 5 V',
      icon: '5V',
      params: { voltage: 5, rInternal: 0.2, limit: 0.5 },
    },
  ],
});
