import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { circuit } from '../circuit/builder.ts';
import type { CircuitDocument } from '../circuit/document.ts';
import { emptySet, endRef, setOf, type SelectionSet } from '../circuit/selection.ts';
import type { PartReading, SimSnapshot } from '../sim/snapshot.ts';
import { solveDoc } from '../../tests/helpers/sim.ts';
import { testCatalog } from '../../tests/helpers/testCatalog.ts';
import {
  byBoardOrder,
  countText,
  groupRows,
  reorder,
  sortRows,
  type GroupRow,
} from './groupRows.ts';

/** 9 V → 470 Ω → red LED (Phase 3 exit circuit). */
const led = () =>
  circuit()
    .part('B1', 'battery-9v', { '+': 'top+:1', '-': 'top-:1' })
    .part('R1', 'resistor-470', { '1': 'top+:5', '2': 'a10' })
    .part('LED1', 'led-red', { anode: 'b10', cathode: 'top-:12' })
    .wire('c20', 'c25')
    .build();

const all = (doc: CircuitDocument): SelectionSet => ({
  parts: new Set(Object.keys(doc.parts)),
  wires: new Set(Object.keys(doc.wires)),
  ends: new Set(),
});

const view = (
  doc: CircuitDocument,
  set: SelectionSet,
  over: { running?: boolean; snapshot?: SimSnapshot | null; damage?: Record<string, never> } = {},
) =>
  groupRows({
    doc,
    catalog: testCatalog,
    set,
    running: over.running ?? true,
    snapshot: over.snapshot === undefined ? solveDoc(doc) : over.snapshot,
    damage: over.damage ?? {},
  });

const within2 = (text: string, want: number) => {
  const m = /^(-?[0-9.]+) (m|µ)?A$/.exec(text);
  if (!m) throw new Error(text);
  const got = Number(m[1]) * (m[2] === 'm' ? 1e-3 : m[2] === 'µ' ? 1e-6 : 1);
  expect(Math.abs(got / want - 1)).toBeLessThan(0.02);
};

const row = (rows: readonly GroupRow[], id: string) => {
  const r = rows.find((x) => x.id === id);
  if (!r) throw new Error(id);
  return r;
};

