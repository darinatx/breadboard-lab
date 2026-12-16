import { describe, expect, it } from 'vitest';
import { BOARD_BOUNDS } from '../board/geometry.ts';
import {
  clamp,
  fit,
  fitMargins,
  fitScale,
  MAX_ZOOM,
  orientationFor,
  panBy,
  resize,
  reveal,
  sceneBounds,
  svgMatrix,
  toBoard,
  toScreen,
  zoomAt,
  zoomLevel,
  type Size,
  type Viewport,
} from './viewport.ts';

const corners = [
  { x: BOARD_BOUNDS.minX, y: BOARD_BOUNDS.minY },
  { x: BOARD_BOUNDS.maxX, y: BOARD_BOUNDS.minY },
  { x: BOARD_BOUNDS.minX, y: BOARD_BOUNDS.maxY },
  { x: BOARD_BOUNDS.maxX, y: BOARD_BOUNDS.maxY },
];
const inside = (p: { x: number; y: number }, a: Size) =>
  p.x >= -1e-6 && p.y >= -1e-6 && p.x <= a.w + 1e-6 && p.y <= a.h + 1e-6;

describe('viewport', () => {
  it.each([[{ w: 1280, h: 752 }], [{ w: 1024, h: 720 }], [{ w: 390, h: 740 }]])(
    'REQ-BB-011: fit shows all four board corners in %j',
    (area) => {
      const v = fit(area);
      for (const c of corners) expect(inside(toScreen(v, c), area)).toBe(true);
    },
  );

  it.each([
    [{ w: 1280, h: 752 }, 16, 16],
    [{ w: 1024, h: 720 }, 16, 16],
    [{ w: 390, h: 740 }, 56, 16],
  ])(
    'REQ-UI-008: fit leaves a margin on every side in %j, clear of the phone zoom column',
    (area, mx, my) => {
      expect(fitMargins(area)).toEqual({ x: mx, y: my });
      const v = fit(area);
      const pts = corners.map((c) => toScreen(v, c));
      const xs = pts.map((p) => p.x);
      const ys = pts.map((p) => p.y);
      expect(Math.min(...xs)).toBeGreaterThanOrEqual(mx - 1e-6);
      expect(area.w - Math.max(...xs)).toBeGreaterThanOrEqual(mx - 1e-6);
      expect(Math.min(...ys)).toBeGreaterThanOrEqual(my - 1e-6);
      expect(area.h - Math.max(...ys)).toBeGreaterThanOrEqual(my - 1e-6);
      // Still centered (REQ-BB-011).
      expect(Math.min(...xs) + Math.max(...xs)).toBeCloseTo(area.w, 6);
    },
  );

  it('REQ-UI-008: margins never take more than a quarter of a tiny area', () => {
    expect(fitMargins({ w: 100, h: 40 })).toEqual({ x: 25, y: 10 });
  });

  it('REQ-MOB-007: portrait areas rotate the board, at least 1.5× larger', () => {
    const area = { w: 390, h: 740 };
    expect(orientationFor(area)).toBe(90);
    expect(orientationFor({ w: 1280, h: 752 })).toBe(0);
    expect(fitScale(area, 90) / fitScale(area, 0)).toBeGreaterThanOrEqual(1.5);
    // Clockwise: row 1 above row 63, column j right of column a.
    const v = fit(area);
    expect(toScreen(v, { x: 1, y: 14 }).y).toBeLessThan(toScreen(v, { x: 63, y: 14 }).y);
    expect(toScreen(v, { x: 1, y: 3 }).x).toBeGreaterThan(toScreen(v, { x: 1, y: 14 }).x);
  });

  it('REQ-MOB-007: toBoard inverts toScreen in both orientations', () => {
    for (const r of [0, 90] as const) {
      const v: Viewport = { rotation: r, scale: 7.3, tx: 41, ty: -12 };
      const p = { x: 12.5, y: 3.25 };
      const q = toBoard(v, toScreen(v, p));
      expect(q.x).toBeCloseTo(p.x, 9);
      expect(q.y).toBeCloseTo(p.y, 9);
    }
    expect(svgMatrix({ rotation: 90, scale: 2, tx: 5, ty: 6 })).toBe('matrix(0 2 -2 0 5 6)');
  });

  it('REQ-BB-012: zooming keeps the board point under the pointer fixed', () => {
    const area = { w: 1280, h: 752 };
    for (const r of [0, 90] as const) {
      const v = fit(area, r);
      const at = { x: 500, y: 300 };
      const before = toBoard(v, at);
      const z = zoomAt(v, 3, at, area);
      const after = toScreen(z, before);
      expect(Math.abs(after.x - at.x)).toBeLessThanOrEqual(1);
      expect(Math.abs(after.y - at.y)).toBeLessThanOrEqual(1);
    }
  });

  it('REQ-BB-012: zoom is limited to fit … 12× fit', () => {
    const area = { w: 1280, h: 752 };
    const v = fit(area);
    expect(zoomLevel(zoomAt(v, 0.1, { x: 10, y: 10 }, area), area)).toBeCloseTo(1, 9);
    expect(zoomLevel(zoomAt(v, 1000, { x: 10, y: 10 }, area), area)).toBeCloseTo(MAX_ZOOM, 9);
  });

  it('REQ-BB-013: panning moves content by the drag distance', () => {
    const area = { w: 1280, h: 752 };
    const v = zoomAt(fit(area), 4, { x: 640, y: 376 }, area);
    const p = { x: 10, y: 5 };
    const moved = panBy(v, 100, -40, area);
    expect(toScreen(moved, p).x - toScreen(v, p).x).toBeCloseTo(100, 6);
    expect(toScreen(moved, p).y - toScreen(v, p).y).toBeCloseTo(-40, 6);
  });

  it('REQ-BB-013: the board always overlaps ≥20% of each axis (or all of a smaller board)', () => {
    const area = { w: 1280, h: 752 };
    for (const z of [1, 3, 12]) {
      const base = zoomAt(fit(area), z, { x: 640, y: 376 }, area);
      for (const [dx, dy] of [
        [1e5, 0],
        [-1e5, 0],
        [0, 1e5],
        [0, -1e5],
        [1e5, 1e5],
      ] as const) {
        const v = panBy(base, dx, dy, area);
        const tl = toScreen(v, { x: BOARD_BOUNDS.minX, y: BOARD_BOUNDS.minY });
        const br = toScreen(v, { x: BOARD_BOUNDS.maxX, y: BOARD_BOUNDS.maxY });
        const ox = Math.min(br.x, area.w) - Math.max(tl.x, 0);
        const oy = Math.min(br.y, area.h) - Math.max(tl.y, 0);
        expect(ox).toBeGreaterThanOrEqual(Math.min(0.2 * area.w, br.x - tl.x) - 1e-6);
        expect(oy).toBeGreaterThanOrEqual(Math.min(0.2 * area.h, br.y - tl.y) - 1e-6);
      }
    }
  });

  it('REQ-BB-011: before navigation, a resize refits', () => {
    const v = fit({ w: 1280, h: 752 });
    expect(resize(v, { w: 1280, h: 752 }, { w: 800, h: 600 }, false)).toEqual(
      fit({ w: 800, h: 600 }),
    );
  });

  it('REQ-MOB-006: after navigation, rotation keeps the centered point centered and the zoom level', () => {
    const a = { w: 390, h: 740 };
    const b = { w: 844, h: 286 };
    const v = zoomAt(fit(a), 4, { x: 200, y: 300 }, a);
    const center = toBoard(v, { x: a.w / 2, y: a.h / 2 });
    const r = resize(v, a, b, true);
    expect(r.rotation).toBe(0);
    const c = toScreen(r, center);
    expect(Math.hypot(c.x - b.w / 2, c.y - b.h / 2)).toBeLessThanOrEqual(5);
    expect(zoomLevel(r, b)).toBeCloseTo(zoomLevel(v, a), 6);
  });

  it('REQ-BB-011: degenerate sizes and inputs never produce NaN', () => {
    const v = fit({ w: 0, h: 0 });
    expect(Number.isFinite(v.scale)).toBe(true);
    const good = fit({ w: 800, h: 600 });
    expect(zoomAt(good, Number.NaN, { x: 0, y: 0 }, { w: 800, h: 600 })).toEqual(good);
    expect(panBy(good, Number.NaN, 0, { w: 800, h: 600 })).toEqual(good);
    expect(clamp(good, { w: 0, h: 0 })).toEqual(good);
  });
});

