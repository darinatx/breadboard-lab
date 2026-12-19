import { describe, expect, it, vi } from 'vitest';
import { byAttr, expand, findAll, type El } from '../../tests/helpers/visual.ts';
import type { ChannelFrame, ScopeFrame, ScopeReadouts } from '../sim/instruments/scope.ts';
import { initialScope, type ScopeState } from '../store/scope.ts';
import { ScopeCard, type ScopeCardProps } from './Oscilloscope.tsx';
import {
  levelFromY,
  levelKey,
  offsetText,
  readoutTiles,
  timeDivText,
  tracePath,
  voltsDivText,
  yOf,
} from './scopeView.ts';

/** expand() drops strings; the text a card shows, through a tiny walker. */
function textIn(node: unknown): string {
  if (node === null || node === undefined || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textIn).join('');
  const v = node as { type: unknown; props?: { children?: unknown } };
  if (typeof v.type === 'function') return textIn((v.type as (p: unknown) => unknown)(v.props));
  return textIn(v.props?.children);
}

const channelFrame = (r: Partial<ScopeReadouts>, fill?: [number, number]): ChannelFrame => ({
  min: new Float32Array(500).fill(fill ? fill[0] : NaN),
  max: new Float32Array(500).fill(fill ? fill[1] : NaN),
  readouts: { max: NaN, min: NaN, pkpk: NaN, avg: NaN, freq: null, period: null, ...r },
});

const noDrag = {
  onPointerDown() {},
  onPointerMove() {},
  onPointerUp() {},
  onPointerCancel() {},
};

function props(over: Partial<ScopeCardProps> = {}, state?: Partial<ScopeState>): ScopeCardProps {
  return {
    state: { ...initialScope(), open: true, ...state },
    frame: undefined,
    drags: { ch1: noDrag, ch2: noDrag, ground: noDrag },
    menuOpen: false,
    levelDraft: null,
    level: { onPointerDown() {}, onPointerMove() {}, onPointerUp() {}, onKeyDown() {} },
    actions: {
      setOn: vi.fn(),
      stepTimePerDiv: vi.fn(),
      stepVoltsPerDiv: vi.fn(),
      stepOffset: vi.fn(),
      setTrigger: vi.fn(),
      rearm: vi.fn(),
      auto: vi.fn(),
      menu: vi.fn(),
      close: vi.fn(),
    },
    ...over,
  };
}

const card = (p: ScopeCardProps) => expand(<ScopeCard {...p} />);
const testId = (els: El[], id: string) => byAttr(els, 'data-testid', id)[0];
const buttonNamed = (els: El[], name: string) =>
  findAll(els, (e) => e.type === 'button' && e.props['aria-label'] === name)[0];

describe('scope text and geometry (REQ-INS-021, REQ-INS-023)', () => {
  it('REQ-INS-021: time/div and V/div read in the meter units', () => {
    expect(timeDivText(1e-4)).toBe('100 µs');
    expect(timeDivText(0.002)).toBe('2 ms');
    expect(timeDivText(10)).toBe('10 s');
    expect(voltsDivText(0.01)).toBe('10 mV');
    expect(voltsDivText(2)).toBe('2 V');
    expect(offsetText(4.5)).toBe('4.5 V');
    expect(offsetText(-0.25)).toBe('−250 mV');
    expect(offsetText(0)).toBe('0 V');
  });

  it('REQ-INS-023: readouts use the meter figures; a signal that does not repeat shows —', () => {
    const tiles = readoutTiles(
      channelFrame({ max: 9, min: 0, pkpk: 9, avg: 4.5, freq: 100, period: 0.01 }).readouts,
    );
    expect(tiles).toEqual([
      { label: 'Max', value: '9.000 V' },
      { label: 'Min', value: '0.000 V' },
      { label: 'Pk-pk', value: '9.000 V' },
      { label: 'Avg', value: '4.500 V' },
      { label: 'Freq', value: '100.0 Hz', sub: '10.00 ms' },
    ]);
    const flat = readoutTiles(channelFrame({ max: 5, min: 5, pkpk: 0, avg: 5 }).readouts);
    expect(flat[4]).toEqual({ label: 'Freq', value: '—' });
    expect(readoutTiles(channelFrame({}).readouts).map((t) => t.value)).toEqual([
      '—',
      '—',
      '—',
      '—',
      '—',
    ]);
  });

  it('REQ-INS-021: volts map to the screen by V/div and position; the trace follows min and max', () => {
    const ch = { probe: 'c1', on: true, voltsPerDiv: 2, offset: 4 };
    expect(yOf(4, ch)).toBe(200); // the middle line
    expect(yOf(12, ch)).toBe(0); // 4 divisions up: the top
    expect(yOf(-4, ch)).toBe(400);
    expect(levelFromY(100, ch)).toBe(8);
    expect(levelFromY(101, ch)).toBe(8); // a tenth of a division
    const path = tracePath(channelFrame({}, [4, 4]), ch);
    expect(path.startsWith('M0.5 200')).toBe(true);
    expect(path).toContain('L499.5 200');
    const gaps = channelFrame({});
    gaps.min[10] = 2;
    gaps.max[10] = 6;
    gaps.min[20] = 4;
    gaps.max[20] = 4;
    expect(tracePath(gaps, ch)).toBe('M10.5 150L10.5 250M20.5 200L20.5 200');
  });

  it('REQ-INS-022: the trigger level steps a tenth of a division by arrows, a division by Page keys', () => {
    const ch = { probe: 'c1', on: true, voltsPerDiv: 0.5, offset: 0 };
    expect(levelKey(1, ch, 'ArrowUp')).toBe(1.05);
    expect(levelKey(1, ch, 'ArrowDown')).toBe(0.95);
    expect(levelKey(1, ch, 'PageUp')).toBe(1.5);
    expect(levelKey(1, ch, 'PageDown')).toBe(0.5);
    expect(levelKey(1, ch, 'a')).toBeNull();
  });
});

