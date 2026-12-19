/**
 * Board gesture state machine (Phase 1 design §5.1, Phase 3 design §9.2). Pure: the DOM
 * binding feeds normalized events and applies the returned effects. Never reads the clock;
 * uses event timestamps.
 */
import type { HoleKey } from '../board/keys.ts';
import type { Point } from '../board/geometry.ts';
import type { ProbeId } from '../circuit/layout.ts';
import { panBy, zoomAt, type Rect, type Size, type Viewport } from '../render/viewport.ts';
import { classifyWheel, type DetectedInput, type WheelInput, type WheelMode } from './wheel.ts';

export const HOLD_MS = 400;
export const MOVE_SLOP_PX = 10;
export const TAP_MAX_MS = 250;
export const DOUBLE_TAP_MS = 300;
export const DOUBLE_TAP_PX = 20;
/** A mouse press on an item becomes a drag after this many pixels. */
export const MOUSE_SLOP_PX = 4;

/** What a press landed on (Phase 3 design §9.1). */
export type Target =
  | {
      kind: 'part';
      id: string;
      region: 'body' | 'actuator' | 'dome' | 'knob' | `leg:${string}`;
    }
  | { kind: 'wire'; id: string; region: 'line' | 'end:from' | 'end:to' | `bend:${number}` }
  /** A meter or scope probe on the board (REQ-INS-005, REQ-INS-021). */
  | { kind: 'probe'; probe: ProbeId }
  | { kind: 'hole'; key: HoleKey }
  | { kind: 'empty' };

export type ToolKind = 'select' | 'placing' | 'wiring' | 'selecting' | 'pasting';

/** Item targets that a drag moves (an unselected wire's line pans instead). */
export type ItemTarget = Extract<Target, { kind: 'part' | 'wire' | 'probe' }>;

export type PointerKind = 'mouse' | 'touch';

/** An area being drawn: a Shift-drag rectangle or a Select-mode lasso (REQ-INT-021). */
export type AreaTarget = { kind: 'area'; shape: 'box' | 'lasso'; add: boolean };

export type GestureEvent =
  | {
      type: 'down' | 'move' | 'up' | 'cancel';
      id: number;
      pointer: PointerKind;
      x: number;
      y: number;
      t: number;
      buttons: number;
      /** Shift, Cmd or Ctrl held: add to the selection (REQ-INT-021). */
      mod?: boolean;
    }
  | { type: 'leave' }
  | ({ type: 'wheel'; x: number; y: number } & WheelInput)
  | { type: 'gesture'; phase: 'start' | 'change' | 'end'; scale: number; x: number; y: number }
  | { type: 'timer'; t: number };

export type Effect =
  | { type: 'setViewport'; viewport: Viewport; navigated: true }
  | { type: 'setHover'; hole: HoleKey | null }
  | { type: 'startTimer'; ms: number }
  | { type: 'cancelTimer' }
  | { type: 'fit' }
  | { type: 'detectedInput'; input: DetectedInput }
  // Phase 3 editing effects; points are in board-area pixels.
  | {
      type: 'beginDrag';
      target: ItemTarget | { kind: 'new-wire'; from: HoleKey } | AreaTarget | { kind: 'paste' };
      p: Point;
      pointer: PointerKind;
    }
  | { type: 'updateDrag'; p: Point; pointer: PointerKind }
  | { type: 'endDrag' }
  | { type: 'cancelDrag' }
  | { type: 'tapItem'; target: ItemTarget; p: Point; double: boolean }
  /** Add or remove one item from the selection (REQ-INT-021). */
  | { type: 'toggleItem'; target: ItemTarget }
  | { type: 'tapBoard'; p: Point; pointer: PointerKind }
  | { type: 'hoverPoint'; p: Point | null }
  | { type: 'contextMenu'; target: ItemTarget; p: Point }
  | { type: 'actuator'; partId: string; down: boolean }
  | { type: 'latch'; partId: string }
  /** A pot's knob turned by dragging (REQ-CMP-015): travel is right + up, in pixels from the press. */
  | { type: 'knob'; partId: string; phase: 'start' | 'end' }
  | { type: 'knob'; partId: string; phase: 'move'; travel: number };

