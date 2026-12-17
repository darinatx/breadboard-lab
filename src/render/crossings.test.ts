import { describe, expect, it } from 'vitest';
import { circuit } from '../circuit/builder.ts';
import { crossingsOf } from './crossings.ts';

describe('crossings (design §5)', () => {
  it('REQ-LAY-009: where two wires cross, the later one gets an outline there', () => {
    const doc = circuit().wire('a10', 'e10').wire('c8', 'c12').build(); // a plus sign at c10
    expect(crossingsOf(doc)).toEqual([
      { wireId: 'W2', at: { x: 10, y: 12 }, along: { x: 1, y: 0 }, half: 0.21 },
    ]);
  });

  it('REQ-LAY-009: the outline only covers the lower wire: longer at a slant, capped when shallow', () => {
    // The lower wire runs down column 10; e8 → a12 crosses it at 45°: (0.15 + 0.06) / sin 45°.
    const slant = circuit().wire('a10', 'j10').wire('e8', 'a12').build();
    expect(crossingsOf(slant)[0]?.half).toBeCloseTo(0.21 * Math.SQRT2, 5);
    // j9 → a11 runs nearly alongside it: capped.
    const shallow = circuit().wire('a10', 'j10').wire('j9', 'a11').build();
    expect(crossingsOf(shallow)[0]?.half).toBe(0.6);
  });

  it('REQ-LAY-009: wires that only meet end to end, or never meet, have no outline', () => {
    const apart = circuit().wire('a10', 'e10').wire('a20', 'e20').build();
    expect(crossingsOf(apart)).toEqual([]);
    const bent = circuit().wire('a10', 'c10').build();
    const w = bent.wires.W1;
    if (w) w.bendPoints = [{ x: 10, y: 12 }];
    expect(crossingsOf(bent)).toEqual([]); // one wire never crosses itself here
  });

  it('REQ-LAY-009: every crossing of a bent wire is found', () => {
    const doc = circuit().wire('a5', 'a15').wire('e7', 'e13').build();
    const w = doc.wires.W2;
    if (w)
      w.bendPoints = [
        { x: 7, y: 15 },
        { x: 13, y: 15 },
      ]; // a U under row a
    // W2 goes from e7 down to y 15, across, and back up: it crosses W1 (y 14) twice.
    expect(crossingsOf(doc).map((c) => c.at)).toEqual([
      { x: 7, y: 14 },
      { x: 13, y: 14 },
    ]);
  });
});
