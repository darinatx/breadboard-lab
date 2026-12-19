import { describe, expect, it } from 'vitest';
import { createScope, SCOPE_COLUMNS, type ScopeConfig } from './scope.ts';

const config = (over: Partial<ScopeConfig> = {}): ScopeConfig => ({
  channels: [
    { probe: 'a1', on: true },
    { probe: null, on: true },
  ],
  ground: null,
  timePerDiv: 0.005,
  trigger: { mode: 'off', source: 0, edge: 'rise', level: 1 },
  armed: 0,
  ...over,
});

/** A square wave toggled every `half` seconds between 0 and `high`, pushed as DC edges. */
function square(scope: ReturnType<typeof createScope>, half: number, high: number, until: number) {
  let t = 0;
  let on = false;
  while (t <= until + 1e-12) {
    scope.push(t, [on ? high : 0, null]);
    on = !on;
    t += half;
  }
}

describe('oscilloscope core (Phase 7a design §5.6; ADR-017)', () => {
  it('REQ-INS-021: an empty scope gives a frame with no data; an absent or off channel is null', () => {
    const s = createScope();
    s.configure(config());
    const f = s.frame();
    expect(f.columns).toBe(SCOPE_COLUMNS);
    expect(f.channels[1]).toBeNull();
    expect(f.channels[0]?.min.every((x) => Number.isNaN(x))).toBe(true);
    expect(f.groundPlaced).toBe(false);
    s.configure(
      config({
        channels: [
          { probe: 'a1', on: false },
          { probe: 'a2', on: true },
        ],
        ground: 'j5',
      }),
    );
    expect(s.frame().channels[0]).toBeNull();
    expect(s.frame().groundPlaced).toBe(true);
  });

  it('REQ-INS-021: samples hold until the next one, so a DC step lands in its exact column', () => {
    const s = createScope();
    s.configure(config({ timePerDiv: 0.001 })); // 10 ms screen, 20 µs columns
    s.push(0, [0, null]);
    s.push(0.004, [5, null]);
    s.push(0.01, [5, null]);
    const f = s.frame();
    const ch = f.channels[0];
    if (!ch) throw new Error('channel');
    expect(f.t0).toBeCloseTo(0, 12);
    const col = (t: number) => Math.floor(t / 2e-5);
    expect(ch.max[col(0.0039)]).toBe(0);
    expect(ch.min[col(0.0041)]).toBe(5);
    expect(ch.readouts.max).toBe(5);
    expect(ch.readouts.min).toBe(0);
    expect(ch.readouts.pkpk).toBe(5);
    // 4 ms at 0 and 6 ms at 5 V.
    expect(ch.readouts.avg).toBeCloseTo(3, 9);
  });

  it('REQ-INS-021: with no trigger the screen scrolls, showing the latest 10 divisions', () => {
    const s = createScope();
    s.configure(config({ timePerDiv: 0.001 }));
    for (let k = 0; k <= 300; k++) s.push(k * 1e-4, [k * 1e-4, null]);
    const f = s.frame();
    expect(f.trigger).toBe('none');
    expect(f.t0).toBeCloseTo(0.02, 9);
    const ch = f.channels[0];
    expect(ch?.readouts.max).toBeCloseTo(0.0299, 9);
  });

  it('REQ-INS-023: toggling every 5 ms reads 100 Hz ± 1% and a 10.00 ms period', () => {
    const s = createScope();
    s.configure(config({ timePerDiv: 0.005 }));
    square(s, 0.005, 9, 0.2);
    const r = s.frame().channels[0]?.readouts;
    expect(r?.freq).not.toBeNull();
    expect(Math.abs((r?.freq ?? 0) / 100 - 1)).toBeLessThan(0.01);
    expect((r?.period ?? 0).toFixed(5)).toBe('0.01000');
  });

  it('REQ-INS-023: a toggle on the stepped path (a sample every 10 µs) still reads 100 Hz ± 1%', () => {
    const s = createScope();
    s.configure(config({ timePerDiv: 0.005 }));
    for (let k = 0; k <= 20000; k++) {
      const t = k * 1e-5;
      s.push(t, [Math.floor(t / 0.005 + 1e-9) % 2 === 1 ? 9 : 0, null]);
    }
    const r = s.frame().channels[0]?.readouts;
    expect(Math.abs((r?.freq ?? 0) / 100 - 1)).toBeLessThan(0.01);
  });

  it('REQ-INS-023: a non-repeating signal has no frequency', () => {
    const s = createScope();
    s.configure(config({ timePerDiv: 0.01 }));
    for (let k = 0; k <= 1000; k++)
      s.push(k * 1e-4, [9 * (1 - Math.exp((-k * 1e-4) / 0.02)), null]);
    const r = s.frame().channels[0]?.readouts;
    expect(r?.freq).toBeNull();
    expect(r?.period).toBeNull();
  });

  it('REQ-INS-022: Auto aligns a rising edge one division from the left, and free-runs without one', () => {
    const s = createScope();
    s.configure(
      config({ timePerDiv: 0.002, trigger: { mode: 'auto', source: 0, edge: 'rise', level: 4 } }),
    );
    square(s, 0.005, 9, 0.1);
    const f = s.frame();
    expect(f.trigger).toBe('triggered');
    const ch = f.channels[0];
    if (!ch) throw new Error('channel');
    // One division = 50 columns: low just before, high just after.
    expect(ch.max[48]).toBe(0);
    expect(ch.min[51]).toBe(9);
    const flat = createScope();
    flat.configure(
      config({ timePerDiv: 0.002, trigger: { mode: 'auto', source: 0, edge: 'rise', level: 4 } }),
    );
    for (let k = 0; k <= 100; k++) flat.push(k * 1e-3, [1, null]);
    expect(flat.frame().trigger).toBe('waiting');
    expect(flat.frame().t0).toBeCloseTo(0.08, 9);
  });

  it('REQ-INS-022: a falling edge triggers on the way down', () => {
    const s = createScope();
    s.configure(
      config({ timePerDiv: 0.002, trigger: { mode: 'auto', source: 0, edge: 'fall', level: 4 } }),
    );
    square(s, 0.005, 9, 0.1);
    const ch = s.frame().channels[0];
    expect(ch?.min[48]).toBe(9);
    expect(ch?.max[51]).toBe(0);
  });

  it('REQ-INS-022: Single waits, captures the first edge and holds it until re-armed', () => {
    const s = createScope();
    const cfg = config({
      timePerDiv: 0.01,
      trigger: { mode: 'single', source: 0, edge: 'rise', level: 1 },
    });
    s.configure(cfg);
    for (let k = 0; k <= 50; k++) s.push(k * 1e-3, [0, null]);
    expect(s.frame().trigger).toBe('waiting');
    // A charging curve starts at 0.05 s; it crosses 1 V a little later.
    const v = (t: number) => (t < 0.05 ? 0 : 9 * (1 - Math.exp(-(t - 0.05) / 0.02)));
    for (let k = 51; k <= 200; k++) s.push(k * 1e-3, [v(k * 1e-3), null]);
    const held = s.frame();
    expect(held.trigger).toBe('held');
    const tCross = 0.05 - 0.02 * Math.log(1 - 1 / 9);
    expect(held.t0).toBeGreaterThan(tCross - 0.01 - 0.0011);
    expect(held.t0).toBeLessThan(tCross - 0.01 + 0.0011);
    // More signal later doesn't change the held screen.
    for (let k = 201; k <= 400; k++) s.push(k * 1e-3, [0, null]);
    expect(s.frame().t0).toBe(held.t0);
    expect(s.frame().channels[0]?.readouts.max).toBe(held.channels[0]?.readouts.max);
    s.configure({ ...cfg, armed: 1 });
    expect(s.frame().trigger).toBe('waiting');
  });

  it('REQ-INS-022: every frame owns its arrays, a held capture included, so a snapshot can hand them over (ADR-017)', () => {
    const s = createScope();
    const cfg = config({
      channels: [
        { probe: 'a1', on: true },
        { probe: 'a2', on: true },
      ],
      timePerDiv: 0.001,
      trigger: { mode: 'single', source: 0, edge: 'rise', level: 1 },
    });
    const capture = (from: number) => {
      for (let k = 0; k < 10; k++) s.push(from + k * 1e-3, [0, 2]);
      for (let k = 10; k <= 30; k++) s.push(from + k * 1e-3, [5, 2]);
    };
    const arrays = (f: ReturnType<typeof s.frame>) =>
      f.channels.flatMap((c) => (c ? [c.min, c.max] : []));
    for (const armed of [0, 1]) {
      s.configure({ ...cfg, armed });
      capture(armed * 0.1);
      const a = s.frame();
      expect(a.trigger).toBe('held');
      const want = arrays(a).map((x) => Array.from(x));
      // The worker transfers a frame's buffers, which empties them on its side; the next
      // snapshot must still get the whole held screen in buffers of its own.
      for (const x of arrays(a)) x.fill(-1);
      const b = s.frame();
      expect(b.trigger).toBe('held');
      expect(b.t0).toBe(a.t0);
      expect(arrays(b).map((x) => Array.from(x))).toEqual(want);
      const buffers = new Set([...arrays(a), ...arrays(b)].map((x) => x.buffer));
      expect(buffers.size).toBe(8);
      b.channels[0]!.readouts.max = -1;
      expect(s.frame().channels[0]?.readouts.max).toBe(5);
    }
  });

  it('REQ-INS-021: changing time/div clears the frame; moving one probe clears only that channel', () => {
    const s = createScope();
    const cfg = config({
      channels: [
        { probe: 'a1', on: true },
        { probe: 'a2', on: true },
      ],
    });
    s.configure(cfg);
    for (let k = 0; k <= 100; k++) s.push(k * 1e-3, [1, 2]);
    s.configure({
      ...cfg,
      channels: [
        { probe: 'a1', on: true },
        { probe: 'a9', on: true },
      ],
    });
    let f = s.frame();
    expect(f.channels[0]?.readouts.max).toBe(1);
    expect(Number.isNaN(f.channels[1]?.readouts.max ?? 0)).toBe(true);
    s.configure({ ...cfg, timePerDiv: 0.01 });
    f = s.frame();
    expect(Number.isNaN(f.channels[0]?.readouts.max ?? 0)).toBe(true);
  });

  it('REQ-INS-021: a long hold fills only the columns on screen (no work for hours of sim time)', () => {
    const s = createScope();
    s.configure(config({ timePerDiv: 1e-4 }));
    s.push(0, [3, null]);
    const t0 = performance.now();
    s.push(3600, [3, null]);
    expect(performance.now() - t0).toBeLessThan(50);
    expect(s.frame().channels[0]?.readouts.avg).toBeCloseTo(3, 9);
  });
});
