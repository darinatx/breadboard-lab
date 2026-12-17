import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { sampleLesson, sampleStepsLesson } from '../../tests/helpers/sampleLesson.ts';
import { testCatalog } from '../../tests/helpers/testCatalog.ts';
import {
  errorText,
  ghostDocument,
  ghostOf,
  parseDocument,
  parseIndex,
  parseLesson,
} from './load.ts';
import type { Lesson, Objective } from './schema.ts';

const errors = (json: unknown, fileId?: string) => {
  const r = parseLesson(json, testCatalog, fileId);
  return r.ok ? [] : r.error.map(errorText);
};
const edit = (f: (l: ReturnType<typeof sampleLesson>) => void) => {
  const l = sampleLesson();
  f(l);
  return l;
};

describe('lesson loader', () => {
  it('REQ-LES-003: a valid lesson loads', () => {
    expect(errors(sampleLesson(), 'test-first-light')).toEqual([]);
  });

  it('REQ-LES-003: each problem is named by its field', () => {
    expect(errors(sampleLesson(), 'other-name')).toEqual([
      'id: must equal the file name "other-name"',
    ]);
    expect(errors(edit((l) => (l.bin[0]!.defId = 'led-purple')))).toEqual([
      'bin[0].defId: unknown part "led-purple"',
    ]);
    expect(
      errors(
        edit(
          (l) =>
            (l.objectives[0]!.check = {
              kind: 'part-state',
              role: 'LED3',
              state: 'lit',
              value: true,
            }),
        ),
      ),
    ).toEqual(['objectives[0].check.role: no role "LED3"']);
    expect(errors(edit((l) => (l.hints[1]!.text = 'Look at [R9]')))).toEqual([
      'hints[1].text: no role "R9"',
    ]);
    expect(errors(edit((l) => (l.roles['LED1'] = { kind: 'lamp' })))).toEqual([
      'roles.LED1.kind: unknown part kind "lamp"',
    ]);
    expect(errors(edit((l) => (l.start.locked = ['B1', 'W1'])))).toEqual([
      'roles.R1.part: "R1" must be locked',
    ]);
    expect(errors(edit((l) => (l.start.locked = ['B1', 'R1', 'W1', 'X9'])))).toEqual([
      'start.locked[3]: no part or wire "X9" in the start circuit',
    ]);
    expect(
      errors(
        edit((l) => {
          l.start.doc.parts['R1']!.pinHoles = { '1': 'a1' };
        }),
      ),
    ).toEqual(['start.doc.parts.R1.pinHoles: needs exactly the pins 1, 2']);
    expect(
      errors(
        edit((l) => {
          l.objectives.push({
            id: 'lit',
            text: 'Again',
            check: {
              kind: 'range',
              quantity: 'voltage',
              plus: 'R1.3',
              minus: 'R1.2',
              min: 2,
              max: 1,
            },
          });
        }),
      ),
    ).toEqual([
      'objectives[1].id: duplicate id "lit"',
      'objectives[1].check.min: min 2 is above max 1',
      'objectives[1].check.plus: Resistor has no pin "3" (has 1, 2)',
    ]);
  });

  it('REQ-LES-003: conditional inputs must exist and each case gives one value per input', () => {
    const l = edit((x) => {
      x.roles['S1'] = { kind: 'pushbutton' };
      x.objectives[0]!.check = {
        kind: 'conditional',
        inputs: [{ role: 'S1', key: 'held' }],
        cases: [{ values: [true, false], then: { kind: 'no-damage' } }],
      };
    });
    expect(errors(l)).toEqual([
      'objectives[0].check.inputs[0].key: Pushbutton has no input "held"',
      'objectives[0].check.cases[0].values: needs 1 value(s), one per input',
    ]);
  });

  it('REQ-LES-005: reserved objective kinds are rejected as not available yet', () => {
    const l = JSON.parse(JSON.stringify(sampleLesson()));
    l.objectives[0].check = { kind: 'frequency', role: 'LED1', minHz: 1, maxHz: 2 };
    expect(errors(l)).toEqual([
      'objectives[0].check.kind: "frequency" objectives are not available yet',
    ]);
  });

  it('REQ-LES-003: random JSON and random edits never throw', () => {
    fc.assert(
      fc.property(fc.jsonValue(), (v) => {
        expect(() => parseLesson(v, testCatalog)).not.toThrow();
        expect(() => parseIndex(v)).not.toThrow();
      }),
      { numRuns: 300 },
    );
    const base = JSON.stringify(sampleLesson());
    fc.assert(
      fc.property(fc.nat(base.length - 1), fc.string({ maxLength: 3 }), (i, s) => {
        let v: unknown;
        try {
          v = JSON.parse(base.slice(0, i) + s + base.slice(i + 1));
        } catch {
          return;
        }
        expect(() => parseLesson(v, testCatalog)).not.toThrow();
      }),
      { numRuns: 300 },
    );
  });

  it('REQ-LES-003: the index lists each lesson once', () => {
    expect(
      parseIndex({ chapters: [{ chapter: 1, title: 'Basics', lessons: ['a', 'b'] }] }).ok,
    ).toBe(true);
    const r = parseIndex({ chapters: [{ chapter: 1, title: 'Basics', lessons: ['a', 'a'] }] });
    expect(r.ok ? [] : r.error.map(errorText)).toEqual([
      'chapters[0].lessons[1]: "a" is listed twice',
    ]);
  });

  it('REQ-LES-013: the ghost document is the start circuit plus the ghost parts', () => {
    const d = ghostDocument(sampleLesson());
    expect(Object.keys(d.parts).sort()).toEqual(['B1', 'G1', 'R1']);
    expect(Object.keys(d.wires)).toEqual(['W1']);
  });
});

