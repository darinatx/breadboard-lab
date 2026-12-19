/**
 * The oscilloscope panel's state (Phase 7a design §2, §5.6; REQ-INS-021…023): open, two
 * channels (probe hole, on, V/div, vertical position), the ground clip, time/div and trigger,
 * and Auto. The probes, ground, time/div and trigger go to the worker as a `ScopeConfig`;
 * V/div and position are display settings and stay here (ADR-017).
 */
import { batch, computed, signal } from '@preact/signals';
import type { HoleKey } from '../board/keys.ts';
import type { ScopeProbe } from '../circuit/layout.ts';
import type { ScopeConfig, ScopeFrame, ScopeTrigger } from '../sim/instruments/scope.ts';

/** Seconds per division, 1-2-5 from 100 µs to 10 s (REQ-INS-021). */
export const TIME_PER_DIV = [
  1e-4, 2e-4, 5e-4, 1e-3, 2e-3, 5e-3, 0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10,
] as const;
/** Volts per division, 1-2-5 from 10 mV to 5 V (REQ-INS-021). */
export const VOLTS_PER_DIV = [0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5] as const;
/** The screen: 10 divisions across, 8 up (guidelines: Scope card). */
export const DIVS_X = 10;
export const DIVS_Y = 8;

export interface ChannelState {
  probe: HoleKey | null;
  on: boolean;
  voltsPerDiv: number;
  /** The voltage at the screen's middle line (vertical position). */
  offset: number;
}

export interface ScopeState {
  open: boolean;
  channels: readonly [ChannelState, ChannelState];
  /** The shared ground clip's hole; null: channels read against 0 V. */
  ground: HoleKey | null;
  timePerDiv: number;
  trigger: ScopeTrigger;
  /** Bumped by Re-arm (Single). */
  armed: number;
}

const channel = (): ChannelState => ({ probe: null, on: true, voltsPerDiv: 2, offset: 6 });

/** 100 ms/div, 2 V/div with 0 V one division above the bottom, trigger off at 1 V. */
export const initialScope = (): ScopeState => ({
  open: false,
  channels: [channel(), channel()],
  ground: null,
  timePerDiv: 0.1,
  trigger: { mode: 'off', source: 0, edge: 'rise', level: 1 },
  armed: 0,
});

/** The next value on a ladder from `v` in direction `dir`, held at the ends. */
export function ladderStep(ladder: readonly number[], v: number, dir: 1 | -1): number {
  let i = ladder.findIndex((x) => x >= v * (1 - 1e-9));
  if (i < 0) i = ladder.length - 1;
  else if (dir < 0 && (ladder[i] as number) > v * (1 + 1e-9)) i -= 1;
  return ladder[Math.max(0, Math.min(ladder.length - 1, i + dir))] as number;
}

/** Rounds to a multiple of `q`, without float dust. */
const roundTo = (v: number, q: number) => Number((Math.round(v / q) * q).toPrecision(12));

/** A pk-pk this close to flat shows from 0 V to the level instead. */
const FLAT_V = 0.02;
const FLAT_FRACTION = 0.05;
/** Auto aims pk-pk at this many divisions and never past MAX (leaving room above and below). */
const AIM_DIVS = 5;
const MAX_DIVS = 7;
/** Auto's time/div for a signal that doesn't repeat (design §5.6). */
const NON_REPEATING = 0.1;

function autoChannel(c: ChannelState, f: ScopeFrame['channels'][number]): ChannelState {
  const r = f?.readouts;
  if (!r || !Number.isFinite(r.max) || !Number.isFinite(r.min)) return c;
  let lo = r.min;
  let hi = r.max;
  if (hi - lo < Math.max(FLAT_V, FLAT_FRACTION * Math.max(Math.abs(hi), Math.abs(lo)))) {
    lo = Math.min(lo, 0);
    hi = Math.max(hi, 0);
  }
  const span = hi - lo;
  let vdiv = c.voltsPerDiv;
  if (span > 0) {
    const fits = VOLTS_PER_DIV.filter((v) => span / v <= MAX_DIVS);
    vdiv = fits.length
      ? fits.reduce((a, b) =>
          Math.abs(span / b - AIM_DIVS) < Math.abs(span / a - AIM_DIVS) ? b : a,
        )
      : (VOLTS_PER_DIV.at(-1) as number);
  }
  return { ...c, voltsPerDiv: vdiv, offset: roundTo((hi + lo) / 2, vdiv / 20) };
}

/**
 * Auto (design §5.6): per channel, V/div so pk-pk spans about 5 divisions (the 1-2-5 step
 * closest to it, at most 7) and the trace centered; time/div so the screen shows 2–5 periods of
 * the trigger source (else the other channel), or 100 ms/div when nothing repeats. The frame
 * covers one screen, so its period is what Auto sees.
 */
