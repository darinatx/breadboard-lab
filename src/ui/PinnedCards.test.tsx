import { afterEach, describe, expect, it, vi } from 'vitest';
import { byAttr, expand, findAll, type El } from '../../tests/helpers/visual.ts';
import { solveDoc } from '../../tests/helpers/sim.ts';
import { circuit } from '../circuit/builder.ts';
import { createAppStore } from '../store/appStore.ts';
import { HOLD_MS } from './GroupInspector.tsx';
import { Head, PinButton } from './Inspector.tsx';
import { PinnedCardsView, pinLine, PinStripView } from './PinnedCards.tsx';

/** 9 V → R1 470 Ω → LED1, and 9 V → R2 470 Ω → C1. */
function setup(opts: { running?: boolean; phone?: boolean } = {}) {
  const store = createAppStore(null);
  store.editor.resetDocument(
    circuit()
      .part('B1', 'battery-9v', { '+': 'top+:1', '-': 'top-:1' })
      .part('R1', 'resistor-470', { '1': 'top+:5', '2': 'a10' })
      .part('LED1', 'led-red', { anode: 'b10', cathode: 'top-:12' })
      .part('R2', 'resistor-470', { '1': 'top+:20', '2': 'a30' })
      .part('C1', 'cap-ceramic-104', { '1': 'b30', '2': 'top-:28' })
      .build(),
  );
  if (opts.phone) store.layout.value = 'phone';
  if (opts.running) {
    store.sim.snapshot.value = solveDoc(store.editor.doc.peek());
    store.sim.running.value = true;
  }
  return store;
}

