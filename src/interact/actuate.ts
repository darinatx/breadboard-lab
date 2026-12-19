/**
 * Operating a part's inputs (REQ-INS-004): pushbuttons are held, slide switches flip on press.
 * Shared by pointer presses (`useBoardInput.ts`) and the P key (`keyboard.ts`).
 */
import type { AppStore } from '../store/appStore.ts';

/** Whether the part has inputs a press can operate. */
export function hasInputs(store: AppStore, partId: string): boolean {
  const part = store.editor.doc.value.parts[partId];
  const entry = part ? store.catalog.variant(part.defId) : null;
  return !!entry?.ok && (entry.value.def.inputs ?? []).length > 0;
}

const setLatched = (store: AppStore, partId: string, on: boolean) => {
  const cur = store.latched.peek();
  if (cur.has(partId) === on) return;
  const next = new Set(cur);
  if (on) next.add(partId);
  else next.delete(partId);
  store.latched.value = next;
};
const booleanKeys = (store: AppStore, partId: string): string[] => {
  const part = store.editor.doc.value.parts[partId];
  const entry = part ? store.catalog.variant(part.defId) : null;
  return entry?.ok
    ? (entry.value.def.inputs ?? []).filter((i) => i.type === 'boolean').map((i) => i.key)
    : [];
};

/** Keeps a pressed pushbutton down after its release; slide switches never latch. */
export function latch(store: AppStore, partId: string): void {
  if (booleanKeys(store, partId).length > 0) setLatched(store, partId, true);
}

/** Whether the part is latched; it counts only while its input is still pressed (Reset clears it). */
export function isLatched(store: AppStore, partId: string): boolean {
  if (!store.latched.peek().has(partId)) return false;
  const keys = booleanKeys(store, partId);
  if (keys.length > 0 && keys.every((k) => store.sim.inputOf(partId, k) === true)) return true;
  setLatched(store, partId, false);
  return false;
}

/** Press (`down`) or release a part: boolean inputs follow the press; others step on press. */
export function actuate(store: AppStore, partId: string, down: boolean): void {
  const part = store.editor.doc.value.parts[partId];
  const entry = part ? store.catalog.variant(part.defId) : null;
  if (!entry?.ok) return;
  if (!down) setLatched(store, partId, false);
  for (const input of entry.value.def.inputs ?? []) {
    if (input.type === 'boolean') store.sim.setInput(partId, input.key, down);
    // Sliders are set from the part card or by dragging, never by a tap (REQ-INS-025).
    else if (input.type === 'enum' && down) {
      const cur = store.sim.inputOf(partId, input.key);
      const i = input.values.indexOf(String(cur));
      store.sim.setInput(
        partId,
        input.key,
        input.values[(i + 1) % input.values.length] ?? input.default,
      );
    }
  }
}
