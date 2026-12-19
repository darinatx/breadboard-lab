import { describe, expect, it } from 'vitest';
import { testCatalog } from '../../tests/helpers/testCatalog.ts';
import { holePoint } from '../circuit/geometry.ts';
import { circuit } from '../circuit/builder.ts';
import { bodyRectsOf } from '../render/layout.ts';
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
    e.beginDrag({ kind: 'probe', probe: 'red' }, { x: 0, y: 0 });
    e.updateDrag(at('c10'));
    e.endDrag();
    expect(e.meter.value.red).toBe('c10');
    e.beginDrag({ kind: 'probe', probe: 'red' }, at('c10'));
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

describe('routing (Phase 5b §5)', () => {
  const body = { x: 14.5, y: 11.5, w: 3, h: 1 }; // as if a part's body sat over c15–c17
  const routedEditor = () => createEditor(testCatalog, undefined, { bodyRects: () => [body] });

  it('REQ-LAY-007: a new wire is routed around bodies when it is drawn', () => {
    const e = routedEditor();
    e.toggleWireMode();
    e.wireTap(at('c12'));
    e.wireTap(at('c20'));
    const w = Object.values(e.doc.value.wires)[0];
    expect(w?.routed).toBe(true);
    expect(w?.bendPoints.length).toBeGreaterThan(0);
  });

  it('REQ-LAY-007: a wire from a hole beside a slanted resistor is routed', () => {
    // The demo layout: R1 leans from the + rail up to b30; the LED's return wire starts at a32.
    const start = circuit()
      .part('R1', 'resistor-470', { '1': 'bottom+:26', '2': 'b30' })
      .part('D1', 'led-red', { anode: 'c30', cathode: 'c32' })
      .build();
    const e = createEditor(testCatalog, start, {
      bodyRects: (d) => [...bodyRectsOf(d, testCatalog).values()].flat(),
    });
    e.toggleWireMode();
    e.wireTap(at('a32'));
    e.wireTap(at('bottom-:32'));
    expect(Object.values(e.doc.value.wires)[0]?.routed).toBe(true);
  });

  it('REQ-LAY-007: a straight jumper stays straight', () => {
    const e = routedEditor();
    e.toggleWireMode();
    e.wireTap(at('a12'));
    e.wireTap(at('a20'));
    expect(Object.values(e.doc.value.wires)[0]).toMatchObject({ bendPoints: [], routed: true });
  });

  it('REQ-LAY-007: when no route exists the wire is drawn straight, with a notice', () => {
    const e = createEditor(testCatalog, undefined, {
      bodyRects: () => [{ x: 9, y: 9, w: 2, h: 6 }], // walls in c10 from every side
    });
    e.toggleWireMode();
    e.wireTap(at('c10'));
    e.wireTap(at('c30'));
    const w = Object.values(e.doc.value.wires)[0];
    expect(w).toMatchObject({ from: 'c10', to: 'c30', bendPoints: [] });
    expect(w?.routed).toBeUndefined();
    expect(e.notice.value?.text).toBe('No tidy route; drawn straight.');
  });

  it('REQ-LAY-008: Tidy routes every wire in one undo step', () => {
    const e = createEditor(testCatalog);
    e.toggleWireMode();
    e.wireTap(at('c12'));
    e.wireTap(at('c20'));
    e.wireTap(at('a5'));
    e.wireTap(at('e9'));
    const before = e.doc.value;
    // Bodies appear only now, so the first wire needs a new route.
    const t = createEditor(testCatalog, before, { bodyRects: () => [body] });
    t.tidy();
    expect(Object.values(t.doc.value.wires).every((w) => w.routed)).toBe(true);
    expect(Object.values(t.doc.value.wires)[0]?.bendPoints.length).toBeGreaterThan(0);
    t.undo();
    expect(t.doc.value).toEqual(before);
  });

  it('REQ-LAY-008: Tidy leaves locked wires alone and changes nothing when already tidy', () => {
    const e = createEditor(testCatalog, undefined, { bodyRects: () => [body] });
    e.toggleWireMode();
    e.wireTap(at('c12'));
    e.wireTap(at('c20'));
    const tidy = e.doc.value;
    e.tidy();
    expect(e.doc.value).toBe(tidy);
    expect(e.undoable.value).toBe(true);
    e.undo();
    expect(Object.keys(e.doc.value.wires)).toHaveLength(0); // the tidy added no undo step

    const straight = createEditor(testCatalog, undefined).doc.value;
    const s = createEditor(testCatalog, straight);
    s.toggleWireMode();
    s.wireTap(at('c12'));
    s.wireTap(at('c20'));
    const id = Object.keys(s.doc.value.wires)[0] ?? '';
    const l = createEditor(testCatalog, s.doc.value, {
      bodyRects: () => [body],
      locked: () => new Set([id]),
    });
    l.tidy();
    expect(l.doc.value.wires[id]?.bendPoints).toEqual([]);
  });
});

