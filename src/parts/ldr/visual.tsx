import type { PlacedPart, Point } from '../../circuit/document.ts';
import { add, boxOfCircle, defineVisual, fmt, mid, normal, unit } from '../../render/visual.ts';
import { LegEnd, PartRoot } from '../../render/visualKit.tsx';
import { short } from '../../render/cardText.ts';
import { lightOf } from './model.ts';

const R = 0.72;

function discOf(a: Point, b: Point, part: PlacedPart, body?: Point): Point {
  if (body) return body;
  if (part.body) return part.body;
  return add(mid(a, b), normal(unit(a, b)), 1.1 * (part.bodySide ?? 1));
}

/** The light-sensitive track's squiggle, in disc coordinates. */
const SQUIGGLE = 'M-0.45 -0.3 h0.9 v0.2 h-0.9 v0.2 h0.9 v0.2 h-0.9';

/** A disc with a squiggle and a small sun whose fill follows the light level (REQ-CMP-016). */
export default defineVisual({
  kind: 'ldr',
  /** The gold disc with its squiggle track and a small sun (REQ-CMP-016). */
  binIcon() {
    return (
      <>
        <line x1="12" y1="20" x2="12" y2="31" class="pi-leg" />
        <line x1="20" y1="20" x2="20" y2="31" class="pi-leg" />
        <circle cx="15" cy="14" r="11" fill="#c9a24a" stroke="#000" stroke-opacity="0.45" />
        <path
          d="M9 9 h12 v3.3 h-12 v3.3 h12 v3.3 h-12"
          fill="none"
          stroke="#8a3b1f"
          stroke-width="1.4"
        />
        <circle cx="26" cy="5" r="4" fill="#ffd23f" stroke="#9a7a10" />
      </>
    );
  },
  card(reading, ctx) {
    const r = reading.outputs['resistance'];
    if (!ctx.running || typeof r !== 'number') return null;
    return { tiles: [{ key: 'resistance', label: 'Resistance', value: short(r, 'Ω') }] };
  },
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
    const light = lightOf(p.inputs);
    const sun = { x: disc.x + R * 0.8, y: disc.y - R * 0.8 };
    const legTo = (from: Point) => add(disc, unit(disc, from), R * 0.8);
    return (
      <PartRoot p={p} extra={{ 'data-light': String(light) }}>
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
          <circle class="part__body part__body--ldr" cx={fmt(disc.x)} cy={fmt(disc.y)} r={R} />
          <path
            class="part__ldr-track"
            d={SQUIGGLE}
            transform={`translate(${fmt(disc.x)} ${fmt(disc.y)})`}
          />
          <circle
            class="part__sun"
            data-sun-level={fmt(light / 100)}
            cx={fmt(sun.x)}
            cy={fmt(sun.y)}
            r={0.28}
            fill-opacity={fmt(0.1 + 0.9 * (light / 100))}
          />
        </g>
        <LegEnd at={a} pin="1" grab />
        <LegEnd at={b} pin="2" grab />
      </PartRoot>
    );
  },
});
