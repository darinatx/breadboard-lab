/**
 * Lesson loader and validator (Phase 5 design §4, §6; REQ-LES-003): the schema first,
 * then the checks a schema can't express (catalog, roles, pins, inputs). Never throws.
 */
import type { Catalog, PartDef } from '../catalog/index.ts';
import type { CircuitDocument } from '../circuit/document.ts';
import { err, ok, type Result } from '../core/result.ts';
import {
  documentSchema,
  indexSchema,
  lessonSchema,
  RESERVED_OBJECTIVE_KINDS,
  STEP_CHECK_KINDS,
  type ChapterIndex,
  type Check,
  type Figure,
  type Ghost,
  type Lesson,
} from './schema.ts';
import { validate, type SchemaIssue } from '../core/schemaKit.ts';
import { rolesIn } from './text.ts';

export type LessonError = SchemaIssue;

/** Finds reserved objective kinds anywhere in the raw JSON, with their paths. */
function reservedKinds(v: unknown, path: string, out: LessonError[]): void {
  if (Array.isArray(v)) v.forEach((x, i) => reservedKinds(x, `${path}[${i}]`, out));
  else if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>;
    if ((RESERVED_OBJECTIVE_KINDS as readonly unknown[]).includes(o['kind']))
      out.push({
        path: path ? `${path}.kind` : 'kind',
        message: `"${String(o['kind'])}" objectives are not available yet`,
      });
    for (const [k, x] of Object.entries(o)) reservedKinds(x, path ? `${path}.${k}` : k, out);
  }
}

/** Walks an objective tree with the path of each node. */
function walk(o: Check, path: string, f: (o: Check, path: string) => void): void {
  f(o, path);
  if (o.kind === 'all' || o.kind === 'any') o.of.forEach((x, i) => walk(x, `${path}.of[${i}]`, f));
  if (o.kind === 'conditional')
    o.cases.forEach((c, i) => walk(c.then, `${path}.cases[${i}].then`, f));
}

/** The part kind of a defId, or null. */
const kindOf = (catalog: Catalog, defId: string): PartDef | null => {
  const e = catalog.variant(defId);
  return e.ok ? e.value.def : null;
};

/** Document checks beyond its shape: ids, known parts, real pin names. */
export function checkDocument(doc: CircuitDocument, catalog: Catalog, path: string): LessonError[] {
  const out: LessonError[] = [];
  for (const [key, p] of Object.entries(doc.parts)) {
    const at = `${path}.parts.${key}`;
    if (p.id !== key) out.push({ path: `${at}.id`, message: `must equal its key "${key}"` });
    const def = kindOf(catalog, p.defId);
    if (!def) {
      out.push({ path: `${at}.defId`, message: `unknown part "${p.defId}"` });
      continue;
    }
    const pins = def.pins.map((x) => x.id).sort();
    if (JSON.stringify(Object.keys(p.pinHoles).sort()) !== JSON.stringify(pins))
      out.push({ path: `${at}.pinHoles`, message: `needs exactly the pins ${pins.join(', ')}` });
  }
  for (const [key, w] of Object.entries(doc.wires))
    if (w.id !== key)
      out.push({ path: `${path}.wires.${key}.id`, message: `must equal its key "${key}"` });
  return out;
}

/** The tier-3 ghost, or null in a lesson without hints (design §10.3). */
export const ghostOf = (lesson: Lesson): Ghost | null =>
  lesson.hints.length === 3 ? lesson.hints[2].ghost : null;

/** The starting document with the tier-3 ghost added: one working layout (REQ-LES-013). */
export function ghostDocument(lesson: Lesson): CircuitDocument {
  const { doc } = lesson.start;
  const ghost = ghostOf(lesson) ?? { parts: [], wires: [] };
  return {
    ...doc,
    parts: { ...doc.parts, ...Object.fromEntries(ghost.parts.map((p) => [p.id, p])) },
    wires: { ...doc.wires, ...Object.fromEntries(ghost.wires.map((w) => [w.id, w])) },
  };
}

