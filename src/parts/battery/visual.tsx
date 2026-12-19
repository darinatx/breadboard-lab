import { defaultBody } from '../../circuit/placement.ts';
import { defineVisual, fmt } from '../../render/visual.ts';
import { iconText, LegEnd, PartRoot } from '../../render/visualKit.tsx';

const SIZE: Record<string, { w: number; h: number; label: string }> = {
  'battery-9v': { w: 3.2, h: 2, label: '9V' },
  'battery-aa2': { w: 4, h: 1.8, label: '2×AA 3V' },
  'battery-aa4': { w: 5, h: 2.2, label: '4×AA 6V' },
};

export default defineVisual({
  kind: 'battery',
  /** The case with the chosen pack's voltage (REQ-INT-001). */
  binIcon(look) {
    return (
      <>
        <rect x="5" y="9" width="22" height="16" rx="2" fill="#33373f" stroke="#888" />
        <rect x="9" y="5" width="4" height="4" fill="#bbb" />
        <rect x="19" y="5" width="4" height="4" fill="#bbb" />
        {iconText(look.text ?? '9V', { x: 16, y: 21, size: 9, fill: '#fff', maxWidth: 20 })}
      </>
    );
  },
  bodyRects(pins, part) {
    const body = part.body ?? defaultBody(pins);
    const s = SIZE[part.defId] ?? { w: 3.2, h: 2 };
    return [{ x: fmt(body.x - s.w / 2), y: fmt(body.y - s.h / 2), w: s.w, h: s.h }];
  },
  Body(p) {
    const plus = p.pins['+'];
    const minus = p.pins['-'];
    // No stored body (lessons, older saves): the same off-board spot placement uses.
    const body = p.body ?? p.part.body ?? defaultBody(p.pins);
    const s = SIZE[p.variant.defId] ?? { w: 3.2, h: 2, label: 'V' };
    const hot = (p.reading?.load ?? 0) > 1;
    const scorched = p.damage?.kind === 'overheated';
    const tPlus = { x: body.x - s.w / 4, y: body.y };
    const tMinus = { x: body.x + s.w / 4, y: body.y };
    const lead = (from: { x: number; y: number }, to: { x: number; y: number }) =>
      `M ${fmt(from.x)} ${fmt(from.y)} Q ${fmt(from.x)} ${fmt((from.y + to.y) / 2)} ${fmt(to.x)} ${fmt(to.y)}`;
    return (
      <PartRoot p={p}>
        {plus && <path class="part__lead part__lead--plus" d={lead(tPlus, plus)} />}
        {minus && <path class="part__lead part__lead--minus" d={lead(tMinus, minus)} />}
        <g data-region="body" class={hot ? 'part__shimmer' : undefined} data-hot={String(hot)}>
          <rect
            class="part__body part__body--battery"
            x={fmt(body.x - s.w / 2)}
            y={fmt(body.y - s.h / 2)}
            width={s.w}
            height={s.h}
            rx={0.25}
          />
          <text
            class="part__text"
            x={fmt(body.x)}
            y={fmt(body.y + 0.1)}
            text-anchor="middle"
            dominant-baseline="central"
          >
            {s.label}
          </text>
          <text
            class="part__text part__text--small"
            x={fmt(tPlus.x)}
            y={fmt(body.y - s.h / 2 + 0.45)}
            text-anchor="middle"
          >
            +
          </text>
          <text
            class="part__text part__text--small"
            x={fmt(tMinus.x)}
            y={fmt(body.y - s.h / 2 + 0.45)}
            text-anchor="middle"
          >
            −
          </text>
          {scorched && (
            <ellipse
              class="part__scorch-case"
              data-damage="overheated"
              cx={fmt(body.x + s.w * 0.15)}
              cy={fmt(body.y + s.h * 0.1)}
              rx={fmt(s.w * 0.3)}
              ry={fmt(s.h * 0.35)}
            />
          )}
        </g>
        {plus && <LegEnd at={plus} pin="+" grab />}
        {minus && <LegEnd at={minus} pin="-" grab />}
      </PartRoot>
    );
  },
});
