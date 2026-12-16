/** A detected beginner mistake: what, where, how to fix (REQ-LES-014). */
import type { AppStore } from '../../store/appStore.ts';

export function MistakeCard(props: { store: AppStore; phone: boolean }) {
  const { store, phone } = props;
  const m = store.lessons.mistakes.value[0];
  if (!m || store.sim.failures.value.length > 0) return null;
  const point = () => {
    if (m.partId === '__meter') {
      if (phone) store.editor.openSheet('meter');
      return;
    }
    store.inspect({ kind: 'part', id: m.partId });
  };
  return (
    <section
      class={`failure-card mistake-card${phone ? ' failure-card--sheet' : ''}`}
      aria-live="polite"
      aria-labelledby="mistake-title"
      data-testid="mistake-card"
      data-detector={m.detector}
    >
      <header class="failure-card__head">
        <h2 class="failure-card__title" id="mistake-title">
          {m.title}
        </h2>
      </header>
      <p>{m.text}</p>
      <div class="failure-card__actions">
        <button type="button" class="button" onClick={() => store.lessons.dismissMistake(m.key)}>
          Close
        </button>
        <button type="button" class="button button--primary" onClick={point}>
          Show me
        </button>
      </div>
    </section>
  );
}
