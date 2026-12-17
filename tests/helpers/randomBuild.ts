/** Seeded random builds for Phase 5b property tests (REQ-LAY-001, 007). */
import { allHoleKeys } from '../../src/board/keys.ts';
import { circuit } from '../../src/circuit/builder.ts';
import type { CircuitDocument } from '../../src/circuit/document.ts';

/** A small deterministic PRNG (mulberry32). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const STRIP = /^([a-j])(\d+)$/;

/** Up to `maxParts` two-leg parts on free strip holes in a row, and up to `maxWires` wires. */
export function randomBuild(seed: number, maxParts = 30, maxWires = 40): CircuitDocument {
  const r = rng(seed);
  const free = new Set(allHoleKeys());
  const take = (k: string) => (free.has(k) ? (free.delete(k), true) : false);
  const pick = () => {
    const all = [...free];
    return all[Math.floor(r() * all.length)] ?? null;
  };
  const b = circuit();
  const nParts = 1 + Math.floor(r() * maxParts);
  const kinds = ['resistor-470', 'led-red', 'diode-1n4001'];
  for (let i = 0; i < nParts; i++) {
    const a = pick();
    const m = a ? STRIP.exec(a) : null;
    if (!a || !m) continue;
    const span = kinds[i % 3] === 'led-red' ? 1 : 2 + Math.floor(r() * 3);
    const other = `${m[1]}${Number(m[2]) + span}`;
    if (!free.has(other)) continue;
    take(a);
    take(other);
    const defId = kinds[i % 3] ?? 'resistor-470';
    const pins = defId === 'resistor-470' ? { '1': a, '2': other } : { anode: a, cathode: other };
    b.part(`P${i}`, defId, pins);
  }
  const nWires = Math.floor(r() * maxWires);
  for (let i = 0; i < nWires; i++) {
    const a = pick();
    if (!a) break;
    take(a);
    const c = pick();
    if (!c) break;
    take(c);
    b.wire(a, c);
  }
  return b.build();
}
