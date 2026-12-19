import { describe, expect, it } from 'vitest';
import type { VNode } from 'preact';
import { solveDoc } from '../../tests/helpers/sim.ts';
import { circuit } from '../circuit/builder.ts';
import { createAppStore } from '../store/appStore.ts';
import { Head, PartBody, partCardModel } from './Inspector.tsx';
import { PinnedCardsView, pinLine } from './PinnedCards.tsx';
import { groupRows } from './groupRows.ts';
import { setOf } from '../circuit/selection.ts';
import { nameOverflows } from './headFit.ts';

/** PS1 at 9 V with a 10 mA limit into 100 Ω: it wants 90 mA, so it holds 10 mA (CC). */
function setup(opts: { running?: boolean; limit?: number } = {}) {
  const store = createAppStore(null);
  store.editor.resetDocument(
    circuit()
      .part('PS1', 'bench-supply-15v', { '+': 'top+:1', '-': 'top-:1' })
      .part('R1', 'resistor-100', { '1': 'top+:10', '2': 'top-:10' })
      .part('USB1', 'usb-5v', { '+': 'bottom+:1', '-': 'bottom-:1' })
      .part('R2', 'resistor-1000', { '1': 'bottom+:10', '2': 'bottom-:10' })
      .build(),
  );
  const limit = opts.limit ?? 0.01;
  store.sim.setInput('PS1', 'voltage', 9);
  store.sim.setInput('PS1', 'limit', limit);
  if (opts.running) {
    store.sim.snapshot.value = solveDoc(store.editor.doc.peek(), [
      ['PS1', 'voltage', 9],
      ['PS1', 'limit', limit],
    ]);
    store.sim.running.value = true;
  }
  return store;
}

/** An element with its text and ref kept (the shared `expand` drops both). */
interface Node {
  type: string;
  props: Record<string, unknown>;
  ref: unknown;
  kids: (Node | string)[];
}

/** Calls function components (hook-free ones) and returns plain elements and strings. */
function tree(node: unknown): (Node | string)[] {
  if (node === null || node === undefined || typeof node === 'boolean') return [];
  if (typeof node === 'string' || typeof node === 'number') return [String(node)];
  if (Array.isArray(node)) return node.flatMap(tree);
  const v = node as VNode<Record<string, unknown>>;
  if (typeof v.type === 'function') return tree((v.type as (p: unknown) => unknown)(v.props));
  const { children, ...props } = v.props ?? {};
  return [{ type: String(v.type), props, ref: v.ref, kids: tree(children) }];
}

const nodes = (els: (Node | string)[], pred: (e: Node) => boolean): Node[] =>
  els.flatMap((e) =>
    typeof e === 'string' ? [] : [...(pred(e) ? [e] : []), ...nodes(e.kids, pred)],
  );
const attr = (els: (Node | string)[], name: string, value: string) =>
  nodes(els, (e) => e.props[name] === value);
const textOf = (el: Node | string | undefined): string =>
  el === undefined ? '' : typeof el === 'string' ? el : el.kids.map(textOf).join('');

const tile = (els: (Node | string)[], key: string) => attr(els, 'data-limit', key)[0];
const barWidth = (t: Node | undefined) => {
  const i = nodes(t ? [t] : [], (e) => e.type === 'i')[0];
  return (i?.props['style'] as { width: string } | undefined)?.width;
};

