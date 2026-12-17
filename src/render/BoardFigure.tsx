/**
 * A board figure (Phase 5 design §10.6; REQ-LES-023): a cropped drawing of the real board,
 * turned like the player's board, with numbered badges and a numbered caption list that is
 * also its text alternative.
 */
import { BOARD_BOUNDS, CHANNEL, RAIL_Y } from '../board/geometry.ts';
import type { RailId } from '../board/keys.ts';
import { holePoint } from '../circuit/geometry.ts';
import type { CircuitDocument } from '../circuit/document.ts';
import type { Figure } from '../lessons/schema.ts';
import type { AppStore } from '../store/appStore.ts';
import { BoardBase, BoardLabels, HoleGrid } from './boardLayers.tsx';
import { EndsLayer, PartsLayer, WiresLayer } from './sceneLayers.tsx';
import type { Rotation } from './viewport.ts';

/** Room either side of the figure's rows, in board units: enough for the column letters by row 1. */
const ROW_MARGIN = 2.5;
/** Badge radius and its offset from the target, in board units. */
const BADGE_R = 0.75;
const BADGE_LIFT = 1.6;

const turn = (r: Rotation, p: { x: number; y: number }) => (r === 0 ? p : { x: -p.y, y: p.x });

export function figureLayout(figure: Figure, rotation: Rotation) {
  const [first, last] = figure.rows;
  const mid = (first + last) / 2;
  const box = {
    minX: Math.max(BOARD_BOUNDS.minX, first - ROW_MARGIN),
    maxX: Math.min(BOARD_BOUNDS.maxX, last + ROW_MARGIN),
    minY: BOARD_BOUNDS.minY,
    maxY: BOARD_BOUNDS.maxY,
  };
  const corners = [
    turn(rotation, { x: box.minX, y: box.minY }),
    turn(rotation, { x: box.maxX, y: box.maxY }),
  ];
  const x = Math.min(...corners.map((c) => c.x));
  const y = Math.min(...corners.map((c) => c.y));
  const viewBox = {
    x,
    y,
    w: Math.max(...corners.map((c) => c.x)) - x,
    h: Math.max(...corners.map((c) => c.y)) - y,
  };
  const badges = figure.labels.flatMap((l, i) => {
    const t =
      l.target === 'channel'
        ? { x: mid, y: (CHANNEL.y1 + CHANNEL.y2) / 2 }
        : l.target in RAIL_Y
          ? { x: mid, y: RAIL_Y[l.target as RailId] }
          : holePoint(l.target);
    if (!t) return [];
    const target = turn(rotation, t);
    // Lift the badge off its target towards the figure's middle, so it never hides it.
    const up = target.y > viewBox.y + viewBox.h / 2 ? -1 : 1;
    return [{ n: i + 1, text: l.text, target, at: { x: target.x, y: target.y + up * BADGE_LIFT } }];
  });
  return { viewBox, badges };
}

/** The numbered captions: what the badges mean, and the figure's text alternative. */
export function FigureCaptions(props: { figure: Figure }) {
  return (
    <ol class="figure__captions" data-testid="figure-captions">
      {props.figure.labels.map((l, i) => (
        <li key={i}>
          <span class="figure__number" aria-hidden="true">
            {i + 1}
          </span>
          {l.text}
        </li>
      ))}
    </ol>
  );
}

export function BoardFigure(props: {
  figure: Figure;
  rotation: Rotation;
  /** With `showStart`, the lesson's start circuit is drawn on it too. */
  store?: AppStore;
  start?: CircuitDocument;
}) {
  const { figure, rotation, store, start } = props;
  const { viewBox: v, badges } = figureLayout(figure, rotation);
  return (
    <figure class="figure" data-testid="board-figure">
      <svg
        class="figure__board"
        viewBox={`${v.x} ${v.y} ${v.w} ${v.h}`}
        aria-hidden="true"
        preserveAspectRatio="xMidYMid meet"
      >
        <g transform={rotation === 0 ? undefined : 'matrix(0 1 -1 0 0 0)'}>
          <BoardBase splitRails={false} />
          <HoleGrid />
          {figure.showStart && store && start && (
            <>
              <WiresLayer store={store} doc={start} />
              <PartsLayer store={store} doc={start} />
              <EndsLayer store={store} doc={start} />
            </>
          )}
          <BoardLabels rotation={rotation} />
        </g>
        {badges.map((b) => (
          <g key={b.n} class="figure__badge">
            <line x1={b.target.x} y1={b.target.y} x2={b.at.x} y2={b.at.y} />
            <circle cx={b.target.x} cy={b.target.y} r={0.35} class="figure__dot" />
            <circle cx={b.at.x} cy={b.at.y} r={BADGE_R} />
            <text
              x={b.at.x}
              y={b.at.y}
              font-size={1}
              text-anchor="middle"
              dominant-baseline="central"
            >
              {b.n}
            </text>
          </g>
        ))}
      </svg>
      <FigureCaptions figure={figure} />
    </figure>
  );
}
