/**
 * A range input's events without a DOM (Phase 7a design §5.8): fires events at an `<input>`
 * vnode the way Preact attaches them (src/diff/props.js), so the handlers the app really gets
 * are the ones that run. Each `on…` prop, in either case and with or without `Capture`, listens
 * for its lower-cased event; a callback ref gets a stand-in element whose `addEventListener`
 * listeners fire too. Function components are called, so they must be hook-free.
 */
import type { VNode } from 'preact';

type Listener = (e: { type: string; currentTarget: FakeInput; target: FakeInput }) => void;

export interface FakeInput {
  value: string;
  addEventListener(type: string, f: Listener): void;
  removeEventListener(type: string, f: Listener): void;
}

export interface MountedRange {
  el: FakeInput;
  /** Sets the value (when given) and fires `type` at the input. */
  fire(type: string, value?: string): void;
  /** Listeners added on the element for `type`. */
  added(type: string): number;
  /** Detaches the ref, as Preact does on unmount. */
  unmount(): void;
}

function findInput(node: unknown): VNode<Record<string, unknown>> | null {
  if (node === null || node === undefined || typeof node !== 'object') return null;
  if (Array.isArray(node)) {
    for (const n of node) {
      const hit = findInput(n);
      if (hit) return hit;
    }
    return null;
  }
  const v = node as VNode<Record<string, unknown>>;
  if (typeof v.type === 'function') return findInput((v.type as (p: unknown) => unknown)(v.props));
  if (v.type === 'input' && v.props['type'] === 'range') return v;
  return findInput(v.props?.['children']);
}

export function mountRange(node: unknown): MountedRange {
  const v = findInput(node);
  if (!v) throw new Error('no range input');
  const listeners = new Map<string, Set<Listener>>();
  const el: FakeInput = {
    value: String(v.props['value']),
    addEventListener(type, f) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type)!.add(f);
    },
    removeEventListener(type, f) {
      listeners.get(type)?.delete(f);
    },
  };
  const ref = v.ref as unknown;
  const cleanup = typeof ref === 'function' ? (ref as (e: unknown) => unknown)(el) : undefined;
  return {
    el,
    fire(type, value) {
      if (value !== undefined) el.value = value;
      const ev = { type, currentTarget: el, target: el };
      // At the target, capture listeners first, then the rest (as Chrome does).
      const props = Object.entries(v.props).filter(
        ([key, f]) =>
          key.startsWith('on') &&
          typeof f === 'function' &&
          key
            .slice(2)
            .replace(/Capture$/, '')
            .toLowerCase() === type,
      );
      const capture = props.filter(([key]) => key.endsWith('Capture'));
      const bubble = props.filter(([key]) => !key.endsWith('Capture'));
      for (const [, f] of [...capture, ...bubble]) (f as Listener)(ev);
      for (const f of [...(listeners.get(type) ?? [])]) f(ev);
    },
    added: (type) => listeners.get(type)?.size ?? 0,
    unmount() {
      if (typeof cleanup === 'function') (cleanup as () => void)();
      else if (typeof ref === 'function') (ref as (e: unknown) => unknown)(null);
    },
  };
}
