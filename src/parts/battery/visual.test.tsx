import { describe, expect, it } from 'vitest';
import { byAttr, findAll, renderPart } from '../../../tests/helpers/visual.ts';
import { BOARD_BOUNDS } from '../../board/geometry.ts';

const pins = { '+': { x: 0, y: 0 }, '-': { x: 0, y: 1 } };

describe('battery visual', () => {
  it('REQ-FAIL-008: an overloaded battery shimmers with heat', () => {
    const hot = renderPart('battery-9v', pins, { reading: { load: 36, heat: 0.4 } });
    expect(byAttr(hot, 'data-hot', 'true')).toHaveLength(1);
    const ok = renderPart('battery-9v', pins, { reading: { load: 0.2, heat: 0.1 } });
    expect(byAttr(ok, 'data-hot', 'true')).toHaveLength(0);
  });

  it('REQ-FAIL-008, REQ-FAIL-012: an overheated battery has a scorched case', () => {
    const els = renderPart('battery-9v', pins, { damage: { kind: 'overheated', at: 1 } });
    expect(byAttr(els, 'data-damage', 'overheated')).toHaveLength(1);
    expect(String(els[0]?.props['aria-label'])).toMatch(/, damaged$/);
  });

  it('REQ-CMP-011: with no stored body, the body is drawn off the board beyond its rails', () => {
    const box = (pins: Record<string, { x: number; y: number }>) => {
      const rect = findAll(renderPart('battery-9v', pins), (e) => e.type === 'rect')[0]!;
      const y = Number(rect.props['y']);
      return { top: y, bottom: y + Number(rect.props['height']) };
    };
    // Lower rails (bottom+ y = 17, bottom- y = 16): below the board, not over rows a and b.
    expect(box({ '+': { x: 5, y: 17 }, '-': { x: 5, y: 16 } }).top).toBeGreaterThan(
      BOARD_BOUNDS.maxY,
    );
    // Upper rails: above the board.
    expect(box(pins).bottom).toBeLessThan(BOARD_BOUNDS.minY);
  });
});
