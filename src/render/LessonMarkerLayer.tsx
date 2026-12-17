/**
 * Board markers for the current lesson step (Phase 5 design §10.2, §10.6; REQ-LES-021):
 * a pulsing ring on each marked hole and a dashed outline around each marked part. They
 * never take input; the step's text names the same places in words.
 */
import type { Ref } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { CircuitDocument } from '../circuit/document.ts';
import { holePoint } from '../circuit/geometry.ts';
import type { Marks } from '../store/lessonSession.ts';

/** Room around a part's pins inside its outline, in board units. */
const PAD = 0.7;
/** Room around a part as drawn, in board units. */
const DRAWN_PAD = 0.3;

type Box = { x: number; y: number; w: number; h: number };

/**
 * The marked parts' boxes as drawn, in this group's board units: the union of every element
 * the board draws for the part, so a battery's body and an LED's dome are inside.
 */
function measure(g: SVGGElement, ids: readonly string[]): Record<string, Box> {
  const svg = g.ownerSVGElement;
  const ctm = g.getScreenCTM();
  if (!svg || !ctm) return {};
  const inv = ctm.inverse();
  const toLocal = (x: number, y: number) => new DOMPoint(x, y).matrixTransform(inv);
  const out: Record<string, Box> = {};
  for (const id of ids) {
    const els = [...svg.querySelectorAll(`[data-part-id="${CSS.escape(id)}"]`)].filter(
      (e) => !g.contains(e),
    );
    const pts = els.flatMap((e) => {
      const r = e.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) return [];
      return [
        toLocal(r.left, r.top),
        toLocal(r.right, r.bottom),
        toLocal(r.left, r.bottom),
        toLocal(r.right, r.top),
      ];
    });
    if (pts.length === 0) continue;
    const xs = pts.map((q) => q.x);
    const ys = pts.map((q) => q.y);
    const x = Math.min(...xs) - DRAWN_PAD;
    const y = Math.min(...ys) - DRAWN_PAD;
    out[id] = { x, y, w: Math.max(...xs) + DRAWN_PAD - x, h: Math.max(...ys) + DRAWN_PAD - y };
  }
  return out;
}

const same = (a: Record<string, Box>, b: Record<string, Box>) =>
  JSON.stringify(a) === JSON.stringify(b);

export function markersToDraw(marks: Marks, doc: CircuitDocument) {
  const rings = marks.holes.flatMap((key) => {
    const p = holePoint(key);
    return p ? [{ key, ...p }] : [];
  });
  const outlines = marks.parts.flatMap((id) => {
    const pins = Object.values(doc.parts[id]?.pinHoles ?? {}).flatMap((h) => {
      const p = h ? holePoint(h) : null;
      return p ? [p] : [];
    });
    if (pins.length === 0) return [];
    const xs = pins.map((p) => p.x);
    const ys = pins.map((p) => p.y);
    const x = Math.min(...xs) - PAD;
    const y = Math.min(...ys) - PAD;
    return [{ id, x, y, w: Math.max(...xs) + PAD - x, h: Math.max(...ys) + PAD - y }];
  });
  return { rings, outlines };
}

export function LessonMarkers(props: {
  marks: Marks;
  doc: CircuitDocument;
  /** The group's class: a lesson's markers, or the part a group inspector row points at. */
  kind?: 'lesson-markers' | 'row-pointer';
}) {
  const ref = useRef<SVGGElement>(null);
  const [drawn, setDrawn] = useState<Record<string, Box>>({});
  // After each render, fit the outlines to the parts as drawn (UI guidelines, Board marker).
  useLayoutEffect(() => {
    if (!ref.current) return;
    const next = measure(ref.current, props.marks.parts);
    setDrawn((prev) => (same(prev, next) ? prev : next));
  });
  return <MarkerShapes {...props} drawn={drawn} groupRef={ref} />;
}

/** The markers themselves, pure: outlines use `drawn` boxes where measured, else the pins' box. */
export function MarkerShapes(props: {
  marks: Marks;
  doc: CircuitDocument;
  drawn?: Record<string, Box>;
  groupRef?: Ref<SVGGElement>;
  kind?: 'lesson-markers' | 'row-pointer' | undefined;
}) {
  const { rings, outlines: byPins } = markersToDraw(props.marks, props.doc);
  if (rings.length === 0 && byPins.length === 0) return null;
  const outlines = byPins.map((o) => ({ ...o, ...(props.drawn?.[o.id] ?? {}) }));
  return (
    <g
      {...(props.groupRef ? { ref: props.groupRef } : {})}
      class={props.kind ?? 'lesson-markers'}
      aria-hidden="true"
      pointer-events="none"
    >
      {outlines.map((o) => (
        <rect
          key={o.id}
          data-marker-part={o.id}
          class="lesson-marker__outline"
          x={o.x}
          y={o.y}
          width={o.w}
          height={o.h}
          rx={0.4}
        />
      ))}
      {rings.map((r) => (
        <circle
          key={r.key}
          data-marker-hole={r.key}
          class="lesson-marker__ring"
          cx={r.x}
          cy={r.y}
          r={0.6}
        />
      ))}
    </g>
  );
}
