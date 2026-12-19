import type { PlacedPart, Point } from '../../circuit/document.ts';
import { add, defineVisual, fmt, mid, normal, unit } from '../../render/visual.ts';
import { iconText, LegEnd, PartRoot } from '../../render/visualKit.tsx';
import { capacitorCard } from '../../render/cardText.ts';

const HALF_W = 0.85;
const HALF_H = 1.05;

/** The can stands beside its legs, or where the player bent it (REQ-LAY-006). */
function canOf(a: Point, b: Point, part: PlacedPart, body?: Point): Point {
  if (body) return body;
  if (part.body) return part.body;
  return add(mid(a, b), normal(unit(a, b)), 1.4 * (part.bodySide ?? 1));
}

/**
 * Dark-blue can with a light stripe of − marks on the − side and its value and voltage printed
 * on it (REQ-CMP-014). Burst: a bulged, split top (REQ-FAIL-021, 022).
 */
export default defineVisual({
  kind: 'capacitor-electrolytic',
  /** The blue can, its − stripe and its capacitance, "100µ" (REQ-CMP-014). */
  binIcon(look) {
    return (
      <>
        <line x1="10" y1="26" x2="10" y2="31" class="pi-leg" />
        <line x1="20" y1="26" x2="20" y2="31" class="pi-leg" />
        <rect x="2" y="1" width="28" height="26" rx="3" fill="#1f3f7a" />
        <path d="M23 1 H27 a3 3 0 0 1 3 3 V24 a3 3 0 0 1 -3 3 H23 Z" fill="#b9c6d8" />
        {[7, 14, 21].map((y) => (
          <line x1="24.5" y1={y} x2="28.5" y2={y} stroke="#1f3f7a" stroke-width="1.6" />
        ))}
        {iconText(look.text ?? '100µ', {
          x: 12.5,
          y: 17.5,
          size: 10,
          fill: '#f4efe6',
          maxWidth: 19,
        })}
      </>
    );
  },
  card: (reading, ctx) => capacitorCard(reading, ctx.running, true),
  bodyAt(pins, part) {
    const a = pins['+'];
    const b = pins['-'];
    return a && b ? canOf(a, b, part) : null;
  },
  bodyRects(pins, part) {
    const a = pins['+'];
    const b = pins['-'];
    if (!a || !b) return [];
    const c = canOf(a, b, part);
    return [{ x: c.x - HALF_W, y: c.y - HALF_H, w: HALF_W * 2, h: HALF_H * 2 }];
  },
  Body(p) {
    const a = p.pins['+'];
    const k = p.pins['-'];
    if (!a || !k) return <g />;
    const c = canOf(a, k, p.part, p.body);
    // The stripe is on the side of the can nearer the − leg.
    const minusSide = k.x - a.x >= 0 ? 1 : -1;
    const uF = Number(p.variant.params['capacitance'] ?? 0) * 1e6;
    const volts = Number(p.variant.params['ratedVoltage'] ?? 0);
    const vented = p.damage?.kind === 'vented';
    const reverse = p.reading?.outputs['reverse'] === true;
    const bottom = (x: number) => ({ x: c.x + x, y: c.y + HALF_H * 0.9 });
    return (
      <PartRoot p={p} extra={{ 'data-reverse': String(reverse) }}>
        <line
          class="part__leg"
          data-leg="+"
          x1={fmt(a.x)}
          y1={fmt(a.y)}
          x2={fmt(bottom(-0.35 * minusSide).x)}
          y2={fmt(bottom(-0.35 * minusSide).y)}
        />
        <line
          class="part__leg"
          data-leg="-"
          x1={fmt(k.x)}
          y1={fmt(k.y)}
          x2={fmt(bottom(0.35 * minusSide).x)}
          y2={fmt(bottom(0.35 * minusSide).y)}
        />
        <g data-region="body">
          <rect
            class="part__body part__body--electrolytic"
            x={fmt(c.x - HALF_W)}
            y={fmt(c.y - HALF_H)}
            width={HALF_W * 2}
            height={HALF_H * 2}
            rx={0.25}
          />
          <rect
            class="part__elec-stripe"
            data-minus-stripe="true"
            x={fmt(minusSide > 0 ? c.x + HALF_W - 0.42 : c.x - HALF_W)}
            y={fmt(c.y - HALF_H)}
            width={0.42}
            height={HALF_H * 2}
          />
          {[-0.55, 0, 0.55].map((dy) => (
            <path
              class="part__elec-minus"
              d={`M ${fmt(c.x + minusSide * (HALF_W - 0.21) - 0.1)} ${fmt(c.y + dy)} h 0.2`}
            />
          ))}
          <text
            class="part__can-text"
            x={fmt(c.x - minusSide * 0.2)}
            y={fmt(c.y - 0.1)}
            text-anchor="middle"
          >
            {`${Number(uF.toPrecision(3))}µ`}
          </text>
          <text
            class="part__can-text"
            x={fmt(c.x - minusSide * 0.2)}
            y={fmt(c.y + 0.45)}
            text-anchor="middle"
          >
            {`${volts}V`}
          </text>
          {vented && (
            <g class="part__burst" data-damage="vented">
              <path
                class="part__burst-top"
                d={`M ${fmt(c.x - HALF_W)} ${fmt(c.y - HALF_H)} Q ${fmt(c.x)} ${fmt(c.y - HALF_H - 0.6)} ${fmt(c.x + HALF_W)} ${fmt(c.y - HALF_H)}`}
              />
              <path
                class="part__scorch"
                d={`M ${fmt(c.x - 0.3)} ${fmt(c.y - HALF_H - 0.15)} l 0.3 0.2 l 0.3 -0.2`}
              />
            </g>
          )}
        </g>
        <LegEnd at={a} pin="+" grab />
        <LegEnd at={k} pin="-" grab />
      </PartRoot>
    );
  },
});
