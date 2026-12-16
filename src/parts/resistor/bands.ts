/** Four-band color code for a resistance (REQ-CMP-010). Pure. */
export const BAND_COLORS = [
  'black',
  'brown',
  'red',
  'orange',
  'yellow',
  'green',
  'blue',
  'violet',
  'grey',
  'white',
] as const;
export type BandColor = (typeof BAND_COLORS)[number] | 'gold' | 'silver';

/** [first digit, second digit, multiplier, tolerance] — tolerance gold (±5%). */
export function resistorBands(ohms: number): [BandColor, BandColor, BandColor, BandColor] {
  const exp = Math.floor(Math.log10(ohms) + 1e-9) - 1;
  const digits = Math.round(ohms / 10 ** exp);
  const d1 = Math.floor(digits / 10);
  const d2 = digits % 10;
  const multiplier: BandColor =
    exp === -1 ? 'gold' : exp === -2 ? 'silver' : (BAND_COLORS[exp] ?? 'black');
  return [BAND_COLORS[d1] ?? 'black', BAND_COLORS[d2] ?? 'black', multiplier, 'gold'];
}

/** Value back from bands (for the round-trip test). */
export function bandsToOhms(bands: readonly BandColor[]): number {
  const digit = (c: BandColor | undefined) =>
    BAND_COLORS.indexOf(c as (typeof BAND_COLORS)[number]);
  const m = bands[2] === 'gold' ? -1 : bands[2] === 'silver' ? -2 : digit(bands[2]);
  return (digit(bands[0]) * 10 + digit(bands[1])) * 10 ** m;
}

export const BAND_HEX: Record<BandColor, string> = {
  black: '#1b1b1b',
  brown: '#7a4a24',
  red: '#d22f2f',
  orange: '#ef7d16',
  yellow: '#f3d21b',
  green: '#2f9e44',
  blue: '#1f5fd1',
  violet: '#8b48c9',
  grey: '#8a8a8a',
  white: '#f5f5f5',
  gold: '#c8a23a',
  silver: '#bfc5cc',
};
