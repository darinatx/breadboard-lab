import { describe, expect, it } from 'vitest';
import { fit } from '../render/viewport.ts';
import {
  HOLD_MS,
  initialGestureState,
  reset,
  step,
  type Context,
  type Effect,
  type GestureEvent,
  type GestureState,
  type Target,
  type ToolKind,
} from './gestures.ts';

const area = { w: 800, h: 600 };

/**
 * Everything left of x=100 is a part body; x 100–200 is an actuator; 200–300 a hole; 300–400 a
 * pot's knob; else empty.
 */
function harness(tool: ToolKind = 'select', draggable = true, latched: string[] = []) {
  let state: GestureState = initialGestureState;
  const log: Effect[] = [];
  const targetAt = (p: { x: number }): Target =>
    p.x < 100
      ? { kind: 'part', id: 'R1', region: 'body' }
      : p.x < 200
        ? { kind: 'part', id: 'S1', region: 'actuator' }
        : p.x < 300
          ? { kind: 'hole', key: 'c10' }
          : p.x < 400
            ? { kind: 'part', id: 'P1', region: 'knob' }
            : { kind: 'empty' };
  const ctx: Context = {
    viewport: fit(area),
    area,
    hitTest: () => null,
    targetAt,
    tool,
    draggable: () => draggable,
    latched: (id) => latched.includes(id),
  };
  const send = (e: GestureEvent) => {
    const r = step(state, e, ctx);
    state = r.state;
    log.push(...r.effects);
  };
  const ev = (
    type: 'down' | 'move' | 'up' | 'cancel',
    x: number,
    y: number,
    t: number,
    pointer: 'mouse' | 'touch' = 'touch',
    id = 1,
  ) => send({ type, id, pointer, x, y, t, buttons: type === 'up' ? 0 : 1 });
  const types = () =>
    log.map((e) => e.type).filter((t) => t !== 'setHover' && t !== 'detectedInput');
  return {
    send,
    ev,
    log,
    types,
    get state() {
      return state;
    },
    clear: () => log.splice(0),
  };
}

