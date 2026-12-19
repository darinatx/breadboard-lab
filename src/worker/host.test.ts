import { describe, expect, it, vi } from 'vitest';
import { testCatalog } from '../../tests/helpers/testCatalog.ts';
import { circuit } from '../circuit/builder.ts';
import { createEngine, type Engine } from '../sim/engine.ts';
import type { ScopeFrame } from '../sim/instruments/scope.ts';
import { REFERENCE_CIRCUITS } from '../sim/reference/circuits.ts';
import type { SimSnapshot } from '../sim/snapshot.ts';
import { createInlineWorker, createSimHost } from './host.ts';
import type { FromWorker, ToWorker, WorkerLike } from './protocol.ts';

const r9 = REFERENCE_CIRCUITS.find((c) => c.id === 'R9 released')?.doc;
if (!r9) throw new Error('R9 missing');
const flush = () => new Promise((r) => setTimeout(r, 0));

/** A worker stand-in that records messages and lets the test reply or crash it. */
function fakeWorker() {
  const sent: ToWorker[] = [];
  const w: WorkerLike & {
    sent: ToWorker[];
    reply(m: FromWorker): void;
    crash(): void;
    terminated: boolean;
  } = {
    sent,
    terminated: false,
    onmessage: null,
    onerror: null,
    postMessage: (m) => sent.push(m),
    terminate() {
      w.terminated = true;
    },
    reply: (m) => w.onmessage?.(m),
    crash: () => w.onerror?.(new Error('boom')),
  };
  return w;
}
const snap = (revision: number): FromWorker => ({
  v: 4,
  type: 'snapshot',
  snapshot: { revision, status: 'ok', nodeVoltages: [], parts: {}, diagnostics: [] },
});

describe('simulation host', () => {
  it('REQ-SIM-014: with an in-process worker, load and setInput produce the right snapshots', async () => {
    const host = createSimHost(() => createInlineWorker(createEngine(testCatalog)));
    const got: SimSnapshot[] = [];
    host.onSnapshot((s) => got.push(s));
    host.load(r9);
    host.setInput('S1', 'pressed', true);
    await flush();
    expect(got).toHaveLength(1); // revision 1 was superseded by 2 before it arrived
    expect(got[0]?.revision).toBe(2);
    expect(got[0]?.parts['D1']?.outputs['lit']).toBe(true);
  });

  it('REQ-INS-025, REQ-SAVE-001: inputs set before their circuit loads reach the engine', async () => {
    // Opening a saved circuit sets its inputs in the same batch as the document, so the
    // inputs can be sent before the circuit itself.
    const engine = createEngine(testCatalog);
    const host = createSimHost(() => createInlineWorker(engine));
    const got: SimSnapshot[] = [];
    host.onSnapshot((s) => got.push(s));
    host.load({ ...r9, parts: {}, wires: {} });
    host.setInput('S1', 'pressed', true);
    const last = host.load(r9);
    await flush();
    expect(host.latestRevision).toBe(last);
    expect(got.at(-1)?.revision).toBe(last);
    expect(got.at(-1)?.parts['D1']?.outputs['lit']).toBe(true);
  });

  it('REQ-INS-025: a load does not re-send inputs the worker already has', () => {
    const w = fakeWorker();
    const host = createSimHost(() => w);
    host.load(r9);
    host.setInput('S1', 'pressed', true);
    w.sent.length = 0;
    host.load(r9);
    expect(w.sent.map((m) => m.type)).toEqual(['load']);
  });

  it('REQ-SIM-014: if snapshots for revisions 3 then 2 arrive, only 3 is delivered', () => {
    const w = fakeWorker();
    const host = createSimHost(() => w);
    const got: number[] = [];
    host.onSnapshot((s) => got.push(s.revision));
    host.load(r9);
    host.setInput('S1', 'pressed', true);
    host.setInput('S1', 'pressed', false);
    w.reply(snap(3));
    w.reply(snap(2));
    expect(got).toEqual([3]);
  });

  it('REQ-SIM-014: worker error replies are reported as events', () => {
    const w = fakeWorker();
    const host = createSimHost(() => w);
    const events = vi.fn();
    host.onEvent(events);
    w.reply({ v: 4, type: 'error', message: 'nope', revision: 1 });
    expect(events).toHaveBeenCalledWith({ type: 'error', message: 'nope', revision: 1 });
  });

  it('REQ-SIM-015: after a crash the host starts a new worker, replays the document and inputs, and reports it once', () => {
    const workers: ReturnType<typeof fakeWorker>[] = [];
    const host = createSimHost(() => {
      const w = fakeWorker();
      workers.push(w);
      return w;
    });
    const events = vi.fn();
    host.onEvent(events);
    host.load(r9);
    host.setInput('S1', 'pressed', true);
    workers[0]?.crash();

    expect(workers).toHaveLength(2);
    expect(workers[0]?.terminated).toBe(true);
    expect(events).toHaveBeenCalledTimes(1);
    expect(events).toHaveBeenCalledWith({ type: 'worker-restarted' });
    const replayed = workers[1]?.sent ?? [];
    expect(replayed.map((m) => m.type)).toEqual(['load', 'setInput']);
    expect(replayed[0]).toMatchObject({ type: 'load', doc: r9 });
    expect(replayed[1]).toMatchObject({ partId: 'S1', key: 'pressed', value: true });
    // Only the final replayed message carries the latest revision.
    expect(replayed[1]?.revision).toBe(host.latestRevision);
    const got: number[] = [];
    host.onSnapshot((s) => got.push(s.revision));
    workers[1]?.reply(snap(replayed[0]?.revision ?? -1));
    workers[1]?.reply(snap(host.latestRevision));
    expect(got).toEqual([host.latestRevision]);
  });
});

