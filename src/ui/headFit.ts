/**
 * Card head fit (guidelines: Panel; Phase 7a design §2, Card head). A part or wire card's name
 * sits beside its label; when it would run past its place there (next to the icon actions), the
 * head gets `data-wrap` and the name takes its own line under them, full width. Never cut off.
 *
 * Measured before paint, always from the one-line layout, so it can't flip between the two: when
 * the head is attached or its name changes (the ref), when its width changes (a ResizeObserver,
 * whose callbacks run before paint) and once fonts are ready.
 */

/** Layout rounding (px): a name that fits ends within half a pixel of its box. */
const EPS = 0.5;

/** Whether a one-line name runs past its box. Pure. */
export function nameOverflows(scrollWidth: number, clientWidth: number): boolean {
  return scrollWidth - clientWidth > EPS;
}

/** Puts the head's name on its own line if it doesn't fit beside the label. */
export function fitHead(head: HTMLElement): void {
  const name = head.querySelector<HTMLElement>('.inspector__name');
  if (!name || head.clientWidth === 0) return;
  delete head.dataset['wrap'];
  if (nameOverflows(name.scrollWidth, name.clientWidth)) head.dataset['wrap'] = '';
}

const fitted = new WeakMap<HTMLElement, string>();
const widths = new WeakMap<Element, number>();
const heads = new Set<HTMLElement>();
let observer: ResizeObserver | null = null;

function refitAll() {
  for (const h of heads) if (h.isConnected) fitHead(h);
}

function watch(head: HTMLElement) {
  if (typeof ResizeObserver === 'undefined') return;
  if (!observer) {
    observer = new ResizeObserver((entries) => {
      for (const e of entries) {
        const h = e.target as HTMLElement;
        // Only a change of width can change the fit; the head's height follows it.
        if (widths.get(h) === h.clientWidth) continue;
        widths.set(h, h.clientWidth);
        fitHead(h);
      }
      for (const h of heads) if (!h.isConnected) heads.delete(h);
    });
    void document.fonts?.ready.then(refitAll);
  }
  if (!heads.has(head)) {
    heads.add(head);
    observer.observe(head);
  }
}

/**
 * The head's ref for a name: fits the head when it is attached or the name changes, and keeps
 * it fitted as its width changes.
 */
export function headRef(name: string): (el: HTMLElement | null) => void {
  return (el) => {
    if (!el) return;
    if (fitted.get(el) !== name) {
      fitted.set(el, name);
      fitHead(el);
    }
    watch(el);
  };
}