function semanticChecks(lesson: Lesson, catalog: Catalog, fileId?: string): LessonError[] {
  const out: LessonError[] = [];
  const doc = lesson.start.doc;
  if (fileId !== undefined && lesson.id !== fileId)
    out.push({ path: 'id', message: `must equal the file name "${fileId}"` });

  out.push(...checkDocument(doc, catalog, 'start.doc'));
  for (const [i, id] of lesson.start.locked.entries())
    if (!doc.parts[id] && !doc.wires[id])
      out.push({
        path: `start.locked[${i}]`,
        message: `no part or wire "${id}" in the start circuit`,
      });

  // Roles: a known kind; a locked part of that kind.
  const roleDef = new Map<string, PartDef>();
  for (const [name, r] of Object.entries(lesson.roles)) {
    const def = catalog.def(r.kind);
    if (!def.ok) {
      out.push({ path: `roles.${name}.kind`, message: `unknown part kind "${r.kind}"` });
      continue;
    }
    roleDef.set(name, def.value);
    if (r.part !== undefined) {
      const placed = doc.parts[r.part];
      if (!placed)
        out.push({
          path: `roles.${name}.part`,
          message: `no part "${r.part}" in the start circuit`,
        });
      else {
        if (kindOf(catalog, placed.defId)?.kind !== r.kind)
          out.push({ path: `roles.${name}.part`, message: `"${r.part}" is not a ${r.kind}` });
        if (!lesson.start.locked.includes(r.part))
          out.push({ path: `roles.${name}.part`, message: `"${r.part}" must be locked` });
      }
    }
  }
  const needRole = (name: string, path: string): PartDef | null => {
    const d = roleDef.get(name);
    if (!d && !(name in lesson.roles)) out.push({ path, message: `no role "${name}"` });
    return d ?? null;
  };
  const needPin = (ref: string, path: string) => {
    const [name = '', pin = ''] = ref.split('.');
    const d = needRole(name, path);
    if (d && !d.pins.some((p) => p.id === pin))
      out.push({
        path,
        message: `${d.name} has no pin "${pin}" (has ${d.pins.map((p) => p.id).join(', ')})`,
      });
  };

  // Bin and ghost parts must exist.
  lesson.bin.forEach((b, i) => {
    if (!kindOf(catalog, b.defId))
      out.push({ path: `bin[${i}].defId`, message: `unknown part "${b.defId}"` });
  });
  const steps = lesson.mode === 'steps';
  const checkFigure = (f: Figure | undefined, path: string) => {
    if (f && f.rows[0] > f.rows[1])
      out.push({ path: `${path}.rows`, message: 'the first row must not be after the last' });
  };
  checkFigure(lesson.introFigure, 'introFigure');
  const ghost = ghostOf(lesson) ?? { parts: [], wires: [] };
  ghost.parts.forEach((p, i) => {
    if (doc.parts[p.id])
      out.push({
        path: `hints[2].ghost.parts[${i}].id`,
        message: `"${p.id}" is already in the start circuit`,
      });
  });
  const ghostOnly: CircuitDocument = {
    ...doc,
    parts: Object.fromEntries(ghost.parts.map((p) => [p.id, p])),
    wires: Object.fromEntries(ghost.wires.map((w) => [w.id, w])),
  };
  out.push(...checkDocument(ghostOnly, catalog, 'hints[2].ghost'));

  // Objectives.
  const ids = new Set<string>();
  lesson.objectives.forEach((g, i) => {
    if (ids.has(g.id)) out.push({ path: `objectives[${i}].id`, message: `duplicate id "${g.id}"` });
    ids.add(g.id);
    const at = `objectives[${i}]`;
    if (!steps && (STEP_CHECK_KINDS as readonly string[]).includes(g.check.kind))
      out.push({
        path: `${at}.check.kind`,
        message: `"${g.check.kind}" is only for steps lessons`,
      });
    walk(g.check, `${at}.check`, (o, path) => {
      if (o.kind === 'damaged') needRole(o.role, `${path}.role`);
      if ((o.kind === 'range' || o.kind === 'meter-reading') && o.min > o.max)
        out.push({ path: `${path}.min`, message: `min ${o.min} is above max ${o.max}` });
      if (o.kind === 'part-state' || (o.kind === 'range' && o.quantity === 'current'))
        needRole(o.role, `${path}.role`);
      if (o.kind === 'range' && o.quantity === 'voltage') {
        needPin(o.plus, `${path}.plus`);
        needPin(o.minus, `${path}.minus`);
      }
      if (o.kind === 'connection') {
        if (o.relation === 'same-node') o.pins.forEach((p, j) => needPin(p, `${path}.pins[${j}]`));
        else o.roles.forEach((r, j) => needRole(r, `${path}.roles[${j}]`));
      }
      if (o.kind === 'conditional') {
        o.inputs.forEach((inp, j) => {
          const d = needRole(inp.role, `${path}.inputs[${j}].role`);
          if (d && !(d.inputs ?? []).some((x) => x.key === inp.key))
            out.push({
              path: `${path}.inputs[${j}].key`,
              message: `${d.name} has no input "${inp.key}"`,
            });
        });
        o.cases.forEach((c, j) => {
          if (c.values.length !== o.inputs.length)
            out.push({
              path: `${path}.cases[${j}].values`,
              message: `needs ${o.inputs.length} value(s), one per input`,
            });
        });
      }
    });
    for (const k of ['tip', 'marks', 'figure'] as const)
      if (!steps && g[k] !== undefined)
        out.push({ path: `${at}.${k}`, message: 'only for steps lessons' });
    g.marks?.roles?.forEach((r, j) => needRole(r, `${at}.marks.roles[${j}]`));
    checkFigure(g.figure, `${at}.figure`);
  });
  if (!steps && lesson.hints.length !== 3)
    out.push({ path: 'hints', message: 'a checklist lesson needs three hints' });

  // Roles named in text.
  const texts: [string, string][] = [
    ['intro', lesson.intro],
    ['recap', lesson.recap],
    ...lesson.hints.map((h, i): [string, string] => [`hints[${i}].text`, h.text]),
    ...lesson.objectives.map((g, i): [string, string] => [`objectives[${i}].text`, g.text]),
    ...lesson.objectives.flatMap((g, i): [string, string][] =>
      g.tip ? [[`objectives[${i}].tip`, g.tip]] : [],
    ),
  ];
  for (const [path, t] of texts) for (const r of rolesIn(t)) needRole(r, path);
  return out;
}

