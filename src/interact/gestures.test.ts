import { describe, expect, it } from 'vitest';
import { holeAt, positionOf } from '../board/geometry.ts';
import { parseHoleKey } from '../board/keys.ts';
import { fit, toBoard, toScreen, zoomAt, zoomLevel, type Viewport } from '../render/viewport.ts';
import {
  HOLD_MS,
  initialGestureState,
  step,
  type Effect,
  type GestureEvent,
  type GestureState,
} from './gestures.ts';

const area = { w: 1280, h: 752 };

/** Drives the machine like the DOM binding: applies viewport effects, records the rest. */
function harness(start: Viewport = zoomAt(fit(area), 4, { x: 640, y: 376 }, area)) {
  let state: GestureState = initialGestureState;
  let viewport = start;
  let hover: string | null = null;
  const log: Effect[] = [];
  const send = (e: GestureEvent) => {
    const r = step(state, e, {
      viewport,
      area,
      hitTest: (p) => {
        const b = toBoard(viewport, p);
        return holeAt(b.x, b.y, 0.45);
      },
    });
    state = r.state;
    for (const fx of r.effects) {
      log.push(fx);
      if (fx.type === 'setViewport') viewport = fx.viewport;
      if (fx.type === 'setHover') hover = fx.hole;
      if (fx.type === 'fit') viewport = fit(area);
    }
  };
  return {
    send,
    get viewport() {
      return viewport;
    },
    get hover() {
      return hover;
    },
    get mode() {
      return state.mode.kind;
    },
    log,
  };
}

const screenOf = (v: Viewport, key: string) => {
  const r = parseHoleKey(key);
  if (!r.ok) throw new Error(key);
  return toScreen(v, positionOf(r.value));
};
const touch = (
  type: 'down' | 'move' | 'up',
  id: number,
  x: number,
  y: number,
  t: number,
): GestureEvent => ({
  type,
  id,
  pointer: 'touch',
  x,
  y,
  t,
  buttons: type === 'up' ? 0 : 1,
});
const mouse = (
  type: 'down' | 'move' | 'up',
  x: number,
  y: number,
  buttons: number,
): GestureEvent => ({
  type,
  id: 1,
  pointer: 'mouse',
  x,
  y,
  t: 0,
  buttons,
});

