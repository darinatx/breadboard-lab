/**
 * DOM binding for board input (Phase 1 design §5.3, Phase 3 design §9): Pointer Events, wheel,
 * Safari gesture events, context menu and keyboard, fed into the pure gesture machine; effects
 * are applied to the store.
 */
import { useEffect } from 'preact/hooks';
import type { RefObject } from 'preact';
import { holeAt } from '../board/geometry.ts';
import type { Point } from '../circuit/document.ts';
import type { AppStore } from '../store/appStore.ts';
import { toBoard } from '../render/viewport.ts';
import { actuate as actuatePart, isLatched, latch as latchPart } from './actuate.ts';
import { cyclePick, itemsAt } from '../render/pick.ts';
import { handleEditKey, handleEditKeyUp, type KeyLike, releaseHeld } from './keyboard.ts';
import { dragTargetOf, resolveTarget } from './targets.ts';
import { knobOf, knobValue, selectedKnob } from './knob.ts';
import { createFrameSender } from '../ui/slider.ts';
import {
  initialGestureState,
  reset,
  step,
  type Effect,
  type GestureEvent,
  type ItemTarget,
  type PointerKind,
  type StepResult,
} from './gestures.ts';

/** Touch drags snap to the point this far above the finger (REQ-INT-005). */
export const TOUCH_OFFSET_PX = 48;

const HIT_TOLERANCE = 0.45;
const ZOOM_STEP = 1.5;
const KEY_PAN = 0.1;

interface SafariGestureEvent extends UIEvent {
  scale: number;
  clientX: number;
  clientY: number;
}

