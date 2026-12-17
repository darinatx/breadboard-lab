/**
 * Direct wire routes: a shortest path over a visibility graph of the two ends and the corners of
 * every obstacle (Phase 5b design §5 Routing; REQ-LAY-007; ADR-014 amendment). Pure.
 */
import { BOARD_BOUNDS } from '../board/geometry.ts';
import type { HoleKey } from '../board/keys.ts';
import type { CircuitDocument, Point, Wire, WireId } from './document.ts';
import { holePoint } from './geometry.ts';
import { grow, segmentMeetsRect, segmentsCross, type Rect } from './layout.ts';
import { occupancy } from './occupancy.ts';

export interface RouteInput {
  from: HoleKey;
  to: HoleKey;
  /** Occupied holes, other than the two ends. */
  blocked: ReadonlySet<HoleKey>;
  bodies: readonly Rect[];
  /** Other wires' drawn paths, for the crossing cost. */
  others: readonly Point[][];
}
export type Route = { ok: true; bends: Point[] } | { ok: false };

/** Extra cost of a bend and of crossing another wire, in board units of length. */
const BEND = 0.5;
const CROSS = 1;
/** How far a route keeps from a body's edge, in board units. */
const CLEAR = 0.25;
/**
 * Half the side of an occupied hole's keep-out square. A wire (0.3 wide) passing midway between
 * two neighbouring occupied holes still clears both leg ends (radius 0.3).
 */
const HOLE = 0.45;
/** How far a corner node sits outside its obstacle, so a path can run along an edge. */
const OUT = 0.02;
/**
 * How much the search trusts its estimate of what is left: above 1 it finds a route sooner, at a
 * small cost in length (about 1% on a crowded board, with fewer bends).
 */
const GREED = 1.2;
/** Steps a search from the far end takes to tell a pocket from open board. */
const POCKET = 60;
/** The searches before the whole board look this far around the box spanning the two ends. */
const NEAR = [2, 6];

interface Obstacle {
  /** The rect a route must miss. */
  r: Rect;
  /** For a body: the body itself, the test for segments from an end inside its clearance. */
  raw?: Rect;
}
type Seg = readonly [Point, Point];

const inBoard = (p: Point) =>
  p.x >= BOARD_BOUNDS.minX &&
  p.x <= BOARD_BOUNDS.maxX &&
  p.y >= BOARD_BOUNDS.minY &&
  p.y <= BOARD_BOUNDS.maxY;
const round = (v: number) => Math.round(v * 100) / 100;
const dist = (p: Point, q: Point) => Math.hypot(q.x - p.x, q.y - p.y);
const boxMeets = (r: Rect, x0: number, y0: number, x1: number, y1: number) =>
  r.x <= x1 && r.x + r.w >= x0 && r.y <= y1 && r.y + r.h >= y0;

function obstaclesOf(bodies: readonly Rect[], blocked: ReadonlySet<HoleKey>): Obstacle[] {
  const out: Obstacle[] = bodies.map((b) => ({ r: grow(b, CLEAR), raw: b }));
  for (const k of blocked) {
    const p = holePoint(k);
    if (p) out.push({ r: { x: p.x - HOLE, y: p.y - HOLE, w: 2 * HOLE, h: 2 * HOLE } });
  }
  return out;
}

function segmentsOf(paths: readonly Point[][]): Seg[] {
  const out: Seg[] = [];
  for (const path of paths)
    for (let i = 1; i < path.length; i++) out.push([path[i - 1] as Point, path[i] as Point]);
  return out;
}

/** One search, among the obstacles and wire segments given (already windowed). */
/** Obstacle indices by 1-unit cell, so a segment only tests what lies along it. */
const GX0 = Math.floor(BOARD_BOUNDS.minX) - 1;
const GY0 = Math.floor(BOARD_BOUNDS.minY) - 1;
const GW = Math.ceil(BOARD_BOUNDS.maxX) + 2 - GX0;
const GH = Math.ceil(BOARD_BOUNDS.maxY) + 2 - GY0;
const cx = (x: number) => Math.min(GW - 1, Math.max(0, Math.floor(x) - GX0));
const cy = (y: number) => Math.min(GH - 1, Math.max(0, Math.floor(y) - GY0));

