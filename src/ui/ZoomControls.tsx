/** Zoom in / out / fit buttons (REQ-BB-014). */
import type { AppStore } from '../store/appStore.ts';

const STEP = 1.5;

export function ZoomControls(props: { store: AppStore }) {
  const { store } = props;
  return (
    <div class="zoom" role="group" aria-label="Zoom">
      <button
        type="button"
        class="icon-button"
        aria-label="Zoom out"
        onClick={() => store.zoomBy(1 / STEP)}
      >
        −
      </button>
      <button
        type="button"
        class="icon-button"
        aria-label="Zoom in"
        onClick={() => store.zoomBy(STEP)}
      >
        +
      </button>
      <button
        type="button"
        class="icon-button"
        aria-label="Fit board"
        onClick={() => store.fitView()}
      >
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
          <path
            d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
          />
        </svg>
      </button>
    </div>
  );
}