describe('simulation host, protocol v2', () => {
  it('REQ-SIM-015: power and meter settings are replayed after a crash', () => {
    const workers: ReturnType<typeof fakeWorker>[] = [];
    const host = createSimHost(() => {
      const w = fakeWorker();
      workers.push(w);
      return w;
    });
    host.load(r9);
    host.setPowered(true);
    host.setMeter({ mode: 'V', red: 'a1', black: 'a2' });
    workers[0]?.crash();
    expect(workers[1]?.sent.map((m) => m.type)).toEqual(['setPowered', 'setMeter', 'load']);
    expect(workers[1]?.sent.at(-1)?.revision).toBe(host.latestRevision);
  });
});

describe('simulation host, protocol v3', () => {
  const failure = (revision: number, partId: string, wouldHave = false): FromWorker => ({
    v: 4,
    type: 'snapshot',
    snapshot: {
      revision,
      status: 'ok',
      nodeVoltages: [],
      parts: {},
      diagnostics: [],
      events: [
        {
          partId,
          kind: 'burned-out',
          cause: 'overcurrent',
          at: 0.5,
          wouldHave,
          quantity: 'current',
          peak: 2,
          rating: 0.02,
          overloadSeconds: 0.5,
          partVoltage: 6,
        },
      ],
    },
  });

  it('REQ-FAIL-014: failure events are delivered even from a superseded snapshot', () => {
    const w = fakeWorker();
    const host = createSimHost(() => w);
    const got: string[] = [];
    host.onFailures((events) => got.push(...events.map((e) => e.partId)));
    host.load(r9);
    host.setInput('S1', 'pressed', true);
    w.reply(failure(1, 'D1'));
    expect(got).toEqual(['D1']);
  });

  it('REQ-SIM-015, REQ-FAIL-015, REQ-FAIL-016: damage and the damage setting are replayed after a crash', () => {
    const workers: ReturnType<typeof fakeWorker>[] = [];
    const host = createSimHost(() => {
      const w = fakeWorker();
      workers.push(w);
      return w;
    });
    host.setPowered(true);
    host.setDamageEnabled(true);
    host.load(r9);
    workers[0]?.reply(failure(host.latestRevision, 'D1'));
    workers[0]?.reply(failure(host.latestRevision, 'S1', true)); // would-have: no damage
    workers[0]?.reply(failure(host.latestRevision, '__meter')); // meter fuse: not part damage
    workers[0]?.crash();
    const sent = workers[1]?.sent ?? [];
    expect(sent.map((m) => m.type)).toEqual([
      'setPowered',
      'setDamageEnabled',
      'setDamage',
      'load',
    ]);
    expect(sent[2]).toMatchObject({ damage: { D1: { kind: 'burned-out', at: 0.5 } } });
    expect(sent.at(-1)?.revision).toBe(host.latestRevision);
  });

  it('REQ-FAIL-003, REQ-FAIL-011: reset, setDamage and replaceMeterFuse are sent with new revisions', () => {
    const w = fakeWorker();
    const host = createSimHost(() => w);
    host.reset();
    host.setDamage({});
    host.replaceMeterFuse();
    expect(w.sent.map((m) => [m.type, m.revision])).toEqual([
      ['reset', 1],
      ['setDamage', 2],
      ['replaceMeterFuse', 3],
    ]);
  });

  it('REQ-SIM-015, REQ-INS-019…021: pause, speed and scope are replayed after a crash; Step is not', () => {
    const workers: ReturnType<typeof fakeWorker>[] = [];
    const host = createSimHost(() => {
      const w = fakeWorker();
      workers.push(w);
      return w;
    });
    const scope = {
      channels: [
        { probe: 'a10', on: true },
        { probe: null, on: false },
      ] as const,
      ground: null,
      timePerDiv: 0.01,
      trigger: { mode: 'off', source: 0, edge: 'rise', level: 1 } as const,
      armed: 0,
    };
    host.load(r9);
    host.setPaused(true);
    host.setSpeed(0.1);
    host.setScope(scope);
    host.step(0.01);
    workers[0]?.crash();
    const replayed = workers[1]?.sent ?? [];
    expect(replayed.map((m) => m.type)).toEqual(['setPaused', 'setSpeed', 'setScope', 'load']);
    expect(replayed[0]).toMatchObject({ on: true });
    expect(replayed[1]).toMatchObject({ speed: 0.1 });
    expect(replayed[2]).toMatchObject({ scope });
  });

  it('REQ-SIM-014, REQ-INS-022: the in-process worker hands scope buffers over as the real one does', async () => {
    // Strip 40 is about 9 V with the switch at a, 0 V at b.
    const toggler = circuit()
      .part('B1', 'battery-9v', { '+': 'top+:1', '-': 'top-:1' })
      .part('SW1', 'slide-switch-spdt', { a: 'a40', common: 'a41', b: 'a42' })
      .wire('top+:35', 'b41')
      .part('R1', 'resistor-1000', { '1': 'b40', '2': 'top-:40' })
      .build();
    const engine = createEngine(testCatalog);
    const made: ScopeFrame[] = [];
    const spy = Object.create(engine) as Engine;
    spy.advance = (dt) => {
      const s = engine.advance(dt);
      if (s.scope) made.push(s.scope);
      return s;
    };
    const host = createSimHost(() => createInlineWorker(spy));
    const got: SimSnapshot[] = [];
    host.onSnapshot((s) => got.push(s));
    host.load(toggler);
    host.setInput('SW1', 'position', 'b');
    host.setPowered(true);
    host.setScope({
      channels: [
        { probe: 'c40', on: true },
        { probe: null, on: false },
      ],
      ground: null,
      timePerDiv: 0.01,
      trigger: { mode: 'single', source: 0, edge: 'rise', level: 1 },
      armed: 0,
    });
    host.step(0.1);
    host.setInput('SW1', 'position', 'a');
    // Held from the first of these; each reply carries the held screen again.
    for (let k = 0; k < 3; k++) host.step(0.1);
    await flush();
    expect(made).toHaveLength(4);
    // Transferred, as sim.worker.ts posts them: the worker's side is left empty.
    expect(made.every((f) => f.channels[0]?.min.buffer.byteLength === 0)).toBe(true);
    const f = got.at(-1)?.scope;
    expect(f?.trigger).toBe('held');
    expect(f?.channels[0]?.min).toHaveLength(500);
    expect(f?.channels[0]?.readouts.max).toBeGreaterThan(8.5);
  });
});