/** Text of every node, strings kept (expand drops bare strings). */
function allText(node: unknown): string {
  if (node === null || node === undefined || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(allText).join('');
  const v = node as { type: unknown; props: Record<string, unknown> };
  if (typeof v.type === 'function') return allText((v.type as (p: unknown) => unknown)(v.props));
  return allText(v.props?.['children']);
}

/** Text of the first node (function components called) with this data-testid and data-pinned. */
function textOf(node: unknown, testId: string, pinned?: string): string | null {
  if (node === null || node === undefined || typeof node !== 'object') return null;
  if (Array.isArray(node)) {
    for (const n of node) {
      const t = textOf(n, testId, pinned);
      if (t !== null) return t;
    }
    return null;
  }
  const v = node as { type: unknown; props: Record<string, unknown> };
  if (typeof v.type === 'function')
    return textOf((v.type as (p: unknown) => unknown)(v.props), testId, pinned);
  if (pinned !== undefined && v.props?.['data-pinned'] === pinned)
    return textOf(v.props['children'], testId);
  if (pinned === undefined && v.props?.['data-testid'] === testId) return allText(v);
  return textOf(v.props?.['children'], testId, pinned);
}

const call = (el: El | undefined, name: string, ev: unknown = {}) =>
  (el?.props[name] as ((e: unknown) => void) | undefined)?.(ev);
const buttons = (els: El[]) => findAll(els, (e) => e.type === 'button');
const named = (els: El[], name: string) =>
  buttons(els).filter((b) => b.props['aria-label'] === name);

afterEach(() => vi.useRealTimers());

describe('inspector pin control (REQ-INS-024)', () => {
  it('REQ-INS-024, REQ-UI-011: a part card has a Pin icon button that pins it and then reads Unpin', () => {
    const store = setup();
    const head = () =>
      expand(<Head store={store} label="LED1" name="Red LED" partId="LED1" onClose={() => {}} />);
    const pin = named(head(), 'Pin')[0];
    expect(pin?.props['class']).toContain('icon-button');
    call(pin, 'onClick');
    expect(store.pins.ids.value).toEqual(['LED1']);
    const unpin = named(head(), 'Unpin')[0];
    expect(unpin).toBeDefined();
    // Close stays last (guidelines: Panel).
    expect(buttons(head()).at(-1)?.props['aria-label']).toBe('Close inspector');
    call(unpin, 'onClick');
    expect(store.pins.ids.value).toEqual([]);
  });

  it('REQ-INS-024: a wire card has no pin control', () => {
    const store = setup();
    const els = expand(<Head store={store} label="Wire" name="a1 → a5" />);
    expect(byAttr(els, 'data-testid', 'pin-toggle')).toHaveLength(0);
  });

  it('REQ-INS-024: the pin control is a native button, so Enter and Space press it', () => {
    const store = setup();
    const [b] = expand(<PinButton store={store} partId="R1" />);
    expect(b?.type).toBe('button');
    expect(b?.props['type']).toBe('button');
  });
});

describe('pinned cards, wide (REQ-INS-024)', () => {
  it('REQ-INS-024: no pins, no cards', () => {
    expect(expand(<PinnedCardsView store={setup()} />)).toEqual([]);
  });

  it('REQ-INS-024, REQ-INS-010: a pinned card shows its label, name, live tiles and heat, Unpin last', () => {
    const store = setup({ running: true });
    store.pins.toggle('LED1');
    store.editor.select({ kind: 'part', id: 'R1' });
    const els = expand(<PinnedCardsView store={store} />);
    const cards = byAttr(els, 'data-testid', 'pinned-card');
    expect(cards.map((c) => c.props['data-pinned'])).toEqual(['LED1']);
    const card = cards[0]!;
    expect(allText(<PinnedCardsView store={store} />)).toContain('Red LED');
    expect(byAttr([card], 'data-value', 'current')[0]).toBeDefined();
    expect(byAttr([card], 'data-value', 'power')[0]).toBeDefined();
    expect(byAttr([card], 'data-testid', 'heat')).toHaveLength(1);
    // Compact: no pin voltage tiles.
    expect(byAttr([card], 'data-pin')).toHaveLength(0);
    const last = buttons([card]).at(-1);
    expect(last?.props['aria-label']).toBe('Unpin LED1');
    call(last, 'onClick');
    expect(store.pins.ids.value).toEqual([]);
  });

  it("REQ-INS-024: a pinned card shows the part's own card tiles (a capacitor's stored energy)", () => {
    const store = setup({ running: true });
    store.pins.toggle('C1');
    const els = expand(<PinnedCardsView store={store} />);
    expect(byAttr(els, 'data-value', 'energy')).toHaveLength(1);
  });

  it('REQ-INS-024: two pins, oldest first; a third replaces the oldest', () => {
    const store = setup({ running: true });
    for (const id of ['B1', 'R1', 'LED1']) store.pins.toggle(id);
    const els = expand(<PinnedCardsView store={store} />);
    expect(byAttr(els, 'data-pinned').map((c) => c.props['data-pinned'])).toEqual(['R1', 'LED1']);
  });

  it('REQ-INS-024: stopped, a pinned card says so instead of live values', () => {
    const store = setup();
    store.pins.toggle('LED1');
    const els = expand(<PinnedCardsView store={store} />);
    expect(byAttr(els, 'data-testid', 'inspector-status')).toHaveLength(1);
    expect(byAttr(els, 'data-value', 'current')).toHaveLength(0);
  });

  it('REQ-INS-024, REQ-INS-016: pointing at a card outlines its part; leaving clears it', () => {
    const store = setup({ running: true });
    store.pins.toggle('LED1');
    store.editor.select({ kind: 'part', id: 'R1' });
    const card = byAttr(expand(<PinnedCardsView store={store} />), 'data-pinned', 'LED1')[0];
    call(card, 'onPointerEnter', { pointerType: 'mouse' });
    expect(store.groupInspect.pointed.value).toBe('LED1');
    expect(store.editor.hoverItem.value).toEqual({ kind: 'part', id: 'LED1' });
    call(card, 'onPointerLeave', { pointerType: 'mouse' });
    expect(store.groupInspect.pointed.value).toBeNull();
    expect(store.editor.hoverItem.value).toBeNull();
    // Keyboard focus points too.
    call(card, 'onFocusIn', { target: { matches: () => true } });
    expect(store.groupInspect.pointed.value).toBe('LED1');
    call(card, 'onFocusOut');
    expect(store.groupInspect.pointed.value).toBeNull();
  });

  it('REQ-INS-024: a held finger points at a card; a tap does not', () => {
    vi.useFakeTimers();
    const store = setup({ running: true });
    store.pins.toggle('LED1');
    const card = byAttr(expand(<PinnedCardsView store={store} />), 'data-pinned', 'LED1')[0];
    call(card, 'onPointerDown', { pointerType: 'touch' });
    call(card, 'onPointerUp');
    vi.advanceTimersByTime(HOLD_MS + 10);
    expect(store.groupInspect.pointed.value).toBeNull();
    call(card, 'onPointerDown', { pointerType: 'touch' });
    vi.advanceTimersByTime(HOLD_MS + 10);
    expect(store.groupInspect.pointed.value).toBe('LED1');
    call(card, 'onPointerUp');
    expect(store.groupInspect.pointed.value).toBeNull();
  });
});

describe('pinned rows, wide (REQ-INS-024; guidelines: Pinned card)', () => {
  const rowOf = (els: El[], id: string) =>
    byAttr(byAttr(els, 'data-pinned', id), 'data-testid', 'pinned-row')[0];

  it('REQ-INS-024, REQ-UI-011: each pinned card holds its one-line row, read as the phone strip reads, live', () => {
    const store = setup({ running: true });
    store.pins.toggle('LED1');
    store.pins.toggle('C1');
    const view = <PinnedCardsView store={store} />;
    expect(textOf(view, 'pinned-row', 'LED1')).toMatch(/^LED1 · 14\.\d mA · 7\d%$/);
    // The same text rule as the strip (which shows the newest pin, C1).
    const strip = allText(<PinStripView store={store} bottom={0} />);
    expect(strip).toMatch(/^C1 · /);
    expect(textOf(view, 'pinned-row', 'C1')).toBe(strip);
  });

  it('REQ-INS-024: stopped, a row says so', () => {
    const store = setup();
    store.pins.toggle('LED1');
    expect(textOf(<PinnedCardsView store={store} />, 'pinned-row', 'LED1')).toBe(
      'LED1 · Simulation stopped',
    );
  });

  it('REQ-INS-024: clicking a row opens (selects) its part', () => {
    const store = setup({ running: true });
    store.pins.toggle('LED1');
    store.editor.select({ kind: 'part', id: 'R1' });
    const row = rowOf(expand(<PinnedCardsView store={store} />), 'LED1');
    expect(row?.type).toBe('button');
    expect(row?.props['title']).toBe('Open LED1');
    call(row, 'onClick');
    expect(store.editor.selection.value).toEqual({ kind: 'part', id: 'LED1' });
  });

  it('REQ-INS-024, REQ-UI-011: a row keeps the Unpin icon button, last', () => {
    const store = setup({ running: true });
    store.pins.toggle('LED1');
    const els = expand(<PinnedCardsView store={store} />);
    const row = findAll(
      byAttr(els, 'data-pinned', 'LED1'),
      (e) => e.props['class'] === 'pinned__row',
    )[0]!;
    const last = buttons([row]).at(-1);
    expect(last?.props['aria-label']).toBe('Unpin LED1');
    expect(last?.props['class']).toContain('icon-button');
    call(last, 'onClick');
    expect(store.pins.ids.value).toEqual([]);
  });

  it('REQ-INS-024, REQ-INS-016: pointing at a row outlines its part, as a card does (the row is the card)', () => {
    const store = setup({ running: true });
    store.pins.toggle('LED1');
    store.editor.select({ kind: 'part', id: 'R1' });
    const card = byAttr(expand(<PinnedCardsView store={store} />), 'data-pinned', 'LED1')[0]!;
    // The row lives inside the pointed card.
    expect(findAll([card], (e) => e.props['data-testid'] === 'pinned-row')).toHaveLength(1);
    call(card, 'onPointerEnter', { pointerType: 'mouse' });
    expect(store.groupInspect.pointed.value).toBe('LED1');
    call(card, 'onPointerLeave', { pointerType: 'mouse' });
    expect(store.groupInspect.pointed.value).toBeNull();
  });
});

describe('pinned strip, phone (REQ-INS-024)', () => {
  it('REQ-INS-024: the strip reads "LED1 · 14.9 mA · 74%" while running', () => {
    const store = setup({ running: true, phone: true });
    store.pins.toggle('LED1');
    const text = allText(<PinStripView store={store} bottom={0} />);
    expect(text).toMatch(/^LED1 · 14\.\d mA · 7\d%/);
  });

  it('REQ-INS-024: tapping the strip opens the part in the inspector sheet', () => {
    const store = setup({ running: true, phone: true });
    store.pins.toggle('LED1');
    store.editor.select({ kind: 'part', id: 'R1' });
    const els = expand(<PinStripView store={store} bottom={88} />);
    const strip = byAttr(els, 'data-testid', 'pin-strip')[0];
    expect((strip?.props['style'] as { bottom: string }).bottom).toBe('88px');
    call(buttons(els)[0], 'onClick');
    expect(store.editor.selection.value).toEqual({ kind: 'part', id: 'LED1' });
    expect(store.editor.sheet.value).toBe('inspector');
  });

  it('REQ-INS-024: the strip has Unpin last; no pin, no strip', () => {
    const store = setup({ phone: true });
    store.pins.toggle('LED1');
    const els = expand(<PinStripView store={store} bottom={0} />);
    const last = buttons(els).at(-1);
    expect(last?.props['aria-label']).toBe('Unpin LED1');
    call(last, 'onClick');
    expect(expand(<PinStripView store={store} bottom={0} />)).toEqual([]);
  });

  it('REQ-INS-024: the line shows the reading its percentage is of', () => {
    const base = { id: 'C1', label: 'C1', name: '100 µF electrolytic', heat: null };
    const live = (key: 'current' | 'voltage', value: string) => ({
      current: '8.99 µA',
      power: '81 nW',
      load: { key, fraction: 0.562, level: 'ok' as const, max: '16 V', value },
    });
    const row = (l: ReturnType<typeof live>) => ({
      ...base,
      live: l,
      status: null,
      damaged: false,
    });
    expect(pinLine(row(live('voltage', '8.99 V')), null)).toBe('C1 · 8.99 V · 56%');
    expect(pinLine(row(live('current', '8.99 µA')), null)).toBe('C1 · 8.99 µA · 56%');
  });

  it('REQ-INS-024: the line says why a part has no live values', () => {
    const base = { id: 'LED1', label: 'LED1', name: 'Red LED', heat: null };
    expect(
      pinLine(
        {
          ...base,
          live: { current: '14.9 mA', power: '27 mW', load: null },
          status: null,
          damaged: false,
        },
        null,
      ),
    ).toBe('LED1 · 14.9 mA');
    expect(pinLine({ ...base, live: null, status: 'Burned out', damaged: true }, null)).toBe(
      'LED1 · Burned out',
    );
    expect(pinLine({ ...base, live: null, status: 'Not plugged in', damaged: false }, null)).toBe(
      'LED1 · Not plugged in',
    );
    expect(pinLine({ ...base, live: null, status: null, damaged: false }, null)).toBe(
      'LED1 · Simulation stopped',
    );
    expect(
      pinLine(
        { ...base, label: 'C1', live: null, status: null, damaged: false },
        { tiles: [{ key: 'charge', label: 'Voltage', value: '4.20 V' }] },
      ),
    ).toBe('C1 · 4.20 V');
    expect(
      pinLine(
        { ...base, label: 'U1', live: null, status: null, damaged: false },
        { state: { text: 'Turned off' } },
      ),
    ).toBe('U1 · Turned off');
  });
});
