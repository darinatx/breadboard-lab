import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { allHoleKeys } from '../board/keys.ts';
import type { CircuitDocument, InputValue, PlacedPart, Wire } from '../circuit/document.ts';
import { kcl } from '../../tests/helpers/sim.ts';
import { testCatalog } from '../../tests/helpers/testCatalog.ts';
import { createEngine } from './engine.ts';
import type { SimSnapshot } from './snapshot.ts';

const SEED = 20261214;
const RUNS = 1000;

// A small pool of holes makes collisions (shared nodes, shorts, loops) common.
const ALL = allHoleKeys();
const POOL = [
  'top+:1',
  'top-:1',
  'top+:30',
  'top-:30',
  'bottom+:7',
  'bottom-:7',
  ...ALL.filter((_, i) => i % 23 === 0),
];
const hole = fc.oneof(
  { weight: 12, arbitrary: fc.constantFrom(...POOL) },
  { weight: 2, arbitrary: fc.constantFrom(...ALL) },
  { weight: 1, arbitrary: fc.constant(null) },
  { weight: 1, arbitrary: fc.constantFrom('z9', 'a0', 'top+:51', '', 'k10') },
);
// Pick a kind first, then a variant, so batteries are as common as resistors.
const KINDS = testCatalog.kinds();

const partArb = fc.record({
  kind: fc.integer({ min: 0, max: KINDS.length - 1 }),
  variant: fc.nat(),
  holes: fc.array(hole, { minLength: 4, maxLength: 4 }),
  // Sliders get numbers, including ones far outside their range (REQ-SIM-024).
  inputs: fc.array(
    fc.oneof(
      fc.boolean(),
      fc.constantFrom('a', 'b'),
      fc.double({ min: -1e6, max: 1e6, noNaN: true }),
      fc.constantFrom(0, 1, 15, 100, -20),
    ),
    {
      minLength: 2,
      maxLength: 2,
    },
  ),
});
const docArb = fc.record({
  splitRails: fc.boolean(),
  parts: fc.array(partArb, { maxLength: 40 }),
  wires: fc.array(fc.tuple(hole, hole), { maxLength: 40 }),
});

type Gen = typeof docArb extends fc.Arbitrary<infer T> ? T : never;

function toDoc(g: Gen): { doc: CircuitDocument; inputs: [string, string, InputValue][] } {
  const parts: Record<string, PlacedPart> = {};
  const inputs: [string, string, InputValue][] = [];
  g.parts.forEach((p, k) => {
    const def = KINDS[p.kind];
    const variant = def?.variants[p.variant % def.variants.length];
    if (!def || !variant) return;
    const e = { def, variant };
    const id = `P${String(k).padStart(2, '0')}`;
    const pinHoles: Record<string, string | null> = {};
    e.def.pins.forEach((pin, i) => (pinHoles[pin.id] = p.holes[i] ?? null));
    parts[id] = { id, defId: e.variant.defId, label: id, rotation: 0, pinHoles };
    (e.def.inputs ?? []).forEach((inp, i) => inputs.push([id, inp.key, p.inputs[i] ?? false]));
  });
  const wires: Record<string, Wire> = {};
  g.wires.forEach(([from, to], k) => {
    if (from !== null && to !== null) {
      wires[`W${k}`] = { id: `W${k}`, from, to, color: 'green', bendPoints: [] };
    }
  });
  return { doc: { schemaVersion: 1, board: { splitRails: g.splitRails }, parts, wires }, inputs };
}

