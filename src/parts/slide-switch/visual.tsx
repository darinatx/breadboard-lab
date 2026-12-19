import { add, angleDeg, boxesAround, defineVisual, fmt, unit } from '../../render/visual.ts';
import { LegEnd, PartRoot } from '../../render/visualKit.tsx';

export default defineVisual({
  kind: 'slide-switch',
  /** Blue body with its white slider. */
  binIcon() {
    return (
      <>
        <rect x="4" y="11" width="24" height="10" rx="2" fill="#2b5fa8" />
        <rect x="9" y="12" width="7" height="8" rx="1" fill="#e9e9e9" />
      </>
    );
  },
  bodyRects(pins) {
    const a = pins['a'];
    const c = pins['common'];
    const b = pins['b'];
    if (!a || !c || !b) return [];
    return boxesAround(c, unit(a, b), 1.6, 0.7);
  },
  Body(p) {
    const a = p.pins['a'];
    const c = p.pins['common'];
    const b = p.pins['b'];
    if (!a || !c || !b) return <g />;
    const position = p.inputs['position'] === 'b' ? 'b' : 'a';
    const u = unit(a, b);
    const handle = add(c, u, position === 'a' ? -0.55 : 0.55);
    return (
      <PartRoot p={p} extra={{ 'data-position': position }}>
        <g transform={`translate(${fmt(c.x)} ${fmt(c.y)}) rotate(${fmt(angleDeg(a, b))})`}>
          <rect
            data-region="body"
            class="part__body part__body--switch"
            x={-1.6}
            y={-0.7}
            width={3.2}
            height={1.4}
            rx={0.2}
          />
        </g>
        {/* Handle: tap or click to flip (REQ-INS-004). */}
        <g
          transform={`translate(${fmt(handle.x)} ${fmt(handle.y)}) rotate(${fmt(angleDeg(a, b))})`}
          data-region="actuator"
        >
          <rect class="part__actuator" x={-0.55} y={-0.5} width={1.1} height={1} rx={0.15} />
        </g>
        {/* A and B half a hole beyond the outer legs, on the body, clear of holes and handle (REQ-CMP-010). */}
        {(
          [
            ['A', add(a, u, -0.5)],
            ['B', add(b, u, 0.5)],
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
        <LegEnd at={c} pin="common" />
        <LegEnd at={b} pin="b" />
      </PartRoot>
    );
  },
});
