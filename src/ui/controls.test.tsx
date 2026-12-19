import { describe, expect, it, vi } from 'vitest';
import type { VNode } from 'preact';
import { mountRange } from '../../tests/helpers/range.ts';
import { byAttr, expand, findAll } from '../../tests/helpers/visual.ts';
import { circuit } from '../circuit/builder.ts';
import { createAppStore } from '../store/appStore.ts';
import {
  DamageButton,
  MeterButton,
  RepairAllButton,
  RunControls,
  RunPill,
  ScopeButton,
  SelectButton,
  SelectionBar,
  SelectionToolbarView,
  TimeMenuView,
} from './controls.tsx';
import { timeMenuHolds } from './runStatus.ts';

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

/** The <button> elements of a tree, by their data-testid. */
const byTest = (node: unknown, id: string) => byAttr(expand(node), 'data-testid', id)[0];
const click = (el: { props: Record<string, unknown> } | undefined) =>
  (el?.props['onClick'] as () => void)();

describe('Run group (Phase 7a §2.1)', () => {
  it('REQ-INS-019, REQ-INS-020: wide screens show Run, Pause, Step, Time (the speed) and Reset', () => {
    const store = setup();
    expect(buttons(<RunControls store={store} />)).toEqual(['Run', 'Pause', 'Step', '1×', 'Reset']);
    const time = byTest(<RunControls store={store} />, 'time');
    expect(time?.props['aria-haspopup']).toBe('dialog');
    expect(time?.props['aria-expanded']).toBe(false);
    expect(time?.props['aria-label']).toBe('Time: 1×');
    store.sim.setSpeed(0.25);
    expect(buttons(<RunControls store={store} />)).toContain('0.25×');
  });

  it('REQ-INS-019: Pause is disabled while stopped, Step unless paused; Pause turns to Resume', () => {
    const store = setup();
    const step = vi.spyOn(store.sim, 'step');
    const pauseOf = () => byTest(<RunControls store={store} />, 'pause');
    const stepOf = () => byTest(<RunControls store={store} />, 'step');
    expect(pauseOf()?.props['disabled']).toBe(true);
    expect(stepOf()?.props['disabled']).toBe(true);
    store.sim.setRunning(true);
    expect(pauseOf()?.props['disabled']).toBe(false);
    expect(stepOf()?.props['disabled']).toBe(true);
    click(pauseOf());
    expect(store.sim.paused.value).toBe(true);
    expect(store.sim.running.value).toBe(true);
    expect(buttons(<RunControls store={store} />)).toEqual([
      'Stop',
      'Resume',
      'Step',
      '1×',
      'Reset',
    ]);
    expect(stepOf()?.props['disabled']).toBe(false);
    expect(stepOf()?.props['aria-keyshortcuts']).toBe('.');
    click(stepOf());
    expect(step).toHaveBeenCalledTimes(1);
    click(pauseOf());
    expect(store.sim.paused.value).toBe(false);
    // Stop ends a pause: Pause is disabled again and the next Run runs.
    click(pauseOf());
    click(byTest(<RunControls store={store} />, 'run'));
    expect(store.sim.running.value).toBe(false);
    expect(store.sim.paused.value).toBe(false);
    expect(pauseOf()?.props['disabled']).toBe(true);
  });

  it('REQ-INS-020, REQ-UI-011: the Time menu is a dialog: a Speed slider over the seven speeds and a Step size select', () => {
    const store = setup();
    const step = vi.spyOn(store.sim, 'step');
    const done = vi.fn();
    const view = () => <TimeMenuView store={store} phone={false} onDone={done} />;
    const els = () => expand(view());
    expect(els()[0]?.props['role']).toBe('dialog');
    expect(els()[0]?.props['aria-label']).toBe('Time');
    expect(findAll(els(), (e) => String(e.props['role'] ?? '').startsWith('menu'))).toEqual([]);
    // Nothing the header already shows: just the slider's − and +.
    expect(buttons(view())).toEqual(['−', '+']);
    const range = () => findAll(els(), (e) => e.type === 'input' && e.props['type'] === 'range')[0];
    expect(range()?.props).toMatchObject({ min: 0, max: 6, step: 1, value: 3 });
    expect(range()?.props['aria-valuetext']).toBe('1×');
    expect(textOf(view())).toContain('1×');
    const byLabel = (name: string) => byAttr(els(), 'aria-label', name)[0];
    click(byLabel('Increase speed'));
    expect(store.sim.speed.value).toBe(2);
    click(byLabel('Decrease speed'));
    click(byLabel('Decrease speed'));
    expect(store.sim.speed.value).toBe(0.25);
    expect(range()?.props['aria-valuetext']).toBe('0.25×');
    const key = (k: string) =>
      (range()?.props['onKeyDown'] as (e: unknown) => void)({ key: k, preventDefault: () => {} });
    key('End');
    expect(store.sim.speed.value).toBe(10);
    key('ArrowLeft');
    expect(store.sim.speed.value).toBe(5);
    key('Home');
    expect(store.sim.speed.value).toBe(0.01);
    // A drag snaps to the speeds in order (Preact may name the handler oninput).
    const drag = (v: string) => {
      const p = range()?.props ?? {};
      ((p['onInput'] ?? p['oninput'] ?? p['onChange']) as (e: unknown) => void)({
        currentTarget: { value: v },
      });
    };
    drag('1');
    expect(store.sim.speed.value).toBe(0.1);
    drag('5');
    expect(store.sim.speed.value).toBe(5);
    drag('0');
    expect(store.sim.speed.value).toBe(0.01);
    // Step size: a labelled select of 1, 10 and 100 ms; choosing doesn't step.
    const select = () => findAll(els(), (e) => e.type === 'select')[0];
    const label = findAll(
      els(),
      (e) => e.type === 'label' && e.props['for'] === select()?.props['id'],
    );
    expect(label).toHaveLength(1);
    expect(textOf(view())).toContain('Step size');
    expect(select()?.props['value']).toBe('0.01');
    expect(
      findAll(select() ? [select()!] : [], (e) => e.type === 'option').map((o) => o.props['value']),
    ).toEqual(['0.001', '0.01', '0.1']);
    (select()?.props['onChange'] as (e: unknown) => void)({ currentTarget: { value: '0.1' } });
    expect(store.sim.stepSize.value).toBe(0.1);
    expect(step).not.toHaveBeenCalled();
    expect(done).not.toHaveBeenCalled();
    expect(buttons(<RunControls store={store} />)).toContain('0.01×');
  });

  it('REQ-INS-020, REQ-INS-025: a Speed drag sends each speed once as it lands on it; the release sends nothing more', () => {
    const store = setup();
    const set = vi.spyOn(store.sim, 'setSpeed');
    const view = () => <TimeMenuView store={store} phone={false} onDone={() => {}} />;
    /** The Slider row's polite live region. */
    const said = () => {
      let text = '';
      const walk = (n: unknown): void => {
        if (n === null || n === undefined || typeof n !== 'object') return;
        if (Array.isArray(n)) return n.forEach(walk);
        const v = n as VNode<{ children?: unknown; 'aria-live'?: string }>;
        if (typeof v.type === 'function') return walk((v.type as (p: unknown) => unknown)(v.props));
        if (v.props?.['aria-live'] === 'polite') text = textOf(v.props.children);
        else walk(v.props?.children);
      };
      walk(view());
      return text;
    };
    const range = mountRange(view());
    // From 1× (index 3) to 10×, two movements on each speed; then the release.
    for (const i of ['4', '4', '5', '5', '6', '6']) range.fire('input', i);
    expect(set.mock.calls).toEqual([[2], [5], [10]]);
    // Movements are polite: the first spoke, the rest came within 500 ms.
    expect(said()).toBe('2×');
    range.fire('change', '6');
    expect(set).toHaveBeenCalledTimes(3);
    expect(store.sim.speed.value).toBe(10);
    // The release always speaks.
    expect(said()).toBe('10×');
  });

  it('REQ-INS-019, REQ-INS-002: on phones Pause, Step with its size, and Reset are one row above Speed', () => {
    const store = setup();
    const step = vi.spyOn(store.sim, 'step');
    const reset = vi.spyOn(store.sim, 'reset');
    const done = vi.fn();
    const holds = timeMenuHolds(0, true);
    const view = () => <TimeMenuView store={store} phone holds={holds} onDone={done} />;
    const row = (id: string) => byAttr(expand(view()), 'data-testid', id)[0];
    expect(String(expand(view())[0]?.props['class'])).toContain('menu--sheet');
    expect(buttons(view())).toEqual(['Pause', 'Step', 'Reset', '−', '+']);
    // One action row; the size select sits right after Step.
    const actions = byAttr(expand(view()), 'class', 'time-menu__actions')[0];
    expect(actions).toBeDefined();
    const pair = byAttr(actions ? [actions] : [], 'class', 'time-menu__step')[0];
    expect(
      findAll(pair ? [pair] : [], (e) => e.props['data-testid'] !== undefined).map(
        (e) => e.props['data-testid'],
      ),
    ).toEqual(['step', 'step-size']);
    expect(row('step-size')?.props['aria-label']).toBe('Step size');
    for (const id of ['pause', 'step', 'reset']) expect(row(id)?.props['role'], id).toBeUndefined();
    expect(row('pause')?.props['disabled']).toBe(true);
    expect(row('step')?.props['disabled']).toBe(true);
    store.sim.setRunning(true);
    expect(row('pause')?.props['disabled']).toBe(false);
    // Pause and Step leave the menu open, so Step can be tapped again.
    click(row('pause'));
    expect(store.sim.paused.value).toBe(true);
    expect(buttons(view())[0]).toBe('Resume');
    expect(row('step')?.props['disabled']).toBe(false);
    click(row('step'));
    expect(step).toHaveBeenCalledTimes(1);
    // Choosing a size doesn't step.
    (row('step-size')?.props['onChange'] as (e: unknown) => void)({
      currentTarget: { value: '0.001' },
    });
    expect(store.sim.stepSize.value).toBe(0.001);
    expect(step).toHaveBeenCalledTimes(1);
    expect(done).not.toHaveBeenCalled();
    // Reset does its usual job and closes the menu.
    click(row('reset'));
    expect(reset).toHaveBeenCalledTimes(1);
    expect(done).toHaveBeenCalledTimes(1);
    expect(store.sim.running.value).toBe(false);
  });

  it('REQ-INS-019, REQ-INS-020: as the header narrows, Step, then Reset, then Pause move into the Time menu', () => {
    const store = setup();
    const bar = (width: number) => buttons(<RunControls store={store} width={width} />);
    expect(bar(1280)).toEqual(['Run', 'Pause', 'Step', '1×', 'Reset']);
    expect(bar(1030)).toEqual(['Run', 'Pause', 'Step', '1×', 'Reset']);
    expect(bar(1029)).toEqual(['Run', 'Pause', '1×', 'Reset']);
    expect(bar(979)).toEqual(['Run', 'Pause', '1×']);
    expect(bar(929)).toEqual(['Run', '1×']);
    expect(buttons(<RunControls store={store} phone />)).toEqual(['Run', '1×']);
    // Whatever left the bar is in the menu, in the bar's order.
    const rows = (width: number) =>
      buttons(
        <TimeMenuView
          store={store}
          phone={false}
          holds={timeMenuHolds(width, false)}
          onDone={() => {}}
        />,
      ).filter((t) => t !== '−' && t !== '+');
    expect(rows(1280)).toEqual([]);
    expect(rows(1029)).toEqual(['Step']);
    expect(rows(979)).toEqual(['Step', 'Reset']);
    expect(rows(929)).toEqual(['Pause', 'Step', 'Reset']);
  });

  it("REQ-SBX-003, REQ-UI-010: below 760 px a lesson's Time menu offers Repair all while something is damaged", () => {
    const store = setup();
    const done = vi.fn();
    const view = (width: number) => (
      <TimeMenuView
        store={store}
        phone={false}
        holds={timeMenuHolds(width, false, true)}
        onDone={done}
      />
    );
    expect(buttons(view(759))).not.toContain('Repair all');
    store.sim.damage.value = { p1: { kind: 'burned-out', at: 1 } };
    expect(buttons(view(760))).not.toContain('Repair all');
    expect(buttons(view(759)).slice(0, 4)).toEqual(['Pause', 'Step', 'Reset', 'Repair all']);
    const row = byAttr(expand(view(759)), 'data-testid', 'repair-all')[0];
    expect(row?.props['role']).toBeUndefined();
    click(row);
    expect(store.damagedParts.value).toEqual([]);
    expect(done).toHaveBeenCalledTimes(1);
  });

  it('REQ-INS-019, REQ-INS-020, REQ-SIM-023: the status pill says Running, the speed, or Paused at the sim time', () => {
    const store = setup();
    expect(expand(<RunPill store={store} />)).toEqual([]);
    store.sim.setRunning(true);
    const pill = () => expand(<RunPill store={store} />)[0];
    expect(pill()?.props['role']).toBe('status');
    expect(textOf(<RunPill store={store} />)).toBe('Running');
    store.sim.setSpeed(0.1);
    expect(textOf(<RunPill store={store} />)).toBe('Running at 0.1×');
    store.sim.pause();
    expect(textOf(<RunPill store={store} />)).toBe('Paused at 0.000 s');
    expect(String(pill()?.props['class'])).toContain('run-pill--paused');
  });
});

