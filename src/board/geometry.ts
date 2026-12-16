/**
 * Board geometry in board units (1 unit = one 0.1 in hole pitch), landscape, y down
 * (design §3.2; REQ-BB-002, REQ-BB-008). Every hole sits on the integer grid.
 */
import {
  allHoleKeys,
  parseHoleKey,
  type Column,
  type HoleAddress,
  type HoleKey,
  type RailId,
} from './keys.ts';

export interface Point {
  x: number;
  y: number;
}

export const COLUMN_Y: Readonly<Record<Column, number>> = {
  j: 3,
  i: 4,
  h: 5,
  g: 6,
  f: 7,
  e: 10,
  d: 11,
  c: 12,
  b: 13,
  a: 14,
};
export const RAIL_Y: Readonly<Record<RailId, number>> = {
  'top+': 0,
  'top-': 1,
  'bottom-': 16,
  'bottom+': 17,
};
/** y of the row-number label lines (labels only, no holes). */
export const ROW_LABEL_Y = { top: 2, bottom: 15 } as const;
/** x of the column-letter labels. */
export const COLUMN_LABEL_X = { left: -0.5, right: 64.5 } as const;
/** The center channel spans y between the f and e lines. */
export const CHANNEL = { y1: 7.5, y2: 9.5 } as const;
/** x where split rails break (between rail index 25 at x=31 and 26 at x=33). */
export const SPLIT_X = 32;

export const BOARD_BOUNDS = { minX: -1.5, maxX: 65.5, minY: -1, maxY: 18 } as const;
export const BOARD_WIDTH = BOARD_BOUNDS.maxX - BOARD_BOUNDS.minX;
export const BOARD_HEIGHT = BOARD_BOUNDS.maxY - BOARD_BOUNDS.minY;

/** Rail hole x: groups of 5 holes 1 unit apart, with an empty slot between groups. */
export function railX(index: number): number {
  const g = Math.floor((index - 1) / 5);
  const k = (index - 1) % 5;
  return 3 + 6 * g + k;
}

export function positionOf(a: HoleAddress): Point {
  return a.kind === 'strip'
    ? { x: a.row, y: COLUMN_Y[a.col] }
    : { x: railX(a.index), y: RAIL_Y[a.rail] };
}

const byGridPoint = new Map<string, HoleKey>();
for (const key of allHoleKeys()) {
  const r = parseHoleKey(key);
  if (r.ok) {
    const p = positionOf(r.value);
    byGridPoint.set(`${p.x},${p.y}`, key);
  }
}

/** Largest usable tolerance: strictly under half the pitch, so no point can match two holes. */
export const MAX_HIT_TOLERANCE = 0.49;

/** The hole nearest (x, y) within `tol` board units, or null. O(1). */
export function holeAt(x: number, y: number, tol: number): HoleKey | null {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  const t = Math.min(Math.max(tol, 0), MAX_HIT_TOLERANCE);
  const gx = Math.round(x);
  const gy = Math.round(y);
  const key = byGridPoint.get(`${gx},${gy}`);
  if (key === undefined) return null;
  return Math.hypot(x - gx, y - gy) <= t ? key : null;
}
