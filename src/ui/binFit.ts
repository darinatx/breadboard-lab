/**
 * Bin row fit (guidelines: Bin row; Phase 7a design §2 parts bin). A row whose last item would
 * end less than `--space-3` inside the panel is tight: level 1 drops its name one text step,
 * level 2 also drops its value text one step, and level 3 (a font wider than those steps allow,
 * such as DejaVu Sans) takes two lines at full size, the value under the name. Never smaller.
 * Pure.
 */
export type BinFitLevel = 0 | 1 | 2 | 3;

export const BIN_FIT_LEVELS: readonly BinFitLevel[] = [0, 1, 2, 3];

/** Layout rounding (px): a row that fits ends exactly at its content edge. */
export const BIN_FIT_EPS = 0.05;

/**
 * The first level at which the row fits, given how far its last item runs past the row's
 * content box at a level (px; ≤ 0 fits). Always tried from level 0, so the answer depends only
 * on the row's content and width, never on the level it shows now (no flip-flop).
 */
export function binFitLevel(overflowAt: (level: BinFitLevel) => number): BinFitLevel {
  for (const level of BIN_FIT_LEVELS) if (overflowAt(level) <= BIN_FIT_EPS) return level;
  return 3;
}
