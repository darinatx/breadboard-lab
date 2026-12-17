import { describe, expect, it } from 'vitest';
import { catalog } from '../catalog/index.ts';
import { circuit } from '../circuit/builder.ts';
import { validate } from '../core/schemaKit.ts';
import { cleanName, fromSaveFile, saveFileSchema, toSaveFile, type Circuit } from './format.ts';
import { checkSaveFile, TOO_MANY_BOARDS } from './migrate.ts';

const sample = (): Circuit => {
  const doc = circuit()
    .part('p1', 'battery-9v', { '+': 'top+:3', '-': 'top-:3' })
    .part('p2', 'resistor-470', { '1': 'a10', '2': 'a14' })
    .part('p3', 'slide-switch-spdt', { a: 'f20', common: 'f21', b: 'f22' })
    .wire('top+:5', 'c10')
    .build();
  doc.parts['p1']!.body = { x: 4.125, y: -6.5 };
  doc.wires['W1']!.bendPoints = [{ x: 9.3333333, y: 2.1 }];
  doc.wires['W1']!.routed = true;
  return {
    name: 'My lamp',
    doc,
    inputs: { p3: { position: 'b' } },
    meter: { mode: 'V', red: 'b10', black: null },
  };
};

describe('save file v2 (Phase 6 design §3)', () => {
  it('REQ-SAVE-004: a file carries the format marker and version 2', () => {
    const f = toSaveFile(sample(), '2026-12-16T10:00:00.000Z');
    expect(f.format).toBe('breadboard-lab-circuit');
    expect(f.version).toBe(2);
    expect(validate(saveFileSchema, f).ok).toBe(true);
  });

  it('REQ-SAVE-005: every leg, wire end, probe, bend and body names board 1', () => {
    const f = toSaveFile(sample(), 'x');
    expect(f.boards).toEqual([{ n: 1, splitRails: false }]);
    const boards = [
      ...f.parts.flatMap((p) => [...Object.values(p.pins), p.body ?? null]),
      ...f.wires.flatMap((w) => [w.from, w.to, ...w.bends]),
      f.meter.red,
    ].filter((x) => x !== null);
    expect(boards.length).toBeGreaterThan(8);
    for (const b of boards) expect(b?.board).toBe(1);
  });

  it('REQ-SAVE-009: toSaveFile and fromSaveFile are exact inverses', () => {
    const c = sample();
    const back = fromSaveFile(JSON.parse(JSON.stringify(toSaveFile(c, 'x'))));
    expect(back).toEqual(c);
  });

  it('REQ-SAVE-005: two boards are representable in the schema but refused on load', () => {
    const f = toSaveFile(sample(), 'x');
    f.boards.push({ n: 2, splitRails: false });
    f.wires[0]!.to = { board: 2, hole: 'a1' };
    expect(validate(saveFileSchema, f).ok).toBe(true);
    const r = checkSaveFile(f, catalog);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.message).toBe(TOO_MANY_BOARDS);
  });

  it('REQ-SAVE-002: names are trimmed to 1–60 characters', () => {
    expect(cleanName('  Lamp  ')).toBe('Lamp');
    expect(cleanName('   ')).toBe('Circuit');
    expect(cleanName('x'.repeat(80))).toHaveLength(60);
  });

  it('REQ-SAVE-001: switch settings for deleted parts are not saved', () => {
    const c = sample();
    c.inputs['gone'] = { pressed: true };
    expect(toSaveFile(c, 'x').inputs).toEqual({ p3: { position: 'b' } });
  });
});
