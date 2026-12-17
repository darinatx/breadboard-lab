import { describe, expect, it } from 'vitest';
import { testCatalog } from '../../tests/helpers/testCatalog.ts';
import { circuit } from '../circuit/builder.ts';
import { segmentMeetsRect } from '../circuit/layout.ts';
import { holePoint } from '../circuit/geometry.ts';
import { bodyRectsOf } from './layout.ts';
import { routedGhost } from './SolutionGhostLayer.tsx';

describe('solution ghost wires (design §5 Lesson check)', () => {
  it('REQ-LAY-011: ghost wires are routed around the bodies of the finished layout', () => {
    const ghost = circuit()
      .part('G1', 'resistor-470', { '1': 'c14', '2': 'c18' })
      .wire('c12', 'c20')
      .build();
    const g = {
      parts: Object.values(ghost.parts),
      wires: Object.values(ghost.wires),
    };
    const out = routedGhost(circuit().build(), g, testCatalog);
    const w = out.wires[0];
    expect(w?.bendPoints.length).toBeGreaterThan(0);
    const body = bodyRectsOf(ghost, testCatalog).get('G1')?.[0];
    const path = [holePoint('c12'), ...(w?.bendPoints ?? []), holePoint('c20')];
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1];
      const b = path[i];
      if (a && b && body) expect(segmentMeetsRect(a, b, body)).toBe(false);
    }
  });
});