export function useBoardInput(ref: RefObject<SVGSVGElement | null>, store: AppStore): void {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let state = initialGestureState;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const local = (clientX: number, clientY: number) => {
      const r = el.getBoundingClientRect();
      return { x: clientX - r.left, y: clientY - r.top };
    };

    const apply = (effects: Effect[]) => {
      for (const fx of effects) {
        switch (fx.type) {
          case 'setViewport':
            store.applyViewport(fx.viewport);
            break;
          case 'setHover':
            store.setHover(fx.hole);
            break;
          case 'fit':
            store.fitView();
            break;
          case 'detectedInput':
            store.setDetectedInput(fx.input);
            break;
          case 'startTimer':
            clearTimeout(timer);
            timer = setTimeout(() => send({ type: 'timer', t: performance.now() }), fx.ms);
            break;
          case 'cancelTimer':
            clearTimeout(timer);
            break;
          case 'beginDrag':
            store.editor.beginDrag(dragTargetOf(fx.target), dragPoint(fx.p, fx.pointer));
            break;
          case 'updateDrag':
            store.pointer.value = { ...fx.p, kind: fx.pointer };
            store.editor.updateDrag(dragPoint(fx.p, fx.pointer));
            break;
          case 'endDrag':
            store.pointer.value = null;
            store.editor.endDrag();
            break;
          case 'cancelDrag':
            store.pointer.value = null;
            store.editor.cancelDrag();
            break;
          case 'tapItem':
            tapItem(fx.target, fx.double, fx.p);
            break;
          case 'toggleItem':
            if (fx.target.kind !== 'probe')
              store.editor.toggleSelected({ kind: fx.target.kind, id: fx.target.id });
            break;
          case 'tapBoard':
            tapBoard(boardPoint(fx.p));
            break;
          case 'hoverPoint':
            store.editor.hoverAt(fx.p ? boardPoint(fx.p) : null);
            break;
          case 'contextMenu':
            if (fx.target.kind !== 'probe') {
              store.editor.openMenu({
                target: { kind: fx.target.kind, id: fx.target.id },
                x: fx.p.x,
                y: fx.p.y,
                here: itemsAt(store.editor.doc.value, store.catalog, boardPoint(fx.p)),
              });
            }
            break;
          case 'actuator':
            actuate(fx.partId, fx.down);
            break;
          case 'latch':
            latchPart(store, fx.partId);
            break;
          case 'knob':
            turnKnob(fx);
            break;
        }
      }
    };
    const boardPoint = (p: Point) => toBoard(store.viewport.value, p);
    const dragPoint = (p: Point, kind: PointerKind) =>
      boardPoint(kind === 'touch' ? { x: p.x, y: p.y - TOUCH_OFFSET_PX } : p);

    /** Where the last item tap landed, so a repeat tap there picks the next item down. */
    let lastPick: Point | null = null;
    const tapItem = (t: ItemTarget, double: boolean, p: Point) => {
      if (t.kind === 'probe') return;
      if (t.kind === 'wire' && double && t.region.startsWith('bend:')) {
        store.editor.removeBend(t.id, Number(t.region.slice(5)));
        return;
      }
      const again = !double && !!lastPick && Math.hypot(p.x - lastPick.x, p.y - lastPick.y) <= 6;
      lastPick = p;
      const list = itemsAt(store.editor.doc.value, store.catalog, boardPoint(p));
      const sel = store.editor.selection.value;
      const next = again && list.length > 1 ? cyclePick(list, sel) : null;
      store.editor.select(next ?? { kind: t.kind, id: t.id });
    };
    const tapBoard = (p: Point) => {
      const tool = store.editor.tool.value;
      if (tool.kind === 'placing') store.editor.placeAt(p);
      else if (tool.kind === 'wiring') store.editor.wireTap(p);
      else if (tool.kind === 'pasting') {
        // A click drops the paste where its ghost is (REQ-INT-023).
        store.editor.hoverAt(p);
        store.editor.placePaste();
      } else if (tool.kind === 'selecting') return;
      else store.editor.select(null);
    };
    /** A knob being turned: its value at the press, sent at most once a frame (design §5.8). */
    let turning: {
      knob: NonNullable<ReturnType<typeof knobOf>>;
      send: ReturnType<typeof createFrameSender<number>>;
    } | null = null;
    const turnKnob = (fx: Extract<Effect, { type: 'knob' }>) => {
      if (fx.phase === 'start') {
        const knob = knobOf(store, fx.partId);
        if (!knob) return;
        store.editor.select({ kind: 'part', id: fx.partId });
        turning = {
          knob,
          send: createFrameSender<number>(
            (v) => store.sim.setInput(fx.partId, knob.input.key, v),
            (cb) => requestAnimationFrame(cb),
          ),
        };
      } else if (fx.phase === 'move') {
        if (turning)
          turning.send.push(knobValue(turning.knob.input, turning.knob.value, fx.travel));
      } else {
        turning?.send.flush();
        turning = null;
      }
    };
    /** Pushbuttons are held; slide switches flip on press (REQ-INS-004). */
    const actuate = (partId: string, down: boolean) => actuatePart(store, partId, down);

    const run = (r: StepResult) => {
      state = r.state;
      apply(r.effects);
    };
    const send = (e: GestureEvent) =>
      run(
        step(state, e, {
          viewport: store.viewport.value,
          area: store.area.value,
          bounds: store.scene.value,
          hitTest: (p) => {
            const b = toBoard(store.viewport.value, p);
            return holeAt(b.x, b.y, HIT_TOLERANCE);
          },
          tool: store.editor.tool.value.kind,
          targetAt: (p) => {
            const b = toBoard(store.viewport.value, p);
            const r = el.getBoundingClientRect();
            const under = el.ownerDocument.elementFromPoint(r.left + p.x, r.top + p.y);
            return resolveTarget(under, holeAt(b.x, b.y, 0.5), store.editor.tool.value.kind);
          },
          latched: (id) => isLatched(store, id),
          draggable: (t) => {
            if (t.kind !== 'wire' || t.region !== 'line') return true;
            const sel = store.editor.selection.value;
            return (
              (sel?.kind === 'wire' && sel.id === t.id) ||
              !!store.editor.group.value?.wires.has(t.id)
            );
          },
        }),
      );

    const pointer = (type: 'down' | 'move' | 'up' | 'cancel') => (e: PointerEvent) => {
      const p = local(e.clientX, e.clientY);
      if (type === 'down' && e.button === 2) return; // right button: context menu only
      if (type === 'down') {
        el.focus({ preventScroll: true });
        el.setPointerCapture?.(e.pointerId);
        if (e.pointerType !== 'mouse') e.preventDefault();
      }
      // Hovering lifts a part or wire above the rest, mouse only (REQ-LAY-002).
      if (type === 'move' && e.pointerType === 'mouse') {
        const t =
          e.buttons === 0
            ? resolveTarget(el.ownerDocument.elementFromPoint(e.clientX, e.clientY), null, 'select')
            : null;
        const next =
          t && (t.kind === 'part' || t.kind === 'wire') ? { kind: t.kind, id: t.id } : null;
        const cur = store.editor.hoverItem.peek();
        if (next?.id !== cur?.id || next?.kind !== cur?.kind) store.editor.hoverItem.value = next;
      }
      send({
        type,
        id: e.pointerId,
        pointer: e.pointerType === 'mouse' ? 'mouse' : 'touch',
        x: p.x,
        y: p.y,
        t: e.timeStamp,
        buttons: e.buttons,
        mod: e.shiftKey || e.metaKey || e.ctrlKey,
      });
    };
    const onDown = pointer('down');
    const onMove = pointer('move');
    const onUp = pointer('up');
    const onCancel = pointer('cancel');
    const onLeave = (e: PointerEvent) => {
      if (e.pointerType === 'mouse') {
        send({ type: 'leave' });
        store.editor.hoverAt(null);
        store.editor.hoverItem.value = null;
      }
    };
    const onContextMenu = (e: MouseEvent) => {
      e.preventDefault();
      if ((e as PointerEvent).pointerType === 'touch') return; // long-press is handled by the machine
      const p = local(e.clientX, e.clientY);
      const b = toBoard(store.viewport.value, p);
      const t = resolveTarget(e.target as Element | null, holeAt(b.x, b.y, 0.5), 'select');
      if (t.kind === 'part' || t.kind === 'wire') {
        store.editor.openMenu({
          target: { kind: t.kind, id: t.id },
          x: p.x,
          y: p.y,
          here: itemsAt(store.editor.doc.value, store.catalog, b),
        });
      }
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const p = local(e.clientX, e.clientY);
      send({
        type: 'wheel',
        ...p,
        deltaX: e.deltaX,
        deltaY: e.deltaY,
        deltaMode: e.deltaMode,
        ctrlKey: e.ctrlKey,
        metaKey: e.metaKey,
      });
    };
    const gesture = (phase: 'start' | 'change' | 'end') => (ev: Event) => {
      ev.preventDefault();
      const e = ev as SafariGestureEvent;
      send({ type: 'gesture', phase, scale: e.scale, ...local(e.clientX, e.clientY) });
    };
    const onGestureStart = gesture('start');
    const onGestureChange = gesture('change');
    const onGestureEnd = gesture('end');
    const onReset = () => run(reset(state));
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === ' ') return; // Space is Run, Pause and Resume (document handler)
      // Arrows turn a selected pot's knob instead of panning (document handler; REQ-CMP-015).
      if (e.key.startsWith('Arrow') && selectedKnob(store)) return;
      const { w, h } = store.area.value;
      const actions: Record<string, () => void> = {
        '+': () => store.zoomBy(ZOOM_STEP),
        '=': () => store.zoomBy(ZOOM_STEP),
        '-': () => store.zoomBy(1 / ZOOM_STEP),
        _: () => store.zoomBy(1 / ZOOM_STEP),
        '0': () => store.fitView(),
        ArrowLeft: () => store.panView(KEY_PAN * w, 0),
        ArrowRight: () => store.panView(-KEY_PAN * w, 0),
        ArrowUp: () => store.panView(0, KEY_PAN * h),
        ArrowDown: () => store.panView(0, -KEY_PAN * h),
      };
      const act = actions[e.key];
      if (act) {
        e.preventDefault();
        act();
      }
    };

    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', onUp);
    el.addEventListener('pointercancel', onCancel);
    el.addEventListener('pointerleave', onLeave);
    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('gesturestart', onGestureStart);
    el.addEventListener('gesturechange', onGestureChange);
    el.addEventListener('gestureend', onGestureEnd);
    el.addEventListener('keydown', onKey);
    el.addEventListener('contextmenu', onContextMenu);
    window.addEventListener('blur', onReset);
    const keyLike = (e: KeyboardEvent): KeyLike => {
      const t = e.target as HTMLElement | null;
      return {
        key: e.key,
        ctrlKey: e.ctrlKey,
        metaKey: e.metaKey,
        shiftKey: e.shiftKey,
        altKey: e.altKey,
        repeat: e.repeat,
        targetTag: t?.tagName?.toUpperCase() ?? '',
        targetEditable: t?.isContentEditable ?? false,
        boardFocused: (t as Element | null) === el,
        t: e.timeStamp,
      };
    };
    const onDocKey = (e: KeyboardEvent) => {
      const used = handleEditKey(keyLike(e), store);
      if (used) e.preventDefault();
    };
    const onDocKeyUp = (e: KeyboardEvent) => {
      if (handleEditKeyUp(keyLike(e), store)) e.preventDefault();
    };
    const onBlur = () => releaseHeld(store);
    el.ownerDocument.addEventListener('keydown', onDocKey);
    el.ownerDocument.addEventListener('keyup', onDocKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      clearTimeout(timer);
      el.removeEventListener('pointerdown', onDown);
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerup', onUp);
      el.removeEventListener('pointercancel', onCancel);
      el.removeEventListener('pointerleave', onLeave);
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('gesturestart', onGestureStart);
      el.removeEventListener('gesturechange', onGestureChange);
      el.removeEventListener('gestureend', onGestureEnd);
      el.removeEventListener('keydown', onKey);
      el.removeEventListener('contextmenu', onContextMenu);
      el.ownerDocument.removeEventListener('keydown', onDocKey);
      el.ownerDocument.removeEventListener('keyup', onDocKeyUp);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('blur', onReset);
    };
  }, [ref, store]);
}
