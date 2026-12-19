/** Run group wording: speeds, step sizes and the status pill (Phase 7a design §2, §2.1). Pure. */

/** The speeds the Time menu offers (REQ-INS-020). */
export const SPEEDS = [0.01, 0.1, 0.25, 1, 2, 5, 10] as const;
/** Step sizes for Step, in seconds (REQ-INS-019). */
export const STEP_SIZES = [0.001, 0.01, 0.1] as const;
export type StepSize = (typeof STEP_SIZES)[number];

/** "0.25×", "1×", or an achieved ratio to two significant figures ("0.43×"). */
export const speedText = (x: number): string => `${Number(x.toPrecision(2))}×`;

export const stepSizeText = (s: number): string => `${Math.round(s * 1000)} ms`;

export interface RunState {
  running: boolean;
  paused: boolean;
  /** The chosen speed. */
  speed: number;
  /** The worker's last pace report, if any (REQ-SIM-023). */
  pace: { speed: number; ratio: number; busy: boolean } | null;
  /** Sim time, s. */
  simTime: number;
}

/**
 * The status pill: "Running", "Running at 0.1×", "Running at 0.4× (too busy)" or
 * "Paused at 1.234 s"; null while stopped (REQ-SIM-023, REQ-INS-019, 020).
 */
export function runStatusText(s: RunState): string | null {
  if (!s.running) return null;
  if (s.paused) return `Paused at ${s.simTime.toFixed(3)} s`;
  const pace = s.pace?.speed === s.speed ? s.pace : null;
  if (pace?.busy) return `Running at ${speedText(s.speed * pace.ratio)} (too busy)`;
  return s.speed === 1 ? 'Running' : `Running at ${speedText(s.speed)}`;
}

/** Which Run controls the Time menu holds instead of the toolbar (guidelines §4). */
export interface TimeMenuHolds {
  pause: boolean;
  step: boolean;
  reset: boolean;
  /** A lesson's Repair all (the Sandbox's is in its Circuit menu). */
  repair: boolean;
}

/**
 * The header fits at every width in its fullest state: a damaged part, paused, 0.01× (Phase 7a
 * design §2.1, §8 Q3). The breakpoints below were measured that way, in the Sandbox and in a
 * lesson with every tool, and leave at least 8 px inside the header's padding in DejaVu Sans,
 * the widest common system font and CI's (guidelines §4; 15.75 px at 1310, the least).
 */
/** From here the Sandbox header shows Damage, Repair all and Paste. */
export const HEADER_FULL_MIN = 1310;
const STEP_MIN = 1030;
const RESET_MIN = 980;
const PAUSE_MIN = 930;
const LESSON_REPAIR_MIN = 760;
/** From here the Sandbox header has Scope; below it Meter opens the Instruments card. */
const SCOPE_MIN = 700;

/** The Time menu absorbs Run controls as space shrinks; on phones Pause, Step and Reset. */
export function timeMenuHolds(shellWidth: number, phone: boolean, lesson = false): TimeMenuHolds {
  if (phone) return { pause: true, step: true, reset: true, repair: false };
  return {
    pause: shellWidth < PAUSE_MIN,
    step: shellWidth < STEP_MIN,
    reset: shellWidth < RESET_MIN,
    repair: lesson && shellWidth < LESSON_REPAIR_MIN,
  };
}

/** The rest of the header's Run and Edit groups on wide screens (REQ-SBX-002, 003). */
export function headerExtras(
  shellWidth: number,
  lesson: boolean,
): { damage: boolean; repairAll: boolean; paste: boolean; scope: boolean } {
  const full = shellWidth >= HEADER_FULL_MIN;
  return {
    damage: !lesson && full,
    repairAll: lesson ? !timeMenuHolds(shellWidth, false, true).repair : full,
    paste: full,
    // Lessons don't offer the scope until Phase 7a2.
    scope: !lesson && shellWidth >= SCOPE_MIN,
  };
}

/**
 * Below 700 px a wide Sandbox has no Scope button: Meter opens one Instruments card with a
 * Meter / Scope switch, as phones do (Phase 7a design §2.1; product owner, 2026-12-17).
 */
export function instrumentsCard(shellWidth: number, phone: boolean, lesson: boolean): boolean {
  return !phone && !lesson && shellWidth < SCOPE_MIN;
}
