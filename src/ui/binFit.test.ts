import { describe, expect, it } from 'vitest';
import { BIN_FIT_EPS, binFitLevel, type BinFitLevel } from './binFit.ts';

/** A fake row: how far its last item runs past the row at each level (px). */
const row = (over: [number, number, number]) => {
  const tried: BinFitLevel[] = [];
  const level = binFitLevel((l) => {
    tried.push(l);
    return over[l];
  });
  return { level, tried };
};

describe('bin row fit (guidelines: Bin row)', () => {
  it('REQ-INT-001, REQ-UI-011: a row with room stays at full size and is measured once', () => {
    expect(row([-30, -40, -45])).toEqual({ level: 0, tried: [0] });
    expect(row([0, -5, -9])).toEqual({ level: 0, tried: [0] });
  });

  it('REQ-INT-001, REQ-UI-011: a long row drops its name one step, then its value one step', () => {
    expect(row([8, -1, -4])).toEqual({ level: 1, tried: [0, 1] });
    expect(row([20, 6, -0.2])).toEqual({ level: 2, tried: [0, 1, 2] });
  });

  it('REQ-INT-001, REQ-UI-011: never goes smaller than one step each, even when still over', () => {
    expect(row([60, 50, 40]).level).toBe(2);
  });

  it('REQ-INT-001: sub-pixel rounding counts as fitting', () => {
    expect(row([BIN_FIT_EPS, 9, 9]).level).toBe(0);
    expect(row([BIN_FIT_EPS + 0.1, BIN_FIT_EPS, 9]).level).toBe(1);
  });

  it('REQ-INT-001: always decided from full size, so the same row gets the same level (no flip-flop)', () => {
    const over: [number, number, number] = [10, 3, -2];
    const levels = Array.from({ length: 5 }, () => row(over).level);
    expect(new Set(levels)).toEqual(new Set([2]));
    expect(row(over).tried[0]).toBe(0);
  });
});
