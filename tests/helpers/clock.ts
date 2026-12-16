/** Test helpers for the sim clock (Phase 4): run an engine in steps and collect events. */
import type { CircuitDocument } from '../../src/circuit/document.ts';
import { createEngine, type Engine } from '../../src/sim/engine.ts';
import type { FailureEvent, SimSnapshot } from '../../src/sim/snapshot.ts';
import { testCatalog } from './testCatalog.ts';

export function engineFor(doc: CircuitDocument): Engine {
  const e = createEngine(testCatalog);
  e.load(doc, 1);
  return e;
}

/** Advances `seconds` in steps of `step` (the worker's 50 ms by default). */
export function run(
  e: Engine,
  seconds: number,
  step = 0.05,
): { last: SimSnapshot; events: FailureEvent[] } {
  const events: FailureEvent[] = [];
  let last = e.solve();
  events.push(...(last.events ?? []));
  const n = Math.round(seconds / step);
  for (let k = 0; k < n; k++) {
    last = e.advance(step);
    events.push(...(last.events ?? []));
  }
  return { last, events };
}
