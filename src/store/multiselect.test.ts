import { describe, expect, it } from 'vitest';
import { circuit } from '../circuit/builder.ts';
import { holePoint } from '../circuit/geometry.ts';
import { endRef } from '../circuit/selection.ts';
import { handleEditKey, type KeyLike } from '../interact/keyboard.ts';
import { catalog } from '../catalog/index.ts';
import { createAppStore } from './appStore.ts';
import { createEditor } from './editor.ts';

const at = (h: string) => holePoint(h) ?? { x: NaN, y: NaN };
const key = (k: string, mod = true): KeyLike => ({
  key: k,
  ctrlKey: mod,
  metaKey: false,
  shiftKey: false,
  altKey: false,
  targetTag: 'BODY',
  targetEditable: false,
  boardFocused: true,
});

/** R1 a10–a14, a slide switch at f20–f22 set to b, and wires c10→c20 and the + rail → e14. */
function setup() {
  const store = createAppStore(null);
  const doc = circuit()
    .part('p1', 'resistor-470', { '1': 'a10', '2': 'a14' })
    .part('p2', 'slide-switch-spdt', { a: 'f20', common: 'f21', b: 'f22' })
    .wire('c10', 'c20')
    .wire('top+:12', 'e14')
    .build();
  doc.parts['p1']!.label = 'R1';
  doc.parts['p2']!.label = 'SW1';
  store.editor.resetDocument(doc);
  store.sim.setInput('p2', 'position', 'b');
  return { store, e: store.editor };
}

describe('selecting several (REQ-INT-021)', () => {
  it('REQ-INT-021: toggling builds a group; one item left is a plain selection again', () => {
    const { e } = setup();
    e.select({ kind: 'part', id: 'p1' });
    e.toggleSelected({ kind: 'wire', id: 'W1' });
    expect(e.selection.value).toBeNull();
    expect([...(e.group.value?.parts ?? [])]).toEqual(['p1']);
    expect([...(e.group.value?.wires ?? [])]).toEqual(['W1']);
    e.toggleSelected({ kind: 'part', id: 'p1' });
    expect(e.group.value).toBeNull();
    expect(e.selection.value).toEqual({ kind: 'wire', id: 'W1' });
  });

  it('REQ-INT-021: a plain pick replaces the group; Escape and Ctrl+A clear and select all', () => {
    const { store, e } = setup();
    expect(handleEditKey(key('a'), store)).toBe(true);
    expect(e.group.value?.parts.size).toBe(2);
    expect(e.group.value?.wires.size).toBe(2);
    e.select({ kind: 'part', id: 'p2' });
    expect(e.group.value).toBeNull();
    e.selectAll();
    handleEditKey(key('Escape', false), store);
    expect(e.group.value).toBeNull();
    expect(e.selection.value).toBeNull();
  });

  it('REQ-INT-021: an area drag selects through the editor, adding to the set', () => {
    const { e } = setup();
    e.select({ kind: 'part', id: 'p2' });
    const a = at('a10');
    const b = at('e14');
    e.beginDrag({ kind: 'area', shape: 'box', add: true }, { x: a.x - 0.4, y: a.y + 0.4 });
    e.updateDrag({ x: b.x + 0.4, y: b.y - 0.4 });
    expect(e.drag.value?.ghost?.kind).toBe('area');
    e.endDrag();
    const g = e.group.value;
    expect([...(g?.parts ?? [])].sort()).toEqual(['p1', 'p2']);
    expect([...(g?.ends ?? [])].sort()).toEqual([endRef('W1', 'from'), endRef('W2', 'to')].sort());
  });

  it('REQ-INT-021: selecting is not an undoable edit', () => {
    const { e } = setup();
    e.selectAll();
    e.clearSelection();
    expect(e.undoable.value).toBe(false);
  });
});

describe('acting on the selection (REQ-INT-022)', () => {
  it('REQ-INT-022: dragging a selected part moves the group as one undoable edit', () => {
    const { e } = setup();
    e.select({ kind: 'part', id: 'p1' });
    e.toggleSelected({ kind: 'wire', id: 'W1' });
    e.beginDrag({ kind: 'part', partId: 'p1' }, at('a10'));
    e.updateDrag(at('a12'));
    expect(e.drag.value?.ghost).toMatchObject({ kind: 'items', valid: true });
    e.endDrag();
    const d = e.doc.value;
    expect(d.parts['p1']!.pinHoles).toEqual({ '1': 'a12', '2': 'a16' });
    expect([d.wires['W1']!.from, d.wires['W1']!.to]).toEqual(['c12', 'c22']);
    e.undo();
    expect(e.doc.value.parts['p1']!.pinHoles).toEqual({ '1': 'a10', '2': 'a14' });
  });

  it('REQ-INT-022: a drop that does not fit changes nothing', () => {
    const { e } = setup();
    e.selectAll();
    e.beginDrag({ kind: 'part', partId: 'p1' }, at('a10'));
    e.updateDrag({ x: at('a10').x - 30, y: at('a10').y });
    expect(e.drag.value?.ghost).toMatchObject({ kind: 'items', valid: false });
    const before = e.doc.value;
    e.endDrag();
    expect(e.doc.value).toBe(before);
  });

  it('REQ-INT-022: Delete removes the group in one edit', () => {
    const { store, e } = setup();
    e.selectAll();
    expect(handleEditKey(key('Delete', false), store)).toBe(true);
    expect(Object.keys(e.doc.value.parts)).toEqual([]);
    expect(Object.keys(e.doc.value.wires)).toEqual([]);
    e.undo();
    expect(Object.keys(e.doc.value.parts)).toHaveLength(2);
  });
});

