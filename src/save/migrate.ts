/**
 * Loading a circuit from text: size and depth guards, version detection, the migration chain,
 * the schema, and checks against the board and catalog (Phase 6 design §5.2; REQ-SAVE-004, 005,
 * 007). The same path serves localStorage, files and decoded links. Never throws. Pure.
 */
import { parseHoleKey } from '../board/keys.ts';
import type { Catalog } from '../catalog/index.ts';
import { normalizeInput } from '../catalog/inputs.ts';
import { WIRE_COLORS } from '../circuit/document.ts';
import { err, ok, type Result } from '../core/result.ts';
import { arr, bool, lit, num, obj, opt, record, str, union, validate } from '../core/schemaKit.ts';
import { BOARD, SAVE_FORMAT, SAVE_VERSION, saveFileSchema, type SaveFileV2 } from './format.ts';

export type LoadErrorCode =
  | 'too-big'
  | 'not-circuit'
  | 'newer'
  | 'too-many-boards'
  | 'unknown-part'
  | 'invalid'
  | 'incomplete';

export interface LoadError {
  code: LoadErrorCode;
  /** One player-facing sentence (REQ-SAVE-007). */
  message: string;
}

export const MAX_TEXT = 5 * 1024 * 1024;
export const LIMITS = { depth: 12, parts: 2000, wires: 4000, bends: 64, coord: 1000 } as const;

const fail = (code: LoadErrorCode, message: string): Result<never, LoadError> =>
  err({ code, message });
export const NOT_CIRCUIT = "This file isn't a Breadboard Lab circuit.";
export const NEWER = 'This circuit was made with a newer version of Breadboard Lab.';
export const TOO_MANY_BOARDS = 'This circuit uses more boards than this version supports.';
const damaged = (detail: string) => fail('invalid', `This circuit is damaged: ${detail}.`);

/** Version 1: today's in-memory document JSON, with no envelope. */
const hole = str({ minLength: 1 });
const point = obj({ x: num(), y: num() });
const v1Schema = obj({
  schemaVersion: lit(1),
  board: obj({ splitRails: bool() }),
  parts: record(
    obj({
      id: str({ minLength: 1 }),
      defId: str({ minLength: 1 }),
      label: str({ minLength: 1 }),
      rotation: lit(0, 90, 180, 270),
      pinHoles: record(union(hole, lit(null))),
      body: opt(point),
      bodySide: opt(lit(1, -1)),
    }),
  ),
  wires: record(
    obj({
      id: str({ minLength: 1 }),
      from: hole,
      to: hole,
      color: lit(...WIRE_COLORS),
      bendPoints: arr(point),
      routed: opt(bool()),
      route: opt(bool()),
    }),
  ),
});

type Raw = Record<string, unknown>;
interface Migration {
  from: number;
  /** Pure: version `from` → `from + 1`. May return an error for input it can't read. */
  run(v: unknown): Result<unknown, LoadError>;
}

/** Version 1 → 2: wrap the document, name it, put every position on board 1. */
export function migrate1to2(v: unknown, name = 'Imported circuit'): Result<unknown, LoadError> {
  const r = validate(v1Schema, v);
  if (!r.ok) return damaged(issueText(r.error[0]));
  const d = r.value;
  const at = (h: string) => ({ board: BOARD, hole: h });
  return ok({
    format: SAVE_FORMAT,
    version: 2,
    name,
    savedAt: new Date(0).toISOString(),
    boards: [{ n: BOARD, splitRails: d.board.splitRails }],
    parts: Object.values(d.parts).map((p) => ({
      id: p.id,
      defId: p.defId,
      label: p.label,
      rotation: p.rotation,
      pins: Object.fromEntries(
        Object.entries(p.pinHoles).map(([k, h]) => [k, h === null ? null : at(h)]),
      ),
      ...(p.body ? { body: { board: BOARD, x: p.body.x, y: p.body.y } } : {}),
      ...(p.bodySide !== undefined ? { bodySide: p.bodySide } : {}),
    })),
    wires: Object.values(d.wires).map((w) => ({
      id: w.id,
      from: at(w.from),
      to: at(w.to),
      color: w.color,
      bends: w.bendPoints.map((b) => ({ board: BOARD, x: b.x, y: b.y })),
      ...(w.routed !== undefined ? { routed: w.routed } : {}),
    })),
    inputs: {},
    meter: { mode: 'off', red: null, black: null },
  });
}

