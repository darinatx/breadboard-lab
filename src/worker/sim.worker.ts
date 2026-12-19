/// <reference lib="webworker" />
/** Simulation worker entry (ADR-002); owns the real-time clock (ADR-010). */
import { catalog } from '../catalog/index.ts';
import { createEngine } from '../sim/engine.ts';
import { createClock } from './clock.ts';
import { createHandler } from './handler.ts';
import { transferables, type FromWorker } from './protocol.ts';

const scope = self as unknown as DedicatedWorkerGlobalScope;
const engine = createEngine(catalog);
// The scope's columns are handed over, not copied (ADR-017).
const post = (m: FromWorker) => scope.postMessage(m, transferables(m));
const clock = createClock(engine, post, {
  now: () => performance.now(),
  setInterval: (fn, ms) => setInterval(fn, ms),
  clearInterval: (h) => clearInterval(h as ReturnType<typeof setInterval>),
});
const handle = createHandler(engine, clock);
scope.onmessage = (event: MessageEvent<unknown>) => {
  for (const reply of handle(event.data)) post(reply);
};
