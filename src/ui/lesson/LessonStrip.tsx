/** Phone: the next objective under the header; tap for the lesson sheet (REQ-LES-011). */
import type { AppStore } from '../../store/appStore.ts';
import { nextObjectiveText, stepStripText } from './lessonText.ts';

export function LessonStrip(props: { store: AppStore }) {
  const { store } = props;
  const s = store.lessons;
  const lesson = s.lesson.value;
  if (!lesson) return null;
  const state = s.state.value;
  const ticked = (id: string) => !!state?.objectives[id]?.ticked;
  const done = lesson.objectives.filter((g) => ticked(g.id)).length;
  const open = store.editor.sheet.value === 'lesson';
  const steps = lesson.mode === 'steps' && state?.current !== undefined;
  const view = steps
    ? stepStripText(lesson.objectives, state.current!, (r) => s.labelOf(r))
    : {
        count: `${done} of ${lesson.objectives.length}`,
        text: nextObjectiveText(lesson.objectives, ticked, (r) => s.labelOf(r)),
      };
  return (
    <button
      type="button"
      class={`lesson-strip phone-only${steps ? ' lesson-strip--steps' : ''}`}
      aria-expanded={open}
      data-testid="lesson-strip"
      onClick={() => store.editor.openSheet(open ? null : 'lesson')}
    >
      <span class="lesson-strip__count">{view.count}</span>
      <span class="lesson-strip__text">{view.text}</span>
    </button>
  );
}
