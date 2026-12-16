import { describe, expect, it } from 'vitest';
import { createBoard } from './board.ts';
import { COLUMNS, RAILS } from './keys.ts';

const off = createBoard({ splitRails: false });
const on = createBoard({ splitRails: true });
const unwrap = <T>(r: { ok: true; value: T } | { ok: false; error: unknown }): T => {
  if (!r.ok) throw new Error(JSON.stringify(r.error));
  return r.value;
};
const connected = (b: typeof off, x: string, y: string) => unwrap(b.areConnected(x, y));
const netHoles = (b: typeof off, h: string) => unwrap(b.holesInBoardNet(unwrap(b.boardNetOf(h))));

describe('board connectivity', () => {
  it('REQ-BB-003: a–e and f–j of each row form 5-hole strips; 126 strip nets', () => {
    for (const b of [off, on]) {
      for (let n = 1; n <= 63; n++) {
        expect([...netHoles(b, `c${n}`)].sort()).toEqual(
          ['a', 'b', 'c', 'd', 'e'].map((c) => `${c}${n}`),
        );
        expect([...netHoles(b, `h${n}`)].sort()).toEqual(
          ['f', 'g', 'h', 'i', 'j'].map((c) => `${c}${n}`),
        );
      }
      expect(b.boardNets().filter((n) => n.startsWith('strip:'))).toHaveLength(126);
    }
  });

  it('REQ-BB-004: nothing connects across the channel or between rows', () => {
    for (let n = 1; n <= 63; n++) expect(connected(off, `e${n}`, `f${n}`)).toBe(false);
    for (let n = 1; n < 63; n++) {
      for (const c of COLUMNS) expect(connected(off, `${c}${n}`, `${c}${n + 1}`)).toBe(false);
    }
    const strips = off.boardNets().filter((n) => n.startsWith('strip:'));
    const all = strips.flatMap((n) => unwrap(off.holesInBoardNet(n)));
    expect(new Set(all).size).toBe(630);
  });

  it('REQ-BB-005: with split rails off each rail is one 50-hole net, separate from everything else', () => {
    expect(connected(off, 'top+:1', 'top+:50')).toBe(true);
    expect(connected(off, 'top+:1', 'top-:1')).toBe(false);
    expect(connected(off, 'top+:1', 'j1')).toBe(false);
    expect(connected(off, 'bottom-:1', 'a1')).toBe(false);
    const rails = off.boardNets().filter((n) => n.startsWith('rail:'));
    expect(rails).toHaveLength(4);
    for (const r of rails) expect(unwrap(off.holesInBoardNet(r))).toHaveLength(50);
  });

  it('REQ-BB-006: with split rails on each rail is two nets, holes 1–25 and 26–50', () => {
    for (const rail of RAILS) {
      expect(connected(on, `${rail}:25`, `${rail}:26`)).toBe(false);
      expect(connected(on, `${rail}:1`, `${rail}:25`)).toBe(true);
      expect(connected(on, `${rail}:26`, `${rail}:50`)).toBe(true);
    }
    const rails = on.boardNets().filter((n) => n.startsWith('rail:'));
    expect(rails).toHaveLength(8);
    for (const r of rails) expect(unwrap(on.holesInBoardNet(r))).toHaveLength(25);
  });

  it('REQ-BB-006: split rails are off by default', () => {
    expect(createBoard().spec.splitRails).toBe(false);
  });

  it('REQ-BB-007: each hole is in its own net, and areConnected ⇔ same net', () => {
    for (const b of [off, on]) {
      const holes = b.holes();
      expect(holes).toHaveLength(830);
      for (const h of holes) expect(netHoles(b, h)).toContain(h);
      // Every pair among a sample spanning strips, channel and rails.
      const sample = [
        'a1',
        'e1',
        'f1',
        'j1',
        'a2',
        'c33',
        'top+:1',
        'top+:25',
        'top+:26',
        'top-:1',
        'bottom+:50',
        'bottom-:3',
      ];
      for (const x of sample) {
        for (const y of sample) {
          expect(connected(b, x, y)).toBe(unwrap(b.boardNetOf(x)) === unwrap(b.boardNetOf(y)));
        }
      }
    }
  });

  it('REQ-BB-007: invalid input returns errors instead of throwing', () => {
    expect(off.boardNetOf('k1')).toEqual({
      ok: false,
      error: { code: 'invalid-hole-key', key: 'k1' },
    });
    expect(off.areConnected('a1', 'a64').ok).toBe(false);
    expect(off.position('top+:0').ok).toBe(false);
    expect(off.holesInBoardNet('strip:99:ae')).toEqual({
      ok: false,
      error: { code: 'unknown-board-net', net: 'strip:99:ae' },
    });
  });
});
