/** Plain layout geometry shared by routing, focus and lesson checks (Phase 5b §3). Pure. */
import { BOARD_BOUNDS, holeAt } from '../board/geometry.ts';
import type { Point } from './document.ts';

/** An axis-aligned box in board units. */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const grow = (r: Rect, d: number): Rect => ({
  x: r.x - d,
  y: r.y - d,
  w: r.w + 2 * d,
  h: r.h + 2 * d,
});

/** Whether two boxes overlap by more than `by` on both axes. */
export const rectsMeet = (a: Rect, b: Rect, by = 0) =>
  Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > by &&
  Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > by;

export const pointInRect = (p: Point, r: Rect) =>
  p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;

/** Whether the segment p→q touches the box, edges included (Liang–Barsky clipping). */
export function segmentMeetsRect(p: Point, q: Point, r: Rect): boolean {
  let t0 = 0;
  let t1 = 1;
  const dx = q.x - p.x;
  const dy = q.y - p.y;
  const edges: [number, number][] = [
    [-dx, p.x - r.x],
    [dx, r.x + r.w - p.x],
    [-dy, p.y - r.y],
    [dy, r.y + r.h - p.y],
  ];
  for (const [pp, qq] of edges) {
    if (pp === 0) {
      if (qq < 0) return false;
      continue;
    }
    const t = qq / pp;
    if (pp < 0) t0 = Math.max(t0, t);
    else t1 = Math.min(t1, t);
    if (t0 > t1) return false;
  }
  return true;
}

const cross = (o: Point, a: Point, b: Point) =>
  (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);

/**
 * Whether two segments cross or overlap, not counting a shared end point (wires that meet at a
 * hole don't cross there).
 */
export function segmentsCross(a: Point, b: Point, c: Point, d: Point): boolean {
  const d1 = cross(c, d, a);
  const d2 = cross(c, d, b);
  const d3 = cross(a, b, c);
  const d4 = cross(a, b, d);
  if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0)))
    return true;
  // Collinear overlap of more than a point.
  if (d1 === 0 && d2 === 0) {
    const ax = a.x === b.x ? 'y' : 'x';
    const lo = Math.max(Math.min(a[ax], b[ax]), Math.min(c[ax], d[ax]));
    const hi = Math.min(Math.max(a[ax], b[ax]), Math.max(c[ax], d[ax]));
    return hi > lo;
  }
  // Touching mid-segment (a T), but not end to end.
  const on = (p: Point, q: Point, r: Point, v: number) =>
    v === 0 &&
    r.x >= Math.min(p.x, q.x) &&
    r.x <= Math.max(p.x, q.x) &&
    r.y >= Math.min(p.y, q.y) &&
    r.y <= Math.max(p.y, q.y);
  const same = (p: Point, q: Point) => p.x === q.x && p.y === q.y;
  const shared = same(a, c) || same(a, d) || same(b, c) || same(b, d);
  return !shared && (on(c, d, a, d1) || on(c, d, b, d2) || on(a, b, c, d3) || on(a, b, d, d4));
}

/** How far around a part's legs `freeSide` looks for room, in board units. */
const SIDE_REACH = 2.1;

/**
 * Which side of its legs a one-sided body has more room on: the side with more empty holes
 * within reach, holes under other bodies counting as taken. 1 = left of `along` (the
 * `normal` side), −1 = right; a tie keeps 1 (design §5 Body side; REQ-LAY-006).
 *
 * @param occupied "x,y" of every hole in use.
 */
export function freeSide(
  at: Point,
  along: Point,
  occupied: ReadonlySet<string>,
  bodies: readonly Rect[],
): 1 | -1 {
  const n = { x: along.y, y: -along.x };
  const free = { 1: 0, [-1]: 0 } as Record<1 | -1, number>;
  for (let y = Math.floor(at.y - SIDE_REACH); y <= Math.ceil(at.y + SIDE_REACH); y++)
    for (let x = Math.floor(at.x - SIDE_REACH); x <= Math.ceil(at.x + SIDE_REACH); x++) {
      if (Math.hypot(x - at.x, y - at.y) > SIDE_REACH || !holeAt(x, y, 0)) continue;
      const across = (x - at.x) * n.x + (y - at.y) * n.y;
      if (Math.abs(across) < 0.3) continue;
      const p = { x, y };
      if (occupied.has(`${x},${y}`) || bodies.some((r) => pointInRect(p, r))) continue;
      free[across > 0 ? 1 : -1]++;
    }
  return free[-1] > free[1] ? -1 : 1;
}

