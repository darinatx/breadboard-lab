import { describe, expect, it } from 'vitest';
import { circuit } from '../circuit/builder.ts';
import { holePoint } from '../circuit/geometry.ts';
import { testCatalog } from '../../tests/helpers/testCatalog.ts';
import { cyclePick, itemsAt } from './pick.ts';

const doc = circuit()
  .part('R1', 'resistor-470', { '1': 'c30', '2': 'c34' })
  .part('R2', 'resistor-470', { '1': 'c32', '2': 'c36' })
  .wire('a33', 'e33')
  .build();
const p = holePoint('c33') ?? { x: 0, y: 0 };

describe('picking (design §5)', () => {
  it('REQ-LAY-003: lists every part and wire under a point, top first', () => {
    expect(itemsAt(doc, testCatalog, p)).toEqual([
      { kind: 'part', id: 'R2' },
      { kind: 'part', id: 'R1' },
      { kind: 'wire', id: 'W1' },
    ]);
    expect(itemsAt(doc, testCatalog, holePoint('j10') ?? p)).toEqual([]);
  });

  it('REQ-LAY-003: each repeat tap picks the next one down, then wraps to the top', () => {
    const list = itemsAt(doc, testCatalog, p);
    expect(cyclePick(list, null)).toEqual({ kind: 'part', id: 'R2' });
    expect(cyclePick(list, { kind: 'part', id: 'R2' })).toEqual({ kind: 'part', id: 'R1' });
    expect(cyclePick(list, { kind: 'part', id: 'R1' })).toEqual({ kind: 'wire', id: 'W1' });
    expect(cyclePick(list, { kind: 'wire', id: 'W1' })).toEqual({ kind: 'part', id: 'R2' });
    expect(cyclePick([], null)).toBeNull();
  });
});
