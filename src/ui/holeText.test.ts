import { describe, expect, it } from 'vitest';
import { createBoard } from '../board/board.ts';
import { describeHole, holeName } from './holeText.ts';

describe('hole readout text', () => {
  it('REQ-BB-016: names terminal holes with their strip', () => {
    const b = createBoard();
    expect(describeHole(b, 'c10')).toBe('c10 — row 10, a–e (5 holes connected)');
    expect(describeHole(b, 'h63')).toBe('h63 — row 63, f–j (5 holes connected)');
  });

  it('REQ-BB-016: names rail holes by color and sign, with 25 connected when rails are split', () => {
    expect(describeHole(createBoard(), 'top+:3')).toBe(
      'Red + rail (top), hole 3 (50 holes connected)',
    );
    expect(describeHole(createBoard({ splitRails: true }), 'bottom-:30')).toBe(
      'Blue − rail (bottom), hole 30 (25 holes connected)',
    );
  });

  it('REQ-BB-016: names the side a rail is drawn on when the board is upright', () => {
    const b = createBoard();
    expect(describeHole(b, 'top+:5', 90)).toBe('Red + rail (right), hole 5 (50 holes connected)');
    expect(describeHole(b, 'top-:5', 90)).toBe('Blue − rail (right), hole 5 (50 holes connected)');
    expect(describeHole(b, 'bottom+:5', 90)).toBe('Red + rail (left), hole 5 (50 holes connected)');
    expect(describeHole(b, 'bottom-:5', 90)).toBe(
      'Blue − rail (left), hole 5 (50 holes connected)',
    );
  });

  it('REQ-BB-016, REQ-INT-016: counts every highlighted hole, wires included', () => {
    // A wire c10–f10 joins both strips of row 10: the highlight shows 10 holes.
    expect(describeHole(createBoard(), 'a10', 0, 10)).toBe(
      'a10 — row 10, a–e (10 holes connected)',
    );
  });

  it('REQ-BB-016: invalid keys give empty text', () => {
    expect(describeHole(createBoard(), 'z9')).toBe('');
  });

  it('REQ-BB-016: short hole names a beginner can read: strip key, or a rail by sign and row', () => {
    expect(holeName('c12')).toBe('c12');
    expect(holeName('bottom+:5')).toBe('+ rail, row 7');
    expect(holeName('bottom-:9')).toBe('− rail, row 12');
    expect(holeName('top+:1')).toBe('+ rail, row 3');
  });
});
