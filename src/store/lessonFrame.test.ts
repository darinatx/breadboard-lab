import { describe, expect, it } from 'vitest';
import { sampleLesson } from '../../tests/helpers/sampleLesson.ts';
import { holePoint } from '../circuit/geometry.ts';
import { fit, fitRect, toScreen } from '../render/viewport.ts';
import { FRAME_MARGIN, lessonFrame } from '../lessons/frame.ts';

describe('lesson framing', () => {
  it('REQ-LES-010: a lesson opens on its working area, larger than the whole-board fit', () => {
    const lesson = sampleLesson();
    const f = lessonFrame(lesson)!;
    const a10 = holePoint('a10')!;
    expect(f.minY).toBeLessThanOrEqual(a10.y - FRAME_MARGIN);
    const area = { w: 960, h: 760 };
    const v = fitRect(area, f);
    expect(v.scale).toBeGreaterThan(fit(area).scale);
    // Every start hole is on screen.
    for (const h of ['a10', 'c12', 'top+:1', 'top-:10']) {
      const p = toScreen(v, holePoint(h)!);
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.x).toBeLessThanOrEqual(area.w);
      expect(p.y).toBeGreaterThanOrEqual(0);
      expect(p.y).toBeLessThanOrEqual(area.h);
    }
  });

  it('REQ-LES-010: framing works for a phone in portrait too', () => {
    const area = { w: 375, h: 560 };
    const v = fitRect(area, lessonFrame(sampleLesson())!);
    expect(v.scale).toBeGreaterThanOrEqual(fit(area).scale);
    const p = toScreen(v, holePoint('a10')!);
    expect(p.x).toBeGreaterThanOrEqual(0);
    expect(p.y).toBeLessThanOrEqual(area.h);
    // No empty band above the board when the board is taller than the area.
    expect(toScreen(v, holePoint('a1')!).y).toBeLessThan(area.h / 4);
  });
});
