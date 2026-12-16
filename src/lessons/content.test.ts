/**
 * Every shipped lesson loads, and its solution fixtures pass while its near-miss fixtures
 * don't, through the real engine (REQ-LES-003, 008, 018; GAC-4).
 */
import { describe, expect, it } from 'vitest';
import { runLesson, type Fixture } from '../../tests/helpers/lessonHarness.ts';
import { testCatalog } from '../../tests/helpers/testCatalog.ts';
import { createBoard } from '../board/board.ts';
import { positionOf, railX } from '../board/geometry.ts';
import { parseHoleKey } from '../board/keys.ts';
import { errorText, ghostDocument, ghostOf, parseIndex, parseLesson } from './load.ts';
import { recapValues } from './recap.ts';
import { STEP_CHECK_KINDS } from './schema.ts';
import { plainText } from './text.ts';
import type { Lesson } from './schema.ts';

const files = import.meta.glob<unknown>('../../content/lessons/*.json', {
  eager: true,
  import: 'default',
});
const fixtures = import.meta.glob<Fixture>('../../tests/fixtures/lessons/*/*.json', {
  eager: true,
  import: 'default',
});
const nameOf = (path: string) =>
  path
    .split('/')
    .pop()!
    .replace(/\.json$/, '');

const indexJson = files['../../content/lessons/index.json'];
const lessonFiles = Object.entries(files).filter(([p]) => !p.endsWith('/index.json'));
const lessons: Lesson[] = [];
for (const [path, json] of lessonFiles) {
  const r = parseLesson(json, testCatalog, nameOf(path));
  if (r.ok) lessons.push(r.value);
}
const fixturesOf = (id: string) =>
  Object.entries(fixtures)
    .filter(([p]) => p.includes(`/lessons/${id}/`))
    .map(([p, f]) => ({ name: nameOf(p), ...f }));

