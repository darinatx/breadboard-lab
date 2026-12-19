/** Shared building blocks for part visuals (Phase 3 design §8). */
import type { ComponentChildren } from 'preact';
import type { Point } from '../circuit/document.ts';
import { fmt, type PartVisualProps } from './visual.ts';

/**
 * Root group: carries the hit-test id unless it's a ghost, and the part's accessible name,
 * which ends with ", damaged" for a damaged part (REQ-FAIL-012).
 */
export function PartRoot(props: {
  p: PartVisualProps;
  children: ComponentChildren;
  extra?: Record<string, string | number>;
}) {
  const { part, def, variant, appearance, damage } = props.p;
  const ghost = appearance === 'ghost' || appearance === 'ghost-invalid';
  const name = `${part.label}, ${variant.name}${damage ? ', damaged' : ''}`;
  return (
    <g
      class={`part part--${appearance}${damage ? ' part--damaged' : ''}`}
      data-kind={def.kind}
      data-label={part.label}
      {...(ghost
        ? { 'data-ghost': 'true' }
        : {
            'data-part-id': part.id,
            role: 'img',
            'aria-label': name,
            ...(damage ? { 'data-damaged': 'true' } : {}),
            ...(props.p.latched !== undefined ? { 'data-latched': String(props.p.latched) } : {}),
          })}
      {...props.extra}
    >
      {props.children}
    </g>
  );
}

/** A metal leg from the hole to a point on the body. */
export function Leg(props: { from: Point; to: Point }) {
  return (
    <line
      class="part__leg"
      x1={fmt(props.from.x)}
      y1={fmt(props.from.y)}
      x2={fmt(props.to.x)}
      y2={fmt(props.to.y)}
    />
  );
}

/** The leg's end in its hole: also the grab handle for bending that leg. */
export function LegEnd(props: { at: Point; pin: string; grab?: boolean }) {
  return (
    <circle
      class="part__leg-end"
      cx={fmt(props.at.x)}
      cy={fmt(props.at.y)}
      r={0.22}
      {...(props.grab ? { 'data-region': `leg:${props.pin}` } : {})}
    />
  );
}

/**
 * Bold text on a bin icon (guidelines: Bin row), centered on x with its baseline at y. Text
 * wider than `maxWidth` is squeezed to fit. A plain function, not a component, so the icon's
 * tree holds the text itself.
 */
export function iconText(
  text: string,
  at: { x: number; y: number; size: number; fill: string; maxWidth: number },
) {
  // Bold digits are about 0.6 em wide.
  const squeeze = text.length * at.size * 0.6 > at.maxWidth;
  return (
    <text
      x={at.x}
      y={at.y}
      fill={at.fill}
      font-size={at.size}
      font-weight="700"
      text-anchor="middle"
      {...(squeeze ? { textLength: at.maxWidth, lengthAdjust: 'spacingAndGlyphs' } : {})}
    >
      {text}
    </text>
  );
}
