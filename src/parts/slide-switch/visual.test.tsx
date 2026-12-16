import { describe, expect, it } from 'vitest';
import { byAttr, renderPart } from '../../../tests/helpers/visual.ts';

const pins = { a: { x: 0, y: 0 }, common: { x: 1, y: 0 }, b: { x: 2, y: 0 } };
const letter = (els: ReturnType<typeof renderPart>, l: string) => {
  const e = byAttr(els, 'data-letter', l)[0];
  return e && { x: Number(e.props['x']), y: Number(e.props['y']), cls: String(e.props['class']) };
};

describe('slide switch visual', () => {
  it('REQ-CMP-010: shows A and B in the gap just beyond each outer leg', () => {
    const els = renderPart('slide-switch-spdt', pins);
    expect(letter(els, 'A')).toEqual({ x: -0.5, y: 0, cls: 'part__letter' });
    expect(letter(els, 'B')).toEqual({ x: 2.5, y: 0, cls: 'part__letter' });
  });

  it('REQ-CMP-010: the letters follow the legs when the switch is turned', () => {
    const turned = { a: { x: 0, y: 0 }, common: { x: 0, y: 1 }, b: { x: 0, y: 2 } };
    const els = renderPart('slide-switch-spdt', turned);
    expect(letter(els, 'A')).toMatchObject({ x: 0, y: -0.5 });
    expect(letter(els, 'B')).toMatchObject({ x: 0, y: 2.5 });
  });
});
