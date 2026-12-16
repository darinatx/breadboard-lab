/** Stars for a finished attempt (product D3; design §5.5; REQ-LES-015). Pure. */

export interface Attempt {
  /** A part failed, or would have with damage off (REQ-LES-017). */
  damaged: boolean;
  /** Hint 3 was shown. */
  tier3: boolean;
}

export type Stars = 1 | 2 | 3;

export function stars(a: Attempt): Stars {
  if (a.damaged) return 1;
  return a.tier3 ? 2 : 3;
}

/** What would have earned the missing stars, for the completion screen. */
export function missingStars(a: Attempt): string[] {
  const out: string[] = [];
  if (a.damaged) out.push('Finish without damaging a part for the second star.');
  if (a.tier3 || a.damaged) out.push('Finish without the third hint for the third star.');
  return out;
}
