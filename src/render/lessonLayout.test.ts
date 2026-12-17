/** Lessons are drawn by the same layout rules as everything else (Phase 5b §5 Lesson check). */
import { describe, expect, it } from 'vitest';
import { testCatalog } from '../../tests/helpers/testCatalog.ts';
import type { CircuitDocument } from '../circuit/document.ts';
import { rectsMeet } from '../circuit/layout.ts';
import { ghostDocument, parseLesson } from '../lessons/load.ts';
import type { Lesson } from '../lessons/schema.ts';
import { bodyRectsOf } from './layout.ts';

const files = import.meta.glob<unknown>('../../content/lessons/*.json', {
  eager: true,
  import: 'default',
});
const lessons: Lesson[] = [];
for (const [path, json] of Object.entries(files)) {
  if (path.endsWith('/index.json')) continue;
  const id =
    path
      .split('/')
      .pop()
      ?.replace(/\.json$/, '') ?? '';
  const r = parseLesson(json, testCatalog, id);
  if (r.ok) lessons.push(r.value);
}

/** "R1 × LED1" for each pair of parts whose bodies overlap by more than 0.05 units. */
function overlaps(doc: CircuitDocument): string[] {
  const rects = [...bodyRectsOf(doc, testCatalog)];
  const out: string[] = [];
  rects.forEach(([a, ra], i) => {
    for (const [b, rb] of rects.slice(i + 1))
      if (ra.some((x) => rb.some((y) => rectsMeet(x, y, 0.05))))
        out.push(`${doc.parts[a]?.label} × ${doc.parts[b]?.label}`);
  });
  return out;
}

/**
 * The finished layout: the start with the ghost's parts, a ghost part standing in for a starting
 * part with the same label (lesson 1.5 moves R1).
 */
function solution(l: Lesson): CircuitDocument {
  const doc = ghostDocument(l);
  const ghostIds = new Set(Object.keys(doc.parts).filter((id) => !(id in l.start.doc.parts)));
  const ghostLabels = new Set([...ghostIds].map((id) => doc.parts[id]?.label));
  const parts = Object.fromEntries(
    Object.entries(doc.parts).filter(([id, p]) => ghostIds.has(id) || !ghostLabels.has(p.label)),
  );
  return { ...doc, parts };
}

describe('lesson layout', () => {
  it('REQ-LAY-011: every lesson loaded', () => {
    expect(lessons.length).toBe(Object.keys(files).length - 1); // all but index.json
  });

  it('REQ-LAY-011: no two part bodies overlap in any starting circuit or solution ghost', () => {
    const bad: string[] = [];
    for (const l of lessons) {
      for (const o of overlaps(l.start.doc)) bad.push(`${l.id} start: ${o}`);
      for (const o of overlaps(solution(l))) bad.push(`${l.id} ghost: ${o}`);
    }
    expect(bad).toEqual([]);
  });
});
