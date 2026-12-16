/** Hole addressing for a full-size 830-point breadboard (design §3.1; REQ-BB-001, 002, 007). */
import { err, ok, type Result } from '../core/result.ts';

export const COLUMNS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'] as const;
export const RAILS = ['top+', 'top-', 'bottom+', 'bottom-'] as const;
export const ROW_COUNT = 63;
export const RAIL_HOLE_COUNT = 50;

export type Column = (typeof COLUMNS)[number];
export type RailId = (typeof RAILS)[number];
export type HoleAddress =
  { kind: 'strip'; row: number; col: Column } | { kind: 'rail'; rail: RailId; index: number };
/** Canonical key: "c10" for terminal holes, "top+:7" for rail holes. */
export type HoleKey = string;
export type BoardNetId = string;

export type BoardError =
  { code: 'invalid-hole-key'; key: string } | { code: 'unknown-board-net'; net: string };

const STRIP_KEY = /^([a-j])([1-9]\d?)$/;
const RAIL_KEY = /^(top|bottom)([+-]):([1-9]\d?)$/;

export function parseHoleKey(key: string): Result<HoleAddress, BoardError> {
  const s = STRIP_KEY.exec(key);
  if (s) {
    const row = Number(s[2]);
    if (row <= ROW_COUNT) return ok({ kind: 'strip', row, col: s[1] as Column });
  }
  const r = RAIL_KEY.exec(key);
  if (r) {
    const index = Number(r[3]);
    if (index <= RAIL_HOLE_COUNT)
      return ok({ kind: 'rail', rail: `${r[1]}${r[2]}` as RailId, index });
  }
  return err({ code: 'invalid-hole-key', key });
}

export function formatHoleKey(a: HoleAddress): HoleKey {
  return a.kind === 'strip' ? `${a.col}${a.row}` : `${a.rail}:${a.index}`;
}

export function terminalHoleKeys(): HoleKey[] {
  const out: HoleKey[] = [];
  for (let row = 1; row <= ROW_COUNT; row++) for (const col of COLUMNS) out.push(`${col}${row}`);
  return out;
}

export function railHoleKeys(): HoleKey[] {
  const out: HoleKey[] = [];
  for (const rail of RAILS) for (let i = 1; i <= RAIL_HOLE_COUNT; i++) out.push(`${rail}:${i}`);
  return out;
}

/** All 830 holes in a stable order: rails first, then terminal holes row by row. */
export function allHoleKeys(): HoleKey[] {
  return [...railHoleKeys(), ...terminalHoleKeys()];
}
