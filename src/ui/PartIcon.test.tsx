import { describe, expect, it } from 'vitest';
import { expand, findAll } from '../../tests/helpers/visual.ts';
import { PartIcon } from './PartIcon.tsx';

const fills = (kind: string, swatch?: readonly string[]) =>
  findAll(
    expand(<PartIcon kind={kind} swatch={swatch} />),
    (e) => e.props['fill'] !== undefined,
  ).map((e) => String(e.props['fill']));

describe('PartIcon', () => {
  it("REQ-INT-001: the bin icon is drawn in the chosen value: a resistor's bands, an LED's color", () => {
    // 1 kΩ: brown, black, red, gold.
    const bands = ['#7a4a24', '#111111', '#d32f2f', '#c9a227'];
    expect(fills('resistor', bands)).toEqual(expect.arrayContaining(bands));
    expect(fills('led', ['#33cc33'])).toContain('#33cc33');
    // Without a chosen value it still draws its usual picture.
    expect(fills('resistor').length).toBeGreaterThan(0);
  });

  it("REQ-INT-001: the battery icon shows the chosen battery's voltage, not a fixed 9V", () => {
    // The visual helper drops text nodes, so walk the raw tree for <text> children.
    const textOf = (n: unknown): string => {
      if (Array.isArray(n)) return n.map(textOf).join('');
      if (!n || typeof n !== 'object') return '';
      const v = n as { type: unknown; props: { children?: unknown } };
      const kids = v.props.children;
      if (v.type === 'text') return Array.isArray(kids) ? kids.join('') : String(kids ?? '');
      return textOf(kids);
    };
    const text = (icon?: string) => textOf(PartIcon({ kind: 'battery', text: icon }));
    expect(text('6V')).toBe('6V');
    expect(text('9V')).toBe('9V');
  });

  it("REQ-INT-001, REQ-INT-003: a kind with no icon of its own gets a neutral chip, not another part's picture", () => {
    const els = expand(<PartIcon kind="no-such-kind" />);
    expect(findAll(els, (e) => e.props['data-fallback'] === 'true')).toHaveLength(1);
    // A real kind draws its own icon instead.
    expect(
      findAll(
        expand(<PartIcon kind="zener" text="5V1" />),
        (e) => e.props['data-fallback'] === 'true',
      ),
    ).toHaveLength(0);
  });
});
