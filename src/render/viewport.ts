/**
 * View transform math (design §4). Pure: no DOM.
 * screen = T(tx, ty) · S(scale) · R(rotation) · board
 * rotation 90 = board turned clockwise: row 1 at the top, column j on the right.
 */
import { BOARD_BOUNDS, type Point } from '../board/geometry.ts';

export type Rotation = 0 | 90;
export interface Size {
  w: number;
  h: number;
}
export interface Viewport {
  rotation: Rotation;
  scale: number;
  tx: number;
  ty: number;
}

export const MAX_ZOOM = 12;
/** Fraction of the area each axis must keep overlapped by the board (REQ-BB-013). */
export const MIN_OVERLAP = 0.2;

/** Half-size of the box kept in view around a battery body (board units). */
export const BODY_HALF = { x: 3, y: 1.5 } as const;

/**
 * What the view fits and pans over (Phase 1 design §4, REQ-BB-011): the board, plus a box round
 * each body drawn off it.
 */
export function sceneBounds(bodies: readonly Point[]): Rect {
  const b: Rect = { ...BOARD_BOUNDS };
  for (const p of bodies) {
    b.minX = Math.min(b.minX, p.x - BODY_HALF.x);
    b.maxX = Math.max(b.maxX, p.x + BODY_HALF.x);
    b.minY = Math.min(b.minY, p.y - BODY_HALF.y);
    b.maxY = Math.max(b.maxY, p.y + BODY_HALF.y);
  }
  return b;
}

const validArea = (a: Size) => Number.isFinite(a.w) && Number.isFinite(a.h) && a.w > 0 && a.h > 0;

function rotate(r: Rotation, p: Point): Point {
  return r === 0 ? p : { x: -p.y, y: p.x };
}
function unrotate(r: Rotation, p: Point): Point {
  return r === 0 ? p : { x: p.y, y: -p.x };
}

/** Board bounds after rotation, in unscaled units. */
export function rotatedBounds(r: Rotation, b: Rect = BOARD_BOUNDS) {
  return r === 0
    ? { minX: b.minX, maxX: b.maxX, minY: b.minY, maxY: b.maxY }
    : { minX: -b.maxY, maxX: -b.minY, minY: b.minX, maxY: b.maxX };
}

export function toScreen(v: Viewport, p: Point): Point {
  const q = rotate(v.rotation, p);
  return { x: v.tx + v.scale * q.x, y: v.ty + v.scale * q.y };
}

export function toBoard(v: Viewport, p: Point): Point {
  return unrotate(v.rotation, { x: (p.x - v.tx) / v.scale, y: (p.y - v.ty) / v.scale });
}

/** SVG `matrix(a b c d e f)` for the viewport. */
export function svgMatrix(v: Viewport): string {
  const s = v.scale;
  return v.rotation === 0
    ? `matrix(${s} 0 0 ${s} ${v.tx} ${v.ty})`
    : `matrix(0 ${s} ${-s} 0 ${v.tx} ${v.ty})`;
}

export function orientationFor(area: Size): Rotation {
  return area.h > area.w ? 90 : 0;
}

/** Widest area treated as a phone, matching the app shell (REQ-MOB-001). */
const PHONE_MAX_W = 599;

/**
 * Space kept clear around the fitted board (REQ-UI-008): 16 px on every side, and on phones
 * 56 px at each side so the board clears the zoom column and stays centered.
 */
export function fitMargins(area: Size): { x: number; y: number } {
  const x = area.w <= PHONE_MAX_W ? 56 : 16;
  return { x: Math.min(x, area.w / 4), y: Math.min(16, area.h / 4) };
}

export function fitScale(area: Size, r: Rotation, bounds: Rect = BOARD_BOUNDS): number {
  const b = rotatedBounds(r, bounds);
  const m = fitMargins(area);
  return Math.min((area.w - 2 * m.x) / (b.maxX - b.minX), (area.h - 2 * m.y) / (b.maxY - b.minY));
}

