import { describe, expect, it } from 'vitest';
import { randomBuild } from '../../tests/helpers/randomBuild.ts';
import { holePoint } from '../circuit/geometry.ts';
import { SCENE_LAYERS } from './BoardSvg.tsx';
import { endsOf } from './sceneLayers.tsx';

const at = (name: (typeof SCENE_LAYERS)[number]) => SCENE_LAYERS.indexOf(name);

describe('board layers (design §5)', () => {
  it('REQ-LAY-001: ends are drawn after every wire line and part body', () => {
    expect(at('ends')).toBeGreaterThan(at('wires'));
    expect(at('ends')).toBeGreaterThan(at('parts'));
    expect(at('ends')).toBeGreaterThan(at('markers'));
  });

  it('REQ-LAY-002: the focused item is drawn above every other part, wire and end', () => {
    expect(at('focus')).toBeGreaterThan(at('ends'));
    expect(at('focus')).toBeGreaterThan(at('labels'));
    expect(at('focus')).toBeLessThan(at('probes'));
  });

  it('REQ-LAY-004: row numbers and column letters are drawn after wires, bodies and ends', () => {
    expect(at('labels')).toBeGreaterThan(at('wires'));
    expect(at('labels')).toBeGreaterThan(at('parts'));
    expect(at('labels')).toBeGreaterThan(at('ends'));
  });

  it('REQ-LAY-001: across 200 generated builds, every leg end and wire end is in the ends layer', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const doc = randomBuild(seed);
      const ends = endsOf(doc);
      const key = (p: { x: number; y: number }) => `${p.x},${p.y}`;
      const drawn = new Set(ends.map((e) => key(e.at)));
      for (const part of Object.values(doc.parts))
        for (const hole of Object.values(part.pinHoles)) {
          const p = hole ? holePoint(hole) : null;
          if (p) expect(drawn.has(key(p)), `seed ${seed} ${part.id} ${hole}`).toBe(true);
        }
      for (const w of Object.values(doc.wires))
        for (const hole of [w.from, w.to]) {
          const p = holePoint(hole);
          if (p) expect(drawn.has(key(p)), `seed ${seed} ${w.id} ${hole}`).toBe(true);
        }
    }
  });
});
