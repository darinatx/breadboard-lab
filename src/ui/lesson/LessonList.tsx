/** Lesson list: chapters, lessons with stars and locks, and the Sandbox (REQ-LES-009, REQ-SBX-001). */
import { useLayoutEffect, useRef } from 'preact/hooks';
import type { AppStore } from '../../store/appStore.ts';
import { Icon } from '../kit/icons.tsx';
import { ListRow, StarRating } from '../kit/kit.tsx';
import { PanelButton, PanelHost } from '../Settings.tsx';

const PHONE_MAX = 599;

export function LessonList(props: { store: AppStore }) {
  const { store } = props;
  const s = store.lessons;
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => (store.layout.value = el.clientWidth <= PHONE_MAX ? 'phone' : 'wide');
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [store]);
  const phone = store.layout.value === 'phone';
  return (
    <div class="shell list-page" ref={ref} data-testid="lesson-list">
      <header class="bar">
        <h1 class="bar__title">Breadboard Lab</h1>
        <div class="bar__actions">
          <button
            type="button"
            class="button"
            data-testid="sandbox"
            onClick={() => s.openSandbox()}
          >
            <Icon name="plus" />
            <span class="button__text">Sandbox</span>
          </button>
          <PanelButton store={store} name="settings">
            <Icon name="settings" />
            <span class="button__text">Settings</span>
          </PanelButton>
        </div>
      </header>
      <main class="list-page__body">
        <div class="list-page__inner">
          {s.chapters.value.map((c) => (
            <section
              key={c.chapter}
              class="list-page__chapter"
              aria-labelledby={`chapter-${c.chapter}`}
            >
              <h2 class="list-page__heading" id={`chapter-${c.chapter}`}>
                Chapter {c.chapter} · {c.title}
              </h2>
              <div class="list-page__rows">
                {c.lessons.map((l) => (
                  <ListRow
                    key={l.id}
                    testId={`lesson-${l.id}`}
                    title={l.title}
                    subtitle={
                      l.state === 'open' ? (l.stars ? 'Finished' : 'Not started') : l.reason
                    }
                    leading={<span class="list-row__number">{`${c.chapter}.${l.order}`}</span>}
                    trailing={
                      l.state === 'locked' ? (
                        <Icon name="lock" />
                      ) : l.stars ? (
                        <StarRating stars={l.stars} />
                      ) : undefined
                    }
                    disabled={l.state !== 'open'}
                    onClick={() => s.openLesson(l.id)}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
        {store.panel.value === 'settings' && <PanelHost store={store} phone={phone} />}
      </main>
    </div>
  );
}
