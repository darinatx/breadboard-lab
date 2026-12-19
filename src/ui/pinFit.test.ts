import { afterEach, describe, expect, it, vi } from 'vitest';
import { fitPinned, PIN_FIT_EPS, pinnedForm } from './pinFit.ts';

/** The exit-review column at 1280 × 800: 381 px to the Meter card, S1's card, R1's and C1's. */
const EXIT = { available: 381, inspector: 253, cards: 408, gap: 8 };

describe('pinned cards or rows (guidelines: Pinned card)', () => {
  it('REQ-INS-024, REQ-UI-011: the inspector card is sized first; cards that do not fit what is left become rows', () => {
    // 253 + 8 + 408 = 669 px in a 381 px column: rows, and S1's card keeps its 253 px.
    expect(pinnedForm(EXIT)).toBe('rows');
    // The same cards under a short card fit: cards.
    expect(pinnedForm({ ...EXIT, inspector: 100, cards: 270 })).toBe('cards');
  });

  it('REQ-INS-024, REQ-UI-011: with nothing selected the cards sit alone and collapse only if they do not fit in full', () => {
    expect(pinnedForm({ ...EXIT, inspector: 0, available: 663 })).toBe('cards');
    expect(pinnedForm({ ...EXIT, inspector: 0, available: 408 })).toBe('cards');
    // The gap is only between the inspector card and the cards.
    expect(pinnedForm({ ...EXIT, inspector: 0, available: 407 })).toBe('rows');
  });

  it('REQ-INS-024: an exact fit is cards; sub-pixel rounding counts as fitting', () => {
    expect(pinnedForm({ available: 669, inspector: 253, cards: 408, gap: 8 })).toBe('cards');
    expect(pinnedForm({ available: 669 - PIN_FIT_EPS, inspector: 253, cards: 408, gap: 8 })).toBe(
      'cards',
    );
    expect(pinnedForm({ available: 668, inspector: 253, cards: 408, gap: 8 })).toBe('rows');
  });

  it('REQ-INS-024: an unlimited column always shows cards', () => {
    expect(pinnedForm({ ...EXIT, available: Infinity })).toBe('cards');
  });
});

/** A fake element: its height in each form, and its attributes. */
function fakeEl(heights: { cards: number; rows?: number }, attrs: Record<string, string> = {}) {
  const el = {
    attrs: { ...attrs },
    hasAttribute: (n: string) => n in el.attrs,
    removeAttribute: (n: string) => void delete el.attrs[n],
    setAttribute: (n: string, v: string) => void (el.attrs[n] = v),
    get scrollHeight() {
      return 'data-rows' in el.attrs ? (heights.rows ?? heights.cards) : heights.cards;
    },
    // A 1 px border all round.
    get clientHeight() {
      return el.scrollHeight;
    },
    get offsetHeight() {
      return el.scrollHeight + 2;
    },
  };
  return el;
}

function fakeStack(
  maxHeight: string,
  inspector: ReturnType<typeof fakeEl> | null,
  pinned: unknown,
) {
  return {
    style: { maxHeight },
    querySelector: (sel: string) =>
      sel.includes('pinned-cards') ? pinned : sel.includes('side--inspector') ? inspector : null,
  } as unknown as HTMLElement;
}

afterEach(() => vi.unstubAllGlobals());

describe('fitting the pinned column (guidelines: Pinned card)', () => {
  const style = (maxHeight: string) =>
    vi.stubGlobal('getComputedStyle', () => ({ maxHeight, rowGap: '8px' }));

  it('REQ-INS-024, REQ-UI-011: collapses to rows when the cards do not fit under the full inspector card', () => {
    style('381px');
    const pinned = fakeEl({ cards: 406, rows: 72 });
    const stack = fakeStack('381px', fakeEl({ cards: 251 }), pinned);
    expect(fitPinned(stack)).toBe('rows');
    expect(pinned.hasAttribute('data-rows')).toBe(true);
  });

  it('REQ-INS-024: always measured from the card form, so rows go back to cards once they fit (no flip-flop)', () => {
    style('700px');
    const pinned = fakeEl({ cards: 406, rows: 72 }, { 'data-rows': '' });
    const stack = fakeStack('700px', fakeEl({ cards: 251 }), pinned);
    expect(fitPinned(stack)).toBe('cards');
    expect(pinned.hasAttribute('data-rows')).toBe(false);
    // Run again and again: the same answer.
    expect([fitPinned(stack), fitPinned(stack)]).toEqual(['cards', 'cards']);
    style('381px');
    expect([fitPinned(stack), fitPinned(stack)]).toEqual(['rows', 'rows']);
  });

  it('REQ-INS-024: with nothing selected only the cards count', () => {
    style('500px');
    const pinned = fakeEl({ cards: 406, rows: 72 });
    expect(fitPinned(fakeStack('500px', null, pinned))).toBe('cards');
  });

  it('REQ-INS-024: no pinned column, nothing to fit', () => {
    style('500px');
    expect(fitPinned(fakeStack('500px', null, null))).toBeNull();
  });
});
