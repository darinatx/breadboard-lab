/** The shipped lessons (`content/lessons/`), bundled by Vite (Phase 5 design §2). */

export interface LessonContent {
  /** Lesson JSON by path, ending in `<id>.json`. */
  files: Record<string, unknown>;
  index: unknown;
}

const modules = import.meta.glob<unknown>('../../content/lessons/*.json', {
  eager: true,
  import: 'default',
});

export function lessonContent(): LessonContent {
  const files: Record<string, unknown> = {};
  let index: unknown = null;
  for (const [path, json] of Object.entries(modules)) {
    if (path.endsWith('/index.json')) index = json;
    else files[path] = json;
  }
  return { files, index };
}
