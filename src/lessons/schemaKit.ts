/**
 * A small schema builder (ADR-012): one declaration gives the TypeScript type, a runtime
 * validator with field paths, and a JSON Schema. Pure.
 */
import { err, ok, type Result } from '../core/result.ts';

export interface SchemaIssue {
  /** e.g. "objectives[2].role"; '' for the root. */
  path: string;
  message: string;
}

export type JsonSchema = { [key: string]: unknown };

export interface Schema<T> {
  readonly optional?: boolean;
  /** Adds issues for `v` at `path`; returns true when valid. */
  check(v: unknown, path: string, issues: SchemaIssue[]): boolean;
  json(defs: Record<string, JsonSchema>): JsonSchema;
  /** Phantom: the validated type. */
  readonly _type?: T;
}

export type Infer<S> = S extends Schema<infer T> ? T : never;

const describe = (v: unknown): string =>
  v === null ? 'null' : Array.isArray(v) ? 'an array' : typeof v;
const at = (path: string, key: string | number): string =>
  typeof key === 'number' ? `${path}[${key}]` : path ? `${path}.${key}` : key;
const quote = (v: unknown): string => JSON.stringify(v);

export function str(opts: { pattern?: RegExp; minLength?: number } = {}): Schema<string> {
  return {
    check(v, path, issues) {
      if (typeof v !== 'string') {
        issues.push({ path, message: `expected a string, got ${describe(v)}` });
        return false;
      }
      if (opts.minLength !== undefined && v.length < opts.minLength) {
        issues.push({ path, message: `must not be empty` });
        return false;
      }
      if (opts.pattern && !opts.pattern.test(v)) {
        issues.push({ path, message: `${quote(v)} doesn't match ${opts.pattern.source}` });
        return false;
      }
      return true;
    },
    json: () => ({
      type: 'string',
      ...(opts.pattern ? { pattern: opts.pattern.source } : {}),
      ...(opts.minLength !== undefined ? { minLength: opts.minLength } : {}),
    }),
  };
}

export function num(opts: { min?: number; max?: number; int?: boolean } = {}): Schema<number> {
  return {
    check(v, path, issues) {
      if (typeof v !== 'number' || !Number.isFinite(v)) {
        issues.push({ path, message: `expected a number, got ${describe(v)}` });
        return false;
      }
      if (opts.int && !Number.isInteger(v)) {
        issues.push({ path, message: `expected a whole number, got ${v}` });
        return false;
      }
      if ((opts.min !== undefined && v < opts.min) || (opts.max !== undefined && v > opts.max)) {
        issues.push({ path, message: `${v} is outside ${opts.min ?? '-∞'}…${opts.max ?? '∞'}` });
        return false;
      }
      return true;
    },
    json: () => ({
      type: opts.int ? 'integer' : 'number',
      ...(opts.min !== undefined ? { minimum: opts.min } : {}),
      ...(opts.max !== undefined ? { maximum: opts.max } : {}),
    }),
  };
}

export function bool(): Schema<boolean> {
  return {
    check(v, path, issues) {
      if (typeof v === 'boolean') return true;
      issues.push({ path, message: `expected true or false, got ${describe(v)}` });
      return false;
    },
    json: () => ({ type: 'boolean' }),
  };
}

export function lit<const L extends readonly (string | number | boolean | null)[]>(
  ...values: L
): Schema<L[number]> {
  return {
    check(v, path, issues) {
      if (values.includes(v as L[number])) return true;
      issues.push({
        path,
        message: `expected ${values.map(quote).join(' or ')}, got ${quote(v) ?? describe(v)}`,
      });
      return false;
    },
    json: () => (values.length === 1 ? { const: values[0] } : { enum: [...values] }),
  };
}

export function arr<T>(item: Schema<T>, opts: { min?: number; max?: number } = {}): Schema<T[]> {
  return {
    check(v, path, issues) {
      if (!Array.isArray(v)) {
        issues.push({ path, message: `expected a list, got ${describe(v)}` });
        return false;
      }
      let good = true;
      if (opts.min !== undefined && v.length < opts.min) {
        issues.push({ path, message: `needs at least ${opts.min} item(s), has ${v.length}` });
        good = false;
      }
      if (opts.max !== undefined && v.length > opts.max) {
        issues.push({ path, message: `allows at most ${opts.max} item(s), has ${v.length}` });
        good = false;
      }
      v.forEach((x, i) => {
        if (!item.check(x, at(path, i), issues)) good = false;
      });
      return good;
    },
    json: (defs) => ({
      type: 'array',
      items: item.json(defs),
      ...(opts.min !== undefined ? { minItems: opts.min } : {}),
      ...(opts.max !== undefined ? { maxItems: opts.max } : {}),
    }),
  };
}

type TupleOut<S extends readonly Schema<unknown>[]> = { -readonly [K in keyof S]: Infer<S[K]> };

