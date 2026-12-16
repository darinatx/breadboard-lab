import { describe, expect, it } from 'vitest';
import { sampleLesson } from '../../tests/helpers/sampleLesson.ts';
import { testCatalog } from '../../tests/helpers/testCatalog.ts';
import { holePoint } from '../circuit/geometry.ts';
import { createEditor, LOCKED_NOTICE, type Allowance } from './editor.ts';

const at = (h: string) => holePoint(h) ?? { x: NaN, y: NaN };

function lessonEditor(allow: Allowance = { parts: [{ defId: 'led-red', max: 1 }], wire: false }) {
  const l = sampleLesson();
  const locked = new Set(l.start.locked);
  const e = createEditor(testCatalog, l.start.doc, {
    locked: () => locked,
    allowance: () => allow,
  });
  return e;
}

describe('editor in a lesson', () => {
  it('REQ-LES-010: locked parts and wires refuse every edit with a notice', () => {
    const e = lessonEditor();
    const before = e.doc.value;
    e.beginDrag({ kind: 'part', partId: 'R1' }, at('a10'));
    expect(e.drag.value).toBeNull();
    expect(e.notice.value?.text).toBe(LOCKED_NOTICE);
    expect(e.selection.value).toEqual({ kind: 'part', id: 'R1' });
    e.beginDrag({ kind: 'leg', partId: 'B1', pinId: '+' }, at('top+:1'));
    e.beginDrag({ kind: 'wire-end', wireId: 'W1', end: 'from' }, at('c14'));
    e.beginDrag({ kind: 'wire-middle', wireId: 'W1' }, at('c14'));
    expect(e.drag.value).toBeNull();
    e.select({ kind: 'part', id: 'R1' });
    e.deleteSelected();
    e.rotateSelected();
    e.setVariant('R1', 'resistor-1000');
    e.select({ kind: 'part', id: 'B1' });
    e.flipSelected();
    e.setWireColor('W1', 'red');
    e.removeBend('W1', 0);
    e.select({ kind: 'wire', id: 'W1' });
    e.deleteSelected();
    expect(e.doc.value).toBe(before);
    expect(e.undoable.value).toBe(false);
  });

  it('REQ-LES-010: only the lesson parts can be added, up to their counts', () => {
    const e = lessonEditor();
    expect(e.left('led-red')).toBe(1);
    expect(e.left('resistor-470')).toBe(0);
    e.startPlacing('resistor-470');
    expect(e.tool.value.kind).toBe('select');
    expect(e.notice.value?.text).toBe("That part isn't in this lesson");
    e.startPlacing('led-red');
    e.placeAt(at('b10'));
    expect(e.placeAt(at('b12'))).toBe(true);
    expect(e.left('led-red')).toBe(0);
    e.startPlacing('led-red');
    expect(e.tool.value.kind).toBe('select');
    expect(e.notice.value?.text).toBe('No more of those in this lesson');
    e.beginDrag({ kind: 'new-part', defId: 'led-red' }, at('b20'));
    expect(e.drag.value).toBeNull();
    // The player's own part is free to change.
    const id = Object.keys(e.doc.value.parts).find((k) => !['B1', 'R1'].includes(k))!;
    e.select({ kind: 'part', id });
    e.flipSelected();
    expect(e.doc.value.parts[id]?.pinHoles).toEqual({ anode: 'b12', cathode: 'b10' });
  });

  it('REQ-LES-010: a value change must stay within the bin', () => {
    const e = lessonEditor({
      parts: [
        { defId: 'resistor-470', max: 1 },
        { defId: 'resistor-1000', max: 1 },
      ],
      wire: true,
    });
    e.startPlacing('resistor-470');
    e.placeAt(at('a30'));
    e.placeAt(at('a30'));
    const id = Object.keys(e.doc.value.parts).find((k) => !['B1', 'R1'].includes(k))!;
    e.setVariant(id, 'resistor-2200');
    expect(e.doc.value.parts[id]?.defId).toBe('resistor-470');
    e.setVariant(id, 'resistor-1000');
    expect(e.doc.value.parts[id]?.defId).toBe('resistor-1000');
  });

  it('REQ-LES-010: wires only when the lesson offers them; undo stops at the start circuit', () => {
    const e = lessonEditor();
    e.toggleWireMode();
    expect(e.tool.value.kind).toBe('select');
    e.beginDrag({ kind: 'new-wire', from: 'a40' }, at('a40'));
    expect(e.drag.value).toBeNull();
    const start = e.doc.value;
    e.startPlacing('led-red');
    e.placeAt(at('b10'));
    e.placeAt(at('b12'));
    e.undo();
    e.undo();
    expect(e.doc.value).toBe(start);
  });

  it('REQ-LES-010: without a lesson nothing is locked or limited', () => {
    const e = createEditor(testCatalog);
    expect(e.left('resistor-470')).toBeNull();
    expect(e.isLocked('B1')).toBe(false);
    expect(e.wiresAllowed()).toBe(true);
  });
});