describe('editing gestures', () => {
  it('REQ-INT-007: one-finger drag on a part drags it; on empty board it pans', () => {
    const h = harness();
    h.ev('down', 50, 50, 0);
    h.ev('move', 80, 50, 20);
    h.ev('move', 90, 60, 40);
    h.ev('up', 90, 60, 60);
    expect(h.types()).toEqual([
      'startTimer',
      'cancelTimer',
      'beginDrag',
      'updateDrag',
      'updateDrag',
      'endDrag',
    ]);
    const begin = h.log.find((e) => e.type === 'beginDrag');
    expect(begin).toMatchObject({
      target: { kind: 'part', id: 'R1' },
      p: { x: 50, y: 50 },
      pointer: 'touch',
    });
    h.clear();
    h.ev('down', 500, 50, 1000);
    h.ev('move', 540, 50, 1020);
    expect(h.types()).toContain('setViewport');
    expect(h.types()).not.toContain('beginDrag');
  });

  it('REQ-INT-006: a tap on a part selects it; a tap on empty board is a board tap', () => {
    const h = harness();
    h.ev('down', 50, 50, 0);
    h.ev('up', 52, 50, 100);
    expect(h.log.find((e) => e.type === 'tapItem')).toMatchObject({
      target: { id: 'R1' },
      double: false,
    });
    h.ev('down', 500, 50, 1000);
    h.ev('up', 500, 50, 1100);
    expect(h.log.find((e) => e.type === 'tapBoard')).toMatchObject({ p: { x: 500, y: 50 } });
    const m = harness();
    m.ev('down', 500, 50, 0, 'mouse');
    m.ev('up', 501, 50, 50, 'mouse');
    expect(m.types()).toEqual(['tapBoard']);
  });

  it('REQ-INT-014: two quick taps on the same item report a double tap', () => {
    const h = harness();
    h.ev('down', 50, 50, 0);
    h.ev('up', 50, 50, 50);
    h.ev('down', 50, 50, 150);
    h.ev('up', 50, 50, 200);
    expect(
      h.log.filter((e) => e.type === 'tapItem').map((e) => e.type === 'tapItem' && e.double),
    ).toEqual([false, true]);
  });

  it('REQ-INT-011: a long press on a part opens its context menu and does not drag', () => {
    const h = harness();
    h.ev('down', 50, 50, 0);
    h.send({ type: 'timer', t: HOLD_MS });
    h.ev('move', 90, 50, HOLD_MS + 50);
    h.ev('up', 90, 50, HOLD_MS + 100);
    expect(h.types()).toEqual(['startTimer', 'contextMenu']);
  });

  it('REQ-INS-004: pressing an actuator presses; releasing releases; it never drags', () => {
    const h = harness();
    h.ev('down', 150, 50, 0);
    h.ev('move', 190, 50, 20);
    h.ev('up', 190, 50, 400);
    expect(h.log.filter((e) => e.type === 'actuator')).toEqual([
      { type: 'actuator', partId: 'S1', down: true },
      { type: 'actuator', partId: 'S1', down: false },
    ]);
    expect(h.types()).not.toContain('beginDrag');
    const r = harness();
    r.ev('down', 150, 50, 0);
    expect(reset(r.state).effects).toContainEqual({ type: 'actuator', partId: 'S1', down: false });
  });

  it('REQ-INS-004: a second press soon after the first latches the cap instead of releasing it', () => {
    const h = harness();
    h.ev('down', 150, 50, 0);
    h.ev('up', 150, 50, 80);
    h.ev('down', 150, 50, 200);
    h.ev('up', 150, 50, 280);
    expect(h.log.filter((e) => e.type === 'actuator' || e.type === 'latch')).toEqual([
      { type: 'actuator', partId: 'S1', down: true },
      { type: 'actuator', partId: 'S1', down: false },
      { type: 'actuator', partId: 'S1', down: true },
      { type: 'latch', partId: 'S1' },
    ]);
    // Too slow: two ordinary presses.
    const slow = harness();
    slow.ev('down', 150, 50, 0);
    slow.ev('up', 150, 50, 80);
    slow.ev('down', 150, 50, 600);
    slow.ev('up', 150, 50, 680);
    expect(slow.log.filter((e) => e.type === 'latch')).toEqual([]);
  });

  it('REQ-INS-004: pressing a latched cap sends nothing; letting go releases it', () => {
    const h = harness('select', true, ['S1']);
    h.ev('down', 150, 50, 0);
    expect(h.log.filter((e) => e.type === 'actuator')).toEqual([]);
    h.ev('up', 150, 50, 80);
    expect(h.log.filter((e) => e.type === 'actuator' || e.type === 'latch')).toEqual([
      { type: 'actuator', partId: 'S1', down: false },
    ]);
    // A press right after that is a fresh press, not a latch.
    h.clear();
    h.ev('down', 150, 50, 150);
    h.ev('up', 150, 50, 230);
    expect(h.log.filter((e) => e.type === 'latch')).toEqual([]);
  });

  it('REQ-INT-012: in wire mode a drag from a hole draws a wire; a tap picks the hole', () => {
    const h = harness('wiring');
    h.ev('down', 250, 50, 0, 'mouse');
    h.ev('move', 280, 50, 20, 'mouse');
    h.ev('up', 280, 50, 40, 'mouse');
    expect(h.types()).toEqual(['beginDrag', 'updateDrag', 'endDrag']);
    expect(h.log.find((e) => e.type === 'beginDrag')).toMatchObject({
      target: { kind: 'new-wire', from: 'c10' },
    });
    h.clear();
    h.ev('down', 250, 50, 100);
    h.ev('up', 250, 50, 150);
    expect(h.types()).toEqual(['tapBoard']);
    h.clear();
    // Away from holes, wire mode still pans.
    h.ev('down', 500, 50, 1000);
    h.ev('move', 560, 50, 1020);
    expect(h.types()).toContain('setViewport');
  });

  it('REQ-INT-004: placing tool hover reports board points; a click places', () => {
    const h = harness('placing');
    h.send({ type: 'move', id: 1, pointer: 'mouse', x: 400, y: 300, t: 0, buttons: 0 });
    expect(h.log).toContainEqual({ type: 'hoverPoint', p: { x: 400, y: 300 } });
    h.ev('down', 50, 50, 10, 'mouse');
    h.ev('up', 50, 50, 50, 'mouse');
    expect(h.types()).toContain('tapBoard');
    expect(h.types()).not.toContain('tapItem');
  });

  it('REQ-MOB-002: a second finger during a drag cancels it and pinches', () => {
    const h = harness();
    h.ev('down', 50, 50, 0);
    h.ev('move', 80, 50, 20);
    h.ev('down', 400, 300, 30, 'touch', 2);
    expect(h.types()).toContain('cancelDrag');
    expect(h.state.mode.kind).toBe('pinching');
  });

  it('REQ-INT-014: dragging an unselected wire pans instead of bending it', () => {
    const h = harness('select', false);
    h.ev('down', 50, 50, 0);
    h.ev('move', 90, 50, 20);
    expect(h.types()).toContain('setViewport');
    expect(h.types()).not.toContain('beginDrag');
  });
});

