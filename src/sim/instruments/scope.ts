/**
 * The oscilloscope core (Phase 7a design §5.6; ADR-017; REQ-INS-021…023). Pure: the engine
 * pushes probe voltages after every solve, each held until the next push (piecewise constant),
 * and asks for a frame of 500 min/max columns with trigger state and readouts.
 */

export interface ScopeChannel {
  /** Hole the probe is in; null: not placed. */
  probe: string | null;
  on: boolean;
}

export interface ScopeTrigger {
  mode: 'off' | 'auto' | 'single';
  source: 0 | 1;
  edge: 'rise' | 'fall';
  level: number;
}

export interface ScopeConfig {
  channels: readonly [ScopeChannel, ScopeChannel];
  /** Hole of the shared ground clip; null: channels read against the 0 V reference. */
  ground: string | null;
  /** Seconds per division, 1-2-5 from 100 µs to 10 s. */
  timePerDiv: number;
  trigger: ScopeTrigger;
  /** Bumped by Re-arm (Single). */
  armed: number;
}

export interface ScopeReadouts {
  /** NaN when the screen has no data yet. */
  max: number;
  min: number;
  pkpk: number;
  avg: number;
  /** Null when the signal doesn't repeat (REQ-INS-023). */
  freq: number | null;
  period: number | null;
}

export interface ChannelFrame {
  /** Per column; NaN where there is no data yet. */
  min: Float32Array;
  max: Float32Array;
  readouts: ScopeReadouts;
}

export interface ScopeFrame {
  /** Sim time at the left edge, s. */
  t0: number;
  timePerDiv: number;
  columns: number;
  /** Null: channel off or no probe. */
  channels: readonly [ChannelFrame | null, ChannelFrame | null];
  trigger: 'none' | 'waiting' | 'triggered' | 'held';
  groundPlaced: boolean;
}

export const SCOPE_COLUMNS = 500;
const DIVISIONS = 10;
/** Columns kept: two screens (design §5.6). */
const RING = 2 * SCOPE_COLUMNS;
/** Change points kept for frequency; older ones fall back to the columns. */
const RAW_CAP = 50_000;
/** Trigger hysteresis: 2% of the range seen, at least 1 mV. */
const TRIGGER_HYSTERESIS = 0.02;
/** Frequency: mid-level crossings with 10% of pk-pk hysteresis, ≥ 3 crossings, pk-pk > 20 mV. */
const FREQ_HYSTERESIS = 0.1;
const FREQ_MIN_PKPK = 0.02;
const FREQ_MIN_CROSSINGS = 3;

type Volts = readonly [number | null, number | null];

export interface Scope {
  configure(cfg: ScopeConfig | null): void;
  /** Voltages from time `t` until the next push; null for an absent or off channel. */
  push(t: number, volts: Volts): void;
  /**
   * A new frame on every call, a held capture included: its arrays belong to the caller,
   * which may transfer them (the worker does, ADR-017).
   */
  frame(): ScopeFrame;
  readonly config: ScopeConfig | null;
}

interface Column {
  index: Float64Array;
  min: Float64Array[];
  max: Float64Array[];
  sum: Float64Array[];
  dur: Float64Array[];
}

const sameTrigger = (a: ScopeTrigger, b: ScopeTrigger) =>
  a.mode === b.mode && a.source === b.source && a.edge === b.edge && a.level === b.level;

const copyChannel = (c: ChannelFrame | null): ChannelFrame | null =>
  c && { min: c.min.slice(), max: c.max.slice(), readouts: { ...c.readouts } };

/** The same frame in arrays of its own. */
const copyFrame = (f: ScopeFrame): ScopeFrame => ({
  ...f,
  channels: [copyChannel(f.channels[0]), copyChannel(f.channels[1])],
});

