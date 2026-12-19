import { describe, expect, it } from 'vitest';
import { catalog } from '../catalog/index.ts';
import { registeredVisualKinds, visualFor } from './visualRegistry.ts';

describe('visual registry', () => {
  it('REQ-CMP-010, REQ-LAY-001: every part kind shown in the bin has a visual that declares its body', () => {
    const shown = catalog
      .kinds()
      .filter((d) => !d.hidden)
      .map((d) => d.kind)
      .sort();
    expect(shown).toEqual([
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
    for (const kind of shown) expect(visualFor(kind)?.kind).toBe(kind);
    expect(registeredVisualKinds()).toEqual(shown);
    // Every visual says where its body is (REQ-LAY-001, ADR-014).
    for (const kind of shown) expect(typeof visualFor(kind)?.bodyRects, kind).toBe('function');
  });
});

/** Every element and text node of an icon, as plain data, for comparing icons. */
const treeOf = (n: unknown): unknown => {
  if (Array.isArray(n)) return n.map(treeOf);
  if (!n || typeof n !== 'object') return n ?? null;
  const v = n as { type: unknown; props: Record<string, unknown> };
  const { children, ...props } = v.props;
  return { type: String(v.type), props, children: treeOf(children) };
};
/** The text an icon draws. */
const textOf = (n: unknown): string => {
  if (Array.isArray(n)) return n.map(textOf).join('');
  if (typeof n === 'string' || typeof n === 'number') return String(n);
  if (!n || typeof n !== 'object') return '';
  return textOf((n as { props: { children?: unknown } }).props.children);
};
const iconOf = (defId: string) => {
  const e = catalog.variant(defId);
  if (!e.ok) throw new Error(defId);
  const { def, variant } = e.value;
  const draw = visualFor(def.kind)?.binIcon;
  if (!draw) throw new Error(`no bin icon for ${def.kind}`);
  return draw({ swatch: variant.swatch, text: variant.icon });
};

describe('bin icons', () => {
  const shown = catalog.kinds().filter((d) => !d.hidden);

  it('REQ-INT-001, REQ-INT-003, REQ-CMP-012…020: every part kind in the bin draws its own icon', () => {
    for (const def of shown) {
      const draw = visualFor(def.kind)?.binIcon;
      expect(typeof draw, def.kind).toBe('function');
      // Something to see: at least two shapes, not a lone placeholder square.
      const shapes = JSON.stringify(treeOf(draw!({}))).match(/"type":"(rect|circle|path|line)"/g);
      expect(shapes?.length ?? 0, def.kind).toBeGreaterThanOrEqual(2);
    }
  });

  it('REQ-INT-001, REQ-CMP-013, REQ-CMP-014, REQ-CMP-015, REQ-CMP-018: the icon follows the chosen variant', () => {
    // Every kind whose variants carry a look (colors or printed text) draws each differently.
    // The fuse's value isn't printed on its glass, so its three icons are alike.
    const looked = shown.filter(
      (d) => d.variants.length > 1 && d.variants.every((v) => v.swatch ?? v.icon),
    );
    expect(looked.map((d) => d.kind).sort()).toEqual([
      'battery',
      'capacitor-ceramic',
      'capacitor-electrolytic',
      'led',
      'potentiometer',
      'resistor',
      'zener',
    ]);
    for (const def of looked) {
      const drawn = def.variants.map((v) => JSON.stringify(treeOf(iconOf(v.defId))));
      expect(new Set(drawn).size, def.kind).toBe(def.variants.length);
    }
    // The value printed on the part is the one on its icon.
    expect(textOf(iconOf('cap-ceramic-104'))).toBe('104');
    expect(textOf(iconOf('cap-ceramic-472'))).toBe('472');
    expect(textOf(iconOf('cap-elec-100u'))).toBe('100µ');
    expect(textOf(iconOf('cap-elec-4.7u'))).toBe('4.7µ');
    expect(textOf(iconOf('zener-5v1'))).toBe('5V1');
    expect(textOf(iconOf('zener-3v3'))).toBe('3V3');
    expect(textOf(iconOf('pot-10k'))).toBe('10k');
    expect(textOf(iconOf('pot-100k'))).toBe('100k');
    expect(textOf(iconOf('battery-aa4'))).toBe('6V');
  });

  it('REQ-INT-001: icon text stays short enough to read at bin size', () => {
    for (const def of shown)
      for (const v of def.variants)
        expect(textOf(iconOf(v.defId)).length, v.defId).toBeLessThanOrEqual(5);
  });
});