describe('group inspector rows', () => {
  it('REQ-INS-012: one row per selected part, with label, name and the count, in board order', () => {
    const doc = led();
    const v = view(doc, all(doc), { running: false, snapshot: null });
    expect(v.heading).toBe('3 parts, 1 wire selected');
    expect(v.rows.map((r) => [r.label, r.name])).toEqual([
      ['B1', '9 V battery'],
      ['LED1', 'Red LED'],
      ['R1', '470 Ω resistor'],
    ]);
    expect(v.stopped).toBe(true);
    expect(v.rows.every((r) => r.live === null)).toBe(true);
  });

  it('REQ-INS-012: board order compares label numbers as numbers', () => {
    const labels = ['R10', 'LED2', 'R2', 'LED10', 'B1', 'R1'];
    expect([...labels].sort(byBoardOrder)).toEqual(['B1', 'LED2', 'LED10', 'R1', 'R2', 'R10']);
  });

  it('REQ-INS-013: live current, power and load for the 9 V → 470 Ω → LED circuit', () => {
    const doc = led();
    const v = view(doc, all(doc));
    const l = row(v.rows, 'LED1');
    const r = row(v.rows, 'R1');
    within2(l.live?.current ?? '', 0.01485);
    within2(r.live?.current ?? '', 0.01485);
    expect(l.live?.load).toMatchObject({ key: 'current', max: '20 mA', level: 'ok' });
    expect(Math.abs((l.live?.load?.fraction ?? 0) / 0.7425 - 1)).toBeLessThan(0.02);
    expect(r.live?.load?.key).toBe('power');
    expect(l.live?.power).toMatch(/ mW$/);
    expect(l.heat).toBe(0);
    expect(v.stopped).toBe(false);
  });

  it('REQ-INS-013: a damaged, unplugged or idle part shows the same status words as its card', () => {
    const doc = led();
    doc.parts['R2'] = {
      id: 'R2',
      defId: 'resistor-470',
      label: 'R2',
      rotation: 0,
      pinHoles: { '1': 'j40', '2': null },
    };
    doc.parts['R3'] = {
      id: 'R3',
      defId: 'resistor-470',
      label: 'R3',
      rotation: 0,
      pinHoles: { '1': 'j50', '2': 'j55' },
    };
    const v = groupRows({
      doc,
      catalog: testCatalog,
      set: all(doc),
      running: true,
      snapshot: solveDoc(doc),
      damage: { LED1: { kind: 'burned-out', at: 1 } },
    });
    expect(row(v.rows, 'LED1')).toMatchObject({ status: 'Burned out', damaged: true, live: null });
    expect(row(v.rows, 'R2')).toMatchObject({ status: 'Not plugged in', live: null });
    expect(row(v.rows, 'R3')).toMatchObject({
      status: 'Not part of a complete circuit',
      live: null,
    });
  });

  it('REQ-INS-013: a cooling part out of its circuit keeps its heat', () => {
    const doc = led();
    const snap = solveDoc(doc);
    const r1 = snap.parts['R1'] as PartReading;
    snap.parts['R1'] = { ...r1, complete: false, heat: 0.4 };
    expect(row(view(doc, all(doc), { snapshot: snap }).rows, 'R1').heat).toBe(0.4);
  });

  it('REQ-INS-013: waiting for the first snapshot', () => {
    const doc = led();
    expect(row(view(doc, all(doc), { snapshot: null }).rows, 'R1').status).toBe(
      'Waiting for the simulation…',
    );
  });

  it('REQ-INS-017: heading counts parts, wires and wire ends', () => {
    const s = (p: number, w: number, e: number): SelectionSet => ({
      parts: new Set(Array.from({ length: p }, (_, i) => `p${i}`)),
      wires: new Set(Array.from({ length: w }, (_, i) => `w${i}`)),
      ends: new Set(Array.from({ length: e }, (_, i) => endRef(`x${i}`, 'from'))),
    });
    expect(countText(s(3, 0, 0))).toBe('3 parts selected');
    expect(countText(s(3, 4, 0))).toBe('3 parts, 4 wires selected');
    expect(countText(s(1, 1, 1))).toBe('1 part, 1 wire, 1 wire end selected');
    expect(countText(s(0, 2, 1))).toBe('2 wires, 1 wire end selected');
  });

  it('REQ-INS-017: with parts, wires are one line; with only wires, each is listed by its ends', () => {
    const doc = led();
    doc.wires['W2'] = { id: 'W2', from: 'top+:7', to: 'd30', color: 'red', bendPoints: [] };
    const mixed = view(doc, all(doc));
    expect(mixed.wireLine).toBe('2 wires');
    expect(mixed.wires).toEqual([]);
    const only = view(
      doc,
      setOf([
        { kind: 'wire', id: 'W1' },
        { kind: 'wire', id: 'W2' },
      ]),
    );
    expect(only.rows).toEqual([]);
    expect(only.wireLine).toBeNull();
    expect(only.wires).toEqual([
      { id: 'W1', color: 'green', ends: 'c20 → c25' },
      { id: 'W2', color: 'red', ends: '+ rail, row 10 → d30' },
    ]);
  });

  it('REQ-INS-012: parts that have gone are skipped', () => {
    const doc = led();
    const set = all(doc);
    expect(view(doc, { ...set, parts: new Set([...set.parts, 'gone']) }).rows).toHaveLength(3);
    expect(view(doc, emptySet()).rows).toEqual([]);
  });
});

const fakeRow = (id: string, fraction: number | null): GroupRow => ({
  id,
  label: id,
  name: id,
  live:
    fraction === null
      ? null
      : {
          current: '',
          power: '',
          load: {
            key: 'current',
            fraction,
            level: fraction > 1 ? 'over' : 'ok',
            max: '',
            value: '',
          },
        },
  heat: null,
  status: null,
  damaged: false,
});

