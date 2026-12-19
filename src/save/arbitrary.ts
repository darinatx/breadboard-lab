/**
 * Generated circuits for property tests (Phase 6 design §7): random catalog variants and wires in
 * free holes, with rotations, bodies, sides, bends, routed flags, switch states, meter setups and
 * split rails. Test-only helper; pure.
 */
import fc from 'fast-check';
import { allHoleKeys, type HoleKey } from '../board/keys.ts';
import type { Catalog } from '../catalog/index.ts';
import { inputFromIndex } from '../catalog/inputs.ts';
import { WIRE_COLORS, type PlacedPart, type Wire } from '../circuit/document.ts';
import type { Circuit, InputState } from './format.ts';

export interface ArbitraryOptions {
  maxParts?: number;
  maxWires?: number;
  /** Bend and body coordinates on a 1/16 grid (links round to it). */
  grid?: boolean;
  maxBends?: number;
}

const HOLES = allHoleKeys();

export function arbitraryCircuit(
  catalog: Catalog,
  o: ArbitraryOptions = {},
): fc.Arbitrary<Circuit> {
  const variants = catalog.variants().filter((e) => !e.def.hidden);
  const coord = o.grid
    ? fc.integer({ min: -40 * 16, max: 80 * 16 }).map((n) => n / 16)
    : // JSON has no -0, and the app never makes one.
      fc.double({ min: -40, max: 80, noNaN: true, noDefaultInfinity: true }).map((x) => x + 0);
  const point = fc.record({ x: coord, y: coord });
  const partSeed = fc.record({
    variant: fc.nat({ max: variants.length - 1 }),
    rotation: fc.constantFrom(0 as const, 90 as const, 180 as const, 270 as const),
    unplugged: fc.array(fc.boolean(), { maxLength: 4 }),
    body: fc.option(point, { nil: undefined }),
    bodySide: fc.option(fc.constantFrom(1 as const, -1 as const), { nil: undefined }),
    inputPicks: fc.array(fc.nat(), { minLength: 2, maxLength: 2 }),
    setInputs: fc.boolean(),
  });
  const wireSeed = fc.record({
    color: fc.constantFrom(...WIRE_COLORS),
    bends: fc.array(point, { maxLength: o.maxBends ?? 4 }),
    routed: fc.option(fc.boolean(), { nil: undefined }),
  });
  return fc
    .record({
      name: fc.string({ minLength: 1, maxLength: 60 }).filter((s) => s.trim() === s && s !== ''),
      splitRails: fc.boolean(),
      parts: fc.array(partSeed, { maxLength: o.maxParts ?? 60 }),
      wires: fc.array(wireSeed, { maxLength: o.maxWires ?? 80 }),
      holeOrder: fc.shuffledSubarray(HOLES, { minLength: HOLES.length }),
      meterMode: fc.constantFrom('off' as const, 'V' as const, 'A' as const, 'ohm' as const),
      probes: fc.tuple(fc.option(fc.constantFrom(...HOLES)), fc.option(fc.constantFrom(...HOLES))),
    })
    .map((s) => {
      let next = 0;
      const take = (): HoleKey | null => s.holeOrder[next++] ?? null;
      const parts: Record<string, PlacedPart> = {};
      const wires: Record<string, Wire> = {};
      const inputs: InputState = {};
      const labels = new Map<string, number>();
      s.parts.forEach((ps, i) => {
        const e = variants[ps.variant];
        if (!e) return;
        const def = e.def;
        const id = `p${i + 1}`;
        const n = (labels.get(def.labelPrefix) ?? 0) + 1;
        labels.set(def.labelPrefix, n);
        const pinHoles: Record<string, HoleKey | null> = {};
        def.pins.forEach((pin, k) => {
          pinHoles[pin.id] = ps.unplugged[k] ? null : take();
        });
        const part: PlacedPart = {
          id,
          defId: e.variant.defId,
          label: `${def.labelPrefix}${n}`,
          rotation: ps.rotation,
          pinHoles,
        };
        if (ps.body) part.body = ps.body;
        if (ps.bodySide !== undefined) part.bodySide = ps.bodySide;
        parts[id] = part;
        if (ps.setInputs && def.inputs?.length) {
          const values: Record<string, boolean | string | number> = {};
          def.inputs.forEach((d, k) => {
            const pick = ps.inputPicks[k % 2] ?? 0;
            values[d.key] =
              d.type === 'boolean'
                ? pick % 2 === 1
                : d.type === 'enum'
                  ? (d.values[pick % d.values.length] ?? d.default)
                  : inputFromIndex(d, pick);
          });
          inputs[id] = values;
        }
      });
      s.wires.forEach((ws, i) => {
        const from = take();
        const to = take();
        if (!from || !to) return;
        const id = `w${i + 1}`;
        const w: Wire = { id, from, to, color: ws.color, bendPoints: ws.bends };
        if (ws.routed !== undefined) w.routed = ws.routed;
        wires[id] = w;
      });
      return {
        name: s.name,
        doc: { schemaVersion: 1 as const, board: { splitRails: s.splitRails }, parts, wires },
        inputs,
        meter: {
          mode: s.meterMode,
          red: s.meterMode === 'off' ? null : s.probes[0],
          black: s.meterMode === 'off' ? null : s.probes[1],
        },
      };
    });
}