describe('wire colors (Phase 5b)', () => {
  it('REQ-LAY-010: a plain wire takes the color last chosen; rail wires stay red and black', () => {
    const e = createEditor(testCatalog);
    e.toggleWireMode();
    e.wireTap(at('c10'));
    e.wireTap(at('c20'));
    const first = Object.keys(e.doc.value.wires)[0] ?? '';
    e.setWireColor(first, 'yellow');
    e.wireTap(at('a10'));
    e.wireTap(at('a20'));
    e.wireTap(at('top+:3'));
    e.wireTap(at('b3'));
    e.wireTap(at('top-:4'));
    e.wireTap(at('b4'));
    expect(Object.values(e.doc.value.wires).map((w) => w.color)).toEqual([
      'yellow',
      'yellow',
      'red',
      'black',
    ]);
  });
});

describe('body side (Phase 5b §5)', () => {
  const sideEditor = () =>
    createEditor(testCatalog, undefined, {
      // As the app does it: the side with more room, here always "down" (−1).
      bodySideFor: (_doc, defId) => (defId === 'led-red' ? -1 : undefined),
    });

  it('REQ-LAY-006: a placed LED takes the side with room, and its ghost shows that side', () => {
    const e = sideEditor();
    e.startPlacing('led-red');
    e.placeAt(at('d10'));
    e.hoverAt(at('d11'));
    expect(e.hoverGhost.value).toMatchObject({ kind: 'part', bodySide: -1 });
    e.placeAt(at('d11'));
    expect(Object.values(e.doc.value.parts)[0]?.bodySide).toBe(-1);
    e.undo();
    expect(e.doc.value.parts).toEqual({}); // placing and choosing the side are one step
  });
});
describe('bending the body (Phase 5b §5)', () => {
  // As the app does it: the dome is drawn 1.1 above the legs' midpoint unless it was bent.
  const bendEditor = (locked: string[] = []) =>
    createEditor(testCatalog, undefined, {
      domeAt: (part) => part.body ?? { x: 10.5, y: 9.9 },
      locked: () => new Set(locked),
    });
  const placed = (e: ReturnType<typeof createEditor>) => {
    e.startPlacing('led-red');
    e.placeAt(at('d10'));
    e.placeAt(at('d11'));
    return Object.keys(e.doc.value.parts)[0] ?? '';
  };

  it('REQ-LAY-006: dragging the bend handle moves only the dome, as one undo step', () => {
    const e = bendEditor();
    const id = placed(e);
    const holes = e.doc.value.parts[id]?.pinHoles;
    e.beginDrag({ kind: 'body', partId: id }, { x: 10.5, y: 8.5 });
    e.updateDrag({ x: 12.5, y: 8.5 });
    expect(e.drag.value?.ghost).toMatchObject({
      kind: 'part',
      partId: id,
      body: { x: 12.5, y: 9.9 },
    });
    e.endDrag();
    expect(e.doc.value.parts[id]?.body).toEqual({ x: 12.5, y: 9.9 });
    expect(e.doc.value.parts[id]?.pinHoles).toEqual(holes);
    e.undo();
    expect(e.doc.value.parts[id]?.body).toBeUndefined();
  });

  it("REQ-LAY-006: the dome is held within the legs' reach while dragging", () => {
    const e = bendEditor();
    const id = placed(e);
    e.beginDrag({ kind: 'body', partId: id }, { x: 10.5, y: 8.5 });
    e.updateDrag({ x: 30, y: 8.5 });
    e.endDrag();
    const b = e.doc.value.parts[id]?.body;
    expect(Math.hypot((b?.x ?? 0) - 10.5, (b?.y ?? 0) - 11)).toBeCloseTo(3, 1);
  });

  it("REQ-LAY-006: a lesson's locked LED can still have its dome bent", () => {
    const e = bendEditor();
    const id = placed(e);
    const l = createEditor(testCatalog, e.doc.value, {
      domeAt: (part) => part.body ?? { x: 10.5, y: 9.9 },
      locked: () => new Set([id]),
    });
    l.beginDrag({ kind: 'body', partId: id }, { x: 10.5, y: 8.5 });
    l.updateDrag({ x: 10.5, y: 15 });
    l.endDrag();
    expect(l.doc.value.parts[id]?.body).toBeDefined();
    expect(l.notice.value).toBeNull();
  });
});

describe('lesson wires (Phase 5b)', () => {
  it('REQ-LAY-011: loading keeps wires as given, routing only those marked route', () => {
    const body = { x: 14.5, y: 11.5, w: 3, h: 1 };
    const e = createEditor(testCatalog, undefined, { bodyRects: () => [body] });
    e.resetDocument({
      schemaVersion: 1,
      board: { splitRails: false },
      parts: {},
      wires: {
        w1: { id: 'w1', from: 'c12', to: 'c20', color: 'green', bendPoints: [], route: true },
        w2: { id: 'w2', from: 'b12', to: 'b20', color: 'blue', bendPoints: [{ x: 16, y: 9 }] },
      },
    });
    const { w1, w2 } = e.doc.value.wires;
    expect(w1?.routed).toBe(true);
    expect(w1?.route).toBeUndefined();
    expect(w1?.bendPoints.length).toBeGreaterThan(0);
    expect(w2?.bendPoints).toEqual([{ x: 16, y: 9 }]);
    expect(w2?.routed).toBeUndefined();
    expect(e.undoable.value).toBe(false);
  });
});
