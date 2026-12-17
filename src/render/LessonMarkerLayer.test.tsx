import { describe, expect, it } from 'vitest';
import { byAttr, expand } from '../../tests/helpers/visual.ts';
import { sampleLesson } from '../../tests/helpers/sampleLesson.ts';
import { holePoint } from '../circuit/geometry.ts';
import { MarkerShapes, markersToDraw } from './LessonMarkerLayer.tsx';

const doc = sampleLesson().start.doc;

describe('board markers (design §10.2)', () => {
  it('REQ-LES-021: a ring on each marked hole and an outline around each marked part', () => {
    const m = markersToDraw({ holes: ['c10', 'nowhere'], parts: ['R1', 'X9'] }, doc);
    expect(m.rings).toEqual([{ key: 'c10', ...holePoint('c10')! }]);
    expect(m.outlines).toHaveLength(1);
    const o = m.outlines[0]!;
    const a = holePoint('a10')!;
    expect(o.id).toBe('R1');
    expect(o.x).toBeLessThan(a.x);
    expect(o.x + o.w).toBeGreaterThan(a.x);
  });

  it('REQ-INS-016: the same part outline marks a pointed-at row, in its own group', () => {
    const [g] = expand(
      <MarkerShapes marks={{ holes: [], parts: ['R1'] }} doc={doc} kind="row-pointer" />,
    );
    expect(g?.props['class']).toBe('row-pointer');
    expect(g?.props['pointer-events']).toBe('none');
    expect(byAttr([g!], 'data-marker-part', 'R1')).toHaveLength(1);
  });

  it('REQ-LES-021: markers take no input and are hidden from screen readers', () => {
    const [g] = expand(<MarkerShapes marks={{ holes: ['c10'], parts: ['R1'] }} doc={doc} />);
    expect(g?.props['aria-hidden']).toBe('true');
    expect(g?.props['pointer-events']).toBe('none');
    expect(byAttr([g!], 'data-marker-hole', 'c10')).toHaveLength(1);
    expect(byAttr([g!], 'data-marker-part', 'R1')).toHaveLength(1);
    expect(expand(<MarkerShapes marks={{ holes: [], parts: [] }} doc={doc} />)).toEqual([]);
  });

  it('REQ-LES-021: a part measured as drawn is outlined by that box, not its pins', () => {
    const drawn = { R1: { x: 1, y: 2, w: 9, h: 4 } };
    const [g] = expand(
      <MarkerShapes marks={{ holes: [], parts: ['R1'] }} doc={doc} drawn={drawn} />,
    );
    const [r] = byAttr([g!], 'data-marker-part', 'R1');
    expect([r?.props.x, r?.props.y, r?.props.width, r?.props.height]).toEqual([1, 2, 9, 4]);
  });
});