function cellsOf(obstacles: readonly Obstacle[]): number[][] {
  const cells: number[][] = Array.from({ length: GW * GH }, () => []);
  obstacles.forEach((o, k) => {
    const r = o.r;
    for (let y = cy(r.y - 1e-6); y <= cy(r.y + r.h + 1e-6); y++)
      for (let x = cx(r.x - 1e-6); x <= cx(r.x + r.w + 1e-6); x++)
        (cells[y * GW + x] as number[]).push(k);
  });
  return cells;
}

/** Calls visit for each cell the segment passes through (Amanatides–Woo); stops when it returns false. */
function walkCells(p: Point, q: Point, visit: (cell: number) => boolean): boolean {
  let x = cx(p.x);
  let y = cy(p.y);
  const ex = cx(q.x);
  const ey = cy(q.y);
  const dx = q.x - p.x;
  const dy = q.y - p.y;
  const sx = dx > 0 ? 1 : -1;
  const sy = dy > 0 ? 1 : -1;
  const tdx = dx === 0 ? Infinity : Math.abs(1 / dx);
  const tdy = dy === 0 ? Infinity : Math.abs(1 / dy);
  const fx = p.x - (x + GX0);
  const fy = p.y - (y + GY0);
  let tx = dx === 0 ? Infinity : (dx > 0 ? 1 - fx : fx) * tdx;
  let ty = dy === 0 ? Infinity : (dy > 0 ? 1 - fy : fy) * tdy;
  for (let n = 0; n < GW + GH + 4; n++) {
    if (!visit(y * GW + x)) return false;
    if (x === ex && y === ey) return true;
    // On a cell corner, visit both neighbours so nothing touching the corner is missed.
    if (Math.abs(tx - ty) < 1e-9) {
      if (!visit(y * GW + Math.min(GW - 1, Math.max(0, x + sx)))) return false;
      if (!visit(Math.min(GH - 1, Math.max(0, y + sy)) * GW + x)) return false;
      tx += tdx;
      ty += tdy;
      x += sx;
      y += sy;
    } else if (tx < ty) {
      tx += tdx;
      x += sx;
    } else {
      ty += tdy;
      y += sy;
    }
    if (x < 0 || y < 0 || x >= GW || y >= GH) return true;
  }
  return true;
}

