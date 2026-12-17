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

/** Number of holes on one board: 630 terminal + 200 rail. */
export const HOLE_COUNT = ROW_COUNT * COLUMNS.length + RAILS.length * RAIL_HOLE_COUNT;

/**
 * A hole's number for compact links (Phase 6 design §2; ADR-015): terminal holes 0…629 row by
 * row (a1, b1, …, j1, a2, …), then rail holes 630…829 rail by rail. null for an invalid key.
 */
export function holeIndex(key: HoleKey): number | null {
  const a = parseHoleKey(key);
  if (!a.ok) return null;
  const h = a.value;
  if (h.kind === 'strip') return (h.row - 1) * COLUMNS.length + COLUMNS.indexOf(h.col);
  return ROW_COUNT * COLUMNS.length + RAILS.indexOf(h.rail) * RAIL_HOLE_COUNT + h.index - 1;
}

/** The inverse of `holeIndex`; null when out of range. */
export function holeAtIndex(i: number): HoleKey | null {
  if (!Number.isInteger(i) || i < 0 || i >= HOLE_COUNT) return null;
  const strips = ROW_COUNT * COLUMNS.length;
  if (i < strips) return `${COLUMNS[i % COLUMNS.length]}${Math.floor(i / COLUMNS.length) + 1}`;
  const r = i - strips;
  return `${RAILS[Math.floor(r / RAIL_HOLE_COUNT)]}:${(r % RAIL_HOLE_COUNT) + 1}`;
}
