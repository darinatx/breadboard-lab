/** Finds every part folder at build time (design §4.3; ADR-006, REQ-CMP-002). */
import type { PartDef, PartModel } from './define.ts';

export const discoveredDefs = import.meta.glob<PartDef>('../parts/*/def.ts', {
  eager: true,
  import: 'default',
});
export const discoveredModels = import.meta.glob<PartModel>('../parts/*/model.ts', {
  eager: true,
  import: 'default',
});
