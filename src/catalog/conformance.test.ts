import { describe, expect, it } from 'vitest';
import { circuit } from '../circuit/builder.ts';
import type { InputMap } from '../circuit/document.ts';
import { kcl, solveDoc } from '../../tests/helpers/sim.ts';
import { testCatalog } from '../../tests/helpers/testCatalog.ts';
import { ratingsOf, separatePinsOf } from './define.ts';

const kinds = testCatalog.kinds().map((d) => [d.kind, d] as const);
const variants = testCatalog.variants().map((e) => [e.variant.defId, e] as const);

describe('part conformance (every registered part)', () => {
  it('REQ-CMP-003: the catalog has no problems and defIds are unique', () => {
    expect(testCatalog.problems).toEqual([]);
    const ids = testCatalog.variants().map((e) => e.variant.defId);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it.each(kinds)(
    'REQ-CMP-001, REQ-CMP-003: %s has a def and model with matching kind',
    (kind, def) => {
      const model = testCatalog.model(kind);
      expect(model.ok && model.value.kind).toBe(def.kind);
      expect(def.name.length).toBeGreaterThan(0);
      expect(def.description.length).toBeGreaterThan(0);
      expect(def.pins.length).toBeGreaterThanOrEqual(2);
      expect(def.variants.length).toBeGreaterThan(0);
    },
  );

  it.each(kinds)(
    'REQ-CMP-011: %s declares a label prefix and a footprint for every pin',
    (_kind, def) => {
      expect(def.labelPrefix).toMatch(/^[A-Z]+$/);
      expect(Object.keys(def.footprint).sort()).toEqual(def.pins.map((p) => p.id).sort());
      expect(def.footprint[def.pins[0]?.id ?? '']).toEqual({ dx: 0, dy: 0 });
    },
  );

  it.each(kinds.filter(([, d]) => !d.hidden))(
    'REQ-LES-014: %s names its separate pins with real pin ids',
    (_kind, def) => {
      const sep = separatePinsOf(def);
      const ids = def.pins.map((p) => p.id);
      for (const [a, b] of sep?.pairs ?? []) {
        expect(ids).toContain(a);
        expect(ids).toContain(b);
        expect(a).not.toBe(b);
      }
      // Every two-pin part is covered; the pushbutton names its channel rule.
      if (def.pins.length === 2) expect(sep?.mistake).toBe('one-strip');
      if (def.kind === 'pushbutton') expect(sep?.mistake).toBe('not-across-channel');
    },
  );

  it.each(kinds.filter(([, d]) => !d.hidden))(
    'REQ-INT-001: %s gives every variant a short bin label and a valid default',
    (_kind, def) => {
      for (const v of def.variants) expect(v.short?.length ?? 0).toBeGreaterThan(0);
      if (def.defaultVariant)
        expect(def.variants.map((v) => v.defId)).toContain(def.defaultVariant);
      for (const v of def.variants)
        for (const c of v.swatch ?? []) expect(c).toMatch(/^#[0-9a-f]{6}$/i);
    },
  );

  it.each(variants)('REQ-CMP-003: %s model terminals match its pins; params finite', (_id, e) => {
    for (const v of Object.values(e.variant.params))
      if (typeof v === 'number') expect(Number.isFinite(v)).toBe(true);
    const model = testCatalog.model(e.def.kind);
    if (!model.ok) throw new Error('no model');
    const device = model.value.create(e.variant.params);
    const inputSets: InputMap[] = [
      {},
      ...(e.def.inputs ?? []).flatMap((i): InputMap[] =>
        i.type === 'boolean'
          ? [{ [i.key]: true }]
          : i.type === 'enum'
            ? i.values.map((v) => ({ [i.key]: v }))
            : [i.min, (i.min + i.max) / 2, i.max].map((v) => ({ [i.key]: v })),
      ),
    ];
    for (const inputs of inputSets) {
      for (const [a, b] of device.paths(inputs)) {
        expect(a).toBeLessThan(e.def.pins.length);
        expect(b).toBeLessThan(e.def.pins.length);
      }
    }
  });

  it.each(variants)(
    'REQ-CMP-003: %s solves across 9 V through 1 kΩ with finite values and KCL',
    (_id, e) => {
      const pins = e.def.pins;
      const first = pins[0]?.id ?? '';
      const last = pins[pins.length - 1]?.id ?? '';
      // First pin in strip 30, last in strip 40, any middle pins in their own strips.
      const holes: Record<string, string> = {};
      pins.forEach(
        (p, i) => (holes[p.id] = p.id === first ? 'a30' : p.id === last ? 'a40' : `a${31 + i}`),
      );
      const doc = circuit()
        .part('B0', 'battery-9v', { '+': 'top+:1', '-': 'top-:1' })
        .part('R0', 'resistor-1000', { '1': 'top+:5', '2': 'b30' })
        .part('P1', e.variant.defId, holes)
        .wire('b40', 'top-:40')
        .build();
      const s = solveDoc(doc);
      expect(s.status).toBe('ok');
      const p = s.parts['P1'];
      for (const x of [
        p?.current,
        p?.power,
        ...Object.values(p?.pinVoltages ?? {}),
        ...Object.values(p?.pinCurrents ?? {}),
      ]) {
        expect(Number.isFinite(x)).toBe(true);
      }
      const { residual } = kcl(doc, s);
      expect(residual).toBeLessThan(1e-9);
    },
  );

  it.each(variants.filter(([, e]) => !e.def.hidden))(
    'REQ-FAIL-001: %s has a continuous rating, and valid thermal and failure data',
    (_id, e) => {
      const r = ratingsOf(e.def, e.variant);
      // Capacitors are rated by voltage alone (REQ-FAIL-020).
      expect(
        (r.maxCurrent ?? 0) > 0 || (r.maxPower ?? 0) > 0 || (r.maxWorkingVoltage ?? 0) > 0,
      ).toBe(true);
      for (const v of Object.values(r)) expect(v).toBeGreaterThan(0);
      if (e.def.thermal) expect(e.def.thermal.tau).toBeGreaterThan(0);
      const effect = e.def.failure?.effect;
      if (effect && effect !== 'open' && effect !== 'model')
        for (const [k, f] of Object.entries(effect.scale)) {
          expect(typeof e.variant.params[k], `${k} is a numeric param`).toBe('number');
          expect(f).toBeGreaterThan(0);
        }
    },
  );

  it('REQ-FAIL-001: ratings match the approved values', () => {
    const r = (id: string) => {
      const e = testCatalog.variant(id);
      if (!e.ok) throw new Error(id);
      return ratingsOf(e.value.def, e.value.variant);
    };
    for (const id of ['led-red', 'led-green', 'led-blue', 'led-yellow', 'led-white'])
      expect(r(id)).toEqual({ maxCurrent: 0.02, maxReverseVoltage: 5 });
    expect(r('diode-1n4001')).toEqual({ maxCurrent: 1, maxReverseVoltage: 50 });
    expect(r('resistor-470')).toEqual({ maxPower: 0.25 });
    expect(r('battery-9v')).toEqual({ maxCurrent: 1 });
    expect(r('battery-aa2')).toEqual({ maxCurrent: 2 });
    expect(r('battery-aa4')).toEqual({ maxCurrent: 2 });
    expect(r('pushbutton-tactile')).toEqual({ maxCurrent: 0.05 });
    expect(r('slide-switch-spdt')).toEqual({ maxCurrent: 0.3 });
    const cap = (id: string) => {
      const e = testCatalog.variant(id);
      return e.ok ? e.value.variant.params['capacityMah'] : undefined;
    };
    expect([cap('battery-9v'), cap('battery-aa2'), cap('battery-aa4')]).toEqual([500, 2000, 2000]);
  });
});