describe('scene bounds (Phase 1 design §4)', () => {
  it('REQ-BB-011: fit shows a battery body drawn off the board, whole, at desktop and phone sizes', () => {
    const body = { x: 5, y: 20 };
    const scene = sceneBounds([body]);
    expect(scene.maxY).toBeGreaterThanOrEqual(body.y + 1.5);
    expect(scene.minY).toBe(BOARD_BOUNDS.minY);
    for (const area of [
      { w: 1280, h: 800 },
      { w: 440, h: 600 },
      { w: 375, h: 600 },
    ]) {
      const v = fit(area, undefined, scene);
      for (const p of [
        { x: body.x - 3, y: body.y + 1.5 },
        { x: body.x + 3, y: body.y + 1.5 },
        ...corners,
      ])
        expect(inside(toScreen(v, p), area), `${area.w}x${area.h}`).toBe(true);
    }
    // With no bodies the scene is the board itself.
    expect(sceneBounds([])).toEqual(BOARD_BOUNDS);
  });
});

describe('reveal (design §10.5)', () => {
  const area = { w: 1000, h: 600 };
  it('REQ-LES-021: pans an off-screen marked hole into view without zooming, and leaves a visible one alone', () => {
    const v = zoomAt(fit(area), 6, { x: 0, y: 0 }, area);
    const far = { x: 60, y: 12 };
    expect(toScreen(v, far).x).toBeGreaterThan(area.w);
    const r = reveal(v, area, area, [far]);
    expect(r.scale).toBe(v.scale);
    const p = toScreen(r, far);
    expect(p.x).toBeGreaterThan(0);
    expect(p.x).toBeLessThan(area.w);
    expect(reveal(r, area, area, [far])).toBe(r);
    // On a phone with the sheet open, only the top half counts as visible.
    const half = { w: area.w, h: area.h / 2 };
    const low = reveal(r, area, half, [{ x: 60, y: 16 }]);
    expect(toScreen(low, { x: 60, y: 16 }).y).toBeLessThan(half.h);
  });
});