/** Whole board visible and centered (REQ-BB-011). */
export function fit(
  area: Size,
  r: Rotation = orientationFor(area),
  bounds: Rect = BOARD_BOUNDS,
): Viewport {
  if (!validArea(area)) return { rotation: r, scale: 1, tx: 0, ty: 0 };
  const b = rotatedBounds(r, bounds);
  const scale = fitScale(area, r, bounds);
  return {
    rotation: r,
    scale,
    tx: (area.w - (b.maxX - b.minX) * scale) / 2 - b.minX * scale,
    ty: (area.h - (b.maxY - b.minY) * scale) / 2 - b.minY * scale,
  };
}

/** A rectangle in board units. */
export interface Rect {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

/**
 * The rectangle filling the area, centered, within the zoom limits (Phase 5 design §5.6): a
 * lesson opens on its working area rather than the whole board.
 */
export function fitRect(
  area: Size,
  rect: Rect,
  r: Rotation = orientationFor(area),
  bounds: Rect = BOARD_BOUNDS,
): Viewport {
  if (!validArea(area)) return fit(area, r, bounds);
  const corners = [
    rotate(r, { x: rect.minX, y: rect.minY }),
    rotate(r, { x: rect.maxX, y: rect.maxY }),
  ];
  const minX = Math.min(...corners.map((c) => c.x));
  const maxX = Math.max(...corners.map((c) => c.x));
  const minY = Math.min(...corners.map((c) => c.y));
  const maxY = Math.max(...corners.map((c) => c.y));
  const m = fitMargins(area);
  const min = fitScale(area, r, bounds);
  const want = Math.min(
    (area.w - 2 * m.x) / (maxX - minX || 1),
    (area.h - 2 * m.y) / (maxY - minY || 1),
  );
  const scale = Math.min(Math.max(want, min), min * MAX_ZOOM);
  const b = rotatedBounds(r, bounds);
  // Center on the rectangle, but never leave a gap the board could fill.
  const place = (center: number, lo: number, hi: number, size: number, margin: number) => {
    const length = (hi - lo) * scale;
    const start = size / 2 - center * scale + lo * scale;
    const s0 =
      length <= size - 2 * margin
        ? (size - length) / 2
        : Math.min(margin, Math.max(size - margin - length, start));
    return s0 - lo * scale;
  };
  return clamp(
    {
      rotation: r,
      scale,
      tx: place((minX + maxX) / 2, b.minX, b.maxX, area.w, m.x),
      ty: place((minY + maxY) / 2, b.minY, b.maxY, area.h, m.y),
    },
    area,
    bounds,
  );
}

export function zoomLevel(v: Viewport, area: Size, bounds: Rect = BOARD_BOUNDS): number {
  return validArea(area) ? v.scale / fitScale(area, v.rotation, bounds) : 1;
}

/** One axis of the pan clamp: returns the clamped start of the board's screen extent. */
function clampAxis(start: number, length: number, areaLength: number): number {
  const need = Math.min(MIN_OVERLAP * areaLength, length);
  const lo = length <= need ? 0 : need - length;
  const hi = areaLength - need;
  return Math.min(Math.max(start, Math.min(lo, hi)), Math.max(lo, hi));
}

/** Enforces zoom limits (REQ-BB-012) and the per-axis overlap rule (REQ-BB-013). */
export function clamp(v: Viewport, area: Size, bounds: Rect = BOARD_BOUNDS): Viewport {
  if (!validArea(area) || !Number.isFinite(v.scale) || v.scale <= 0) return v;
  const min = fitScale(area, v.rotation, bounds);
  const scale = Math.min(Math.max(v.scale, min), min * MAX_ZOOM);
  const b = rotatedBounds(v.rotation, bounds);
  const left = clampAxis(v.tx + b.minX * scale, (b.maxX - b.minX) * scale, area.w);
  const top = clampAxis(v.ty + b.minY * scale, (b.maxY - b.minY) * scale, area.h);
  return { rotation: v.rotation, scale, tx: left - b.minX * scale, ty: top - b.minY * scale };
}

/** Zoom by `factor`, keeping the board point under `at` fixed (REQ-BB-012, REQ-MOB-002). */
export function zoomAt(
  v: Viewport,
  factor: number,
  at: Point,
  area: Size,
  bounds: Rect = BOARD_BOUNDS,
): Viewport {
  if (!validArea(area) || !Number.isFinite(factor) || factor <= 0) return v;
  const min = fitScale(area, v.rotation, bounds);
  const scale = Math.min(Math.max(v.scale * factor, min), min * MAX_ZOOM);
  const b = rotate(v.rotation, toBoard(v, at));
  return clamp(
    { rotation: v.rotation, scale, tx: at.x - scale * b.x, ty: at.y - scale * b.y },
    area,
    bounds,
  );
}

export function panBy(
  v: Viewport,
  dx: number,
  dy: number,
  area: Size,
  bounds: Rect = BOARD_BOUNDS,
): Viewport {
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) return v;
  return clamp({ ...v, tx: v.tx + dx, ty: v.ty + dy }, area, bounds);
}

