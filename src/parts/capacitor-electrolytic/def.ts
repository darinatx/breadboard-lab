import { definePart } from '../../catalog/define.ts';

const E6 = [1, 1.5, 2.2, 3.3, 4.7, 6.8];

const VALUES = [1e-6, 1e-5, 1e-4]
  .flatMap((d) => E6.map((m) => Number((m * d).toPrecision(3))))
  .concat([1e-3]);

const uF = (c: number) => Number((c * 1e6).toPrecision(3));
/** Cans of 100 µF and up are 16 V; smaller ones 25 V (REQ-CMP-014). */
const ratedV = (c: number) => (c >= 1e-4 - 1e-12 ? 16 : 25);
/** ESR falls with size: 2 Ω at 1 µF to about 0.06 Ω at 1000 µF (design §5.7). */
const esrOf = (c: number) => Math.min(2, Math.max(0.05, 2 / Math.sqrt(uF(c))));

/** Polarized aluminium electrolytic capacitor (REQ-CMP-014, REQ-FAIL-021, 022). */
export default definePart({
  kind: 'capacitor-electrolytic',
  category: 'capacitor',
  name: 'Electrolytic capacitor',
  binName: 'Electrolytic',
  description:
    'Stores a lot of charge. Polarized: the striped leg goes to −. Burst if put in backwards or over its voltage.',
  pins: [
    { id: '+', label: '+ (long leg)' },
    { id: '-', label: '− (striped side)' },
  ],
  polarized: true,
  ratings: { maxReverseWorkingVoltage: 1 },
  thermal: { tau: 1 },
  failure: { kind: 'vented', effect: 'open', sound: 'pop' },
  labelPrefix: 'C',
  footprint: { '+': { dx: 0, dy: 0 }, '-': { dx: 1, dy: 0 } },
  maxSpan: 3,
  sidedBody: true,
  defaultVariant: 'cap-elec-100u',
  variants: VALUES.map((c) => ({
    defId: `cap-elec-${uF(c)}u`,
    name: `${uF(c)} µF electrolytic (${ratedV(c)} V)`,
    short: `${uF(c)} µF ${ratedV(c)} V`,
    icon: `${uF(c)}µ`,
    params: {
      capacitance: c,
      esr: Number(esrOf(c).toPrecision(3)),
      // 1 MΩ per 100 µF (REQ-CMP-014).
      gLeak: c / 1e-4 / 1e6,
      ratedVoltage: ratedV(c),
    },
    ratings: { maxWorkingVoltage: ratedV(c) },
  })),
});
