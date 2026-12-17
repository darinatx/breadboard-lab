import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { catalog } from '../catalog/index.ts';
import { arbitraryCircuit } from './arbitrary.ts';
import { toSaveFile } from './format.ts';
import { loadSaveFile, loadSaveValue } from './migrate.ts';

type Json = unknown;

/** Replaces, deletes or retypes one value somewhere in `v`, chosen by `path` picks. */
function mutate(v: Json, picks: number[], replacement: Json, mode: number): Json {
  if (v === null || typeof v !== 'object' || picks.length === 0) return replacement;
  const copy: Record<string, Json> | Json[] = Array.isArray(v) ? [...v] : { ...(v as object) };
  const keys = Object.keys(copy);
  if (keys.length === 0) return replacement;
  const key = keys[(picks[0] ?? 0) % keys.length] as string;
  const rec = copy as Record<string, Json>;
  if (picks.length === 1 && mode === 0) delete rec[key];
  else rec[key] = mutate(rec[key], picks.slice(1), replacement, mode);
  return copy;
}

const checkResult = (r: ReturnType<typeof loadSaveFile>, ms: number) => {
  expect(ms).toBeLessThan(200);
  if (!r.ok) {
    expect(typeof r.error.message).toBe('string');
    expect(r.error.message.length).toBeGreaterThan(0);
  } else {
    expect(r.value.version).toBe(2);
  }
};

describe('loader fuzz (REQ-SAVE-007)', () => {
  it('REQ-SAVE-007: random JSON values never throw and are refused or valid within 200 ms', () => {
    fc.assert(
      fc.property(fc.jsonValue(), (v) => {
        const t = performance.now();
        const r = loadSaveValue(v, catalog);
        checkResult(r, performance.now() - t);
      }),
      { numRuns: 500 },
    );
  });

  it('REQ-SAVE-007: mutated and truncated save files never throw, within 200 ms each', () => {
    fc.assert(
      fc.property(
        arbitraryCircuit(catalog, { maxParts: 15, maxWires: 20 }),
        fc.array(fc.nat(), { minLength: 1, maxLength: 5 }),
        fc.jsonValue({ maxDepth: 3 }),
        fc.nat({ max: 2 }),
        fc.option(fc.nat()),
        (c, picks, replacement, mode, cut) => {
          const file = JSON.parse(JSON.stringify(toSaveFile(c, 'x')));
          let text = JSON.stringify(mutate(file, picks, replacement, mode));
          if (cut !== null) text = text.slice(0, cut % (text.length + 1));
          const t = performance.now();
          const r = loadSaveFile(text, catalog);
          checkResult(r, performance.now() - t);
        },
      ),
      { numRuns: 600 },
    );
  });
});
