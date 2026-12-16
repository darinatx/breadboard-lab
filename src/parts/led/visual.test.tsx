import { describe, expect, it } from 'vitest';
import { byAttr, findAll, renderPart } from '../../../tests/helpers/visual.ts';

const pins = { anode: { x: 0, y: 0 }, cathode: { x: 1, y: 0 } };
const glowR = (brightness: number) =>
  Number(
    byAttr(
      renderPart('led-red', pins, { reading: { outputs: { lit: true, brightness } } }),
      'class',
      'part__glow',
    )[0]?.props['r'],
  );

describe('led visual', () => {
  it('REQ-FAIL-004: past its rating the LED glows bigger and brighter', () => {
    expect(glowR(2)).toBeGreaterThan(glowR(1));
    expect(glowR(1)).toBe(glowR(0.8));
  });

  it('REQ-UI-008: however overloaded, the glow stays under twice its lit size', () => {
    expect(glowR(50)).toBeLessThanOrEqual(2 * glowR(1));
    expect(glowR(50)).toBeLessThanOrEqual(1.5 * glowR(1) + 1e-9);
    expect(glowR(50)).toBeGreaterThan(glowR(1));
  });

  it('REQ-FAIL-004, REQ-FAIL-012: a burned-out LED has a dark lens, no glow, and says so', () => {
    const els = renderPart('led-red', pins, {
      reading: { outputs: { lit: false, brightness: 0 } },
      damage: { kind: 'burned-out', at: 1 },
    });
    expect(byAttr(els, 'data-damage', 'burned-out')).toHaveLength(1);
    expect(byAttr(els, 'class', 'part__glow')).toHaveLength(0);
    expect(String(els[0]?.props['aria-label'])).toMatch(/, damaged$/);
    const healthy = renderPart('led-red', pins);
    expect(String(healthy[0]?.props['aria-label'])).not.toMatch(/damaged/);
  });

  it('REQ-CMP-010: shows which leg is which: + and − signs, a longer anode leg, the flat edge', () => {
    const els = renderPart('led-red', pins);
    const cls = (c: string) => findAll(els, (e) => String(e.props['class'] ?? '').includes(c));
    // A + and a − centered in the gap just beyond each leg's hole (holes are 0.5 square, 1
    // apart), small enough to clear the holes either side.
    const box = (el: (typeof els)[number]) => {
      const n = String(el.props['d'])
        .match(/-?[\d.]+/g)!
        .map(Number);
      const xs = n.filter((_, i) => i % 2 === 0);
      const ys = n.filter((_, i) => i % 2 === 1);
      return {
        minX: Math.min(...xs),
        maxX: Math.max(...xs),
        minY: Math.min(...ys),
        maxY: Math.max(...ys),
      };
    };
    const plus = box(cls('part__sign--plus')[0]!);
    const minus = box(cls('part__sign--minus')[0]!);
    expect((plus.minX + plus.maxX) / 2).toBeCloseTo(-0.5);
    expect((minus.minX + minus.maxX) / 2).toBeCloseTo(1.5);
    for (const b of [plus, minus]) {
      expect(b.maxX - b.minX).toBeLessThanOrEqual(0.4);
      // Clear of the holes either side of the gap (their edges at ±0.25 from each center).
      expect(b.minX).toBeGreaterThan(Math.floor(b.minX) + 0.25);
      expect(b.maxX).toBeLessThan(Math.ceil(b.maxX) - 0.25);
    }
    // The anode leg is longer than the cathode leg, with a bend.
    const legLength = (pin: string) => {
      const leg = byAttr(els, 'data-leg', pin)[0]!;
      const nums = (
        leg.type === 'line'
          ? [leg.props['x1'], leg.props['y1'], leg.props['x2'], leg.props['y2']]
          : String(leg.props['d']).match(/-?[\d.]+/g)!
      ).map(Number);
      let len = 0;
      for (let i = 2; i < nums.length; i += 2)
        len += Math.hypot(nums[i]! - nums[i - 2]!, nums[i + 1]! - nums[i - 1]!);
      return { len, points: nums.length / 2 };
    };
    expect(legLength('anode').len).toBeGreaterThan(legLength('cathode').len * 1.3);
    expect(legLength('anode').points).toBeGreaterThanOrEqual(3);
    // The flat edge is on the cathode's side of the dome.
    const flat = cls('part__led-flat')[0]!;
    expect((Number(flat.props['x1']) + Number(flat.props['x2'])) / 2).toBeGreaterThan(0.5);
  });
});
