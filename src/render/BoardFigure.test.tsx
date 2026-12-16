import { describe, expect, it } from 'vitest';
import { byAttr, expand, findAll } from '../../tests/helpers/visual.ts';
import { CHANNEL, RAIL_Y } from '../board/geometry.ts';
import { holePoint } from '../circuit/geometry.ts';
import type { Figure } from '../lessons/schema.ts';
import { FigureCaptions, figureLayout } from './BoardFigure.tsx';

const figure: Figure = {
  rows: [1, 12],
  labels: [
    { target: 'c10', text: 'A hole' },
    { target: 'channel', text: 'The middle channel' },
    { target: 'top+', text: 'The + rail' },
  ],
};

describe('board figures (design §10.6)', () => {
  it('REQ-LES-023: crops to the rows, full width, with a badge on each target', () => {
    const f = figureLayout(figure, 0);
    expect(f.viewBox.x).toBeLessThan(1);
    expect(f.viewBox.x + f.viewBox.w).toBeGreaterThan(12);
    expect(f.viewBox.x + f.viewBox.w).toBeLessThan(15);
    expect(f.viewBox.y).toBeLessThan(RAIL_Y['top+']);
    expect(f.viewBox.y + f.viewBox.h).toBeGreaterThan(RAIL_Y['bottom+']);
    expect(f.badges.map((b) => b.n)).toEqual([1, 2, 3]);
    expect(f.badges[0]?.target).toEqual(holePoint('c10'));
    expect(f.badges[1]?.target.y).toBeCloseTo((CHANNEL.y1 + CHANNEL.y2) / 2);
    expect(f.badges[2]?.target.y).toBe(RAIL_Y['top+']);
  });

  it('REQ-LES-023: turns with the board, keeping badges on their targets', () => {
    const f = figureLayout(figure, 90);
    // Rotated: board y runs right-to-left, rows run top to bottom.
    // Rows 1–12 plus room for the column letters: far shorter than the 63-row board.
    expect(f.viewBox.h).toBeLessThan(20);
    const c10 = holePoint('c10')!;
    expect(f.badges[0]?.target).toEqual({ x: -c10.y, y: c10.x });
  });

  it('REQ-LES-023: the captions are a numbered list, the text alternative', () => {
    const items = findAll(expand(<FigureCaptions figure={figure} />), (e) => e.type === 'li');
    expect(items).toHaveLength(3);
    expect(
      byAttr(expand(<FigureCaptions figure={figure} />), 'data-testid', 'figure-captions'),
    ).toHaveLength(1);
  });
});
