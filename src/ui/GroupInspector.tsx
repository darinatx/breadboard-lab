/**
 * The inspector for a group (Phase 6b design §5; guidelines Reading table; REQ-INS-012…017):
 * the count, the sort control, then one row per part — a table on wide screens, a list on
 * phones — and the selected wires. `GroupInspectorView` is hook-free for tests.
 */
import type { ComponentChildren } from 'preact';
import { useEffect } from 'preact/hooks';
import { WIRE_HEX } from '../render/sceneLayers.tsx';
import type { AppStore } from '../store/appStore.ts';
import type { GroupRow, Load, SortOrder } from './groupRows.ts';
import { ListRow, Segmented } from './kit/kit.tsx';

const ORDERS = [
  { value: 'board', label: 'Board order' },
  { value: 'load', label: 'Nearest limit' },
] as const;

/** How long a finger holds a row before it points at the part instead of opening it (§5.4). */
export const HOLD_MS = 300;

/** One finger at a time holds a row: its timer, and whether the hold has started. */
const hold: { timer: ReturnType<typeof setTimeout> | null; held: boolean } = {
  timer: null,
  held: false,
};

export function GroupInspector(props: { store: AppStore; onClose?: (() => void) | undefined }) {
  const { store } = props;
  // Leaving the group view lets go of a row's highlight on the board (§5.4).
  useEffect(
    () => () => {
      const id = store.groupInspect.pointed.peek();
      if (id !== null) rowActions(store).unpoint(id);
    },
    [store],
  );
  return <GroupInspectorView {...props} />;
}

export function GroupInspectorView(props: { store: AppStore; onClose?: (() => void) | undefined }) {
  const { store } = props;
  const g = store.groupInspect;
  const v = g.view.value;
  if (!v) return null;
  const phone = store.layout.value === 'phone';
  const byId = new Map(v.rows.map((r) => [r.id, r]));
  const ordered = g.rowIds.value.map((id) => byId.get(id)).filter((r) => r !== undefined);
  // A row the order hasn't caught up with yet still shows, at the end.
  const rows =
    ordered.length === v.rows.length
      ? ordered
      : [...ordered, ...v.rows.filter((r) => !ordered.includes(r))];
  const order = g.order.value;
  const shownOrder: SortOrder = v.stopped ? 'board' : order;
  const actions = rowActions(store);
  return (
    <div class="inspector inspector--group" data-testid="group-inspector" onKeyDown={arrowRows}>
      <div class="inspector__head">
        <h3 class="inspector__count" data-testid="group-heading">
          {v.heading}
        </h3>
        {props.onClose && (
          <button
            type="button"
            class="icon-button inspector__icon"
            aria-label="Close inspector"
            onClick={props.onClose}
          >
            <span aria-hidden="true">×</span>
          </button>
        )}
      </div>
      {v.rows.length > 0 && (
        <Segmented<SortOrder>
          label="Order"
          options={ORDERS.map((o) => ({ ...o, disabled: v.stopped && o.value === 'load' }))}
          value={shownOrder}
          onChange={(o) => g.setOrder(o)}
        />
      )}
      {v.stopped && v.rows.length > 0 && (
        <p class="readings__note" data-testid="group-stopped">
          Simulation stopped
        </p>
      )}
      {v.rows.length > 0 &&
        (phone ? (
          <ul class="readings readings--list" aria-label="Selected parts">
            {rows.map((r) => (
              <ReadingItem key={r.id} row={r} stopped={v.stopped} actions={actions} />
            ))}
          </ul>
        ) : (
          <table class="readings" aria-label="Selected parts">
            <thead>
              <tr>
                <th scope="col">Part</th>
                {!v.stopped && (
                  <>
                    <th scope="col" class="readings__num">
                      Current
                    </th>
                    <th scope="col" class="readings__num">
                      Power
                    </th>
                    <th
                      scope="col"
                      class="readings__num"
                      aria-sort={shownOrder === 'load' ? 'descending' : 'none'}
                    >
                      <button
                        type="button"
                        class="readings__sort"
                        onClick={() => g.setOrder('load')}
                      >
                        Load
                      </button>
                    </th>
                    <th scope="col">Heat</th>
                  </>
                )}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <ReadingRow key={r.id} row={r} stopped={v.stopped} actions={actions} />
              ))}
            </tbody>
          </table>
        ))}
      {v.wireLine && (
        <div class="row inspector__wires" data-testid="group-wires">
          <span class="row__label">Wires</span>
          <span class="row__value">{v.wireLine}</span>
        </div>
      )}
      {v.wires.length > 0 && (
        <div class="inspector__wire-list" data-testid="group-wire-list">
          {v.wires.map((w) => (
            <ListRow
              key={w.id}
              title="Wire"
              subtitle={w.ends}
              testId={`group-wire-${w.id}`}
              leading={
                <span
                  class="readings__swatch"
                  aria-label={w.color}
                  style={{ background: WIRE_HEX[w.color] }}
                />
              }
              onClick={() => store.groupInspect.openItem({ kind: 'wire', id: w.id })}
            />
          ))}
        </div>
      )}
    </div>
  );
}

