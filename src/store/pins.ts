/**
 * Pinned part cards (Phase 7a design §5.9; REQ-INS-024): the pinned part ids, oldest first. At
 * most 2 on wide screens and 1 on phones; a new pin replaces the oldest. Pins are dropped when
 * their part leaves the board (delete, cut, undo of an add), when a lesson starts or ends and
 * when a different document is loaded (a circuit opened, a lesson started or restarted). They
 * are view state only: never saved.
 */
import { batch, effect, signal, type ReadonlySignal } from '@preact/signals';
import type { CircuitDocument, PartId } from '../circuit/document.ts';

/** Pins kept per layout (REQ-INS-024). */
export const PIN_LIMIT = { wide: 2, phone: 1 } as const;

export interface PinsDeps {
  doc: ReadonlySignal<CircuitDocument>;
  /** Bumped when a different document is loaded (`editor.generation`). */
  generation: ReadonlySignal<number>;
  /** The open lesson's id, or null outside lessons. */
  lessonId: ReadonlySignal<string | null>;
  layout: ReadonlySignal<'phone' | 'wide'>;
}

export interface Pins {
  /** Pinned part ids, oldest first. */
  ids: ReadonlySignal<readonly PartId[]>;
  isPinned(id: PartId): boolean;
  /** Pin, or unpin when already pinned. */
  toggle(id: PartId): void;
  unpin(id: PartId): void;
  /** The part was replaced by a new one (Replace, Repair all): the pin follows it. */
  rename(from: PartId, to: PartId): void;
  dispose(): void;
}

export function createPins(deps: PinsDeps): Pins {
  const ids = signal<readonly PartId[]>([]);
  const limit = () => PIN_LIMIT[deps.layout.peek()];
  const set = (next: readonly PartId[]) => {
    const cur = ids.peek();
    if (next.length !== cur.length || next.some((id, i) => id !== cur[i])) ids.value = next;
  };

  // A part that leaves the board takes its pin with it; undo doesn't bring the pin back.
  const stopDoc = effect(() => {
    const parts = deps.doc.value.parts;
    set(ids.peek().filter((id) => parts[id] !== undefined));
  });
  // A different document, or a lesson starting or ending, starts with no pins.
  let generation = deps.generation.peek();
  let lessonId = deps.lessonId.peek();
  const stopReset = effect(() => {
    const g = deps.generation.value;
    const l = deps.lessonId.value;
    if (g === generation && l === lessonId) return;
    generation = g;
    lessonId = l;
    set([]);
  });
  // Going to a phone keeps the newest.
  const stopLayout = effect(() => {
    const max = PIN_LIMIT[deps.layout.value];
    const cur = ids.peek();
    if (cur.length > max) set(cur.slice(cur.length - max));
  });

  return {
    ids,
    isPinned: (id) => ids.value.includes(id),
    toggle(id) {
      const cur = ids.peek();
      if (cur.includes(id)) return set(cur.filter((x) => x !== id));
      if (!deps.doc.peek().parts[id]) return;
      const next = [...cur, id];
      set(next.slice(Math.max(0, next.length - limit())));
    },
    unpin(id) {
      set(ids.peek().filter((x) => x !== id));
    },
    rename(from, to) {
      batch(() => set(ids.peek().map((x) => (x === from ? to : x))));
    },
    dispose() {
      stopDoc();
      stopReset();
      stopLayout();
    },
  };
}
