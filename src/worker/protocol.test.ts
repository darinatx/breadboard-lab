import { describe, expect, it } from 'vitest';
import { catalog } from '../catalog/index.ts';
import { circuit } from '../circuit/builder.ts';
import type { CircuitDocument } from '../circuit/document.ts';
import { createEngine } from '../sim/engine.ts';
import type { ScopeConfig, ScopeFrame } from '../sim/instruments/scope.ts';
import { createClock, TICK_MS, type Timers } from './clock.ts';
import { createHandler } from './handler.ts';
import { transferables, type FromWorker } from './protocol.ts';

/**
 * The worker as `sim.worker.ts` wires it: the real engine and catalog, the clock on fake
 * timers, the handler, and every message posted with its scope buffers transferred
 * (ADR-017). `structuredClone(m, { transfer })` detaches and throws exactly as
 * `postMessage(m, transfer)` does.
 */
function worker(doc: CircuitDocument, scope: ScopeConfig) {
  const engine = createEngine(catalog);
  let t = 0;
  let tick: (() => void) | null = null;
  const timers: Timers = {
    now: () => t,
    setInterval: (fn) => ((tick = fn), 1),
    clearInterval: () => (tick = null),
  };
  const received: FromWorker[] = [];
  const transferred: ArrayBuffer[] = [];
  const post = (m: FromWorker) => {
    const transfer = transferables(m);
    received.push(structuredClone(m, { transfer }));
    transferred.push(...transfer);
  };
  const handle = createHandler(engine, createClock(engine, post, timers));
  let revision = 0;
  const send = (msg: Record<string, unknown>) => {
    for (const reply of handle({ v: 4, revision: ++revision, ...msg })) post(reply);
  };
  const frames = (): ScopeFrame[] =>
    received.flatMap((m) => (m.type === 'snapshot' && m.snapshot.scope ? [m.snapshot.scope] : []));
  send({ type: 'load', doc });
  send({ type: 'setScope', scope });
  return {
    send,
    frames,
    last: () => frames().at(-1),
    transferred,
    run(ms: number) {
      for (let k = 0; k < ms / TICK_MS; k++) {
        t += TICK_MS;
        tick?.();
      }
    },
  };
}

const single = (over: Partial<ScopeConfig> = {}): ScopeConfig => ({
  channels: [
    { probe: 'c30', on: true },
    { probe: null, on: true },
  ],
  ground: null,
  timePerDiv: 0.01,
  trigger: { mode: 'single', source: 0, edge: 'rise', level: 1 },
  armed: 0,
  ...over,
});

const battery = () => circuit().part('B1', 'battery-9v', { '+': 'top+:1', '-': 'top-:1' });

/** 9 V → button → 1 kΩ → 100 µF (τ = 0.1 s); the capacitor's + is in strip 30. */
const charger = battery()
  .wire('top+:15', 'a20')
  .part('S1', 'pushbutton-tactile', { '1a': 'b20', '1b': 'f20', '2a': 'b22', '2b': 'f22' })
  .part('R1', 'resistor-1000', { '1': 'c22', '2': 'a30' })
  .part('C1', 'cap-elec-100u', { '+': 'b30', '-': 'top-:30' })
  .build();

/** Strip 40 is 9 V with the switch at a and pulled to 0 V through 1 kΩ at b (a DC circuit). */
const toggler = battery()
  .part('SW1', 'slide-switch-spdt', { a: 'a40', common: 'a41', b: 'a42' })
  .wire('top+:35', 'b41')
  .part('R1', 'resistor-1000', { '1': 'b40', '2': 'top-:40' })
  .build();

const held = (fs: ScopeFrame[]) => fs.filter((f) => f.trigger === 'held');

/** CH1 on the switched strip, CH2 on an empty one (0 V): both channels' buffers go out. */
const togglerScope = (armed: number) =>
  single({
    channels: [
      { probe: 'c40', on: true },
      { probe: 'j60', on: true },
    ],
    armed,
  });

