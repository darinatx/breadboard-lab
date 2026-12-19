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

export default defineVisual({
  kind: 'diode',
  /** Black body with its silver cathode band. */
  binIcon() {
    return (
      <>
        <line x1="2" y1="16" x2="30" y2="16" class="pi-leg" />
        <rect x="9" y="12" width="14" height="8" rx="2" fill="#2a2a2a" />
        <rect x="19" y="12" width="2" height="8" fill="#d8d8d8" />
      </>
    );
  },
  bodyRects(pins) {
    const a = pins['anode'];
    const b = pins['cathode'];
    if (!a || !b) return [];
    const half = Math.min(2.2, Math.max(dist(a, b) - 0.6, 1.2)) / 2;
    return boxesAround(mid(a, b), unit(a, b), half, 0.34);
  },
  Body(p) {
    const a = p.pins['anode'];
    const k = p.pins['cathode'];
    if (!a || !k) return <g />;
    const c = mid(a, k);
    const u = unit(a, k);
    const half = Math.min(2.2, Math.max(dist(a, k) - 0.6, 1.2)) / 2;
    return (
      <PartRoot p={p}>
        <Leg from={a} to={add(c, u, -half)} />
        <Leg from={k} to={add(c, u, half)} />
        <g
          transform={`translate(${fmt(c.x)} ${fmt(c.y)}) rotate(${fmt(angleDeg(a, k))})`}
          data-region="body"
        >
          <rect
            class="part__body part__body--diode"
            x={-half}
            y={-0.34}
            width={half * 2}
            height={0.68}
            rx={0.2}
          />
          {/* Cathode band (REQ-CMP-010). */}
          <rect
            class="part__band"
            data-cathode-band="true"
            x={half - 0.5}
            y={-0.34}
            width={0.22}
            height={0.68}
          />
        </g>
        <LegEnd at={a} pin="anode" grab />
        <LegEnd at={k} pin="cathode" grab />
      </PartRoot>
    );
  },
});
