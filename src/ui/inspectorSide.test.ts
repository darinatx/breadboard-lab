import { describe, expect, it } from 'vitest';
import { inspectorSide } from './inspectorSide.ts';

const box = (left: number, top: number, right: number, bottom: number) => ({
  left,
  top,
  right,
  bottom,
});

describe('inspector side', () => {
  it('REQ-INS-010: the inspector moves left only when it would cover the selection', () => {
    const right = box(700, 60, 980, 400);
    const left = box(240, 60, 520, 400);
    expect(inspectorSide(null, right, left)).toBe('right');
    expect(inspectorSide(box(300, 100, 340, 300), right, left)).toBe('right');
    expect(inspectorSide(box(720, 100, 760, 300), right, left)).toBe('left');
    expect(inspectorSide(box(720, 500, 760, 600), right, left)).toBe('right');
    // Spans both spots: stay right.
    expect(inspectorSide(box(300, 100, 900, 300), right, left)).toBe('right');
  });
});
