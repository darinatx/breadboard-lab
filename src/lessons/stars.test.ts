import { describe, expect, it } from 'vitest';
import { missingStars, stars } from './stars.ts';

describe('stars', () => {
  it('REQ-LES-015: product D3 — damage costs two stars, hint 3 costs one', () => {
    expect(stars({ damaged: false, tier3: false })).toBe(3);
    expect(stars({ damaged: false, tier3: true })).toBe(2);
    expect(stars({ damaged: true, tier3: false })).toBe(1);
    expect(stars({ damaged: true, tier3: true })).toBe(1);
  });

  it('REQ-LES-015: the completion screen says how to earn each missing star', () => {
    expect(missingStars({ damaged: false, tier3: false })).toEqual([]);
    expect(missingStars({ damaged: false, tier3: true })).toEqual([
      'Finish without the third hint for the third star.',
    ]);
    expect(missingStars({ damaged: true, tier3: false })).toHaveLength(2);
  });
});
