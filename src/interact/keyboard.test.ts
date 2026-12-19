import { describe, expect, it } from 'vitest';
import { testCatalog } from '../../tests/helpers/testCatalog.ts';
import { holePoint } from '../circuit/geometry.ts';
import { createAppStore } from '../store/appStore.ts';
import { isLatched } from './actuate.ts';
import { handleEditKey, handleEditKeyUp, releaseHeld, type KeyLike } from './keyboard.ts';

const key = (k: string, extra: Partial<KeyLike> = {}): KeyLike => ({
  key: k,
  ctrlKey: false,
  metaKey: false,
  shiftKey: false,
  altKey: false,
  targetTag: 'BODY',
  targetEditable: false,
  boardFocused: false,
  ...extra,
});

describe('keyboard shortcuts', () => {
  it('REQ-INT-017: R, F, Delete, W, M, Escape, undo, redo and Space do their jobs', () => {
    const s = createAppStore(null, { catalog: testCatalog });
    s.editor.startPlacing('led-red');
    s.editor.placeAt(holePoint('c40') ?? { x: 0, y: 0 });
    s.editor.placeAt(holePoint('c40') ?? { x: 0, y: 0 });
    expect(handleEditKey(key('f'), s)).toBe(true);
    expect(Object.values(s.editor.doc.value.parts)[0]?.pinHoles).toEqual({
      anode: 'c41',
      cathode: 'c40',
    });
    handleEditKey(key('Delete'), s);
    s.editor.startPlacing('slide-switch-spdt');
    s.editor.placeAt(holePoint('j10') ?? { x: 0, y: 0 });
    expect(handleEditKey(key('r'), s)).toBe(true);
    expect(Object.values(s.editor.doc.value.parts)[0]?.rotation).toBe(90);
    handleEditKey(key('Delete'), s);
    expect(s.editor.doc.value.parts).toEqual({});
    handleEditKey(key('z', { metaKey: true }), s);
    expect(Object.keys(s.editor.doc.value.parts)).toHaveLength(1);
    handleEditKey(key('Z', { ctrlKey: true, shiftKey: true }), s);
    expect(s.editor.doc.value.parts).toEqual({});
    handleEditKey(key('z', { ctrlKey: true }), s);
    handleEditKey(key('y', { ctrlKey: true }), s);
    expect(s.editor.doc.value.parts).toEqual({});
    handleEditKey(key('w'), s);
    expect(s.editor.tool.value.kind).toBe('wiring');
    handleEditKey(key('Escape'), s);
    expect(s.editor.tool.value.kind).toBe('select');
    handleEditKey(key('m'), s);
    expect(s.editor.meter.value.mode).toBe('V');
    expect(handleEditKey(key(' '), s)).toBe(false);
    handleEditKey(key(' ', { boardFocused: true }), s);
    expect(s.sim.running.value).toBe(true);
  });

  it('REQ-INT-017: shortcuts do not fire while typing in a text field', () => {
    const s = createAppStore(null, { catalog: testCatalog });
    expect(handleEditKey(key('w', { targetTag: 'INPUT' }), s)).toBe(false);
    expect(handleEditKey(key('z', { ctrlKey: true, targetTag: 'INPUT' }), s)).toBe(false);
    expect(s.editor.tool.value.kind).toBe('select');
  });

  it('REQ-INT-004, REQ-INT-017: Enter places a two-leg part in its usual layout', () => {
    const s = createAppStore(null, { catalog: testCatalog });
    expect(handleEditKey(key('Enter'), s)).toBe(false);
    s.editor.startPlacing('led-red');
    s.editor.placeAt(holePoint('d20') ?? { x: 0, y: 0 });
    expect(handleEditKey(key('Enter'), s)).toBe(true);
    expect(Object.values(s.editor.doc.value.parts)[0]?.pinHoles).toEqual({
      anode: 'd20',
      cathode: 'd21',
    });
  });

  it('REQ-INS-004, REQ-INT-017: holding P holds the selected pushbutton until P is released', () => {
    const s = createAppStore(null, { catalog: testCatalog });
    expect(handleEditKey(key('p'), s)).toBe(false); // nothing selected
    s.editor.startPlacing('pushbutton-tactile');
    s.editor.placeAt(holePoint('e30') ?? { x: 0, y: 0 });
    const id = Object.keys(s.editor.doc.value.parts)[0] ?? '';
    s.editor.select({ kind: 'part', id });
    expect(handleEditKey(key('p'), s)).toBe(true);
    expect(s.sim.inputOf(id, 'pressed')).toBe(true);
    handleEditKey(key('p', { repeat: true }), s);
    expect(s.sim.inputOf(id, 'pressed')).toBe(true);
    expect(handleEditKeyUp(key('p'), s)).toBe(true);
    expect(s.sim.inputOf(id, 'pressed')).toBe(false);
    // Losing focus while held releases it too.
    handleEditKey(key('P', { shiftKey: true }), s);
    expect(s.sim.inputOf(id, 'pressed')).toBe(true);
    releaseHeld(s);
    expect(s.sim.inputOf(id, 'pressed')).toBe(false);
    // Pressing is not an undoable edit.
    expect(s.editor.undoable.value).toBe(true);
    s.editor.undo();
    expect(s.editor.doc.value.parts).toEqual({});
  });

  it('REQ-INS-004, REQ-INT-017: P twice quickly latches the selected pushbutton; P again lets go', () => {
    const s = createAppStore(null, { catalog: testCatalog });
    s.editor.startPlacing('pushbutton-tactile');
    s.editor.placeAt(holePoint('e30') ?? { x: 0, y: 0 });
    const id = Object.keys(s.editor.doc.value.parts)[0] ?? '';
    s.editor.select({ kind: 'part', id });
    handleEditKey(key('p', { t: 0 }), s);
    handleEditKeyUp(key('p', { t: 80 }), s);
    expect(s.sim.inputOf(id, 'pressed')).toBe(false);
    handleEditKey(key('p', { t: 200 }), s);
    handleEditKeyUp(key('p', { t: 280 }), s);
    expect(s.sim.inputOf(id, 'pressed')).toBe(true);
    expect(isLatched(s, id)).toBe(true);
    releaseHeld(s); // losing focus keeps a latched button down
    expect(s.sim.inputOf(id, 'pressed')).toBe(true);
    handleEditKey(key('p', { t: 1000 }), s);
    handleEditKeyUp(key('p', { t: 1080 }), s);
    expect(s.sim.inputOf(id, 'pressed')).toBe(false);
    expect(isLatched(s, id)).toBe(false);
  });

  it('REQ-INS-004, REQ-INT-017: P flips the selected slide switch once per press', () => {
    const s = createAppStore(null, { catalog: testCatalog });
    s.editor.startPlacing('slide-switch-spdt');
    s.editor.placeAt(holePoint('j10') ?? { x: 0, y: 0 });
    const id = Object.keys(s.editor.doc.value.parts)[0] ?? '';
    s.editor.select({ kind: 'part', id });
    expect(s.sim.inputOf(id, 'position')).toBe('a');
    handleEditKey(key('p'), s);
    expect(s.sim.inputOf(id, 'position')).toBe('b');
    handleEditKey(key('p', { repeat: true }), s);
    expect(s.sim.inputOf(id, 'position')).toBe('b');
    handleEditKeyUp(key('p'), s);
    handleEditKey(key('p'), s);
    expect(s.sim.inputOf(id, 'position')).toBe('a');
  });

  it('REQ-INT-017: P does nothing for a part without inputs, or while typing', () => {
    const s = createAppStore(null, { catalog: testCatalog });
    s.editor.startPlacing('slide-switch-spdt');
    s.editor.placeAt(holePoint('j10') ?? { x: 0, y: 0 });
    const id = Object.keys(s.editor.doc.value.parts)[0] ?? '';
    s.editor.select({ kind: 'part', id });
    expect(handleEditKey(key('p', { targetTag: 'INPUT' }), s)).toBe(false);
    expect(s.sim.inputOf(id, 'position')).toBe('a');
    s.editor.startPlacing('resistor-470');
    s.editor.placeAt(holePoint('c40') ?? { x: 0, y: 0 });
    s.editor.placeAt(holePoint('c40') ?? { x: 0, y: 0 });
    const r = Object.keys(s.editor.doc.value.parts).find((k) => k !== id) ?? '';
    s.editor.select({ kind: 'part', id: r });
    expect(handleEditKey(key('p'), s)).toBe(false);
  });
});