/** How far a probe reaches from its tip, shaft and grip together, in board units. */
export const PROBE_LENGTH = 4.2;
const D = Math.SQRT1_2;
/** The meter's probes (Phase 3). */
export type MeterProbe = 'red' | 'black';
/** The oscilloscope's channel probes and shared ground clip (Phase 7a; REQ-INS-021). */
export type ScopeProbe = 'ch1' | 'ch2' | 'ground';
/** Any probe a player drags onto the board. */
export type ProbeId = MeterProbe | ScopeProbe;

export const isMeterProbe = (p: ProbeId): p is MeterProbe => p === 'red' || p === 'black';

/** Up and to the left first, then the eight compass directions: the order ties are settled in. */
const LEFT: Point[] = [
  { x: -0.447, y: -0.894 }, // the familiar lean, up and a little left
  { x: 0, y: -1 },
  { x: -D, y: -D },
  { x: 0.447, y: -0.894 },
  { x: -1, y: 0 },
  { x: 1, y: 0 },
  { x: -D, y: D },
  { x: D, y: D },
  { x: 0, y: 1 },
];
/** The mirror image: up and to the right first. */
const RIGHT: Point[] = LEFT.map((p) => ({ x: -p.x || 0, y: p.y }));
/** Straight down first, so the ground clip hangs away from the channel probes. */
const DOWN: Point[] = [
  { x: 0, y: 1 },
  { x: -D, y: D },
  { x: D, y: D },
  { x: -1, y: 0 },
  { x: 1, y: 0 },
  { x: -0.447, y: -0.894 },
  { x: 0.447, y: -0.894 },
  { x: 0, y: -1 },
];
/** Each probe's usual lean, then the other directions (red and channel 1 lean left). */
const LEANS: Record<ProbeId, Point[]> = {
  red: LEFT,
  black: RIGHT,
  ch1: LEFT,
  ch2: RIGHT,
  ground: DOWN,
};

/**
 * Which way a probe in the hole at `at` leans: the direction whose length crosses the fewest
 * part bodies, the probe's usual lean first on a tie (design §5 Probes; REQ-LAY-005).
 */
export function probeLean(at: Point, bodies: readonly Rect[], probe: ProbeId): Point {
  let best = LEANS[probe][0] as Point;
  let fewest = Infinity;
  for (const d of LEANS[probe]) {
    const from = { x: at.x + d.x * 0.5, y: at.y + d.y * 0.5 };
    const to = { x: at.x + d.x * PROBE_LENGTH, y: at.y + d.y * PROBE_LENGTH };
    const n = bodies.filter((r) => segmentMeetsRect(from, to, r)).length;
    if (n < fewest) {
      fewest = n;
      best = d;
    }
  }
  return best;
}

/** How far a bent body's center may be from its legs' midpoint: the legs' reach (REQ-LAY-006). */
export const BODY_REACH = 3;
/** A bent body keeps this far inside the board's edge (about the LED dome's radius). */
const BODY_MARGIN = 0.8;
/** How far the bend handle sits from the body's center. */
const HANDLE_GAP = 1.4;

const tenth = (v: number) => Math.round(v * 10) / 10;

/**
 * Where a bent body (LED dome) goes when dropped at `p`: to 0.1, held within the legs' reach of
 * their midpoint `mid`, and on the board (design §5 Bending the body).
 */
export function clampDome(p: Point, mid: Point): Point {
  let x = p.x;
  let y = p.y;
  const d = Math.hypot(x - mid.x, y - mid.y);
  if (d > BODY_REACH) {
    x = mid.x + ((x - mid.x) * BODY_REACH) / d;
    y = mid.y + ((y - mid.y) * BODY_REACH) / d;
  }
  const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
  return {
    x: clamp(
      tenth(x),
      tenth(BOARD_BOUNDS.minX + BODY_MARGIN),
      tenth(BOARD_BOUNDS.maxX - BODY_MARGIN),
    ),
    y: clamp(
      tenth(y),
      tenth(BOARD_BOUNDS.minY + BODY_MARGIN),
      tenth(BOARD_BOUNDS.maxY - BODY_MARGIN),
    ),
  };
}

/** Where a bent body's handle is drawn: beside it, away from its legs' midpoint. */
export function handleBeside(body: Point, mid: Point): Point {
  const dx = body.x - mid.x;
  const dy = body.y - mid.y;
  const d = Math.hypot(dx, dy);
  const u = d < 1e-6 ? { x: 0, y: -1 } : { x: dx / d, y: dy / d };
  const r = (v: number) => Math.round(v * 1e6) / 1e6;
  return { x: r(body.x + u.x * HANDLE_GAP), y: r(body.y + u.y * HANDLE_GAP) };
}