/** One search, among the obstacles and wire segments given (already windowed). */
function search(
  a: Point,
  b: Point,
  obstacles: readonly Obstacle[],
  segs: readonly Seg[],
  /** Only corners inside this box are used: every obstacle meeting it is in `obstacles`. */
  box: Rect | null = null,
): Point[] | null {
  const cells = cellsOf(obstacles);
  // What a segment from an end must miss: inside a body's clearance, only the body itself (so an
  // end under a body has no route); a hole's keep-out square never holds an end.
  const endRule = (e: Point) =>
    obstacles.map((o) => (!segmentMeetsRect(e, e, o.r) ? o.r : (o.raw ?? null)));
  const atA = endRule(a);
  const atB = endRule(b);
  const both = obstacles.map((o, k) => {
    const ra = atA[k] as Rect | null;
    const rb = atB[k] as Rect | null;
    return ra === null || rb === null ? null : ra !== o.r ? ra : rb;
  });
  const ruleFor = (i: number, j: number) => {
    const fromA = i === 0 || j === 0;
    const fromB = i === 1 || j === 1;
    return fromA && fromB ? both : fromA ? atA : fromB ? atB : null;
  };

  const inside = (p: Point) =>
    (cells[cy(p.y) * GW + cx(p.x)] as number[]).some((k) =>
      segmentMeetsRect(p, p, (obstacles[k] as Obstacle).r),
    );
  const nodes: Point[] = [a, b];
  /** Each node's outward corner direction (0, 0 for the ends). */
  const dirs: number[] = [0, 0, 0, 0];
  for (const o of obstacles) {
    const { x, y, w, h } = o.r;
    for (const [px, py, sx, sy] of [
      [x, y, -1, -1],
      [x + w, y, 1, -1],
      [x, y + h, -1, 1],
      [x + w, y + h, 1, 1],
    ] as const) {
      const p = { x: round(px + sx * OUT), y: round(py + sy * OUT) };
      if (inBoard(p) && (!box || segmentMeetsRect(p, p, box)) && !inside(p)) {
        nodes.push(p);
        dirs.push(sx, sy);
      }
    }
  }

  const stamp = new Int32Array(obstacles.length);
  let tick = 0;
  const clearRaw = (i: number, j: number): boolean => {
    const p = nodes[i] as Point;
    const q = nodes[j] as Point;
    const rule = ruleFor(i, j);
    tick++;
    return walkCells(p, q, (c) => {
      for (const k of cells[c] as number[]) {
        if (stamp[k] === tick) continue;
        stamp[k] = tick;
        const r = rule ? (rule[k] as Rect | null) : (obstacles[k] as Obstacle).r;
        if (r && segmentMeetsRect(p, q, r)) return false;
      }
      return true;
    });
  };
  // Each pair is checked once, whichever search asks first.
  const seen = new Uint8Array(nodes.length * nodes.length); // 0 unknown, 1 clear, 2 blocked
  const clear = (i: number, j: number): boolean => {
    const key = i < j ? i * nodes.length + j : j * nodes.length + i;
    let v = seen[key] as number;
    if (!v) seen[key] = v = clearRaw(i, j) ? 1 : 2;
    return v === 1;
  };

  // Other wires' segments by cell, like the obstacles.
  const segCells: number[][] = Array.from({ length: GW * GH }, () => []);
  segs.forEach(([s0, t0], k) =>
    walkCells(s0, t0, (c) => {
      const list = segCells[c] as number[];
      if (list[list.length - 1] !== k) list.push(k);
      return true;
    }),
  );
  const segStamp = new Int32Array(segs.length);
  let segTick = 0;
  const crossings = (p: Point, q: Point): number => {
    let n = 0;
    segTick++;
    walkCells(p, q, (c) => {
      for (const k of segCells[c] as number[]) {
        if (segStamp[k] === segTick) continue;
        segStamp[k] = segTick;
        const [s0, t0] = segs[k] as Seg;
        if (segmentsCross(p, q, s0, t0)) n++;
      }
      return true;
    });
    return n;
  };

  // Nothing in the way and nothing crossed: straight.
  if (clear(0, 1) && crossings(a, b) === 0) return [];

  const N = nodes.length;
  const xs = Float64Array.from(nodes, (p) => p.x);
  const ys = Float64Array.from(nodes, (p) => p.y);
  /**
   * Whether a shortest path could run through corner node n along p → q: only if it wraps the
   * corner, with both of the obstacle's edges at n on one side of the line.
   */
  const wraps = (n: number, dx: number, dy: number): boolean => {
    const sx = dirs[2 * n] as number;
    const sy = dirs[2 * n + 1] as number;
    if (sx === 0) return true;
    const c1 = dy * sx; // cross((dx, dy), (-sx, 0))
    const c2 = dx * -sy; // cross((dx, dy), (0, -sy))
    return c1 * c2 >= 0;
  };

  /** A* from one end to the other, one expansion per step, so two can run side by side. */
  const searchFrom = (src: number, dst: number) => {
    const goal = nodes[dst] as Point;
    // Straight-line distance plus the crossings that line would make: focused, not admissible.
    const toGoal = new Float64Array(N);
    for (let i = 0; i < N; i++) toGoal[i] = dist(nodes[i] as Point, goal);
    const hc = new Float64Array(N).fill(-1);
    const h = (i: number) => {
      if (i === dst) return 0;
      if ((hc[i] as number) < 0)
        hc[i] = GREED * ((toGoal[i] as number) + CROSS * crossings(nodes[i] as Point, goal));
      return hc[i] as number;
    };
    const g = new Float64Array(N).fill(Infinity);
    const prev = new Int32Array(N).fill(-1);
    const done = new Uint8Array(N);
    const heap = new Heap();
    g[src] = 0;
    heap.push(h(src), src);
    return {
      /** 'found', 'none' (everything reachable is searched) or null (not finished). */
      step(): 'found' | 'none' | null {
        let i = -1;
        while (heap.size) {
          const k = heap.pop();
          if (!done[k]) {
            i = k;
            break;
          }
        }
        if (i < 0) return 'none';
        done[i] = 1;
        if (i === dst) return 'found';
        const p = nodes[i] as Point;
        const gi = g[i] as number;
        const bend = i === src ? 0 : BEND;
        const pin = prev[i] as number;
        const px = p.x;
        const py = p.y;
        for (let j = 0; j < N; j++) {
          if (done[j] || j === src) continue;
          const dx = (xs[j] as number) - px;
          const dy = (ys[j] as number) - py;
          if (!wraps(j, dx, dy)) continue;
          // At i, the path turns from pin → i to i → j: it must wrap i's corner too.
          if (pin >= 0 && !wraps(i, dx, dy)) continue;
          const base = gi + Math.sqrt(dx * dx + dy * dy) + bend;
          if (
            base >= (g[j] as number) ||
            base + (j === dst ? 0 : (toGoal[j] as number) + BEND) >= (g[dst] as number)
          )
            continue;
          if (!clear(i, j)) continue;
          const cost = base + CROSS * crossings(p, nodes[j] as Point);
          if (cost < (g[j] as number)) {
            g[j] = cost;
            prev[j] = i;
            heap.push(cost + h(j), j);
          }
        }
        return null;
      },
      /** The corners between src and dst, in order from src. */
      bends(): Point[] {
        const out: Point[] = [];
        for (let i = prev[dst] as number; i !== src; i = prev[i] as number)
          out.unshift(nodes[i] as Point);
        return out;
      },
    };
  };

  // The far end may be shut in a pocket, which would leave the search scanning the whole board:
  // a short search from that end finds out first. A pocket is a few holes, so 60 steps without
  // running out means the end is open.
  const back = searchFrom(1, 0);
  for (let n = 0; n < POCKET; n++) {
    const r = back.step();
    if (r === 'found') return back.bends().reverse();
    if (r === 'none') return null;
  }
  const fwd = searchFrom(0, 1);
  for (;;) {
    const f = fwd.step();
    if (f === 'found') return fwd.bends();
    if (f === 'none') return null;
  }
}

