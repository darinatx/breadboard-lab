/**
 * Steps view of the lesson panel (Phase 5 design §10.2, §10.6; REQ-LES-020, 023): finished
 * steps as a compact ticked list, then the current step in full; nothing of later steps but
 * "Step 2 of 6".
 */
import type { CircuitDocument } from '../../circuit/document.ts';
import type { Lesson } from '../../lessons/schema.ts';
import type { SessionState } from '../../lessons/settle.ts';
import { BoardFigure } from '../../render/BoardFigure.tsx';
import type { Rotation } from '../../render/viewport.ts';
import type { AppStore } from '../../store/appStore.ts';
import { ChecklistRow, Section } from '../kit/kit.tsx';
import { LessonText } from './LessonText.tsx';
import { liveText } from './lessonText.ts';

export interface StepCardProps {
  lesson: Lesson;
  state: SessionState;
  label: (role: string) => string;
  rotation: Rotation;
  onNext: () => void;
  /** For figures that draw the start circuit. */
  store?: AppStore;
  start?: CircuitDocument;
}

export function StepCard(props: StepCardProps) {
  const { lesson, state, label } = props;
  const i = state.current ?? 0;
  const n = lesson.objectives.length;
  const done = lesson.objectives.slice(0, i);
  const g = lesson.objectives[i];
  const o = g ? state.objectives[g.id] : undefined;
  return (
    <div class="steps" data-testid="steps">
      {done.length > 0 && (
        <ul class="checklist checklist--compact" aria-label="Finished steps">
          {done.map((d) => (
            <ChecklistRow key={d.id} done testId={`objective-${d.id}`}>
              <LessonText text={d.text} label={label} inline />
            </ChecklistRow>
          ))}
        </ul>
      )}
      {g && (
        <Section title={`Step ${i + 1} of ${n}`}>
          <div class="step-card" data-testid={`step-${g.id}`} data-step-kind={g.check.kind}>
            <p class="step-card__text">
              <LessonText text={g.text} label={label} inline />
            </p>
            {g.figure && (
              <BoardFigure
                figure={g.figure}
                rotation={props.rotation}
                {...(props.store ? { store: props.store } : {})}
                {...(props.start ? { start: props.start } : {})}
              />
            )}
            {g.tip && (
              <p class="step-card__tip">
                <LessonText text={g.tip} label={label} inline />
              </p>
            )}
            {o?.live && !o.ticked && (
              <p class={`step-card__live status-text--${o.met ? 'ok' : 'warn'}`}>
                {liveText(o.live)}
              </p>
            )}
            {g.check.kind === 'info' && (
              <div class="step-card__actions">
                <button
                  type="button"
                  class="button button--primary"
                  onClick={props.onNext}
                  data-testid="step-next"
                >
                  Next
                </button>
              </div>
            )}
          </div>
        </Section>
      )}
    </div>
  );
}
