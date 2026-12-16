/** Automatic part labels: lowest free number per prefix (REQ-CMP-011). Pure. */
import type { CircuitDocument } from './document.ts';

export function nextLabel(doc: CircuitDocument, prefix: string): string {
  const used = new Set<number>();
  const re = new RegExp(`^${prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(\\d+)$`);
  for (const p of Object.values(doc.parts)) {
    const m = re.exec(p.label);
    if (m) used.add(Number(m[1]));
  }
  let n = 1;
  while (used.has(n)) n++;
  return `${prefix}${n}`;
}

/** Next id "p<n>" / "w<n>": one more than the largest in use, never reusing a number. */
export function nextId(ids: Iterable<string>, prefix: 'p' | 'w'): string {
  let max = 0;
  for (const id of ids) {
    const m = /^[pw](\d+)$/.exec(id);
    if (m && id.startsWith(prefix)) max = Math.max(max, Number(m[1]));
  }
  return `${prefix}${max + 1}`;
}
