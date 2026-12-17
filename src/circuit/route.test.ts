import { describe, expect, it } from 'vitest';
import { holePoint } from './geometry.ts';
import type { Point } from './document.ts';
import { grow, segmentMeetsRect, type Rect } from './layout.ts';
import { routeWire, type RouteInput } from './route.ts';

const P = (k: string): Point => {
  const p = holePoint(k);
  if (!p) throw new Error(k);
  return p;
};
const input = (from: string, to: string, more: Partial<RouteInput> = {}): RouteInput => ({
  from,
  to,
  blocked: new Set(),
  bodies: [],
  others: [],
  ...more,
});
/** The whole drawn path, ends included. */
const pathOf = (from: string, to: string, bends: Point[]) => [P(from), ...bends, P(to)];
const segments = (path: Point[]) => path.slice(1).map((q, i) => [path[i] as Point, q] as const);
/** An occupied hole's keep-out square (design §5 Routing). */
const holeBox = (k: string): Rect => ({ x: P(k).x - 0.45, y: P(k).y - 0.45, w: 0.9, h: 0.9 });

describe('routeWire (design §5 Routing)', () => {
  it('REQ-LAY-007: two holes in one row or column with nothing between them join straight', () => {
    expect(routeWire(input('a5', 'e5'))).toEqual({ ok: true, bends: [] });
    expect(routeWire(input('a5', 'a20'))).toEqual({ ok: true, bends: [] });
  });

  it('REQ-LAY-007: holes with nothing between them join in one straight line, at any angle', () => {
    expect(routeWire(input('a5', 'c9'))).toEqual({ ok: true, bends: [] });
    expect(routeWire(input('bottom+:8', 'd9'))).toEqual({ ok: true, bends: [] });
  });

  it('REQ-LAY-007: a route never crosses an occupied hole or a part body', () => {
    const body: Rect = { x: 9.5, y: 11.5, w: 5, h: 1 }; // over c10–c14
    const blocked = new Set(['a12', 'b12']);
    const r = routeWire(input('c8', 'c16', { bodies: [body], blocked }));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const path = pathOf('c8', 'c16', r.bends);
    for (const [a, b] of segments(path)) {
      expect(segmentMeetsRect(a, b, body)).toBe(false);
      for (const k of blocked) expect(segmentMeetsRect(a, b, holeBox(k))).toBe(false);
    }
  });

  it('REQ-LAY-007: a blocked straight line bends just past the corner of what is in the way', () => {
    // The demo case: + rail hole 8 to d9, with a resistor standing from + rail 7 to a10.
    const resistor: Rect = { x: 9.65, y: 14.4, w: 0.7, h: 2.2 };
    const blocked = new Set(['bottom+:7', 'a10']);
    const r = routeWire(input('bottom+:8', 'd9', { bodies: [resistor], blocked }));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    // Past the resistor's top corner and its leg end at a10: two bends close together.
    expect(r.bends.length).toBeLessThanOrEqual(2);
    const path = pathOf('bottom+:8', 'd9', r.bends);
    const len = segments(path).reduce((s, [a, b]) => s + Math.hypot(b.x - a.x, b.y - a.y), 0);
    const straight = Math.hypot(P('d9').x - P('bottom+:8').x, P('d9').y - P('bottom+:8').y);
    expect(len).toBeLessThan(straight + 1);
    for (const [a, b] of segments(path)) {
      expect(segmentMeetsRect(a, b, resistor)).toBe(false);
      for (const k of blocked) expect(segmentMeetsRect(a, b, holeBox(k))).toBe(false);
    }
  });

  it('REQ-LAY-007: of two equally short detours, a route takes the one that crosses no wire', () => {
    // c8 → c16 past a body on c10–c14: over or under it. A wire just above the body crosses only
    // the path over it.
    const body: Rect = { x: 9.5, y: 11.5, w: 5, h: 1 };
    const other = [
      { x: 12, y: 10 },
      { x: 12, y: 11.4 },
    ];
    const r = routeWire(input('c8', 'c16', { bodies: [body], others: [other] }));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.bends.every((p) => p.y > 12)).toBe(true);
  });

  it('REQ-LAY-007: a wire can start right beside a body, inside its clearance', () => {
    // An LED dome just above a14: a14 is 0.12 from its box, closer than the clearance.
    const dome: Rect = { x: 12.22, y: 12.32, w: 1.56, h: 1.56 };
    const r = routeWire(input('a14', 'bottom-:11', { bodies: [dome] }));
    expect(r.ok).toBe(true);
  });

  it('REQ-LAY-007: no route when the end is walled in by bodies, or lies under one', () => {
    // c5 is (5, 12): four bodies ring it.
    const ring: Rect[] = [
      { x: 3, y: 10, w: 4, h: 0.5 },
      { x: 3, y: 13.5, w: 4, h: 0.5 },
      { x: 3, y: 10, w: 0.5, h: 4 },
      { x: 6.5, y: 10, w: 0.5, h: 4 },
    ];
    expect(routeWire(input('c5', 'j40', { bodies: ring }))).toEqual({ ok: false });
    const over: Rect = { x: 4.5, y: 11.5, w: 1, h: 1 };
    expect(routeWire(input('c5', 'j40', { bodies: [over] }))).toEqual({ ok: false });
  });

  it('REQ-LAY-007: a wire may pass between two neighbouring occupied holes, clear of both', () => {
    // a10 → a20 with b15 and c15 taken and a body over a14–a16: the way is between the legs.
    const blocked = new Set(['b15', 'c15', 'e15', 'd15']);
    const body: Rect = { x: 13.6, y: 13.6, w: 2.8, h: 1 };
    const r = routeWire(input('b10', 'b20', { blocked, bodies: [body] }));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    for (const [a, b] of segments(pathOf('b10', 'b20', r.bends)))
      for (const k of blocked) expect(segmentMeetsRect(a, b, holeBox(k))).toBe(false);
  });

  it('REQ-LAY-007: across 200 generated layouts no route crosses a body or an occupied hole', async () => {
    const { randomBuild } = await import('../../tests/helpers/randomBuild.ts');
    const { occupancy } = await import('./occupancy.ts');
    let routed = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const doc = randomBuild(seed, 12, 0);
      const occupied = [...occupancy(doc).keys()];
      // Bodies: a box over each part's pins, as a stand-in for its drawn body.
      const bodies: Rect[] = Object.values(doc.parts).map((p) => {
        const pts = Object.values(p.pinHoles).flatMap((k) => (k ? [P(k)] : []));
        const xs = pts.map((q) => q.x);
        const ys = pts.map((q) => q.y);
        const x = Math.min(...xs) + 0.3;
        const y = Math.min(...ys) + 0.3;
        return {
          x,
          y,
          w: Math.max(0.1, Math.max(...xs) - 0.3 - x),
          h: Math.max(0.1, Math.max(...ys) - 0.3 - y),
        };
      });
      const free = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j']
        .flatMap((c) => Array.from({ length: 63 }, (_, i) => `${c}${i + 1}`))
        .filter(
          (k) =>
            !occupied.includes(k) &&
            !bodies.some((r) => segmentMeetsRect(P(k), P(k), grow(r, 0.3))),
        );
      const from = free[(seed * 7) % free.length] as string;
      const to = free[(seed * 13 + 101) % free.length] as string;
      if (from === to) continue;
      const blocked = new Set(occupied);
      const r = routeWire(input(from, to, { bodies, blocked }));
      if (!r.ok) continue;
      routed++;
      for (const [a, b] of segments(pathOf(from, to, r.bends))) {
        for (const body of bodies) expect(segmentMeetsRect(a, b, body)).toBe(false);
        for (const k of blocked) expect(segmentMeetsRect(a, b, holeBox(k))).toBe(false);
      }
    }
    expect(routed).toBeGreaterThan(150);
  });

  // Timing depends on the machine; shared CI runners skip it (as src/sim/perf.test.ts).
  it.skipIf(Boolean(process.env['CI']))(
    'REQ-LAY-007: routes in under 16 ms on a board with 60 parts and 100 wires',
    () => {
      const bodies: Rect[] = [];
      const blocked = new Set<string>();
      const others: Point[][] = [];
      for (let i = 0; i < 60; i++) {
        const row = 2 + (i % 30) * 2;
        const col = i < 30 ? 'c' : 'h';
        blocked.add(`${col}${row}`);
        bodies.push({ x: row - 0.3, y: P(`${col}${row}`).y - 0.3, w: 0.6, h: 0.6 });
      }
      for (let i = 0; i < 100; i++) {
        const row = 1 + (i % 60);
        others.push([P(`a${row}`), P(`j${Math.min(63, row + 2)}`)]);
      }
      const t0 = performance.now();
      const r = routeWire(input('e1', 'f63', { bodies, blocked, others }));
      const ms = performance.now() - t0;
      expect(r.ok).toBe(true);
      expect(ms).toBeLessThan(16);
    },
  );
});

describe('tidyRoutes (design §5 Tidy)', () => {
  // Timing depends on the machine; shared CI runners skip it (as src/sim/perf.test.ts).
  it.skipIf(Boolean(process.env['CI']))(
    'REQ-LAY-008: Tidy of 100 wires on a 60-part board takes under 500 ms',
    async () => {
      const { randomBuild } = await import('../../tests/helpers/randomBuild.ts');
      const { tidyRoutes } = await import('./route.ts');
      let doc = randomBuild(7, 90, 140);
      for (
        let s = 8;
        Object.keys(doc.parts).length < 60 || Object.keys(doc.wires).length < 100;
        s++
      )
        doc = randomBuild(s, 90, 140);
      const t0 = performance.now();
      tidyRoutes(doc, []);
      expect(performance.now() - t0).toBeLessThan(500);
    },
  );
});