describe('Meter and Scope buttons (Phase 7a §2.1, Scope card)', () => {
  it('REQ-INS-021, REQ-UI-011: wide, Meter turns the meter on and off and Scope opens and closes the scope', () => {
    const store = setup();
    const meter = () => byTest(<MeterButton store={store} />, 'meter-button');
    expect(meter()?.props['aria-pressed']).toBe(false);
    click(meter());
    expect(store.editor.meter.value.mode).toBe('V');
    expect(meter()?.props['aria-pressed']).toBe(true);
    const scope = () => byTest(<ScopeButton store={store} />, 'scope-button');
    click(scope());
    expect(store.scope.state.value.open).toBe(true);
    expect(scope()?.props['aria-pressed']).toBe(true);
    click(scope());
    expect(store.scope.state.value.open).toBe(false);
  });

  it('REQ-INS-021, REQ-UI-011: below 700 px on wide screens Meter opens and closes the Instruments card; the instruments stay as they are', () => {
    const store = setup();
    const meter = () => byTest(<MeterButton store={store} card />, 'meter-button');
    expect(meter()?.props['aria-pressed']).toBe(false);
    click(meter());
    expect(store.instrumentsCard.value).toBe(true);
    expect(meter()?.props['aria-pressed']).toBe(true);
    expect(store.editor.meter.value.mode).toBe('off');
    store.showInstrument('scope');
    click(meter());
    expect(store.instrumentsCard.value).toBe(false);
    expect(store.scope.state.value.open).toBe(true);
  });
});