describe('bench supply card limit (Phase 7a design §2, Limits as set)', () => {
  it('REQ-CMP-019, REQ-INS-011: in CC the Current tile reads "of 10 mA" with a full amber bar, not "of 1 A"', () => {
    const store = setup({ running: true });
    const m = partCardModel(store, 'PS1')!;
    expect(m.card?.state?.text).toBe('CC');
    expect(m.ratings.maxCurrent).toBe(0.01);
    const els = tree(<PartBody store={store} m={m} />);
    const current = tile(els, 'current');
    expect(textOf(current)).toContain('of 10 mA');
    expect(textOf(current)).not.toContain('of 1 A');
    expect(current?.props['data-level']).toBe('warn');
    expect(parseFloat(barWidth(current) ?? '0')).toBeGreaterThan(98);
  });

  it('REQ-CMP-019, REQ-INS-011: in CV the bar is the share of the limit as set', () => {
    // 9 V into 100 Ω is 90 mA: 36% of a 250 mA limit.
    const store = setup({ running: true, limit: 0.25 });
    const m = partCardModel(store, 'PS1')!;
    expect(m.card?.state?.text).toBe('CV');
    const current = tile(tree(<PartBody store={store} m={m} />), 'current');
    expect(textOf(current)).toContain('of 250 mA');
    expect(current?.props['data-level']).toBe('ok');
    expect(parseFloat(barWidth(current) ?? '0')).toBeCloseTo(36, 0);
  });

  it('REQ-CMP-019, REQ-INS-011: stopped, the ratings list shows the limit as set as Max current', () => {
    const store = setup();
    const els = tree(<PartBody store={store} m={partCardModel(store, 'PS1')!} />);
    const max = attr(els, 'data-rating', 'current')[0];
    expect(textOf(max)).toBe('Max current10 mA');
  });

  it('REQ-INS-024, REQ-CMP-019: a pinned supply card and the phone strip read against the limit as set', () => {
    const store = setup({ running: true });
    store.pins.toggle('PS1');
    const card = attr(tree(<PinnedCardsView store={store} />), 'data-pinned', 'PS1');
    expect(textOf(tile(card, 'current'))).toContain('of 10 mA');
    const row = groupRows({
      doc: store.editor.doc.value,
      catalog: store.catalog,
      set: setOf([{ kind: 'part', id: 'PS1' }]),
      running: true,
      snapshot: store.sim.snapshot.value,
      damage: {},
      inputs: store.sim.inputs.value,
    }).rows[0]!;
    expect(pinLine(row, null)).toMatch(/^PS1 · 10\.0 mA · (99|100)%$/);
  });

  it('REQ-INS-013, REQ-CMP-019: the group view in the store reads the supply against its limit as set', () => {
    const store = setup({ running: true });
    store.editor.selectSet(
      setOf([
        { kind: 'part', id: 'PS1' },
        { kind: 'part', id: 'R1' },
      ]),
    );
    const ps = store.groupInspect.view.value?.rows.find((r) => r.id === 'PS1');
    expect(ps?.live?.load?.max).toBe('10 mA');
  });

  it('REQ-CMP-020, REQ-INS-011: the USB supply still reads against its 500 mA cut-off', () => {
    const store = setup({ running: true });
    const m = partCardModel(store, 'USB1')!;
    expect(m.card?.state?.text).toBe('On');
    const current = tile(tree(<PartBody store={store} m={m} />), 'current');
    expect(textOf(current)).toContain('of 500 mA');
  });
});

describe('card head (guidelines: Panel; Phase 7a design §2, Card head)', () => {
  it('REQ-INS-010, REQ-UI-011: the head carries the full name, measured by a ref, with no tooltip standing in for it', () => {
    const store = setup();
    const els = tree(
      <Head store={store} label="PS1" name="Bench supply (0–15 V, 1 A)" partId="PS1" />,
    );
    const head = attr(els, 'class', 'inspector__head')[0];
    expect(typeof head?.ref).toBe('function');
    const name = attr(els, 'class', 'inspector__name')[0];
    expect(textOf(name)).toBe('Bench supply (0–15\u00a0V, 1\u00a0A)');
    expect(name?.props['title']).toBeUndefined();
  });

  it('REQ-INS-024, REQ-UI-011: a pinned card uses the same head', () => {
    const store = setup();
    store.pins.toggle('PS1');
    const els = tree(<PinnedCardsView store={store} />);
    const head = attr(els, 'class', 'inspector__head pinned__head')[0];
    expect(typeof head?.ref).toBe('function');
    expect(textOf(attr(els, 'class', 'inspector__name')[0])).toBe(
      'Bench supply (0–15\u00a0V, 1\u00a0A)',
    );
  });

  it('REQ-UI-011: the name moves to its own line only when it runs past its place (half a pixel of rounding allowed)', () => {
    expect(nameOverflows(120, 120)).toBe(false);
    expect(nameOverflows(120.4, 120)).toBe(false);
    expect(nameOverflows(121, 120)).toBe(true);
    expect(nameOverflows(180, 0)).toBe(true);
  });
});
