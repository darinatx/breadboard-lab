/** Editing shortcuts (REQ-INT-017; Phase 3 design §9.3). Zoom and pan keys stay on the board. */
import type { AppStore } from '../store/appStore.ts';
import { actuate, hasInputs, isLatched, latch } from './actuate.ts';
import { DOUBLE_TAP_MS } from './gestures.ts';
import { turnSelectedKnob } from './knob.ts';

export interface KeyLike {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
  /** A held key's auto-repeat. */
  repeat?: boolean;
  /** Tag name of the focused element, upper case. */
  targetTag: string;
  targetEditable: boolean;
  /** Whether the board SVG has focus (Space is only handled there). */
  boardFocused: boolean;
  /** Event time in ms, for P twice quickly (defaults to now). */
  t?: number;
}

const typing = (k: KeyLike) =>
  k.targetEditable ||
  k.targetTag === 'INPUT' ||
  k.targetTag === 'TEXTAREA' ||
  k.targetTag === 'SELECT';

type Then = 'release' | 'latch' | 'unlatch';
/** The part P is holding down, and what its release does, per store (REQ-INS-004). */
const held = new WeakMap<AppStore, { id: string; then: Then }>();
/** Last P release, so P twice quickly latches a pushbutton. */
const lastRelease = new WeakMap<AppStore, { id: string; t: number }>();
const now = (k?: KeyLike) => k?.t ?? Date.now();

/** Lets go of a part held with P, e.g. when the window loses focus; a latched button stays down. */
export function releaseHeld(store: AppStore): void {
  const h = held.get(store);
  if (h === undefined) return;
  held.delete(store);
  lastRelease.delete(store);
  if (h.then !== 'unlatch') actuate(store, h.id, false);
}

/** P presses the selected part (REQ-INS-004, REQ-INT-017). */
function pressSelected(k: KeyLike, store: AppStore): boolean {
  const sel = store.editor.selection.value;
  if (sel?.kind !== 'part' || !hasInputs(store, sel.id)) return false;
  if (k.repeat || held.get(store)?.id === sel.id) return true;
  const last = lastRelease.get(store);
  releaseHeld(store);
  if (isLatched(store, sel.id)) {
    held.set(store, { id: sel.id, then: 'unlatch' });
    return true;
  }
  const double = !!last && last.id === sel.id && now(k) - last.t <= DOUBLE_TAP_MS;
  held.set(store, { id: sel.id, then: double ? 'latch' : 'release' });
  actuate(store, sel.id, true);
  return true;
}

/** Handles a key release; returns true if it was used. */
export function handleEditKeyUp(k: KeyLike, store: AppStore): boolean {
  const h = held.get(store);
  if (k.key.toLowerCase() !== 'p' || !h) return false;
  held.delete(store);
  if (h.then === 'latch') {
    latch(store, h.id);
    lastRelease.delete(store);
    return true;
  }
  actuate(store, h.id, false);
  if (h.then === 'release') lastRelease.set(store, { id: h.id, t: now(k) });
  else lastRelease.delete(store);
  return true;
}

/** Handles a key; returns true if it was used (the caller then prevents the default). */
export function handleEditKey(k: KeyLike, store: AppStore): boolean {
  if (typing(k)) return false;
  const e = store.editor;
  const mod = k.ctrlKey || k.metaKey;
  const key = k.key.length === 1 ? k.key.toLowerCase() : k.key;
  if (mod && !k.altKey) {
    if (key === 'z' && !k.shiftKey) return (e.undo(), true);
    if ((key === 'z' && k.shiftKey) || (key === 'y' && k.ctrlKey)) return (e.redo(), true);
    // Several items (REQ-INT-021, 023).
    if (key === 'a') return (e.selectAll(), true);
    if (key === 'c') return store.copy();
    if (key === 'x') return (store.cut(), true);
    if (key === 'v') return (store.startPaste(), true);
    if (key === 'd') return (store.duplicate(), true);
    return false;
  }
  if (k.altKey) return false;
  // A selected pot's knob (REQ-CMP-015); with nothing to turn, the arrows pan the board.
  if (key.startsWith('Arrow')) return turnSelectedKnob(store, key);
  switch (key) {
    case 'r':
      e.rotateSelected();
      return true;
    case 'f':
      e.flipSelected();
      return true;
    case 'Delete':
    case 'Backspace':
      if (!e.selection.value && !e.group.value) return false;
      e.deleteSelected();
      return true;
    case 'w':
      e.toggleWireMode();
      return true;
    case 't':
      e.tidy();
      return true;
    case 'p':
      return pressSelected(k, store);
    case 'm':
      e.setMeterMode(e.meter.value.mode === 'off' ? 'V' : 'off');
      return true;
    case 'Escape':
      e.cancel();
      return true;
    case 'Enter':
      if (e.tool.value.kind === 'pasting') return e.placePaste();
      // Placing a two-leg part: the usual layout from the first leg (REQ-INT-004).
      return e.placeDefault();
    case ' ': {
      // Run, then Pause and Resume; Stop stays on its button (REQ-INS-019).
      if (!k.boardFocused) return false;
      const sim = store.sim;
      if (!sim.running.value) sim.setRunning(true);
      else if (sim.paused.value) sim.resume();
      else sim.pause();
      return true;
    }
    case '.':
      // Step, while paused (REQ-INS-019).
      if (!store.sim.running.value || !store.sim.paused.value) return false;
      store.sim.step();
      return true;
  }
  return false;
}
