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
  cardBox,
  sceneBounds,
  slideClear,
  svgMatrix,
  zoomKeepout,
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
    const scene = sceneBounds([{ minX: 2, maxX: 8, minY: 18.5, maxY: 21.5 }]);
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

/** Screen box of a board-unit rect under a viewport. */
function screenBox(v: Viewport, r: { minX: number; maxX: number; minY: number; maxY: number }) {
  const a = toScreen(v, { x: r.minX, y: r.minY });
  const b = toScreen(v, { x: r.maxX, y: r.maxY });
  return {
    minX: Math.min(a.x, b.x),
    maxX: Math.max(a.x, b.x),
    minY: Math.min(a.y, b.y),
    maxY: Math.max(a.y, b.y),
  };
}
type Box = ReturnType<typeof screenBox>;
/** Gap between two boxes (0 when they touch or overlap). */
const gap = (a: Box, b: Box) =>
  Math.max(0, Math.max(a.minX - b.maxX, b.minX - a.maxX, a.minY - b.maxY, b.minY - a.maxY));

describe('fit clear of the zoom buttons (Phase 7a design §2, T17)', () => {
  // A 15 V bench supply on the top rails at column 3 (top+:3 is (5, 0), top-:3 (5, 1)): body
  // 6 × 3.6 centered 3 units beyond the outer rail, plus its pins; and a USB supply (3.4 × 1.9)
  // on the bottom rails at column 3.
  const bench = { minX: 2, maxX: 8, minY: -4.8, maxY: 1 };
  const usb = { minX: 3.3, maxX: 6.7, minY: 16, maxY: 20.95 };
  const phone = { w: 375, h: 700 }; // the board area at 375 × 812
  /** Where the zoom buttons are, without the gap: the keep-out less `--space-2`. */
  const zoomAt = (area: Size): Box => {
    const k = zoomKeepout(area);
    return { minX: k.minX + 8, maxX: k.maxX - 8, minY: k.minY + 8, maxY: k.maxY - 8 };
  };

  it('REQ-UI-008, REQ-BB-011: the zoom buttons sit where the CSS puts them, in each layout', () => {
    // Phone: a column 8 px in from the top-right, three 44 px buttons 8 px apart.
    expect(zoomAt(phone)).toEqual({ minX: 323, maxX: 367, minY: 8, maxY: 156 });
    // Wide: a row 12 px in from the top-right.
    expect(zoomAt({ w: 1280, h: 744 })).toEqual({ minX: 1120, maxX: 1268, minY: 12, maxY: 56 });
  });

  it('REQ-UI-008, REQ-BB-011: a bench supply beside the top rails at column 3 stays clear of the phone zoom buttons after Fit', () => {
    for (const items of [[bench], [bench, usb]]) {
      const scene = sceneBounds(items);
      const v = fit(phone, undefined, scene);
      expect(gap(screenBox(v, bench), zoomAt(phone))).toBeGreaterThanOrEqual(8 - 1e-6);
      expect(gap(screenBox(v, BOARD_BOUNDS), zoomAt(phone))).toBeGreaterThanOrEqual(8 - 1e-6);
      // Still the whole scene, inside the margins, centered.
      const all = screenBox(v, scene);
      expect(all.minX).toBeGreaterThanOrEqual(16 - 1e-6);
      expect(all.maxX).toBeLessThanOrEqual(phone.w - 16 + 1e-6);
      expect(all.minY).toBeGreaterThanOrEqual(16 - 1e-6);
      expect(all.maxY).toBeLessThanOrEqual(phone.h - 16 + 1e-6);
      expect(all.minX + all.maxX).toBeCloseTo(phone.w, 6);
    }
  });

  it('REQ-UI-008: the fit shrinks only as much as clearing the zoom buttons needs, beside or below', () => {
    const scene = sceneBounds([bench, usb]);
    const v = fit(phone, undefined, scene);
    // The bench supply ends exactly --space-2 left of the zoom column: no smaller than needed.
    expect(screenBox(v, bench).maxX).toBeCloseTo(323 - 8, 6);
  });

  it('REQ-UI-008, REQ-BB-011: nothing changes when nothing reaches the zoom buttons', () => {
    for (const area of [phone, { w: 390, h: 740 }, { w: 1280, h: 744 }, { w: 1024, h: 720 }]) {
      const v = fit(area);
      const m = fitMargins(area);
      const r = v.rotation === 90 ? { w: 19, h: 67 } : { w: 67, h: 19 };
      expect(v.scale).toBeCloseTo(Math.min((area.w - 2 * m.x) / r.w, (area.h - 2 * m.y) / r.h), 9);
    }
    // A supply at the far end of the rails is nowhere near the phone zoom column.
    const far = { minX: 57, maxX: 63, minY: -4.8, maxY: 1 };
    const v = fit(phone, undefined, sceneBounds([far]));
    const b = sceneBounds([far]);
    const want = Math.min(
      (phone.w - 2 * 56) / (b.maxY - b.minY),
      (phone.h - 32) / (b.maxX - b.minX),
    );
    expect(v.scale).toBeCloseTo(want, 9);
  });

  it('REQ-UI-008: on a wide, short area the board clears the zoom row too', () => {
    const area = { w: 1300, h: 330 }; // height-limited: the board's top-right would reach the row
    const v = fit(area);
    expect(v.scale).toBeLessThan((330 - 32) / 19); // it did have to shrink
    expect(gap(screenBox(v, BOARD_BOUNDS), zoomAt(area))).toBeGreaterThanOrEqual(8 - 1e-6);
  });

  it('REQ-BB-012: the zoom limits follow the same fit, so Fit is the minimum zoom', () => {
    const scene = sceneBounds([bench, usb]);
    const v = fit(phone, undefined, scene);
    expect(fitScale(phone, 90, scene)).toBeCloseTo(v.scale, 9);
    expect(zoomLevel(v, phone, scene)).toBeCloseTo(1, 9);
    // Panning or zooming out at the fit never jumps the scale.
    expect(clamp(v, phone, scene)).toEqual(v);
    expect(panBy(v, 5, 5, phone, scene).scale).toBe(v.scale);
  });
});

