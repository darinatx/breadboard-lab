import { createCatalog } from './catalog.ts';
import { discoveredDefs, discoveredModels } from './discover.ts';

export * from './catalog.ts';
export * from './define.ts';

/** The app's catalog: every folder under src/parts. */
export const catalog = createCatalog(discoveredDefs, discoveredModels);
