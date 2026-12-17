import { describe, expect, it } from 'vitest';
import { circuit } from '../circuit/builder.ts';
import { testCatalog } from '../../tests/helpers/testCatalog.ts';
import { fadedBy, fadedByProbe } from './focus.ts';

const doc = circuit()
  .part('R1', 'resistor-470', { '1': 'c30', '2': 'c34' })
  .part('R2', 'resistor-470', { '1': 'c32', '2': 'c36' }) // overlaps R1's body
  .part('R3', 'resistor-470', { '1': 'c50', '2': 'c54' }) // far away
  .wire('a33', 'e33') // crosses both bodies
  .wire('a50', 'a40')
  .build();

describe('focus (design §5)', () => {
  it('REQ-LAY-002: a focused part fades the parts and wires it overlaps, nothing else', () => {
    const f = fadedBy({ kind: 'part', id: 'R1' }, doc, testCatalog);
    expect([...f].sort()).toEqual(['R2', 'W1']);
  });

  it('REQ-LAY-002: a focused wire fades the parts it passes over', () => {
    const f = fadedBy({ kind: 'wire', id: 'W1' }, doc, testCatalog);
    expect([...f].sort()).toEqual(['R1', 'R2']);
  });

  it('REQ-LAY-002: nothing focused, nothing faded', () => {
    expect(fadedBy(null, doc, testCatalog).size).toBe(0);
  });
});

describe('probe fade (design §5)', () => {
  it('REQ-LAY-005: a dragged probe fades the part bodies it passes over', () => {
    const at = { x: 33, y: 12 }; // c33, inside R1's and R2's bodies
    expect([...fadedByProbe(at, 'red', doc, testCatalog)].sort()).toEqual(['R1', 'R2']);
    expect(fadedByProbe({ x: 60, y: 3 }, 'red', doc, testCatalog).size).toBe(0);
  });
});
