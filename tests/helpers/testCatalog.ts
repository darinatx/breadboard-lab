/**
 * Test catalog: every real part folder plus every folder under tests/fixtures/parts.
 * Adding a fixture folder needs no other change (REQ-CMP-002). Never imported by app code.
 */
import { createCatalog, type PartDef, type PartModel } from '../../src/catalog/index.ts';

const defs = {
  ...import.meta.glob<PartDef>('../../src/parts/*/def.ts', { eager: true, import: 'default' }),
  ...import.meta.glob<PartDef>('../fixtures/parts/*/def.ts', { eager: true, import: 'default' }),
};
const models = {
  ...import.meta.glob<PartModel>('../../src/parts/*/model.ts', { eager: true, import: 'default' }),
  ...import.meta.glob<PartModel>('../fixtures/parts/*/model.ts', {
    eager: true,
    import: 'default',
  }),
};

export const testCatalog = createCatalog(defs, models);
