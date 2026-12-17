import { describe, expect, it } from 'vitest';
import {
  allHoleKeys,
  formatHoleKey,
  HOLE_COUNT,
  holeAtIndex,
  holeIndex,
  parseHoleKey,
  railHoleKeys,
  terminalHoleKeys,
} from './keys.ts';

describe('hole keys', () => {
  it('REQ-BB-001: there are 630 unique terminal holes a1…j63', () => {
    const keys = terminalHoleKeys();
    expect(keys).toHaveLength(630);
    expect(new Set(keys).size).toBe(630);
    expect(keys).toContain('a1');
    expect(keys).toContain('j63');
  });

  it('REQ-BB-001: every terminal key round-trips through parse and format', () => {
    for (const k of terminalHoleKeys()) {
      const r = parseHoleKey(k);
      expect(r.ok).toBe(true);
      if (r.ok) expect(formatHoleKey(r.value)).toBe(k);
    }
  });

  it('REQ-BB-002: there are 200 unique rail holes, 830 holes in total', () => {
    const rails = railHoleKeys();
    expect(rails).toHaveLength(200);
    expect(new Set(rails).size).toBe(200);
    for (const k of rails) {
      const r = parseHoleKey(k);
      expect(r.ok && formatHoleKey(r.value) === k).toBe(true);
    }
    expect(new Set(allHoleKeys()).size).toBe(830);
  });

  it.each([
    'k1',
    'a64',
    'a0',
    'a01',
    'A1',
    'top+:0',
    'top+:51',
    'top*:1',
    'middle+:1',
    '',
    ' a1',
    'a1 ',
  ])('REQ-BB-007: invalid key %j returns an error result', (key) => {
    const r = parseHoleKey(key);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toEqual({ code: 'invalid-hole-key', key });
  });
});

describe('hole numbers (Phase 6 design §2)', () => {
  it('REQ-SAVE-008: strip holes are 0…629 row by row, rails 630…829, and round-trip', () => {
    expect(HOLE_COUNT).toBe(830);
    expect(holeIndex('a1')).toBe(0);
    expect(holeIndex('j1')).toBe(9);
    expect(holeIndex('a2')).toBe(10);
    expect(holeIndex('j63')).toBe(629);
    expect(holeIndex('top+:1')).toBe(630);
    expect(holeIndex('bottom-:50')).toBe(829);
    const seen = new Set<number>();
    for (const k of allHoleKeys()) {
      const i = holeIndex(k);
      expect(i).not.toBeNull();
      seen.add(i as number);
      expect(holeAtIndex(i as number)).toBe(k);
    }
    expect(seen.size).toBe(830);
  });

  it('REQ-SAVE-008: invalid keys and indexes give null', () => {
    expect(holeIndex('k1')).toBeNull();
    expect(holeIndex('a64')).toBeNull();
    expect(holeAtIndex(-1)).toBeNull();
    expect(holeAtIndex(830)).toBeNull();
    expect(holeAtIndex(1.5)).toBeNull();
  });
});
