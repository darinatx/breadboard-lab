import { definePart } from '../../catalog/define.ts';
import { BAND_HEX, resistorBands } from './bands.ts';

const E12 = [10, 12, 15, 18, 22, 27, 33, 39, 47, 56, 68, 82];
/** 10 Ω … 820 kΩ in the E12 series, plus 1 MΩ: 61 values (REQ-CMP-005). */
export const RESISTOR_VALUES: readonly number[] = [
  ...[1, 10, 100, 1000, 10000].flatMap((m) => E12.map((v) => v * m)),
  1_000_000,
];

export function formatOhms(r: number): string {
  if (r >= 1e6) return `${r / 1e6} MΩ`;
  if (r >= 1e3) return `${r / 1e3} kΩ`;
  return `${r} Ω`;
}

export default definePart({
  kind: 'resistor',
  category: 'passive',
  name: 'Resistor',
  description: 'Limits current. Higher resistance, less current.',
  pins: [
    { id: '1', label: '1' },
    { id: '2', label: '2' },
  ],
  ratings: { maxPower: 0.25 },
  failure: { kind: 'burned-out', effect: 'open', sound: 'crackle' },
  labelPrefix: 'R',
  footprint: { '1': { dx: 0, dy: 0 }, '2': { dx: 4, dy: 0 } },
  maxSpan: 8,
  variants: RESISTOR_VALUES.map((r) => ({
    defId: `resistor-${r}`,
    name: `${formatOhms(r)} resistor`,
    params: { resistance: r },
    short: formatOhms(r),
    swatch: resistorBands(r).map((b) => BAND_HEX[b]),
  })),
  defaultVariant: 'resistor-470',
});
