import { visualFor } from '../render/visualRegistry.ts';

/**
 * A bin icon (REQ-INT-001): each part folder draws its own through its visual's `binIcon`, in
 * the chosen variant's swatch and icon text, so the bin needs no separate swatch (guidelines: Bin
 * row) and names no part (ADR-006). A kind without one gets a neutral chip.
 */
export function PartIcon(props: {
  kind: string;
  swatch?: readonly string[] | undefined;
  /** The chosen variant's icon text, e.g. a battery's "6V". */
  text?: string | undefined;
}) {
  const draw = visualFor(props.kind)?.binIcon;
  return (
    <svg class="part-icon" viewBox="0 0 32 32" width="32" height="32" aria-hidden="true">
      {draw ? (
        draw({ swatch: props.swatch, text: props.text })
      ) : (
        <rect
          data-fallback="true"
          class="part-icon__chip"
          x="6"
          y="8"
          width="20"
          height="16"
          rx="2"
        />
      )}
    </svg>
  );
}
