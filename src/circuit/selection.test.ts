import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { catalog } from '../catalog/index.ts';
import { circuit } from './builder.ts';
import type { CircuitDocument } from './document.ts';
import { holePoint } from './geometry.ts';
import { occupancy } from './occupancy.ts';
import {
  copyItems,
  deleteItems,
  emptySet,
  endRef,
  itemsInArea,
  moveItems,
  pasteItems,
  replaceParts,
  setOf,
  toggled,
  type SelectionSet,
} from './selection.ts';

/** R1 a10–a14, R2 b20–b24, a wire c10→c20, and a wire from the + rail to e14. */
const board = (): CircuitDocument => {
  const d = circuit()
    .part('p1', 'resistor-470', { '1': 'a10', '2': 'a14' })
    .part('p2', 'resistor-220', { '1': 'b20', '2': 'b24' })
    .wire('c10', 'c20')
    .wire('top+:12', 'e14')
    .build();
  d.parts['p1']!.label = 'R1';
  d.parts['p2']!.label = 'R2';
  d.wires['W2']!.routed = true;
  d.wires['W2']!.bendPoints = [{ x: 5, y: 5 }];
  return d;
};
const p = (h: string) => holePoint(h)!;
const box = (a: string, b: string) => {
  const A = p(a);
  const B = p(b);
  const x0 = Math.min(A.x, B.x) - 0.4;
  const x1 = Math.max(A.x, B.x) + 0.4;
  const y0 = Math.min(A.y, B.y) - 0.4;
  const y1 = Math.max(A.y, B.y) + 0.4;
  return [
    { x: x0, y: y0 },
    { x: x1, y: y0 },
    { x: x1, y: y1 },
    { x: x0, y: y1 },
  ];
};

describe('selection set (Phase 6 design §5.5)', () => {
  it('REQ-INT-021: toggling adds and removes parts and wires', () => {
    let s = toggled(emptySet(), { kind: 'part', id: 'p1' });
    s = toggled(s, { kind: 'wire', id: 'W1' });
    expect([...s.parts, ...s.wires]).toEqual(['p1', 'W1']);
    s = toggled(s, { kind: 'part', id: 'p1' });
    expect([...s.parts]).toEqual([]);
  });

  it('REQ-INT-021: an area takes parts with a leg inside, wires whole with both ends, one end otherwise', () => {
    const d = board();
    const s = itemsInArea(d, box('a10', 'e14'), new Map());
    expect([...s.parts]).toEqual(['p1']);
    expect([...s.wires]).toEqual([]);
    expect([...s.ends].sort()).toEqual([endRef('W1', 'from'), endRef('W2', 'to')].sort());
    const all = itemsInArea(d, box('a10', 'e24'), new Map());
    expect([...all.parts]).toEqual(['p1', 'p2']);
    expect([...all.wires]).toEqual(['W1']);
  });

  it('REQ-INT-021: an area that only touches a body selects its part', () => {
    const d = board();
    const bodies = new Map([
      ['p2', [{ x: p('b21').x - 0.2, y: p('b21').y - 1.2, w: 0.4, h: 1.4 }]],
    ]);
    const area = box('c21', 'c22').map((q) => ({ ...q, x: q.x - 1 }));
    expect([...itemsInArea(d, area, bodies).parts]).toEqual(['p2']);
  });
});

