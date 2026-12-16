import { describe, expect, it } from 'vitest';
import { nearestHole } from './geometry.ts';
import { testCatalog } from '../../tests/helpers/testCatalog.ts';
import type { PartDef } from '../catalog/index.ts';
import { circuit } from './builder.ts';
import { emptyCircuit } from './document.ts';
import { holePoint } from './geometry.ts';
import { legMoved, legsAt, moved, placeAt, rotated } from './placement.ts';

const def = (kind: string): PartDef => {
  const d = testCatalog.def(kind);
  if (!d.ok) throw new Error(kind);
  return d.value;
};
const at = (h: string) => holePoint(h) ?? { x: NaN, y: NaN };

describe('placement', () => {
  it('REQ-INT-004: footprints land on the expected holes', () => {
    const doc = emptyCircuit();
    expect(placeAt(doc, def('resistor'), at('a10'), 0).pinHoles).toEqual({
      '1': 'a10',
      '2': 'a14',
    });
    expect(placeAt(doc, def('led'), at('b10'), 0).pinHoles).toEqual({
      anode: 'b10',
      cathode: 'b11',
    });
    expect(placeAt(doc, def('battery'), at('top+:1'), 0).pinHoles).toEqual({
      '+': 'top+:1',
      '-': 'top-:1',
    });
    expect(placeAt(doc, def('pushbutton'), at('e10'), 0).pinHoles).toEqual({
      '1a': 'e10',
      '1b': 'f10',
      '2a': 'e12',
      '2b': 'f12',
    });
  });

  it('REQ-INT-004: off-board and occupied placements are invalid', () => {
    const doc = circuit().part('R1', 'resistor-470', { '1': 'a14', '2': 'a18' }).build();
    expect(placeAt(doc, def('resistor'), at('a10'), 0).valid).toBe(false); // a14 is used
    expect(placeAt(doc, def('resistor'), at('a61'), 0).valid).toBe(false); // a65 doesn't exist
    expect(placeAt(doc, def('resistor'), at('b10'), 0).valid).toBe(true);
  });

  it('REQ-INT-007: moving shifts every pin; landing in a rail gap is invalid', () => {
    const doc = circuit().part('R1', 'resistor-470', { '1': 'a10', '2': 'a14' }).build();
    const part = doc.parts['R1'];
    if (!part) throw new Error();
    expect(moved(doc, part, { dx: 3, dy: 0 })).toMatchObject({
      valid: true,
      pinHoles: { '1': 'a13', '2': 'a17' },
    });
    expect(moved(doc, part, { dx: 0.4, dy: -1.2 }).pinHoles).toEqual({ '1': 'b10', '2': 'b14' });
    const b = circuit().part('B1', 'battery-9v', { '+': 'top+:5', '-': 'top-:5' }).build();
    const bat = b.parts['B1'];
    if (!bat) throw new Error();
    expect(moved(b, bat, { dx: 1, dy: 0 }).valid).toBe(false); // top+:5 is at x=7, x=8 is the gap
  });

  it('REQ-INT-009: four rotations return to the start; blocked rotations are invalid', () => {
    // a10 is at y=14; turning the resistor puts pin 2 at y=18, below the board.
    let doc = circuit().part('R1', 'resistor-470', { '1': 'a10', '2': 'a14' }).build();
    expect(rotated(doc, doc.parts['R1'] as never, def('resistor')).valid).toBe(false);
    // From c30 (y=12) it lands on bottom−:24 (x=30, y=16), which is a real hole.
    doc = circuit().part('R1', 'resistor-470', { '1': 'c30', '2': 'c34' }).build();
    expect(rotated(doc, doc.parts['R1'] as never, def('resistor')).pinHoles).toEqual({
      '1': 'c30',
      '2': 'bottom-:24',
    });
    doc = circuit().part('L1', 'led-red', { anode: 'c30', cathode: 'c31' }).build();
    for (let i = 0; i < 4; i++) {
      const part = doc.parts['L1'];
      if (!part) throw new Error('L1 missing');
      const p = rotated(doc, part, def('led'));
      expect(p.valid).toBe(true);
      doc = { ...doc, parts: { L1: { ...part, pinHoles: p.pinHoles } } };
    }
    expect(doc.parts['L1']?.pinHoles).toEqual({ anode: 'c30', cathode: 'c31' });
  });

  it('REQ-INT-008: a bent leg must stay within 1…maxSpan units', () => {
    const doc = circuit().part('R1', 'resistor-470', { '1': 'a10', '2': 'a14' }).build();
    const part = doc.parts['R1'] as never;
    expect(legMoved(doc, part, def('resistor'), '2', at('a18')).valid).toBe(true);
    expect(legMoved(doc, part, def('resistor'), '2', at('a19')).valid).toBe(false);
    expect(legMoved(doc, part, def('resistor'), '2', at('a10')).valid).toBe(false);
    expect(legMoved(doc, part, def('resistor'), '2', at('e14')).valid).toBe(true);
    const b = circuit().part('B1', 'battery-9v', { '+': 'top+:1', '-': 'top-:1' }).build();
    expect(legMoved(b, b.parts['B1'] as never, def('battery'), '+', at('j60')).valid).toBe(true);
  });
});

describe('pointer snapping', () => {
  it('REQ-INT-004: a pointer snaps to the hole whose cell contains it, not over gaps', () => {
    expect(nearestHole({ x: 29.62, y: 12.39 })).toBe('c30');
    expect(nearestHole({ x: 30.49, y: 11.51 })).toBe('c30');
    expect(nearestHole({ x: 30, y: 8.4 })).toBeNull(); // centre channel
    expect(nearestHole({ x: 8, y: 0.2 })).toBeNull(); // rail gap
    expect(nearestHole({ x: 70, y: 12 })).toBeNull();
  });

  it('REQ-INT-004: legsAt places two legs in any direction within the span', () => {
    const doc = emptyCircuit();
    const across = legsAt(doc, def('resistor'), at('c30'), at('h30'));
    expect(across).toMatchObject({ valid: true, rotation: 270 });
    expect(across.pinHoles).toEqual({ '1': 'c30', '2': 'h30' });
    expect(legsAt(doc, def('resistor'), at('c30'), at('c26'))).toMatchObject({
      valid: true,
      rotation: 180,
    });
    expect(legsAt(doc, def('led'), at('d34'), at('d35')).rotation).toBe(0);
    // Too far, same hole, off the board.
    expect(legsAt(doc, def('led'), at('d34'), at('d40')).valid).toBe(false);
    expect(legsAt(doc, def('resistor'), at('c30'), at('c30')).valid).toBe(false);
    expect(legsAt(doc, def('resistor'), at('c30'), { x: -5, y: -5 }).valid).toBe(false);
    // Battery leads reach anywhere.
    const b = legsAt(doc, def('battery'), at('top+:1'), at('bottom-:50'));
    expect(b.valid).toBe(true);
  });

  it('REQ-INT-004: legsAt refuses used holes', () => {
    const doc = circuit().part('R1', 'resistor-470', { '1': 'c30', '2': 'c34' }).build();
    expect(legsAt(doc, def('led'), at('d40'), at('c34')).valid).toBe(false);
  });
});
