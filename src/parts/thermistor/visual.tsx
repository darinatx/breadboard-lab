import type { PlacedPart, Point } from '../../circuit/document.ts';
import { add, boxOfCircle, defineVisual, fmt, mid, normal, unit } from '../../render/visual.ts';
import { iconText, LegEnd, PartRoot } from '../../render/visualKit.tsx';
import { short } from '../../render/cardText.ts';
import { temperatureOf } from './model.ts';

const R = 0.5;

function beadOf(a: Point, b: Point, part: PlacedPart, body?: Point): Point {
  if (body) return body;
  if (part.body) return part.body;
  return add(mid(a, b), normal(unit(a, b)), 1.0 * (part.bodySide ?? 1));
}

/** A small bead with a tag showing its temperature, e.g. "25 °C" (REQ-CMP-017). */
export default defineVisual({
  kind: 'thermistor',
  /** The black bead under its temperature tag (REQ-CMP-017). */
  binIcon() {
    return (
      <>
        <line x1="13" y1="22" x2="13" y2="31" class="pi-leg" />
        <line x1="19" y1="22" x2="19" y2="31" class="pi-leg" />
        <circle cx="16" cy="19" r="8" fill="#3b3b3b" stroke="#000" stroke-opacity="0.45" />
        <rect x="6" y="1" width="20" height="10" rx="2" fill="#f4efe6" stroke="#555" />
        {iconText('°C', { x: 16, y: 9.5, size: 8.5, fill: '#222', maxWidth: 18 })}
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
    return a && b ? beadOf(a, b, part) : null;
  },
  bodyRects(pins, part) {
    const a = pins['1'];
    const b = pins['2'];
    return a && b ? [boxOfCircle(beadOf(a, b, part), R)] : [];
  },
  Body(p) {
    const a = p.pins['1'];
    const b = p.pins['2'];
    if (!a || !b) return <g />;
    const bead = beadOf(a, b, p.part, p.body);
    const t = temperatureOf(p.inputs);
    const legTo = (from: Point) => add(bead, unit(bead, from), R * 0.8);
    return (
      <PartRoot p={p} extra={{ 'data-temperature': String(t) }}>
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
          <circle
            class="part__body part__body--thermistor"
            cx={fmt(bead.x)}
            cy={fmt(bead.y)}
            r={R}
          />
          <rect
            class="part__tag"
            x={fmt(bead.x - 0.75)}
            y={fmt(bead.y - R - 0.62)}
            width={1.5}
            height={0.55}
            rx={0.1}
          />
          <text
            class="part__tag-text"
            data-tag={`${t} °C`}
            x={fmt(bead.x)}
            y={fmt(bead.y - R - 0.2)}
            text-anchor="middle"
          >
            {`${t} °C`}
          </text>
        </g>
        <LegEnd at={a} pin="1" grab />
        <LegEnd at={b} pin="2" grab />
      </PartRoot>
    );
  },
});