interface RowActions {
  open(id: string): void;
  point(id: string): void;
  unpoint(id: string): void;
  pointerDown(id: string, ev: PointerEvent): void;
  pointerUp(id: string): void;
  click(id: string): void;
}

/** Open on click or tap; point at the part on hover, focus or a held finger (§5.3, §5.4). */
export function rowActions(store: AppStore): RowActions {
  const e = store.editor;
  const a: RowActions = {
    open: (id) => store.groupInspect.openItem({ kind: 'part', id }),
    point(id) {
      e.hoverItem.value = { kind: 'part', id };
      store.groupInspect.setPointed(id);
    },
    unpoint(id) {
      const h = e.hoverItem.peek();
      if (h?.kind === 'part' && h.id === id) e.hoverItem.value = null;
      if (store.groupInspect.pointed.peek() === id) store.groupInspect.setPointed(null);
    },
    pointerDown(id, ev) {
      if (ev.pointerType !== 'touch') return;
      if (hold.timer) clearTimeout(hold.timer);
      hold.held = false;
      hold.timer = setTimeout(() => {
        hold.held = true;
        hold.timer = null;
        a.point(id);
      }, HOLD_MS);
    },
    pointerUp(id) {
      if (hold.timer) clearTimeout(hold.timer);
      hold.timer = null;
      if (hold.held) a.unpoint(id);
    },
    click(id) {
      // The lift after a hold isn't a tap.
      if (hold.held) {
        hold.held = false;
        return;
      }
      a.open(id);
    },
  };
  return a;
}

const pct = (l: Load) => `${Math.round(l.fraction * 100)}%`;

function OpenButton(props: {
  row: GroupRow;
  actions: RowActions;
  children: ComponentChildren;
  class: string;
}) {
  const { row, actions } = props;
  return (
    <button
      type="button"
      class={`readings__open ${props.class}`}
      data-row={row.id}
      aria-label={`${row.label}, ${row.name}`}
      onClick={() => actions.click(row.id)}
      // Keyboard focus only: a tap focuses the button too, after the finger lifts.
      onFocus={(ev) =>
        (ev.currentTarget as HTMLElement).matches(':focus-visible') && actions.point(row.id)
      }
      onBlur={() => actions.unpoint(row.id)}
      onPointerDown={(ev) => actions.pointerDown(row.id, ev)}
      onPointerUp={() => actions.pointerUp(row.id)}
      onPointerCancel={() => actions.pointerUp(row.id)}
      onContextMenu={(ev) => ev.preventDefault()}
    >
      {props.children}
    </button>
  );
}

