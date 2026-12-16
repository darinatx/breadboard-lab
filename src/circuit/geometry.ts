/** Hole ⇄ point helpers for editing (Phase 3 design §4). Pure. */
import { holeAt, positionOf } from '../board/geometry.ts';
import { parseHoleKey, type HoleKey } from '../board/keys.ts';
import type { Point, Rotation } from './document.ts';

/** Tolerance for snapping a computed pin point onto a hole. */
export const SNAP_TOL = 0.25;

export function holePoint(key: HoleKey): Point | null {
  const r = parseHoleKey(key);
  return r.ok ? positionOf(r.value) : null;
}

export function snapHole(p: Point, tol = SNAP_TOL): HoleKey | null {
  return holeAt(p.x, p.y, tol);
}

/**
 * The hole nearest a pointer: the one whose grid cell (±0.5 units on each axis) contains it,
 * or null over a gap or off the board (REQ-INT-004 "snaps to the nearest hole").
 */
export function nearestHole(p: Point): HoleKey | null {
  if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) return null;
  return holeAt(Math.round(p.x), Math.round(p.y), 0);
}

/** Rotates an offset clockwise on screen (board y points down). */
export function rotateOffset(
  d: { dx: number; dy: number },
  r: Rotation,
): { dx: number; dy: number } {
  switch (r) {
    case 0:
      return { dx: d.dx, dy: d.dy };
    case 90:
      return { dx: -d.dy, dy: d.dx };
    case 180:
      return { dx: -d.dx, dy: -d.dy };
    case 270:
      return { dx: d.dy, dy: -d.dx };
  }
}

export const nextRotation = (r: Rotation): Rotation => ((r + 90) % 360) as Rotation;
