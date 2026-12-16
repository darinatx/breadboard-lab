import { describe, expect, it } from 'vitest';
import { catalog } from '../catalog/index.ts';
import { normalizeToken, searchParts } from './search.ts';

const kinds = () => catalog.kinds();

describe('parts search', () => {
  it('REQ-INT-002: "470" finds the resistor with 470 Ω preselected', () => {
    const hits = searchParts(kinds(), '470');
    expect(hits.map((h) => h.def.kind)).toEqual(['resistor']);
    expect(hits[0]?.variant?.defId).toBe('resistor-470');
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
    expect(searchParts(kinds(), '10kΩ')[0]?.variant?.defId).toBe('resistor-10000');
  });

  it('REQ-INT-001: an empty query lists the seven shown kinds and no hidden parts', () => {
    expect(
      searchParts(kinds(), '')
        .map((h) => h.def.kind)
        .sort(),
    ).toEqual(['battery', 'diode', 'fuse', 'led', 'pushbutton', 'resistor', 'slide-switch']);
  });
});
