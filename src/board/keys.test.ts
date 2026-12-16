import { describe, expect, it } from 'vitest';
import {
  allHoleKeys,
  formatHoleKey,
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
