import { describe, expect, it, vi } from 'vitest';
import { testCatalog } from '../../tests/helpers/testCatalog.ts';
import { createEngine } from '../sim/engine.ts';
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
  v: 3,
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
    w.reply({ v: 3, type: 'error', message: 'nope', revision: 1 });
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
    v: 3,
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
});
