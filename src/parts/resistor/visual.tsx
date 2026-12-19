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
import { Leg, LegEnd, PartRoot } from '../../render/visualKit.tsx';
import { BAND_HEX, resistorBands } from './bands.ts';

const BODY = 2.6;
/** The default 470 Ω's bands, for an icon with no chosen value. */
const DEFAULT_BANDS = resistorBands(470).map((b) => BAND_HEX[b]);

/** Beige to orange-red as heat rises from 0.3 to 1 (REQ-FAIL-007). */
function heatTint(heat: number): string {
  const t = Math.min(Math.max((heat - 0.3) / 0.7, 0), 1);
  const mix = (a: number, b: number) => Math.round(a + (b - a) * t);
  return `rgb(${mix(216, 255)} ${mix(193, 90)} ${mix(147, 40)})`;
}

export default defineVisual({
  kind: 'resistor',
  /** Beige body in the chosen value's bands (REQ-INT-001). */
  binIcon(look) {
    const bands = look.swatch && look.swatch.length > 1 ? look.swatch : DEFAULT_BANDS;
    return (
      <>
        <line x1="2" y1="16" x2="30" y2="16" class="pi-leg" />
        <rect x="8" y="11" width="16" height="10" rx="4" fill="#d8c193" />
        {bands.map((c, i) => (
          <rect
            key={i}
            x={bands.length > 3 && i === bands.length - 1 ? 21 : 10 + i * 3}
            y="11"
            width="2"
            height="10"
            fill={c}
          />
        ))}
      </>
    );
  },
  bodyRects(pins) {
    const a = pins['1'];
    const b = pins['2'];
    if (!a || !b) return [];
    const half = Math.min(BODY, Math.max(dist(a, b) - 0.6, 1.2)) / 2;
    return boxesAround(mid(a, b), unit(a, b), half, 0.44);
  },
  Body(p) {
    const a = p.pins['1'];
    const b = p.pins['2'];
    if (!a || !b) return <g />;
    const c = mid(a, b);
    const u = unit(a, b);
    const half = Math.min(BODY, Math.max(dist(a, b) - 0.6, 1.2)) / 2;
    const ohms = Number(p.variant.params['resistance'] ?? 0);
    const bands = resistorBands(ohms);
    const len = half * 2;
    const heat = p.reading?.heat ?? 0;
    const burned = p.damage?.kind === 'burned-out';
    return (
      <PartRoot p={p} extra={{ 'data-ohms': ohms }}>
        <Leg from={a} to={add(c, u, -half)} />
        <Leg from={b} to={add(c, u, half)} />
        <g
          transform={`translate(${fmt(c.x)} ${fmt(c.y)}) rotate(${fmt(angleDeg(a, b))})`}
          data-region="body"
        >
          <rect
            class="part__body part__body--resistor"
            x={-half}
            y={-0.42}
            width={len}
            height={0.84}
            rx={0.35}
            {...(heat > 0.3 && !burned ? { fill: heatTint(heat) } : {})}
          />
          {bands.map((band, i) => (
            <rect
              key={i}
              data-band={band}
              x={-half + len * (i < 3 ? 0.2 + i * 0.16 : 0.78) - 0.09}
              y={-0.42}
              width={0.18}
              height={0.84}
              fill={BAND_HEX[band]}
            />
          ))}
          {burned && (
            <rect
              class="part__char"
              data-damage="burned-out"
              x={-half * 0.7}
              y={-0.44}
              width={half * 1.2}
              height={0.88}
              rx={0.3}
            />
          )}
        </g>
        <LegEnd at={a} pin="1" grab />
        <LegEnd at={b} pin="2" grab />
      </PartRoot>
    );
  },
});
