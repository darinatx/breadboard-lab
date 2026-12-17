import { describe, expect, it } from 'vitest';
import type { VNode } from 'preact';
import { byAttr, expand } from '../../tests/helpers/visual.ts';
import { circuit } from '../circuit/builder.ts';
import { createAppStore } from '../store/appStore.ts';
import {
  DamageButton,
  RepairAllButton,
  SelectButton,
  SelectionBar,
  SelectionToolbarView,
} from './controls.tsx';

function textOf(node: unknown): string {
  if (node === null || node === undefined || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textOf).join('');
  const v = node as VNode<{ children?: unknown }>;
  if (typeof v.type === 'function') return textOf((v.type as (p: unknown) => unknown)(v.props));
  return textOf(v.props?.children);
}
/** Button labels, in order: the text of each <button> vnode. */
function buttons(node: unknown): string[] {
  const out: string[] = [];
  const walk = (n: unknown) => {
    if (n === null || n === undefined || typeof n !== 'object') return;
    if (Array.isArray(n)) return n.forEach(walk);
    const v = n as VNode<{ children?: unknown }>;
    if (typeof v.type === 'function') return walk((v.type as (p: unknown) => unknown)(v.props));
    if (v.type === 'button') out.push(textOf(v.props.children));
    else walk(v.props?.children);
  };
  walk(node);
  return out;
}

function setup() {
  const store = createAppStore(null);
  store.editor.resetDocument(
    circuit()
      .part('p1', 'resistor-470', { '1': 'a10', '2': 'a14' })
      .part('p2', 'resistor-470', { '1': 'a20', '2': 'a24' })
      .wire('c10', 'c20')
      .build(),
  );
  return store;
}

describe('toolbar and selection bar (Phase 6 §UI components)', () => {
  it('REQ-INT-022, REQ-INS-012: a group gets the floating icon toolbar, not the selection bar', () => {
    const store = setup();
    store.editor.selectAll();
    expect(expand(<SelectionBar store={store} />)).toEqual([]);
    const fine = <SelectionToolbarView store={store} touch={false} />;
    expect(textOf(fine)).toBe('3 selected');
    const names = byAttr(expand(fine), 'aria-label').map((v) => v.props['aria-label']);
    expect(names).toEqual(['Selected items', 'Copy', 'Cut', 'Duplicate', 'Delete']);
    const titles = byAttr(expand(fine), 'title')
      .filter((v) => v.type === 'button')
      .map((v) => String(v.props['title']));
    expect(titles.map((t) => t.split(' (')[0])).toEqual(['Copy', 'Cut', 'Duplicate', 'Delete']);
    expect(titles[3]).toContain('Del');
    // Touch: each icon has its name under it, and Inspect opens the sheet (REQ-INS-012).
    expect(buttons(<SelectionToolbarView store={store} touch />)).toEqual([
      'Inspect',
      'Copy',
      'Cut',
      'Duplicate',
      'Delete',
    ]);
  });

  it('REQ-INT-022: nothing whole selected (one wire end) shows no toolbar', () => {
    const store = setup();
    store.editor.selectArea(
      [
        { x: 19.5, y: 9 },
        { x: 20.5, y: 9 },
        { x: 20.5, y: 13 },
        { x: 19.5, y: 13 },
      ],
      false,
    );
    expect(expand(<SelectionToolbarView store={store} touch={false} />)).toEqual([]);
  });

  it('REQ-INT-021: one item offers Select more; Select mode hides it and the Select tool is pressed', () => {
    const store = setup();
    store.editor.select({ kind: 'part', id: 'p1' });
    expect(buttons(<SelectionBar store={store} />)).toContain('Select more');
    store.editor.toggleSelectMode();
    expect(buttons(<SelectionBar store={store} />)).not.toContain('Select more');
    const tool = expand(<SelectButton store={store} />)[0];
    expect(tool?.props['aria-pressed']).toBe(true);
  });

  it('REQ-INT-023: with nothing selected and something copied, the bar offers Paste', () => {
    const store = setup();
    expect(expand(<SelectionBar store={store} />)).toEqual([]);
    store.editor.select({ kind: 'part', id: 'p1' });
    store.copy();
    store.editor.select(null);
    const bar = <SelectionBar store={store} />;
    expect(textOf(bar)).toContain('1 copied');
    expect(buttons(bar)).toEqual(['Paste']);
  });

  it('REQ-SBX-002: the Damage toggle shows and flips the same setting as Settings', () => {
    const store = setup();
    const on = store.sim.damageEnabled.value;
    const el = expand(<DamageButton store={store} />)[0];
    expect(el?.props['aria-pressed']).toBe(on);
    expect(textOf(<DamageButton store={store} />)).toBe(on ? 'Damage on' : 'Damage off');
    (el?.props['onClick'] as () => void)();
    expect(store.sim.damageEnabled.value).toBe(!on);
    expect(textOf(<DamageButton store={store} />)).toBe(on ? 'Damage off' : 'Damage on');
  });

  it('REQ-SBX-003: Repair all shows only while something is damaged', () => {
    const store = setup();
    expect(byAttr(expand(<RepairAllButton store={store} />), 'data-testid', 'repair-all')).toEqual(
      [],
    );
  });
});
