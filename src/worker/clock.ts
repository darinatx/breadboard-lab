/**
 * The worker's real-time loop (Phase 4 design §8; ADR-010; REQ-SIM-018). The engine stays
 * pure: this calls `advance` with the real time elapsed and posts snapshots when something
 * changed. Timers are injected so tests run without real time.
 */
import type { Engine } from '../sim/engine.ts';
import type { SimSnapshot } from '../sim/snapshot.ts';
import type { FromWorker } from './protocol.ts';

export interface Timers {
  /** Milliseconds. */
  now(): number;
  setInterval(fn: () => void, ms: number): unknown;
  clearInterval(handle: unknown): void;
}

export const TICK_MS = 50;
/** Longest sim step for one tick, so a stalled tab doesn't jump ahead (seconds). */
export const MAX_STEP = 0.25;
/** Post at least this often while running (ms). */
export const POST_EVERY_MS = 250;
/** Post sooner when any part's heat moved by more than this. */
const HEAT_CHANGE = 0.005;

export interface Clock {
  start(): void;
  stop(): void;
  readonly running: boolean;
}

export function createClock(engine: Engine, post: (m: FromWorker) => void, timers: Timers): Clock {
  let handle: unknown = null;
  let last = 0;
  let lastPost = 0;
  let posted = new Map<string, number>();

  const heatMoved = (s: SimSnapshot): boolean => {
    for (const [id, p] of Object.entries(s.parts))
      if (Math.abs((p.heat ?? 0) - (posted.get(id) ?? 0)) > HEAT_CHANGE) return true;
    return false;
  };

  const tick = () => {
    const now = timers.now();
    const dt = Math.min(Math.max(0, (now - last) / 1000), MAX_STEP);
    last = now;
    const s = engine.advance(dt);
    if ((s.events?.length ?? 0) > 0 || heatMoved(s) || now - lastPost >= POST_EVERY_MS) {
      post({ v: 3, type: 'snapshot', snapshot: s });
      lastPost = now;
      posted = new Map(Object.entries(s.parts).map(([id, p]) => [id, p.heat ?? 0]));
    }
  };

  return {
    start() {
      if (handle !== null) return;
      last = timers.now();
      lastPost = last;
      handle = timers.setInterval(tick, TICK_MS);
    },
    stop() {
      if (handle === null) return;
      timers.clearInterval(handle);
      handle = null;
    },
    get running() {
      return handle !== null;
    },
  };
}