/**
 * Routes a to b: first among what lies near them, then in wider boxes, then across the whole
 * board.
 */
function routePoints(
  a: Point,
  b: Point,
  obstacles: readonly Obstacle[],
  segs: readonly Seg[],
): Route {
  for (const margin of NEAR) {
    const x0 = Math.min(a.x, b.x) - margin;
    const x1 = Math.max(a.x, b.x) + margin;
    const y0 = Math.min(a.y, b.y) - margin;
    const y1 = Math.max(a.y, b.y) + margin;
    const near = obstacles.filter((o) => boxMeets(o.r, x0, y0, x1, y1));
    const nearSegs = segs.filter(
      ([s, t]) =>
        !(
          Math.max(s.x, t.x) < x0 ||
          Math.min(s.x, t.x) > x1 ||
          Math.max(s.y, t.y) < y0 ||
          Math.min(s.y, t.y) > y1
        ),
    );
    // Corners outside the box are dropped, so every segment lies inside it and is checked
    // against every obstacle that could be in its way.
    const box = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
    const found = search(a, b, near, nearSegs, box);
    if (found) return { ok: true, bends: found };
    if (near.length === obstacles.length) return { ok: false };
  }
  const all = search(a, b, obstacles, segs);
  return all ? { ok: true, bends: all } : { ok: false };
}