/** Ordered: index i takes version i + 1 to i + 2 (REQ-SAVE-004). */
export const MIGRATIONS: readonly Migration[] = [{ from: 1, run: (v) => migrate1to2(v) }];

const issueText = (i: { path: string; message: string } | undefined) =>
  i ? `${i.path || 'the file'} ${i.message}` : 'unknown problem';

/** Refuses deep nesting and huge arrays before anything walks the value (REQ-SAVE-007). */
function guard(v: unknown): string | null {
  const stack: [unknown, number][] = [[v, 0]];
  let nodes = 0;
  while (stack.length) {
    const [x, depth] = stack.pop() as [unknown, number];
    if (x === null || typeof x !== 'object') continue;
    if (depth > LIMITS.depth) return 'it is nested too deeply';
    if (++nodes > 200_000) return 'it is too large';
    const children = Array.isArray(x) ? x : Object.values(x as Raw);
    for (const c of children) stack.push([c, depth + 1]);
  }
  const o = v as Raw;
  const count = (k: string) => {
    const c = o[k];
    return Array.isArray(c) ? c.length : c && typeof c === 'object' ? Object.keys(c).length : 0;
  };
  if (count('parts') > LIMITS.parts) return `it has more than ${LIMITS.parts} parts`;
  if (count('wires') > LIMITS.wires) return `it has more than ${LIMITS.wires} wires`;
  return null;
}

/** The file's version: 1 for a bare document, else its `version`; null if not a circuit. */
function versionOf(v: Raw): number | null {
  if (v['format'] === undefined && v['schemaVersion'] === 1) return 1;
  if (v['format'] !== SAVE_FORMAT) return null;
  const n = v['version'];
  return typeof n === 'number' && Number.isInteger(n) && n >= 1 ? n : null;
}

/** Parses, migrates and checks a circuit (REQ-SAVE-004, 005, 007). Never throws. */
export function loadSaveFile(text: string, catalog: Catalog): Result<SaveFileV2, LoadError> {
  if (text.length > MAX_TEXT) return fail('too-big', 'This file is too big to be a circuit.');
  let v: unknown;
  try {
    v = JSON.parse(text);
  } catch {
    return fail('not-circuit', NOT_CIRCUIT);
  }
  return loadSaveValue(v, catalog);
}

/** As `loadSaveFile`, for an already parsed value (links, tests). */
export function loadSaveValue(v: unknown, catalog: Catalog): Result<SaveFileV2, LoadError> {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return fail('not-circuit', NOT_CIRCUIT);
  const tooBig = guard(v);
  if (tooBig) return damaged(tooBig);
  let version = versionOf(v as Raw);
  if (version === null) return fail('not-circuit', NOT_CIRCUIT);
  if (version > SAVE_VERSION) return fail('newer', NEWER);
  let cur: unknown = v;
  while (version < SAVE_VERSION) {
    const m = MIGRATIONS[version - 1];
    if (!m) return fail('not-circuit', NOT_CIRCUIT);
    const r = m.run(cur);
    if (!r.ok) return r;
    cur = r.value;
    version++;
  }
  const r = validate(saveFileSchema, cur);
  if (!r.ok) return damaged(issueText(r.error[0]));
  return checkSaveFile(r.value, catalog);
}

