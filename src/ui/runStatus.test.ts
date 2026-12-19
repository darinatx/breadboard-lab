import { describe, expect, it } from 'vitest';
import {
  SPEEDS,
  STEP_SIZES,
  runStatusText,
  speedText,
  stepSizeText,
  timeMenuHolds,
  headerExtras,
  instrumentsCard,
} from './runStatus.ts';

const base = { running: true, paused: false, speed: 1, pace: null, simTime: 0 };

describe('run status wording (Phase 7a design §2, §2.1)', () => {
  it('REQ-INS-020: the speeds, smallest first, and how each is written', () => {
    expect(SPEEDS).toEqual([0.01, 0.1, 0.25, 1, 2, 5, 10]);
    expect(SPEEDS.map(speedText)).toEqual(['0.01×', '0.1×', '0.25×', '1×', '2×', '5×', '10×']);
    // An achieved ratio keeps two significant figures.
    expect(speedText(0.4321)).toBe('0.43×');
    expect(speedText(0.4)).toBe('0.4×');
    expect(speedText(3.66)).toBe('3.7×');
  });

  it('REQ-INS-019: the step sizes are 1, 10 and 100 ms', () => {
    expect(STEP_SIZES).toEqual([0.001, 0.01, 0.1]);
    expect(STEP_SIZES.map(stepSizeText)).toEqual(['1 ms', '10 ms', '100 ms']);
  });

  it('REQ-SIM-023, REQ-INS-020: running at 1× says Running; another speed says it', () => {
    expect(runStatusText({ ...base, running: false })).toBeNull();
    expect(runStatusText(base)).toBe('Running');
    expect(runStatusText({ ...base, speed: 0.1 })).toBe('Running at 0.1×');
    expect(runStatusText({ ...base, speed: 10 })).toBe('Running at 10×');
    // Keeping up (or not yet measured as busy) shows the chosen speed.
    expect(runStatusText({ ...base, speed: 2, pace: { speed: 2, ratio: 0.97, busy: false } })).toBe(
      'Running at 2×',
    );
  });

  it('REQ-SIM-023: when the engine cannot keep up, the actual ratio shows with "too busy"', () => {
    expect(runStatusText({ ...base, pace: { speed: 1, ratio: 0.4, busy: true } })).toBe(
      'Running at 0.4× (too busy)',
    );
    expect(
      runStatusText({ ...base, speed: 10, pace: { speed: 10, ratio: 0.25, busy: true } }),
    ).toBe('Running at 2.5× (too busy)');
    // A pace measured at an older speed is not about the speed now chosen.
    expect(
      runStatusText({ ...base, speed: 0.1, pace: { speed: 10, ratio: 0.25, busy: true } }),
    ).toBe('Running at 0.1×');
  });

  it('REQ-INS-019: paused shows the sim time to the millisecond', () => {
    expect(runStatusText({ ...base, paused: true, simTime: 1.2341 })).toBe('Paused at 1.234 s');
    expect(
      runStatusText({
        ...base,
        paused: true,
        simTime: 0,
        speed: 0.1,
        pace: { speed: 1, ratio: 0.2, busy: true },
      }),
    ).toBe('Paused at 0.000 s');
  });

  it('REQ-INS-019, REQ-INS-020, REQ-UI-010: the Time menu takes Step below 1030 px, Reset below 980 px, Pause below 930 px, all three on phones', () => {
    const none = { pause: false, step: false, reset: false, repair: false };
    expect(timeMenuHolds(1960, false)).toEqual(none);
    expect(timeMenuHolds(1030, false)).toEqual(none);
    expect(timeMenuHolds(1029, false)).toEqual({ ...none, step: true });
    expect(timeMenuHolds(980, false)).toEqual({ ...none, step: true });
    expect(timeMenuHolds(979, false)).toEqual({ ...none, step: true, reset: true });
    expect(timeMenuHolds(930, false)).toEqual({ ...none, step: true, reset: true });
    expect(timeMenuHolds(929, false)).toEqual({ ...none, pause: true, step: true, reset: true });
    expect(timeMenuHolds(600, false)).toEqual({ ...none, pause: true, step: true, reset: true });
    expect(timeMenuHolds(1960, true)).toEqual({ ...none, pause: true, step: true, reset: true });
  });

  it("REQ-UI-010, REQ-SBX-003: below 760 px a lesson's Repair all joins the Time menu", () => {
    expect(timeMenuHolds(760, false, true).repair).toBe(false);
    expect(timeMenuHolds(759, false, true).repair).toBe(true);
    // The Sandbox's Repair all is in its Circuit menu there.
    expect(timeMenuHolds(759, false, false).repair).toBe(false);
  });

  it('REQ-SBX-002, REQ-SBX-003, REQ-UI-010: the Sandbox header has Damage, Repair all and Paste from 1310 px', () => {
    const at = (w: number, lesson: boolean) => {
      const { damage, repairAll, paste } = headerExtras(w, lesson);
      return { damage, repairAll, paste };
    };
    expect(at(1310, false)).toEqual({ damage: true, repairAll: true, paste: true });
    expect(at(1309, false)).toEqual({ damage: false, repairAll: false, paste: false });
    // A lesson has no Damage and no Circuit menu: Repair all stays until the Time menu takes it.
    expect(at(1310, true)).toEqual({ damage: false, repairAll: true, paste: true });
    expect(at(1309, true)).toEqual({ damage: false, repairAll: true, paste: false });
    expect(at(759, true)).toEqual({ damage: false, repairAll: false, paste: false });
  });

  it('REQ-INS-021, REQ-UI-011: Scope is in the Sandbox header from 700 px; below it, wide screens use the Instruments card', () => {
    expect(headerExtras(700, false).scope).toBe(true);
    expect(headerExtras(699, false).scope).toBe(false);
    expect(instrumentsCard(699, false, false)).toBe(true);
    expect(instrumentsCard(600, false, false)).toBe(true);
    expect(instrumentsCard(700, false, false)).toBe(false);
    // Phones have the Instruments sheet instead.
    expect(instrumentsCard(599, true, false)).toBe(false);
    // Lessons don't offer the scope yet (Phase 7a2): their Meter stays the meter.
    expect(headerExtras(1960, true).scope).toBe(false);
    expect(instrumentsCard(650, false, true)).toBe(false);
  });
});
