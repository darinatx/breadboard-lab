import { describe, expect, it } from 'vitest';
import { testCatalog } from '../../tests/helpers/testCatalog.ts';
import { holePoint } from '../circuit/geometry.ts';
import { createAppStore } from '../store/appStore.ts';
import { actuate, isLatched, latch } from './actuate.ts';

const withPart = (defId: string, hole: string) => {
  const s = createAppStore(null, { catalog: testCatalog });
  s.editor.startPlacing(defId);
  s.editor.placeAt(holePoint(hole) ?? { x: 0, y: 0 });
  return { s, id: Object.keys(s.editor.doc.value.parts)[0] ?? '' };
};

describe('actuate', () => {
  it('REQ-INS-004: a latched pushbutton stays down until it is released; Reset lets it go', () => {
    const { s, id } = withPart('pushbutton-tactile', 'e30');
    actuate(s, id, true);
    latch(s, id);
    expect(isLatched(s, id)).toBe(true);
    expect(s.sim.inputOf(id, 'pressed')).toBe(true);
    actuate(s, id, false);
    expect(isLatched(s, id)).toBe(false);
    actuate(s, id, true);
    latch(s, id);
    s.sim.reset();
    expect(s.sim.inputOf(id, 'pressed')).toBe(false);
    expect(isLatched(s, id)).toBe(false);
  });

  it('REQ-INS-004: a slide switch never latches', () => {
    const { s, id } = withPart('slide-switch-spdt', 'j10');
    actuate(s, id, true);
    latch(s, id);
    expect(isLatched(s, id)).toBe(false);
  });
});
