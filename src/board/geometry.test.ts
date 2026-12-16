import { describe, expect, it } from 'vitest';
import { BOARD_BOUNDS, holeAt, positionOf } from './geometry.ts';
import { allHoleKeys, parseHoleKey, railHoleKeys } from './keys.ts';

const pos = (k: string) => {
  const r = parseHoleKey(k);
  if (!r.ok) throw new Error(k);
  return positionOf(r.value);
};
const dist = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  Math.hypot(a.x - b.x, a.y - b.y);

describe('board geometry', () => {
  it('REQ-BB-008: adjacent holes in a strip are 1 unit apart; e and f are 3 apart', () => {
    expect(dist(pos('a5'), pos('b5'))).toBe(1);
    expect(dist(pos('f5'), pos('g5'))).toBe(1);
    expect(dist(pos('c5'), pos('c6'))).toBe(1);
    for (let n = 1; n <= 63; n++) expect(dist(pos(`e${n}`), pos(`f${n}`))).toBe(3);
  });

  it('REQ-BB-002: rail holes are 1 apart within a group and 2 apart across groups', () => {
    for (const rail of ['top+', 'top-', 'bottom+', 'bottom-']) {
      for (let i = 1; i < 50; i++) {
        const d = dist(pos(`${rail}:${i}`), pos(`${rail}:${i + 1}`));
        expect(d).toBe(i % 5 === 0 ? 2 : 1);
      }
    }
    expect(railHoleKeys()).toHaveLength(200);
  });

  it('REQ-BB-008: no two holes share a position, and all sit inside the board bounds', () => {
    const seen = new Set<string>();
    for (const k of allHoleKeys()) {
      const p = pos(k);
      seen.add(`${p.x},${p.y}`);
      expect(p.x).toBeGreaterThan(BOARD_BOUNDS.minX);
      expect(p.x).toBeLessThan(BOARD_BOUNDS.maxX);
      expect(p.y).toBeGreaterThan(BOARD_BOUNDS.minY);
      expect(p.y).toBeLessThan(BOARD_BOUNDS.maxY);
    }
    expect(seen.size).toBe(830);
  });

  it('REQ-BB-008: holeAt finds every hole from its own center', () => {
    for (const k of allHoleKeys()) {
      const p = pos(k);
      expect(holeAt(p.x, p.y, 0.3)).toBe(k);
      expect(holeAt(p.x + 0.2, p.y - 0.2, 0.3)).toBe(k);
    }
  });

  it('REQ-BB-008: points far from holes, in the channel, or off the board find nothing', () => {
    const a1 = pos('a1');
    const a2 = pos('a2');
    const b1 = pos('b1');
    const between = { x: (a1.x + a2.x) / 2, y: a1.y + 0.5 * Math.sign(b1.y - a1.y) };
    expect(holeAt(between.x, between.y, 0.3)).toBeNull();
    expect(holeAt(pos('e10').x, (pos('e10').y + pos('f10').y) / 2, 0.3)).toBeNull();
    expect(holeAt(-50, -50, 0.3)).toBeNull();
    expect(holeAt(Number.NaN, 3, 0.3)).toBeNull();
  });

  it('REQ-BB-008: tolerance is capped so a point never matches two holes', () => {
    const p = pos('c10');
    expect(holeAt(p.x + 0.5, p.y, 5)).toBeNull();
  });
});
