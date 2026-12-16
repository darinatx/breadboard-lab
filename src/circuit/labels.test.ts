import { describe, expect, it } from 'vitest';
import { testCatalog } from '../../tests/helpers/testCatalog.ts';
import { deleteItem, placePart } from './commands.ts';
import { emptyCircuit, type CircuitDocument } from './document.ts';
import { holePoint } from './geometry.ts';

const at = (h: string) => holePoint(h) ?? { x: NaN, y: NaN };
function place(doc: CircuitDocument, defId: string, hole: string) {
  const r = placePart(doc, testCatalog, defId, at(hole));
  if (!r.ok) throw new Error(r.error.detail);
  return r.value;
}

describe('labels', () => {
  it('REQ-CMP-011: new parts get the lowest free label for their prefix', () => {
    let doc = emptyCircuit();
    const labels: string[] = [];
    for (const [defId, hole] of [
      ['battery-9v', 'top+:1'],
      ['resistor-470', 'a10'],
      ['resistor-1000', 'a20'],
      ['diode-1n4001', 'a30'],
      ['led-red', 'a40'],
      ['slide-switch-spdt', 'a50'],
      ['pushbutton-tactile', 'e55'],
    ] as const) {
      const r = place(doc, defId, hole);
      doc = r.doc;
      labels.push(doc.parts[r.partId]?.label ?? '');
    }
    expect(labels).toEqual(['B1', 'R1', 'R2', 'D1', 'LED1', 'SW1', 'S1']);
    const r1 = Object.values(doc.parts).find((p) => p.label === 'R1');
    const del = deleteItem(doc, r1?.id ?? '');
    if (!del.ok) throw new Error('delete failed');
    const again = place(del.value, 'resistor-220', 'b10');
    expect(again.doc.parts[again.partId]?.label).toBe('R1');
    expect(again.partId).toBe('p8');
  });
});
