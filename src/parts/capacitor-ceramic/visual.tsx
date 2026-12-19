import type { PlacedPart, Point } from '../../circuit/document.ts';
import { add, boxOfCircle, defineVisual, fmt, mid, normal, unit } from '../../render/visual.ts';
import { iconText, LegEnd, PartRoot } from '../../render/visualKit.tsx';
import { capacitorCard } from '../../render/cardText.ts';

const R = 0.72;

/** The disc stands beside its legs, or where the player bent it (REQ-LAY-006). */
function discOf(a: Point, b: Point, part: PlacedPart, body?: Point): Point {
  if (body) return body;
  if (part.body) return part.body;
  return add(mid(a, b), normal(unit(a, b)), 1.1 * (part.bodySide ?? 1));
}

/** Orange-brown disc with its three-digit code (REQ-CMP-013). */
export default defineVisual({
  kind: 'capacitor-ceramic',
  /** The orange disc with its code, "104" (REQ-CMP-013). */
  binIcon(look) {
    return (
      <>
        <line x1="12" y1="20" x2="12" y2="31" class="pi-leg" />
        <line x1="20" y1="20" x2="20" y2="31" class="pi-leg" />
        <circle cx="16" cy="13" r="12" fill="#c9772f" stroke="#000" stroke-opacity="0.45" />
        {iconText(look.text ?? '104', { x: 16, y: 17, size: 11, fill: '#f4efe6', maxWidth: 21 })}
      </>
    );
  },
  card: (reading, ctx) => capacitorCard(reading, ctx.running, false),
  bodyAt(pins, part) {
    const a = pins['1'];
    const b = pins['2'];
    return a && b ? discOf(a, b, part) : null;
  },
  bodyRects(pins, part) {
    const a = pins['1'];
    const b = pins['2'];
    return a && b ? [boxOfCircle(discOf(a, b, part), R)] : [];
  },
  Body(p) {
    const a = p.pins['1'];
    const b = p.pins['2'];
    if (!a || !b) return <g />;
    const disc = discOf(a, b, p.part, p.body);
    const code = String(p.variant.params['code'] ?? '');
    const legTo = (from: Point) => add(disc, unit(disc, from), R * 0.8);
    return (
      <PartRoot p={p}>
        {[a, b].map((leg) => {
          const top = legTo(leg);
          return (
            <line
              class="part__leg"
              x1={fmt(leg.x)}
              y1={fmt(leg.y)}
              x2={fmt(top.x)}
              y2={fmt(top.y)}
            />
          );
        })}
        <g data-region="body">
          <circle class="part__body part__body--ceramic" cx={fmt(disc.x)} cy={fmt(disc.y)} r={R} />
          <text
            class="part__code"
            data-code={code}
            x={fmt(disc.x)}
            y={fmt(disc.y + 0.17)}
            text-anchor="middle"
          >
            {code}
          </text>
        </g>
        <LegEnd at={a} pin="1" grab />
        <LegEnd at={b} pin="2" grab />
      </PartRoot>
    );
  },
});
