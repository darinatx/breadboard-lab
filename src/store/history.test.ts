import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { testCatalog } from '../../tests/helpers/testCatalog.ts';
import { holePoint } from '../circuit/geometry.ts';
import { createEditor } from './editor.ts';
import { commit, createHistory, HISTORY_LIMIT, redo, undo } from './history.ts';

const HOLES = [
  'a5',
  'a10',
  'b10',
  'c12',
  'e20',
  'f20',
  'top+:3',
  'top-:3',
  'a30',
  'c40',
  'j50',
  'e55',
];
const DEFS = [
  'resistor-470',
  'led-red',
  'battery-9v',
  'pushbutton-tactile',
  'slide-switch-spdt',
  'diode-1n4001',
];

const op = fc.oneof(
  fc.record({
    kind: fc.constant('place' as const),
    def: fc.constantFrom(...DEFS),
    hole: fc.constantFrom(...HOLES),
  }),
  fc.record({
    kind: fc.constant('wire' as const),
    a: fc.constantFrom(...HOLES),
    b: fc.constantFrom(...HOLES),
  }),
  fc.record({ kind: fc.constant('select-rotate' as const), n: fc.nat() }),
  fc.record({ kind: fc.constant('select-delete' as const), n: fc.nat() }),
  fc.record({
    kind: fc.constant('move' as const),
    n: fc.nat(),
    dx: fc.integer({ min: -3, max: 3 }),
    dy: fc.integer({ min: -2, max: 2 }),
  }),
  fc.record({ kind: fc.constant('color' as const), n: fc.nat() }),
  fc.record({ kind: fc.constant('variant' as const), n: fc.nat() }),
);

describe('undo history', () => {
  it('REQ-INT-015: undoing every edit restores the start; redoing restores the end (property)', () => {
    fc.assert(
      fc.property(fc.array(op, { maxLength: 30 }), (ops) => {
        const e = createEditor(testCatalog);
        const start = e.doc.value;
        let edits = 0;
        for (const o of ops) {
          const before = e.doc.value;
          const parts = Object.keys(before.parts);
          const wires = Object.keys(before.wires);
          const pick = <T>(xs: T[], n: number) => xs[n % Math.max(xs.length, 1)];
          switch (o.kind) {
            case 'place':
              e.startPlacing(o.def);
              e.placeAt(holePoint(o.hole) ?? { x: 0, y: 0 });
              e.placeAt(holePoint(o.hole) ?? { x: 0, y: 0 });
              e.cancel();
              break;
            case 'wire':
              e.toggleWireMode();
              e.wireTap(holePoint(o.a) ?? { x: 0, y: 0 });
              e.wireTap(holePoint(o.b) ?? { x: 0, y: 0 });
              e.toggleWireMode();
              break;
            case 'select-rotate': {
              const id = pick(parts, o.n);
              if (id) e.select({ kind: 'part', id });
              e.rotateSelected();
              break;
            }
            case 'select-delete': {
              const id = pick([...parts, ...wires], o.n);
              if (id) e.select({ kind: before.parts[id] ? 'part' : 'wire', id });
              e.deleteSelected();
              break;
            }
            case 'move': {
              const id = pick(parts, o.n);
              if (!id) break;
              e.beginDrag({ kind: 'part', partId: id }, { x: 10, y: 10 });
              e.updateDrag({ x: 10 + o.dx / 2, y: 10 + o.dy / 2 });
              e.updateDrag({ x: 10 + o.dx, y: 10 + o.dy });
              e.endDrag();
              break;
            }
            case 'color': {
              const id = pick(wires, o.n);
              if (id) e.setWireColor(id, 'purple');
              break;
            }
            case 'variant': {
              const id = pick(parts, o.n);
              const p = id ? before.parts[id] : undefined;
              if (p?.defId.startsWith('resistor')) e.setVariant(p.id, 'resistor-1000');
              break;
            }
          }
          if (e.doc.value !== before) edits++;
        }
        const end = e.doc.value;
        for (let i = 0; i < edits; i++) e.undo();
        expect(e.doc.value).toEqual(start);
        expect(e.undoable.value).toBe(false);
        for (let i = 0; i < edits; i++) e.redo();
        expect(e.doc.value).toEqual(end);
        expect(e.redoable.value).toBe(false);
      }),
      { seed: 3141, numRuns: 300 },
    );
  });

  it('REQ-INT-015: a drag is one edit however far it moves', () => {
    const e = createEditor(testCatalog);
    e.startPlacing('resistor-470');
    e.placeAt(holePoint('a10') ?? { x: 0, y: 0 });
    e.placeAt(holePoint('a10') ?? { x: 0, y: 0 });
    const id = Object.keys(e.doc.value.parts)[0] as string;
    e.beginDrag({ kind: 'part', partId: id }, { x: 10, y: 14 });
    for (let k = 1; k <= 20; k++) e.updateDrag({ x: 10 + k * 0.5, y: 14 });
    expect(Object.values(e.doc.value.parts)[0]?.pinHoles['1']).toBe('a10'); // preview only
    e.endDrag();
    expect(Object.values(e.doc.value.parts)[0]?.pinHoles['1']).toBe('a20');
    e.undo();
    expect(Object.values(e.doc.value.parts)[0]?.pinHoles['1']).toBe('a10');
  });

  it('REQ-INT-015: at least 200 edits can be undone; a new edit clears redo', () => {
    let h = createHistory(0);
    for (let i = 1; i <= 250; i++) h = commit(h, i);
    expect(h.past.length).toBe(HISTORY_LIMIT);
    for (let i = 0; i < 200; i++) h = undo(h);
    expect(h.present).toBe(50);
    h = commit(redo(h), 999);
    expect(h.future).toEqual([]);
    expect(commit(h, h.present)).toBe(h);
  });

  it('REQ-INT-015: selection, tools and meter settings are not history entries', () => {
    const e = createEditor(testCatalog);
    e.select({ kind: 'part', id: 'p1' });
    e.toggleWireMode();
    e.setMeterMode('V');
    e.setProbe('red', 'a1');
    e.openSheet('bin');
    expect(e.undoable.value).toBe(false);
  });
});
