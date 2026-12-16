/** Finds every part folder's visual.tsx at build time (ADR-006, amended: registry in render/). */
import type { PartVisual } from './visual.ts';

const modules = import.meta.glob<PartVisual>('../parts/*/visual.tsx', {
  eager: true,
  import: 'default',
});

const byKind = new Map<string, PartVisual>();
for (const v of Object.values(modules)) byKind.set(v.kind, v);

export function visualFor(kind: string): PartVisual | null {
  return byKind.get(kind) ?? null;
}

export function registeredVisualKinds(): string[] {
  return [...byKind.keys()].sort();
}
