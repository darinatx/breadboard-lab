import { describe, expect, it } from 'vitest';
import { catalog } from '../catalog/index.ts';
import { binGroups, binName } from './binGroups.ts';
import { searchParts } from './search.ts';

const hits = (q = '') => searchParts(catalog.kinds(), q);

describe('parts bin groups', () => {
  it('REQ-INT-001, REQ-CMP-013, REQ-CMP-014: the capacitors have their own group right after Passive', () => {
    expect(binGroups(hits()).map((g) => [g.title, g.hits.map((h) => h.def.kind)])).toEqual([
      ['Power', ['battery', 'bench-supply', 'usb-supply']],
      ['Passive', ['potentiometer', 'resistor']],
      ['Capacitors', ['capacitor-ceramic', 'capacitor-electrolytic']],
      ['Protection', ['fuse']],
      ['Semiconductors', ['diode', 'led', 'zener']],
      ['Input', ['ldr', 'pushbutton', 'slide-switch', 'thermistor']],
    ]);
  });

  it('REQ-INT-001: every shown kind is in exactly one group', () => {
    const shown = hits().map((h) => h.def.kind);
    const grouped = binGroups(hits()).flatMap((g) => g.hits.map((h) => h.def.kind));
    expect(grouped.sort()).toEqual([...shown].sort());
  });

  it('REQ-INT-001: under Capacitors the rows read "Ceramic" and "Electrolytic"; the full names stay', () => {
    const def = (k: string) => {
      const r = catalog.def(k);
      if (!r.ok) throw new Error(k);
      return r.value;
    };
    expect(binName(def('capacitor-ceramic'))).toBe('Ceramic');
    expect(binName(def('capacitor-electrolytic'))).toBe('Electrolytic');
    expect(def('capacitor-ceramic').name).toBe('Ceramic capacitor');
    expect(def('capacitor-electrolytic').name).toBe('Electrolytic capacitor');
    // Parts without a bin name show their name.
    expect(binName(def('resistor'))).toBe('Resistor');
  });

  it('REQ-INT-002: searching "capacitor" still finds both capacitors', () => {
    expect(
      hits('capacitor')
        .map((h) => h.def.kind)
        .sort(),
    ).toEqual(['capacitor-ceramic', 'capacitor-electrolytic']);
    expect(binGroups(hits('capacitor')).map((g) => g.title)).toEqual(['Capacitors']);
  });
});
