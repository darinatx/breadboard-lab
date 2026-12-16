/**
 * The board area a lesson works in: its start parts and wires, the ghost layout and its
 * meter probes, the holes steps mark, plus a margin (Phase 5 design §5.6). Board units. Pure.
 */
import type { CircuitDocument } from '../circuit/document.ts';
import { holePoint } from '../circuit/geometry.ts';
import { ghostOf } from './load.ts';
import type { Lesson } from './schema.ts';

/** Holes of room around the working area, so there's space to build. */
export const FRAME_MARGIN = 4;

export function lessonFrame(lesson: Lesson) {
  const ghost = ghostOf(lesson);
  const pts = [...pointsOf(lesson.start.doc), ...(ghost ? pointsOf(ghost) : [])];
  const probes = ghost?.meter;
  const marked = lesson.objectives.flatMap((g) => g.marks?.holes ?? []);
  for (const h of [...(probes ? [probes.red, probes.black] : []), ...marked]) {
    const p = holePoint(h);
    if (p) pts.push(p);
  }
  if (pts.length === 0) return null;
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  return {
    minX: Math.min(...xs) - FRAME_MARGIN,
    maxX: Math.max(...xs) + FRAME_MARGIN,
    minY: Math.min(...ys) - FRAME_MARGIN,
    maxY: Math.max(...ys) + FRAME_MARGIN,
  };
}

function pointsOf(doc: {
  parts: CircuitDocument['parts'] | readonly CircuitDocument['parts'][string][];
  wires: CircuitDocument['wires'] | readonly CircuitDocument['wires'][string][];
}) {
  const out = [];
  for (const p of Object.values(doc.parts)) {
    for (const h of Object.values(p.pinHoles)) {
      const pt = h ? holePoint(h) : null;
      if (pt) out.push(pt);
    }
    if (p.body) out.push(p.body);
  }
  for (const w of Object.values(doc.wires))
    for (const h of [w.from, w.to]) {
      const pt = holePoint(h);
      if (pt) out.push(pt);
    }
  return out;
}
