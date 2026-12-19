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

/** An LU factorization with its row order (Phase 7a design §2; ADR-016). */
export interface Lu {
  readonly n: number;
  /** L (unit diagonal, below) and U (on and above), row-major, rows already permuted. */
  readonly lu: Float64Array;
  /** perm[k]: the original row now at row k. */
  readonly perm: Int32Array;
  /** Solves done with this factorization so far. */
  uses?: number;
  /**
   * The unknowns' elimination order when not their natural order (`factorOrdered`). `perm`
   * then already names original rows; the solution comes out in this order.
   */
  order?: Int32Array;
  /** Working space for an ordered solve. */
  scratch?: Float64Array<ArrayBuffer>;
  /** Nonzero columns of each row of L and U, built when a factorization is reused. */
  rows?: { lStart: Int32Array; lCols: Int32Array; uStart: Int32Array; uCols: Int32Array };
}

/** Row-wise nonzero columns of L (below the diagonal) and U (above it). */
function rowsOf(f: Lu): NonNullable<Lu['rows']> {
  const { n, lu } = f;
  const lStart = new Int32Array(n + 1);
  const uStart = new Int32Array(n + 1);
  const l: number[] = [];
  const u: number[] = [];
  for (let k = 0; k < n; k++) {
    lStart[k] = l.length;
    for (let c = 0; c < k; c++) if ((lu[k * n + c] as number) !== 0) l.push(c);
    uStart[k] = u.length;
    for (let c = k + 1; c < n; c++) if ((lu[k * n + c] as number) !== 0) u.push(c);
  }
  lStart[n] = l.length;
  uStart[n] = u.length;
  return { lStart, lCols: Int32Array.from(l), uStart, uCols: Int32Array.from(u) };
}

/**
 * A fill-reducing elimination order (greedy minimum degree) from a symmetric pattern given as
 * each row's columns. Rails, which touch many parts, go last, so eliminating them adds little.
 */
export function minimumDegreeOrder(n: number, rowStart: Int32Array, cols: Int32Array): Int32Array {
  const adj: Set<number>[] = [];
  for (let i = 0; i < n; i++) {
    const s = new Set<number>();
    for (let j = rowStart[i] as number; j < (rowStart[i + 1] as number); j++) {
      const c = cols[j] as number;
      if (c !== i) s.add(c);
    }
    adj.push(s);
  }
  // Make it symmetric even if a stamp wasn't.
  adj.forEach((s, i) => s.forEach((c) => adj[c]?.add(i)));
  const done = new Uint8Array(n);
  const order = new Int32Array(n);
  for (let k = 0; k < n; k++) {
    let v = -1;
    for (let i = 0; i < n; i++)
      if (done[i] === 0 && (v < 0 || (adj[i] as Set<number>).size < (adj[v] as Set<number>).size))
        v = i;
    order[k] = v;
    done[v] = 1;
    const nb = [...(adj[v] as Set<number>)];
    for (const a of nb) (adj[a] as Set<number>).delete(v);
    for (const a of nb) for (const b of nb) if (a !== b) (adj[a] as Set<number>).add(b);
  }
  return order;
}

/**
 * Factors A with its unknowns taken in `order` (P·A·Pᵀ), for a factorization that will be
 * reused many times (Phase 7a design §5.3, Solver speed). `solveLu` undoes the order.
 */
export function factorOrdered(s: DenseSystem, order: Int32Array): Lu | null {
  const n = s.n;
  const p = createSystem(n);
  for (let i = 0; i < n; i++) {
    const oi = (order[i] as number) * n;
    for (let j = 0; j < n; j++) p.a[i * n + j] = s.a[oi + (order[j] as number)] as number;
  }
  const f = factorDense(p);
  if (!f) return null;
  // Fold the order into the row permutation: the forward pass then reads b as it is.
  for (let k = 0; k < n; k++) f.perm[k] = order[f.perm[k] as number] as number;
  f.order = order;
  return f;
}

/**
 * Factors A with partial pivoting without modifying the system. Returns null if the matrix is
 * singular (relative pivot below 1e-18) or anything is non-finite. Never throws.
 */
