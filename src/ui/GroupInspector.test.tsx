import { afterEach, describe, expect, it, vi } from 'vitest';
import { byAttr, expand, findAll, type El } from '../../tests/helpers/visual.ts';
import { solveDoc } from '../../tests/helpers/sim.ts';
import { circuit } from '../circuit/builder.ts';
import { setOf } from '../circuit/selection.ts';
import { createAppStore } from '../store/appStore.ts';
import { GroupInspectorView, HOLD_MS, rowActions } from './GroupInspector.tsx';
import { BackToGroup } from './Inspector.tsx';

/** 9 V → R1 470 Ω → LED1, plus a wire; everything selected. */
function setup(opts: { running?: boolean; phone?: boolean } = {}) {
  const store = createAppStore(null);
  store.editor.resetDocument(
    circuit()
      .part('B1', 'battery-9v', { '+': 'top+:1', '-': 'top-:1' })
      .part('R1', 'resistor-470', { '1': 'top+:5', '2': 'a10' })
      .part('LED1', 'led-red', { anode: 'b10', cathode: 'top-:12' })
      .wire('c20', 'c25')
      .build(),
  );
  store.editor.selectAll();
  if (opts.phone) store.layout.value = 'phone';
  if (opts.running) {
    store.sim.snapshot.value = solveDoc(store.editor.doc.peek());
    store.sim.running.value = true;
  }
  return store;
}

