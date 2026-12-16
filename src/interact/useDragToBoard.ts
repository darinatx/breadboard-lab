/**
 * Dragging something from a panel onto the board: a new part from the bin, or a probe from
 * the meter (Phase 3 design §9.3). A press without movement is a click; on touch, holding
 * still for LONG_PRESS_MS calls `onLongPress` instead (part info, REQ-INT-003).
 */
import { useRef } from 'preact/hooks';
import { toBoard } from '../render/viewport.ts';
import type { AppStore } from '../store/appStore.ts';
import type { DragTarget, SheetHeight } from '../store/editor.ts';
import { MOUSE_SLOP_PX, MOVE_SLOP_PX } from './gestures.ts';
import { TOUCH_OFFSET_PX } from './useBoardInput.ts';

export const LONG_PRESS_MS = 500;

type PE = PointerEvent & { currentTarget: HTMLElement };
export interface DragHandlers {
  onPointerDown(e: PE): void;
  onPointerMove(e: PE): void;
  onPointerUp(e: PE): void;
  onPointerCancel(): void;
}

export function useDragToBoard(
  store: AppStore,
  target: () => DragTarget,
  onClick: () => void,
  onLongPress?: () => void,
): DragHandlers {
  const restore = useRef<SheetHeight | null>(null);
  const holdTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const stopHold = () => clearTimeout(holdTimer.current);
  const finish = () => {
    if (restore.current && store.editor.sheet.value) store.editor.setSheetHeight(restore.current);
    restore.current = null;
  };
  const st = useRef<{
    id: number;
    x: number;
    y: number;
    kind: 'mouse' | 'touch';
    dragging: boolean;
  } | null>(null);

  const boardInfo = (clientX: number, clientY: number, kind: 'mouse' | 'touch') => {
    const svg = document.querySelector<SVGSVGElement>('svg.board');
    if (!svg) return null;
    const r = svg.getBoundingClientRect();
    const y = clientY - (kind === 'touch' ? TOUCH_OFFSET_PX : 0);
    const inside =
      clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom;
    const under = document.elementFromPoint(clientX, clientY);
    const overBoard = inside && !!under && svg.contains(under);
    return {
      overBoard,
      local: { x: clientX - r.left, y: clientY - r.top },
      board: toBoard(store.viewport.value, { x: clientX - r.left, y: y - r.top }),
    };
  };

  return {
    onPointerDown(e) {
      if (e.button !== 0) return;
      if ((e.target as Element).closest('select, input, [data-no-drag]')) return;
      e.currentTarget.setPointerCapture?.(e.pointerId);
      st.current = {
        id: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        kind: e.pointerType === 'mouse' ? 'mouse' : 'touch',
        dragging: false,
      };
      stopHold();
      if (onLongPress && e.pointerType !== 'mouse')
        holdTimer.current = setTimeout(() => {
          if (st.current && !st.current.dragging) {
            st.current = null;
            onLongPress();
          }
        }, LONG_PRESS_MS);
    },
    onPointerMove(e) {
      const s = st.current;
      if (!s || s.id !== e.pointerId) return;
      const info = boardInfo(e.clientX, e.clientY, s.kind);
      if (!s.dragging) {
        const slop = s.kind === 'mouse' ? MOUSE_SLOP_PX : MOVE_SLOP_PX;
        if (Math.hypot(e.clientX - s.x, e.clientY - s.y) <= slop) return;
        s.dragging = true;
        stopHold();
        // Phone: lower the sheet so the board shows; put it back after the drop.
        if (store.layout.value === 'phone' && store.editor.sheet.value) {
          restore.current = store.editor.sheetHeight.value;
          store.editor.setSheetHeight('peek');
        }
        store.editor.beginDrag(target(), info?.board ?? { x: -100, y: -100 });
      }
      if (!info) return;
      store.pointer.value = info.overBoard ? { ...info.local, kind: s.kind } : null;
      store.editor.updateDrag(info.overBoard ? info.board : { x: -100, y: -100 });
    },
    onPointerUp(e) {
      const s = st.current;
      stopHold();
      if (!s || s.id !== e.pointerId) return;
      st.current = null;
      store.pointer.value = null;
      if (!s.dragging) {
        onClick();
        return;
      }
      const info = boardInfo(e.clientX, e.clientY, s.kind);
      if (info?.overBoard || store.editor.drag.value?.target.kind === 'probe')
        store.editor.endDrag();
      else store.editor.cancelDrag();
      finish();
    },
    onPointerCancel() {
      stopHold();
      if (st.current?.dragging) store.editor.cancelDrag();
      finish();
      st.current = null;
      store.pointer.value = null;
    },
  };
}