describe('group inspector sorting', () => {
  it('REQ-INS-014: by load, highest first; parts with no load last, in board order', () => {
    const rows = [
      fakeRow('R2', null),
      fakeRow('B1', 0.1),
      fakeRow('LED1', 1.4),
      fakeRow('R1', null),
    ];
    expect(sortRows(rows, 'load').map((r) => r.id)).toEqual(['LED1', 'B1', 'R1', 'R2']);
    expect(sortRows(rows, 'board').map((r) => r.id)).toEqual(['B1', 'LED1', 'R1', 'R2']);
  });

  it('REQ-INS-014: an overloaded part always sorts first (property)', () => {
    fc.assert(
      fc.property(
        fc.array(fc.option(fc.double({ min: 0, max: 1, noNaN: true }), { nil: null }), {
          maxLength: 30,
        }),
        fc.double({ min: 1.0001, max: 50, noNaN: true }),
        fc.nat(),
        (loads, over, at) => {
          const rows = loads.map((f, i) => fakeRow(`R${i + 1}`, f));
          rows.splice(at % (rows.length + 1), 0, fakeRow('LED1', over));
          return sortRows(rows, 'load')[0]?.id === 'LED1';
        },
      ),
    );
  });

  it('REQ-INS-014: rows hold still for a second, then re-sort', () => {
    const a = [fakeRow('R1', 0.2), fakeRow('R2', 0.5)];
    const first = reorder({ ids: [], at: -Infinity, order: 'load' }, a, 'load', 0);
    expect(first.ids).toEqual(['R2', 'R1']);
    const b = [fakeRow('R1', 0.9), fakeRow('R2', 0.5)];
    expect(reorder(first, b, 'load', 999).ids).toEqual(['R2', 'R1']);
    expect(reorder(first, b, 'load', 1000).ids).toEqual(['R1', 'R2']);
  });

  it('REQ-INS-014: a new order or a changed set sorts at once; new parts wait at the end', () => {
    const a = [fakeRow('R1', 0.2), fakeRow('R2', 0.5)];
    const first = reorder({ ids: [], at: -Infinity, order: 'load' }, a, 'load', 0);
    expect(reorder(first, a, 'board', 10).ids).toEqual(['R1', 'R2']);
    const grown = [...a, fakeRow('R3', 0.9)];
    expect(reorder(first, grown, 'load', 10).ids).toEqual(['R2', 'R1', 'R3']);
    expect(reorder(first, [fakeRow('R1', 0.2)], 'load', 10).ids).toEqual(['R1']);
  });
});

describe('limits as set in the group (Phase 7a design §2, Limits as set)', () => {
  /** PS1 at 9 V with a 10 mA limit into 100 Ω: it wants 90 mA, so it holds 10 mA (CC). */
  const cc = () =>
    circuit()
      .part('PS1', 'bench-supply-15v', { '+': 'top+:1', '-': 'top-:1' })
      .part('R1', 'resistor-100', { '1': 'top+:10', '2': 'top-:10' })
      .build();
  const inputs = { PS1: { voltage: 9, limit: 0.01 } };
  const snap = (doc: CircuitDocument) =>
    solveDoc(doc, [
      ['PS1', 'voltage', 9],
      ['PS1', 'limit', 0.01],
    ]);

  it('REQ-INS-013, REQ-CMP-019: a bench supply in CC loads 100% of its limit as set, not 1% of 1 A', () => {
    const doc = cc();
    const v = groupRows({
      doc,
      catalog: testCatalog,
      set: all(doc),
      running: true,
      snapshot: snap(doc),
      damage: {},
      inputs,
    });
    const ps = row(v.rows, 'PS1');
    expect(ps.live?.load).toMatchObject({ key: 'current', max: '10 mA', level: 'warn' });
    expect(ps.live?.load?.fraction).toBeGreaterThan(0.98);
    expect(ps.live?.load?.fraction).toBeLessThanOrEqual(1);
  });

  it('REQ-INS-013, REQ-CMP-019: with no inputs given, the supply reads against its default limit', () => {
    const doc = cc();
    const v = view(doc, all(doc), { snapshot: snap(doc) });
    expect(row(v.rows, 'PS1').live?.load?.max).toBe('500 mA');
  });
});
