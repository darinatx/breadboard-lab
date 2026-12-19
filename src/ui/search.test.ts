import { describe, expect, it } from 'vitest';
import { catalog } from '../catalog/index.ts';
import { normalizeToken, searchParts } from './search.ts';

const kinds = () => catalog.kinds();

describe('parts search', () => {
  it('REQ-INT-002: "470" finds the resistor with 470 Ω preselected', () => {
    const hits = searchParts(kinds(), '470');
    // 470 nF and 470 µF capacitors match too (Phase 7a); the resistor still shows 470 Ω.
    expect(hits.map((h) => h.def.kind).sort()).toEqual([
      'capacitor-ceramic',
      'capacitor-electrolytic',
      'resistor',
    ]);
    expect(hits.find((h) => h.def.kind === 'resistor')?.variant?.defId).toBe('resistor-470');
  });

  it('REQ-INT-002: "green" preselects the green LED; "batt" finds the battery; "zzz" finds nothing', () => {
    const green = searchParts(kinds(), 'green');
    expect(green.map((h) => [h.def.kind, h.variant?.defId])).toEqual([['led', 'led-green']]);
    expect(searchParts(kinds(), 'BATT').map((h) => h.def.kind)).toEqual(['battery']);
    expect(searchParts(kinds(), 'zzz')).toEqual([]);
  });

  it('REQ-INT-002: "4.7k" finds 4.7 kΩ; units and case are ignored', () => {
    expect(normalizeToken('4.7k')).toBe('4700');
    expect(normalizeToken('1M')).toBe('1000000');
    expect(searchParts(kinds(), '4.7k')[0]?.variant?.defId).toBe('resistor-4700');
    // The 10 kΩ pot and thermistor match too (Phase 7a).
    const tenK = searchParts(kinds(), '10kΩ');
    expect(tenK.find((h) => h.def.kind === 'resistor')?.variant?.defId).toBe('resistor-10000');
    expect(tenK.find((h) => h.def.kind === 'potentiometer')?.variant?.defId).toBe('pot-10k');
  });

  it('REQ-INT-001, REQ-CMP-013…020: an empty query lists the shown kinds and no hidden parts', () => {
    expect(
      searchParts(kinds(), '')
        .map((h) => h.def.kind)
        .sort(),
    ).toEqual([
      'battery',
      'bench-supply',
      'capacitor-ceramic',
      'capacitor-electrolytic',
      'diode',
      'fuse',
      'ldr',
      'led',
      'potentiometer',
      'pushbutton',
      'resistor',
      'slide-switch',
      'thermistor',
      'usb-supply',
      'zener',
    ]);
  });
});