/** Parses and checks one lesson file (REQ-LES-003). `fileId`: the file name without `.json`. */
export function parseLesson(
  json: unknown,
  catalog: Catalog,
  fileId?: string,
): Result<Lesson, LessonError[]> {
  const reserved: LessonError[] = [];
  reservedKinds(json, '', reserved);
  if (reserved.length) return err(reserved);
  const shape = validate(lessonSchema, json);
  if (!shape.ok) return shape;
  const problems = semanticChecks(shape.value, catalog, fileId);
  return problems.length ? err(problems) : ok(shape.value);
}

/** Parses the chapter index (REQ-LES-003). */
export function parseIndex(json: unknown): Result<ChapterIndex, LessonError[]> {
  const r = validate(indexSchema, json);
  if (!r.ok) return r;
  const seen = new Set<string>();
  const out: LessonError[] = [];
  r.value.chapters.forEach((c, i) =>
    c.lessons.forEach((id, j) => {
      if (seen.has(id))
        out.push({ path: `chapters[${i}].lessons[${j}]`, message: `"${id}" is listed twice` });
      seen.add(id);
    }),
  );
  return out.length ? err(out) : r;
}

/** Parses a circuit document fixture (tests, ghost). */
export function parseDocument(
  json: unknown,
  catalog: Catalog,
): Result<CircuitDocument, LessonError[]> {
  const r = validate(documentSchema, json);
  if (!r.ok) return r;
  const problems = checkDocument(r.value, catalog, '');
  return problems.length ? err(problems) : ok(r.value);
}

/** "objectives[2].role: no role "LED3"" — the first line the lesson list shows. */
export const errorText = (e: LessonError): string =>
  e.path ? `${e.path}: ${e.message}` : e.message;