/**
 * New viewport after the board area changes size (REQ-BB-011, REQ-MOB-006): refit if the player
 * hasn't navigated; otherwise keep the centered board point centered and keep the zoom level.
 */
export function resize(
  v: Viewport,
  oldArea: Size,
  newArea: Size,
  hasNavigated: boolean,
  bounds: Rect = BOARD_BOUNDS,
): Viewport {
  if (!validArea(newArea)) return v;
  if (!hasNavigated || !validArea(oldArea)) return fit(newArea, undefined, bounds);
  const center = toBoard(v, { x: oldArea.w / 2, y: oldArea.h / 2 });
  const level = zoomLevel(v, oldArea, bounds);
  const rotation = orientationFor(newArea);
  const scale = level * fitScale(newArea, rotation, bounds);
  const c = rotate(rotation, center);
  return clamp(
    { rotation, scale, tx: newArea.w / 2 - scale * c.x, ty: newArea.h / 2 - scale * c.y },
    newArea,
    bounds,
  );
}

/**
 * Pans, without zooming, so every point (board units) is inside `visible` (a part of the
 * area from its top-left), when one isn't; marked holes of a lesson step (REQ-LES-021).
 */
export function reveal(
  v: Viewport,
  area: Size,
  visible: Size,
  points: readonly Point[],
  bounds: Rect = BOARD_BOUNDS,
): Viewport {
  if (!validArea(area) || !validArea(visible) || points.length === 0) return v;
  const s = points.map((p) => toScreen(v, p));
  const margin = Math.min(visible.w, visible.h) * 0.1;
  const inside = s.every(
    (p) => p.x >= margin && p.x <= visible.w - margin && p.y >= margin && p.y <= visible.h - margin,
  );
  if (inside) return v;
  const cx = (Math.min(...s.map((p) => p.x)) + Math.max(...s.map((p) => p.x))) / 2;
  const cy = (Math.min(...s.map((p) => p.y)) + Math.max(...s.map((p) => p.y))) / 2;
  return panBy(v, visible.w / 2 - cx, visible.h / 2 - cy, area, bounds);
}

/**
 * A side panel opened or closed (REQ-BB-011): same rotation and zoom, and the board stays
 * still on screen while the area's top-left moves by `shift`. It only pans, by clamping,
 * if the board would otherwise be wholly outside the new area.
 */
export function keepOnScreen(
  v: Viewport,
  newArea: Size,
  shift: Point,
  bounds: Rect = BOARD_BOUNDS,
): Viewport {
  if (!validArea(newArea)) return v;
  const kept = { ...v, tx: v.tx - shift.x, ty: v.ty - shift.y };
  const a = toScreen(kept, { x: bounds.minX, y: bounds.minY });
  const b = toScreen(kept, { x: bounds.maxX, y: bounds.maxY });
  const inside =
    Math.max(a.x, b.x) > 0 &&
    Math.min(a.x, b.x) < newArea.w &&
    Math.max(a.y, b.y) > 0 &&
    Math.min(a.y, b.y) < newArea.h;
  return inside ? kept : clamp(kept, newArea, bounds);
}
