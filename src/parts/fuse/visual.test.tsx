import { describe, expect, it } from 'vitest';
import { byAttr, renderPart } from '../../../tests/helpers/visual.ts';

const pins = { '1': { x: 0, y: 0 }, '2': { x: 4, y: 0 } };

describe('fuse visual', () => {
  it('REQ-FAIL-010, REQ-FAIL-012: a blown fuse has blackened glass and a gap in its wire', () => {
    const intact = renderPart('fuse-250ma', pins);
    expect(byAttr(intact, 'data-fuse-wire', 'intact')).toHaveLength(1);
    const blown = renderPart('fuse-250ma', pins, { damage: { kind: 'blown', at: 1 } });
    expect(byAttr(blown, 'data-fuse-wire', 'intact')).toHaveLength(0);
    expect(byAttr(blown, 'data-fuse-wire', 'gap')).toHaveLength(2);
    expect(byAttr(blown, 'data-damage', 'blown')).toHaveLength(1);
    expect(String(blown[0]?.props['aria-label'])).toMatch(/, damaged$/);
  });
});