describe('Scope card (REQ-INS-021…023, REQ-UI-011)', () => {
  it('REQ-INS-021: probe chips name the hole or say No probe; the ground clip says what channels read against', () => {
    const placed = props(
      {},
      { channels: [{ ...initialScope().channels[0], probe: 'c12' }, initialScope().channels[1]] },
    );
    const els = card(placed);
    expect(testId(els, 'scope-dock-ch1')?.props['data-placed']).toBe('c12');
    expect(testId(els, 'scope-dock-ch2')?.props['data-placed']).toBe('');
    expect(textIn(<ScopeCard {...placed} />)).toContain('c12');
    const all = textIn(<ScopeCard {...props()} />);
    expect(all).toContain('No probe');
    expect(all).toContain('Channels read against 0 V');
    const grounded = textIn(<ScopeCard {...props({}, { ground: 'top-:3' })} />);
    expect(grounded).toContain('Channels read against the ground clip');
  });

  it('REQ-INS-021: each channel has an on/off switch; turning one off calls the store', () => {
    const p = props();
    const els = card(p);
    const sw = findAll(els, (e) => e.props['role'] === 'switch');
    expect(sw.map((s) => s.props['aria-label'])).toEqual(['Channel 1', 'Channel 2']);
    expect(sw.map((s) => s.props['aria-checked'])).toEqual([true, true]);
    (sw[1]!.props['onClick'] as () => void)();
    expect(p.actions.setOn).toHaveBeenCalledWith(1, false);
  });

  it('REQ-INS-021: the screen is a 10 × 8 grid with a trace per channel in its color', () => {
    const f: ScopeFrame = {
      t0: 0,
      timePerDiv: 0.1,
      columns: 500,
      channels: [channelFrame({ max: 4, min: 4, pkpk: 0, avg: 4 }, [4, 4]), null],
      trigger: 'none',
      groundPlaced: false,
    };
    const els = card(
      props(
        { frame: f },
        { channels: [{ ...initialScope().channels[0], probe: 'c1' }, initialScope().channels[1]] },
      ),
    );
    const grid = findAll(
      els,
      (e) => e.type === 'line' && String(e.props['class']).includes('scope__grid'),
    );
    expect(grid).toHaveLength(9 + 7);
    const traces = findAll(
      els,
      (e) => e.type === 'path' && String(e.props['class']).includes('scope__trace'),
    );
    expect(traces.map((t) => t.props['class'])).toEqual(['scope__trace scope__trace--1']);
  });

  it('REQ-INS-021: Time/div, V/div and position step with − and +, each a named button', () => {
    const p = props();
    const els = card(p);
    for (const [name, call] of [
      [
        'Decrease time per division',
        () => expect(p.actions.stepTimePerDiv).toHaveBeenCalledWith(-1),
      ],
      [
        'Increase channel 1 volts per division',
        () => expect(p.actions.stepVoltsPerDiv).toHaveBeenCalledWith(0, 1),
      ],
      [
        'Decrease channel 2 position',
        () => expect(p.actions.stepOffset).toHaveBeenCalledWith(1, -1),
      ],
    ] as const) {
      const b = buttonNamed(els, name);
      expect(b, name).toBeDefined();
      (b!.props['onClick'] as () => void)();
      call();
    }
    const auto = testId(els, 'scope-auto')!;
    (auto.props['onClick'] as () => void)();
    expect(p.actions.auto).toHaveBeenCalled();
  });

  it('REQ-INS-022: the Trigger menu offers modes, edges and sources; Re-arm shows while Single holds', () => {
    const p = props({ menuOpen: true });
    const els = card(p);
    const items = findAll(els, (e) => e.props['role'] === 'menuitemradio');
    expect(items.map((i) => i.props['data-value'])).toEqual([
      'off',
      'auto',
      'single',
      'rise',
      'fall',
      '0',
      '1',
    ]);
    (items[2]!.props['onClick'] as () => void)();
    expect(p.actions.setTrigger).toHaveBeenCalledWith({ mode: 'single' });
    expect(testId(els, 'scope-rearm')).toBeUndefined();
    const held: ScopeFrame = {
      t0: 0,
      timePerDiv: 0.1,
      columns: 500,
      channels: [null, null],
      trigger: 'held',
      groundPlaced: false,
    };
    const p2 = props({ frame: held }, { trigger: { ...initialScope().trigger, mode: 'single' } });
    const rearm = testId(card(p2), 'scope-rearm')!;
    (rearm.props['onClick'] as () => void)();
    expect(p2.actions.rearm).toHaveBeenCalled();
  });

  it('REQ-INS-022: the level marker shows only with a trigger, as a slider in the source color', () => {
    expect(testId(card(props()), 'scope-level')).toBeUndefined();
    const els = card(props({}, { trigger: { mode: 'auto', source: 1, edge: 'rise', level: 6 } }));
    const m = testId(els, 'scope-level')!;
    expect(m.props['role']).toBe('slider');
    expect(m.props['aria-valuetext']).toBe('6 V');
    expect(String(m.props['class'])).toContain('scope__level--2');
  });

  it('REQ-INS-023: readouts are Tiles per channel, not announced on every update; no probe says so', () => {
    const f: ScopeFrame = {
      t0: 0,
      timePerDiv: 0.1,
      columns: 500,
      channels: [channelFrame({ max: 9, min: 0, pkpk: 9, avg: 4.5 }), null],
      trigger: 'none',
      groundPlaced: false,
    };
    const p = props(
      { frame: f },
      { channels: [{ ...initialScope().channels[0], probe: 'c1' }, initialScope().channels[1]] },
    );
    const els = card(p);
    const col1 = testId(els, 'scope-readouts-1')!;
    expect(
      findAll([col1], (e) => String(e.props['class']).startsWith('tile')).length,
    ).toBeGreaterThanOrEqual(5);
    expect(
      findAll(els, (e) => 'aria-live' in e.props && String(e.props['class']).includes('tile')),
    ).toEqual([]);
    expect(textIn(<ScopeCard {...p} />)).toContain('9.000 V');
    const col2 = testId(els, 'scope-readouts-2')!;
    expect(col2.props['data-state']).toBe('no-probe');
  });

  it('REQ-INS-021, REQ-UI-011, REQ-MOB-009: top to bottom the screen comes first, then the probe line and its hint, then the controls and readouts', () => {
    for (const bare of [true, false]) {
      const body = findAll(card(props({ bare })), (e) => e.props['class'] === 'scope__body')[0]!;
      const order = body.children.map((e) => String(e.props['class']).split(' ')[0]);
      expect(order.slice(0, 5)).toEqual([
        'scope__screen',
        'scope__probes',
        'scope__hint',
        'scope__controls',
        'scope__channels',
      ]);
    }
  });

  it('REQ-INS-021, REQ-UI-011, REQ-MOB-009: the probe chips are one line: CH1 and its switch, CH2 and its switch, Ground; names and drags kept', () => {
    const drag = (n: string) => ({ ...noDrag, onPointerDown: () => n });
    const p = props(
      { drags: { ch1: drag('ch1'), ch2: drag('ch2'), ground: drag('ground') } },
      { ground: 'top-:3' },
    );
    const line = findAll(card(p), (e) => e.props['class'] === 'scope__probes')[0]!;
    expect(line.props['data-testid']).toBe('scope-probes');
    // Flat: the five controls in reading order, nothing else in the line.
    const controls = findAll(line.children, (e) => e.type === 'button');
    expect(controls.map((b) => b.props['data-testid'])).toEqual([
      'scope-dock-ch1',
      'scope-on-1',
      'scope-dock-ch2',
      'scope-on-2',
      'scope-dock-ground',
    ]);
    expect(controls.map((b) => b.props['aria-label'])).toEqual([
      'Drag the channel 1 probe onto the board',
      'Channel 1',
      'Drag the channel 2 probe onto the board',
      'Channel 2',
      'Ground ground clip in − rail, row 5; tap to put it back',
    ]);
    // Each chip is still its probe's drag source.
    const chips = controls.filter((b) => String(b.props['class']).includes('scope__chip'));
    expect(chips.map((c) => (c.props['onPointerDown'] as () => string)())).toEqual([
      'ch1',
      'ch2',
      'ground',
    ]);
    // The reference hint sits under the line, not in it.
    expect(byAttr([line], 'data-testid', 'scope-reference')).toEqual([]);
  });

  it('REQ-UI-011: on a phone (bare) the card has no title row and ends with Turn off', () => {
    const p = props({ bare: true });
    const els = card(p);
    expect(findAll(els, (e) => e.type === 'h2')).toEqual([]);
    const off = testId(els, 'scope-off')!;
    (off.props['onClick'] as () => void)();
    expect(p.actions.close).toHaveBeenCalled();
    expect(testId(card(props()), 'scope-off')).toBeUndefined();
  });
});
