import { add, angleDeg, boxesAround, defineVisual, fmt, unit } from '../../render/visual.ts';
import { iconText, LegEnd, PartRoot } from '../../render/visualKit.tsx';
import { positionOf } from './model.ts';

const HALF = 1.5;
const KNOB = 0.85;

/** The knob's pointer angle in degrees: −135° at 0 % to +135° at 100 %, 0° pointing away from the legs. */
export const pointerAngle = (p: number): number => -135 + 270 * p;

/** Square body over the three legs with a round knob and pointer (design §5.7; REQ-CMP-015). */
export default defineVisual({
  kind: 'potentiometer',
  /** Blue body, cream knob pointing up, and its value, "10k" (REQ-CMP-015). */
  binIcon(look) {
    return (
      <>
        <rect x="2" y="2" width="28" height="28" rx="2" fill="#2f6fa8" />
        <circle cx="16" cy="11" r="7" fill="#e6e2d8" stroke="#555" />
        <line
          x1="16"
          y1="11"
          x2="16"
          y2="5.5"
          stroke="#222"
          stroke-width="2"
          stroke-linecap="round"
        />
        {iconText(look.text ?? '10k', { x: 16, y: 28, size: 9, fill: '#fff', maxWidth: 24 })}
      </>
    );
  },
  bodyRects(pins) {
    const a = pins['a'];
    const w = pins['wiper'];
    const b = pins['b'];
    if (!a || !w || !b) return [];
    return boxesAround(w, unit(a, b), HALF, HALF);
  },
  Body(p) {
    const a = p.pins['a'];
    const w = p.pins['wiper'];
    const b = p.pins['b'];
    if (!a || !w || !b) return <g />;
    const pos = positionOf(p.inputs);
    const u = unit(a, b);
    const ang = pointerAngle(pos);
    return (
      <PartRoot p={p} extra={{ 'data-position': String(Math.round(pos * 100)) }}>
        <g transform={`translate(${fmt(w.x)} ${fmt(w.y)}) rotate(${fmt(angleDeg(a, b))})`}>
          <rect
            data-region="body"
            class="part__body part__body--pot"
            x={-HALF}
            y={-HALF}
            width={HALF * 2}
            height={HALF * 2}
            rx={0.15}
          />
          <g data-region="knob" data-knob="true">
            <circle class="part__knob" cx={0} cy={0} r={KNOB} />
            <line
              class="part__knob-pointer"
              data-pointer-angle={fmt(ang)}
              x1={0}
              y1={0}
              x2={0}
              y2={-KNOB * 0.85}
              transform={`rotate(${fmt(ang)})`}
            />
          </g>
        </g>
        {/* End letters just beyond the outer legs, as on the slide switch (REQ-CMP-010). */}
        {(
          [
            ['A', add(a, u, -0.45)],
            ['B', add(b, u, 0.45)],
          ] as const
        ).map(([l, at]) => (
          <text
            key={l}
            data-letter={l}
            class="part__letter"
            x={fmt(at.x)}
            y={fmt(at.y)}
            text-anchor="middle"
            dominant-baseline="central"
          >
            {l}
          </text>
        ))}
        <LegEnd at={a} pin="a" />
        {/* The wiper's leg end sits in the knob's middle, so pressing it turns the knob too. */}
        <g data-region="knob" data-knob="true">
          <LegEnd at={w} pin="wiper" />
        </g>
        <LegEnd at={b} pin="b" />
      </PartRoot>
    );
  },
});