export function autoSettings(
  frame: ScopeFrame,
  s: ScopeState,
): Pick<ScopeState, 'channels' | 'timePerDiv'> {
  const src = s.trigger.source;
  const period =
    frame.channels[src]?.readouts.period ?? frame.channels[src === 0 ? 1 : 0]?.readouts.period;
  let timePerDiv = NON_REPEATING;
  if (period && period > 0) {
    // 2–5 periods on 10 divisions: time/div in [0.2, 0.5] periods; aim for about 3.
    const aim = 0.3 * period;
    const inRange = TIME_PER_DIV.filter((t) => t >= 0.2 * period - 1e-15 && t <= 0.5 * period);
    const pool = inRange.length ? inRange : TIME_PER_DIV;
    timePerDiv = pool.reduce((a, b) =>
      Math.abs(Math.log(b / aim)) < Math.abs(Math.log(a / aim)) ? b : a,
    );
  }
  return {
    channels: [
      autoChannel(s.channels[0], frame.channels[0]),
      autoChannel(s.channels[1], frame.channels[1]),
    ],
    timePerDiv,
  };
}

const sameConfig = (a: ScopeConfig, b: ScopeConfig) =>
  a.ground === b.ground &&
  a.timePerDiv === b.timePerDiv &&
  a.armed === b.armed &&
  a.trigger.mode === b.trigger.mode &&
  a.trigger.source === b.trigger.source &&
  a.trigger.edge === b.trigger.edge &&
  a.trigger.level === b.trigger.level &&
  a.channels.every((c, i) => c.probe === b.channels[i]?.probe && c.on === b.channels[i]?.on);

export function createScopeStore() {
  const state = signal<ScopeState>(initialScope());
  let last: ScopeConfig | null = null;
  /**
   * What the worker needs, or null while closed. Same object until a worker setting changes,
   * so display changes don't reconfigure the scope (which would clear its screen).
   */
  const config = computed<ScopeConfig | null>(() => {
    const s = state.value;
    if (!s.open) return (last = null);
    const next: ScopeConfig = {
      channels: [
        { probe: s.channels[0].probe, on: s.channels[0].on },
        { probe: s.channels[1].probe, on: s.channels[1].on },
      ],
      ground: s.ground,
      timePerDiv: s.timePerDiv,
      trigger: { ...s.trigger },
      armed: s.armed,
    };
    if (last && sameConfig(last, next)) return last;
    return (last = next);
  });
  const update = (f: (s: ScopeState) => Partial<ScopeState>) => {
    state.value = { ...state.value, ...f(state.value) };
  };
  const updateChannel = (ch: 0 | 1, f: (c: ChannelState) => Partial<ChannelState>) =>
    update((s) => {
      const chans = [...s.channels] as [ChannelState, ChannelState];
      chans[ch] = { ...chans[ch], ...f(chans[ch]) };
      return { channels: chans };
    });

  return {
    state,
    config,
    open() {
      update(() => ({ open: true }));
    },
    close() {
      update(() => ({ open: false }));
    },
    toggle() {
      update((s) => ({ open: !s.open }));
    },
    /** A probe or the ground clip into a hole, or back to the card (null). */
    setProbe(p: ScopeProbe, hole: HoleKey | null) {
      if (p === 'ground') update(() => ({ ground: hole }));
      else updateChannel(p === 'ch1' ? 0 : 1, () => ({ probe: hole }));
    },
    setOn(ch: 0 | 1, on: boolean) {
      updateChannel(ch, () => ({ on }));
    },
    stepTimePerDiv(dir: 1 | -1) {
      update((s) => ({ timePerDiv: ladderStep(TIME_PER_DIV, s.timePerDiv, dir) }));
    },
    stepVoltsPerDiv(ch: 0 | 1, dir: 1 | -1) {
      updateChannel(ch, (c) => ({ voltsPerDiv: ladderStep(VOLTS_PER_DIV, c.voltsPerDiv, dir) }));
    },
    /** Vertical position: half a division of the channel's V/div per press. */
    stepOffset(ch: 0 | 1, dir: 1 | -1) {
      updateChannel(ch, (c) => ({
        offset: roundTo(c.offset + (dir * c.voltsPerDiv) / 2, c.voltsPerDiv / 20),
      }));
    },
    setTrigger(t: Partial<ScopeTrigger>) {
      update((s) => ({ trigger: { ...s.trigger, ...t } }));
    },
    /** Single: wait for the next edge again (REQ-INS-022). */
    rearm() {
      update((s) => ({ armed: s.armed + 1 }));
    },
    /** Auto (REQ-INS-021): time/div, V/div and position for the frame on screen. */
    autoSet(frame: ScopeFrame | undefined) {
      if (!frame) return;
      batch(() => update((s) => autoSettings(frame, s)));
    },
  };
}

export type ScopeStore = ReturnType<typeof createScopeStore>;
