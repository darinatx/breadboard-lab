import { describe, expect, it } from 'vitest';
import { testCatalog } from '../../tests/helpers/testCatalog.ts';
import { holePoint } from '../circuit/geometry.ts';
import { probeLean } from '../circuit/layout.ts';
import { createAppStore } from '../store/appStore.ts';
import { fit } from '../render/viewport.ts';
import {
  initialGestureState,
  step,
  type Context,
  type Effect,
  type GestureState,
  type Target,
} from './gestures.ts';
import { dragTargetOf, resolveTarget } from './targets.ts';

/** A stand-in for the element under the pointer: `closest` finds the probe's group. */
const probeEl = (id: string) =>
  ({
    closest: (sel: string) =>
      sel === '[data-probe]'
        ? { getAttribute: (a: string) => (a === 'data-probe' ? id : null) }
        : null,
  }) as unknown as Element;

describe('probes on the board (REQ-INS-005, REQ-INS-021)', () => {
  it('REQ-INS-021: a scope probe or the ground clip under the pointer is a probe target', () => {
    for (const id of ['ch1', 'ch2', 'ground', 'red', 'black'] as const) {
      const t = resolveTarget(probeEl(id), 'c10', 'select');
      expect(t).toEqual({ kind: 'probe', probe: id });
      expect(dragTargetOf(t as Extract<Target, { kind: 'probe' }>)).toEqual({
        kind: 'probe',
        probe: id,
      });
    }
    // Anything else falls through to the hole.
    expect(resolveTarget(probeEl('ch3'), 'c10', 'select')).toEqual({ kind: 'hole', key: 'c10' });
  });

  it('REQ-INS-021: a press and drag on a scope probe drags it, by mouse and by touch; a tap does nothing to the selection', () => {
    for (const pointer of ['mouse', 'touch'] as const) {
      let state: GestureState = initialGestureState;
      const log: Effect[] = [];
      const area = { w: 800, h: 600 };
      const ctx: Context = {
        viewport: fit(area),
        area,
        hitTest: () => null,
        targetAt: () => ({ kind: 'probe', probe: 'ch1' }),
      };
      const send = (type: 'down' | 'move' | 'up', x: number, t: number) => {
        const r = step(
          state,
          { type, id: 1, pointer, x, y: 50, t, buttons: type === 'up' ? 0 : 1 },
          ctx,
        );
        state = r.state;
        log.push(...r.effects);
      };
      send('down', 50, 0);
      send('move', 80, 20);
      send('move', 90, 40);
      send('up', 90, 60);
      expect(log.find((e) => e.type === 'beginDrag')).toMatchObject({
        target: { kind: 'probe', probe: 'ch1' },
      });
      expect(log.some((e) => e.type === 'endDrag')).toBe(true);
      expect(log.some((e) => e.type === 'toggleItem' || e.type === 'contextMenu')).toBe(false);
    }
  });

  it('REQ-INS-021: dropping CH1 moves only the scope; the meter and the document are untouched', () => {
    const store = createAppStore(null, { catalog: testCatalog });
    store.scope.open();
    store.editor.setMeter({ mode: 'V', red: 'c5', black: null });
    store.editor.beginDrag({ kind: 'probe', probe: 'ch1' }, { x: 0, y: 0 });
    store.editor.updateDrag(holePoint('j30')!);
    const ghost = store.editor.drag.value?.ghost;
    expect(ghost).toMatchObject({ kind: 'probe', probe: 'ch1', hole: 'j30' });
    store.editor.endDrag();
    expect(store.scope.state.value.channels[0].probe).toBe('j30');
    expect(store.editor.meter.value).toEqual({ mode: 'V', red: 'c5', black: null });
    expect(store.editor.undoable.value).toBe(false);
    // The red meter probe still goes to the meter.
    store.editor.beginDrag({ kind: 'probe', probe: 'red' }, { x: 0, y: 0 });
    store.editor.updateDrag(holePoint('a3')!);
    store.editor.endDrag();
    expect(store.editor.meter.value.red).toBe('a3');
    expect(store.scope.state.value.channels[0].probe).toBe('j30');
  });

  it('REQ-INS-021, REQ-LAY-005: channel probes lean apart and the ground clip hangs down', () => {
    const at = { x: 20, y: 10 };
    expect(probeLean(at, [], 'ch1').x).toBeLessThan(0);
    expect(probeLean(at, [], 'ch2').x).toBeGreaterThan(0);
    expect(probeLean(at, [], 'ground')).toEqual({ x: 0, y: 1 });
    // A body in the way: the lean turns away from it, as the meter's probes do.
    const below = { x: 19, y: 10.5, w: 2, h: 4 };
    expect(probeLean(at, [below], 'ground').y).toBeLessThanOrEqual(0);
  });
});
