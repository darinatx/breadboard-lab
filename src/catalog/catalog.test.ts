import { describe, expect, it } from 'vitest';
import { circuit } from '../circuit/builder.ts';
import { solveDoc } from '../../tests/helpers/sim.ts';
import { testCatalog } from '../../tests/helpers/testCatalog.ts';
import { createCatalog } from './catalog.ts';
import { catalog } from './index.ts';

const KINDS = [
  'battery',
  'bench-supply',
  'capacitor-ceramic',
  'capacitor-electrolytic',
  'diode',
  'fuse',
  'ldr',
  'led',
  'meter',
  'ohmmeter',
  'potentiometer',
  'pushbutton',
  'resistor',
  'slide-switch',
  'thermistor',
  'usb-supply',
  'zener',
];

describe('catalog', () => {
  it('REQ-CMP-001, REQ-CMP-012, REQ-CMP-013…020: every part kind is a discovered part folder', () => {
    expect(
      catalog
        .kinds()
        .map((k) => k.kind)
        .sort(),
    ).toEqual(KINDS);
    expect(catalog.problems).toEqual([]);
  });

  it('REQ-CMP-002: a fixture part folder is registered in the test catalog with no other change', () => {
    expect(testCatalog.problems).toEqual([]);
    const entry = testCatalog.variant('ohmic-test-250');
    expect(entry.ok && entry.value.def.kind).toBe('ohmic-test');
  });

  it('REQ-CMP-002: the fixture part obeys Ohm’s law within 0.1%', () => {
    const s = solveDoc(
      circuit()
        .part('B1', 'battery-9v', { '+': 'top+:1', '-': 'top-:1' })
        .part('X1', 'ohmic-test-250', { x: 'top+:5', y: 'top-:5' })
        .build(),
    );
    const vt = s.parts['B1']?.outputs['terminalVoltage'] as number;
    expect(Math.abs((s.parts['X1']?.current ?? 0) / (vt / 250) - 1)).toBeLessThan(1e-3);
  });

  it('REQ-CMP-002: the fixture part is not in the app catalog', () => {
    expect(catalog.variant('ohmic-test-250').ok).toBe(false);
  });

  it('REQ-CMP-002: unknown defIds and kinds return errors, never throw', () => {
    expect(catalog.variant('nope')).toEqual({
      ok: false,
      error: { code: 'unknown-def', defId: 'nope' },
    });
    expect(catalog.def('nope')).toEqual({
      ok: false,
      error: { code: 'unknown-kind', kind: 'nope' },
    });
    expect(catalog.model('nope').ok).toBe(false);
  });

  it('REQ-CMP-003: mismatched folders, missing files and duplicate ids are reported', () => {
    const def = catalog.def('resistor');
    const model = catalog.model('resistor');
    if (!def.ok || !model.ok) throw new Error('resistor missing');
    const c = createCatalog(
      { '../parts/wrong/def.ts': def.value, '../parts/resistor/def.ts': def.value },
      {
        '../parts/resistor/model.ts': model.value,
        '../parts/orphan/model.ts': { ...model.value, kind: 'orphan' },
      },
    );
    expect(c.problems.some((p) => p.includes('does not match folder "wrong"'))).toBe(true);
    expect(c.problems.some((p) => p.includes('duplicate kind'))).toBe(true);
    expect(c.problems.some((p) => p.includes('"orphan" has no def.ts'))).toBe(true);
  });
});