describe('Tidy key (Phase 5b)', () => {
  it('REQ-LAY-008: T tidies the wires around part bodies', () => {
    const s = createAppStore(null, { catalog: testCatalog });
    const e = s.editor;
    // A straight wire drawn before the resistor was placed across it.
    e.resetDocument({
      schemaVersion: 1,
      board: { splitRails: false },
      parts: {
        R1: {
          id: 'R1',
          defId: 'resistor-470',
          label: 'R1',
          rotation: 0,
          pinHoles: { '1': 'c14', '2': 'c18' },
        },
      },
      wires: { w1: { id: 'w1', from: 'c12', to: 'c20', color: 'green', bendPoints: [] } },
    });
    expect(handleEditKey(key('t'), s)).toBe(true);
    expect(e.doc.value.wires.w1?.routed).toBe(true);
    expect(e.doc.value.wires.w1?.bendPoints.length).toBeGreaterThan(0);
  });
});

describe('Run group keys (Phase 7a)', () => {
  it('REQ-INS-019: Space runs, then pauses and resumes; Stop stays on its button', () => {
    const s = createAppStore(null, { catalog: testCatalog });
    const space = key(' ', { boardFocused: true });
    expect(handleEditKey(space, s)).toBe(true);
    expect(s.sim.running.value).toBe(true);
    expect(s.sim.paused.value).toBe(false);
    expect(handleEditKey(space, s)).toBe(true);
    expect(s.sim.running.value).toBe(true);
    expect(s.sim.paused.value).toBe(true);
    expect(handleEditKey(space, s)).toBe(true);
    expect(s.sim.running.value).toBe(true);
    expect(s.sim.paused.value).toBe(false);
    // Space on a focused button is that button's click, not ours.
    expect(handleEditKey(key(' '), s)).toBe(false);
    expect(s.sim.paused.value).toBe(false);
  });

  it('REQ-INS-019: "." steps by the chosen step size only while paused', () => {
    const s = createAppStore(null, { catalog: testCatalog });
    const steps: number[] = [];
    const step = s.sim.step;
    s.sim.step = () => {
      steps.push(s.sim.stepSize.value);
      step();
    };
    expect(handleEditKey(key('.'), s)).toBe(false);
    s.sim.setRunning(true);
    expect(handleEditKey(key('.'), s)).toBe(false);
    s.sim.pause();
    s.sim.setStepSize(0.1);
    expect(handleEditKey(key('.'), s)).toBe(true);
    expect(steps).toEqual([0.1]);
    // Not while typing a number.
    expect(handleEditKey(key('.', { targetTag: 'INPUT' }), s)).toBe(false);
    expect(steps).toEqual([0.1]);
  });
});
