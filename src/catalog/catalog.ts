/** Builds the part catalog from discovered part folders (design §4.3). Pure. */
import { err, ok, type Result } from '../core/result.ts';
import type { PartDef, PartModel, VariantDef } from './define.ts';

export type CatalogError =
  { code: 'unknown-def'; defId: string } | { code: 'unknown-kind'; kind: string };

export interface CatalogEntry {
  def: PartDef;
  variant: VariantDef;
}

export interface Catalog {
  kinds(): readonly PartDef[];
  variants(): readonly CatalogEntry[];
  variant(defId: string): Result<CatalogEntry, CatalogError>;
  def(kind: string): Result<PartDef, CatalogError>;
  model(kind: string): Result<PartModel, CatalogError>;
  /** Problems found while building (missing files, mismatched kinds, duplicate ids). */
  readonly problems: readonly string[];
}

/** Folder name from a glob path like "../parts/resistor/def.ts". */
function folderOf(path: string): string {
  const parts = path.split('/');
  return parts[parts.length - 2] ?? path;
}

export function createCatalog(
  defModules: Record<string, PartDef>,
  modelModules: Record<string, PartModel>,
): Catalog {
  const problems: string[] = [];
  const defs = new Map<string, PartDef>();
  const models = new Map<string, PartModel>();
  const variants = new Map<string, CatalogEntry>();

  for (const [path, def] of Object.entries(defModules).sort(([a], [b]) => a.localeCompare(b))) {
    const folder = folderOf(path);
    if (def.kind !== folder)
      problems.push(`${path}: kind "${def.kind}" does not match folder "${folder}"`);
    if (defs.has(def.kind)) problems.push(`duplicate kind "${def.kind}"`);
    defs.set(def.kind, def);
  }
  for (const [path, model] of Object.entries(modelModules)) {
    const folder = folderOf(path);
    if (model.kind !== folder)
      problems.push(`${path}: kind "${model.kind}" does not match folder "${folder}"`);
    models.set(model.kind, model);
  }
  for (const def of defs.values()) {
    if (!models.has(def.kind)) problems.push(`kind "${def.kind}" has no model.ts`);
    for (const variant of def.variants) {
      if (variants.has(variant.defId)) problems.push(`duplicate defId "${variant.defId}"`);
      variants.set(variant.defId, { def, variant });
    }
  }
  for (const kind of models.keys())
    if (!defs.has(kind)) problems.push(`kind "${kind}" has no def.ts`);

  const kindList = Object.freeze([...defs.values()]);
  const variantList = Object.freeze([...variants.values()]);
  return {
    problems: Object.freeze(problems),
    kinds: () => kindList,
    variants: () => variantList,
    variant(defId) {
      const e = variants.get(defId);
      return e ? ok(e) : err({ code: 'unknown-def', defId });
    },
    def(kind) {
      const d = defs.get(kind);
      return d ? ok(d) : err({ code: 'unknown-kind', kind });
    },
    model(kind) {
      const m = models.get(kind);
      return m ? ok(m) : err({ code: 'unknown-kind', kind });
    },
  };
}
