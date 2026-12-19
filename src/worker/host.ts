/**
 * Main-thread side of the simulation worker: revisions, stale-snapshot dropping and
 * crash recovery (Phase 2 design §9; REQ-SIM-014, 015). Phase 3 adds power and meter
 * (design §7.3).
 */
import type { CircuitDocument, InputValue, PartId } from '../circuit/document.ts';
import type { Engine } from '../sim/engine.ts';
import type { MeterConfig } from '../sim/instruments/meter.ts';
import type { ScopeConfig } from '../sim/instruments/scope.ts';
import type { Damage, FailureEvent, SimSnapshot } from '../sim/snapshot.ts';
import { createClock, type Timers } from './clock.ts';
import { createHandler } from './handler.ts';
import { transferables, type FromWorker, type ToWorker, type WorkerLike } from './protocol.ts';

export type HostEvent =
  { type: 'worker-restarted' } | { type: 'error'; message: string; revision?: number };

export interface SimHost {
  /** Sends a document; returns its revision. */
  load(doc: CircuitDocument): number;
  setInput(partId: PartId, key: string, value: InputValue): number;
  setPowered(on: boolean): number;
  setMeter(meter: MeterConfig | null): number;
  /** Sim time and heat to 0, batteries full; damage stays (REQ-FAIL-003). */
  reset(): number;
  setDamageEnabled(on: boolean): number;
  /** Replaces the damage map (a different document). */
  setDamage(damage: Record<PartId, Damage>): number;
  replaceMeterFuse(): number;
  /** Freezes sim time with power on (REQ-INS-019). */
  setPaused(on: boolean): number;
  /** Advances sim time once by 1, 10 or 100 ms (REQ-INS-019). */
  step(seconds: number): number;
  /** Sim speed, 0.01× to 10× (REQ-INS-020). */
  setSpeed(speed: number): number;
  /** Oscilloscope probes, timebase and trigger; null: off (REQ-INS-021). */
  setScope(scope: ScopeConfig | null): number;
  /** Failure events from every snapshot, including superseded ones (REQ-FAIL-014). */
  onFailures(cb: (events: FailureEvent[]) => void): () => void;
  onSnapshot(cb: (s: SimSnapshot) => void): () => void;
  onEvent(cb: (e: HostEvent) => void): () => void;
  readonly latestRevision: number;
  dispose(): void;
}

