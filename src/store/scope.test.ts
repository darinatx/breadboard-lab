import { describe, expect, it } from 'vitest';
import { testCatalog } from '../../tests/helpers/testCatalog.ts';
import { circuit } from '../circuit/builder.ts';
import { holePoint } from '../circuit/geometry.ts';
import type { ChannelFrame, ScopeFrame, ScopeReadouts } from '../sim/instruments/scope.ts';
import { createEngine } from '../sim/engine.ts';
import type { Timers } from '../worker/clock.ts';
import { createInlineWorker, createSimHost } from '../worker/host.ts';
import { createAppStore } from './appStore.ts';
import {
  autoSettings,
  createScopeStore,
  TIME_PER_DIV,
  VOLTS_PER_DIV,
  type ScopeState,
} from './scope.ts';

const flush = () => new Promise((r) => setTimeout(r, 0));

const channel = (r: Partial<ScopeReadouts>): ChannelFrame => ({
  min: new Float32Array(500).fill(NaN),
  max: new Float32Array(500).fill(NaN),
  readouts: { max: NaN, min: NaN, pkpk: NaN, avg: NaN, freq: null, period: null, ...r },
});
const frame = (
  ch1: Partial<ScopeReadouts> | null,
  ch2: Partial<ScopeReadouts> | null = null,
  timePerDiv = 0.1,
): ScopeFrame => ({
  t0: 0,
  timePerDiv,
  columns: 500,
  channels: [ch1 ? channel(ch1) : null, ch2 ? channel(ch2) : null],
  trigger: 'none',
  groundPlaced: false,
});
const span = (lo: number, hi: number, more: Partial<ScopeReadouts> = {}) => ({
  min: lo,
  max: hi,
  pkpk: hi - lo,
  avg: (hi + lo) / 2,
  ...more,
});

describe('scope panel state (REQ-INS-021, REQ-INS-022)', () => {
  it('REQ-INS-021: closed by default; open sends a config, close sends null', () => {
    const s = createScopeStore();
    expect(s.state.value.open).toBe(false);
    expect(s.config.value).toBeNull();
    s.open();
    expect(s.config.value).toEqual({
      channels: [
        { probe: null, on: true },
        { probe: null, on: true },
      ],
      ground: null,
      timePerDiv: 0.1,
      trigger: { mode: 'off', source: 0, edge: 'rise', level: 1 },
      armed: 0,
    });
    s.close();
    expect(s.config.value).toBeNull();
    s.toggle();
    expect(s.state.value.open).toBe(true);
  });

  it('REQ-INS-021: probes and the ground clip take holes; each channel turns off', () => {
    const s = createScopeStore();
    s.open();
    s.setProbe('ch1', 'c10');
    s.setProbe('ch2', 'c20');
    s.setProbe('ground', 'bottom-:3');
    s.setOn(1, false);
    expect(s.config.value?.channels).toEqual([
      { probe: 'c10', on: true },
      { probe: 'c20', on: false },
    ]);
    expect(s.config.value?.ground).toBe('bottom-:3');
    s.setProbe('ch1', null);
    expect(s.config.value?.channels[0].probe).toBeNull();
  });

  it('REQ-INS-021: time/div and V/div step on the 1-2-5 ladders and stop at the ends', () => {
    expect(TIME_PER_DIV[0]).toBe(1e-4);
    expect(TIME_PER_DIV.at(-1)).toBe(10);
    expect(TIME_PER_DIV).toHaveLength(16);
    expect(VOLTS_PER_DIV).toEqual([0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5]);
    const s = createScopeStore();
    s.stepTimePerDiv(-1);
    expect(s.state.value.timePerDiv).toBe(0.05);
    for (let i = 0; i < 20; i++) s.stepTimePerDiv(1);
    expect(s.state.value.timePerDiv).toBe(10);
    for (let i = 0; i < 20; i++) s.stepTimePerDiv(-1);
    expect(s.state.value.timePerDiv).toBe(1e-4);
    s.stepVoltsPerDiv(0, 1);
    expect(s.state.value.channels[0].voltsPerDiv).toBe(5);
    s.stepVoltsPerDiv(0, 1);
    expect(s.state.value.channels[0].voltsPerDiv).toBe(5);
    s.stepVoltsPerDiv(1, -1);
    expect(s.state.value.channels[1].voltsPerDiv).toBe(1);
  });

  it('REQ-INS-021: the vertical position moves by half a division of that channel', () => {
    const s = createScopeStore();
    const before = s.state.value.channels[0].offset;
    s.stepOffset(0, 1);
    expect(s.state.value.channels[0].offset).toBeCloseTo(before + 1, 9); // 2 V/div
    for (let i = 0; i < 3; i++) s.stepVoltsPerDiv(0, -1); // 0.2 V/div
    s.stepOffset(0, -1);
    expect(s.state.value.channels[0].offset).toBeCloseTo(before + 0.9, 9);
    expect(s.state.value.channels[1].offset).toBe(before);
  });

  it('REQ-INS-021: display settings (V/div, position) never reach the worker; the config keeps its identity', () => {
    const s = createScopeStore();
    s.open();
    const first = s.config.value;
    s.stepVoltsPerDiv(0, -1);
    s.stepOffset(1, 1);
    expect(s.config.value).toBe(first);
    s.stepTimePerDiv(1);
    expect(s.config.value).not.toBe(first);
    expect(s.config.value?.timePerDiv).toBe(0.2);
  });

  it('REQ-INS-022: trigger mode, edge, source and level; Re-arm bumps armed', () => {
    const s = createScopeStore();
    s.open();
    s.setTrigger({ mode: 'single', edge: 'fall', source: 1, level: 2.5 });
    expect(s.config.value?.trigger).toEqual({
      mode: 'single',
      source: 1,
      edge: 'fall',
      level: 2.5,
    });
    s.rearm();
    s.rearm();
    expect(s.config.value?.armed).toBe(2);
  });
});