export interface Context {
  viewport: Viewport;
  area: Size;
  /** What panning and zoom are limited to: the board plus any battery body (REQ-BB-011). */
  bounds?: Rect;
  /** Hole under a screen point (area coordinates), or null. */
  hitTest(p: Point): HoleKey | null;
  /** What's under a screen point (defaults to the hole or empty). */
  targetAt?(p: Point): Target;
  tool?: ToolKind;
  /** Whether dragging this item edits it (false for an unselected wire's line). */
  draggable?(t: ItemTarget): boolean;
  /** Whether a pushbutton is latched down (REQ-INS-004). */
  latched?(partId: string): boolean;
}

interface Finger {
  id: number;
  start: Point;
  cur: Point;
}
type Tap = { x: number; y: number; t: number };

type Mode =
  | { kind: 'idle' }
  | { kind: 'mousePanning'; id: number; last: Point }
  | { kind: 'pressing'; id: number; start: Point & { t: number }; last: Point }
  | { kind: 'touchPanning'; id: number; last: Point }
  | { kind: 'holding'; id: number }
  | { kind: 'pinching'; a: Finger; b: Finger; startViewport: Viewport }
  | { kind: 'mouseClicking'; id: number; start: Point; last: Point }
  | {
      kind: 'pressingItem';
      id: number;
      pointer: PointerKind;
      target: ItemTarget;
      start: Point & { t: number };
      /** A modifier was held: a click toggles the item instead (REQ-INT-021). */
      toggle?: boolean;
    }
  | { kind: 'draggingItem'; id: number; pointer: PointerKind }
  /** An area press, or a touch drag of the paste ghost, until it moves past the slop. */
  | {
      kind: 'areaPress';
      id: number;
      pointer: PointerKind;
      target: AreaTarget | { kind: 'paste' };
      item: ItemTarget | null;
      start: Point & { t: number };
      moved: boolean;
    }
  | { kind: 'actuating'; id: number; partId: string; then: 'release' | 'latch' | 'unlatch' }
  /** A press on a knob: a tap selects the part, a drag turns the knob (REQ-CMP-015). */
  | {
      kind: 'turning';
      id: number;
      pointer: PointerKind;
      partId: string;
      start: Point & { t: number };
      moved: boolean;
    }
  | {
      kind: 'wiringPress';
      id: number;
      pointer: PointerKind;
      from: HoleKey;
      start: Point & { t: number };
      moved: boolean;
    }
  | { kind: 'menuHold'; id: number };

export interface GestureState {
  mode: Mode;
  lastTap: Tap | null;
  /** Last item tap, for double-tap on a bend point (REQ-INT-014). */
  lastItemTap: (Tap & { key: string }) | null;
  /** Last release of a cap, for a double press that latches it (REQ-INS-004). */
  lastActuate: { partId: string; t: number } | null;
  wheelMode: WheelMode;
  gestureScale: number;
}

export const initialGestureState: GestureState = {
  mode: { kind: 'idle' },
  lastTap: null,
  lastItemTap: null,
  lastActuate: null,
  wheelMode: 'unknown',
  gestureScale: 1,
};

export interface StepResult {
  state: GestureState;
  effects: Effect[];
}

const setVp = (viewport: Viewport): Effect => ({ type: 'setViewport', viewport, navigated: true });
const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const mid = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

function pinchViewport(
  p: Extract<Mode, { kind: 'pinching' }>,
  area: Size,
  bounds?: Rect,
): Viewport {
  const d0 = dist(p.a.start, p.b.start);
  const d1 = dist(p.a.cur, p.b.cur);
  const m0 = mid(p.a.start, p.b.start);
  const m1 = mid(p.a.cur, p.b.cur);
  const factor = d0 > 0 ? d1 / d0 : 1;
  return panBy(
    zoomAt(p.startViewport, factor, m0, area, bounds),
    m1.x - m0.x,
    m1.y - m0.y,
    area,
    bounds,
  );
}

