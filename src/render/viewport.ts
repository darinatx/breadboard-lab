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

/**
 * What the view fits and pans over (Phase 1 design §4, REQ-BB-011): the board, plus the box of
 * each part or wire drawn off it (Phase 7a design §2). `items` keeps those boxes, and the board,
 * so the fit can keep each of them clear of the zoom buttons; without it the whole box counts.
 */
export interface Scene extends Rect {
  items?: readonly Rect[];
}

export function sceneBounds(items: readonly Rect[]): Scene {
  if (items.length === 0) return { ...BOARD_BOUNDS };
  const b: Rect = { ...BOARD_BOUNDS };
  for (const r of items) {
    b.minX = Math.min(b.minX, r.minX);
    b.maxX = Math.max(b.maxX, r.maxX);
    b.minY = Math.min(b.minY, r.minY);
    b.maxY = Math.max(b.maxY, r.maxY);
  }
  return { ...b, items: [{ ...BOARD_BOUNDS }, ...items] };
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

/**
 * Where the zoom buttons float, as a keep-out in area pixels with `--space-2` round it
 * (Phase 7a design §2; REQ-UI-008). Mirrors `.zoom-float` in app.css: phones stack three
 * `--touch` buttons `--space-2` apart, 8 px in from the top-right; wide screens put them in a
 * row 12 px in.
 */
export function zoomKeepout(area: Size): Rect {
  const touch = 44;
  const gap = 8;
  const long = 3 * touch + 2 * gap;
  const phone = area.w <= PHONE_MAX_W;
  const inset = phone ? 8 : 12;
  const w = phone ? touch : long;
  const h = phone ? long : touch;
  return {
    minX: area.w - inset - w - gap,
    maxX: area.w - inset + gap,
    minY: inset - gap,
    maxY: inset + h + gap,
  };
}

/** Part of the board area, in area pixels from its top-left. */
interface Region {
  x: number;
  y: number;
  w: number;
  h: number;
}
/** A fit: its scale, and the area point the scene's centre goes to. */
interface Placement {
  scale: number;
  cx: number;
  cy: number;
}

/** The scene's box on screen under a placement. */
function placedBox(p: Placement, r: Rotation, scene: Rect, item: Rect): Rect {
  const b = rotatedBounds(r, scene);
  const q = rotatedBounds(r, item);
  const mx = (b.minX + b.maxX) / 2;
  const my = (b.minY + b.maxY) / 2;
  return {
    minX: p.cx + p.scale * (q.minX - mx),
    maxX: p.cx + p.scale * (q.maxX - mx),
    minY: p.cy + p.scale * (q.minY - my),
    maxY: p.cy + p.scale * (q.maxY - my),
  };
}

const EPS = 1e-9;
const overlaps = (a: Rect, k: Rect) =>
  a.maxX > k.minX + EPS && a.minX < k.maxX - EPS && a.minY < k.maxY - EPS && a.maxY > k.minY + EPS;

/**
 * The scene centered in `region` within the margins, made just small enough, if it needs to be,
 * that the board and every box drawn off it clear the zoom buttons, beside them or below them,
 * whichever keeps it larger (Phase 7a design §2).
 */
function fitIn(area: Size, region: Region, r: Rotation, bounds: Scene): Placement {
  const b = rotatedBounds(r, bounds);
  const m = fitMargins(area);
  const s0 = Math.min(
    (region.w - 2 * m.x) / (b.maxX - b.minX),
    (region.h - 2 * m.y) / (b.maxY - b.minY),
  );
  const cx = region.x + region.w / 2;
  const cy = region.y + region.h / 2;
  if (!validArea(area) || !(s0 > 0)) return { scale: s0, cx, cy };
  const k = zoomKeepout(area);
  const mx = (b.minX + b.maxX) / 2;
  const my = (b.minY + b.maxY) / 2;
  let s = s0;
  for (const item of bounds.items ?? [bounds]) {
    if (!overlaps(placedBox({ scale: s, cx, cy }, r, bounds, item), k)) continue;
    // The item's edges from the scene's centre, which goes to (cx, cy). Shrinking moves every
    // edge toward it, so an item once clear stays clear.
    const q = rotatedBounds(r, item);
    const right = q.maxX - mx;
    const top = q.minY - my;
    const beside = right > 0 ? (k.minX - cx) / right : 0;
    const below = top < 0 ? (cy - k.maxY) / -top : 0;
    s = Math.min(s, Math.max(beside, below));
  }
  // Never shrink past half the fit: in a tiny area the buttons may cover what can't move.
  return { scale: Math.max(s, s0 / 2), cx, cy };
}

/** Where Fit puts the scene (REQ-BB-011, REQ-UI-008): centered, clear of the zoom buttons. */
function placeFit(area: Size, r: Rotation, bounds: Scene): Placement {
  return fitIn(area, { x: 0, y: 0, w: area.w, h: area.h }, r, bounds);
}

/**
 * The fit scale (REQ-BB-011, REQ-UI-008): see `placeFit`. Fit, the zoom limits and the pan
 * clamp all use it, so they agree.
 */
export function fitScale(area: Size, r: Rotation, bounds: Scene = BOARD_BOUNDS): number {
  return placeFit(area, r, bounds).scale;
}

/** Whole board visible and centered (REQ-BB-011). */
export function fit(
  area: Size,
  r: Rotation = orientationFor(area),
  bounds: Scene = BOARD_BOUNDS,
): Viewport {
  if (!validArea(area)) return { rotation: r, scale: 1, tx: 0, ty: 0 };
  const b = rotatedBounds(r, bounds);
  const p = placeFit(area, r, bounds);
  return {
    rotation: r,
    scale: p.scale,
    tx: p.cx - ((b.minX + b.maxX) / 2) * p.scale,
    ty: p.cy - ((b.minY + b.maxY) / 2) * p.scale,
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
  bounds: Scene = BOARD_BOUNDS,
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

export function zoomLevel(v: Viewport, area: Size, bounds: Scene = BOARD_BOUNDS): number {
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
export function clamp(v: Viewport, area: Size, bounds: Scene = BOARD_BOUNDS): Viewport {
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
  bounds: Scene = BOARD_BOUNDS,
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
  bounds: Scene = BOARD_BOUNDS,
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
  bounds: Scene = BOARD_BOUNDS,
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
  bounds: Scene = BOARD_BOUNDS,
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
  bounds: Scene = BOARD_BOUNDS,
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

/** The instrument cards that float on the board area on wide screens (Phase 7a design §2). */
export type Card = 'scope' | 'meter' | 'instruments';
/** Room kept between the circuit and a card: the usual margin, `--space-4`. */
const CARD_GAP = 16;
/** The Meter card's height until it has been measured, px: every mode while nothing is wrong. */
const METER_H = 268;
/** Card heights as measured on the page, px; only the Meter card's is used. */
export interface CardHeights {
  meter?: number;
}

/**
 * Where an instrument card floats, in area pixels (Phase 7a design §2). Mirrors app.css and
 * App: `--space-3` in from the edges; the Scope card (`.scope-float`, 360 px) and the
 * Instruments card (`.instruments-float`, 360 px) as their whole column below the zoom row
 * (`--space-3` + `--touch` + `--space-3`), since their height follows what they show; the
 * Meter card (`.meter-float`, 300 px) as tall as it was measured. Each narrows to the area less
 * `--space-3` a side.
 */
export function cardBox(area: Size, card: Card, heights: CardHeights = {}): Rect {
  const inset = 12;
  const top = inset + 44 + inset;
  const bottom = area.h - inset;
  if (card === 'meter') {
    const w = Math.min(300, area.w - 2 * inset);
    return {
      minX: area.w - inset - w,
      maxX: area.w - inset,
      minY: Math.max(top, bottom - (heights.meter ?? METER_H)),
      maxY: bottom,
    };
  }
  const w = Math.min(360, area.w - 2 * inset);
  return card === 'scope'
    ? { minX: inset, maxX: inset + w, minY: top, maxY: bottom }
    : { minX: area.w - inset - w, maxX: area.w - inset, minY: top, maxY: bottom };
}

const grow = (r: Rect, d: number): Rect => ({
  minX: r.minX - d,
  maxX: r.maxX + d,
  minY: r.minY - d,
  maxY: r.maxY + d,
});

/** A board-unit rect's box on screen. */
function screenRect(v: Viewport, r: Rect): Rect {
  const a = toScreen(v, { x: r.minX, y: r.minY });
  const b = toScreen(v, { x: r.maxX, y: r.maxY });
  return {
    minX: Math.min(a.x, b.x),
    maxX: Math.max(a.x, b.x),
    minY: Math.min(a.y, b.y),
    maxY: Math.max(a.y, b.y),
  };
}

const union = (rs: readonly Rect[]): Rect => ({
  minX: Math.min(...rs.map((r) => r.minX)),
  maxX: Math.max(...rs.map((r) => r.maxX)),
  minY: Math.min(...rs.map((r) => r.minY)),
  maxY: Math.max(...rs.map((r) => r.maxY)),
});

/** The pan range, one axis: keeps `lo..hi` of the circuit inside the margins, and the scene
 * where the pan clamp allows it (REQ-BB-013). */
function panRange(
  circuitLo: number,
  circuitHi: number,
  sceneLo: number,
  sceneHi: number,
  size: number,
  margin: number,
): [number, number] {
  const length = sceneHi - sceneLo;
  const need = Math.min(MIN_OVERLAP * size, length);
  const lo = length <= need ? 0 : need - length;
  const hi = size - need;
  return [
    Math.max(margin - circuitLo, Math.min(lo, hi) - sceneLo),
    Math.min(size - margin - circuitHi, Math.max(lo, hi) - sceneLo),
  ];
}

/**
 * The smallest pan (dx, dy) that keeps every box out of every keep-out and inside `range`, or
 * null. Boxes touching a keep-out's edge are clear.
 */
function smallestPan(
  boxes: readonly Rect[],
  keepouts: readonly Rect[],
  rx: [number, number],
  ry: [number, number],
): Point | null {
  if (rx[0] > rx[1] + EPS || ry[0] > ry[1] + EPS) return null;
  // Each box and keep-out rule out an open rectangle of pans.
  const blocked = boxes.flatMap((b) =>
    keepouts.map((k) => ({
      x0: k.minX - b.maxX,
      x1: k.maxX - b.minX,
      y0: k.minY - b.maxY,
      y1: k.maxY - b.minY,
    })),
  );
  const within = (v: number, [lo, hi]: [number, number]) => v >= lo - EPS && v <= hi + EPS;
  const dys = [...new Set([0, ry[0], ry[1], ...blocked.flatMap((r) => [r.y0, r.y1])])]
    .map((y) => Math.min(Math.max(y, ry[0]), ry[1]))
    .filter((y) => within(y, ry))
    .sort((a, b) => Math.abs(a) - Math.abs(b));
  let best: Point | null = null;
  let bestD = Infinity;
  for (const dy of dys) {
    if (Math.abs(dy) >= bestD) break;
    const spans = blocked
      .filter((r) => dy > r.y0 + EPS && dy < r.y1 - EPS)
      .map((r) => [r.x0, r.x1] as [number, number])
      .sort((a, b) => a[0] - b[0]);
    const merged: [number, number][] = [];
    for (const s of spans) {
      const last = merged[merged.length - 1];
      if (last && s[0] < last[1] - EPS) last[1] = Math.max(last[1], s[1]);
      else merged.push([...s]);
    }
    const x0 = Math.min(Math.max(0, rx[0]), rx[1]);
    const inside = merged.find(([a, b]) => x0 > a + EPS && x0 < b - EPS);
    const options = inside ? [inside[0], inside[1]].filter((x) => within(x, rx)) : [x0];
    for (const dx of options) {
      const d = Math.hypot(dx, dy);
      if (d < bestD) {
        bestD = d;
        best = { x: dx, y: dy };
      }
    }
  }
  return best;
}

/** `v` zoomed to `scale` round the screen point `p`. */
const scaledAbout = (v: Viewport, scale: number, p: Point): Viewport => ({
  rotation: v.rotation,
  scale,
  tx: p.x - (scale / v.scale) * (p.x - v.tx),
  ty: p.y - (scale / v.scale) * (p.y - v.ty),
});

/**
 * The board slid clear of the open instrument cards (Phase 7a design §2; REQ-INS-005,
 * REQ-INS-021, REQ-UI-008): when a box of the circuit (`items`, board units) is within
 * `--space-4` of a card, the smallest pan that puts every box at least that far from every
 * card, inside the margins and clear of the zoom buttons, at the same scale. The empty board may
 * run past the edge, within the pan clamp. Only when no pan does it at this scale does it zoom
 * out, round the circuit's middle, as little as needed and never below Fit. If even at Fit it
 * can't clear every card, it clears as many as it can, one card alone in order; if none, it takes
 * the pan, among the farthest the margins allow each way, that leaves the least under them.
 */
export function slideClear(
  v: Viewport,
  area: Size,
  items: readonly Rect[],
  cards: readonly Card[],
  bounds: Scene = BOARD_BOUNDS,
  heights: CardHeights = {},
): Viewport {
  if (!validArea(area) || items.length === 0 || cards.length === 0) return v;
  const zones = (cs: readonly Card[]) => cs.map((c) => grow(cardBox(area, c, heights), CARD_GAP));
  const all = zones(cards);
  if (!items.some((i) => all.some((k) => overlaps(screenRect(v, i), k)))) return v;
  const m = fitMargins(area);
  const pivot = (() => {
    const u = union(items.map((i) => screenRect(v, i)));
    return { x: (u.minX + u.maxX) / 2, y: (u.minY + u.maxY) / 2 };
  })();
  const ranges = (w: Viewport, boxes: readonly Rect[]) => {
    const u = union(boxes);
    const sb = screenRect(w, bounds);
    return [
      panRange(u.minX, u.maxX, sb.minX, sb.maxX, area.w, m.x),
      panRange(u.minY, u.maxY, sb.minY, sb.maxY, area.h, m.y),
    ] as const;
  };
  const slid = (w: Viewport, keepouts: readonly Rect[]): Viewport | null => {
    const boxes = items.map((i) => screenRect(w, i));
    const [rx, ry] = ranges(w, boxes);
    const d = smallestPan(boxes, keepouts, rx, ry);
    return d && { ...w, tx: w.tx + d.x, ty: w.ty + d.y };
  };
  const floor = Math.min(v.scale, fitScale(area, v.rotation, bounds));
  const at = (s: number) => (s === v.scale ? v : scaledAbout(v, s, pivot));
  const clear = (keepouts: readonly Rect[]): Viewport | null => {
    const now = slid(v, keepouts);
    if (now) return now;
    if (v.scale <= floor * (1 + EPS)) return null;
    let ok = slid(at(floor), keepouts);
    if (!ok) return null;
    let lo = floor;
    let hi = v.scale;
    for (let n = 0; n < 40 && hi - lo > lo * 1e-9; n++) {
      const mid = (lo + hi) / 2;
      const r = slid(at(mid), keepouts);
      if (r) {
        lo = mid;
        ok = r;
      } else hi = mid;
    }
    return ok;
  };
  const zoom = zoomKeepout(area);
  const sets = cards.length > 1 ? [cards, ...cards.map((c) => [c])] : [cards];
  for (const set of sets) {
    const r = clear([...zones(set), zoom]);
    if (r) return r;
  }
  // Nothing clears: at Fit, the farthest pan each way that leaves the least under the cards.
  const w = at(floor);
  const boxes = items.map((i) => screenRect(w, i));
  const [rx, ry] = ranges(w, boxes);
  const xs = rx[0] <= rx[1] + EPS ? [0, rx[0], rx[1]] : [0];
  const ys = ry[0] <= ry[1] + EPS ? [0, ry[0], ry[1]] : [0];
  const area2 = (a: Rect, k: Rect) =>
    Math.max(0, Math.min(a.maxX, k.maxX) - Math.max(a.minX, k.minX)) *
    Math.max(0, Math.min(a.maxY, k.maxY) - Math.max(a.minY, k.minY));
  let best = { x: 0, y: 0 };
  let bestCost = Infinity;
  for (const dx of xs)
    for (const dy of ys) {
      if (!(dx >= rx[0] - EPS && dx <= rx[1] + EPS) && dx !== 0) continue;
      if (!(dy >= ry[0] - EPS && dy <= ry[1] + EPS) && dy !== 0) continue;
      const cost = boxes.reduce(
        (sum, b) =>
          sum +
          all.reduce(
            (s, k) =>
              s +
              area2(
                { minX: b.minX + dx, maxX: b.maxX + dx, minY: b.minY + dy, maxY: b.maxY + dy },
                k,
              ),
            0,
          ),
        0,
      );
      if (
        cost < bestCost - EPS ||
        (Math.abs(cost - bestCost) <= EPS && Math.hypot(dx, dy) < Math.hypot(best.x, best.y))
      ) {
        bestCost = cost;
        best = { x: dx, y: dy };
      }
    }
  return { ...w, tx: w.tx + best.x, ty: w.ty + best.y };
}
