import { describe, expect, it } from 'vitest';
import { createBoard } from '../board/board.ts';
import { circuit } from './builder.ts';
import { connectedHoles } from './connectivity.ts';

describe('connectivity', () => {
  it('REQ-INT-016: highlight follows wires but not parts', () => {
    const doc = circuit()
      .wire('c10', 'c20')
      .part('S1', 'pushbutton-tactile', { '1a': 'e30', '1b': 'f30', '2a': 'e32', '2b': 'f32' })
      .build();
    const board = createBoard();
    expect(connectedHoles(board, doc, 'a10').sort()).toEqual(
      ['a10', 'b10', 'c10', 'd10', 'e10', 'a20', 'b20', 'c20', 'd20', 'e20'].sort(),
    );
    expect(connectedHoles(board, doc, 'a30')).toHaveLength(5);
  });
});
