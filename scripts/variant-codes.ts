/**
 * `npm run variant-codes`: gives every catalog variant without a link code the next one, and
 * records it in the lock file (Phase 6 design §5.4; ADR-015). Codes are never changed or reused.
 * Runs through vite-node so part folders are discovered by import.meta.glob.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { catalog } from '../src/catalog/index.ts';

const json = new URL('../src/save/variantCodes.json', import.meta.url);
const lock = new URL('../src/save/variantCodes.lock.txt', import.meta.url);

const codes = JSON.parse(readFileSync(json, 'utf8')) as string[];
const known = new Set(codes);
const added: string[] = [];
for (const e of catalog.variants()) {
  if (e.def.hidden || known.has(e.variant.defId)) continue;
  codes.push(e.variant.defId);
  known.add(e.variant.defId);
  added.push(e.variant.defId);
}
writeFileSync(json, `${JSON.stringify(codes, null, 2)}\n`);
writeFileSync(lock, codes.map((d, i) => `${i} ${d}`).join('\n') + '\n');
console.log(added.length ? `Added ${added.length}: ${added.join(', ')}` : 'No new variants.');
