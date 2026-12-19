import { describe, expect, it } from 'vitest';
import { helpSections, type HelpRow } from './help.ts';

const row = (input: Parameters<typeof helpSections>[0], action: string, mac = true) =>
  helpSections(input, mac)
    .flatMap((s) => s.rows)
    .find((r) => r.action === action);
const say = (r: HelpRow | undefined) => [r?.gesture, ...(r?.keys ?? [])].filter(Boolean).join(' ');

describe('help panel content', () => {
  it('REQ-UI-005: three sections in order: View, Build, Simulate', () => {
    for (const input of ['touch', 'mouse', 'trackpad', null] as const)
      expect(helpSections(input, true).map((s) => s.title)).toEqual(['View', 'Build', 'Simulate']);
  });

  it('REQ-BB-019: touch devices get touch gestures and no keys', () => {
    expect(say(row('touch', 'Zoom'))).toBe('Pinch');
    expect(say(row('touch', 'Move'))).toBe('Drag');
    expect(say(row('touch', 'See connections'))).toBe('Press and hold a hole');
    const keys = helpSections('touch', true).flatMap((s) => s.rows.flatMap((r) => r.keys ?? []));
    expect(keys).toEqual([]);
  });

  it('REQ-BB-019: trackpads and unknown pointers get pinch and two-finger wording', () => {
    for (const input of ['trackpad', null] as const) {
      expect(say(row(input, 'Zoom'))).toBe('Pinch or Ctrl/⌘ + scroll + −');
      expect(say(row(input, 'Move'))).toBe('Two-finger scroll or drag ← ↑ ↓ →');
      expect(say(row(input, 'See connections'))).toBe('Point at a hole');
    }
  });

  it('REQ-BB-019: a detected mouse wheel gets scroll-wheel wording', () => {
    expect(row('mouse', 'Zoom')?.gesture).toBe('Scroll wheel');
  });

  it('REQ-INT-017, REQ-UI-005, REQ-LAY-008: keyboard shortcuts are keycaps, with the platform modifier', () => {
    for (const input of ['mouse', 'trackpad', null] as const) {
      expect(row(input, 'Rotate')?.keys).toEqual(['R']);
      expect(row(input, 'Flip')?.keys).toEqual(['F']);
      expect(row(input, 'Delete')?.keys).toEqual(['Del']);
      expect(row(input, 'Wire mode')?.keys).toEqual(['W']);
      expect(row(input, 'Meter on or off')?.keys).toEqual(['M']);
      expect(row(input, 'Press a button')?.keys).toEqual(['P']);
      expect(row(input, 'Fit board')?.keys).toEqual(['0']);
      expect(row(input, 'Tidy wires')?.keys).toEqual(['T']);
    }
    expect(row('trackpad', 'Undo', true)?.keys).toEqual(['⌘', 'Z']);
    expect(row('trackpad', 'Undo', false)?.keys).toEqual(['Ctrl', 'Z']);
    expect(row('trackpad', 'Redo', true)?.keys).toEqual(['⌘', '⇧', 'Z']);
  });

  it('REQ-INS-019: Space runs and pauses, and "." steps while paused', () => {
    for (const input of ['mouse', 'trackpad', null] as const) {
      expect(row(input, 'Run or pause')?.keys).toEqual(['Space']);
      expect(row(input, 'Step while paused')?.keys).toEqual(['.']);
    }
  });

  it('REQ-INS-021: Help says where the scope is, on phones in the Instruments sheet', () => {
    expect(say(row('touch', 'Watch over time'))).toBe('Meter, then Scope');
    for (const input of ['mouse', 'trackpad', null] as const)
      expect(say(row(input, 'Watch over time'))).toBe('Scope, then drag its probes');
  });

  it("REQ-INS-021: Help says the scope's probes only watch, unlike a real probe (ADR-017)", () => {
    for (const input of ['touch', 'mouse', 'trackpad', null] as const) {
      const sim = helpSections(input, true).find((s) => s.title === 'Simulate')!;
      const at = sim.rows.findIndex((r) => r.action === 'Scope probes');
      expect(sim.rows[at - 1]?.action).toBe('Watch over time');
      expect(say(sim.rows[at])).toBe('Watch only: they draw no current');
    }
  });

  it('REQ-INT-017: touch devices get the building gestures', () => {
    expect(say(row('touch', 'More actions'))).toBe('Press and hold a part');
    expect(say(row('touch', 'Wire'))).toMatch(/Wire/);
  });
});
