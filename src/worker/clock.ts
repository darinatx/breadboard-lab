/**
 * The worker's real-time loop (Phase 4 design §8; Phase 7a design §5.5; ADR-010, ADR-016;
 * REQ-SIM-018, 023; REQ-INS-019, 020). The engine stays pure: each tick this advances sim time
 * by the wall time elapsed × speed, within a wall-time budget, and posts snapshots. Time that
 * doesn't fit is dropped, never carried, so a busy circuit runs slower instead of jumping.
 * Timers are injected so tests run without real time.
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
/** Longest wall time one tick makes up for, so a stalled tab doesn't jump ahead (seconds). */
export const MAX_STEP = 0.25;
/** Post at least this often while running (ms). */
export const POST_EVERY_MS = 250;
/** Wall time a tick may spend running the engine (ms), leaving room for messages. */
export const BUDGET_MS = 30;
/** Sim time per engine call on the stepped path (s). */
export const CHUNK = 0.005;
/** The pace ratio is taken over this much wall time (ms); "busy" after this long under 95%. */
const PACE_WINDOW_MS = 1000;
const BUSY_RATIO = 0.95;
/** Post sooner when any part's heat moved by more than this. */
const HEAT_CHANGE = 0.005;

export interface Pace {
  speed: number;
  /** Sim seconds achieved per sim second wanted, over the last second. */
  ratio: number;
  /** Under 95% for at least a second (REQ-SIM-023). */
  busy: boolean;
}

export interface Clock {
  /** Power on (Run). Ticks unless paused. */
  start(): void;
  /** Power off (Stop). */
  stop(): void;
  /** Freezes sim time; power stays on (REQ-INS-019). */
  setPaused(on: boolean): void;
  setSpeed(speed: number): void;
  /** Advances exactly `seconds` of sim time once and returns the snapshot (REQ-INS-019). */
  step(seconds: number): SimSnapshot;
  readonly running: boolean;
  readonly paused: boolean;
  readonly speed: number;
  readonly pace: Pace;
}

export function createClock(engine: Engine, post: (m: FromWorker) => void, timers: Timers): Clock {
  let handle: unknown = null;
  let powered = false;
  let paused = false;
  let speed = 1;
  let last = 0;
  let lastPost = 0;
  let posted = new Map<string, number>();
  let window: { at: number; want: number; done: number }[] = [];
  let busySince: number | null = null;
  let pace: Pace = { speed, ratio: 1, busy: false };

  const heatMoved = (s: SimSnapshot): boolean => {
    for (const [id, p] of Object.entries(s.parts))
      if (Math.abs((p.heat ?? 0) - (posted.get(id) ?? 0)) > HEAT_CHANGE) return true;
    return false;
  };

  const measure = (now: number, want: number, done: number): Pace => {
    window.push({ at: now, want, done });
    window = window.filter((w) => w.at > now - PACE_WINDOW_MS);
    const sumWant = window.reduce((a, w) => a + w.want, 0);
    const sumDone = window.reduce((a, w) => a + w.done, 0);
    const ratio = sumWant > 0 ? sumDone / sumWant : 1;
    if (ratio < BUSY_RATIO) busySince ??= now;
    else busySince = null;
    return {
      speed,
      ratio,
      busy: busySince !== null && now - busySince >= PACE_WINDOW_MS,
    };
  };

  const send = (s: SimSnapshot, now: number) => {
    post({ v: 4, type: 'snapshot', snapshot: { ...s, pace } });
    lastPost = now;
    posted = new Map(Object.entries(s.parts).map(([id, p]) => [id, p.heat ?? 0]));
  };

  const tick = () => {
    const now = timers.now();
    const want = Math.min(Math.max(0, (now - last) / 1000), MAX_STEP) * speed;
    last = now;
    let s: SimSnapshot;
    let done = 0;
    if (!engine.transient) {
      // The DC path: one call, as before (Phase 4 design §8).
      s = engine.advance(want);
      done = want;
    } else {
      while (want - done > 1e-12) {
        if (done > 0 && timers.now() - now >= BUDGET_MS) break;
        const c = Math.min(CHUNK, want - done);
        engine.run(c);
        done += c;
      }
      s = engine.solve();
    }
    pace = measure(now, want, done);
    const live = engine.transient || s.scope !== undefined;
    if (live || (s.events?.length ?? 0) > 0 || heatMoved(s) || now - lastPost >= POST_EVERY_MS)
      send(s, now);
  };

  const sync = () => {
    const want = powered && !paused;
    if (want && handle === null) {
      last = timers.now();
      lastPost = last;
      window = [];
      busySince = null;
      handle = timers.setInterval(tick, TICK_MS);
    } else if (!want && handle !== null) {
      timers.clearInterval(handle);
      handle = null;
    }
  };

  return {
    start() {
      powered = true;
      sync();
    },
    stop() {
      powered = false;
      sync();
    },
    setPaused(on) {
      if (on === paused) return;
      paused = on;
      // Resuming restarts the integration gently (ADR-016).
      if (!on) engine.discontinuity();
      sync();
    },
    setSpeed(next) {
      speed = next;
      pace = { ...pace, speed };
    },
    step(seconds) {
      return { ...engine.advance(seconds), pace };
    },
    get running() {
      return handle !== null;
    },
    get paused() {
      return paused;
    },
    get speed() {
      return speed;
    },
    get pace() {
      return pace;
    },
  };
}
