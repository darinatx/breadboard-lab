/**
 * Number formatting for readings: 4 significant figures with SI prefixes, trailing zeros kept
 * ("4.500 V"), as a meter shows them (design §10; REQ-INS-005). `trim` drops them for prose.
 */
const PREFIXES: [number, string][] = [
  [1e6, 'M'],
  [1e3, 'k'],
  [1, ''],
  [1e-3, 'm'],
  [1e-6, 'µ'],
  [1e-9, 'n'],
];

export function si(
  value: number,
  unit: string,
  opts: { digits?: number; trim?: boolean } = {},
): string {
  const digits = opts.digits ?? 4;
  if (!Number.isFinite(value)) return `— ${unit}`;
  if (value === 0) return opts.trim ? `0 ${unit}` : `${(0).toFixed(digits - 1)} ${unit}`;
  const abs = Math.abs(value);
  const [scale, prefix] = PREFIXES.find(([s]) => abs >= s * 0.99995) ??
    PREFIXES[PREFIXES.length - 1] ?? [1, ''];
  const scaled = value / scale;
  let text = scaled.toPrecision(digits);
  // 999.95 m rounds up to "1000" m: move to the next prefix.
  if (Math.abs(Number(text)) >= 1000 && scale < 1e6)
    return si(Math.sign(value) * 1000 * scale, unit, opts);
  if (opts.trim) text = Number(text).toString();
  return `${text} ${prefix}${unit}`;
}

/** The smallest reading the meter shows; anything smaller is zero (REQ-INS-005). */
const RESOLUTION: Record<string, number> = { V: 1e-4, A: 1e-7 };

/** Meter display text (REQ-INS-005…008). */
export function meterText(
  r: { mode: string; state: string; value: number | null } | undefined,
): string {
  if (!r || r.mode === 'off') return '';
  if (r.state === 'no-probe') return '- - - -';
  if (r.state === 'powered') return 'PWR';
  if (r.state === 'over' || r.state === 'open') return 'OL';
  if (r.state === 'fuse') return 'FUSE';
  const unit = r.mode === 'V' ? 'V' : r.mode === 'A' ? 'A' : 'Ω';
  if (r.value === null) return '- - - -';
  const value = Math.abs(r.value) < (RESOLUTION[r.mode] ?? 0) ? 0 : r.value;
  return si(value, unit);
}

/** A rated quantity beside its limit (REQ-INS-011; Phase 4 design §11). */
export interface LimitRow {
  key: 'current' | 'power' | 'reverse' | 'voltage';
  label: string;
  text: string;
  /** The limit alone, e.g. "20 mA". */
  max: string;
  /** The live value alone, e.g. "14.9 mA". */
  value: string;
  /** Live value ÷ limit. */
  fraction: number;
  /** ok below 80% of the limit, warn from 80%, over above it. */
  level: 'ok' | 'warn' | 'over';
}

/** Above the limit by more than solver rounding (1 ppm): a supply holding its limit isn't over. */
const OVER = 1 + 1e-6;
const level = (fraction: number): LimitRow['level'] =>
  fraction > OVER ? 'over' : fraction >= 0.8 ? 'warn' : 'ok';
const limit = (x: number, unit: string) => si(x, unit, { trim: true });

/** Live rows for a running part: current, power and (when reversed) reverse voltage. */
export function limitRows(
  r: {
    maxCurrent?: number;
    maxPower?: number;
    maxReverseVoltage?: number;
    maxWorkingVoltage?: number;
    maxReverseWorkingVoltage?: number;
  },
  live: { current: number; power: number; across: number },
): LimitRow[] {
  const rows: LimitRow[] = [];
  if (r.maxCurrent) {
    const i = Math.abs(live.current);
    rows.push({
      key: 'current',
      label: 'Current',
      text: `${si(i, 'A')} of ${limit(r.maxCurrent, 'A')} max`,
      max: limit(r.maxCurrent, 'A'),
      value: si(i, 'A', { digits: 3 }),
      fraction: i / r.maxCurrent,
      level: level(i / r.maxCurrent),
    });
  }
  if (r.maxPower) {
    const p = Math.abs(live.power);
    rows.push({
      key: 'power',
      label: 'Power',
      text: `${si(p, 'W')} of ${limit(r.maxPower, 'W')} max`,
      max: limit(r.maxPower, 'W'),
      value: si(p, 'W', { digits: 3 }),
      fraction: p / r.maxPower,
      level: level(p / r.maxPower),
    });
  }
  if (r.maxReverseVoltage && live.across < 0) {
    const v = -live.across;
    rows.push({
      key: 'reverse',
      label: 'Reverse voltage',
      text: `${si(v, 'V')} of ${limit(r.maxReverseVoltage, 'V')} max`,
      max: limit(r.maxReverseVoltage, 'V'),
      value: si(v, 'V', { digits: 3 }),
      fraction: v / r.maxReverseVoltage,
      level: level(v / r.maxReverseVoltage),
    });
  }
  // Capacitors (REQ-FAIL-021, 022): reversed against the reverse rating where there is one,
  // otherwise either direction against the working voltage.
  const reversed = live.across < 0 && !!r.maxReverseWorkingVoltage;
  const vMax = reversed ? r.maxReverseWorkingVoltage : r.maxWorkingVoltage;
  if (vMax) {
    const v = Math.abs(live.across);
    rows.push({
      key: reversed ? 'reverse' : 'voltage',
      label: reversed ? 'Reverse voltage' : 'Voltage',
      text: `${si(v, 'V')} of ${limit(vMax, 'V')} max`,
      max: limit(vMax, 'V'),
      value: si(v, 'V', { digits: 3 }),
      fraction: v / vMax,
      level: level(v / vMax),
    });
  }
  return rows;
}

/** Short pin name for the inspector's pin tiles: "Anode (+, long leg)" → "Anode +". */
export function pinShort(label: string): string {
  if (/^\d+$/.test(label)) return `Leg ${label}`;
  const m = /^(.*?)\s*\(([^)]*)\)\s*$/.exec(label);
  if (!m) return label;
  const sign = /^[+−-]/.exec(m[2] ?? '')?.[0];
  return sign ? `${m[1]} ${sign}` : (m[1] ?? label);
}

/** Ratings as inspector tiles while stopped (REQ-INS-011): "Max current" over "20 mA". */
export function ratingTiles(r: {
  maxCurrent?: number;
  maxPower?: number;
  maxReverseVoltage?: number;
  maxWorkingVoltage?: number;
  maxReverseWorkingVoltage?: number;
}): { key: LimitRow['key']; label: string; value: string }[] {
  const tiles: { key: LimitRow['key']; label: string; value: string }[] = [];
  if (r.maxCurrent)
    tiles.push({ key: 'current', label: 'Max current', value: limit(r.maxCurrent, 'A') });
  if (r.maxPower) tiles.push({ key: 'power', label: 'Max power', value: limit(r.maxPower, 'W') });
  if (r.maxWorkingVoltage)
    tiles.push({ key: 'voltage', label: 'Max voltage', value: limit(r.maxWorkingVoltage, 'V') });
  const reverse = r.maxReverseVoltage ?? r.maxReverseWorkingVoltage;
  if (reverse) tiles.push({ key: 'reverse', label: 'Max reverse', value: limit(reverse, 'V') });
  return tiles;
}

/** Joins each number to its unit with a no-break space, so running text never splits them (guidelines §5). */
export function keepUnits(text: string): string {
  return text.replace(/(\d) ([pnµumkM]?(?:Ah|A|V|W|Ω|s))(?![A-Za-z])/g, '$1 $2');
}
