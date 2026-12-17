/**
 * Where the floating Selection toolbar goes (Phase 6 design rev. 2, guidelines Selection
 * toolbar; REQ-INT-022): just above the group as drawn, below it when there's no room, inside
 * the board area. Pure.
 */
import { holePoint } from '../circuit/geometry.ts';
import type { CircuitDocument, PartId, Point } from '../circuit/document.ts';
import type { Rect as BodyRect } from '../circuit/layout.ts';
import { endRef, type SelectionSet } from '../circuit/selection.ts';
import { toScreen, type Rect, type Size, type Viewport } from '../render/viewport.ts';
import type { Box } from './inspectorSide.ts';

/** The group's extent in board units: legs, bodies, whole wires with their bends, single ends. */
export function groupBoardBox(
  doc: CircuitDocument,
  set: SelectionSet,
  bodies: ReadonlyMap<PartId, readonly BodyRect[]>,
): Rect | null {
  const pts: Point[] = [];
  for (const id of set.parts) {
    const part = doc.parts[id];
    if (!part) continue;
    for (const h of Object.values(part.pinHoles)) {
      const p = h ? holePoint(h) : null;
      if (p) pts.push(p);
    }
    for (const r of bodies.get(id) ?? [])
      pts.push({ x: r.x, y: r.y }, { x: r.x + r.w, y: r.y + r.h });
  }
  for (const w of Object.values(doc.wires)) {
    const whole = set.wires.has(w.id);
    if (whole || set.ends.has(endRef(w.id, 'from'))) pts.push(...[holePoint(w.from)].filter(isPt));
    if (whole || set.ends.has(endRef(w.id, 'to'))) pts.push(...[holePoint(w.to)].filter(isPt));
    if (whole) pts.push(...w.bendPoints);
  }
  if (!pts.length) return null;
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  return {
    minX: Math.min(...xs),
    maxX: Math.max(...xs),
    minY: Math.min(...ys),
    maxY: Math.max(...ys),
  };
}

const isPt = (p: Point | null): p is Point => p !== null;

/** A board-unit box on screen, in board-area pixels (the view may be turned on phones). */
export function screenBox(v: Viewport, r: Rect): Box {
  const a = toScreen(v, { x: r.minX, y: r.minY });
  const b = toScreen(v, { x: r.maxX, y: r.maxY });
  return {
    left: Math.min(a.x, b.x),
    right: Math.max(a.x, b.x),
    top: Math.min(a.y, b.y),
    bottom: Math.max(a.y, b.y),
  };
}

/** The bar's top-left in the board area: centered above `sel`, else below, else at the top. */
export function toolbarPlace(
  sel: Box,
  bar: Size,
  area: Size,
  gap: number,
  /** Floating controls to keep clear of (the zoom buttons), when there's room beside them. */
  avoid: readonly Box[] = [],
) {
  const mid = (sel.left + sel.right) / 2;
  const left = Math.max(gap, Math.min(mid - bar.w / 2, area.w - bar.w - gap));
  const above = sel.top - gap - bar.h;
  const below = sel.bottom + gap;
  const top = above >= gap ? above : below + bar.h <= area.h - gap ? below : gap;
  let x = left;
  for (const o of avoid) {
    const hit =
      x < o.right + gap && o.left - gap < x + bar.w && top < o.bottom && o.top < top + bar.h;
    if (!hit) continue;
    if (o.left - gap - bar.w >= gap) x = Math.min(x, o.left - gap - bar.w);
    else if (o.right + gap + bar.w <= area.w - gap) x = Math.max(x, o.right + gap);
  }
  return { left: x, top };
}