export function createScope(): Scope {
  let cfg: ScopeConfig | null = null;
  let w = 1; // column width, s
  const cols: Column = {
    index: new Float64Array(RING).fill(-1),
    min: [new Float64Array(RING), new Float64Array(RING)],
    max: [new Float64Array(RING), new Float64Array(RING)],
    sum: [new Float64Array(RING), new Float64Array(RING)],
    dur: [new Float64Array(RING), new Float64Array(RING)],
  };
  let lastT: number | null = null;
  let lastV: [number | null, number | null] = [null, null];
  // Change points: time and both channels (NaN for none).
  const raw = {
    t: new Float64Array(RAW_CAP),
    v: [new Float64Array(RAW_CAP), new Float64Array(RAW_CAP)],
    start: 0,
    n: 0,
    dropped: false,
  };
  // Trigger tracking.
  let seenMin = Infinity;
  let seenMax = -Infinity;
  let primed = false;
  let triggers: number[] = [];
  let single: number | null = null;
  let held: ScopeFrame | null = null;

  const clearChannel = (ch: 0 | 1) => {
    for (let s = 0; s < RING; s++) {
      (cols.min[ch] as Float64Array)[s] = Infinity;
      (cols.max[ch] as Float64Array)[s] = -Infinity;
      (cols.sum[ch] as Float64Array)[s] = 0;
      (cols.dur[ch] as Float64Array)[s] = 0;
    }
    for (let k = 0; k < raw.n; k++) (raw.v[ch] as Float64Array)[(raw.start + k) % RAW_CAP] = NaN;
    lastV[ch] = null;
  };

  const clearAll = () => {
    cols.index.fill(-1);
    clearChannel(0);
    clearChannel(1);
    lastT = null;
    lastV = [null, null];
    raw.start = 0;
    raw.n = 0;
    raw.dropped = false;
    seenMin = Infinity;
    seenMax = -Infinity;
    primed = false;
    triggers = [];
    single = null;
    held = null;
  };

  const slotFor = (c: number): number => {
    const s = ((c % RING) + RING) % RING;
    if (cols.index[s] !== c) {
      cols.index[s] = c;
      for (const ch of [0, 1] as const) {
        (cols.min[ch] as Float64Array)[s] = Infinity;
        (cols.max[ch] as Float64Array)[s] = -Infinity;
        (cols.sum[ch] as Float64Array)[s] = 0;
        (cols.dur[ch] as Float64Array)[s] = 0;
      }
    }
    return s;
  };

  /** Holds `vals` over [t1, t2) in the columns (only the last RING columns matter). */
  const fill = (t1: number, t2: number, vals: Volts) => {
    if (!(t2 > t1)) return;
    const cEnd = Math.floor(t2 / w - 1e-9);
    const cStart = Math.max(Math.floor(t1 / w + 1e-9), cEnd - RING + 1);
    for (let c = cStart; c <= cEnd; c++) {
      const a = Math.max(t1, c * w);
      const b = Math.min(t2, (c + 1) * w);
      if (!(b > a)) continue;
      const s = slotFor(c);
      for (const ch of [0, 1] as const) {
        const v = vals[ch];
        if (v === null) continue;
        const mn = cols.min[ch] as Float64Array;
        const mx = cols.max[ch] as Float64Array;
        mn[s] = Math.min(mn[s] as number, v);
        mx[s] = Math.max(mx[s] as number, v);
        (cols.sum[ch] as Float64Array)[s] =
          ((cols.sum[ch] as Float64Array)[s] as number) + v * (b - a);
        (cols.dur[ch] as Float64Array)[s] = ((cols.dur[ch] as Float64Array)[s] as number) + (b - a);
      }
    }
  };

  const record = (t: number, vals: Volts) => {
    if (raw.n > 0) {
      const last = (raw.start + raw.n - 1) % RAW_CAP;
      const same = (ch: 0 | 1) => {
        const prev = (raw.v[ch] as Float64Array)[last] as number;
        const v = vals[ch];
        return v === null ? Number.isNaN(prev) : prev === v;
      };
      if (same(0) && same(1)) return;
    }
    if (raw.n === RAW_CAP) {
      raw.start = (raw.start + 1) % RAW_CAP;
      raw.n--;
      raw.dropped = true;
    }
    const k = (raw.start + raw.n) % RAW_CAP;
    raw.t[k] = t;
    (raw.v[0] as Float64Array)[k] = vals[0] ?? NaN;
    (raw.v[1] as Float64Array)[k] = vals[1] ?? NaN;
    raw.n++;
  };

  const watchTrigger = (t: number, vals: Volts) => {
    if (!cfg || cfg.trigger.mode === 'off') return;
    const v = vals[cfg.trigger.source];
    if (v === null) return;
    seenMin = Math.min(seenMin, v);
    seenMax = Math.max(seenMax, v);
    const hys = Math.max(1e-3, TRIGGER_HYSTERESIS * (seenMax - seenMin));
    const { level, edge } = cfg.trigger;
    const rise = edge === 'rise';
    if (rise ? v <= level - hys : v >= level + hys) primed = true;
    else if (primed && (rise ? v >= level : v <= level)) {
      primed = false;
      triggers.push(t);
      if (cfg.trigger.mode === 'single' && single === null) single = t;
      const keep = t - 4 * DIVISIONS * cfg.timePerDiv;
      if (triggers.length > 64 || (triggers[0] ?? t) < keep)
        triggers = triggers.filter((x) => x >= keep).slice(-64);
    }
  };

  /** Rising mid-level crossings in [t0, t1) from (t, v) samples held until the next. */
  const crossings = (
    samples: Iterable<[number, number]>,
    mid: number,
    hys: number,
    t0: number,
    t1: number,
  ) => {
    const out: number[] = [];
    let low: boolean | null = null;
    for (const [t, v] of samples) {
      if (Number.isNaN(v) || t >= t1) {
        if (t >= t1) break;
        continue;
      }
      if (v <= mid - hys) low = true;
      else if (v >= mid + hys) {
        if (low === true && t >= t0) out.push(t);
        low = false;
      }
    }
    return out;
  };

  function* rawSamples(ch: 0 | 1): Generator<[number, number]> {
    for (let k = 0; k < raw.n; k++) {
      const i = (raw.start + k) % RAW_CAP;
      yield [raw.t[i] as number, (raw.v[ch] as Float64Array)[i] as number];
    }
  }

  function channelFrame(ch: 0 | 1, c0: number, cEnd: number): ChannelFrame {
    const min = new Float32Array(SCOPE_COLUMNS).fill(NaN);
    const max = new Float32Array(SCOPE_COLUMNS).fill(NaN);
    let lo = Infinity;
    let hi = -Infinity;
    let sum = 0;
    let dur = 0;
    const colSamples: [number, number][] = [];
    for (let i = 0; i < SCOPE_COLUMNS; i++) {
      const c = c0 + i;
      if (c > cEnd) break;
      const s = ((c % RING) + RING) % RING;
      const d = (cols.dur[ch] as Float64Array)[s] as number;
      if (cols.index[s] !== c || !(d > 0)) continue;
      const mn = (cols.min[ch] as Float64Array)[s] as number;
      const mx = (cols.max[ch] as Float64Array)[s] as number;
      min[i] = mn;
      max[i] = mx;
      lo = Math.min(lo, mn);
      hi = Math.max(hi, mx);
      const sc = (cols.sum[ch] as Float64Array)[s] as number;
      sum += sc;
      dur += d;
      colSamples.push([c * w, sc / d]);
    }
    const has = dur > 0;
    const pkpk = has ? hi - lo : NaN;
    let freq: number | null = null;
    let period: number | null = null;
    if (has && pkpk > FREQ_MIN_PKPK) {
      const mid = (hi + lo) / 2;
      const hys = (FREQ_HYSTERESIS * pkpk) / 2;
      const t0 = c0 * w;
      const t1 = (c0 + SCOPE_COLUMNS) * w;
      // Exact change points when they reach back past the screen, else the columns.
      const rawCovers = raw.n > 0 && (!raw.dropped || (raw.t[raw.start] as number) <= t0);
      const xs = crossings(rawCovers ? rawSamples(ch) : colSamples, mid, hys, t0, t1);
      if (xs.length >= FREQ_MIN_CROSSINGS) {
        period = ((xs.at(-1) as number) - (xs[0] as number)) / (xs.length - 1);
        freq = period > 0 ? 1 / period : null;
        if (freq === null) period = null;
      }
    }
    return {
      min,
      max,
      readouts: {
        max: has ? hi : NaN,
        min: has ? lo : NaN,
        pkpk,
        avg: has ? sum / dur : NaN,
        freq,
        period,
      },
    };
  }

  function build(c0: number, cEnd: number, trigger: ScopeFrame['trigger']): ScopeFrame {
    const on = (ch: 0 | 1) => {
      const c = cfg?.channels[ch];
      return !!c && c.on && c.probe !== null;
    };
    return {
      t0: c0 * w,
      timePerDiv: cfg?.timePerDiv ?? 0,
      columns: SCOPE_COLUMNS,
      channels: [
        on(0) ? channelFrame(0, c0, cEnd) : null,
        on(1) ? channelFrame(1, c0, cEnd) : null,
      ],
      trigger,
      groundPlaced: cfg?.ground != null,
    };
  }

  return {
    get config() {
      return cfg;
    },

    configure(next) {
      const prev = cfg;
      cfg = next;
      if (!next) {
        clearAll();
        return;
      }
      w = (next.timePerDiv * DIVISIONS) / SCOPE_COLUMNS;
      if (
        !prev ||
        prev.timePerDiv !== next.timePerDiv ||
        !sameTrigger(prev.trigger, next.trigger) ||
        prev.armed !== next.armed ||
        prev.ground !== next.ground
      ) {
        clearAll();
        return;
      }
      // A moved, removed or switched-off probe starts that channel empty; the time axis stays.
      for (const ch of [0, 1] as const) {
        const a = prev.channels[ch];
        const b = next.channels[ch];
        if (a.probe !== b.probe || a.on !== b.on) clearChannel(ch);
      }
      held = null;
    },

    push(t, volts) {
      if (!cfg) return;
      if (lastT !== null && t > lastT) fill(lastT, t, lastV);
      if (lastT === null || t >= lastT) {
        lastT = t;
        lastV = [volts[0], volts[1]];
        record(t, volts);
        watchTrigger(t, volts);
      }
    },

    frame() {
      // The held screen stays here and goes out as a copy each time: a transfer empties the
      // arrays it was given, and the ring may since have moved on.
      if (held) return copyFrame(held);
      const div = cfg?.timePerDiv ?? 0;
      if (!cfg || lastT === null)
        return build(0, -1, cfg && cfg.trigger.mode !== 'off' ? 'waiting' : 'none');
      const now = lastT;
      const nowCol = Math.floor(now / w - 1e-9);
      const live = (status: ScopeFrame['trigger']) =>
        build(nowCol - SCOPE_COLUMNS + 1, nowCol, status);
      const mode = cfg.trigger.mode;
      if (mode === 'off') return live('none');
      const screen = DIVISIONS * div;
      if (mode === 'single') {
        if (single === null) return live('waiting');
        const c0 = Math.floor((single - div) / w + 1e-9);
        if (now >= single - div + screen - 1e-12) {
          held = build(c0, c0 + SCOPE_COLUMNS - 1, 'held');
          return copyFrame(held);
        }
        return build(c0, nowCol, 'triggered');
      }
      // Auto: the latest edge with a full screen after it, within the last two screens.
      for (let k = triggers.length - 1; k >= 0; k--) {
        const tt = triggers[k] as number;
        if (tt < now - 2 * screen) break;
        if (tt - div + screen <= now + 1e-12) {
          const c0 = Math.floor((tt - div) / w + 1e-9);
          return build(c0, c0 + SCOPE_COLUMNS - 1, 'triggered');
        }
      }
      return live('waiting');
    },
  };
}