describe('Auto (REQ-INS-021; design §5.6)', () => {
  const base = (): ScopeState => createScopeStore().state.value;

  it('REQ-INS-021: V/div puts pk-pk near 5 divisions (never over 7) and centers the trace', () => {
    const a = autoSettings(frame(span(0, 9)), base());
    expect(a.channels[0].voltsPerDiv).toBe(2); // 4.5 divisions
    expect(a.channels[0].offset).toBeCloseTo(4.5, 9);
    const b = autoSettings(frame(span(-0.5, 0.9)), base());
    expect(b.channels[0].voltsPerDiv).toBe(0.2); // 7 divisions: closer to 5 than 2.8
    expect(b.channels[0].offset).toBeCloseTo(0.2, 9);
    const c = autoSettings(frame(span(1, 1.004)), base());
    expect(c.channels[0].voltsPerDiv).toBe(0.2); // flat: from 0 V to the level
    expect(c.channels[0].offset).toBeCloseTo(0.5, 9);
    const d = autoSettings(frame(span(-40, 40)), base());
    expect(d.channels[0].voltsPerDiv).toBe(5);
  });

  it('REQ-INS-021: time/div shows 2–5 periods of a repeating signal', () => {
    const a = autoSettings(frame(span(0, 5, { period: 0.01, freq: 100 })), base());
    expect(a.timePerDiv).toBe(0.002); // 2 periods on 20 ms
    const b = autoSettings(frame(span(0, 5, { period: 0.001, freq: 1000 })), base());
    expect(b.timePerDiv * 10).toBeGreaterThanOrEqual(2 * 0.001);
    expect(b.timePerDiv * 10).toBeLessThanOrEqual(5 * 0.001);
    const c = autoSettings(frame(span(0, 5, { period: 4e-5, freq: 25_000 })), base());
    expect(c.timePerDiv).toBe(1e-4); // the fastest the scope has
  });

  it("REQ-INS-021: a signal that doesn't repeat gets 100 ms/div; the trigger source's period wins", () => {
    const st = { ...base(), timePerDiv: 0.001 };
    expect(autoSettings(frame(span(0, 9)), st).timePerDiv).toBe(0.1);
    const both = frame(span(0, 5, { period: 0.01 }), span(0, 5, { period: 0.001 }));
    expect(autoSettings(both, st).timePerDiv).toBe(0.002);
    const src2 = { ...st, trigger: { ...st.trigger, source: 1 as const } };
    expect(autoSettings(both, src2).timePerDiv).toBe(2e-4);
  });

  it('REQ-INS-021: a channel with no data keeps its settings', () => {
    const st = base();
    const a = autoSettings(frame(null, span(0, 1)), st);
    expect(a.channels[0]).toEqual(st.channels[0]);
    expect(a.channels[1].voltsPerDiv).toBe(0.2);
  });

  it('REQ-INS-021: autoSet applies it to the panel', () => {
    const s = createScopeStore();
    s.autoSet(frame(span(0, 9, { period: 0.01 })));
    expect(s.state.value.channels[0].voltsPerDiv).toBe(2);
    expect(s.state.value.timePerDiv).toBe(0.002);
    s.autoSet(undefined);
    expect(s.state.value.timePerDiv).toBe(0.002);
  });
});

