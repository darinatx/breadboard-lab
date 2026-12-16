import { describe, expect, it } from 'vitest';
import { stressMark } from './stress.ts';

describe('stress outline', () => {
  const pts = [
    { x: 2, y: 3 },
    { x: 6, y: 3 },
  ];

  it('REQ-FAIL-017: only overloaded parts get an outline: amber below heat 0.5, red above', () => {
    expect(stressMark(pts, { load: 0.9, heat: 0.4 })).toBeNull();
    expect(stressMark(pts, { load: 4, heat: 0.2 })).toEqual({
      x: 1,
      y: 2,
      width: 6,
      height: 2,
      level: 'amber',
    });
    expect(stressMark(pts, { load: 4, heat: 0.6 })?.level).toBe('red');
    expect(stressMark([], { load: 4, heat: 0.6 })).toBeNull();
  });
});
