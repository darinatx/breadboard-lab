/**
 * "What happened?" card (REQ-FAIL-014; Phase 4 design §11): a floating card on wide
 * screens, a bottom sheet on phones. It never takes focus by itself: it is announced
 * politely, and F6 moves focus to it.
 */
import { useEffect, useRef } from 'preact/hooks';
import { ratingsOf } from '../catalog/define.ts';
import type { AppStore } from '../store/appStore.ts';
import type { FailureCard as Card } from '../store/simBridge.ts';
import { failureText, type CardInput } from './failureText.ts';
import { keepUnits } from './format.ts';

/** Resistances in the parts bin, for suggestions (no part-specific import: ADR-006). */
function stockResistances(store: AppStore): number[] {
  const out = new Set<number>();
  for (const e of store.catalog.variants()) {
    const r = e.variant.params['resistance'];
    if (!e.def.hidden && e.def.category === 'passive' && typeof r === 'number') out.add(r);
  }
  return [...out].sort((a, b) => a - b);
}

export function cardInput(store: AppStore, card: Card): CardInput {
  const entry = card.defId ? store.catalog.variant(card.defId) : null;
  const vRef = entry?.ok ? entry.value.variant.params['vRef'] : undefined;
  const reverse = entry?.ok
    ? ratingsOf(entry.value.def, entry.value.variant).maxReverseVoltage
    : undefined;
  return {
    event: card.event,
    label: card.label,
    name: card.name,
    ...(typeof vRef === 'number' ? { forwardVoltage: vRef } : {}),
    ...(reverse !== undefined ? { reverseRating: reverse } : {}),
    stock: stockResistances(store),
  };
}

export function FailureCard(props: { store: AppStore; phone: boolean }) {
  const { store, phone } = props;
  const cards = store.sim.failures.value;
  const card = cards[0];
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'F6' && ref.current) {
        e.preventDefault();
        ref.current.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);
  if (!card) return <div class="failure-live" aria-live="polite" />;
  const raw = failureText(cardInput(store, card));
  const t = {
    headline: keepUnits(raw.headline),
    numbers: keepUnits(raw.numbers),
    cause: keepUnits(raw.cause),
    fix: keepUnits(raw.fix),
  };
  const meter = card.event.partId.startsWith('__');
  const replaceable =
    !card.event.wouldHave &&
    (meter || store.editor.doc.value.parts[card.event.partId] !== undefined);
  const replace = () => {
    if (meter) store.sim.replaceMeterFuse();
    else store.replacePart(card.event.partId);
  };
  return (
    <section
      ref={ref}
      tabIndex={-1}
      class={`failure-card${phone ? ' failure-card--sheet' : ''}${card.event.wouldHave ? ' failure-card--would-have' : ''}`}
      aria-labelledby="failure-title"
      aria-live="polite"
      data-testid="failure-card"
      data-part={card.event.partId}
      data-would-have={String(card.event.wouldHave)}
      onKeyDown={(e) => e.key === 'Escape' && store.sim.dismissFailure()}
    >
      <header class="failure-card__head">
        <h2 class="failure-card__title" id="failure-title">
          What happened?
        </h2>
        {cards.length > 1 && (
          <span class="failure-card__count" data-testid="failure-count">
            1 of {cards.length}
          </span>
        )}
      </header>
      <p class="failure-card__headline" data-testid="failure-headline">
        {t.headline}
      </p>
      <p data-testid="failure-numbers">{t.numbers}</p>
      <p data-testid="failure-cause">{t.cause}</p>
      <h3 class="section__title failure-card__fix-title">How to fix</h3>
      <p class="failure-card__fix" data-testid="failure-fix">
        {t.fix}
      </p>
      <div class="failure-card__actions">
        {replaceable && (
          <button type="button" class="button button--primary" onClick={replace}>
            {meter ? 'Replace fuse' : 'Replace'}
          </button>
        )}
        {/* Two or more damaged parts: replace them all in one go (REQ-SBX-003). */}
        {store.damagedParts.value.length >= 2 && (
          <button
            type="button"
            class="button"
            data-testid="failure-repair-all"
            onClick={() => store.repairAll()}
          >
            Repair all
          </button>
        )}
        <button type="button" class="button" onClick={() => store.sim.dismissFailure()}>
          Close
        </button>
      </div>
    </section>
  );
}