/** Text of every node, with strings kept (expand drops bare strings, so walk the vnodes). */
function allText(node: unknown): string {
  if (node === null || node === undefined || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(allText).join('');
  const v = node as { type: unknown; props: Record<string, unknown> };
  if (typeof v.type === 'function') return allText((v.type as (p: unknown) => unknown)(v.props));
  return allText(v.props?.['children']);
}

const rowsOf = (els: El[]) => byAttr(els, 'data-part-row').map((e) => e.props['data-part-row']);
const openButton = (els: El[], id: string) => {
  const b = byAttr(els, 'data-row', id)[0];
  if (!b) throw new Error(id);
  return b;
};

afterEach(() => vi.useRealTimers());

describe('group inspector view', () => {
  it('REQ-INS-012: the count and one row per part, in board order, as a table on wide screens', () => {
    const store = setup();
    const els = expand(<GroupInspectorView store={store} />);
    expect(allText(<GroupInspectorView store={store} />)).toContain('3 parts, 1 wire selected');
    expect(findAll(els, (e) => e.type === 'table')).toHaveLength(1);
    expect(rowsOf(els)).toEqual(['B1', 'LED1', 'R1']);
    const open = openButton(els, 'LED1');
    expect(open.props['aria-label']).toBe('LED1, Red LED');
  });

  it('REQ-INS-013: stopped shows one note, no reading columns, and Nearest limit disabled', () => {
    const store = setup();
    const node = <GroupInspectorView store={store} />;
    const els = expand(node);
    expect(byAttr(els, 'data-testid', 'group-stopped')).toHaveLength(1);
    expect(findAll(els, (e) => e.type === 'th' && e.props['scope'] === 'col')).toHaveLength(1);
    const load = findAll(
      els,
      (e) => e.props['role'] === 'radio' && e.props['aria-label'] === 'Nearest limit',
    );
    expect(load[0]?.props['disabled']).toBe(true);
  });

  it('REQ-INS-013: running shows current, power, load with its level, and heat per row', () => {
    const store = setup({ running: true });
    const node = <GroupInspectorView store={store} />;
    const els = expand(node);
    expect(findAll(els, (e) => e.type === 'th' && e.props['scope'] === 'col')).toHaveLength(5);
    const led = byAttr(els, 'data-part-row', 'LED1')[0]!;
    const load = byAttr([led], 'data-value', 'load')[0]!;
    expect(load.props['data-level']).toBe('ok');
    expect(allText(<GroupInspectorView store={store} />)).toMatch(/75%of 20 mA/);
    expect(byAttr([led], 'data-testid', 'row-heat')).toHaveLength(1);
    expect(byAttr(els, 'data-testid', 'group-wires')).toHaveLength(1);
  });

  it('REQ-INS-012: on a phone each part is a two-line list item', () => {
    const store = setup({ running: true, phone: true });
    const els = expand(<GroupInspectorView store={store} />);
    expect(findAll(els, (e) => e.type === 'table')).toHaveLength(0);
    expect(findAll(els, (e) => e.type === 'li')).toHaveLength(3);
    expect(byAttr(els, 'data-value', 'line')).toHaveLength(3);
    expect(allText(<GroupInspectorView store={store} />)).toMatch(
      / mA · [0-9.]+ mW · 75% of 20 mA/,
    );
  });

  it('REQ-INS-014: choosing Nearest limit sorts by load while running', () => {
    const store = setup({ running: true });
    const els = expand(<GroupInspectorView store={store} />);
    const radio = findAll(els, (e) => e.props['aria-label'] === 'Nearest limit')[0]!;
    (radio.props['onClick'] as () => void)();
    expect(store.groupInspect.order.value).toBe('load');
    expect(rowsOf(expand(<GroupInspectorView store={store} />))[0]).toBe('LED1');
  });

  it('REQ-INS-015: a row opens its part, and the card offers the way back', () => {
    const store = setup();
    const els = expand(<GroupInspectorView store={store} />);
    (openButton(els, 'R1').props['onClick'] as () => void)();
    expect(store.editor.selection.value).toEqual({ kind: 'part', id: 'R1' });
    expect(allText(<BackToGroup store={store} />)).toBe('Back to 4 selected');
    const back = byAttr(expand(<BackToGroup store={store} />), 'data-testid', 'inspector-back')[0]!;
    (back.props['onClick'] as () => void)();
    expect(store.editor.group.value?.parts.size).toBe(3);
    expect(expand(<BackToGroup store={store} />)).toEqual([]);
  });

  it('REQ-INS-016: hover and focus point at the part; leaving lets go', () => {
    const store = setup();
    const a = rowActions(store);
    a.point('R1');
    expect(store.editor.hoverItem.value).toEqual({ kind: 'part', id: 'R1' });
    a.unpoint('LED1');
    expect(store.editor.hoverItem.value).toEqual({ kind: 'part', id: 'R1' });
    a.unpoint('R1');
    expect(store.editor.hoverItem.value).toBeNull();
  });

  it('REQ-INS-016: a pointed-at row outlines its part; hovering the board itself does not', () => {
    const store = setup();
    const a = rowActions(store);
    a.point('LED1');
    expect(store.groupInspect.pointed.value).toBe('LED1');
    a.unpoint('LED1');
    expect(store.groupInspect.pointed.value).toBeNull();
    store.editor.hoverItem.value = { kind: 'part', id: 'R1' };
    expect(store.groupInspect.pointed.value).toBeNull();
  });

  it('REQ-INS-016: a held finger points at the part and does not open it; a tap opens it', () => {
    vi.useFakeTimers();
    const store = setup();
    const a = rowActions(store);
    a.pointerDown('R1', { pointerType: 'touch' } as PointerEvent);
    vi.advanceTimersByTime(HOLD_MS);
    expect(store.editor.hoverItem.value).toEqual({ kind: 'part', id: 'R1' });
    a.pointerUp('R1');
    a.click('R1');
    expect(store.editor.hoverItem.value).toBeNull();
    expect(store.editor.group.value).not.toBeNull();
    a.pointerDown('R1', { pointerType: 'touch' } as PointerEvent);
    vi.advanceTimersByTime(HOLD_MS - 100);
    a.pointerUp('R1');
    a.click('R1');
    expect(store.editor.selection.value).toEqual({ kind: 'part', id: 'R1' });
  });

  it('REQ-INS-017: only wires are listed by their ends, and open like parts', () => {
    const store = setup();
    store.editor.selectSet(setOf([{ kind: 'wire', id: 'W1' }]));
    // One wire alone is a plain selection; add a second to make a group.
    store.editor.resetDocument({
      ...store.editor.doc.peek(),
      wires: {
        ...store.editor.doc.peek().wires,
        W2: { id: 'W2', from: 'd30', to: 'd35', color: 'red', bendPoints: [] },
      },
    });
    store.editor.selectSet(
      setOf([
        { kind: 'wire', id: 'W1' },
        { kind: 'wire', id: 'W2' },
      ]),
    );
    const node = <GroupInspectorView store={store} />;
    expect(allText(node)).toContain('2 wires selected');
    expect(allText(node)).toContain('c20 → c25');
    const row = byAttr(expand(node), 'data-testid', 'group-wire-W2')[0]!;
    (row.props['onClick'] as () => void)();
    expect(store.editor.selection.value).toEqual({ kind: 'wire', id: 'W2' });
    expect(store.groupInspect.returnTo.value?.wires.size).toBe(2);
  });
});