/** The checks a schema can't express: boards, holes, catalog, pins, inputs, ids (§5.2 step 7). */
export function checkSaveFile(f: SaveFileV2, catalog: Catalog): Result<SaveFileV2, LoadError> {
  const boards = new Set<number>();
  for (const b of f.boards) {
    if (boards.has(b.n)) return damaged(`board ${b.n} is listed twice`);
    boards.add(b.n);
  }
  if (boards.size > 1 || !boards.has(BOARD)) return fail('too-many-boards', TOO_MANY_BOARDS);
  if (f.parts.length > LIMITS.parts || f.wires.length > LIMITS.wires)
    return damaged('it is too large');

  const used = new Map<string, string>();
  const ids = new Set<string>();
  const place = (board: number, hole: string, what: string): string | null => {
    if (!boards.has(board)) return `${what} is on board ${board}, which isn't in the file`;
    if (!parseHoleKey(hole).ok) return `${what} is in "${hole}", which isn't a hole`;
    const other = used.get(hole);
    if (other) return `${what} and ${other} are both in ${hole}`;
    used.set(hole, what);
    return null;
  };
  const pointOk = (p: { board: number; x: number; y: number }, what: string): string | null => {
    if (!boards.has(p.board)) return `${what} is on board ${p.board}, which isn't in the file`;
    if (Math.abs(p.x) > LIMITS.coord || Math.abs(p.y) > LIMITS.coord)
      return `${what} is far off the board`;
    return null;
  };

  for (const p of f.parts) {
    if (ids.has(p.id)) return damaged(`the id "${p.id}" is used twice`);
    ids.add(p.id);
    const e = catalog.variant(p.defId);
    if (!e.ok) return fail('unknown-part', `It uses a part this version doesn't have: ${p.defId}.`);
    const def = e.value.def;
    if (def.hidden) return damaged(`${p.defId} isn't a part you can place`);
    const pinIds = def.pins.map((x) => x.id);
    const given = Object.keys(p.pins);
    if (given.length !== pinIds.length || !pinIds.every((id) => id in p.pins))
      return damaged(`${p.label}'s legs don't match a ${def.name}`);
    for (const [pin, q] of Object.entries(p.pins)) {
      if (q === null) continue;
      const bad = place(q.board, q.hole, `${p.label}'s ${pin} leg`);
      if (bad) return damaged(bad);
    }
    if (p.body) {
      const bad = pointOk(p.body, `${p.label}'s body`);
      if (bad) return damaged(bad);
    }
  }
  for (const w of f.wires) {
    if (ids.has(w.id)) return damaged(`the id "${w.id}" is used twice`);
    ids.add(w.id);
    if (w.bends.length > LIMITS.bends) return damaged(`wire ${w.id} has too many bends`);
    for (const end of ['from', 'to'] as const) {
      const bad = place(w[end].board, w[end].hole, `a wire end`);
      if (bad) return damaged(bad);
    }
    for (const b of w.bends) {
      const bad = pointOk(b, `a wire bend`);
      if (bad) return damaged(bad);
    }
  }
  const partsById = new Map(f.parts.map((p) => [p.id, p]));
  for (const [id, values] of Object.entries(f.inputs)) {
    const p = partsById.get(id);
    if (!p) return damaged(`there are switch settings for a missing part "${id}"`);
    const e = catalog.variant(p.defId);
    const defs = e.ok ? (e.value.def.inputs ?? []) : [];
    for (const [key, value] of Object.entries(values)) {
      const d = defs.find((x) => x.key === key);
      if (!d) return damaged(`${p.label} has no setting "${key}"`);
      // Numbers are snapped and clamped rather than refused (Phase 7a design §5.8).
      const fits = normalizeInput(d, value);
      if (fits === null)
        return damaged(`${p.label}'s ${d.label} can't be ${JSON.stringify(value)}`);
      values[key] = fits;
    }
  }
  for (const probe of ['red', 'black'] as const) {
    const q = f.meter[probe];
    if (q === null) continue;
    if (!boards.has(q.board) || !parseHoleKey(q.hole).ok)
      return damaged(`the ${probe} probe isn't in a hole`);
  }
  return ok(f);
}
