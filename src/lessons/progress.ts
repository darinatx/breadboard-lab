/**
 * Lesson progress kept on the device (design §3; REQ-LES-016) and unlocking (REQ-LES-009).
 * Pure: the store reads and writes the string.
 */
import type { ChapterIndex } from './schema.ts';
import type { Stars } from './stars.ts';

export const PROGRESS_VERSION = 1;

export interface Progress {
  v: typeof PROGRESS_VERSION;
  lessons: Record<string, { stars: Stars }>;
}

export const emptyProgress = (): Progress => ({ v: PROGRESS_VERSION, lessons: {} });

/** Never throws: corrupt, missing or newer data gives empty progress. */
export function readProgress(raw: string | null): Progress {
  if (!raw) return emptyProgress();
  let v: unknown;
  try {
    v = JSON.parse(raw);
  } catch {
    return emptyProgress();
  }
  if (!v || typeof v !== 'object' || (v as { v?: unknown }).v !== PROGRESS_VERSION)
    return emptyProgress();
  const lessons = (v as { lessons?: unknown }).lessons;
  if (!lessons || typeof lessons !== 'object' || Array.isArray(lessons)) return emptyProgress();
  const out = emptyProgress();
  for (const [id, x] of Object.entries(lessons)) {
    const s = (x as { stars?: unknown } | null)?.stars;
    if (s === 1 || s === 2 || s === 3) out.lessons[id] = { stars: s };
  }
  return out;
}

export const writeProgress = (p: Progress): string => JSON.stringify(p);

/** Keeps the best result (REQ-LES-016). */
export function recordStars(p: Progress, id: string, stars: Stars): Progress {
  const best = Math.max(stars, p.lessons[id]?.stars ?? 0) as Stars;
  return { ...p, lessons: { ...p.lessons, [id]: { stars: best } } };
}

/**
 * Lessons the player may open: in order within a chapter, and a chapter once the previous
 * one is finished; everything with `unlockAll` (REQ-LES-009).
 */
export function unlocked(index: ChapterIndex, p: Progress, unlockAll: boolean): Set<string> {
  const all = index.chapters.flatMap((c) => c.lessons);
  if (unlockAll) return new Set(all);
  const out = new Set<string>();
  const done = (id: string) => id in p.lessons;
  let previousChapterDone = true;
  for (const c of index.chapters) {
    c.lessons.forEach((id, i) => {
      const open = i === 0 ? previousChapterDone : done(c.lessons[i - 1]!);
      if (open || done(id)) out.add(id);
    });
    previousChapterDone = c.lessons.every(done);
  }
  return out;
}
