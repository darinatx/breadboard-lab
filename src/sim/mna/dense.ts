/** Dense linear system with LU (partial pivoting) solve (Phase 2 design §7). Pure. */

export interface DenseSystem {
  readonly n: number;
  readonly a: Float64Array; // row-major n×n
  readonly b: Float64Array;
}

export function createSystem(n: number): DenseSystem {
  return { n, a: new Float64Array(n * n), b: new Float64Array(n) };
}

export function clearSystem(s: DenseSystem): void {
  s.a.fill(0);
  s.b.fill(0);
}

const SINGULAR_RATIO = 1e-18;

/**
 * Solves A·x = b without modifying the system. Returns null if the matrix is singular
 * (relative pivot below 1e-18) or anything is non-finite. Never throws.
 */
export function solveDense(s: DenseSystem): Float64Array<ArrayBuffer> | null {
  const n = s.n;
  if (n === 0) return new Float64Array(0);
  const a = Float64Array.from(s.a);
  const x = Float64Array.from(s.b);
  let maxAbs = 0;
  for (let i = 0; i < a.length; i++) {
    const v = Math.abs(a[i] as number);
    if (!Number.isFinite(v)) return null;
    if (v > maxAbs) maxAbs = v;
  }
  if (maxAbs === 0) return null;
  const tiny = maxAbs * SINGULAR_RATIO;

  for (let k = 0; k < n; k++) {
    let p = k;
    let best = Math.abs(a[k * n + k] as number);
    for (let r = k + 1; r < n; r++) {
      const v = Math.abs(a[r * n + k] as number);
      if (v > best) {
        best = v;
        p = r;
      }
    }
    if (!(best > tiny)) return null;
    if (p !== k) {
      for (let c = 0; c < n; c++) {
        const t = a[k * n + c] as number;
        a[k * n + c] = a[p * n + c] as number;
        a[p * n + c] = t;
      }
      const t = x[k] as number;
      x[k] = x[p] as number;
      x[p] = t;
    }
    const pivot = a[k * n + k] as number;
    for (let r = k + 1; r < n; r++) {
      const f = (a[r * n + k] as number) / pivot;
      if (f === 0) continue;
      for (let c = k + 1; c < n; c++)
        a[r * n + c] = (a[r * n + c] as number) - f * (a[k * n + c] as number);
      x[r] = (x[r] as number) - f * (x[k] as number);
    }
  }
  for (let k = n - 1; k >= 0; k--) {
    let sum = x[k] as number;
    for (let c = k + 1; c < n; c++) sum -= (a[k * n + c] as number) * (x[c] as number);
    const v = sum / (a[k * n + k] as number);
    if (!Number.isFinite(v)) return null;
    x[k] = v;
  }
  return x;
}