export function factorDense(s: DenseSystem): Lu | null {
  const n = s.n;
  const a = Float64Array.from(s.a);
  const perm = new Int32Array(n);
  for (let i = 0; i < n; i++) perm[i] = i;
  if (n === 0) return { n, lu: a, perm };
  let maxAbs = 0;
  for (let i = 0; i < a.length; i++) {
    const v = Math.abs(a[i] as number);
    if (!Number.isFinite(v)) return null;
    if (v > maxAbs) maxAbs = v;
  }
  if (maxAbs === 0) return null;
  const tiny = maxAbs * SINGULAR_RATIO;
  const nz = new Int32Array(n);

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
      const t = perm[k] as number;
      perm[k] = perm[p] as number;
      perm[p] = t;
    }
    const pivot = a[k * n + k] as number;
    // Circuit matrices are sparse: update only the pivot row's nonzero columns.
    let m = 0;
    for (let c = k + 1; c < n; c++) if ((a[k * n + c] as number) !== 0) nz[m++] = c;
    for (let r = k + 1; r < n; r++) {
      const f = (a[r * n + k] as number) / pivot;
      a[r * n + k] = f;
      if (f === 0) continue;
      const row = r * n;
      for (let j = 0; j < m; j++) {
        const c = nz[j] as number;
        a[row + c] = (a[row + c] as number) - f * (a[k * n + c] as number);
      }
    }
  }
  return { n, lu: a, perm };
}

/** Solves with a factorization for a new right-hand side; null on a non-finite result. */
export function solveLu(f: Lu, b: Float64Array): Float64Array<ArrayBuffer> | null {
  const order = f.order;
  if (!order) return solvePlain(f, b, new Float64Array(f.n));
  const y = solvePlain(f, b, (f.scratch ??= new Float64Array(f.n)));
  if (!y) return null;
  const x = new Float64Array(f.n);
  for (let i = 0; i < f.n; i++) x[order[i] as number] = y[i] as number;
  return x;
}

/** Forward and back substitution into `x` (fully overwritten). */
function solvePlain(
  f: Lu,
  b: Float64Array,
  x: Float64Array<ArrayBuffer>,
): Float64Array<ArrayBuffer> | null {
  const { n, lu, perm } = f;
  f.uses = (f.uses ?? 0) + 1;
  if (f.uses === 1) return solveDenseLu(f, b, x);
  // A reused factorization: visit only each row's nonzeros (same sums, same order).
  const { lStart, lCols, uStart, uCols } = (f.rows ??= rowsOf(f));
  for (let k = 0; k < n; k++) {
    let sum = b[perm[k] as number] as number;
    for (let j = lStart[k] as number; j < (lStart[k + 1] as number); j++) {
      const c = lCols[j] as number;
      sum -= (lu[k * n + c] as number) * (x[c] as number);
    }
    x[k] = sum;
  }
  for (let k = n - 1; k >= 0; k--) {
    let sum = x[k] as number;
    for (let j = uStart[k] as number; j < (uStart[k + 1] as number); j++) {
      const c = uCols[j] as number;
      sum -= (lu[k * n + c] as number) * (x[c] as number);
    }
    const v = sum / (lu[k * n + k] as number);
    if (!Number.isFinite(v)) return null;
    x[k] = v;
  }
  return x;
}

/** The plain triangular solves, for a factorization used once. */
function solveDenseLu(
  f: Lu,
  b: Float64Array,
  x: Float64Array<ArrayBuffer>,
): Float64Array<ArrayBuffer> | null {
  const { n, lu, perm } = f;
  for (let k = 0; k < n; k++) {
    let sum = b[perm[k] as number] as number;
    for (let c = 0; c < k; c++) sum -= (lu[k * n + c] as number) * (x[c] as number);
    x[k] = sum;
  }
  for (let k = n - 1; k >= 0; k--) {
    let sum = x[k] as number;
    for (let c = k + 1; c < n; c++) sum -= (lu[k * n + c] as number) * (x[c] as number);
    const v = sum / (lu[k * n + k] as number);
    if (!Number.isFinite(v)) return null;
    x[k] = v;
  }
  return x;
}

/**
 * Solves A·x = b without modifying the system. Returns null if the matrix is singular
 * (relative pivot below 1e-18) or anything is non-finite. Never throws.
 */
export function solveDense(s: DenseSystem): Float64Array<ArrayBuffer> | null {
  const f = factorDense(s);
  return f ? solveLu(f, s.b) : null;
}
