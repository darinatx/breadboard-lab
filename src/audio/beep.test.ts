import { describe, expect, it } from 'vitest';
import { createBeeper } from './beep.ts';

describe('continuity beep', () => {
  it('REQ-INS-009: beeps while connected, respects mute and waits for a user gesture', () => {
    const log: string[] = [];
    let muted = false;
    let unlocked = false;
    const b = createBeeper({
      tone: () => ({ start: () => log.push('start'), stop: () => log.push('stop') }),
      muted: () => muted,
      unlocked: () => unlocked,
    });
    b.set(true);
    expect(log).toEqual([]);
    unlocked = true;
    b.set(true);
    b.set(true);
    b.set(false);
    muted = true;
    b.set(true);
    expect(log).toEqual(['start', 'stop']);
  });
});
