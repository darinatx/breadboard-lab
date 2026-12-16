import { add, defineVisual, fmt, mid, normal, unit } from '../../render/visual.ts';
import { LegEnd, PartRoot } from '../../render/visualKit.tsx';

const COLOR: Record<string, string> = {
  red: '#ff3b3b',
  yellow: '#ffd23b',
  green: '#3bd96b',
  blue: '#3b8bff',
  white: '#f4f7ff',
};

export default defineVisual({
  kind: 'led',
  Body(p) {
    const a = p.pins['anode'];
    const k = p.pins['cathode'];
    if (!a || !k) return <g />;
    const color = String(p.variant.params['color'] ?? 'red');
    const u = unit(a, k);
    const n = normal(u);
    const dome = add(mid(a, k), n, 1.1);
    const aTop = add(dome, u, -0.3);
    const kTop = add(dome, u, 0.3);
    const knee = add(add(a, u, -0.45), n, 0.55);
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
