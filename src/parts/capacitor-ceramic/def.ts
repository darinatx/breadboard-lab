import { definePart } from '../../catalog/define.ts';

const E6 = [1, 1.5, 2.2, 3.3, 4.7, 6.8];

/** Value in farads → three-digit code in pF ("104" for 100 nF). */
export function capCode(f: number): string {
  const pf = Math.round(f * 1e12);
  const exp = Math.max(0, String(pf).length - 2);
  return `${String(pf).slice(0, 2)}${exp}`;
}

/** Value in words: "1 nF", "4.7 nF", "100 nF", "1 µF". */
export function capWords(f: number): string {
  if (f >= 1e-6 - 1e-15) return `${Number((f * 1e6).toPrecision(3))} µF`;
  return `${Number((f * 1e9).toPrecision(3))} nF`;
}

const VALUES = [1e-9, 1e-8, 1e-7]
  .flatMap((d) => E6.map((m) => Number((m * d).toPrecision(3))))
  .concat([1e-6]);

/** Ceramic disc capacitor: not polarized, 50 V (REQ-CMP-013). */
export default definePart({
  kind: 'capacitor-ceramic',
  category: 'capacitor',
  name: 'Ceramic capacitor',
  binName: 'Ceramic',
  description:
    'Stores a little charge. Either way round. The number on it is its value in pF: 104 is 100 nF.',
  pins: [
    { id: '1', label: 'Leg 1' },
    { id: '2', label: 'Leg 2' },
  ],
  ratings: { maxWorkingVoltage: 50 },
  labelPrefix: 'C',
  footprint: { '1': { dx: 0, dy: 0 }, '2': { dx: 1, dy: 0 } },
  maxSpan: 3,
  sidedBody: true,
  defaultVariant: 'cap-ceramic-104',
  variants: VALUES.map((c) => ({
    defId: `cap-ceramic-${capCode(c)}`,
    name: `${capWords(c)} ceramic capacitor`,
    short: capWords(c),
    icon: capCode(c),
    params: { capacitance: c, esr: 0.01, code: capCode(c) },
  })),
});
