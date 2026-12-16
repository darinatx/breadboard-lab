/**
 * Wheel-event classifier (design §5.2; REQ-BB-012, REQ-BB-017).
 * Browsers report mouse wheels, two-finger trackpad scrolls and trackpad pinches all as
 * `wheel` events; this decides which one each event is. Pure.
 */
export type DetectedInput = 'touch' | 'trackpad' | 'mouse';
export type WheelMode = 'unknown' | 'trackpad';

export interface WheelInput {
  deltaX: number;
  deltaY: number;
  /** 0 = pixels, 1 = lines, 2 = pages (DOM WheelEvent.deltaMode). */
  deltaMode: number;
  ctrlKey: boolean;
  metaKey: boolean;
}

export type WheelAction =
  | { action: 'zoom'; factor: number; source: 'pinch' | 'mouse' }
  | { action: 'pan'; dx: number; dy: number };

export interface WheelResult {
  mode: WheelMode;
  result: WheelAction;
  /** Input evidence for the controls tip; null when the event says nothing new. */
  detected: DetectedInput | null;
}

const LINE_PX = 16;
const PAGE_PX = 800;
const K_PINCH = 0.01;
const K_MOUSE = 0.0015;

function toPixels(d: number, mode: number): number {
  return mode === 1 ? d * LINE_PX : mode === 2 ? d * PAGE_PX : d;
}

function looksLikeTrackpad(e: WheelInput, dy: number): boolean {
  return e.deltaX !== 0 || !Number.isInteger(dy) || Math.abs(dy) < 50;
}

function looksLikeMouseWheel(e: WheelInput, dy: number): boolean {
  return e.deltaMode !== 0 || (e.deltaX === 0 && Math.abs(dy) >= 50 && Number.isInteger(dy));
}

export function classifyWheel(mode: WheelMode, e: WheelInput): WheelResult {
  const dx = toPixels(e.deltaX, e.deltaMode);
  const dy = toPixels(e.deltaY, e.deltaMode);

  if (e.ctrlKey || e.metaKey) {
    return {
      mode,
      result: { action: 'zoom', factor: Math.exp(-dy * K_PINCH), source: 'pinch' },
      detected: null,
    };
  }
  if (mode === 'trackpad') {
    return { mode, result: { action: 'pan', dx: -dx, dy: -dy }, detected: null };
  }
  if (e.deltaMode === 0 && looksLikeTrackpad(e, dy)) {
    return { mode: 'trackpad', result: { action: 'pan', dx: -dx, dy: -dy }, detected: 'trackpad' };
  }
  if (looksLikeMouseWheel(e, dy)) {
    return {
      mode,
      result: { action: 'zoom', factor: Math.exp(-dy * K_MOUSE), source: 'mouse' },
      detected: 'mouse',
    };
  }
  return { mode, result: { action: 'pan', dx: -dx, dy: -dy }, detected: null };
}
