import { describe, expect, it } from 'vitest';
import { catalog } from '../catalog/index.ts';
import { registeredVisualKinds, visualFor } from './visualRegistry.ts';

describe('visual registry', () => {
  it('REQ-CMP-010: every part kind shown in the bin has a visual', () => {
    const shown = catalog
      .kinds()
      .filter((d) => !d.hidden)
      .map((d) => d.kind)
      .sort();
    expect(shown).toEqual([
      'battery',
      'diode',
      'fuse',
      'led',
      'pushbutton',
      'resistor',
      'slide-switch',
    ]);
    for (const kind of shown) expect(visualFor(kind)?.kind).toBe(kind);
    expect(registeredVisualKinds()).toEqual(shown);
  });
});