/** Every held frame the main thread got is whole, and the same screen. */
function expectSameHeldScreen(fs: ScopeFrame[]) {
  const first = fs[0]?.channels[0];
  if (!first) throw new Error('no held frame');
  for (const f of fs) {
    const ch = f.channels[0];
    expect(f.t0).toBe(fs[0]?.t0);
    expect(ch?.min).toHaveLength(500);
    expect(Array.from(ch?.max ?? [])).toEqual(Array.from(first.max));
    expect(Array.from(ch?.min ?? [])).toEqual(Array.from(first.min));
    expect(ch?.readouts).toEqual(first.readouts);
  }
}

/** Transfer, don't copy (ADR-017): every buffer posted was handed over, and none twice. */
function expectEachBufferTransferredOnce(transferred: ArrayBuffer[], buffers: number) {
  expect(transferred).toHaveLength(buffers);
  expect(new Set(transferred).size).toBe(transferred.length);
  expect(transferred.every((b) => b.byteLength === 0)).toBe(true);
}

describe('snapshots posted with transferred scope buffers (ADR-017)', () => {
  it('REQ-INS-022, REQ-SIM-015: a held Single capture is posted every tick without detaching (no worker crash)', () => {
    const w = worker(charger, single());
    w.send({ type: 'setPowered', on: true });
    w.run(200);
    expect(w.last()?.trigger).toBe('waiting');
    w.send({ type: 'setInput', partId: 'S1', key: 'pressed', value: true });
    // The screen holds 90 ms after the 1 V crossing; then several more ticks post it again.
    // Before the fix the second post of the held frame threw DataCloneError.
    expect(() => w.run(600)).not.toThrow();
    const hs = held(w.frames());
    expect(hs.length).toBeGreaterThanOrEqual(5);
    expectSameHeldScreen(hs);
    // The whole charging curve from the trigger, one division in.
    const ch = hs[0]?.channels[0];
    expect(ch?.max[40]).toBeLessThan(1);
    expect(ch?.min[60]).toBeGreaterThan(1);
    // One channel on: its min and max per frame.
    expectEachBufferTransferredOnce(w.transferred, 2 * w.frames().length);
  });

  it('REQ-INS-022: Re-arm after a hold waits, captures the next edge, and holds it across posts', () => {
    const w = worker(toggler, togglerScope(0));
    w.send({ type: 'setInput', partId: 'SW1', key: 'position', value: 'b' });
    w.send({ type: 'setPowered', on: true });
    w.run(200);
    w.send({ type: 'setInput', partId: 'SW1', key: 'position', value: 'a' });
    expect(() => w.run(400)).not.toThrow();
    const first = held(w.frames());
    expect(first.length).toBeGreaterThanOrEqual(3);
    expectSameHeldScreen(first);

    // Re-arm: the screen starts over and waits; a steady 9 V never fires it.
    const before = w.frames().length;
    w.send({ type: 'setScope', scope: togglerScope(1) });
    expect(w.last()?.trigger).toBe('waiting');
    expect(() => w.run(200)).not.toThrow();
    expect(w.last()?.trigger).toBe('waiting');
    w.send({ type: 'setInput', partId: 'SW1', key: 'position', value: 'b' });
    w.run(100);
    w.send({ type: 'setInput', partId: 'SW1', key: 'position', value: 'a' });
    expect(() => w.run(400)).not.toThrow();
    const second = held(w.frames().slice(before));
    expect(second.length).toBeGreaterThanOrEqual(3);
    expectSameHeldScreen(second);
    expect(second[0]?.t0).toBeGreaterThan((first[0]?.t0 ?? Infinity) + 0.2);
    // The DC edge sits one division in (column 50 of 500), from 0 V to 9 V.
    const ch = second[0]?.channels[0];
    expect(ch?.max[45]).toBeLessThan(1);
    expect(ch?.min[55]).toBeGreaterThan(8);
    expect(second[0]?.channels[1]?.readouts.max).toBe(0);
    // The first capture the main thread got is untouched by the second.
    expect(first[0]?.channels[0]?.max[45]).toBeLessThan(1);
    expect(first[0]?.channels[0]?.min[55]).toBeGreaterThan(8);
    // Two channels on: four buffers per frame.
    expectEachBufferTransferredOnce(w.transferred, 4 * w.frames().length);
  });
});
