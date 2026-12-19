import {
  add,
  angleDeg,
  boxesAround,
  defineVisual,
  dist,
  fmt,
  mid,
  unit,
} from '../../render/visual.ts';
import { iconText, Leg, LegEnd, PartRoot } from '../../render/visualKit.tsx';

/** Half the glass body's length: longer than the 1N4001's (design §5.7). */
const halfOf = (span: number) => Math.min(1.5, Math.max(span - 0.6, 1.2)) / 2;
const HALF_H = 0.3;

/** Orange glass body with a black cathode band and its code, e.g. "5V1" (REQ-CMP-018). */
export default defineVisual({
  kind: 'zener',
  /** Orange glass, black cathode band and its code, "5V1" (REQ-CMP-018). */
  binIcon(look) {
    return (
      <>
        <line x1="1" y1="16" x2="31" y2="16" class="pi-leg" />
        <rect x="3" y="9.5" width="26" height="13" rx="5" fill="#e07b2a" />
        <rect x="23" y="9.5" width="3" height="13" fill="#1a1a1a" />
        {iconText(look.text ?? '5V1', {
          x: 12.5,
          y: 19.5,
          size: 10,
          fill: '#1a1a1a',
          maxWidth: 18,
        })}
      </>
    );
  },
  bodyRects(pins) {
    const a = pins['anode'];
    const b = pins['cathode'];
    if (!a || !b) return [];
    return boxesAround(mid(a, b), unit(a, b), halfOf(dist(a, b)) + 0.4, HALF_H);
  },
  Body(p) {
    const a = p.pins['anode'];
    const k = p.pins['cathode'];
    if (!a || !k) return <g />;
    const c = mid(a, k);
    const u = unit(a, k);
    const half = halfOf(dist(a, k)) + 0.4;
    const code = String(p.variant.params['code'] ?? '');
    return (
      <PartRoot p={p}>
        <Leg from={a} to={add(c, u, -half)} />
        <Leg from={k} to={add(c, u, half)} />
        <g
          transform={`translate(${fmt(c.x)} ${fmt(c.y)}) rotate(${fmt(angleDeg(a, k))})`}
          data-region="body"
        >
          <rect
            class="part__body part__body--zener"
            x={-half}
            y={-HALF_H}
            width={half * 2}
            height={HALF_H * 2}
            rx={0.28}
          />
          <rect
            class="part__zener-band"
            data-cathode-band="true"
            x={half - 0.42}
            y={-HALF_H}
            width={0.18}
            height={HALF_H * 2}
          />
          <text class="part__zener-code" data-code={code} x={-0.18} y={0.12} text-anchor="middle">
            {code}
          </text>
        </g>
        <LegEnd at={a} pin="anode" grab />
        <LegEnd at={k} pin="cathode" grab />
      </PartRoot>
    );
  },
});