describe('copy and paste (REQ-INT-023)', () => {
  it('REQ-INT-023: Ctrl+C, Ctrl+V and a click place a copy with new labels and switch states', () => {
    const { store, e } = setup();
    e.select({ kind: 'part', id: 'p2' });
    expect(handleEditKey(key('c'), store)).toBe(true);
    handleEditKey(key('v'), store);
    expect(e.tool.value.kind).toBe('pasting');
    e.hoverAt(at('f41')); // the ghost is held by its middle
    expect(e.pasteGhost.value).toMatchObject({ kind: 'items', valid: true });
    expect(e.placePaste()).toBe(true);
    const added = Object.values(e.doc.value.parts).find((p) => p.id !== 'p1' && p.id !== 'p2');
    expect(added).toMatchObject({ defId: 'slide-switch-spdt', label: 'SW2' });
    expect(added?.pinHoles).toEqual({ a: 'f40', common: 'f41', b: 'f42' });
    expect(store.sim.inputs.value[added!.id]).toEqual({ position: 'b' });
    expect(e.selection.value).toEqual({ kind: 'part', id: added!.id });
    expect(e.tool.value.kind).toBe('select');
    e.undo();
    expect(Object.keys(e.doc.value.parts)).toHaveLength(2);
  });

  it('REQ-INT-023: a paste on used holes is refused; Escape cancels', () => {
    const { store, e } = setup();
    e.select({ kind: 'part', id: 'p1' });
    store.copy();
    store.startPaste(at('a12')); // R1's middle: right on top of R1
    expect(e.pasteGhost.value).toMatchObject({ valid: false });
    expect(e.placePaste()).toBe(false);
    handleEditKey(key('Escape', false), store);
    expect(e.tool.value.kind).toBe('select');
  });

  it('REQ-INT-023: cut is a copy plus one undoable delete; duplicate keeps the clipboard', () => {
    const { store, e } = setup();
    e.select({ kind: 'part', id: 'p1' });
    store.cut();
    expect(e.doc.value.parts['p1']).toBeUndefined();
    expect(e.clipboard.value?.parts.map((p) => p.id)).toEqual(['p1']);
    e.undo();
    e.select({ kind: 'wire', id: 'W1' });
    store.duplicate(at('c40'));
    expect(e.clipboard.value?.parts.map((p) => p.id)).toEqual(['p1']);
    e.nudgePaste(0, 0);
    expect(e.placePaste()).toBe(true);
    expect(Object.keys(e.doc.value.wires)).toHaveLength(3);
  });

  it('REQ-INT-023: the clipboard survives opening another circuit', () => {
    const { store, e } = setup();
    e.select({ kind: 'part', id: 'p1' });
    store.copy();
    store.circuits.newCircuit();
    expect(Object.keys(e.doc.value.parts)).toEqual([]);
    store.startPaste(at('a30'));
    expect(e.placePaste()).toBe(true);
    expect(Object.values(e.doc.value.parts).map((p) => p.label)).toEqual(['R1']);
  });

  it('REQ-INT-023: in a lesson, a paste beyond the bin allowance is refused with a message', () => {
    const allowance = { parts: [{ defId: 'resistor-470', max: 2 }], wire: false };
    const e = createEditor(catalog, undefined, { allowance: () => allowance });
    e.startPlacing('resistor-470');
    e.placeAt(at('a10'));
    e.placeAt(at('a14'));
    e.selectAll();
    e.copy();
    e.startPaste(at('a20'));
    expect(e.placePaste()).toBe(true);
    e.selectAll();
    e.copy();
    e.startPaste(at('a40'));
    expect(e.placePaste()).toBe(false);
    expect(e.notice.value?.text).toBe('Not enough parts left for that');
    expect(Object.keys(e.doc.value.parts)).toHaveLength(2);
  });
});
