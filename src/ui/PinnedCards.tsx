/**
 * Pinned part cards (Phase 7a design §2.1, §5.9; REQ-INS-024; guidelines: Pinned card). Wide: a
 * compact Panel per pin under the inspector, on its side, or one-line rows where the column is
 * short (`pinFit.ts`). Phone: one strip above the open sheet (or the toolbar),
 * "LED1 · 14.9 mA · 74%"; tapping it opens the part.
 */
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { AppStore } from '../store/appStore.ts';
import { setOf } from '../circuit/selection.ts';
import type { CardInfo } from '../render/visual.ts';
import { groupRows, type GroupRow } from './groupRows.ts';
import { HOLD_MS } from './GroupInspector.tsx';
import { CardHead, partCardModel, PartBody, PartStates } from './Inspector.tsx';
import { Icon } from './kit/icons.tsx';
import { selectionBarDeps, selectionBarOf, sheetClearance } from './BottomSheet.tsx';

/** Pointing at a card outlines its part, as a Reading table row does (REQ-INS-016, 024). */
export function pointAt(store: AppStore, id: string) {
  store.editor.hoverItem.value = { kind: 'part', id };
  store.groupInspect.setPointed(id);
}

export function unpoint(store: AppStore, id: string) {
  const h = store.editor.hoverItem.peek();
  if (h?.kind === 'part' && h.id === id) store.editor.hoverItem.value = null;
  if (store.groupInspect.pointed.peek() === id) store.groupInspect.setPointed(null);
}

/** A held finger points, like the Reading table's rows. */
const hold: { timer: ReturnType<typeof setTimeout> | null; id: string | null } = {
  timer: null,
  id: null,
};

function pointHandlers(store: AppStore, id: string) {
  const release = () => {
    if (hold.timer) clearTimeout(hold.timer);
    hold.timer = null;
    if (hold.id === id) {
      hold.id = null;
      unpoint(store, id);
    }
  };
  return {
    onPointerEnter: (ev: PointerEvent) => ev.pointerType !== 'touch' && pointAt(store, id),
    onPointerLeave: (ev: PointerEvent) => ev.pointerType !== 'touch' && unpoint(store, id),
    onPointerDown: (ev: PointerEvent) => {
      if (ev.pointerType !== 'touch') return;
      if (hold.timer) clearTimeout(hold.timer);
      hold.timer = setTimeout(() => {
        hold.timer = null;
        hold.id = id;
        pointAt(store, id);
      }, HOLD_MS);
    },
    onPointerUp: release,
    onPointerCancel: release,
    // Keyboard focus anywhere in the card points at it.
    onFocusIn: (ev: FocusEvent) =>
      (ev.target as HTMLElement | null)?.matches?.(':focus-visible') && pointAt(store, id),
    onFocusOut: () => unpoint(store, id),
  };
}

function UnpinButton(props: { store: AppStore; id: string; label: string }) {
  return (
    <button
      type="button"
      class="icon-button pinned__unpin"
      aria-label={`Unpin ${props.label}`}
      title={`Unpin ${props.label}`}
      data-testid="unpin"
      onClick={() => {
        unpoint(props.store, props.id);
        props.store.pins.unpin(props.id);
      }}
    >
      <Icon name="pin" />
    </button>
  );
}

/**
 * One pinned card (wide): label and name, Unpin last; the part's states, tiles and heat. It also
 * holds its one-line row (the phone strip's line, opening the part, then Unpin), shown instead
 * when the column is too short for the cards in full (`pinFit.ts`; guidelines: Pinned card).
 */
export function PinnedCard(props: { store: AppStore; id: string }) {
  const { store, id } = props;
  const m = partCardModel(store, id);
  if (!m) return null;
  const row = rowOf(store, id);
  return (
    <section
      class="panel pinned"
      aria-label={`Pinned: ${m.label}`}
      data-testid="pinned-card"
      data-pinned={id}
      {...pointHandlers(store, id)}
    >
      <CardHead label={m.label} name={m.name} class="pinned__head">
        <UnpinButton store={store} id={id} label={m.label} />
      </CardHead>
      <div class="inspector__sub pinned__sub">
        <PartStates m={m} />
      </div>
      <PartBody store={store} m={m} compact />
      <div class="pinned__row">
        <button
          type="button"
          class="pinned__open"
          title={`Open ${m.label}`}
          data-testid="pinned-row"
          onClick={() => store.inspect({ kind: 'part', id })}
        >
          <span class="pin-strip__text">{row ? pinLine(row, m.card) : m.label}</span>
        </button>
        <UnpinButton store={store} id={id} label={m.label} />
      </div>
    </section>
  );
}