describe('fuzz', () => {
  it('REQ-SIM-009, REQ-SIM-008: 1,000 random circuits never throw, stay finite, solve < 200 ms, and keep KCL when ok', () => {
    let slowest = 0;
    let ok = 0;
    const statuses: Record<string, number> = {};
    fc.assert(
      fc.property(docArb, (g) => {
        const { doc, inputs } = toDoc(g);
        const engine = createEngine(testCatalog);
        const t0 = performance.now();
        engine.load(doc, 1);
        for (const [id, key, value] of inputs) engine.setInput(id, key, value, 1);
        const s = engine.solve();
        const ms = performance.now() - t0;
        statuses[s.status] = (statuses[s.status] ?? 0) + 1;
        slowest = Math.max(slowest, ms);
        expect(ms).toBeLessThan(200);
        expect(s.nodeVoltages.every(Number.isFinite)).toBe(true);
        for (const p of Object.values(s.parts)) {
          expect(Number.isFinite(p.current) && Number.isFinite(p.power)).toBe(true);
          expect(Object.values(p.pinVoltages).every(Number.isFinite)).toBe(true);
          expect(Object.values(p.pinCurrents).every(Number.isFinite)).toBe(true);
          for (const o of Object.values(p.outputs))
            if (typeof o === 'number') expect(Number.isFinite(o)).toBe(true);
        }
        expect(Object.keys(s.parts).sort()).toEqual(Object.keys(doc.parts).sort());
        if (s.status === 'ok') {
          ok++;
          const { residual, tol } = kcl(doc, s);
          expect(residual).toBeLessThan(tol);
        }
      }),
      { seed: SEED, numRuns: RUNS, verbose: true },
    );
    // Make sure the generator produces real circuits, not just empty ones.
    expect(ok).toBeGreaterThan(RUNS / 4);
    console.info(
      `fuzz: seed ${SEED}, ${RUNS} runs, ${JSON.stringify(statuses)}, slowest solve ${slowest.toFixed(1)} ms`,
    );
  }, 120_000);

  /** Every number in a snapshot, including the scope's columns and readouts. */
  function allFinite(s: SimSnapshot): boolean {
    if (!s.nodeVoltages.every(Number.isFinite)) return false;
    for (const p of Object.values(s.parts)) {
      if (!Number.isFinite(p.current) || !Number.isFinite(p.power)) return false;
      if (!Object.values(p.pinVoltages).every(Number.isFinite)) return false;
      if (!Object.values(p.pinCurrents).every(Number.isFinite)) return false;
      for (const o of Object.values(p.outputs))
        if (typeof o === 'number' && !Number.isFinite(o)) return false;
    }
    for (const ch of s.scope?.channels ?? []) {
      if (!ch) continue;
      for (let i = 0; i < ch.min.length; i++)
        if (Number.isNaN(ch.min[i]) || Number.isNaN(ch.max[i])) return false;
      for (const v of Object.values(ch.readouts))
        if (typeof v === 'number' && !Number.isFinite(v)) return false;
    }
    return true;
  }

  it('REQ-SIM-024, REQ-SIM-009: 300 random circuits with capacitors, sensors, Zeners and supplies run 20 ms stepped, with the scope on, and never throw or show NaN', () => {
    let stepped = 0;
    fc.assert(
      fc.property(docArb, fc.constantFrom(...POOL), (g, probe) => {
        const { doc, inputs } = toDoc(g);
        const engine = createEngine(testCatalog);
        engine.load(doc, 1);
        engine.setDamageEnabled(true);
        for (const [id, key, value] of inputs) engine.setInput(id, key, value, 1);
        engine.setScope({
          channels: [
            { probe, on: true },
            { probe: 'a10', on: true },
          ],
          ground: 'top-:1',
          timePerDiv: 0.001,
          trigger: { mode: 'auto', source: 0, edge: 'rise', level: 1 },
          armed: 0,
        });
        engine.setPowered(true, 1);
        for (let k = 0; k < 4; k++) engine.run(0.005);
        const s = engine.solve();
        if ((s.step ?? 0) > 0) stepped++;
        expect(allFinite(s)).toBe(true);
        expect(s.simTime).toBeCloseTo(0.02, 9);
        // A slider moved mid-run, then Stop: still finite.
        const slider = inputs.find(([, , v]) => typeof v === 'number');
        if (slider) engine.setInput(slider[0], slider[1], 50, 2);
        engine.run(0.005);
        engine.setPowered(false, 3);
        expect(allFinite(engine.solve())).toBe(true);
      }),
      { seed: SEED + 1, numRuns: 300 },
    );
    // Make sure the stepped path is really exercised.
    expect(stepped).toBeGreaterThan(30);
    console.info(`transient fuzz: ${stepped} of 300 circuits took the stepped path`);
  }, 300_000);
});
