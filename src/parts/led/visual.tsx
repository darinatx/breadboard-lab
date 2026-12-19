import type { PlacedPart, Point } from '../../circuit/document.ts';
import { add, boxOfCircle, defineVisual, fmt, mid, normal, unit } from '../../render/visual.ts';
import { LegEnd, PartRoot } from '../../render/visualKit.tsx';

const COLOR: Record<string, string> = {
  red: '#ff3b3b',
  yellow: '#ffd23b',
  green: '#3bd96b',
  blue: '#3b8bff',
  white: '#f4f7ff',
};

/** Where the dome is: where the player bent it, else 1.1 from the legs on its side (REQ-LAY-006). */
function domeOf(a: Point, k: Point, part: PlacedPart, body?: Point): Point {
  if (body) return body;
  if (part.body) return part.body;
  return add(mid(a, k), normal(unit(a, k)), 1.1 * (part.bodySide ?? 1));
}

export default defineVisual({
  kind: 'led',
  /** The dome in the chosen color (REQ-INT-001). */
  binIcon(look) {
    return (
      <>
        <line x1="13" y1="18" x2="13" y2="30" class="pi-leg" />
        <line x1="19" y1="18" x2="19" y2="27" class="pi-leg" />
        <path
          d="M9 20 V12 a7 7 0 0 1 14 0 V20 Z"
          fill={look.swatch?.length === 1 ? look.swatch[0] : COLOR['red']}
        />
      </>
    );
  },
  bodyAt(pins, part) {
    const a = pins['anode'];
    const k = pins['cathode'];
    return a && k ? domeOf(a, k, part) : null;
  },
  bodyRects(pins, part) {
    const a = pins['anode'];
    const k = pins['cathode'];
    if (!a || !k) return [];
    return [boxOfCircle(domeOf(a, k, part), 0.78)];
  },
  Body(p) {
    const a = p.pins['anode'];
    const k = p.pins['cathode'];
    if (!a || !k) return <g />;
    const color = String(p.variant.params['color'] ?? 'red');
    const u = unit(a, k);
    const n = normal(u);
    // The dome sits beside its legs, or where the player bent it (REQ-LAY-006).
    const dome = domeOf(a, k, p.part, p.body);
    // Each leg runs from its hole to just inside the dome. The anode, the long leg, has a knee a
    // third of the way along, set 0.4 off the line on the side away from the cathode.
    const kTop = add(dome, unit(dome, k), 0.3);
    // The anode reaches further in, so it stays the longer leg (REQ-CMP-010).
    const aTop = add(dome, unit(dome, a), 0.1);
    const along = unit(a, aTop);
    const off = normal(along);
    const away = off.x * (k.x - a.x) + off.y * (k.y - a.y) > 0 ? -1 : 1;
    const knee = add(add(a, { x: aTop.x - a.x, y: aTop.y - a.y }, 1 / 3), off, 0.4 * away);
    // + and − centered in the gap just beyond each leg's hole, along the line of the legs:
    // holes are 0.5 square and 1 apart, so the 0.32-long strokes clear them (REQ-CMP-010).
    const plusAt = add(a, u, -0.5);
    const minusAt = add(k, u, 0.5);
    const S = 0.16;
    const dash = (c: { x: number; y: number }) =>
      `M ${fmt(c.x - S)} ${fmt(c.y)} L ${fmt(c.x + S)} ${fmt(c.y)}`;
    const lit = p.reading?.outputs['lit'] === true;
    const brightness =
      typeof p.reading?.outputs['brightness'] === 'number'
        ? (p.reading.outputs['brightness'] as number)
        : 0;
    const glow = lit ? 0.35 + 0.65 * Math.min(brightness, 1) : 0;
    // Past its rating the LED looks brighter still: a bigger, whiter halo (REQ-FAIL-004).
    const over = Math.min(Math.max(brightness - 1, 0), 3);
    const burned = p.damage?.kind === 'burned-out';
    return (
      <PartRoot
        p={p}
        extra={{ 'data-color': color, 'data-lit': String(lit), 'data-brightness': fmt(brightness) }}
      >
        {/* The anode is the long leg: drawn longer, with a bend, as on a real LED. */}
        <path
          class="part__leg"
          data-leg="anode"
          fill="none"
          d={`M ${fmt(a.x)} ${fmt(a.y)} L ${fmt(knee.x)} ${fmt(knee.y)} L ${fmt(aTop.x)} ${fmt(aTop.y)}`}
        />
        <line
          class="part__leg"
          data-leg="cathode"
          x1={fmt(k.x)}
          y1={fmt(k.y)}
          x2={fmt(kTop.x)}
          y2={fmt(kTop.y)}
        />
        <g data-region="body">
          {lit && !burned && (
            <circle
              class="part__glow"
              cx={fmt(dome.x)}
              cy={fmt(dome.y)}
              r={fmt(1.6 * Math.min(1 + 0.2 * over, 1.5))}
              fill={COLOR[color]}
              opacity={fmt(Math.min(glow * 0.45 + over * 0.08, 0.7))}
            />
          )}
          {lit && !burned && over > 0 && (
            <circle
              class="part__glow-hot"
              cx={fmt(dome.x)}
              cy={fmt(dome.y)}
              r={fmt(0.5 + 0.15 * over)}
              fill="#ffffff"
              opacity={fmt(Math.min(0.25 * over, 0.8))}
            />
          )}
          <circle
            class="part__body part__body--led"
            cx={fmt(dome.x)}
            cy={fmt(dome.y)}
            r={0.78}
            fill={COLOR[color]}
            opacity={0.55}
          />
          <circle
            class="part__led-core"
            cx={fmt(dome.x)}
            cy={fmt(dome.y)}
            r={0.5}
            fill={burned ? '#2b2b2b' : COLOR[color]}
            opacity={fmt(burned ? 0.9 : 0.25 + glow * 0.75)}
          />
          {burned && (
            <g class="part__burn" data-damage="burned-out">
              <circle cx={fmt(dome.x)} cy={fmt(dome.y)} r={0.78} class="part__burn-lens" />
              <path
                class="part__scorch"
                d={`M ${fmt(dome.x - 0.35)} ${fmt(dome.y - 0.2)} q 0.3 0.35 0.7 0.1 q -0.2 0.3 -0.45 0.35`}
              />
            </g>
          )}
          {/* Flat edge marks the cathode side. */}
          <line
            class="part__led-flat"
            x1={fmt(add(dome, u, 0.62).x + n.x * 0.55)}
            y1={fmt(add(dome, u, 0.62).y + n.y * 0.55)}
            x2={fmt(add(dome, u, 0.62).x - n.x * 0.55)}
            y2={fmt(add(dome, u, 0.62).y - n.y * 0.55)}
          />
        </g>
        <path
          class="part__sign part__sign--plus"
          d={`${dash(plusAt)} M ${fmt(plusAt.x)} ${fmt(plusAt.y - S)} L ${fmt(plusAt.x)} ${fmt(plusAt.y + S)}`}
        />
        <path class="part__sign part__sign--minus" d={dash(minusAt)} />
        <LegEnd at={a} pin="anode" grab />
        <LegEnd at={k} pin="cathode" grab />
      </PartRoot>
    );
  },
});
