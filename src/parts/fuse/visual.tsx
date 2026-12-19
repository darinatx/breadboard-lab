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

/** A glass tube with metal caps and a thin wire inside (REQ-FAIL-010). */
export default defineVisual({
  kind: 'fuse',
  /** Glass tube between metal caps, its thin wire inside. */
  binIcon() {
    return (
      <>
        <line x1="1" y1="16" x2="31" y2="16" class="pi-leg" />
        <rect
          x="6"
          y="11"
          width="20"
          height="10"
          rx="2"
          fill="#dcebf5"
          fill-opacity="0.55"
          stroke="#9fb3c2"
        />
        <line x1="9" y1="16" x2="23" y2="16" stroke="#8a8f94" stroke-width="1.2" />
        <rect
          x="4"
          y="10.5"
          width="5"
          height="11"
          rx="1.5"
          fill="#c9ccd1"
          stroke="#8a8f94"
          stroke-width="0.6"
        />
        <rect
          x="23"
          y="10.5"
          width="5"
          height="11"
          rx="1.5"
          fill="#c9ccd1"
          stroke="#8a8f94"
          stroke-width="0.6"
        />
      </>
    );
  },
  bodyRects(pins) {
    const a = pins['1'];
    const b = pins['2'];
    if (!a || !b) return [];
    const half = Math.min(2.6, Math.max(dist(a, b) - 0.6, 1.2)) / 2;
    return boxesAround(mid(a, b), unit(a, b), half, 0.42);
  },
  Body(p) {
    const a = p.pins['1'];
    const b = p.pins['2'];
    if (!a || !b) return <g />;
    const c = mid(a, b);
    const u = unit(a, b);
    const half = Math.min(2.6, Math.max(dist(a, b) - 0.6, 1.2)) / 2;
    const cap = Math.min(0.5, half * 0.3);
    const blown = p.damage?.kind === 'blown';
    return (
      <PartRoot p={p}>
        <Leg from={a} to={add(c, u, -half)} />
        <Leg from={b} to={add(c, u, half)} />
        <g
          transform={`translate(${fmt(c.x)} ${fmt(c.y)}) rotate(${fmt(angleDeg(a, b))})`}
          data-region="body"
        >
          <rect
            class={`part__body part__body--fuse-glass${blown ? ' part__body--fuse-blown' : ''}`}
            {...(blown ? { 'data-damage': 'blown' } : {})}
            x={-half}
            y={-0.4}
            width={half * 2}
            height={0.8}
            rx={0.15}
          />
          {blown ? (
            <>
              <line
                class="part__fuse-wire"
                data-fuse-wire="gap"
                x1={-half + cap}
                y1={0}
                x2={-0.25}
                y2={0.08}
              />
              <line
                class="part__fuse-wire"
                data-fuse-wire="gap"
                x1={0.25}
                y1={-0.08}
                x2={half - cap}
                y2={0}
              />
            </>
          ) : (
            <line
              class="part__fuse-wire"
              data-fuse-wire="intact"
              x1={-half + cap}
              y1={0}
              x2={half - cap}
              y2={0}
            />
          )}
          <rect class="part__fuse-cap" x={-half} y={-0.42} width={cap} height={0.84} rx={0.08} />
          <rect
            class="part__fuse-cap"
            x={half - cap}
            y={-0.42}
            width={cap}
            height={0.84}
            rx={0.08}
          />
        </g>
        <LegEnd at={a} pin="1" grab />
        <LegEnd at={b} pin="2" grab />
      </PartRoot>
    );
  },
});
