import { describe, expect, it } from 'vitest';
import { circuit } from '../circuit/builder.ts';
import { testCatalog } from '../../tests/helpers/testCatalog.ts';
import { holePoint } from '../circuit/geometry.ts';
import { bodyRectsOf, circuitBoxes, sideWithRoom } from './layout.ts';

const contains = (r: { x: number; y: number; w: number; h: number }, x: number, y: number) =>
  x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;

describe('body rects', () => {
  it('REQ-LAY-001: a slanted resistor covers its slant, not the holes beside it', () => {
    // As built in the demo: R1 leans from the + rail up to b30; a32 sits clear of its body.
    const doc = circuit().part('R1', 'resistor-470', { '1': 'bottom+:26', '2': 'b30' }).build();
    const rects = bodyRectsOf(doc, testCatalog).get('R1') ?? [];
    expect(rects.length).toBeGreaterThan(1);
    expect(rects.some((r) => contains(r, 32, 14))).toBe(false); // a32
    expect(rects.some((r) => contains(r, 31.5, 15))).toBe(true); // the middle of the body
  });

  it('REQ-LAY-001: a straight resistor covers the holes between its legs, not its legs', () => {
    const doc = circuit().part('R1', 'resistor-470', { '1': 'c30', '2': 'c34' }).build();
    const [r] = bodyRectsOf(doc, testCatalog).get('R1') ?? [];
    expect(r).toBeDefined();
    if (!r) return;
    expect(contains(r, 32, r.y + r.h / 2)).toBe(true);
    expect(contains(r, 30, r.y + r.h / 2)).toBe(false);
    expect(contains(r, 34, r.y + r.h / 2)).toBe(false);
    expect(r.h).toBeLessThan(1);
  });

  it('REQ-LAY-001: an LED body is its dome, beside the legs', () => {
    const doc = circuit().part('D1', 'led-red', { anode: 'c30', cathode: 'c31' }).build();
    const [r] = bodyRectsOf(doc, testCatalog).get('D1') ?? [];
    expect(r?.w).toBeCloseTo(1.56, 2);
    expect(r?.h).toBeCloseTo(1.56, 2);
  });

  it('REQ-LAY-006: a bent LED body is drawn where the player put it', () => {
    const doc = circuit().part('D1', 'led-red', { anode: 'c30', cathode: 'c31' }).build();
    const d1 = doc.parts['D1'];
    if (d1) d1.body = { x: 33, y: 9 };
    const r = bodyRectsOf(doc, testCatalog).get('D1')?.[0];
    expect(r && contains(r, 33, 9)).toBe(true);
    expect(r && contains(r, 30.5, 11)).toBe(false);
  });

  it('REQ-LAY-006: an LED body follows its side', () => {
    const doc = circuit().part('D1', 'led-red', { anode: 'c30', cathode: 'c31' }).build();
    const up = bodyRectsOf(doc, testCatalog).get('D1')?.[0];
    const part = doc.parts.D1;
    if (part) part.bodySide = -1;
    const down = bodyRectsOf(doc, testCatalog).get('D1')?.[0];
    expect(up && up.y + up.h / 2).toBeCloseTo(12 - 1.1, 5); // c is y 12
    expect(down && down.y + down.h / 2).toBeCloseTo(12 + 1.1, 5);
  });

  it('REQ-LAY-006: an LED avoids the side where its dome would sit on another body', () => {
    // A button across the channel at rows 10–12; an LED at c12–c14 has its default dome over
    // the button's corner, though both sides have as many free holes.
    const doc = circuit()
      .part('S1', 'pushbutton-tactile', { '1a': 'e10', '1b': 'f10', '2a': 'e12', '2b': 'f12' })
      .build();
    const pins = { anode: { x: 12, y: 12 }, cathode: { x: 14, y: 12 } };
    expect(sideWithRoom(doc, testCatalog, 'led-red', pins)).toBe(-1);
    // With nothing near, the default side.
    expect(sideWithRoom(circuit().build(), testCatalog, 'led-red', pins)).toBe(1);
  });

  it('REQ-LAY-001: a battery body is its case, wherever it sits', () => {
    const doc = circuit().part('B1', 'battery-9v', { '+': 'top+:1', '-': 'top-:1' }).build();
    const [r] = bodyRectsOf(doc, testCatalog).get('B1') ?? [];
    expect(r?.w).toBe(3.2);
    expect(r?.h).toBe(2);
  });

  it('REQ-LAY-011: every part kind declares its body', () => {
    const doc = circuit()
      .part('S1', 'pushbutton-tactile', { '1a': 'e25', '1b': 'f25', '2a': 'e27', '2b': 'f27' })
      .part('SW1', 'slide-switch-spdt', { a: 'a40', common: 'a41', b: 'a42' })
      .part('D2', 'diode-1n4001', { anode: 'c50', cathode: 'c54' })
      .build();
    const rects = bodyRectsOf(doc, testCatalog);
    for (const id of ['S1', 'SW1', 'D2']) expect(rects.get(id)?.length, id).toBeGreaterThan(0);
  });
});

describe('the circuit the board slides clear of cards (Phase 7a design §2, T17)', () => {
  const doc = circuit()
    .part('R1', 'resistor-470', { '1': 'i6', '2': 'i12' })
    .wire('j14', 'top-:14')
    .build();

  it('REQ-INS-021, REQ-INS-005: every part, wire segment, probe clip and marked hole is a box', () => {
    const catalog = testCatalog;
    expect(circuitBoxes({ ...doc, parts: {}, wires: {} }, catalog, [])).toEqual([]);
    const boxes = circuitBoxes(doc, catalog, [
      ['ch1', 'g12'],
      ['ch2', null],
    ]);
    // R1, the wire's one segment and CH1's clip; CH2 isn't placed.
    expect(boxes).toHaveLength(3);
    const r1 = bodyRectsOf(doc, catalog).get('R1')![0]!;
    expect(boxes[0]!.minX).toBeLessThanOrEqual(r1.x);
    expect(boxes[0]!.maxX).toBeGreaterThanOrEqual(r1.x + r1.w);
    // The clip covers its tip and its grip, 2.68 along its lean.
    const g12 = holePoint('g12')!;
    const clip = boxes[2]!;
    expect(clip.minX).toBeLessThanOrEqual(g12.x - 0.3);
    expect(clip.maxX).toBeGreaterThanOrEqual(g12.x + 0.3);
    expect(clip.maxX - clip.minX).toBeGreaterThan(2);
    // A lesson's marked hole counts too.
    expect(circuitBoxes(doc, catalog, [], ['a30'])).toHaveLength(3);
  });
});