describe('steps lessons (amendment 1)', () => {
  const steps = (f: (l: Lesson) => void = () => {}) => {
    const l = sampleStepsLesson();
    f(l);
    return l;
  };

  it('REQ-LES-020, REQ-LES-022, REQ-LES-023: a steps lesson with step kinds, marks, tips and figures loads', () => {
    expect(errors(steps(), 'test-steps')).toEqual([]);
    expect(ghostOf(steps())).toBeNull();
    expect(ghostOf(sampleLesson())?.parts[0]?.id).toBe('G1');
  });

  it('REQ-LES-022: step kinds, tips, marks and figures are refused outside a steps lesson', () => {
    expect(errors(steps((l) => (l.mode = 'checklist')))).toEqual([
      'objectives[0].check.kind: "info" is only for steps lessons',
      'objectives[1].check.kind: "point" is only for steps lessons',
      'objectives[1].tip: only for steps lessons',
      'objectives[1].marks: only for steps lessons',
      'objectives[2].check.kind: "action" is only for steps lessons',
      'objectives[2].marks: only for steps lessons',
      'objectives[3].marks: only for steps lessons',
      'hints: a checklist lesson needs three hints',
    ]);
  });

  it("REQ-LES-022: step kinds can't be nested", () => {
    const e = errors(
      steps(
        (l) =>
          (l.objectives[3]!.check = {
            kind: 'all',
            of: [{ kind: 'point', hole: 'c10' } as unknown as Objective],
          }),
      ),
    );
    expect(e.length).toBeGreaterThan(0);
    expect(e[0]).toMatch(/^objectives\[3\]\.check/);
  });

  it('REQ-LES-021, REQ-LES-023, REQ-LES-024: marks, figures and damaged steps name real roles and rows', () => {
    expect(
      errors(
        steps((l) => {
          l.objectives[3]!.marks = { roles: ['LED9'] };
          l.objectives[2]!.check = { kind: 'damaged', role: 'LED7' };
          l.introFigure = { rows: [12, 3], labels: [] };
        }),
      ),
    ).toEqual([
      'introFigure.rows: the first row must not be after the last',
      'objectives[2].check.role: no role "LED7"',
      'objectives[3].marks.roles[0]: no role "LED9"',
    ]);
    expect(
      errors(
        steps((l) => {
          l.objectives[0]!.figure = {
            rows: [1, 70],
            labels: Array.from({ length: 7 }, () => ({ target: 'a1', text: 'x' })),
          };
        }),
      ),
    ).toEqual([
      'objectives[0].figure.rows[1]: 70 is outside 1…63',
      'objectives[0].figure.labels: allows at most 6 item(s), has 7',
    ]);
  });
});

describe('layout fields (Phase 5b §3)', () => {
  it('REQ-LAY-006, REQ-LAY-007: documents load with or without bodySide and routed', () => {
    const base = {
      schemaVersion: 1,
      board: { splitRails: false },
      parts: {
        p1: {
          id: 'p1',
          defId: 'led-red',
          label: 'LED1',
          rotation: 0,
          pinHoles: { anode: 'e5', cathode: 'e6' },
        },
      },
      wires: { w1: { id: 'w1', from: 'a1', to: 'a9', color: 'green', bendPoints: [] } },
    };
    expect(parseDocument(base, testCatalog).ok).toBe(true);
    const marked = structuredClone(base) as typeof base & Record<string, never>;
    Object.assign(marked.parts.p1, { bodySide: -1 });
    Object.assign(marked.wires.w1, { routed: true });
    const r = parseDocument(marked, testCatalog);
    expect(r.ok && r.value.parts.p1?.bodySide).toBe(-1);
    expect(r.ok && r.value.wires.w1?.routed).toBe(true);
    Object.assign(marked.parts.p1, { bodySide: 2 });
    expect(parseDocument(marked, testCatalog).ok).toBe(false);
  });
});
