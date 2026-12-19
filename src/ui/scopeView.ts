/**
 * The scope card's text and screen geometry (Phase 7a design §2.1, §5.6; REQ-INS-021…023). Pure.
 * The screen's viewBox is 500 × 400: 10 divisions of 50 across and 8 of 50 up, stretched to 16:10.
 */
import type { ChannelFrame, ScopeReadouts } from '../sim/instruments/scope.ts';
import type { ChannelState } from '../store/scope.ts';
import { si } from './format.ts';

export const SCREEN_W = 500;
export const SCREEN_H = 400;
export const DIV = 50;
const MID = SCREEN_H / 2;
/** Far enough off the screen to clip, near enough to draw. */
const Y_LIMIT = 4 * SCREEN_H;

const minus = (s: string) => s.replace(/^-/, '−');

export const timeDivText = (s: number) => si(s, 's', { trim: true });
export const voltsDivText = (v: number) => si(v, 'V', { trim: true });
/** A position (the middle line's voltage), 3 figures at most. */
export const offsetText = (v: number) =>
  minus(si(Math.abs(v) < 1e-9 ? 0 : v, 'V', { digits: 3, trim: true }));

/** The meter's resolution: smaller is zero (REQ-INS-005). */
const volts = (v: number) =>
  Number.isFinite(v) ? minus(si(Math.abs(v) < 1e-4 ? 0 : v, 'V')) : '—';

export interface ReadoutTile {
  label: string;
  value: string;
  /** The period under the frequency. */
  sub?: string;
}

/** Max, Min, Pk-pk, Avg and Freq (with the period), in the meter's units and figures (REQ-INS-023). */
export function readoutTiles(r: ScopeReadouts): ReadoutTile[] {
  const freq: ReadoutTile =
    r.freq !== null && r.period !== null
      ? { label: 'Freq', value: si(r.freq, 'Hz'), sub: si(r.period, 's') }
      : { label: 'Freq', value: '—' };
  return [
    { label: 'Max', value: volts(r.max) },
    { label: 'Min', value: volts(r.min) },
    { label: 'Pk-pk', value: volts(r.pkpk) },
    { label: 'Avg', value: volts(r.avg) },
    freq,
  ];
}

type Scale = Pick<ChannelState, 'voltsPerDiv' | 'offset'>;

/** Screen y of a voltage on a channel's scale (the middle line is its position). */
export const yOf = (v: number, ch: Scale) =>
  Math.max(-Y_LIMIT, Math.min(Y_LIMIT, MID - ((v - ch.offset) / ch.voltsPerDiv) * DIV));

const tenthOfDiv = (v: number, ch: Scale) => {
  const q = ch.voltsPerDiv / 10;
  return Number((Math.round(v / q) * q).toPrecision(12));
};

/** The voltage at screen y, to a tenth of a division (dragging the trigger level). */
export const levelFromY = (y: number, ch: Scale) =>
  tenthOfDiv(ch.offset + ((MID - y) / DIV) * ch.voltsPerDiv, ch);

/** Trigger level keys: arrows a tenth of a division, Page Up/Down a whole one. */
export function levelKey(level: number, ch: Scale, key: string): number | null {
  const d =
    key === 'ArrowUp' || key === 'ArrowRight'
      ? 0.1
      : key === 'ArrowDown' || key === 'ArrowLeft'
        ? -0.1
        : key === 'PageUp'
          ? 1
          : key === 'PageDown'
            ? -1
            : null;
  return d === null ? null : tenthOfDiv(level + d * ch.voltsPerDiv, ch);
}

const n = (v: number) => String(Math.round(v * 10) / 10);

/**
 * The trace: each column's min and max joined to the next, so edges stay sharp and a slow
 * curve reads as a line. Columns with no data leave a gap.
 */
export function tracePath(f: ChannelFrame, ch: Scale): string {
  let d = '';
  let last: number | null = null;
  for (let i = 0; i < f.min.length; i++) {
    const lo = f.min[i] as number;
    const hi = f.max[i] as number;
    if (!Number.isFinite(lo) || !Number.isFinite(hi)) {
      last = null;
      continue;
    }
    const x = n(i + 0.5);
    const yHi = yOf(hi, ch);
    const yLo = yOf(lo, ch);
    // Enter at the end nearer the previous column.
    const prev: number | null = last;
    const hiFirst: boolean = prev === null || Math.abs(prev - yHi) <= Math.abs(prev - yLo);
    const a: number = hiFirst ? yHi : yLo;
    const b: number = hiFirst ? yLo : yHi;
    d += `${prev === null ? 'M' : 'L'}${x} ${n(a)}`;
    if (a !== b || prev === null) d += `L${x} ${n(b)}`;
    last = b;
  }
  return d;
}
