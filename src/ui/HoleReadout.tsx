/** Live text naming the highlighted hole (REQ-BB-016). */
import type { AppStore } from '../store/appStore.ts';
import { describeHole } from './holeText.ts';

export function HoleReadout(props: {
  store: AppStore;
  /** Where it sits instead of the bottom-left corner: beside or above the scope card. */
  at?: { left: number; bottom: number; maxWidth: number } | null;
}) {
  const { store } = props;
  const hole = store.hoveredHole.value;
  const text = hole
    ? describeHole(
        store.board.value,
        hole,
        store.viewport.value.rotation,
        store.highlightedHoles.value.length,
      )
    : '';
  return (
    <div
      class="readout"
      aria-live="polite"
      data-testid="hole-readout"
      {...(props.at
        ? {
            style: {
              left: `${props.at.left}px`,
              bottom: `${props.at.bottom}px`,
              maxWidth: `${props.at.maxWidth}px`,
            },
          }
        : {})}
    >
      {text && <span class="readout__text">{text}</span>}
    </div>
  );
}
