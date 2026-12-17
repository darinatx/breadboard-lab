import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { catalog } from '../catalog/index.ts';
import codes from './variantCodes.json' with { type: 'json' };

const lock = readFileSync(new URL('./variantCodes.lock.txt', import.meta.url), 'utf8')
  .split('\n')
  .filter(Boolean);

describe('variant link codes (Phase 6 design §5.4)', () => {
  it('REQ-SAVE-008: every placeable variant has a link code (run `npm run variant-codes`)', () => {
    const missing = catalog
      .variants()
      .filter((e) => !e.def.hidden && !codes.includes(e.variant.defId))
      .map((e) => e.variant.defId);
    expect(missing, 'run `npm run variant-codes`').toEqual([]);
  });

  it('REQ-SAVE-008: codes are never reused', () => {
    expect(new Set(codes).size).toBe(codes.length);
  });

  it('REQ-SAVE-008: no issued code ever changes or disappears (lock file)', () => {
    expect(codes.length).toBeGreaterThanOrEqual(lock.length);
    lock.forEach((line, i) => expect(line).toBe(`${i} ${codes[i]}`));
  });
});