export function tuple<const S extends readonly Schema<unknown>[]>(
  ...items: S
): Schema<TupleOut<S>> {
  return {
    check(v, path, issues) {
      if (!Array.isArray(v) || v.length !== items.length) {
        issues.push({ path, message: `expected a list of exactly ${items.length}` });
        return false;
      }
      let good = true;
      items.forEach((s, i) => {
        if (!s.check(v[i], at(path, i), issues)) good = false;
      });
      return good;
    },
    json: (defs) => ({
      type: 'array',
      prefixItems: items.map((s) => s.json(defs)),
      minItems: items.length,
      maxItems: items.length,
    }),
  };
}

export function record<T>(value: Schema<T>, key?: RegExp): Schema<Record<string, T>> {
  return {
    check(v, path, issues) {
      if (typeof v !== 'object' || v === null || Array.isArray(v)) {
        issues.push({ path, message: `expected an object, got ${describe(v)}` });
        return false;
      }
      let good = true;
      for (const [k, x] of Object.entries(v)) {
        if (key && !key.test(k)) {
          issues.push({
            path: at(path, k),
            message: `key ${quote(k)} doesn't match ${key.source}`,
          });
          good = false;
        }
        if (!value.check(x, at(path, k), issues)) good = false;
      }
      return good;
    },
    json: (defs) => ({
      type: 'object',
      additionalProperties: value.json(defs),
      ...(key ? { propertyNames: { pattern: key.source } } : {}),
    }),
  };
}

/** Marks an object field as optional. */
export function opt<T>(s: Schema<T>): Schema<T> & { optional: true } {
  return { ...s, check: s.check, json: s.json, optional: true };
}

type Simplify<T> = { [K in keyof T]: T[K] } & {};
type Shape = Record<string, Schema<unknown>>;
type ObjOut<S extends Shape> = Simplify<
  { -readonly [K in keyof S as S[K] extends { optional: true } ? never : K]: Infer<S[K]> } & {
    -readonly [K in keyof S as S[K] extends { optional: true } ? K : never]?: Infer<S[K]>;
  }
>;

/** An object with exactly these fields (unknown fields are errors: they're usually typos). */
export function obj<S extends Shape>(shape: S): Schema<ObjOut<S>> {
  return {
    check(v, path, issues) {
      if (typeof v !== 'object' || v === null || Array.isArray(v)) {
        issues.push({ path, message: `expected an object, got ${describe(v)}` });
        return false;
      }
      const o = v as Record<string, unknown>;
      let good = true;
      for (const [k, s] of Object.entries(shape)) {
        if (o[k] === undefined) {
          if (!s.optional) {
            issues.push({ path: at(path, k), message: 'is required' });
            good = false;
          }
        } else if (!s.check(o[k], at(path, k), issues)) good = false;
      }
      for (const k of Object.keys(o)) {
        if (!(k in shape)) {
          issues.push({ path: at(path, k), message: 'is not a known field' });
          good = false;
        }
      }
      return good;
    },
    json: (defs) => ({
      type: 'object',
      properties: Object.fromEntries(Object.entries(shape).map(([k, s]) => [k, s.json(defs)])),
      required: Object.entries(shape)
        .filter(([, s]) => !s.optional)
        .map(([k]) => k),
      additionalProperties: false,
    }),
  };
}

/**
 * One of several object shapes. Issues come from the branch that got furthest (fewest
 * issues), so an author sees "objectives[0].max: is required", not a wall of alternatives.
 */
export function union<const S extends readonly Schema<unknown>[]>(
  ...options: S
): Schema<Infer<S[number]>> {
  return {
    check(v, path, issues) {
      let best: SchemaIssue[] | null = null;
      for (const s of options) {
        const mine: SchemaIssue[] = [];
        if (s.check(v, path, mine)) return true;
        if (best === null || mine.length < best.length) best = mine;
      }
      issues.push(...(best ?? [{ path, message: 'matches no option' }]));
      return false;
    },
    json: (defs) => ({ oneOf: options.map((s) => s.json(defs)) }),
  };
}

/** A named, possibly recursive schema; emitted once under `$defs`. */
export function ref<T>(name: string, get: () => Schema<T>): Schema<T> {
  return {
    check: (v, path, issues) => get().check(v, path, issues),
    json(defs) {
      if (!(name in defs)) {
        defs[name] = {};
        defs[name] = get().json(defs);
      }
      return { $ref: `#/$defs/${name}` };
    },
  };
}

/** Validates `v`; never throws. */
export function validate<T>(s: Schema<T>, v: unknown): Result<T, SchemaIssue[]> {
  const issues: SchemaIssue[] = [];
  return s.check(v, '', issues) ? ok(v as T) : err(issues);
}

/** The full JSON Schema document for `s`. */
export function toJsonSchema(s: Schema<unknown>, title: string): JsonSchema {
  const defs: Record<string, JsonSchema> = {};
  const root = s.json(defs);
  return {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    title,
    ...root,
    ...(Object.keys(defs).length ? { $defs: defs } : {}),
  };
}
