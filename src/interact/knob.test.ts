import { describe, expect, it } from 'vitest';
import { testCatalog } from '../../tests/helpers/testCatalog.ts';
import { holePoint } from '../circuit/geometry.ts';
import { createAppStore } from '../store/appStore.ts';
import { handleEditKey, type KeyLike } from './keyboard.ts';
import { KNOB_TRAVEL_PX, knobInputOf, knobValue, selectedKnob } from './knob.ts';

const key = (k: string, extra: Partial<KeyLike> = {}): KeyLike => ({
  key: k,
  ctrlKey: false,
  metaKey: false,
  shiftKey: false,
  altKey: false,
  targetTag: 'BODY',
  targetEditable: false,
  boardFocused: true,
  ...extra,
});

const place = (defId: string, hole: string) => {
  const s = createAppStore(null, { catalog: testCatalog });
  s.editor.startPlacing(defId);
  s.editor.placeAt(holePoint(hole) ?? { x: 0, y: 0 });
  s.editor.placeAt(holePoint(hole) ?? { x: 0, y: 0 });
  const id = Object.keys(s.editor.doc.value.parts)[0]!;
  return { s, id };
};

describe('pot knob (REQ-CMP-015)', () => {
  it('REQ-CMP-015: the knob turns the position input; parts without a knob have none', () => {
    const pot = testCatalog.def('potentiometer');
    const ldr = testCatalog.def('ldr');
    if (!pot.ok || !ldr.ok) throw new Error('catalog');
    expect(knobInputOf(pot.value)?.key).toBe('position');
    expect(knobInputOf(ldr.value)).toBeNull();
  });

  it('REQ-CMP-015: 200 px of travel is the full turn; values snap and clamp', () => {
    const pot = testCatalog.def('potentiometer');
    if (!pot.ok) throw new Error('catalog');
    const d = knobInputOf(pot.value)!;
    expect(KNOB_TRAVEL_PX).toBe(200);
    expect(knobValue(d, 50, 0)).toBe(50);
    expect(knobValue(d, 50, 50)).toBe(75);
    expect(knobValue(d, 50, -21)).toBe(40); // 39.5 rounds to the nearest step
    expect(knobValue(d, 50, 500)).toBe(100);
    expect(knobValue(d, 50, -500)).toBe(0);
  });

  it('REQ-CMP-015: arrow keys turn a selected pot one step, not undoable, and do not pan', () => {
    const { s, id } = place('pot-10k', 'e20');
    s.editor.select({ kind: 'part', id });
    expect(selectedKnob(s)?.partId).toBe(id);
    expect(handleEditKey(key('ArrowUp'), s)).toBe(true);
    expect(s.sim.inputOf(id, 'position')).toBe(51);
    expect(handleEditKey(key('ArrowRight'), s)).toBe(true);
    expect(handleEditKey(key('ArrowLeft'), s)).toBe(true);
    expect(handleEditKey(key('ArrowDown'), s)).toBe(true);
    expect(handleEditKey(key('ArrowDown'), s)).toBe(true);
    expect(s.sim.inputOf(id, 'position')).toBe(49);
    // Not an edit: one undo takes away the placing itself.
    s.editor.undo();
    expect(s.editor.doc.value.parts).toEqual({});
  });

  it('REQ-CMP-015: arrows do nothing special with no pot selected or while typing', () => {
    const { s, id } = place('pot-10k', 'e20');
    s.editor.select(null);
    expect(selectedKnob(s)).toBeNull();
    expect(handleEditKey(key('ArrowUp'), s)).toBe(false);
    s.editor.select({ kind: 'part', id });
    expect(handleEditKey(key('ArrowUp', { targetTag: 'INPUT' }), s)).toBe(false);
    expect(handleEditKey(key('ArrowUp', { shiftKey: true }), s)).toBe(true);
    expect(s.sim.inputOf(id, 'position')).toBe(51);
    const other = place('led-red', 'c40');
    other.s.editor.select({ kind: 'part', id: other.id });
    expect(handleEditKey(key('ArrowUp'), other.s)).toBe(false);
  });
});
