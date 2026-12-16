import { describe, expect, it } from 'vitest';
import { circuit } from '../circuit/builder.ts';
import { testCatalog } from '../../tests/helpers/testCatalog.ts';
import { createEngine } from '../sim/engine.ts';
import type { SimSnapshot } from '../sim/snapshot.ts';
import { createClock, TICK_MS, type Timers } from './clock.ts';
import type { FromWorker } from './protocol.ts';

function fakeTimers() {
  let t = 0;
  let fn: (() => void) | null = null;
  const timers: Timers & {
    advance(ms: number): void;
    stall(ms: number): void;
    readonly active: boolean;
  } = {
    now: () => t,
    setInterval(f) {
      fn = f;
      return 1;
    },
    clearInterval() {
      fn = null;
    },
    advance(ms) {
      // The callback runs every TICK_MS of real time.
      for (let k = 0; k < ms / TICK_MS; k++) {
        t += TICK_MS;
        fn?.();
      }
    },
    stall(ms) {
      t += ms;
      fn?.();
    },
    get active() {
      return fn !== null;
    },
  };
  return timers;
}

const led = (r: number | null) => {
  const b = circuit().part('B1', 'battery-9v', { '+': 'top+:1', '-': 'top-:1' });
  return r === null
    ? b.part('D1', 'led-red', { anode: 'top+:10', cathode: 'top-:10' }).build()
    : b
        .part('R1', `resistor-${r}`, { '1': 'top+:5', '2': 'a10' })
        .part('D1', 'led-red', { anode: 'b10', cathode: 'b12' })
        .wire('c12', 'top-:10')
        .build();
};

function setup(r: number | null) {
  const engine = createEngine(testCatalog);
  engine.load(led(r), 7);
  const timers = fakeTimers();
  const posted: SimSnapshot[] = [];
  const clock = createClock(
    engine,
    (m: FromWorker) => {
      if (m.type === 'snapshot') posted.push(m.snapshot);
    },
    timers,
  );
  return { engine, timers, posted, clock };
}

describe('worker clock', () => {
  it('REQ-SIM-018: 2 s of real time advances sim time by 2 s; stopping freezes it', () => {
    const { timers, posted, clock } = setup(470);
    clock.start();
    timers.advance(2000);
    const t = posted.at(-1)?.simTime ?? 0;
    expect(Math.abs(t - 2)).toBeLessThanOrEqual(0.1);
    expect(posted.at(-1)?.revision).toBe(7);
    clock.stop();
    expect(timers.active).toBe(false);
    const count = posted.length;
    timers.advance(1000);
    expect(posted).toHaveLength(count);
    clock.start();
    timers.advance(500);
    expect(posted.at(-1)?.simTime ?? 0).toBeCloseTo(t + 0.5, 6);
  });

  it('REQ-SIM-018: snapshots go out at least every 250 ms; a stalled tick advances at most 0.25 s', () => {
    const { timers, posted, clock } = setup(470);
    clock.start();
    timers.advance(1000);
    const times = posted.map((s) => s.simTime ?? 0);
    for (let k = 1; k < times.length; k++)
      expect((times[k] ?? 0) - (times[k - 1] ?? 0)).toBeLessThanOrEqual(0.25 + 1e-9);
    expect(times.at(-1)).toBeCloseTo(1, 6);
    // One late callback after a 2 s stall (a background tab).
    const before = times.at(-1) ?? 0;
    timers.stall(2000);
    expect((posted.at(-1)?.simTime ?? 0) - before).toBeCloseTo(0.25, 6);
  });

  it('REQ-SIM-018, REQ-FAIL-004: a failure is posted on the tick it happens', () => {
    const { timers, posted, clock } = setup(null);
    clock.start();
    timers.advance(TICK_MS);
    expect(posted).toHaveLength(1);
    expect(posted[0]?.events?.map((e) => e.partId)).toEqual(['D1']);
  });
});
