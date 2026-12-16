import { describe, expect, it } from 'vitest';
import { classifyWheel, type WheelInput, type WheelMode } from './wheel.ts';

const ev = (p: Partial<WheelInput>): WheelInput => ({
  deltaX: 0,
  deltaY: 0,
  deltaMode: 0,
  ctrlKey: false,
  metaKey: false,
  ...p,
});

/** Runs a stream through the classifier, threading the sticky mode. */
function run(events: WheelInput[], start: WheelMode = 'unknown') {
  let mode = start;
  return events.map((e) => {
    const r = classifyWheel(mode, e);
    mode = r.mode;
    return r;
  });
}

describe('wheel classifier', () => {
  it('REQ-BB-012: trackpad pinch (ctrl + wheel) zooms; spreading zooms in', () => {
    const [r] = run([ev({ deltaY: -4.5, ctrlKey: true })]);
    expect(r?.result.action).toBe('zoom');
    if (r?.result.action === 'zoom') expect(r.result.factor).toBeGreaterThan(1);
  });

  it('REQ-BB-012: ⌘ + scroll zooms, even after a trackpad was detected', () => {
    const [r] = run([ev({ deltaY: 30, metaKey: true })], 'trackpad');
    expect(r?.result.action).toBe('zoom');
  });

  it('REQ-BB-012: a notched mouse wheel (±100 px or line mode) zooms', () => {
    const rs = run([ev({ deltaY: 100 }), ev({ deltaY: -120 }), ev({ deltaY: 3, deltaMode: 1 })]);
    for (const r of rs) {
      expect(r.result.action).toBe('zoom');
      expect(r.detected).toBe('mouse');
    }
    const [down] = rs;
    if (down?.result.action === 'zoom') expect(down.result.factor).toBeLessThan(1);
  });

  it('REQ-BB-017: two-finger trackpad scroll pans, content following the scroll like a page', () => {
    const [r] = run([ev({ deltaX: 30, deltaY: -20 })]);
    expect(r?.result).toEqual({ action: 'pan', dx: -30, dy: 20 });
    expect(r?.detected).toBe('trackpad');
  });

  it('REQ-BB-017: fractional or small deltas are recognized as a trackpad', () => {
    expect(run([ev({ deltaY: 7.25 })])[0]?.mode).toBe('trackpad');
    expect(run([ev({ deltaY: 12 })])[0]?.mode).toBe('trackpad');
  });

  it('REQ-BB-017: once a trackpad is detected, plain scrolling keeps panning', () => {
    const rs = run([ev({ deltaY: 3.5 }), ev({ deltaY: 120 }), ev({ deltaY: -100 })]);
    for (const r of rs) expect(r.result.action).toBe('pan');
  });

  it('REQ-BB-017: ambiguous events default to panning', () => {
    const [r] = run([ev({ deltaY: 0 })]);
    expect(r?.result.action).toBe('pan');
  });
});
