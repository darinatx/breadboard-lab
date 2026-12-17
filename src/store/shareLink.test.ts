import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { catalog } from '../catalog/index.ts';
import { hundredParts } from '../save/fixtures/hundred.ts';
import { toSaveFile } from '../save/format.ts';
import { INCOMPLETE } from '../save/link.ts';
import { NEWER } from '../save/migrate.ts';
import { isShareFragment, linkFor, MAX_LINK, openFragment } from './shareLink.ts';

const BASE = 'https://breadboard-lab.example/';

describe('share links (Phase 6 design §5.3, §5.10)', () => {
  it('REQ-SAVE-008: 100 parts and 100 wires with one bend each fit in a 2,000-character link', async () => {
    const r = await linkFor(toSaveFile(hundredParts(), 'x'), catalog, BASE);
    if (!r.ok) throw new Error(`too long: ${r.length}`);
    console.log(`REQ-SAVE-008 measured: 100 parts + 100 wires → ${r.url.length} characters`);
    expect(r.url.length).toBeLessThanOrEqual(MAX_LINK);
  });

  it('REQ-SAVE-008, REQ-SAVE-009: a link opens to the same circuit', async () => {
    const c = hundredParts();
    const r = await linkFor(toSaveFile(c, 'x'), catalog, BASE);
    if (!r.ok) throw new Error('too long');
    const hash = r.url.slice(r.url.indexOf('#'));
    expect(isShareFragment(hash)).toBe(true);
    const back = await openFragment(hash, catalog);
    if (!back.ok) throw new Error(back.error.message);
    expect(back.value.parts.map((p) => [p.defId, p.label, p.pins])).toEqual(
      toSaveFile(c, 'x').parts.map((p) => [p.defId, p.label, p.pins]),
    );
    expect(back.value.wires[0]?.bends[0]).toEqual({ board: 1, x: 1.375, y: 0.4375 });
  });

  it('REQ-SAVE-008: a cut-off, altered or newer-version link is refused, never thrown', async () => {
    const r = await linkFor(toSaveFile(hundredParts(), 'x'), catalog, BASE);
    if (!r.ok) throw new Error('too long');
    const hash = r.url.slice(r.url.indexOf('#'));
    const cut = await openFragment(hash.slice(0, hash.length - 40), catalog);
    expect(!cut.ok && cut.error.message).toBe(INCOMPLETE);
    const bad = await openFragment(
      hash.replace(/.$/, (ch) => (ch === 'A' ? 'B' : 'A')),
      catalog,
    );
    expect(bad.ok).toBe(false);
    const newer = await openFragment(hash.replace('#c1.', '#c2.'), catalog);
    expect(!newer.ok && newer.error.message).toBe(NEWER);
    expect((await openFragment('#c1.$$$', catalog)).ok).toBe(false);
  });

  it('REQ-SAVE-008: a circuit too big for a link says so with its length', async () => {
    const c = hundredParts();
    Object.values(c.doc.wires).forEach((w, k) => {
      w.bendPoints = Array.from({ length: 12 }, (_, i) => ({
        x: ((k * 37 + i * 101) % 600) / 9.7,
        y: ((k * 53 + i * 29) % 300) / 13.3,
      }));
    });
    const r = await linkFor(toSaveFile(c, 'x'), catalog, BASE);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.length).toBeGreaterThan(MAX_LINK);
  });

  it('REQ-SAVE-008: a link made by link version 1 keeps opening (fixture)', async () => {
    const dir = new URL('../save/fixtures/', import.meta.url);
    const link = readFileSync(new URL('link-v1.txt', dir), 'utf8').trim();
    const expected = JSON.parse(readFileSync(new URL('link-v1.json', dir), 'utf8'));
    const r = await openFragment(link, catalog);
    if (!r.ok) throw new Error(r.error.message);
    expect(r.value).toEqual(expected);
  });
});
