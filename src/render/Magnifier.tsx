/**
 * Loupe above the finger while dragging on touch (REQ-INT-005; design §8): a circular,
 * 3× view of the scene centred on the hole the item will land in.
 */
import { holePoint } from '../circuit/geometry.ts';
import type { AppStore } from '../store/appStore.ts';
import { fmt } from './visual.ts';

export const LOUPE_RADIUS = 48;
export const LOUPE_LIFT = 72;
const LOUPE_ZOOM = 3;

export function Magnifier(props: { store: AppStore }) {
  const { store } = props;
  const drag = store.editor.drag.value;
  const pointer = store.pointer.value;
  if (!drag || !pointer || pointer.kind !== 'touch' || !drag.focus) return null;
  const focus = holePoint(drag.focus);
  if (!focus) return null;
  const v = store.viewport.value;
  const area = store.area.value;
  const cx = Math.min(Math.max(pointer.x, LOUPE_RADIUS + 4), area.w - LOUPE_RADIUS - 4);
  const cy = Math.max(pointer.y - LOUPE_LIFT - 40, LOUPE_RADIUS + 4);
  const k = v.scale * LOUPE_ZOOM;
  const rot = v.rotation === 90 ? ' rotate(90)' : '';
  return (
    <g
      class="loupe"
      data-testid="magnifier"
      data-hole={drag.focus}
      transform={`translate(${fmt(cx)} ${fmt(cy)})`}
    >
      <defs>
        <clipPath id="loupe-clip">
          <circle r={LOUPE_RADIUS} />
        </clipPath>
      </defs>
      <circle class="loupe__bg" r={LOUPE_RADIUS} />
      <g clip-path="url(#loupe-clip)">
        <use
          href="#scene"
          transform={`scale(${fmt(k)})${rot} translate(${fmt(-focus.x)} ${fmt(-focus.y)})`}
        />
        <circle class="loupe__target" r={0.5 * k} />
      </g>
      <circle class="loupe__rim" r={LOUPE_RADIUS} />
      <text class="loupe__label" y={LOUPE_RADIUS + 14} text-anchor="middle">
        {drag.focus}
      </text>
    </g>
  );
}
