import { describe, expect, it } from 'vitest';
import { byAttr, renderPart } from '../../../tests/helpers/visual.ts';

const pins = { '1': { x: 0, y: 0 }, '2': { x: 4, y: 0 } };
const bodyFill = (heat: number) =>
  byAttr(
    renderPart('resistor-100', pins, { reading: { heat } }),
    'data-region',
    'body',
  )[0]?.children.find((c) => String(c.props['class']).includes('part__body--resistor'))?.props[
    'fill'
  ];

describe('resistor visual', () => {
  it('REQ-FAIL-007: the body glows as it heats', () => {
    expect(bodyFill(0)).toBeUndefined();
    expect(bodyFill(0.8)).toMatch(/^rgb\(/);
    expect(bodyFill(0.8)).not.toBe(bodyFill(0.5));
  });

  it('REQ-FAIL-007, REQ-FAIL-012: a burned-out resistor is charred', () => {
    const els = renderPart('resistor-100', pins, { damage: { kind: 'burned-out', at: 1 } });
    expect(byAttr(els, 'data-damage', 'burned-out')).toHaveLength(1);
    expect(String(els[0]?.props['aria-label'])).toMatch(/, damaged$/);
  });
});
