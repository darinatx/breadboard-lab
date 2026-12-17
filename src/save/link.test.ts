import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { catalog } from '../catalog/index.ts';
import { arbitraryCircuit } from './arbitrary.ts';
import { fromSaveFile, toSaveFile, type Circuit } from './format.ts';
import { crc32, decodeLink, encodeLink, fromBase64Url, INCOMPLETE, toBase64Url } from './link.ts';

/** A circuit as a link gives it back: ids renumbered in order, bends and bodies on 1/16. */
export function linkCanonical(c: Circuit): Circuit {
  const r16 = (v: number) => Math.round(v * 16) / 16 + 0;
  const partIds = new Map(Object.keys(c.doc.parts).map((id, i) => [id, `p${i + 1}`]));
  const parts = Object.fromEntries(
    Object.values(c.doc.parts).map((p) => {
      const id = partIds.get(p.id) as string;
      const out = { ...p, id };
      if (p.body) out.body = { x: r16(p.body.x), y: r16(p.body.y) };
      return [id, out];
    }),
  );
  const wires = Object.fromEntries(
    Object.values(c.doc.wires).map((w, i) => {
      const id = `w${i + 1}`;
      return [
        id,
        { ...w, id, bendPoints: w.bendPoints.map((b) => ({ x: r16(b.x), y: r16(b.y) })) },
      ];
    }),
  );
  const inputs = Object.fromEntries(
    Object.entries(c.inputs)
      .filter(([id, v]) => partIds.has(id) && Object.keys(v).length)
      .map(([id, v]) => [partIds.get(id) as string, v]),
  );
  return { ...c, doc: { ...c.doc, parts, wires }, inputs };
}

const roundTrip = (c: Circuit): Circuit => {
  const body = encodeLink(toSaveFile(c, 'x'), catalog);
  if (!body.ok) throw new Error(body.error.defId);
  const r = decodeLink(body.value, catalog);
  if (!r.ok) throw new Error(r.error.message);
  return fromSaveFile(r.value);
};

describe('compact link body (Phase 6 design §5.3)', () => {
  it('REQ-SAVE-009: link → open gives back the circuit up to ids and 1/16-hole rounding (500 circuits)', () => {
    fc.assert(
      fc.property(arbitraryCircuit(catalog), (c) => {
        expect(roundTrip(c)).toEqual(linkCanonical(c));
      }),
      { numRuns: 500 },
    );
  });

  it('REQ-SAVE-009: bends on the 1/16 grid come back exactly, with their routed flags', () => {
    fc.assert(
      fc.property(arbitraryCircuit(catalog, { grid: true, maxParts: 10 }), (c) => {
        const back = roundTrip(c);
        expect(Object.values(back.doc.wires).map((w) => [w.bendPoints, w.routed])).toEqual(
          Object.values(c.doc.wires).map((w) => [w.bendPoints, w.routed]),
        );
      }),
      { numRuns: 200 },
    );
  });

  it('REQ-SAVE-009: labels survive, whether automatic, renumbered or custom', () => {
    const c: Circuit = {
      name: 'Labels ✓',
      doc: {
        schemaVersion: 1,
        board: { splitRails: false },
        parts: {
          p1: {
            id: 'p1',
            defId: 'resistor-470',
            label: 'R1',
            rotation: 0,
            pinHoles: { '1': 'a1', '2': 'a4' },
          },
          p7: {
            id: 'p7',
            defId: 'resistor-470',
            label: 'R3',
            rotation: 0,
            pinHoles: { '1': 'b1', '2': 'b4' },
          },
          p9: {
            id: 'p9',
            defId: 'led-red',
            label: 'Lamp',
            rotation: 0,
            pinHoles: { anode: 'c1', cathode: null },
          },
        },
        wires: {},
      },
      inputs: {},
      meter: { mode: 'off', red: null, black: null },
    };
    expect(Object.values(roundTrip(c).doc.parts).map((p) => p.label)).toEqual(['R1', 'R3', 'Lamp']);
  });

  it('REQ-SAVE-008: a changed or cut-off body is refused as incomplete, never thrown', () => {
    const c = fc.sample(arbitraryCircuit(catalog, { maxParts: 8, maxWires: 8 }), { seed: 3 })[0]!;
    const body = encodeLink(toSaveFile(c, 'x'), catalog);
    if (!body.ok) throw new Error('encode');
    const changed = body.value.slice();
    changed[2] = (changed[2] ?? 0) ^ 1;
    const a = decodeLink(changed, catalog);
    expect(!a.ok && a.error.message).toBe(INCOMPLETE);
    const b = decodeLink(body.value.slice(0, -3), catalog);
    expect(b.ok).toBe(false);
  });

  it('REQ-SAVE-007: random bytes with a valid CRC never throw and are refused or valid', () => {
    fc.assert(
      fc.property(fc.uint8Array({ maxLength: 300 }), (raw) => {
        const crc = crc32(raw);
        const bytes = new Uint8Array([
          ...raw,
          crc >>> 24,
          (crc >>> 16) & 255,
          (crc >>> 8) & 255,
          crc & 255,
        ]);
        const r = decodeLink(bytes, catalog);
        if (!r.ok) expect(r.error.message.length).toBeGreaterThan(0);
      }),
      { numRuns: 1000 },
    );
  });

  it('REQ-SAVE-008: base64url and CRC-32 behave as specified', () => {
    expect(crc32(new Uint8Array([...'123456789'].map((c) => c.charCodeAt(0))))).toBe(0xcbf43926);
    fc.assert(
      fc.property(fc.uint8Array({ maxLength: 64 }), (b) => {
        const s = toBase64Url(b);
        expect(s).toMatch(/^[A-Za-z0-9_-]*$/);
        expect(fromBase64Url(s)).toEqual(b);
      }),
    );
    expect(fromBase64Url('a')).toBeNull();
    expect(fromBase64Url('ab$d')).toBeNull();
  });
});
