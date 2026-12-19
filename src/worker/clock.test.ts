import { describe, expect, it } from 'vitest';
import { circuit } from '../circuit/builder.ts';
import { testCatalog } from '../../tests/helpers/testCatalog.ts';
import { createEngine, type Engine } from '../sim/engine.ts';
import type { SimSnapshot } from '../sim/snapshot.ts';
import { createClock, TICK_MS, type Timers } from './clock.ts';
import type { FromWorker } from './protocol.ts';

function fakeTimers() {
  let t = 0;
  let fn: (() => void) | null = null;
  const timers: Timers & {
    advance(ms: number): void;
    stall(ms: number): void;
    spend(ms: number): void;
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
    /** Wall time used inside a tick (no callback). */
    spend(ms) {
      t += ms;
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

  const rc = circuit()
    .part('B1', 'battery-9v', { '+': 'top+:1', '-': 'top-:1' })
    .part('R1', 'resistor-10000', { '1': 'top+:5', '2': 'a10' })
    .part('C1', 'cap-elec-100u', { '+': 'b10', '-': 'top-:10' })
    .build();

  function rcSetup(costPerRunMs = 0) {
    const engine = createEngine(testCatalog);
    engine.load(rc, 1);
    engine.setPowered(true, 1);
    const timers = fakeTimers();
    // A slow device: each engine call costs wall time on the fake clock.
    const slow: Engine = Object.create(engine) as Engine;
    slow.run = (dt: number) => {
      timers.spend(costPerRunMs);
      engine.run(dt);
    };
    const posted: SimSnapshot[] = [];
    const clock = createClock(
      costPerRunMs > 0 ? slow : engine,
      (m: FromWorker) => {
        if (m.type === 'snapshot') posted.push(m.snapshot);
      },
      timers,
    );
    return { engine, timers, posted, clock };
  }

  it.each([
    [1, 2],
    [0.1, 0.2],
    [10, 20],
  ])(
    'REQ-SIM-023, REQ-INS-020: at %s× 2 s of real time advances %s s of sim time ± 5%%',
    (speed, want) => {
      const { timers, posted, clock } = rcSetup();
      clock.setSpeed(speed);
      clock.start();
      timers.advance(2000);
      const t = posted.at(-1)?.simTime ?? 0;
      expect(Math.abs(t / want - 1)).toBeLessThan(0.05);
      expect(posted.at(-1)?.pace).toMatchObject({ speed, busy: false });
      expect(posted.at(-1)?.pace?.ratio).toBeCloseTo(1, 9);
    },
  );

  it('REQ-SIM-023: a transient circuit posts every tick', () => {
    const { timers, posted, clock } = rcSetup();
    clock.start();
    timers.advance(500);
    expect(posted).toHaveLength(10);
  });

  it('REQ-SIM-023: too busy, it runs slower and says so, never jumping sim time forward', () => {
    // Each 5 ms chunk costs 12 ms of wall time: at most 3 chunks fit in the 30 ms budget.
    const { timers, posted, clock } = rcSetup(12);
    clock.start();
    timers.advance(3000);
    const times = posted.map((s) => s.simTime ?? 0);
    for (let k = 1; k < times.length; k++)
      expect((times[k] ?? 0) - (times[k - 1] ?? 0)).toBeLessThanOrEqual(0.015 + 1e-9);
    const last = posted.at(-1);
    // 15 ms done per tick, while the wall clock moved 50 ms plus the 36 ms spent computing.
    expect(last?.pace?.ratio).toBeCloseTo(15 / 86, 2);
    expect(last?.pace?.busy).toBe(true);
    expect(last?.simTime).toBeCloseTo(0.9, 1);
  });

  it('REQ-INS-019: Pause freezes sim time with power on; Step advances exactly; Resume continues', () => {
    const { engine, timers, posted, clock } = rcSetup();
    clock.start();
    timers.advance(500);
    clock.setPaused(true);
    expect(clock.running).toBe(false);
    const t = engine.solve().simTime ?? 0;
    const count = posted.length;
    timers.advance(1000);
    expect(posted).toHaveLength(count);
    expect(engine.solve().simTime).toBe(t);
    // Still powered: the capacitor keeps its charge in an instantaneous solve.
    expect(engine.solve().status).toBe('ok');
    const s = clock.step(0.01);
    expect(s.simTime).toBeCloseTo(t + 0.01, 12);
    clock.setPaused(false);
    timers.advance(500);
    expect(posted.at(-1)?.simTime ?? 0).toBeCloseTo(t + 0.51, 6);
  });

  it('REQ-INS-019: Stop while paused, then Run, stays paused until resumed', () => {
    const { timers, clock } = rcSetup();
    clock.start();
    clock.setPaused(true);
    clock.stop();
    clock.start();
    expect(clock.running).toBe(false);
    clock.setPaused(false);
    expect(clock.running).toBe(true);
    expect(timers.active).toBe(true);
  });
});