const targetKey = (t: ItemTarget) =>
  t.kind === 'probe' ? `probe:${t.probe}` : `${t.kind}:${t.id}:${t.region}`;

const isItem = (t: Target): t is ItemTarget =>
  t.kind === 'part' || t.kind === 'wire' || t.kind === 'probe';

function targetOf(ctx: Context, p: Point): Target {
  if (ctx.targetAt) return ctx.targetAt(p);
  const hole = ctx.hitTest(p);
  return hole ? { kind: 'hole', key: hole } : { kind: 'empty' };
}

export function step(s: GestureState, e: GestureEvent, ctx: Context): StepResult {
  const m = s.mode;
  const out = (
    mode: Mode,
    effects: Effect[] = [],
    extra: Partial<GestureState> = {},
  ): StepResult => ({
    state: { ...s, ...extra, mode },
    effects,
  });

  switch (e.type) {
    case 'wheel': {
      const r = classifyWheel(s.wheelMode, e);
      const effects: Effect[] = [];
      if (r.detected) effects.push({ type: 'detectedInput', input: r.detected });
      const a = r.result;
      effects.push(
        setVp(
          a.action === 'zoom'
            ? zoomAt(ctx.viewport, a.factor, e, ctx.area, ctx.bounds)
            : panBy(ctx.viewport, a.dx, a.dy, ctx.area, ctx.bounds),
        ),
      );
      return { state: { ...s, wheelMode: r.mode }, effects };
    }

    case 'gesture': {
      // Safari trackpad pinch.
      if (e.phase === 'start')
        return { state: { ...s, gestureScale: 1, wheelMode: 'trackpad' }, effects: [] };
      if (e.phase === 'end' || !(e.scale > 0))
        return { state: { ...s, gestureScale: 1 }, effects: [] };
      const factor = e.scale / s.gestureScale;
      return {
        state: { ...s, gestureScale: e.scale },
        effects: [setVp(zoomAt(ctx.viewport, factor, e, ctx.area, ctx.bounds))],
      };
    }

    case 'leave':
      return m.kind === 'idle' ? out(m, [{ type: 'setHover', hole: null }]) : out(m);

    case 'timer': {
      if (m.kind === 'pressingItem' && m.pointer === 'touch' && m.target.kind !== 'probe') {
        return out({ kind: 'menuHold', id: m.id }, [
          { type: 'contextMenu', target: m.target, p: { x: m.start.x, y: m.start.y } },
        ]);
      }
      if (m.kind !== 'pressing') return out(m);
      return out({ kind: 'holding', id: m.id }, [{ type: 'setHover', hole: ctx.hitTest(m.start) }]);
    }

    case 'down': {
      const p = { x: e.x, y: e.y };
      const tool = ctx.tool ?? 'select';
      if (m.kind === 'idle' && (e.pointer !== 'mouse' || (e.buttons & 1) !== 0)) {
        const target = targetOf(ctx, p);
        const touchFx: Effect[] =
          e.pointer === 'touch' ? [{ type: 'detectedInput', input: 'touch' }] : [];
        // Select mode, a Shift-drag on empty board, and a touch drag in paste mode (Phase 6).
        const area: AreaTarget | { kind: 'paste' } | null =
          tool === 'selecting'
            ? { kind: 'area', shape: e.pointer === 'mouse' ? 'box' : 'lasso', add: true }
            : tool === 'pasting' && e.pointer !== 'mouse'
              ? { kind: 'paste' }
              : tool === 'select' && e.mod && e.pointer === 'mouse' && !isItem(target)
                ? { kind: 'area', shape: 'box', add: true }
                : null;
        if (area) {
          return out(
            {
              kind: 'areaPress',
              id: e.id,
              pointer: e.pointer,
              target: area,
              item: isItem(target) && target.kind !== 'probe' ? target : null,
              start: { ...p, t: e.t },
              moved: false,
            },
            [...touchFx, { type: 'setHover', hole: null }],
          );
        }
        if (
          target.kind === 'part' &&
          target.region === 'actuator' &&
          (tool === 'select' || tool === 'placing')
        ) {
          const partId = target.id;
          if (ctx.latched?.(partId))
            return out({ kind: 'actuating', id: e.id, partId, then: 'unlatch' }, touchFx);
          const last = s.lastActuate;
          const double = !!last && last.partId === partId && e.t - last.t <= DOUBLE_TAP_MS;
          return out({ kind: 'actuating', id: e.id, partId, then: double ? 'latch' : 'release' }, [
            ...touchFx,
            { type: 'actuator', partId, down: true },
          ]);
        }
        if (target.kind === 'part' && target.region === 'knob' && tool === 'select') {
          return out(
            {
              kind: 'turning',
              id: e.id,
              pointer: e.pointer,
              partId: target.id,
              start: { ...p, t: e.t },
              moved: false,
            },
            [...touchFx, { type: 'setHover', hole: null }],
          );
        }
        if (tool === 'wiring' && target.kind === 'hole') {
          return out(
            {
              kind: 'wiringPress',
              id: e.id,
              pointer: e.pointer,
              from: target.key,
              start: { ...p, t: e.t },
              moved: false,
            },
            [...touchFx, { type: 'setHover', hole: null }],
          );
        }
        if (tool === 'select' && isItem(target)) {
          return out(
            {
              kind: 'pressingItem',
              id: e.id,
              pointer: e.pointer,
              target,
              start: { ...p, t: e.t },
              ...(e.mod && target.kind !== 'probe' ? { toggle: true } : {}),
            },
            [
              ...touchFx,
              { type: 'setHover', hole: null },
              ...(e.pointer === 'touch' ? [{ type: 'startTimer', ms: HOLD_MS } as Effect] : []),
            ],
          );
        }
      }
      if (e.pointer === 'mouse') {
        if (m.kind !== 'idle' || (e.buttons & 1) === 0) return out(m);
        return out({ kind: 'mouseClicking', id: e.id, start: p, last: p }, [
          { type: 'setHover', hole: null },
        ]);
      }
      if (
        m.kind === 'pressingItem' ||
        m.kind === 'draggingItem' ||
        m.kind === 'wiringPress' ||
        m.kind === 'areaPress'
      ) {
        // Second finger: abandon the edit and pinch (REQ-MOB-002).
        const a: Finger = { id: m.id, start: p, cur: p };
        return out(
          { kind: 'pinching', a, b: { id: e.id, start: p, cur: p }, startViewport: ctx.viewport },
          [{ type: 'cancelTimer' }, { type: 'cancelDrag' }],
        );
      }
      if (m.kind === 'turning') {
        // Second finger: the knob keeps where it got to, and the fingers pinch (REQ-MOB-002).
        const a: Finger = { id: m.id, start: p, cur: p };
        return out(
          { kind: 'pinching', a, b: { id: e.id, start: p, cur: p }, startViewport: ctx.viewport },
          m.moved ? [{ type: 'knob', partId: m.partId, phase: 'end' }] : [],
        );
      }
      // Touch / pen.
      if (m.kind === 'idle') {
        return out({ kind: 'pressing', id: e.id, start: { ...p, t: e.t }, last: p }, [
          { type: 'detectedInput', input: 'touch' },
          { type: 'startTimer', ms: HOLD_MS },
        ]);
      }
      if (m.kind === 'pressing' || m.kind === 'touchPanning' || m.kind === 'holding') {
        const firstPos = m.kind === 'holding' ? null : m.last;
        const a: Finger = { id: m.id, start: firstPos ?? p, cur: firstPos ?? p };
        return out(
          { kind: 'pinching', a, b: { id: e.id, start: p, cur: p }, startViewport: ctx.viewport },
          [{ type: 'cancelTimer' }, { type: 'setHover', hole: null }],
        );
      }
      return out(m); // a third finger is ignored
    }

    case 'move': {
      const p = { x: e.x, y: e.y };
      if (m.kind === 'idle') {
        if (e.pointer !== 'mouse' || e.buttons !== 0) return out(m);
        const tool = ctx.tool ?? 'select';
        return out(m, [
          {
            type: 'setHover',
            hole: tool === 'placing' || tool === 'pasting' ? null : ctx.hitTest(p),
          },
          ...(tool === 'select' ? [] : [{ type: 'hoverPoint', p } as Effect]),
        ]);
      }
      if (m.kind === 'mouseClicking' && e.id === m.id) {
        if (dist(p, m.start) <= MOUSE_SLOP_PX) return out(m);
        return out({ kind: 'mousePanning', id: m.id, last: p }, [
          setVp(panBy(ctx.viewport, p.x - m.last.x, p.y - m.last.y, ctx.area, ctx.bounds)),
        ]);
      }
      if (m.kind === 'pressingItem' && e.id === m.id) {
        const slop = m.pointer === 'mouse' ? MOUSE_SLOP_PX : MOVE_SLOP_PX;
        if (dist(p, m.start) <= slop) return out(m);
        const canDrag = ctx.draggable ? ctx.draggable(m.target) : true;
        if (!canDrag) {
          const mode: Mode =
            m.pointer === 'mouse'
              ? { kind: 'mousePanning', id: m.id, last: p }
              : { kind: 'touchPanning', id: m.id, last: p };
          return out(mode, [
            { type: 'cancelTimer' },
            setVp(panBy(ctx.viewport, p.x - m.start.x, p.y - m.start.y, ctx.area, ctx.bounds)),
          ]);
        }
        return out({ kind: 'draggingItem', id: m.id, pointer: m.pointer }, [
          { type: 'cancelTimer' },
          {
            type: 'beginDrag',
            target: m.target,
            p: { x: m.start.x, y: m.start.y },
            pointer: m.pointer,
          },
          { type: 'updateDrag', p, pointer: m.pointer },
        ]);
      }
      if (m.kind === 'draggingItem' && e.id === m.id) {
        return out(m, [{ type: 'updateDrag', p, pointer: m.pointer }]);
      }
      if (m.kind === 'turning' && e.id === m.id) {
        const slop = m.pointer === 'mouse' ? MOUSE_SLOP_PX : MOVE_SLOP_PX;
        if (!m.moved && dist(p, m.start) <= slop) return out(m);
        const travel = p.x - m.start.x - (p.y - m.start.y);
        const turn: Effect = { type: 'knob', partId: m.partId, phase: 'move', travel };
        if (m.moved) return out(m, [turn]);
        return out({ ...m, moved: true }, [
          { type: 'knob', partId: m.partId, phase: 'start' },
          turn,
        ]);
      }
      if (m.kind === 'areaPress' && e.id === m.id) {
        // Areas and the paste ghost follow the pointer itself: no touch offset.
        if (m.moved) return out(m, [{ type: 'updateDrag', p, pointer: 'mouse' }]);
        if (dist(p, m.start) <= (m.pointer === 'mouse' ? MOUSE_SLOP_PX : MOVE_SLOP_PX))
          return out(m);
        return out({ ...m, moved: true }, [
          {
            type: 'beginDrag',
            target: m.target,
            p: { x: m.start.x, y: m.start.y },
            pointer: 'mouse',
          },
          { type: 'updateDrag', p, pointer: 'mouse' },
        ]);
      }
      if (m.kind === 'wiringPress' && e.id === m.id) {
        if (!m.moved) {
          if (dist(p, m.start) <= (m.pointer === 'mouse' ? MOUSE_SLOP_PX : MOVE_SLOP_PX))
            return out(m);
          return out({ ...m, moved: true }, [
            {
              type: 'beginDrag',
              target: { kind: 'new-wire', from: m.from },
              p: { x: m.start.x, y: m.start.y },
              pointer: m.pointer,
            },
            { type: 'updateDrag', p, pointer: m.pointer },
          ]);
        }
        return out(m, [{ type: 'updateDrag', p, pointer: m.pointer }]);
      }
      if (m.kind === 'mousePanning' && e.id === m.id) {
        return out({ ...m, last: p }, [
          setVp(panBy(ctx.viewport, p.x - m.last.x, p.y - m.last.y, ctx.area, ctx.bounds)),
        ]);
      }
      if (m.kind === 'pressing' && e.id === m.id) {
        // Stay put inside the slop; `last` stays at the start so the pan, once it begins,
        // includes the slop distance and the board tracks the finger exactly (REQ-MOB-003).
        if (dist(p, m.start) <= MOVE_SLOP_PX) return out(m);
        return out({ kind: 'touchPanning', id: m.id, last: p }, [
          { type: 'cancelTimer' },
          setVp(panBy(ctx.viewport, p.x - m.last.x, p.y - m.last.y, ctx.area, ctx.bounds)),
        ]);
      }
      if (m.kind === 'touchPanning' && e.id === m.id) {
        return out({ ...m, last: p }, [
          setVp(panBy(ctx.viewport, p.x - m.last.x, p.y - m.last.y, ctx.area, ctx.bounds)),
        ]);
      }
      if (m.kind === 'pinching' && (e.id === m.a.id || e.id === m.b.id)) {
        const next = {
          ...m,
          a: e.id === m.a.id ? { ...m.a, cur: p } : m.a,
          b: e.id === m.b.id ? { ...m.b, cur: p } : m.b,
        };
        return out(next, [setVp(pinchViewport(next, ctx.area, ctx.bounds))]);
      }
      return out(m);
    }

    case 'up':
    case 'cancel': {
      const p = { x: e.x, y: e.y };
      if (m.kind === 'mouseClicking' && e.id === m.id) {
        return out(
          { kind: 'idle' },
          e.type === 'up'
            ? [
                { type: 'tapBoard', p, pointer: 'mouse' },
                { type: 'setHover', hole: ctx.hitTest(p) },
              ]
            : [],
        );
      }
      if (m.kind === 'actuating' && e.id === m.id) {
        if (m.then === 'latch' && e.type === 'up')
          return out({ kind: 'idle' }, [{ type: 'latch', partId: m.partId }], {
            lastActuate: null,
          });
        return out({ kind: 'idle' }, [{ type: 'actuator', partId: m.partId, down: false }], {
          lastActuate: m.then === 'release' ? { partId: m.partId, t: e.t } : null,
        });
      }
      if (m.kind === 'menuHold' && e.id === m.id) return out({ kind: 'idle' });
      if (m.kind === 'turning' && e.id === m.id) {
        if (m.moved)
          return out({ kind: 'idle' }, [{ type: 'knob', partId: m.partId, phase: 'end' }]);
        if (e.type === 'cancel') return out({ kind: 'idle' });
        // Not turned: a tap on the part's body (REQ-INT-013).
        const target: ItemTarget = { kind: 'part', id: m.partId, region: 'body' };
        const key = targetKey(target);
        const t = s.lastItemTap;
        const double =
          !!t && t.key === key && e.t - t.t <= DOUBLE_TAP_MS && dist(p, t) <= DOUBLE_TAP_PX;
        return out({ kind: 'idle' }, [{ type: 'tapItem', target, p, double }], {
          lastItemTap: double ? null : { ...p, t: e.t, key },
        });
      }
      if (m.kind === 'draggingItem' && e.id === m.id) {
        return out({ kind: 'idle' }, [
          e.type === 'up' ? { type: 'endDrag' } : { type: 'cancelDrag' },
        ]);
      }
      if (m.kind === 'areaPress' && e.id === m.id) {
        if (m.moved)
          return out({ kind: 'idle' }, [
            e.type === 'up' ? { type: 'endDrag' } : { type: 'cancelDrag' },
          ]);
        if (e.type === 'up' && m.item && m.target.kind === 'area')
          return out({ kind: 'idle' }, [{ type: 'toggleItem', target: m.item }]);
        if (e.type === 'up' && m.target.kind === 'area' && m.pointer === 'mouse' && !m.item)
          return out({ kind: 'idle' }, [{ type: 'tapBoard', p, pointer: 'mouse' }]);
        return out({ kind: 'idle' });
      }
      if (m.kind === 'pressingItem' && e.id === m.id) {
        if (e.type === 'cancel') return out({ kind: 'idle' }, [{ type: 'cancelTimer' }]);
        if (m.toggle)
          return out({ kind: 'idle' }, [
            { type: 'cancelTimer' },
            { type: 'toggleItem', target: m.target },
          ]);
        const key = targetKey(m.target);
        const t = s.lastItemTap;
        const double =
          !!t && t.key === key && e.t - t.t <= DOUBLE_TAP_MS && dist(p, t) <= DOUBLE_TAP_PX;
        return out(
          { kind: 'idle' },
          [{ type: 'cancelTimer' }, { type: 'tapItem', target: m.target, p, double }],
          { lastItemTap: double ? null : { ...p, t: e.t, key } },
        );
      }
      if (m.kind === 'wiringPress' && e.id === m.id) {
        if (m.moved)
          return out({ kind: 'idle' }, [
            e.type === 'up' ? { type: 'endDrag' } : { type: 'cancelDrag' },
          ]);
        return out(
          { kind: 'idle' },
          e.type === 'up' ? [{ type: 'tapBoard', p, pointer: m.pointer }] : [],
        );
      }
      if (m.kind === 'mousePanning' && e.id === m.id) {
        return out(
          { kind: 'idle' },
          e.type === 'up' ? [{ type: 'setHover', hole: ctx.hitTest(e) }] : [],
        );
      }
      if (m.kind === 'pressing' && e.id === m.id) {
        const effects: Effect[] = [{ type: 'cancelTimer' }];
        const isTap =
          e.type === 'up' && e.t - m.start.t <= TAP_MAX_MS && dist(e, m.start) <= MOVE_SLOP_PX;
        if (!isTap) return out({ kind: 'idle' }, effects);
        effects.push({ type: 'tapBoard', p: { x: e.x, y: e.y }, pointer: 'touch' });
        const t = s.lastTap;
        if (t && e.t - t.t <= DOUBLE_TAP_MS && dist(e, t) <= DOUBLE_TAP_PX) {
          return out({ kind: 'idle' }, [...effects, { type: 'fit' }], { lastTap: null });
        }
        return out({ kind: 'idle' }, effects, { lastTap: { x: e.x, y: e.y, t: e.t } });
      }
      if ((m.kind === 'touchPanning' || m.kind === 'holding') && e.id === m.id) {
        return out({ kind: 'idle' }, [{ type: 'setHover', hole: null }]);
      }
      if (m.kind === 'pinching' && (e.id === m.a.id || e.id === m.b.id)) {
        const rest = e.id === m.a.id ? m.b : m.a;
        return out({ kind: 'touchPanning', id: rest.id, last: rest.cur });
      }
      return out(m);
    }
  }
}

/** Resets everything after pointer capture is lost or the window blurs (design §9). */
export function reset(s: GestureState): StepResult {
  return {
    state: { ...s, mode: { kind: 'idle' } },
    effects: [
      { type: 'cancelTimer' },
      { type: 'setHover', hole: null },
      ...(s.mode.kind === 'draggingItem' ||
      ((s.mode.kind === 'wiringPress' || s.mode.kind === 'areaPress') && s.mode.moved)
        ? [{ type: 'cancelDrag' } as Effect]
        : []),
      ...(s.mode.kind === 'actuating' && s.mode.then !== 'unlatch'
        ? [{ type: 'actuator', partId: s.mode.partId, down: false } as Effect]
        : []),
      ...(s.mode.kind === 'turning' && s.mode.moved
        ? [{ type: 'knob', partId: s.mode.partId, phase: 'end' } as Effect]
        : []),
    ],
  };
}
