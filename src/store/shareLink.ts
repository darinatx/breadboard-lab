/**
 * Share links as text (Phase 6 design §5.3, §5.10; REQ-SAVE-008): the pure link body, deflated
 * with the browser's CompressionStream, in base64url after `#c1.`.
 */
import type { Catalog } from '../catalog/index.ts';
import type { Result } from '../core/result.ts';
import { err, ok } from '../core/result.ts';
import type { SaveFileV2 } from '../save/format.ts';
import {
  decodeLink,
  encodeLink,
  fromBase64Url,
  INCOMPLETE,
  LINK_PREFIX,
  toBase64Url,
} from '../save/link.ts';
import { NEWER, NOT_CIRCUIT, type LoadError } from '../save/migrate.ts';

/** Longest share link, the whole URL included (REQ-SAVE-008; requirements open question 8). */
export const MAX_LINK = 2000;

async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream) {
  const out = new Response(new Blob([bytes as BlobPart]).stream().pipeThrough(stream));
  return new Uint8Array(await out.arrayBuffer());
}

export const deflate = (b: Uint8Array) => pipe(b, new CompressionStream('deflate-raw'));
export const inflate = (b: Uint8Array) => pipe(b, new DecompressionStream('deflate-raw'));

/** The fragment (without `#`) for a circuit; null when a part has no link code. */
export async function fragmentFor(file: SaveFileV2, catalog: Catalog): Promise<string | null> {
  const body = encodeLink(file, catalog);
  if (!body.ok) return null;
  return LINK_PREFIX + toBase64Url(await deflate(body.value));
}

/** The whole link, or why it can't be one (REQ-SAVE-008). */
export async function linkFor(
  file: SaveFileV2,
  catalog: Catalog,
  base: string,
): Promise<{ ok: true; url: string } | { ok: false; reason: 'too-long'; length: number }> {
  const frag = await fragmentFor(file, catalog);
  const url = `${base.split('#')[0] ?? base}#${frag ?? ''}`;
  if (frag === null || url.length > MAX_LINK)
    return { ok: false, reason: 'too-long', length: url.length };
  return { ok: true, url };
}

/** Is this a share-link fragment (with or without `#`)? */
export const isShareFragment = (hash: string) => /^#?c\d+\./.test(hash);

/** A share-link fragment back to a checked save file. Never throws. */
export async function openFragment(
  hash: string,
  catalog: Catalog,
): Promise<Result<SaveFileV2, LoadError>> {
  const m = /^#?c(\d+)\.(.*)$/s.exec(hash);
  if (!m) return err({ code: 'not-circuit', message: NOT_CIRCUIT });
  if (Number(m[1]) !== 1) return err({ code: 'newer', message: NEWER });
  const bytes = fromBase64Url(m[2] ?? '');
  if (!bytes) return err({ code: 'incomplete', message: INCOMPLETE });
  let body: Uint8Array;
  try {
    body = await inflate(bytes);
  } catch {
    return err({ code: 'incomplete', message: INCOMPLETE });
  }
  const r = decodeLink(body, catalog);
  return r.ok ? ok(r.value) : r;
}