describe('several items (Phase 6 design §5.5–5.7)', () => {
  const mod = (h: ReturnType<typeof harness>, type: 'down' | 'up', x: number, t: number) =>
    h.send({
      type,
      id: 1,
      pointer: 'mouse',
      x,
      y: 50,
      t,
      buttons: type === 'up' ? 0 : 1,
      mod: true,
    });

  it('REQ-INT-021: Shift-click on an item toggles it instead of selecting only it', () => {
    const h = harness('select');
    mod(h, 'down', 50, 0);
    mod(h, 'up', 50, 50);
    expect(h.types()).toContain('toggleItem');
    expect(h.types()).not.toContain('tapItem');
  });

  it('REQ-INT-021: Shift-drag on empty board draws a rectangle', () => {
    const h = harness('select');
    mod(h, 'down', 400, 0);
    h.send({ type: 'move', id: 1, pointer: 'mouse', x: 450, y: 90, t: 20, buttons: 1, mod: true });
    mod(h, 'up', 450, 40);
    const begin = h.log.find((e) => e.type === 'beginDrag');
    expect(begin).toMatchObject({ target: { kind: 'area', shape: 'box', add: true } });
    expect(h.types()).toContain('endDrag');
    expect(h.types()).not.toContain('setViewport');
  });

  it('REQ-INT-021: in Select mode a finger drag draws a lasso and a tap toggles the item', () => {
    const h = harness('selecting');
    h.ev('down', 400, 50, 0);
    h.ev('move', 420, 90, 20);
    h.ev('move', 460, 120, 40);
    h.ev('up', 460, 120, 60);
    expect(h.log.find((e) => e.type === 'beginDrag')).toMatchObject({
      target: { kind: 'area', shape: 'lasso' },
    });
    expect(h.types().filter((t) => t === 'updateDrag').length).toBeGreaterThanOrEqual(2);
    const t = harness('selecting');
    t.ev('down', 50, 50, 0);
    t.ev('up', 50, 50, 40);
    expect(t.log.find((e) => e.type === 'toggleItem')).toMatchObject({ target: { id: 'R1' } });
    expect(t.types()).not.toContain('actuator');
  });

  it('REQ-INT-021: two fingers in Select mode still pinch instead of drawing', () => {
    const h = harness('selecting');
    h.ev('down', 400, 50, 0, 'touch', 1);
    h.ev('down', 500, 50, 10, 'touch', 2);
    h.ev('move', 520, 50, 30, 'touch', 2);
    expect(h.types()).toContain('setViewport');
    expect(h.types()).not.toContain('beginDrag');
  });

  it('REQ-INT-023: in paste mode a finger drag moves the ghost and a tap does not drop it', () => {
    const h = harness('pasting');
    h.ev('down', 400, 50, 0);
    h.ev('move', 440, 50, 20);
    h.ev('up', 440, 50, 40);
    expect(h.log.find((e) => e.type === 'beginDrag')).toMatchObject({ target: { kind: 'paste' } });
    const t = harness('pasting');
    t.ev('down', 400, 50, 0);
    t.ev('up', 400, 50, 40);
    expect(t.types()).not.toContain('tapBoard');
  });

  it('REQ-INT-023: in paste mode a mouse click drops the paste', () => {
    const h = harness('pasting');
    h.ev('down', 400, 50, 0, 'mouse');
    h.ev('up', 400, 50, 40, 'mouse');
    expect(h.types()).toContain('tapBoard');
  });
});