describe('scope in the app store (REQ-INS-021, REQ-INS-023)', () => {
  const divider = () =>
    circuit()
      .part('B1', 'battery-9v', { '+': 'top+:2', '-': 'top-:2' })
      .part('R1', 'resistor-1000', { '1': 'a10', '2': 'a14' })
      .part('R2', 'resistor-1000', { '1': 'b14', '2': 'b18' })
      .wire('top+:10', 'c10')
      .wire('c18', 'top-:18')
      .build();

  it('REQ-INS-021, REQ-INS-023: the worker gets the config and the snapshot carries the frame', async () => {
    let t = 0;
    const clock: { tick: (() => void) | null } = { tick: null };
    const timers: Timers = {
      now: () => t,
      setInterval: (f) => ((clock.tick = f), 1),
      clearInterval: () => (clock.tick = null),
    };
    const host = createSimHost(() => createInlineWorker(createEngine(testCatalog), timers));
    const store = createAppStore(null, { catalog: testCatalog, host });
    store.editor.resetDocument(divider());
    store.scope.open();
    store.scope.setProbe('ch1', 'c14');
    store.sim.setRunning(true);
    await flush();
    for (let k = 0; k < 4; k++) {
      t += 50;
      clock.tick?.();
    }
    await flush();
    const f = store.sim.snapshot.value?.scope;
    expect(f).toBeDefined();
    expect(f?.channels[0]?.readouts.avg).toBeCloseTo(4.5, 2);
    expect(f?.channels[1]).toBeNull();
    store.scope.close();
    await flush();
    expect(store.sim.snapshot.value?.scope).toBeUndefined();
  });

  it('REQ-INS-021: dragging a scope probe onto a hole sets it, off the board returns it, never an undo step', () => {
    const store = createAppStore(null, { catalog: testCatalog });
    store.editor.resetDocument(divider());
    store.scope.open();
    const at = holePoint('c14')!;
    store.editor.beginDrag({ kind: 'probe', probe: 'ch2' }, { x: 0, y: 0 });
    store.editor.updateDrag(at);
    store.editor.endDrag();
    const hole = store.scope.state.value.channels[1].probe;
    expect(hole).toBe('c14');
    expect(store.editor.meter.value.red).toBeNull();
    store.editor.beginDrag({ kind: 'probe', probe: 'ground' }, { x: 0, y: 0 });
    store.editor.updateDrag(at);
    store.editor.endDrag();
    expect(store.scope.state.value.ground).toBe(hole);
    store.editor.beginDrag({ kind: 'probe', probe: 'ch2' }, at);
    store.editor.updateDrag({ x: -100, y: -100 });
    store.editor.endDrag();
    expect(store.scope.state.value.channels[1].probe).toBeNull();
    expect(store.editor.undoable.value).toBe(false);
  });

  it('REQ-INS-021: the phone Instruments sheet switches Meter / Scope; choosing Scope opens it', () => {
    const store = createAppStore(null, { catalog: testCatalog });
    expect(store.instrumentTab.value).toBe('meter');
    store.showInstrument('scope');
    expect(store.instrumentTab.value).toBe('scope');
    expect(store.scope.state.value.open).toBe(true);
    store.showInstrument('meter');
    expect(store.scope.state.value.open).toBe(true); // both stay live
  });
});
