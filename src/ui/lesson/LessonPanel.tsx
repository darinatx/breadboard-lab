/**
 * Lesson panel: objectives ticking live, hints, ghost and restart (REQ-LES-011…013). The
 * same content is a docked panel on wide screens and a sheet on phones.
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { AppStore } from '../../store/appStore.ts';
import { Icon } from '../kit/icons.tsx';
import { ChecklistRow, Section } from '../kit/kit.tsx';
import { ConfirmDialog } from './ConfirmDialog.tsx';
import { LessonText } from './LessonText.tsx';
import { liveText } from './lessonText.ts';
import { StepCard } from './StepCard.tsx';

export function LessonPanel(props: { store: AppStore; phone?: boolean }) {
  const { store } = props;
  const s = store.lessons;
  const lesson = s.lesson.value;
  const state = s.state.value;
  const shown = s.hintsShown.value;
  const [confirm, setConfirm] = useState<'hint' | 'restart' | null>(null);
  const hintsEnd = useRef<HTMLDivElement>(null);
  const [announce, setAnnounce] = useState('');
  const ticks = useRef<Record<string, boolean>>({});
  useEffect(() => hintsEnd.current?.scrollIntoView?.({ block: 'nearest' }), [shown]);
  // Announce each objective as it ticks (REQ-LES-011).
  useEffect(() => {
    if (!lesson || !state) return;
    for (const g of lesson.objectives) {
      const now = !!state.objectives[g.id]?.ticked;
      if (now && !ticks.current[g.id])
        setAnnounce(`Done: ${s.labelOf ? plain(g.text, s.labelOf) : g.text}`);
      ticks.current[g.id] = now;
    }
  }, [state]);
  if (!lesson) return null;
  const label = (r: string) => s.labelOf(r);
  const running = store.sim.running.value;
  const ask = () => (shown === 2 ? setConfirm('hint') : s.nextHint());
  const steps = lesson.mode === 'steps' && state?.current !== undefined;
  const hasHints = lesson.hints.length === 3;

  return (
    <div class="lesson-panel" data-testid="lesson-panel">
      {steps && state ? (
        <StepCard
          lesson={lesson}
          state={state}
          label={label}
          rotation={store.viewport.value.rotation}
          onNext={() => s.next()}
          store={store}
          start={lesson.start.doc}
        />
      ) : (
        <ul class="checklist" aria-label="Objectives">
          {lesson.objectives.map((g) => {
            const o = state?.objectives[g.id];
            return (
              <ChecklistRow
                key={g.id}
                done={!!o?.ticked}
                testId={`objective-${g.id}`}
                live={o?.live && !o.ticked ? liveText(o.live) : undefined}
                liveStatus={o?.met ? 'ok' : 'warn'}
              >
                <LessonText text={g.text} label={label} inline />
              </ChecklistRow>
            );
          })}
        </ul>
      )}
      {!steps && !running && !state?.complete && (
        <p class="lesson-panel__note">Press Run to check your circuit.</p>
      )}
      {shown > 0 && (
        <div class="hint-stack" data-testid="hint-stack">
          {lesson.hints.slice(0, shown).map((h, i) => (
            <Section key={i} title={`Hint ${i + 1}`}>
              <div class="hint-stack__card" data-testid={`hint-${i + 1}`}>
                <LessonText text={h.text} label={label} />
              </div>
            </Section>
          ))}
          <div ref={hintsEnd} />
        </div>
      )}
      <div class="lesson-panel__actions">
        {hasHints && shown < 3 && (
          <button type="button" class="button" onClick={ask} data-testid="hint-button">
            <Icon name="hint" />
            <span class="button__text">{shown === 0 ? 'Hint' : 'Next hint'}</span>
          </button>
        )}
        {shown === 3 && (
          <button
            type="button"
            class="button"
            aria-pressed={s.ghostVisible.value}
            onClick={() => s.toggleGhost()}
            data-testid="ghost-toggle"
          >
            <Icon name="ghost" />
            <span class="button__text">Ghost</span>
          </button>
        )}
        <button type="button" class="button button--ghost" onClick={() => s.reopenIntro()}>
          <Icon name="info" />
          <span class="button__text">Intro</span>
        </button>
        <button
          type="button"
          class="button button--ghost"
          onClick={() => setConfirm('restart')}
          data-testid="restart-lesson"
        >
          <Icon name="reset" />
          <span class="button__text">Restart</span>
        </button>
      </div>
      <div class="visually-hidden" aria-live="polite">
        {announce}
      </div>
      {confirm === 'hint' && (
        <ConfirmDialog
          phone={props.phone}
          title="Show the last hint?"
          confirm="Show hint"
          onConfirm={() => {
            setConfirm(null);
            s.nextHint();
          }}
          onCancel={() => setConfirm(null)}
        >
          The last hint shows a working layout on the board. It costs this lesson's third star.
        </ConfirmDialog>
      )}
      {confirm === 'restart' && (
        <ConfirmDialog
          phone={props.phone}
          title="Restart the lesson?"
          confirm="Restart"
          onConfirm={() => {
            setConfirm(null);
            s.restart();
          }}
          onCancel={() => setConfirm(null)}
        >
          Your circuit goes back to the start and damaged parts are repaired. This can't be undone.
        </ConfirmDialog>
      )}
    </div>
  );
}

const plain = (t: string, label: (r: string) => string) =>
  t.replace(/\*\*|\*/g, '').replace(/\[([A-Z][A-Za-z]*[0-9]*)\]/g, (_m, r: string) => label(r));