/**
 * Wide screens: the pinned cards, oldest first (they stack under the inspector). The column's
 * `data-rows`, set before paint by `fitPinned`, shows them all as rows instead.
 */
export function PinnedCardsView(props: { store: AppStore }) {
  const ids = props.store.pins.ids.value;
  if (ids.length === 0) return null;
  return (
    <div class="pinned-cards" role="group" aria-label="Pinned cards">
      {ids.map((id) => (
        <PinnedCard key={id} store={props.store} id={id} />
      ))}
    </div>
  );
}

/**
 * The phone strip's and the wide rows' line (guidelines: Pinned card): label, then while live
 * the reading its load is of and the load ("C1 · 8.99 V · 56%"), or the current with no rating; otherwise the damage, the part's own state, why it isn't live, or its first own
 * tile.
 */
export function pinLine(row: GroupRow, card: CardInfo | null): string {
  const bits = [row.label];
  if (row.live) {
    const load = row.live.load;
    bits.push(load ? load.value : row.live.current);
    if (load) bits.push(`${Math.round(load.fraction * 100)}%`);
  } else if (row.damaged && row.status) bits.push(row.status);
  else if (card?.state) bits.push(card.state.text);
  else if (row.status) bits.push(row.status);
  else bits.push(card?.tiles?.[0]?.value ?? 'Simulation stopped');
  return bits.join(' · ');
}

/** The strip's or row's reading for one part, as the Reading table builds it. */
function rowOf(store: AppStore, id: string): GroupRow | null {
  const view = groupRows({
    doc: store.editor.doc.value,
    catalog: store.catalog,
    set: setOf([{ kind: 'part', id }]),
    running: store.sim.running.value,
    snapshot: store.sim.snapshot.value,
    damage: store.sim.damage.value,
    inputs: store.sim.inputs.value,
  });
  return view.rows[0] ?? null;
}

/** Phone: the one pin as a strip; `bottom` is the open sheet's height (px). */
export function PinStripView(props: { store: AppStore; bottom: number }) {
  const { store } = props;
  const id = store.pins.ids.value.at(-1);
  if (id === undefined) return null;
  const row = rowOf(store, id);
  const m = partCardModel(store, id);
  if (!row || !m) return null;
  const line = pinLine(row, m.card);
  return (
    <div
      class="pin-strip"
      data-testid="pin-strip"
      data-pinned={id}
      style={{ bottom: `${props.bottom}px` }}
    >
      <button
        type="button"
        class="pin-strip__open"
        title={`Open ${m.label}`}
        onClick={() => store.inspect({ kind: 'part', id })}
      >
        <span class="pin-strip__text">{line}</span>
      </button>
      <UnpinButton store={store} id={id} label={m.label} />
    </div>
  );
}

/**
 * Phone: the strip sits on top of whichever sheet is open, following its height; with no sheet,
 * on top of the selection bar when it shows, else just above the toolbar.
 */
export function PinStrip(props: { store: AppStore }) {
  const { store } = props;
  const e = store.editor;
  const ref = useRef<HTMLDivElement>(null);
  const [bottom, setBottom] = useState(0);
  const sheet = e.sheet.value;
  const pinned = store.pins.ids.value.length > 0;
  const bar = selectionBarDeps(e);
  useLayoutEffect(() => {
    const stage = ref.current?.parentElement;
    const sheetEl = sheet ? stage?.querySelector<HTMLElement>('.bottom-sheet') : null;
    const barEl = selectionBarOf(stage);
    if (!pinned || (!sheetEl && !barEl)) return setBottom(0);
    // A sheet sits on the selection bar while it shows (guidelines: Sheet), so the strip goes
    // on top of both.
    const measure = () => setBottom((sheetEl?.offsetHeight ?? 0) + sheetClearance(stage));
    measure();
    const ro = new ResizeObserver(measure);
    if (sheetEl) ro.observe(sheetEl);
    if (barEl) ro.observe(barEl);
    return () => ro.disconnect();
  }, [sheet, pinned, ...bar]);
  return (
    <div ref={ref} class="pin-strip-host">
      <PinStripView store={store} bottom={bottom} />
    </div>
  );
}
