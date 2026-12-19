/** Parts-bin groups and row names (REQ-INT-001; Phase 7a design §2 parts bin). Pure. */
import type { PartCategory, PartDef } from '../catalog/define.ts';

export const BIN_GROUPS: readonly { title: string; categories: readonly PartCategory[] }[] = [
  { title: 'Power', categories: ['power'] },
  { title: 'Passive', categories: ['passive'] },
  { title: 'Capacitors', categories: ['capacitor'] },
  { title: 'Protection', categories: ['protection'] },
  { title: 'Semiconductors', categories: ['semiconductor'] },
  { title: 'Input', categories: ['io'] },
];

/** The hits in each non-empty group, in bin order. */
export function binGroups<H extends { def: PartDef }>(
  hits: readonly H[],
): { title: string; hits: H[] }[] {
  return BIN_GROUPS.map((g) => ({
    title: g.title,
    hits: hits.filter((h) => g.categories.includes(h.def.category)),
  })).filter((g) => g.hits.length > 0);
}

/** The row's name: the part's short bin name where its group heading says the rest. */
export const binName = (def: PartDef): string => def.binName ?? def.name;
