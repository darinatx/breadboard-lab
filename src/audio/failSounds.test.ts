import { describe, expect, it } from 'vitest';
import { createFailSounds, type FailSound } from './failSounds.ts';

function setup() {
  const log: string[] = [];
  const state = { muted: false, unlocked: true };
  const sounds = createFailSounds({
    synth: () => ({
      play: (s: FailSound) => log.push(s),
      sizzle: (on: boolean) => log.push(on ? 'sizzle on' : 'sizzle off'),
    }),
    muted: () => state.muted,
    unlocked: () => state.unlocked,
  });
  return { log, state, sounds };
}

describe('failure sounds', () => {
  it("REQ-FAIL-013: one sound per failure, by the part kind's sound", () => {
    const { log, sounds } = setup();
    sounds.failed(['pop', 'crackle', 'snap']);
    expect(log).toEqual(['pop', 'crackle', 'snap']);
  });

  it('REQ-FAIL-013: the sizzle loops while a battery is overloaded and stops after', () => {
    const { log, sounds } = setup();
    sounds.setSizzle(true);
    sounds.setSizzle(true);
    sounds.setSizzle(false);
    expect(log).toEqual(['sizzle on', 'sizzle off']);
  });

  it('REQ-FAIL-013: muted, or before the first gesture, nothing plays; muting stops the sizzle', () => {
    const { log, state, sounds } = setup();
    state.unlocked = false;
    sounds.failed(['pop']);
    sounds.setSizzle(true);
    expect(log).toEqual([]);
    state.unlocked = true;
    sounds.setSizzle(true);
    state.muted = true;
    sounds.setSizzle(true);
    sounds.failed(['snap']);
    expect(log).toEqual(['sizzle on', 'sizzle off']);
  });
});
