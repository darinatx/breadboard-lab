import { describe, expect, it } from 'vitest';
import { circuit } from '../circuit/builder.ts';
import { holePoint } from '../circuit/geometry.ts';
import { emptySet, endRef, setOf } from '../circuit/selection.ts';
import type { Rect } from '../render/viewport.ts';
import { groupBoardBox, screenBox, toolbarPlace } from './selectionToolbar.ts';

const doc = circuit()
  .part('p1', 'resistor-470', { '1': 'a10', '2': 'a14' })
  .part('p2', 'resistor-470', { '1': 'a20', '2': 'a24' })
  .wire('c10', 'c30')
  .build();
const pt = (k: string) => holePoint(k as never)!;

describe('Selection toolbar placement (Phase 6 design rev. 2)', () => {
  it('REQ-INT-022: the box covers selected legs, bodies, whole wires with bends and single ends', () => {
    const body = { x: 11, y: 13.5, w: 2, h: 1 };
    const bodies = new Map([['p1', [body]]]);
    const bent = {
      ...doc,
      wires: { ...doc.wires, W1: { ...doc.wires['W1']!, bendPoints: [{ x: 20, y: 2 }] } },
    };
    const b = groupBoardBox(
      bent,
      setOf([
        { kind: 'part', id: 'p1' },
        { kind: 'wire', id: 'W1' },
      ]),
      bodies,
    )!;
    expect(b.minX).toBe(pt('a10').x);
    expect(b.maxX).toBe(pt('c30').x);
    expect(b.minY).toBe(2);
    expect(b.maxY).toBe(Math.max(pt('a10').y, 14.5));

    const end = groupBoardBox(
      doc,
      { ...emptySet(), ends: new Set([endRef('W1', 'to')]) },
      new Map(),
    )!;
    expect(end).toEqual({
      minX: pt('c30').x,
      maxX: pt('c30').x,
      minY: pt('c30').y,
      maxY: pt('c30').y,
    });
    expect(groupBoardBox(doc, setOf([]), new Map())).toBeNull();
  });

  it('REQ-INT-022: the screen box follows the view, turned on phones', () => {
    const r: Rect = { minX: 1, maxX: 3, minY: 2, maxY: 5 };
    expect(screenBox({ rotation: 0, scale: 10, tx: 5, ty: 7 }, r)).toEqual({
      left: 15,
      right: 35,
      top: 27,
      bottom: 57,
    });
    // Turned 90° clockwise: board y runs right to left on screen.
    expect(screenBox({ rotation: 90, scale: 10, tx: 100, ty: 0 }, r)).toEqual({
      left: 50,
      right: 80,
      top: 10,
      bottom: 30,
    });
  });

  it('REQ-INT-022: the bar sits centered above the selection, below it when there is no room', () => {
    const area = { w: 800, h: 600 };
    const bar = { w: 200, h: 40 };
    expect(toolbarPlace({ left: 300, right: 400, top: 200, bottom: 260 }, bar, area, 8)).toEqual({
      left: 250,
      top: 152,
    });
    expect(toolbarPlace({ left: 300, right: 400, top: 30, bottom: 90 }, bar, area, 8)).toEqual({
      left: 250,
      top: 98,
    });
  });

  it('REQ-INT-022: the bar stays inside the board area', () => {
    const area = { w: 800, h: 600 };
    const bar = { w: 200, h: 40 };
    expect(toolbarPlace({ left: 0, right: 40, top: 200, bottom: 260 }, bar, area, 8).left).toBe(8);
    expect(toolbarPlace({ left: 760, right: 900, top: 200, bottom: 260 }, bar, area, 8).left).toBe(
      592,
    );
    // Selection fills the area: no free side, so the top edge.
    expect(toolbarPlace({ left: 0, right: 800, top: 0, bottom: 600 }, bar, area, 8).top).toBe(8);
  });

  it('REQ-INT-022: the bar moves aside from the zoom buttons when it can', () => {
    const area = { w: 375, h: 700 };
    const bar = { w: 280, h: 60 };
    const zoom = { left: 307, right: 363, top: 70, bottom: 300 };
    const p = toolbarPlace({ left: 100, right: 300, top: 200, bottom: 400 }, bar, area, 8, [zoom]);
    expect(p).toEqual({ left: 19, top: 132 });
    // No room beside it: as it was.
    const wide = { w: 340, h: 60 };
    expect(
      toolbarPlace({ left: 100, right: 300, top: 200, bottom: 400 }, wide, area, 8, [zoom]).left,
    ).toBe(27);
  });
});
