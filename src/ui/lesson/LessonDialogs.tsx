/** Intro and completion dialogs (REQ-LES-010, REQ-LES-015). */
import type { AppStore } from '../../store/appStore.ts';
import { Dialog } from '../kit/Dialog.tsx';
import { ChecklistRow, Section, StarRating } from '../kit/kit.tsx';
import { BoardFigure } from '../../render/BoardFigure.tsx';
import { LessonText } from './LessonText.tsx';
import { stepCountText } from './lessonText.ts';

export function LessonIntro(props: { store: AppStore; phone: boolean }) {
  const s = props.store.lessons;
  const lesson = s.lesson.value;
  if (!lesson || !s.introOpen.value) return null;
  return (
    <Dialog
      title={lesson.title}
      onClose={() => s.closeIntro()}
      phone={props.phone}
      testId="lesson-intro"
      actions={
        <button type="button" class="button button--primary" onClick={() => s.closeIntro()}>
          Start
        </button>
      }
    >
      <p class="dialog__eyebrow">
        Chapter {lesson.chapter} · Lesson {lesson.order}
      </p>
      <LessonText text={lesson.intro} label={(r) => r} />
      {lesson.introFigure && (
        <BoardFigure
          figure={lesson.introFigure}
          rotation={props.store.viewport.value.rotation}
          store={props.store}
          start={lesson.start.doc}
        />
      )}
      {lesson.mode === 'steps' ? (
        <p class="dialog__eyebrow" data-testid="intro-steps">
          {stepCountText(lesson.objectives.length)}
        </p>
      ) : (
        <Section title="Goals">
          <ul class="checklist">
            {lesson.objectives.map((g) => (
              <ChecklistRow key={g.id} done={false}>
                <LessonText text={g.text} label={(r) => r} inline />
              </ChecklistRow>
            ))}
          </ul>
        </Section>
      )}
    </Dialog>
  );
}

export function CompletionDialog(props: { store: AppStore; phone: boolean }) {
  const s = props.store.lessons;
  const lesson = s.lesson.value;
  const done = s.completion.value;
  if (!lesson || !done) return null;
  const next = s.nextLessonId.value;
  return (
    <Dialog
      title="Lesson complete"
      onClose={() => s.closeCompletion()}
      phone={props.phone}
      light
      testId="lesson-complete"
      actions={
        <>
          <button type="button" class="button" onClick={() => s.exitLesson()}>
            Lessons
          </button>
          <button type="button" class="button" onClick={() => s.openLesson(lesson.id)}>
            Replay
          </button>
          {next && (
            <button type="button" class="button button--primary" onClick={() => s.openLesson(next)}>
              Next lesson
            </button>
          )}
        </>
      }
    >
      <div class="completion__stars">
        <StarRating stars={done.stars} />
      </div>
      {done.missing.map((m) => (
        <p key={m} class="dialog__hint">
          {m}
        </p>
      ))}
      <Section title="Why this works">
        <LessonText text={lesson.recap} label={(r) => s.labelOf(r)} values={done.recap} />
      </Section>
    </Dialog>
  );
}