function HeatMeter(props: { heat: number | null }) {
  if (props.heat === null) return null;
  return (
    <meter
      class="readings__heat"
      aria-label="Heat"
      data-testid="row-heat"
      min={0}
      max={1}
      low={0.5}
      high={0.8}
      optimum={0}
      value={Math.min(props.heat, 1)}
    />
  );
}

/** One table row (wide). */
export function ReadingRow(props: { row: GroupRow; stopped: boolean; actions: RowActions }) {
  const { row: r, actions } = props;
  return (
    <tr
      class="readings__row"
      data-part-row={r.id}
      onPointerEnter={(ev) => ev.pointerType === 'mouse' && actions.point(r.id)}
      onPointerLeave={(ev) => ev.pointerType === 'mouse' && actions.unpoint(r.id)}
    >
      <th scope="row" class="readings__part">
        <OpenButton row={r} actions={actions} class="">
          <span class="readings__label">{r.label}</span>
          <span class="readings__name">{r.name}</span>
        </OpenButton>
      </th>
      {!props.stopped &&
        (r.live ? (
          <>
            <td class="readings__num" data-value="current">
              {r.live.current}
            </td>
            <td class="readings__num" data-value="power">
              {r.live.power}
            </td>
            <td
              class={`readings__num${r.live.load ? ` limit--${r.live.load.level}` : ''}`}
              data-value="load"
              {...(r.live.load ? { 'data-level': r.live.load.level } : {})}
            >
              {r.live.load ? (
                <>
                  {pct(r.live.load)}
                  <span class="readings__of">of {r.live.load.max}</span>
                </>
              ) : (
                '—'
              )}
            </td>
            <td>
              <HeatMeter heat={r.heat} />
            </td>
          </>
        ) : (
          <>
            <td
              colSpan={3}
              class={`readings__status${r.damaged ? ' readings__status--damaged' : ''}`}
              data-value="status"
            >
              {r.status}
            </td>
            <td>
              <HeatMeter heat={r.heat} />
            </td>
          </>
        ))}
    </tr>
  );
}

/** One list item (phone): two lines in one button. */
export function ReadingItem(props: { row: GroupRow; stopped: boolean; actions: RowActions }) {
  const { row: r, actions } = props;
  const load = r.live?.load ?? null;
  const values = r.live ? `${r.live.current} · ${r.live.power}` : null;
  return (
    <li class="readings__item" data-part-row={r.id}>
      <OpenButton row={r} actions={actions} class="readings__open--item">
        <span class="readings__line">
          <span class="readings__label">{r.label}</span>
          <span class="readings__name">{r.name}</span>
          {r.status && (
            <span
              class={`readings__status${r.damaged ? ' readings__status--damaged' : ''}`}
              data-value="status"
            >
              {r.status}
            </span>
          )}
        </span>
        {!props.stopped && (values || r.heat !== null) && (
          <span class="readings__line readings__line--values">
            {values && (
              <span data-value="line">
                {values}
                {load && (
                  <>
                    {' · '}
                    <span class={`limit--${load.level}`} data-level={load.level}>
                      {pct(load)} of {load.max}
                    </span>
                  </>
                )}
              </span>
            )}
            <HeatMeter heat={r.heat} />
          </span>
        )}
      </OpenButton>
    </li>
  );
}

/** Up and down arrows move between rows (guidelines Reading table). */
function arrowRows(ev: KeyboardEvent) {
  if (ev.key !== 'ArrowDown' && ev.key !== 'ArrowUp') return;
  const host = ev.currentTarget as HTMLElement;
  const all = [...host.querySelectorAll<HTMLButtonElement>('.readings__open')];
  const i = all.indexOf(document.activeElement as HTMLButtonElement);
  if (i < 0) return;
  const next = all[Math.min(all.length - 1, Math.max(0, i + (ev.key === 'ArrowDown' ? 1 : -1)))];
  next?.focus();
  ev.preventDefault();
}