export function createSimHost(spawn: () => WorkerLike): SimHost {
  let revision = 0;
  let doc: CircuitDocument | null = null;
  const inputs = new Map<PartId, Map<string, InputValue>>();
  let powered: boolean | null = null;
  let meter: MeterConfig | null | undefined;
  let paused: boolean | null = null;
  let speed: number | null = null;
  let scope: ScopeConfig | null | undefined;
  const snapshotListeners = new Set<(s: SimSnapshot) => void>();
  const eventListeners = new Set<(e: HostEvent) => void>();
  const failureListeners = new Set<(events: FailureEvent[]) => void>();
  let damageEnabled: boolean | null = null;
  /** Damage reported by the worker, replayed after a restart (ADR-010). */
  let damage: Record<PartId, Damage> = {};
  let worker: WorkerLike;
  let disposed = false;

  const emit = (e: HostEvent) => eventListeners.forEach((cb) => cb(e));

  const receive = (msg: FromWorker) => {
    if (msg.type === 'snapshot') {
      const events = msg.snapshot.events ?? [];
      if (events.length > 0) {
        for (const e of events)
          if (!e.wouldHave && !e.partId.startsWith('__'))
            damage = { ...damage, [e.partId]: { kind: e.kind, at: e.at } };
        failureListeners.forEach((cb) => cb(events));
      }
      // Only the newest state is ever shown; older answers are dropped.
      if (msg.snapshot.revision === revision) snapshotListeners.forEach((cb) => cb(msg.snapshot));
    } else {
      emit(
        msg.revision === undefined
          ? { type: 'error', message: msg.message }
          : { type: 'error', message: msg.message, revision: msg.revision },
      );
    }
  };

  const send = (m: ToWorker) => worker.postMessage(m);

  /** Re-sends the whole state to a fresh worker; only the last message carries the latest revision. */
  const replay = () => {
    if (powered !== null) send({ v: 4, type: 'setPowered', revision: ++revision, on: powered });
    if (meter !== undefined) send({ v: 4, type: 'setMeter', revision: ++revision, meter });
    if (paused !== null) send({ v: 4, type: 'setPaused', revision: ++revision, on: paused });
    if (speed !== null) send({ v: 4, type: 'setSpeed', revision: ++revision, speed });
    if (scope !== undefined) send({ v: 4, type: 'setScope', revision: ++revision, scope });
    if (damageEnabled !== null)
      send({ v: 4, type: 'setDamageEnabled', revision: ++revision, on: damageEnabled });
    if (Object.keys(damage).length > 0)
      send({ v: 4, type: 'setDamage', revision: ++revision, damage });
    if (!doc) return;
    send({ v: 4, type: 'load', revision: ++revision, doc });
    for (const [partId, keys] of inputs) {
      for (const [key, value] of keys) {
        send({ v: 4, type: 'setInput', revision: ++revision, partId, key, value });
      }
    }
  };

  const start = () => {
    worker = spawn();
    worker.onmessage = receive;
    worker.onerror = () => {
      if (disposed) return;
      worker.onmessage = null;
      worker.onerror = null;
      worker.terminate();
      start();
      replay();
      emit({ type: 'worker-restarted' });
    };
  };
  start();

  return {
    get latestRevision() {
      return revision;
    },
    load(next) {
      const before = doc;
      doc = next;
      for (const id of [...inputs.keys()]) if (!next.parts[id]) inputs.delete(id);
      send({ v: 4, type: 'load', revision: ++revision, doc: next });
      // Inputs set before their part reached the worker (a circuit being opened sets them in the
      // same batch as its document) were refused there: send them now (REQ-INS-025).
      for (const [partId, keys] of inputs) {
        if (before?.parts[partId]) continue;
        for (const [key, value] of keys)
          send({ v: 4, type: 'setInput', revision: ++revision, partId, key, value });
      }
      return revision;
    },
    setInput(partId, key, value) {
      const keys = inputs.get(partId) ?? new Map<string, InputValue>();
      keys.set(key, value);
      inputs.set(partId, keys);
      send({ v: 4, type: 'setInput', revision: ++revision, partId, key, value });
      return revision;
    },
    setPowered(on) {
      powered = on;
      send({ v: 4, type: 'setPowered', revision: ++revision, on });
      return revision;
    },
    setMeter(next) {
      meter = next;
      send({ v: 4, type: 'setMeter', revision: ++revision, meter: next });
      return revision;
    },
    reset() {
      send({ v: 4, type: 'reset', revision: ++revision });
      return revision;
    },
    setDamageEnabled(on) {
      damageEnabled = on;
      send({ v: 4, type: 'setDamageEnabled', revision: ++revision, on });
      return revision;
    },
    setDamage(next) {
      damage = { ...next };
      send({ v: 4, type: 'setDamage', revision: ++revision, damage: next });
      return revision;
    },
    replaceMeterFuse() {
      send({ v: 4, type: 'replaceMeterFuse', revision: ++revision });
      return revision;
    },
    setPaused(on) {
      paused = on;
      send({ v: 4, type: 'setPaused', revision: ++revision, on });
      return revision;
    },
    step(seconds) {
      send({ v: 4, type: 'step', revision: ++revision, seconds });
      return revision;
    },
    setSpeed(next) {
      speed = next;
      send({ v: 4, type: 'setSpeed', revision: ++revision, speed: next });
      return revision;
    },
    setScope(next) {
      scope = next;
      send({ v: 4, type: 'setScope', revision: ++revision, scope: next });
      return revision;
    },
    onFailures(cb) {
      failureListeners.add(cb);
      return () => failureListeners.delete(cb);
    },
    onSnapshot(cb) {
      snapshotListeners.add(cb);
      return () => snapshotListeners.delete(cb);
    },
    onEvent(cb) {
      eventListeners.add(cb);
      return () => eventListeners.delete(cb);
    },
    dispose() {
      disposed = true;
      worker.terminate();
    },
  };
}

/**
 * In-process stand-in for the worker (tests, and environments without workers). With
 * `timers` it also runs the sim clock, as the real worker does. Replies are cloned with the
 * scope's buffers transferred, as `sim.worker.ts` posts them (ADR-017).
 */
export function createInlineWorker(engine: Engine, timers?: Timers): WorkerLike {
  let alive = true;
  const post = (m: FromWorker) =>
    alive && w.onmessage?.(structuredClone(m, { transfer: transferables(m) }));
  const clock = timers ? createClock(engine, post, timers) : undefined;
  const handle = createHandler(engine, clock);
  const w: WorkerLike = {
    onmessage: null,
    onerror: null,
    postMessage(msg) {
      queueMicrotask(() => {
        if (!alive) return;
        for (const reply of handle(structuredClone(msg))) post(reply);
      });
    },
    terminate() {
      alive = false;
      clock?.stop();
    },
  };
  return w;
}

/** Adapts a browser Worker to WorkerLike. */
export function fromWebWorker(worker: Worker): WorkerLike {
  const w: WorkerLike = {
    onmessage: null,
    onerror: null,
    postMessage: (msg) => worker.postMessage(msg),
    terminate: () => worker.terminate(),
  };
  worker.onmessage = (e: MessageEvent<FromWorker>) => w.onmessage?.(e.data);
  worker.onerror = (e) => w.onerror?.(e);
  return w;
}

/** The browser default: the module worker in sim.worker.ts. */
export function spawnSimWorker(): WorkerLike {
  return fromWebWorker(new Worker(new URL('./sim.worker.ts', import.meta.url), { type: 'module' }));
}
