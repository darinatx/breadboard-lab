/**
 * The group inspector's state (Phase 6b design §3, §5.2, §5.3; REQ-INS-014, 015): its rows,
 * the chosen order with re-sorting held for a second, and the way back to a group after
 * opening one of its items. None of it is saved or undoable (ADR-004).
 */
import { computed, effect, signal, type ReadonlySignal } from '@preact/signals';
import type { Catalog } from '../catalog/index.ts';
import type { InputMap, PartId } from '../circuit/document.ts';
import { setSize, type ItemRef, type SelectionSet } from '../circuit/selection.ts';
import type { Damage, SimSnapshot } from '../sim/snapshot.ts';
import {
  groupRows,
  reorder,
  type GroupView,
  type RowOrder,
  type SortOrder,
} from '../ui/groupRows.ts';
import type { Editor } from './editor.ts';

export interface GroupInspect {
  /** The rows and counts for the current group; null when there's no group. */
  view: ReadonlySignal<GroupView | null>;
  order: ReadonlySignal<SortOrder>;
  setOrder(order: SortOrder): void;
  /** Part ids in display order (REQ-INS-014). */
  rowIds: ReadonlySignal<readonly PartId[]>;
  /** The group a card was opened from (REQ-INS-015). */
  returnTo: ReadonlySignal<SelectionSet | null>;
  /** The part a row points at, outlined on the board (REQ-INS-016). */
  pointed: ReadonlySignal<PartId | null>;
  setPointed(id: PartId | null): void;
  openItem(item: ItemRef): void;
  back(): void;
  dispose(): void;
}

export function createGroupInspect(deps: {
  editor: Editor;
  catalog: Catalog;
  sim: {
    running: ReadonlySignal<boolean>;
    snapshot: ReadonlySignal<SimSnapshot | null>;
    damage: ReadonlySignal<Readonly<Record<PartId, Damage>>>;
    /** Inputs as set, for limits a part sets itself (Phase 7a design §2). */
    inputs?: ReadonlySignal<Readonly<Record<PartId, InputMap>>>;
  };
  now?: () => number;
}): GroupInspect {
  const { editor, catalog, sim } = deps;
  const now = deps.now ?? (() => performance.now());
  const order = signal<SortOrder>('board');
  const returnTo = signal<SelectionSet | null>(null);
  const pointed = signal<PartId | null>(null);
  /** The item opened from the group, while its card shows the way back. */
  let opened: ItemRef | null = null;

  const view = computed<GroupView | null>(() => {
    const set = editor.group.value;
    if (!set) return null;
    return groupRows({
      doc: editor.doc.value,
      catalog,
      set,
      running: sim.running.value,
      snapshot: sim.snapshot.value,
      damage: sim.damage.value,
      ...(sim.inputs ? { inputs: sim.inputs.value } : {}),
    });
  });

  const rowOrder = signal<RowOrder>({ ids: [], at: -Infinity, order: 'board' });
  const stopOrder = effect(() => {
    const v = view.value;
    const o = order.value;
    // Stopped, nothing has a load: board order until Run (design §8, question 2).
    const shown: SortOrder = v && !v.stopped ? o : 'board';
    rowOrder.value = v
      ? reorder(rowOrder.peek(), v.rows, shown, now())
      : { ids: [], at: -Infinity, order: 'board' };
  });

  // Any other selection drops the way back (§5.3).
  const stopBack = effect(() => {
    const sel = editor.selection.value;
    const group = editor.group.value;
    const back = returnTo.peek();
    if (!back) return;
    const stillOpened = !!opened && sel?.kind === opened.kind && sel.id === opened.id;
    if (!stillOpened || group) {
      returnTo.value = null;
      opened = null;
    }
  });

  return {
    view,
    order,
    setOrder(o) {
      order.value = o;
    },
    rowIds: computed(() => rowOrder.value.ids),
    returnTo,
    pointed,
    setPointed(id) {
      pointed.value = id;
    },
    openItem(item) {
      const set = editor.group.peek();
      opened = item;
      // Select first: the effect above clears any older way back.
      editor.select(item);
      if (set && setSize(set) > 0) returnTo.value = set;
    },
    back() {
      const set = returnTo.peek();
      returnTo.value = null;
      opened = null;
      if (set) editor.selectSet(set);
    },
    dispose() {
      stopOrder();
      stopBack();
    },
  };
}
