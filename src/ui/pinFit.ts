/**
 * Pinned rows (guidelines: Pinned card; Phase 7a design §2, §5.9; REQ-INS-024). On wide screens
 * the inspector card and the pinned cards share one floating column. The inspector card gets the
 * space it needs in full first; the pinned cards take what is left, in full if they fit, else all
 * of them collapse to one-line rows (`data-rows` on the pinned column). In row form the rows keep
 * their height and the inspector card scrolls.
 *
 * Measured before paint, always from the card form, so the answer depends only on the content and
 * the column's height, never on the form shown now (no flip-flop).
 */

/** Layout rounding (px). */
export const PIN_FIT_EPS = 0.5;

export type PinnedForm = 'cards' | 'rows';

/**
 * Cards when the inspector card's full height (0 with nothing selected), the gap between it and
 * the cards, and the cards' full height fit the column's height; rows otherwise. Pure.
 */
export function pinnedForm(m: {
  /** The column's height: below the zoom row to the Meter card's top or the area's bottom. */
  available: number;
  /** The inspector card's full height, borders included; 0 when it isn't shown. */
  inspector: number;
  /** The pinned cards' full height in card form. */
  cards: number;
  /** The column's gap between the inspector card and the pinned cards. */
  gap: number;
}): PinnedForm {
  const used = m.inspector > 0 ? m.inspector + m.gap + m.cards : m.cards;
  return used <= m.available + PIN_FIT_EPS ? 'cards' : 'rows';
}

/** An element's full height: its content (scrolled or not) plus its borders. */
function fullHeight(el: HTMLElement): number {
  return el.scrollHeight + (el.offsetHeight - el.clientHeight);
}

/** The stack's height limit (px): its inline `maxHeight` or the stylesheet's. */
function limitOf(stack: HTMLElement): number {
  const px = parseFloat(getComputedStyle(stack).maxHeight);
  return Number.isFinite(px) ? px : Infinity;
}

/**
 * Shows the pinned column in `stack` as cards or rows (`data-rows`), measured from the card form.
 * Returns the form chosen, or null with no pinned column.
 */
export function fitPinned(stack: HTMLElement): PinnedForm | null {
  const pinned = stack.querySelector<HTMLElement>(':scope > .pinned-cards');
  if (!pinned) return null;
  const inspector = stack.querySelector<HTMLElement>(':scope > .side--inspector');
  const wasRows = pinned.hasAttribute('data-rows');
  if (wasRows) pinned.removeAttribute('data-rows');
  const form = pinnedForm({
    available: limitOf(stack),
    inspector: inspector ? fullHeight(inspector) : 0,
    cards: fullHeight(pinned),
    gap: parseFloat(getComputedStyle(stack).rowGap) || 0,
  });
  if (form === 'rows') pinned.setAttribute('data-rows', '');
  return form;
}