describe('gestures', () => {
  it('REQ-BB-015: mouse hover reports the hole under the pointer and clears on leave', () => {
    const h = harness();
    const p = screenOf(h.viewport, 'c10');
    h.send(mouse('move', p.x, p.y, 0));
    expect(h.hover).toBe('c10');
    h.send({ type: 'leave' });
    expect(h.hover).toBeNull();
  });

  it('REQ-BB-013: mouse/trackpad click-drag pans by the drag distance', () => {
    const h = harness();
    const before = screenOf(h.viewport, 'c10');
    h.send(mouse('down', 400, 300, 1));
    h.send(mouse('move', 450, 310, 1));
    h.send(mouse('move', 500, 300, 1));
    h.send(mouse('up', 500, 300, 0));
    const after = screenOf(h.viewport, 'c10');
    expect(after.x - before.x).toBeCloseTo(100, 6);
    expect(after.y - before.y).toBeCloseTo(0, 6);
  });

  it('REQ-BB-012 / REQ-BB-017: wheel events zoom or pan via the classifier', () => {
    const h = harness();
    const at = { x: 500, y: 300 };
    const b = toBoard(h.viewport, at);
    h.send({
      type: 'wheel',
      ...at,
      deltaX: 0,
      deltaY: -10,
      deltaMode: 0,
      ctrlKey: true,
      metaKey: false,
    });
    const s = toScreen(h.viewport, b);
    expect(Math.abs(s.x - at.x)).toBeLessThanOrEqual(1);
    const before = screenOf(h.viewport, 'c10');
    h.send({
      type: 'wheel',
      ...at,
      deltaX: 30,
      deltaY: -20,
      deltaMode: 0,
      ctrlKey: false,
      metaKey: false,
    });
    const after = screenOf(h.viewport, 'c10');
    expect(after.x - before.x).toBeCloseTo(-30, 6);
    expect(after.y - before.y).toBeCloseTo(20, 6);
    expect(h.log).toContainEqual({ type: 'detectedInput', input: 'trackpad' });
  });

  it('REQ-MOB-003: one-finger drag pans by the drag distance', () => {
    const h = harness();
    const before = screenOf(h.viewport, 'c10');
    h.send(touch('down', 1, 300, 300, 0));
    h.send(touch('move', 1, 350, 300, 50));
    h.send(touch('move', 1, 400, 300, 80));
    h.send(touch('up', 1, 400, 300, 120));
    expect(screenOf(h.viewport, 'c10').x - before.x).toBeCloseTo(100, 6);
    expect(h.hover).toBeNull();
  });

  it('REQ-MOB-004: holding still for 400 ms highlights the hole until the finger lifts', () => {
    const h = harness();
    const p = screenOf(h.viewport, 'c10');
    h.send(touch('down', 1, p.x, p.y, 0));
    expect(h.log).toContainEqual({ type: 'startTimer', ms: HOLD_MS });
    h.send(touch('move', 1, p.x + 4, p.y + 3, 200));
    h.send({ type: 'timer', t: 400 });
    expect(h.hover).toBe('c10');
    h.send(touch('up', 1, p.x + 4, p.y + 3, 900));
    expect(h.hover).toBeNull();
  });

  it('REQ-MOB-004: moving more than 10 px before 400 ms becomes a pan, not a highlight', () => {
    const h = harness();
    const p = screenOf(h.viewport, 'c10');
    h.send(touch('down', 1, p.x, p.y, 0));
    h.send(touch('move', 1, p.x + 15, p.y, 100));
    expect(h.mode).toBe('touchPanning');
    h.send({ type: 'timer', t: 400 });
    expect(h.hover).toBeNull();
  });

  it('REQ-MOB-002: pinching from 100 to 200 px doubles the scale around the midpoint', () => {
    const h = harness(fit(area));
    const m0 = { x: 600, y: 350 };
    const anchor = toBoard(h.viewport, m0);
    const level = zoomLevel(h.viewport, area);
    h.send(touch('down', 1, 550, 350, 0));
    h.send(touch('down', 2, 650, 350, 10));
    expect(h.mode).toBe('pinching');
    h.send(touch('move', 1, 500, 350, 50));
    h.send(touch('move', 2, 700, 350, 60));
    expect(zoomLevel(h.viewport, area) / level).toBeCloseTo(2, 6);
    const s = toScreen(h.viewport, anchor);
    expect(Math.abs(s.x - m0.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(s.y - m0.y)).toBeLessThanOrEqual(1);
  });

  it('REQ-MOB-002: two-finger movement pans; lifting one finger continues as a one-finger pan', () => {
    const h = harness();
    const before = screenOf(h.viewport, 'c10');
    h.send(touch('down', 1, 500, 300, 0));
    h.send(touch('down', 2, 600, 300, 5));
    h.send(touch('move', 1, 520, 330, 30));
    h.send(touch('move', 2, 620, 330, 40));
    const mid = screenOf(h.viewport, 'c10');
    expect(mid.x - before.x).toBeCloseTo(20, 6);
    expect(mid.y - before.y).toBeCloseTo(30, 6);
    h.send(touch('up', 2, 620, 330, 60));
    expect(h.mode).toBe('touchPanning');
    h.send(touch('move', 1, 540, 330, 80));
    expect(screenOf(h.viewport, 'c10').x - mid.x).toBeCloseTo(20, 6);
  });

  it('REQ-MOB-005: a double tap fits the board', () => {
    const h = harness();
    h.send(touch('down', 1, 300, 300, 0));
    h.send(touch('up', 1, 300, 300, 80));
    h.send(touch('down', 1, 305, 302, 200));
    h.send(touch('up', 1, 305, 302, 260));
    expect(h.viewport).toEqual(fit(area));
  });

  it('REQ-MOB-005: taps too far apart in time or space do not fit', () => {
    const h = harness();
    const start = h.viewport;
    h.send(touch('down', 1, 300, 300, 0));
    h.send(touch('up', 1, 300, 300, 80));
    h.send(touch('down', 1, 300, 300, 500));
    h.send(touch('up', 1, 300, 300, 560));
    h.send(touch('down', 1, 350, 300, 600));
    h.send(touch('up', 1, 350, 300, 650));
    expect(h.viewport).toEqual(start);
  });
});