describe('pot knob (REQ-CMP-015)', () => {
  it('REQ-CMP-015: dragging the knob turns it by pointer travel: up or right increases', () => {
    for (const pointer of ['mouse', 'touch'] as const) {
      const h = harness();
      h.ev('down', 350, 300, 0, pointer);
      h.ev('move', 351, 300, 10, pointer); // inside the slop: nothing yet
      h.ev('move', 380, 290, 20, pointer);
      h.ev('move', 330, 320, 40, pointer);
      h.ev('up', 330, 320, 60, pointer);
      expect(h.log.filter((e) => e.type === 'knob')).toEqual([
        { type: 'knob', partId: 'P1', phase: 'start' },
        { type: 'knob', partId: 'P1', phase: 'move', travel: 40 },
        { type: 'knob', partId: 'P1', phase: 'move', travel: -40 },
        { type: 'knob', partId: 'P1', phase: 'end' },
      ]);
      // Turning never moves the part, pans or opens a menu.
      expect(h.types().filter((t) => t !== 'knob')).toEqual([]);
    }
  });

  it('REQ-CMP-015: the knob turns even when the part cannot be dragged (a locked lesson part)', () => {
    const h = harness('select', false);
    h.ev('down', 350, 300, 0);
    h.ev('move', 350, 250, 20);
    h.ev('up', 350, 250, 40);
    expect(h.log.filter((e) => e.type === 'knob').map((e) => e.type)).toHaveLength(3);
  });

  it('REQ-CMP-015: a tap on the knob selects the part, like a tap on its body', () => {
    const h = harness();
    h.ev('down', 350, 300, 0);
    h.ev('up', 351, 300, 50);
    expect(h.log.filter((e) => e.type === 'tapItem')).toEqual([
      {
        type: 'tapItem',
        target: { kind: 'part', id: 'P1', region: 'body' },
        p: { x: 351, y: 300 },
        double: false,
      },
    ]);
    expect(h.log.some((e) => e.type === 'knob')).toBe(false);
  });

  it('REQ-MOB-002: a second finger while turning ends the turn and pinches', () => {
    const h = harness();
    h.ev('down', 350, 300, 0);
    h.ev('move', 350, 260, 20);
    h.ev('down', 500, 300, 30, 'touch', 2);
    expect(h.state.mode.kind).toBe('pinching');
    expect(h.log.filter((e) => e.type === 'knob').at(-1)).toEqual({
      type: 'knob',
      partId: 'P1',
      phase: 'end',
    });
  });

  it('REQ-CMP-015: in wire mode the knob is not turned', () => {
    const h = harness('wiring');
    h.ev('down', 350, 300, 0);
    h.ev('move', 350, 250, 20);
    expect(h.log.some((e) => e.type === 'knob')).toBe(false);
  });
});
