import { describe, expect, it } from 'vitest';
import {
  clampDome,
  freeSide,
  handleBeside,
  probeLean,
  segmentMeetsRect,
  type Rect,
} from './layout.ts';

describe('freeSide (design §5 Body side)', () => {
  const at = { x: 10.5, y: 11 }; // between d10 and d11
  const along = { x: 1, y: 0 }; // side 1 is up the screen (lower y), −1 is down

  it('REQ-LAY-006: picks the side with more empty holes', () => {
    const upFull = new Set(['10,10', '11,10', '10,9', '11,9', '9,10', '12,10']);
    expect(freeSide(at, along, upFull, [])).toBe(-1);
    const downFull = new Set(['10,12', '11,12', '10,13', '11,13']);
    expect(freeSide(at, along, downFull, [])).toBe(1);
  });

  it('REQ-LAY-006: counts holes under other bodies as taken', () => {
    expect(freeSide(at, along, new Set(), [{ x: 8, y: 9.5, w: 5, h: 1 }])).toBe(-1);
  });

  it('REQ-LAY-006: a tie keeps the default side', () => {
    // Between c10 and c11, two columns each way have holes: an empty board is a tie.
    expect(freeSide({ x: 10.5, y: 12 }, along, new Set(), [])).toBe(1);
  });
});

describe('probeLean (design §5 Probes)', () => {
  const at = { x: 10, y: 11 };
  it('REQ-LAY-005: with nothing near, red leans up-left and black up-right, as before', () => {
    const red = probeLean(at, [], 'red');
    const black = probeLean(at, [], 'black');
    expect(red.x).toBeLessThan(0);
    expect(red.y).toBeLessThan(0);
    expect(black.x).toBeGreaterThan(0);
    expect(black.y).toBeLessThan(0);
  });

  it('REQ-LAY-005: the handle leans away from a body it would cover', () => {
    // An LED dome up and to the left of the hole.
    const dome: Rect = { x: 7.5, y: 7, w: 2, h: 2 };
    const d = probeLean(at, [dome], 'red');
    const tip = { x: at.x + d.x * 4, y: at.y + d.y * 4 };
    expect(segmentMeetsRect({ x: at.x + d.x * 0.5, y: at.y + d.y * 0.5 }, tip, dome)).toBe(false);
  });

  it('REQ-LAY-005: boxed in on every side but one, it takes that one', () => {
    const around: Rect[] = [
      { x: 5, y: 5, w: 10, h: 5 }, // above
      { x: 5, y: 10, w: 4, h: 6 }, // left
      { x: 5, y: 12, w: 10, h: 5 }, // below
    ];
    expect(probeLean(at, around, 'red')).toEqual({ x: 1, y: 0 });
  });
});

describe('bending the body (design §5 Bending the body)', () => {
  const mid = { x: 10.5, y: 11 }; // between d10 and d11

  it('REQ-LAY-006: the dome goes where it is dropped, to 0.1', () => {
    expect(clampDome({ x: 12.04, y: 9.97 }, mid)).toEqual({ x: 12, y: 10 });
  });

  it("REQ-LAY-006: past the legs' reach the dome is held 3 units from their midpoint", () => {
    expect(clampDome({ x: 20, y: 11 }, mid)).toEqual({ x: 13.5, y: 11 });
  });

  it('REQ-LAY-006: the dome stays on the board', () => {
    const edge = { x: 62.5, y: 14 };
    expect(clampDome({ x: 65.4, y: 14 }, edge).x).toBeLessThanOrEqual(64.7);
    expect(clampDome({ x: 62.5, y: 16.9 }, { x: 62.5, y: 16.5 }).y).toBeLessThanOrEqual(17.2);
  });

  it('REQ-LAY-006: the handle sits beside the dome, away from the legs', () => {
    expect(handleBeside({ x: 10.5, y: 9.9 }, mid)).toEqual({ x: 10.5, y: 8.5 });
    // A dome right over the legs: the handle goes up the screen.
    expect(handleBeside(mid, mid)).toEqual({ x: 10.5, y: 9.6 });
  });
});
