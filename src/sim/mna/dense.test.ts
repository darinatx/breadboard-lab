import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  createSystem,
  factorDense,
  factorOrdered,
  minimumDegreeOrder,
  solveDense,
  solveLu,
} from './dense.ts';

describe('dense LU (Phase 7a design §2)', () => {
  it('REQ-SIM-024: one factorization solves many right-hand sides, matching solveDense', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 8 }),
        fc.array(fc.double({ min: -5, max: 5, noNaN: true }), { minLength: 64, maxLength: 64 }),
        fc.array(fc.double({ min: -5, max: 5, noNaN: true }), { minLength: 24, maxLength: 24 }),
        (n, entries, rhs) => {
          const s = createSystem(n);
          for (let i = 0; i < n * n; i++) s.a[i] = entries[i] as number;
          // Diagonally dominant, so never singular.
          for (let i = 0; i < n; i++) s.a[i * n + i] = (s.a[i * n + i] as number) + 50;
          const lu = factorDense(s);
          expect(lu).not.toBeNull();
          for (let r = 0; r < 3; r++) {
            for (let i = 0; i < n; i++) s.b[i] = rhs[r * 8 + i] as number;
            const a = solveDense(s);
            const b = solveLu(lu!, s.b);
            for (let i = 0; i < n; i++) expect(b?.[i]).toBeCloseTo(a?.[i] as number, 10);
          }
        },
      ),
    );
  });

  it('REQ-SIM-024: factoring leaves the system unchanged and reports singular matrices', () => {
    const s = createSystem(2);
    s.a.set([1, 1, 1, 1]);
    expect(factorDense(s)).toBeNull();
    expect([...s.a]).toEqual([1, 1, 1, 1]);
  });

  it('REQ-SIM-024: an ordered factorization, reused, solves like a fresh one; a hub goes last', () => {
    // A rail-like hub (unknown 0) tied to every other node, each of which also leaks to ground.
    const n = 12;
    const s = createSystem(n);
    for (let i = 1; i < n; i++) {
      const g = 0.001 * i;
      s.a[0] = (s.a[0] as number) + g;
      s.a[i * n + i] = (s.a[i * n + i] as number) + g + 0.01;
      s.a[i] = -g;
      s.a[i * n] = -g;
    }
    s.a[0] = (s.a[0] as number) + 1;
    const rowStart = new Int32Array(n + 1);
    const cols: number[] = [];
    for (let i = 0; i < n; i++) {
      rowStart[i] = cols.length;
      for (let j = 0; j < n; j++) if (s.a[i * n + j] !== 0) cols.push(j);
    }
    rowStart[n] = cols.length;
    const order = minimumDegreeOrder(n, rowStart, Int32Array.from(cols));
    // The hub waits until at most one other node is left.
    expect(order.indexOf(0)).toBeGreaterThanOrEqual(n - 2);
    expect([...order].sort((a, b) => a - b)).toEqual([...Array(n).keys()]);
    const ordered = factorOrdered(s, order);
    const plain = factorDense(s);
    expect(ordered && plain).toBeTruthy();
    if (!ordered || !plain) return;
    for (let t = 0; t < 5; t++) {
      const b = Float64Array.from({ length: n }, (_, i) => Math.sin(i + t));
      const x = solveLu(ordered, b);
      const y = solveLu(plain, b);
      for (let i = 0; i < n; i++) expect(x?.[i]).toBeCloseTo(y?.[i] ?? NaN, 10);
    }
    // Eliminating the hub last leaves no fill at all.
    const fill = [...ordered.lu].filter((v, k) => v !== 0 && Math.floor(k / n) !== k % n).length;
    expect(fill).toBe(2 * (n - 1));
  });
});