describe('group move and delete (Phase 6 design §5.6)', () => {
  it('REQ-INT-022: moving the set shifts legs, whole wires and their bends together', () => {
    const d = board();
    const s: SelectionSet = {
      ...setOf([
        { kind: 'part', id: 'p1' },
        { kind: 'wire', id: 'W1' },
      ]),
      ends: new Set(),
    };
    const r = moveItems(d, s, 2, 0);
    if (!r.ok) throw new Error(r.error.detail);
    const moved = r.value;
    expect(p('a12').x - p('a10').x).toBe(2);
    expect(moved.parts['p1']!.pinHoles).toEqual({ '1': 'a12', '2': 'a16' });
    expect([moved.wires['W1']!.from, moved.wires['W1']!.to]).toEqual(['c12', 'c22']);
    expect(moved.parts['p2']).toEqual(d.parts['p2']);
  });

  it('REQ-INT-022: a wire with one selected end stretches; a routed one is re-routed', () => {
    const d = board();
    const s: SelectionSet = {
      parts: new Set(['p1']),
      wires: new Set(),
      ends: new Set([endRef('W2', 'to')]),
    };
    const r = moveItems(d, s, 1, 0, () => [{ x: 9, y: 9 }]);
    if (!r.ok) throw new Error(r.error.detail);
    expect(r.value.wires['W2']).toMatchObject({
      from: 'top+:12',
      to: 'e15',
      bendPoints: [{ x: 9, y: 9 }],
      routed: true,
    });
  });

  it('REQ-INT-022: a move onto a used hole or off the board changes nothing', () => {
    const d = board();
    const s = setOf([{ kind: 'part', id: 'p1' }]);
    const onto = moveItems(d, s, p('b20').x - p('a10').x, p('b20').y - p('a10').y);
    expect(onto.ok).toBe(false);
    expect(moveItems(d, s, -20, 0).ok).toBe(false);
  });

  it('REQ-INT-022: delete removes parts and whole wires, but not wires with one end selected', () => {
    const d = board();
    const out = deleteItems(d, {
      parts: new Set(['p1']),
      wires: new Set(['W1']),
      ends: new Set([endRef('W2', 'to')]),
    });
    expect(Object.keys(out.parts)).toEqual(['p2']);
    expect(Object.keys(out.wires)).toEqual(['W2']);
  });

  it('REQ-INT-022: a group move never leaves two ends in one hole (property)', () => {
    const d = board();
    fc.assert(
      fc.property(
        fc.subarray(['p1', 'p2']),
        fc.subarray(['W1', 'W2']),
        fc.integer({ min: -8, max: 8 }),
        fc.integer({ min: -8, max: 8 }),
        (parts, wires, dx, dy) => {
          const r = moveItems(
            d,
            { parts: new Set(parts), wires: new Set(wires), ends: new Set() },
            dx,
            dy,
          );
          if (!r.ok) return;
          const ends = [
            ...Object.values(r.value.parts).flatMap((x) => Object.values(x.pinHoles)),
            ...Object.values(r.value.wires).flatMap((w) => [w.from, w.to]),
          ].filter((h) => h !== null);
          expect(new Set(ends).size).toBe(ends.length);
          expect(occupancy(r.value).size).toBe(ends.length);
        },
      ),
    );
  });
});

describe('copy and paste (Phase 6 design §5.7)', () => {
  it('REQ-INT-023: paste gives new ids and labels and keeps values, bends and switch states', () => {
    const d = board();
    const f = copyItems(
      d,
      { parts: new Set(['p1']), wires: new Set(['W1']), ends: new Set([endRef('W2', 'from')]) },
      {
        p1: { x: true },
      },
    );
    expect(f?.wires.map((w) => w.id)).toEqual(['W1']);
    const r = pasteItems(d, catalog, f!, 30, 0);
    if (!r.ok) throw new Error(r.error.detail);
    const { doc, partIds, wireIds } = r.value;
    const newId = partIds['p1']!;
    expect(newId).toBe('p3');
    expect(doc.parts[newId]).toMatchObject({
      defId: 'resistor-470',
      label: 'R3',
      pinHoles: { '1': 'a40', '2': 'a44' },
    });
    expect(doc.wires[wireIds[0]!]).toMatchObject({ from: 'c40', to: 'c50' });
    expect(Object.keys(doc.parts)).toHaveLength(3);
  });

  it('REQ-INT-023: paste refuses used holes and skips damaged ids', () => {
    const d = board();
    const f = copyItems(d, setOf([{ kind: 'part', id: 'p1' }]))!;
    expect(pasteItems(d, catalog, f, 0, 0).ok).toBe(false);
    const r = pasteItems(d, catalog, f, 40, 0, ['p3']);
    expect(r.ok && r.value.partIds['p1']).toBe('p4');
  });

  it('REQ-INT-023: nothing to copy gives null', () => {
    expect(copyItems(board(), emptySet())).toBeNull();
  });
});

describe('repair all (Phase 6 design §5.8)', () => {
  it('REQ-SBX-003: every listed part gets a new id in one document, keeping holes and values', () => {
    const d = board();
    const { doc, replaced } = replaceParts(d, ['p1', 'p2']);
    expect(Object.keys(replaced)).toEqual(['p1', 'p2']);
    const ids = Object.values(replaced);
    expect(new Set([...ids, 'p1', 'p2']).size).toBe(4);
    for (const [old, id] of Object.entries(replaced)) {
      expect(doc.parts[id]).toEqual({ ...d.parts[old], id });
      expect(doc.parts[old]).toBeUndefined();
    }
  });
});