/** A small binary min-heap of [priority, state]. */
class Heap {
  private p: number[] = [];
  private s: number[] = [];
  get size() {
    return this.s.length;
  }
  push(pri: number, st: number) {
    this.p.push(pri);
    this.s.push(st);
    let i = this.s.length - 1;
    while (i > 0) {
      const j = (i - 1) >> 1;
      if ((this.p[j] as number) <= pri) break;
      this.swap(i, j);
      i = j;
    }
  }
  pop(): number {
    const top = this.s[0] as number;
    const lastP = this.p.pop() as number;
    const lastS = this.s.pop() as number;
    if (this.s.length) {
      this.p[0] = lastP;
      this.s[0] = lastS;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < this.s.length && (this.p[l] as number) < (this.p[m] as number)) m = l;
        if (r < this.s.length && (this.p[r] as number) < (this.p[m] as number)) m = r;
        if (m === i) break;
        this.swap(i, m);
        i = m;
      }
    }
    return top;
  }
  private swap(i: number, j: number) {
    [this.p[i], this.p[j]] = [this.p[j] as number, this.p[i] as number];
    [this.s[i], this.s[j]] = [this.s[j] as number, this.s[i] as number];
  }
}

export function routeWire(input: RouteInput): Route {
  const a = holePoint(input.from);
  const b = holePoint(input.to);
  if (!a || !b || !inBoard(a) || !inBoard(b)) return { ok: false };
  return routePoints(a, b, obstaclesOf(input.bodies, input.blocked), segmentsOf(input.others));
}

/** A wire's drawn path: its two holes and the bends between them. */
export function wirePoints(w: Wire): Point[] {
  const a = holePoint(w.from);
  const b = holePoint(w.to);
  return a && b ? [a, ...w.bendPoints, b] : [];
}

/** Routes a wire from `from` to `to` among everything else in the document. */
export function routeInDocument(
  doc: CircuitDocument,
  from: HoleKey,
  to: HoleKey,
  bodies: readonly Rect[],
  except: WireId | null = null,
  others: readonly Point[][] = Object.values(doc.wires)
    .filter((w) => w.id !== except)
    .map(wirePoints),
): Route {
  const blocked = new Set(occupancy(doc, except ? { wireId: except } : {}).keys());
  blocked.delete(from);
  blocked.delete(to);
  return routeWire({ from, to, blocked, bodies, others });
}

/**
 * Routes every wire not in `skip`, shortest first, each among the ones routed before it
 * (design §5 Tidy; REQ-LAY-008). null = no route.
 */
export function tidyRoutes(
  doc: CircuitDocument,
  bodies: readonly Rect[],
  skip: ReadonlySet<WireId> = new Set(),
): Record<WireId, Point[] | null> {
  const span = (w: Wire) => {
    const a = holePoint(w.from);
    const b = holePoint(w.to);
    return a && b ? dist(a, b) : 0;
  };
  const todo = Object.values(doc.wires)
    .filter((w) => !skip.has(w.id))
    .sort((p, q) => span(p) - span(q));
  const segs = segmentsOf(
    Object.values(doc.wires)
      .filter((w) => skip.has(w.id))
      .map(wirePoints),
  );
  const occupied = new Set(occupancy(doc).keys());
  const out: Record<WireId, Point[] | null> = {};
  for (const w of todo) {
    const a = holePoint(w.from);
    const b = holePoint(w.to);
    occupied.delete(w.from);
    occupied.delete(w.to);
    const r =
      a && b && inBoard(a) && inBoard(b)
        ? routePoints(a, b, obstaclesOf(bodies, occupied), segs)
        : null;
    occupied.add(w.from);
    occupied.add(w.to);
    out[w.id] = r?.ok ? r.bends : null;
    segs.push(...segmentsOf([wirePoints({ ...w, bendPoints: r?.ok ? r.bends : [] })]));
  }
  return out;
}
