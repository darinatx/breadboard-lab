import { describe, expect, it } from 'vitest';
import { testCatalog } from '../../tests/helpers/testCatalog.ts';
import { holePoint } from '../circuit/geometry.ts';
import { createEditor } from './editor.ts';

const at = (h: string) => holePoint(h) ?? { x: NaN, y: NaN };

describe('editor', () => {
  it('REQ-INT-004: placing shows a valid or invalid ghost and places on click', () => {
    const e = createEditor(testCatalog);
    e.startPlacing('resistor-470');
    e.hoverAt(at('a61'));
    expect(e.hoverGhost.value).toMatchObject({ kind: 'part', valid: false });
    e.hoverAt({ x: 10.3, y: 13.8 });
    expect(e.hoverGhost.value).toMatchObject({ kind: 'part', valid: true });
    // First tap sets the first leg; tapping it again places the default layout.
    expect(e.placeAt(at('a10'))).toBe(false);
    expect(e.tool.value).toMatchObject({ kind: 'placing', first: 'a10' });
    expect(e.placeAt(at('a10'))).toBe(true);
    const id = Object.keys(e.doc.value.parts)[0] ?? '';
    expect(e.doc.value.parts[id]?.pinHoles).toEqual({ '1': 'a10', '2': 'a14' });
    expect(e.selection.value).toEqual({ kind: 'part', id });
    expect(e.tool.value.kind).toBe('select');
  });

  it('REQ-INT-004: Escape leaves placing mode without changes', () => {
    const e = createEditor(testCatalog);
    e.startPlacing('led-red');
    e.cancel();
    expect(e.tool.value.kind).toBe('select');
    expect(e.doc.value.parts).toEqual({});
  });

  it('REQ-INT-004: two-leg parts are placed leg by leg, in any direction', () => {
    const e = createEditor(testCatalog);
    e.startPlacing('led-red');
    e.placeAt(at('d34'));
    // The ghost stretches from the first leg to the pointer.
    e.hoverAt(at('b34'));
    expect(e.hoverGhost.value).toMatchObject({
      kind: 'part',
      valid: true,
      points: { anode: at('d34'), cathode: at('b34') },
    });
    e.hoverAt(at('d40'));
    expect(e.hoverGhost.value).toMatchObject({ valid: false });
    expect(e.placeAt(at('d40'))).toBe(false);
    expect(e.notice.value?.text).toMatch(/at most 3/);
    expect(e.tool.value).toMatchObject({ first: 'd34' });
    expect(e.placeAt(at('b34'))).toBe(true);
    const led = Object.values(e.doc.value.parts)[0];
    expect(led?.pinHoles).toEqual({ anode: 'd34', cathode: 'b34' });
    expect(e.tool.value.kind).toBe('select');
  });

  it('REQ-INT-004: Escape after the first leg goes back a step; Enter places the default', () => {
    const e = createEditor(testCatalog);
    e.startPlacing('resistor-470');
    e.placeAt(at('c30'));
    e.cancel();
    expect(e.tool.value).toMatchObject({ kind: 'placing', first: null });
    expect(e.placeDefault()).toBe(false);
    e.placeAt(at('c30'));
    expect(e.placeDefault()).toBe(true);
    expect(Object.values(e.doc.value.parts)[0]?.pinHoles).toEqual({ '1': 'c30', '2': 'c34' });
  });

  it('REQ-INT-004: parts with more legs still place with one tap', () => {
    const e = createEditor(testCatalog);
    e.startPlacing('pushbutton-tactile');
    expect(e.placeAt(at('e20'))).toBe(true);
  });

  it('REQ-INT-004: dragging a two-leg part from the bin sets its first leg at the drop', () => {
    const e = createEditor(testCatalog);
    e.beginDrag({ kind: 'new-part', defId: 'led-red' }, at('c30'));
    e.updateDrag(at('c40'));
    expect(e.drag.value?.focus).toBe('c40');
    e.endDrag();
    expect(e.doc.value.parts).toEqual({});
    expect(e.tool.value).toMatchObject({ kind: 'placing', defId: 'led-red', first: 'c40' });
    expect(e.placeAt(at('c42'))).toBe(true);
    expect(Object.values(e.doc.value.parts)[0]?.pinHoles).toEqual({ anode: 'c40', cathode: 'c42' });
  });

  it('REQ-INT-004: dragging a part with more legs from the bin places it where it is dropped', () => {
    const e = createEditor(testCatalog);
    e.beginDrag({ kind: 'new-part', defId: 'pushbutton-tactile' }, at('e30'));
    e.updateDrag(at('e40'));
    e.endDrag();
    expect(Object.values(e.doc.value.parts)[0]?.pinHoles['1a']).toBe('e40');
  });

  it('REQ-INT-007: an invalid drop leaves the part where it was', () => {
    const e = createEditor(testCatalog);
    e.startPlacing('resistor-470');
    e.placeAt(at('a10'));
    e.placeAt(at('a10'));
    const id = Object.keys(e.doc.value.parts)[0] as string;
    e.beginDrag({ kind: 'part', partId: id }, at('a10'));
    e.updateDrag(at('a60'));
    expect(e.drag.value?.ghost).toMatchObject({ valid: false });
    e.endDrag();
    expect(e.doc.value.parts[id]?.pinHoles['1']).toBe('a10');
    expect(e.undoable.value).toBe(true); // only the placement
  });

  it('REQ-INT-007, REQ-LES-010: dragging a battery body moves only the body, even when locked', () => {
    const start = {
      schemaVersion: 1 as const,
      board: { splitRails: false },
      parts: {
        B1: {
          id: 'B1',
          defId: 'battery-9v',
          label: 'B1',
          rotation: 0 as const,
          pinHoles: { '+': 'bottom+:3', '-': 'bottom-:3' },
        },
      },
      wires: {},
    };
    const e = createEditor(testCatalog, start, { locked: () => new Set(['B1']) });
    // No stored body: the drag starts from where it's drawn, off the board.
    const from = { x: 5, y: 20 };
    e.beginDrag({ kind: 'part', partId: 'B1' }, from);
    e.updateDrag({ x: 12.4, y: 21.2 });
    expect(e.drag.value?.ghost).toMatchObject({ valid: true, body: { x: 12, y: 21 } });
    e.endDrag();
    const b1 = e.doc.value.parts['B1']!;
    expect(b1.body).toEqual({ x: 12, y: 21 });
    expect(b1.pinHoles).toEqual({ '+': 'bottom+:3', '-': 'bottom-:3' });
    // It can't be dragged out of reach: at most 5 units past the board's edge.
    e.beginDrag({ kind: 'part', partId: 'B1' }, { x: 12, y: 21 });
    e.updateDrag({ x: 12, y: 60 });
    e.endDrag();
    expect(e.doc.value.parts['B1']!.body).toEqual({ x: 12, y: 23 });
  });

  it('REQ-INT-009: R while placing rotates the ghost; a blocked rotation gives a notice', () => {
    const e = createEditor(testCatalog);
    e.startPlacing('pushbutton-tactile');
    e.rotateSelected();
    expect(e.tool.value).toMatchObject({ kind: 'placing', rotation: 90 });
    e.cancel();
    e.startPlacing('slide-switch-spdt');
    e.placeAt(at('a10'));
    const before = e.doc.value;
    e.rotateSelected();
    expect(e.doc.value).toBe(before);
    expect(e.notice.value?.text).toMatch(/Can't rotate/);
  });

  it('REQ-INT-012: wire by two taps, and by dragging from a free hole', () => {
    const e = createEditor(testCatalog);
    e.toggleWireMode();
    e.wireTap(at('c10'));
    expect(e.tool.value).toEqual({ kind: 'wiring', from: 'c10' });
    e.wireTap(at('c20'));
    expect(Object.values(e.doc.value.wires)).toMatchObject([
      { from: 'c10', to: 'c20', color: 'green' },
    ]);
    expect(e.tool.value).toEqual({ kind: 'wiring', from: null });
    e.beginDrag({ kind: 'new-wire', from: 'top+:4' }, at('top+:4'));
    e.updateDrag(at('d30'));
    e.endDrag();
    expect(Object.values(e.doc.value.wires)[1]).toMatchObject({
      from: 'top+:4',
      to: 'd30',
      color: 'red',
    });
  });

  it('REQ-INT-014: dragging the middle of a wire adds a bend; dragging an end moves it', () => {
    const e = createEditor(testCatalog);
    e.toggleWireMode();
    e.wireTap(at('c10'));
    e.wireTap(at('c20'));
    const id = Object.keys(e.doc.value.wires)[0] as string;
    e.beginDrag({ kind: 'wire-middle', wireId: id }, { x: 15, y: 12 });
    e.updateDrag({ x: 15, y: 9 });
    e.endDrag();
    expect(e.doc.value.wires[id]?.bendPoints).toEqual([{ x: 15, y: 9 }]);
    e.beginDrag({ kind: 'wire-end', wireId: id, end: 'to' }, at('c20'));
    e.updateDrag(at('c25'));
    e.endDrag();
    expect(e.doc.value.wires[id]?.to).toBe('c25');
    e.removeBend(id, 0);
    expect(e.doc.value.wires[id]?.bendPoints).toEqual([]);
  });

  it('REQ-INS-005: dragging a probe onto a hole sets it; dropping off the board returns it', () => {
    const e = createEditor(testCatalog);
    e.beginDrag({ kind: 'probe', color: 'red' }, { x: 0, y: 0 });
    e.updateDrag(at('c10'));
    e.endDrag();
    expect(e.meter.value.red).toBe('c10');
    e.beginDrag({ kind: 'probe', color: 'red' }, at('c10'));
    e.updateDrag({ x: 30, y: 8.5 });
    e.endDrag();
    expect(e.meter.value.red).toBeNull();
    expect(e.undoable.value).toBe(false);
  });

  it('REQ-INT-010, REQ-INT-006: delete removes the selection; undo brings it back', () => {
    const e = createEditor(testCatalog);
    e.startPlacing('resistor-470');
    e.placeAt(at('a10'));
    e.placeAt(at('a10'));
    e.deleteSelected();
    expect(e.doc.value.parts).toEqual({});
    expect(e.selection.value).toBeNull();
    e.undo();
    expect(Object.keys(e.doc.value.parts)).toHaveLength(1);
  });

  it('REQ-INT-009, REQ-INT-020: two-leg parts flip instead of rotating; only polarized ones', () => {
    const e = createEditor(testCatalog);
    e.startPlacing('led-red');
    e.rotateSelected();
    expect(e.tool.value).toMatchObject({ rotation: 0 });
    e.placeAt(at('c30'));
    e.placeAt(at('c30'));
    const id = Object.keys(e.doc.value.parts)[0] ?? '';
    expect(e.partActions(id)).toEqual({ rotate: false, flip: true });
    const before = e.doc.value;
    e.rotateSelected();
    expect(e.doc.value).toBe(before);
    e.flipSelected();
    expect(e.doc.value.parts[id]?.pinHoles).toEqual({ anode: 'c31', cathode: 'c30' });
    e.undo();
    expect(e.doc.value.parts[id]?.pinHoles).toEqual({ anode: 'c30', cathode: 'c31' });
    e.startPlacing('resistor-470');
    e.placeAt(at('a40'));
    e.placeAt(at('a40'));
    const r = Object.keys(e.doc.value.parts).find((k) => k !== id) ?? '';
    expect(e.partActions(r)).toEqual({ rotate: false, flip: false });
  });
});
