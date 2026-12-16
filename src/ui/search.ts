/** Parts-bin search (REQ-INT-002; design §10). Pure. */
import type { PartDef, VariantDef } from '../catalog/define.ts';

export interface SearchHit {
  def: PartDef;
  /** Variant to preselect, when the query matched one. */
  variant: VariantDef | null;
}

/** "4.7k" → "4700", "1m" → "1000000"; other tokens lower-cased. */
export function normalizeToken(t: string): string {
  const m = /^(\d+(?:\.\d+)?)(k|m|meg)?(?:Ω|ohms?|r)?$/i.exec(t);
  if (!m) return t.toLowerCase();
  const n = Number(m[1]) * (m[2] ? (m[2].toLowerCase() === 'k' ? 1e3 : 1e6) : 1);
  return String(Math.round(n * 1000) / 1000);
}

function variantWords(v: VariantDef): string[] {
  const words = v.name
    .toLowerCase()
    .split(/[^a-z0-9.]+/)
    .filter(Boolean);
  const r = v.params['resistance'];
  if (typeof r === 'number') words.push(String(r));
  const c = v.params['color'];
  if (typeof c === 'string') words.push(c);
  return words;
}

const matches = (words: string[], token: string) =>
  words.some((w) => w.startsWith(token) || w === token);

export function searchParts(defs: readonly PartDef[], query: string): SearchHit[] {
  const tokens = query.trim().split(/\s+/).filter(Boolean).map(normalizeToken);
  const shown = defs.filter((d) => !d.hidden && d.category !== 'instrument');
  if (tokens.length === 0) return shown.map((def) => ({ def, variant: null }));
  const hits: SearchHit[] = [];
  for (const def of shown) {
    const base = `${def.name} ${def.description} ${def.kind}`
      .toLowerCase()
      .split(/[^a-z0-9.]+/)
      .filter(Boolean);
    const rest = tokens.filter((t) => !matches(base, t));
    if (rest.length === 0) {
      hits.push({ def, variant: null });
      continue;
    }
    // Every token must match the part or one variant; exact number matches win.
    const variant =
      def.variants.find((v) => rest.every((t) => variantWords(v).includes(t))) ??
      def.variants.find((v) => rest.every((t) => matches(variantWords(v), t)));
    if (variant) hits.push({ def, variant });
  }
  return hits;
}
