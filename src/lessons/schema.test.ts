import { readFileSync } from 'node:fs';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { lessonJsonSchema, lessonSchema, objectiveSchema } from './schema.ts';
import {
  arr,
  lit,
  num,
  obj,
  opt,
  ref,
  str,
  union,
  validate,
  type Schema,
} from '../core/schemaKit.ts';

const issues = <T>(s: Schema<T>, v: unknown) => {
  const r = validate(s, v);
  return r.ok ? [] : r.error.map((i) => `${i.path}: ${i.message}`);
};

describe('schema kit', () => {
  it('REQ-LES-001: reports each problem with its field path', () => {
    const s = obj({ a: num({ min: 0 }), b: arr(obj({ c: lit('x', 'y') })), d: opt(str()) });
    expect(issues(s, { a: 1, b: [{ c: 'x' }] })).toEqual([]);
    expect(issues(s, { a: -1, b: [{ c: 'z' }], e: 1 })).toEqual([
      'a: -1 is outside 0…∞',
      'b[0].c: expected "x" or "y", got "z"',
      'e: is not a known field',
    ]);
    expect(issues(s, { b: [] })).toEqual(['a: is required']);
    expect(issues(s, null)).toEqual([': expected an object, got null']);
  });

  it('REQ-LES-001: a union reports the closest option, and refs can recurse', () => {
    type T = { k: 'leaf'; n: number } | { k: 'node'; of: T[] };
    const t: Schema<T> = ref('T', () =>
      union(obj({ k: lit('leaf'), n: num() }), obj({ k: lit('node'), of: arr(t) })),
    );
    expect(issues(t, { k: 'node', of: [{ k: 'leaf', n: 1 }] })).toEqual([]);
    expect(issues(t, { k: 'node', of: [{ k: 'leaf' }] })).toEqual(['of[0].n: is required']);
  });

  it('REQ-LES-003: validating random JSON never throws', () => {
    fc.assert(
      fc.property(fc.jsonValue(), (v) => {
        expect(() => validate(lessonSchema, v)).not.toThrow();
        expect(() => validate(objectiveSchema, v)).not.toThrow();
      }),
      { numRuns: 500 },
    );
  });
});

describe('lesson schema', () => {
  it('REQ-LES-001: the checked-in lesson.schema.json matches the declaration (run npm run lessons:schema)', () => {
    const onDisk = JSON.parse(
      readFileSync(new URL('./lesson.schema.json', import.meta.url), 'utf8'),
    );
    expect(onDisk).toEqual(lessonJsonSchema());
  });

  it('REQ-LES-005: objectives of every kind validate, and a missing bound is named', () => {
    const good = [
      { kind: 'part-state', role: 'LED1', state: 'lit', value: true },
      { kind: 'range', quantity: 'current', role: 'LED1', min: 0.005, max: 0.01 },
      { kind: 'range', quantity: 'voltage', plus: 'R1.a', minus: 'R1.b', min: 1, max: 2 },
      { kind: 'meter-reading', mode: 'V', min: 8.8, max: 9.1 },
      { kind: 'connection', relation: 'series', roles: ['R1', 'LED1'] },
      { kind: 'connection', relation: 'same-node', pins: ['R1.b', 'LED1.anode'] },
      {
        kind: 'conditional',
        inputs: [{ role: 'S1', key: 'pressed' }],
        cases: [
          { values: [true], then: { kind: 'part-state', role: 'LED1', state: 'lit', value: true } },
        ],
      },
      { kind: 'no-damage' },
      { kind: 'all', of: [{ kind: 'no-damage' }] },
    ];
    for (const o of good) expect(issues(objectiveSchema, o)).toEqual([]);
    expect(
      issues(objectiveSchema, { kind: 'range', quantity: 'current', role: 'LED1', min: 0 }),
    ).toEqual(['max: is required']);
  });
});
