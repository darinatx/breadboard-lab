import { describe, expect, it } from 'vitest';
import { emptyProgress, readProgress, recordStars, unlocked, writeProgress } from './progress.ts';

const index = {
  chapters: [
    { chapter: 1, title: 'One', lessons: ['a', 'b'] },
    { chapter: 2, title: 'Two', lessons: ['c', 'd'] },
  ],
};

describe('progress', () => {
  it('REQ-LES-016: best stars are kept and round-trip through storage', () => {
    let p = recordStars(emptyProgress(), 'a', 2);
    p = recordStars(p, 'a', 1);
    expect(p.lessons['a']).toEqual({ stars: 2 });
    p = recordStars(p, 'a', 3);
    expect(readProgress(writeProgress(p))).toEqual(p);
  });

  it('REQ-LES-016: corrupt, missing or newer data starts fresh without throwing', () => {
    for (const raw of [
      null,
      '',
      '{',
      'null',
      '[]',
      '{"v":2,"lessons":{"a":{"stars":3}}}',
      '{"v":1,"lessons":7}',
    ])
      expect(readProgress(raw)).toEqual(emptyProgress());
    expect(readProgress('{"v":1,"lessons":{"a":{"stars":3},"b":{"stars":9},"c":null}}')).toEqual({
      v: 1,
      lessons: { a: { stars: 3 } },
    });
  });
});

describe('unlocking', () => {
  it('REQ-LES-009: lessons open in order, and a chapter opens when the previous one is finished', () => {
    expect([...unlocked(index, emptyProgress(), false)]).toEqual(['a']);
    let p = recordStars(emptyProgress(), 'a', 1);
    expect([...unlocked(index, p, false)]).toEqual(['a', 'b']);
    p = recordStars(p, 'b', 1);
    expect([...unlocked(index, p, false)]).toEqual(['a', 'b', 'c']);
  });

  it('REQ-LES-009: Unlock all lessons opens everything', () => {
    expect([...unlocked(index, emptyProgress(), true)]).toEqual(['a', 'b', 'c', 'd']);
  });
});