describe('lesson content', () => {
  it('REQ-LES-003: the index and every lesson file load without errors', () => {
    const index = parseIndex(indexJson);
    expect(index.ok ? [] : index.error.map(errorText)).toEqual([]);
    for (const [path, json] of lessonFiles) {
      const r = parseLesson(json, testCatalog, nameOf(path));
      expect(r.ok ? [] : r.error.map(errorText), path).toEqual([]);
    }
    const listed = index.ok ? index.value.chapters.flatMap((c) => c.lessons) : [];
    expect(listed.sort()).toEqual(lessonFiles.map(([p]) => nameOf(p)).sort());
    if (index.ok)
      for (const c of index.value.chapters)
        c.lessons.forEach((id, i) => {
          const l = lessons.find((x) => x.id === id);
          expect(l?.chapter, id).toBe(c.chapter);
          expect(l?.order, id).toBe(i + 1);
        });
  });

  it('REQ-LES-018: ships the 19 lessons of Chapters 1–4, in order', () => {
    const index = parseIndex(indexJson);
    expect(index.ok && index.value.chapters.map((c) => [c.chapter, c.lessons.length])).toEqual([
      [1, 8],
      [2, 4],
      [3, 3],
      [4, 4],
    ]);
    const ch1 = index.ok ? index.value.chapters[0]!.lessons : [];
    expect(ch1.map((id) => lessons.find((l) => l.id === id)?.title)).toEqual([
      'Meet the breadboard',
      'Close the loop',
      'Which way round?',
      'Your first light',
      'Why the resistor?',
      'Power rails',
      'Jumper wires',
      'From scratch',
    ]);
    // Chapter 1 and the first meter lessons are guided steps; the rest are checklists.
    expect(
      lessons
        .filter((l) => l.mode === 'steps')
        .map((l) => l.id)
        .sort(),
    ).toEqual([...ch1.slice(0, 7), 'ch2-01-measuring-volts', 'ch2-02-measuring-amps'].sort());
    expect(lessons.map((l) => l.title).sort()).toEqual(
      [
        'Meet the breadboard',
        'Close the loop',
        'Which way round?',
        'Why the resistor?',
        'Your first light',
        'Jumper wires',
        'Power rails',
        'From scratch',
        'Measuring volts',
        'Measuring amps',
        'Choosing a resistor',
        'Bright but safe',
        'Resistors in series',
        'LEDs in series',
        'LEDs in parallel',
        'Push to light',
        'On and off',
        'Either button (OR)',
        'Both buttons (AND)',
      ].sort(),
    );
  });

  it('REQ-LES-025: intros, steps and tips stay short enough for beginners', () => {
    const words = (t: string) => plainText(t).split(/\s+/).filter(Boolean).length;
    for (const l of lessons) {
      expect(words(l.intro), `${l.id} intro`).toBeLessThanOrEqual(90);
      for (const g of l.objectives) {
        expect(words(g.text), `${l.id} ${g.id}`).toBeLessThanOrEqual(40);
        if (g.tip) expect(words(g.tip), `${l.id} ${g.id} tip`).toBeLessThanOrEqual(20);
      }
    }
  });

  it('REQ-LES-025: names board places without top, bottom, left or right', () => {
    // The board turns with the screen, so these words point the wrong way on a phone.
    // "left" alone is allowed ("the 7 V left after the LED"), as a direction it comes with a noun.
    const direction =
      /\b(top|bottom)\b|\b(left|right)(-hand)?\s+(end|side|edge|half|rails?|column)\b|\b(on|to|at) the (left|right)\b/i;
    for (const l of lessons) {
      const figures = [l.introFigure, ...l.objectives.map((g) => g.figure)];
      const texts = [
        l.intro,
        l.recap,
        ...l.objectives.flatMap((g) => [g.text, g.tip ?? '']),
        ...l.hints.map((h) => h.text),
        ...figures.flatMap((f) => f?.labels.map((x) => x.text) ?? []),
      ];
      for (const t of texts)
        expect(plainText(t).replace(/\b(top|bottom)[+-](:\d+)?/g, ''), l.id).not.toMatch(direction);
    }
  });

  it('REQ-LES-025: wires, probes and marks from a row to a rail run straight across', () => {
    // Rail holes come in groups of five with a gap, so a row beside a gap uses the next hole.
    const railXs = new Set(Array.from({ length: 60 }, (_, i) => railX(i + 1)));
    const level = (a: string, b: string) => {
      const [p, q] = [parseHoleKey(a), parseHoleKey(b)];
      if (!p.ok || !q.ok || p.value.kind === q.value.kind) return true;
      const [strip, rail] = p.value.kind === 'strip' ? [p.value, q.value] : [q.value, p.value];
      if (strip.kind !== 'strip' || rail.kind !== 'rail') return true;
      const dx = Math.abs(railX(rail.index) - strip.row);
      return dx === 0 || (dx === 1 && !railXs.has(strip.row));
    };
    for (const l of lessons) {
      const ghost = l.hints[2]?.ghost;
      const pairs: [string, string, string][] = [
        ...Object.values(l.start.doc.wires).map(
          (w) => [w.from, w.to, 'start wire'] as [string, string, string],
        ),
        ...(ghost?.wires ?? []).map(
          (w) => [w.from, w.to, 'ghost wire'] as [string, string, string],
        ),
        ...(ghost?.meter
          ? [[ghost.meter.red, ghost.meter.black, 'ghost probes'] as [string, string, string]]
          : []),
        ...l.objectives.flatMap((g) =>
          g.marks?.holes?.length === 2
            ? [
                [g.marks.holes[0]!, g.marks.holes[1]!, `marks of ${g.id}`] as [
                  string,
                  string,
                  string,
                ],
              ]
            : [],
        ),
      ];
      for (const [a, b, what] of pairs)
        expect(level(a, b), `${l.id} ${what}: ${a} to ${b}`).toBe(true);
      // A marked rail hole is level with a row its step names ("row **10**") or marks.
      for (const g of l.objectives) {
        const marks = g.marks?.holes ?? [];
        const rows = [
          ...[...g.text.matchAll(/rows? \**(\d+)/g)].map((m) => Number(m[1])),
          ...marks.flatMap((h) => {
            const r = parseHoleKey(h);
            return r.ok && r.value.kind === 'strip' ? [r.value.row] : [];
          }),
        ];
        for (const h of marks) {
          const r = parseHoleKey(h);
          if (!r.ok || r.value.kind !== 'rail' || rows.length === 0) continue;
          expect(
            rows.some((row) => level(h, `a${row}`)),
            `${l.id} ${g.id}: ${h} is level with none of rows ${rows.join(', ')}`,
          ).toBe(true);
        }
      }
    }
  });

  it('REQ-LES-025: no starting wire runs over a hole the player is asked to use', () => {
    const at = (key: string) => {
      const r = parseHoleKey(key);
      return r.ok ? positionOf(r.value) : undefined;
    };
    // Distance from a hole to a straight wire, in hole spacings.
    const off = (
      p: { x: number; y: number },
      a: { x: number; y: number },
      b: { x: number; y: number },
    ) => {
      const [dx, dy] = [b.x - a.x, b.y - a.y];
      const t = Math.max(
        0,
        Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)),
      );
      return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
    };
    for (const l of lessons) {
      const ghost = l.hints[2]?.ghost;
      const asked = new Set([
        ...l.objectives.flatMap((g) => g.marks?.holes ?? []),
        ...(ghost?.parts ?? []).flatMap((p) => Object.values(p.pinHoles)),
        ...(ghost?.wires ?? []).flatMap((w) => [w.from, w.to]),
      ]);
      for (const w of Object.values(l.start.doc.wires)) {
        const [a, b] = [at(w.from), at(w.to)];
        if (!a || !b) continue;
        for (const h of asked) {
          if (!h) continue;
          const p = at(h);
          if (!p || h === w.from || h === w.to) continue;
          expect(off(p, a, b), `${l.id}: wire ${w.from}–${w.to} runs over ${h}`).toBeGreaterThan(
            0.4,
          );
        }
      }
    }
  });

  it('REQ-LES-025: names icon-only buttons with what they look like', () => {
    // On a wide screen the inspector shows these as icons only.
    const looks: Record<string, string> = { Delete: '(the trash can)', Flip: '(the ⇄ arrows)' };
    for (const l of lessons) {
      const texts = [
        l.intro,
        l.recap,
        ...l.objectives.flatMap((g) => [g.text, g.tip ?? '']),
        ...l.hints.map((h) => h.text),
      ];
      for (const t of texts)
        for (const [name, look] of Object.entries(looks))
          if (t.includes(`**${name}**`)) expect(t, l.id).toContain(`**${name}** ${look}`);
    }
  });

  it('REQ-LES-025: a step that waits for the meter to open asks for nothing more', () => {
    for (const l of lessons)
      for (const g of l.objectives)
        if (g.check.kind === 'action' && g.check.action === 'open-meter')
          expect(g.text, `${l.id} ${g.id}`).not.toMatch(/set it to|\*\*(V|A|Ω)\*\* mode|mode/i);
  });

  it("REQ-LES-025: never names a part's internal pins, like 1a or 2b", () => {
    for (const l of lessons)
      for (const t of [
        l.intro,
        l.recap,
        ...l.objectives.flatMap((g) => [g.text, g.tip ?? '']),
        ...l.hints.map((h) => h.text),
      ])
        expect(t, l.id).not.toMatch(/\b[12][ab]\b/);
  });

  it.each([
    ['pushbutton', /hold/i],
    ['slide-switch', /flip/i],
  ] as const)(
    'REQ-LES-025: the first lesson with a %s says how to use it, for touch and mouse',
    (kind, verb) => {
      const index = parseIndex(indexJson);
      if (!index.ok) throw new Error('index');
      const byId = new Map(lessons.map((l) => [l.id, l]));
      const first = index.value.chapters
        .flatMap((c) => c.lessons)
        .map((id) => byId.get(id))
        .find(
          (l) =>
            l &&
            [
              ...l.bin.map((b) => b.defId),
              ...Object.values(l.start.doc.parts).map((p) => p.defId),
            ].some((d) => d.startsWith(kind)),
        );
      expect(first).toBeDefined();
      if (!first) return;
      const said = [first.intro, ...first.objectives.map((g) => g.text)].join(' ');
      expect(said, first.id).toMatch(verb);
      expect(said, first.id).toMatch(/click/i);
      expect(said, first.id).toMatch(/touch/i);
    },
  );

  it('REQ-LES-025: the first lesson needing two buttons down at once says how to latch one', () => {
    const index = parseIndex(indexJson);
    if (!index.ok) throw new Error('index');
    const byId = new Map(lessons.map((l) => [l.id, l]));
    const first = index.value.chapters
      .flatMap((c) => c.lessons)
      .map((id) => byId.get(id))
      .find((l) =>
        l?.objectives.some(
          (g) =>
            g.check.kind === 'conditional' &&
            g.check.cases.some((c) => c.values.filter((v) => v === true).length >= 2),
        ),
      );
    expect(first).toBeDefined();
    if (!first) return;
    const said = [first.intro, ...first.objectives.map((g) => g.text)].join(' ');
    expect(said, first.id).toMatch(/double-click/i);
    expect(said, first.id).toMatch(/double-tap/i);
  });

  it('REQ-LES-025: a goal checking two inputs asks the player to try every case', () => {
    for (const l of lessons) {
      const two = l.objectives.some(
        (g) => g.check.kind === 'conditional' && g.check.inputs.length >= 2,
      );
      if (!two) continue;
      const said = [l.intro, ...l.objectives.map((g) => g.text)].join(' ');
      expect(said, l.id).toMatch(/\bboth\b/i);
      expect(said, l.id).toMatch(/\bneither\b/i);
    }
  });

  it('REQ-LES-025: names only resistor values the player has in that lesson', () => {
    const ohms = (n: string, k: string) => Math.round(Number(n) * (k ? 1000 : 1));
    for (const l of lessons) {
      const have = new Set(
        [...l.bin.map((b) => b.defId), ...Object.values(l.start.doc.parts).map((p) => p.defId)]
          .filter((d) => d.startsWith('resistor-'))
          .map((d) => Number(d.slice('resistor-'.length))),
      );
      const texts = [
        l.intro,
        l.recap,
        ...l.objectives.flatMap((g) => [g.text, g.tip ?? '']),
        ...l.hints.map((h) => h.text),
      ];
      for (const t of texts)
        // A worked-out result ("= 940 Ω") isn't a value to try.
        for (const m of t.matchAll(/(?<!= )(?<![\d.])(\d+(?:\.\d+)?)\s?(k?)Ω/g))
          expect(have.has(ohms(m[1] ?? '', m[2] ?? '')), `${l.id}: "${m[0]}" in "${t}"`).toBe(true);
    }
  });

  it("REQ-LES-025: rings mark one part's ends, and fade once a lesson builds without them", () => {
    for (const l of lessons)
      for (const g of l.objectives)
        expect(g.marks?.holes?.length ?? 0, `${l.id} ${g.id}`).toBeLessThanOrEqual(2);
    const index = parseIndex(indexJson);
    if (!index.ok) throw new Error('index');
    const byId = new Map(lessons.map((l) => [l.id, l]));
    const ringed = (l: Lesson) => l.objectives.some((g) => (g.marks?.holes?.length ?? 0) > 0);
    // The player places a part when a role's part isn't in the starting circuit.
    const builds = (l: Lesson) => {
      const there = new Set(Object.values(l.start.doc.parts).map((p) => p.label));
      return Object.keys(l.roles).some((role) => !there.has(role));
    };
    for (const c of index.value.chapters) {
      let faded: string | null = null;
      for (const id of c.lessons) {
        const l = byId.get(id);
        if (!l) continue;
        if (faded)
          expect(ringed(l), `${id} rings holes after ${faded} built without them`).toBe(false);
        else if (builds(l) && !ringed(l)) faded = id;
      }
    }
    // Chapter 1 builds without rings from lesson 1.6 on.
    expect(ringed(byId.get('ch1-03-power-rails')!)).toBe(false);
  });

  it('REQ-LES-025: a step checked by the circuit says to press Run', () => {
    for (const l of lessons.filter((x) => x.mode === 'steps'))
      for (const g of l.objectives)
        if (!(STEP_CHECK_KINDS as readonly string[]).includes(g.check.kind))
          expect(g.text, `${l.id} ${g.id}`).toMatch(/\*\*Run\*\*/);
  });

  it('REQ-LES-025: never says a backwards LED blocks all current', () => {
    // On 9 V a backwards LED breaks down past its 5 V limit and current flows (REQ-FAIL-005).
    const banned = /blocks? the current|blocked the current|one-way door|only flows one way/i;
    for (const l of lessons) {
      const texts = [l.intro, l.recap, ...l.objectives.map((g) => g.text)];
      for (const t of texts) expect(t, l.id).not.toMatch(banned);
    }
  });

  describe.each(lessons.map((l) => [l.id, l] as const))('%s', (_id, lesson) => {
    const fx = fixturesOf(lesson.id);
    const solutions = fx.filter((f) => f.kind === 'solution');
    const misses = fx.filter((f) => f.kind === 'near-miss');

    it('REQ-LES-008: has at least two distinct solutions and one near-miss', () => {
      expect(solutions.length).toBeGreaterThanOrEqual(2);
      expect(misses.length).toBeGreaterThanOrEqual(1);
      const added = (d: Fixture['doc'], m?: Fixture['meter'], e?: Fixture['events']) =>
        JSON.stringify(
          Object.values(d.parts)
            .filter((p) => !lesson.start.locked.includes(p.id))
            .map((p) => [p.defId, p.pinHoles]),
        ) +
        JSON.stringify(
          Object.values(d.wires)
            .filter((w) => !lesson.start.locked.includes(w.id))
            .map((w) => [w.from, w.to]),
        ) +
        JSON.stringify(m ?? null) +
        JSON.stringify(e ?? null);
      expect(new Set(solutions.map((s) => added(s.doc, s.meter, s.events))).size).toBe(
        solutions.length,
      );
    });

    it.each(fx.map((f) => [f.name, f] as const))(
      'REQ-LES-008: fixture %s keeps the locked parts and uses only the bin',
      (_n, f) => {
        // Parts and wires the fixture's events add count too (steps lessons).
        const adds = (f.events ?? []).flatMap((e) => ('add' in e ? [e.add] : []));
        const parts = [...Object.values(f.doc.parts), ...adds.flatMap((a) => a.parts ?? [])];
        const wires = [...Object.values(f.doc.wires), ...adds.flatMap((a) => a.wires ?? [])];
        for (const id of lesson.start.locked)
          expect(f.doc.parts[id] ?? f.doc.wires[id], id).toEqual(
            lesson.start.doc.parts[id] ?? lesson.start.doc.wires[id],
          );
        const counts = new Map<string, number>();
        for (const p of parts) {
          if (lesson.start.locked.includes(p.id) || lesson.start.doc.parts[p.id]) continue;
          counts.set(p.defId, (counts.get(p.defId) ?? 0) + 1);
        }
        for (const [defId, n] of counts) {
          const b = lesson.bin.find((x) => x.defId === defId);
          expect(b, `${defId} is not in the bin`).toBeDefined();
          if (b?.max !== undefined) expect(n, defId).toBeLessThanOrEqual(b.max);
        }
        if (wires.some((w) => !lesson.start.doc.wires[w.id])) expect(lesson.tools.wire).toBe(true);
        const metered = f.meter || f.events?.some((e) => 'meter' in e);
        if (metered) expect(lesson.tools.meter || lesson.start.meter !== undefined).toBe(true);
      },
    );

    it.each(solutions.map((f) => [f.name, f] as const))(
      'REQ-LES-008: solution %s completes',
      (_n, f) => {
        const r = runLesson(lesson, f.doc, f.meter, f.events);
        expect(r.state.objectives).toSatisfy((o: typeof r.state.objectives) =>
          Object.values(o).every((x) => x.ticked),
        );
        expect(r.complete).toBe(true);
        // REQ-LES-015: the recap's numbers all resolve for a real solution.
        const values = recapValues(lesson.recap, {
          doc: r.doc,
          board: createBoard(r.doc.board),
          catalog: testCatalog,
          snap: r.snap,
          binding: r.state.binding,
          inputs: {},
        });
        for (const [k, v] of Object.entries(values)) expect(v, k).not.toBeNull();
      },
    );

    it.each(misses.map((f) => [f.name, f] as const))(
      'REQ-LES-008: near-miss %s does not complete',
      (_n, f) => {
        expect(runLesson(lesson, f.doc, f.meter, f.events).complete).toBe(false);
      },
    );

    it.skipIf(!ghostOf(lesson) || lesson.mode !== 'steps')(
      "REQ-LES-013: a steps lesson's ghost is what one of its solutions adds",
      () => {
        const g = ghostOf(lesson)!;
        const part = (p: { defId: string; pinHoles: unknown }) =>
          JSON.stringify([p.defId, p.pinHoles]);
        const wire = (w: { from: string; to: string }) => `${w.from}>${w.to}`;
        const matches = solutions.some((f) => {
          const events = f.events ?? [];
          const adds = events.flatMap((e) => ('add' in e ? [e.add] : []));
          const parts = new Set(adds.flatMap((a) => a.parts ?? []).map(part));
          const wires = new Set(adds.flatMap((a) => a.wires ?? []).map(wire));
          const meters = events.flatMap((e) => ('meter' in e ? [JSON.stringify(e.meter)] : []));
          return (
            g.parts.every((p) => parts.has(part(p))) &&
            g.wires.every((w) => wires.has(wire(w))) &&
            (!g.meter || meters.includes(JSON.stringify(g.meter)))
          );
        });
        expect(matches).toBe(true);
      },
    );

    it.skipIf(!ghostOf(lesson) || lesson.mode === 'steps')(
      'REQ-LES-013: the ghost layout is a working solution',
      () => {
        const g = ghostOf(lesson)!;
        expect(
          runLesson(lesson, ghostDocument(lesson), g.meter ? { ...g.meter } : undefined).complete,
        ).toBe(true);
      },
    );
  });
});