describe('the board slides clear of instrument cards (Phase 7a design §2, T17)', () => {
  // The exit review's RC circuit at the board's left end: a 9 V battery above the top rails at
  // column 3, and the switch, resistor and capacitor in rows f–j of columns 5–14.
  const battery = { minX: 3.3, maxX: 6.7, minY: -4.1, maxY: 1 };
  const rc = { minX: 4.5, maxX: 16.5, minY: 3.5, maxY: 8.5 };
  const circuit = [battery, rc];
  const wide = { w: 1040, h: 744 }; // the board area at 1280 × 800
  const card = (area: Size, c: 'scope' | 'meter' | 'instruments'): Box => cardBox(area, c);
  /** How much of `a` lies inside `b`, in px². */
  const under = (a: Box, b: Box) =>
    Math.max(0, Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX)) *
    Math.max(0, Math.min(a.maxY, b.maxY) - Math.max(a.minY, b.minY));
  const clearOf = (
    v: Viewport,
    items: Box[],
    area: Size,
    cards: ('scope' | 'meter' | 'instruments')[],
  ) => {
    for (const item of items) {
      const b = screenBox(v, item);
      for (const c of cards) expect(gap(b, card(area, c)), c).toBeGreaterThanOrEqual(16 - 1e-6);
      expect(b.minX).toBeGreaterThanOrEqual(16 - 1e-6);
      expect(b.maxX).toBeLessThanOrEqual(area.w - 16 + 1e-6);
      expect(b.minY).toBeGreaterThanOrEqual(16 - 1e-6);
      expect(b.maxY).toBeLessThanOrEqual(area.h - 16 + 1e-6);
    }
  };

  it('REQ-UI-008, REQ-INS-005, REQ-INS-021: the cards sit where the CSS puts them', () => {
    // Scope: --space-3 in, 360 px, its whole column from 68 px down (its height varies).
    expect(cardBox(wide, 'scope')).toEqual({ minX: 12, maxX: 372, minY: 68, maxY: 732 });
    // Meter: --space-3 in from the bottom-right, 300 px wide, as tall as measured (268 px, its
    // usual height, until it has been).
    expect(cardBox(wide, 'meter')).toEqual({ minX: 728, maxX: 1028, minY: 464, maxY: 732 });
    expect(cardBox(wide, 'meter', { meter: 362 }).minY).toBe(370);
    // Instruments (below 700 px): the scope's column, at the right.
    expect(cardBox({ w: 690, h: 744 }, 'instruments')).toEqual({
      minX: 318,
      maxX: 678,
      minY: 68,
      maxY: 732,
    });
    // Narrow areas narrow them, as the CSS does; a short one caps the meter below the zoom row.
    expect(cardBox({ w: 300, h: 744 }, 'scope').maxX).toBe(288);
    expect(cardBox({ w: 1040, h: 300 }, 'meter').minY).toBe(68);
  });

  it('REQ-INS-021, REQ-UI-008, REQ-BB-011: opening the Scope card slides the board, at the same scale, just far enough to clear the circuit', () => {
    const v = fit(wide);
    expect(under(screenBox(v, rc), card(wide, 'scope'))).toBeGreaterThan(0);
    const r = slideClear(v, wide, circuit, ['scope']);
    expect(r.scale).toBe(v.scale);
    expect(r.rotation).toBe(v.rotation);
    expect(r.ty).toBeCloseTo(v.ty, 9); // only sideways
    clearOf(r, circuit, wide, ['scope']);
    // No further than needed: the leftmost item ends up exactly --space-4 right of the card.
    expect(Math.min(...circuit.map((i) => screenBox(r, i).minX))).toBeCloseTo(372 + 16, 6);
    // The empty board runs past the right edge, and the pan clamp allows it.
    expect(screenBox(r, BOARD_BOUNDS).maxX).toBeGreaterThan(wide.w);
    expect(clamp(r, wide)).toEqual(r);
  });

  it('REQ-INS-021: nothing moves with no parts on the board, or nothing under the card', () => {
    const v = fit(wide);
    expect(slideClear(v, wide, [], ['scope'])).toEqual(v);
    expect(slideClear(v, wide, circuit, [])).toEqual(v);
    // A circuit at the far end of the board is nowhere near the Scope card.
    const far = [{ minX: 45, maxX: 60, minY: 3, maxY: 9 }];
    expect(slideClear(v, wide, far, ['scope'])).toEqual(v);
  });

  it('REQ-INS-005, REQ-INS-021: with the Scope and Meter cards both open the circuit clears both', () => {
    // A long circuit in the lower half: sliding right clear of the scope takes it under the meter,
    // so the board goes up as well.
    const low = [
      { minX: 3, maxX: 30, minY: 10, maxY: 14 },
      { minX: 3.3, maxX: 6.7, minY: 16, maxY: 21 },
    ];
    const v = fit(wide);
    const r = slideClear(v, wide, low, ['scope', 'meter']);
    expect(r.scale).toBe(v.scale);
    clearOf(r, low, wide, ['scope', 'meter']);
    expect(r.ty).toBeLessThan(v.ty);
  });

  it('REQ-INS-005: the Meter card and, below 700 px, the Instruments card push the board the other way', () => {
    const right = [{ minX: 48, maxX: 62, minY: 11, maxY: 17 }];
    const v = fit(wide);
    const r = slideClear(v, wide, right, ['meter']);
    expect(r.scale).toBe(v.scale);
    clearOf(r, right, wide, ['meter']);
    // 690 × 800: the board is turned; the Instruments card holds the right-hand column.
    const narrow = { w: 690, h: 744 };
    const n = fit(narrow);
    expect(n.rotation).toBe(90);
    const r2 = slideClear(n, narrow, circuit, ['instruments']);
    expect(r2.scale).toBe(n.scale);
    clearOf(r2, circuit, narrow, ['instruments']);
  });

  it('REQ-BB-012, REQ-INS-021: zoomed in too far for the room beside the card, it zooms out only as much as needed, never below Fit', () => {
    const v = zoomAt(fit(wide), 5, { x: 200, y: 300 }, wide);
    const r = slideClear(v, wide, circuit, ['scope']);
    expect(r.scale).toBeLessThan(v.scale);
    expect(r.scale).toBeGreaterThan(fitScale(wide, 0));
    clearOf(r, circuit, wide, ['scope']);
    // Just enough: the circuit (13.2 units wide) fills the 636 px between the card's 16 px
    // and the area's right margin.
    expect(r.scale).toBeCloseTo((wide.w - 16 - (372 + 16)) / 13.2, 3);
  });

  it('REQ-BB-012, REQ-INS-021: a circuit too wide for the room beside the card stays at Fit and leaves as little under it as the margins allow', () => {
    const long = [{ minX: 3, maxX: 55, minY: 3, maxY: 9 }];
    const v = fit(wide);
    const r = slideClear(v, wide, long, ['scope']);
    expect(r.scale).toBe(v.scale); // zoom limits don't change with cards
    const b = screenBox(r, long[0]!);
    expect(b.maxX).toBeCloseTo(wide.w - 16, 6); // as far right as the margin allows
    expect(under(b, card(wide, 'scope'))).toBeLessThan(
      under(screenBox(v, long[0]!), card(wide, 'scope')),
    );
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
