/** Static and highlight layers of the board SVG, in board units (design §6). */
import { memo } from 'preact/compat';
import {
  BOARD_BOUNDS,
  CHANNEL,
  COLUMN_LABEL_X,
  COLUMN_Y,
  positionOf,
  RAIL_Y,
  railX,
  ROW_LABEL_Y,
  SPLIT_X,
} from '../board/geometry.ts';
import {
  allHoleKeys,
  COLUMNS,
  parseHoleKey,
  RAILS,
  ROW_COUNT,
  type HoleKey,
  type RailId,
} from '../board/keys.ts';
import type { Rotation } from './viewport.ts';

const HOLE = 0.5;
const STRIPE_Y: Record<RailId, number> = {
  'top+': -0.6,
  'top-': 1.55,
  'bottom-': 15.45,
  'bottom+': 17.6,
};
const STRIPE_X1 = railX(1) - 0.8;
const STRIPE_X2 = railX(50) + 0.8;

const HOLES = allHoleKeys().flatMap((key) => {
  const r = parseHoleKey(key);
  return r.ok ? [{ key, ...positionOf(r.value) }] : [];
});
const holePos = new Map(HOLES.map((h) => [h.key, h]));

const ROW_LABELS = [1, ...Array.from({ length: 12 }, (_, i) => (i + 1) * 5)].filter(
  (n) => n <= ROW_COUNT,
);

/** Text that stays upright when the board is rotated (REQ-MOB-007). */
function Label(props: { x: number; y: number; rotation: Rotation; text: string; class?: string }) {
  const { x, y, rotation, text } = props;
  const w = 0.32 * text.length + 0.18;
  const h = 0.62;
  return (
    <g>
      <rect
        class="board__label-back"
        x={x - (rotation === 90 ? h : w) / 2}
        y={y - (rotation === 90 ? w : h) / 2}
        width={rotation === 90 ? h : w}
        height={rotation === 90 ? w : h}
        rx={0.15}
      />
      <text
        x={x}
        y={y}
        class={props.class ?? 'board__label'}
        text-anchor="middle"
        dominant-baseline="central"
        transform={rotation === 90 ? `rotate(-90 ${x} ${y})` : undefined}
      >
        {text}
      </text>
    </g>
  );
}

export const BoardBase = memo(function BoardBase(props: { splitRails: boolean }) {
  const { splitRails } = props;
  const b = BOARD_BOUNDS;
  return (
    <g class="board__base">
      <rect
        class="board__body"
        x={b.minX}
        y={b.minY}
        width={b.maxX - b.minX}
        height={b.maxY - b.minY}
        rx={0.6}
      />
      <rect
        class="board__channel"
        x={b.minX + 0.4}
        y={CHANNEL.y1 + 0.15}
        width={b.maxX - b.minX - 0.8}
        height={CHANNEL.y2 - CHANNEL.y1 - 0.3}
        rx={0.2}
      />
      {RAILS.map((rail) => {
        const y = STRIPE_Y[rail];
        const cls = `board__stripe board__stripe--${rail.endsWith('+') ? 'plus' : 'minus'}`;
        return (
          <g key={rail}>
            {splitRails ? (
              <>
                <line class={cls} x1={STRIPE_X1} x2={SPLIT_X - 0.45} y1={y} y2={y} />
                <line class={cls} x1={SPLIT_X + 0.45} x2={STRIPE_X2} y1={y} y2={y} />
                <line
                  class="board__split"
                  data-split-marker={rail}
                  x1={SPLIT_X}
                  x2={SPLIT_X}
                  y1={RAIL_Y[rail] - 0.45}
                  y2={RAIL_Y[rail] + 0.45}
                />
              </>
            ) : (
              <line class={cls} x1={STRIPE_X1} x2={STRIPE_X2} y1={y} y2={y} />
            )}
          </g>
        );
      })}
    </g>
  );
});

/**
 * Rail signs, row numbers and column letters, each on a small backing in the board's color,
 * drawn above wires and parts so nothing hides them (REQ-LAY-004).
 */
export const BoardLabels = memo(function BoardLabels(props: { rotation: Rotation }) {
  const { rotation } = props;
  return (
    <g class="board__labels" aria-hidden="true">
      {RAILS.map((rail) => {
        const plus = rail.endsWith('+');
        const cls = `board__sign board__sign--${plus ? 'plus' : 'minus'}`;
        return [1.2, 62.8].map((x) => (
          <Label
            key={`${rail}${x}`}
            x={x}
            y={RAIL_Y[rail]}
            rotation={rotation}
            text={plus ? '+' : '−'}
            class={cls}
          />
        ));
      })}
      {ROW_LABELS.flatMap((n) =>
        [ROW_LABEL_Y.top, ROW_LABEL_Y.bottom].map((y) => (
          <Label key={`r${n}${y}`} x={n} y={y} rotation={rotation} text={String(n)} />
        )),
      )}
      {COLUMNS.flatMap((c) =>
        [COLUMN_LABEL_X.left, COLUMN_LABEL_X.right].map((x) => (
          <Label key={`c${c}${x}`} x={x} y={COLUMN_Y[c]} rotation={rotation} text={c} />
        )),
      )}
    </g>
  );
});

/** All 830 holes; rendered once (ADR-001). */
export const HoleGrid = memo(function HoleGrid() {
  return (
    <g class="board__holes">
      {HOLES.map((h) => (
        <rect
          key={h.key}
          data-hole={h.key}
          class="board__hole"
          x={h.x - HOLE / 2}
          y={h.y - HOLE / 2}
          width={HOLE}
          height={HOLE}
          rx={0.08}
        />
      ))}
    </g>
  );
});

/** Ring + lighter fill on each highlighted hole, so it doesn't rely on color alone (REQ-BB-015). */
export function HighlightLayer(props: { holes: readonly HoleKey[] }) {
  return (
    <g class="board__highlights" aria-hidden="true">
      {props.holes.map((key) => {
        const p = holePos.get(key);
        if (!p) return null;
        return (
          <g key={key} data-highlight-hole={key}>
            <rect
              class="board__ring"
              x={p.x - 0.42}
              y={p.y - 0.42}
              width={0.84}
              height={0.84}
              rx={0.18}
            />
            <rect
              class="board__hole board__hole--lit"
              x={p.x - HOLE / 2}
              y={p.y - HOLE / 2}
              width={HOLE}
              height={HOLE}
              rx={0.08}
            />
          </g>
        );
      })}
    </g>
  );
}
