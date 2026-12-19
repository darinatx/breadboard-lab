/**
 * Slider inputs on part cards (Phase 7a design §5.8, guidelines §3 Slider row; REQ-INS-025).
 * Pure: keys, steps, the value in words, frame-rate sending and polite announcements.
 */
import type { InputDef } from '../catalog/define.ts';
import { inputFromIndex, inputIndex } from '../catalog/inputs.ts';
import { si } from './format.ts';

export type NumberInput = Extract<InputDef, { type: 'number' }>;

/** The value `steps` steps away, clamped and snapped. */
export function nudge(d: NumberInput, v: number, steps: number): number {
  return inputFromIndex(d, inputIndex(d, v) + steps);
}

/** The value a key moves to, or null for a key the slider doesn't use. */
export function sliderKey(d: NumberInput, v: number, key: string): number | null {
  switch (key) {
    case 'ArrowRight':
    case 'ArrowUp':
      return nudge(d, v, 1);
    case 'ArrowLeft':
    case 'ArrowDown':
      return nudge(d, v, -1);
    case 'PageUp':
      return nudge(d, v, 10);
    case 'PageDown':
      return nudge(d, v, -10);
    case 'Home':
      return d.min;
    case 'End':
      return d.max;
  }
  return null;
}

const decimals = (step: number): number => {
  const s = String(step);
  const i = s.indexOf('.');
  return i < 0 ? 0 : s.length - i - 1;
};

/** Typographic minus for negative numbers (guidelines §5). */
const signed = (text: string) => text.replace(/^-/, '−');

function numberText(d: NumberInput, v: number): string {
  if (d.unit === 'A') return si(v, 'A', { digits: 3, trim: true });
  const n = signed(v.toFixed(decimals(d.step)));
  return d.unit === '%' ? `${n}%` : `${n} ${d.unit}`;
}

/** The value in words: "47%", "9.0 V", "250 mA", "Room light · 50%". */
export function valueText(d: NumberInput, v: number): string {
  const word = [...(d.words ?? [])].sort((a, b) => a.at - b.at).findLast((w) => w.at <= v);
  const n = numberText(d, v);
  return word ? `${word.text} · ${n}` : n;
}

/**
 * Sends the latest pushed value once per frame while dragging, and at once on `flush` (the
 * release), so a drag never floods the worker (design §5.8).
 */
export function createFrameSender<T>(
  send: (v: T) => void,
  schedule: (cb: () => void) => void,
): { push(v: T): void; flush(): void } {
  let pending: { v: T } | null = null;
  let scheduled = false;
  const fire = () => {
    if (!pending) return;
    const { v } = pending;
    pending = null;
    send(v);
  };
  return {
    push(v) {
      pending = { v };
      if (scheduled) return;
      scheduled = true;
      schedule(() => {
        scheduled = false;
        fire();
      });
    },
    flush: fire,
  };
}

/**
 * A live slider's row handlers (design §5.8): a movement is sent at most once per frame and
 * spoken politely; a commit (the release, a key, − or +) is sent at once and always spoken.
 */
export function createLiveSlider<T>(
  send: (v: T) => void,
  schedule: (cb: () => void) => void,
  speak: (v: T, force: boolean) => void,
): { onInput(v: T): void; onCommit(v: T): void } {
  const sender = createFrameSender(send, schedule);
  return {
    onInput(v) {
      sender.push(v);
      speak(v, false);
    },
    onCommit(v) {
      sender.push(v);
      sender.flush();
      speak(v, true);
    },
  };
}

/** Polite announcements at most every `minMs` while dragging; `force` (a release) always speaks. */
export function createAnnouncer(
  minMs: number,
): (text: string, now: number, force?: boolean) => string | null {
  let last = -Infinity;
  return (text, now, force = false) => {
    if (!force && now - last < minMs) return null;
    last = now;
    return text;
  };
}
