/**
 * Objective evaluator (Phase 5 design §5.2; REQ-LES-004, 005): a pure function of the
 * document, one snapshot, the role binding and the inputs. Pure.
 */
import type { Board } from '../board/board.ts';
import type { Catalog, PartDef } from '../catalog/index.ts';
import type { CircuitDocument, InputValue, PartId } from '../circuit/document.ts';
import type { PartReading, SimSnapshot } from '../sim/snapshot.ts';
import type { Action, Check } from './schema.ts';

export type Inputs = Readonly<Record<PartId, Readonly<Record<string, InputValue>>>>;
/** Role name → bound part id, or null when no part plays it. */
export type Binding = Readonly<Record<string, PartId | null>>;

/**
 * What the player did in the app, passed in as data (design §10.4, ADR-013). Only
 * steps-only checks read it.
 */
export interface AppEvents {
  /** Holes highlighted right now (hover, or press and hold on touch). */
  shown: readonly string[];
  /** How often each action happened since the attempt started. */
  actions: Readonly<Partial<Record<Action, number>>>;
  /** Info steps the player pressed Next on (objective ids). */
  acknowledged: ReadonlySet<string>;
  /** Failure events this attempt, in order (would-have ones included). */
  failures: readonly { partId: PartId; wouldHave: boolean }[];
  /** The parts bin is showing. */
  binOpen: boolean;
  /** Wall-clock milliseconds. */
  now: number;
}

/** Event counters when the current step began (design §10.5). */
export interface StepStart {
  actions: Readonly<Partial<Record<Action, number>>>;
  failures: number;
}

export interface EvalContext {
  doc: CircuitDocument;
  board: Board;
  catalog: Catalog;
  snap: SimSnapshot;
  binding: Binding;
  /** Input values set by the player; missing ones take the part's default. */
  inputs: Inputs;
  /** A part failed (or would have, with damage off) during this attempt (REQ-LES-017). */
  attemptDamaged?: boolean;
  /** Steps lessons: app events, the counters at the current step's start, and its id. */
  events?: AppEvents;
  stepStart?: StepStart;
  stepId?: string;
}

/** A live number to show beside an objective (REQ-LES-011). */
export interface LiveValue {
  value: number;
  unit: 'A' | 'V' | 'Ω';
  min: number;
  max: number;
}

export interface Evaluation {
  met: boolean;
  live?: LiveValue;
  /** Conditional objectives: the case matching the current inputs, or -1. */
  caseIndex?: number;
}

const defOf = (ctx: EvalContext, id: PartId): PartDef | null => {
  const p = ctx.doc.parts[id];
  if (!p) return null;
  const e = ctx.catalog.variant(p.defId);
  return e.ok ? e.value.def : null;
};

const readingOf = (ctx: EvalContext, role: string): PartReading | null => {
  const id = ctx.binding[role];
  return id ? (ctx.snap.parts[id] ?? null) : null;
};

/** The current value of a bound part's input, or its default. */
export function inputValue(ctx: EvalContext, role: string, key: string): InputValue | undefined {
  const id = ctx.binding[role];
  if (!id) return undefined;
  const set = ctx.inputs[id]?.[key];
  if (set !== undefined) return set;
  return defOf(ctx, id)?.inputs?.find((i) => i.key === key)?.default;
}

/** Node id of a "ROLE.pin" reference, or -1. */
function nodeOfPin(ctx: EvalContext, ref: string, merge: (n: number) => number): number {
  const [role = '', pin = ''] = ref.split('.');
  const n = readingOf(ctx, role)?.pinNodes?.[pin] ?? -1;
  return n < 0 ? -1 : merge(n);
}

/** An ammeter in amps mode joins its two probe nodes, like a wire (design §5.2). */
function nodeMerge(ctx: EvalContext): (n: number) => number {
  const p = ctx.snap.probeNodes;
  if (ctx.snap.meter?.mode !== 'A' || !p || p.red < 0 || p.black < 0) return (n) => n;
  const [a, b] = p.red < p.black ? [p.red, p.black] : [p.black, p.red];
  return (n) => (n === b ? a : n);
}

/** Every node a part's pins sit on, or null if any pin is out of the board. */
function partNodes(r: PartReading | null, merge: (n: number) => number): number[] | null {
  if (!r?.pinNodes) return null;
  const ns = Object.values(r.pinNodes);
  if (ns.length === 0 || ns.some((n) => n < 0)) return null;
  return [...new Set(ns.map(merge))].sort((a, b) => a - b);
}

const within = (v: number, min: number, max: number) => v >= min && v <= max;

export function evaluate(o: Check, ctx: EvalContext): Evaluation {
  const ev = ctx.events;
  switch (o.kind) {
    case 'info':
      return { met: !!ctx.stepId && !!ev?.acknowledged.has(ctx.stepId) };
    case 'point': {
      if (!ev) return { met: false };
      const shown = new Set(ev.shown);
      return {
        met:
          shown.has(o.hole) &&
          (o.includes ?? []).every((h) => shown.has(h)) &&
          !(o.excludes ?? []).some((h) => shown.has(h)),
      };
    }
    case 'action': {
      if (!ev) return { met: false };
      const done = (ev.actions[o.action] ?? 0) > (ctx.stepStart?.actions[o.action] ?? 0);
      return { met: done || (o.action === 'open-bin' && ev.binOpen) };
    }
    case 'damaged': {
      const id = ctx.binding[o.role];
      if (!id) return { met: false };
      // Only a failure event counts, so the session sees the damage as expected first.
      const since = ev?.failures.slice(ctx.stepStart?.failures ?? 0) ?? [];
      return { met: since.some((f) => f.partId === id) };
    }
    case 'part-state': {
      // An unbound role is never met, or rebinding could satisfy "is dark" (design §5.2).
      if (!ctx.binding[o.role]) return { met: false };
      const r = readingOf(ctx, o.role);
      const lit = !!r && !r.damage && r.outputs['lit'] === true;
      return { met: lit === o.value };
    }
    case 'range': {
      if (o.quantity === 'current') {
        const r = readingOf(ctx, o.role);
        if (!r?.included) return { met: false };
        const v = Math.abs(r.current);
        return {
          met: within(v, o.min, o.max),
          live: { value: v, unit: 'A', min: o.min, max: o.max },
        };
      }
      const v = (ref: string): number | null => {
        const [role = '', pin = ''] = ref.split('.');
        const r = readingOf(ctx, role);
        if ((r?.pinNodes?.[pin] ?? -1) < 0) return null;
        return r?.pinVoltages[pin] ?? null;
      };
      const plus = v(o.plus);
      const minus = v(o.minus);
      if (plus === null || minus === null) return { met: false };
      const d = plus - minus;
      return {
        met: within(d, o.min, o.max),
        live: { value: d, unit: 'V', min: o.min, max: o.max },
      };
    }
    case 'meter-reading': {
      const m = ctx.snap.meter;
      if (!m || m.mode !== o.mode || m.state !== 'ok' || m.value === null) return { met: false };
      const unit = o.mode === 'ohm' ? 'Ω' : o.mode;
      return {
        met: within(m.value, o.min, o.max),
        live: { value: m.value, unit, min: o.min, max: o.max },
      };
    }
    case 'connection': {
      const merge = nodeMerge(ctx);
      if (o.relation === 'same-node') {
        const a = nodeOfPin(ctx, o.pins[0], merge);
        const b = nodeOfPin(ctx, o.pins[1], merge);
        return { met: a >= 0 && a === b };
      }
      const [ra, rb] = o.roles;
      const ia = ctx.binding[ra];
      const ib = ctx.binding[rb];
      if (!ia || !ib || ia === ib) return { met: false };
      const a = partNodes(readingOf(ctx, ra), merge);
      const b = partNodes(readingOf(ctx, rb), merge);
      if (!a || !b || a.length !== 2 || b.length !== 2) return { met: false };
      if (o.relation === 'parallel') return { met: a[0] === b[0] && a[1] === b[1] };
      const shared = a.filter((n) => b.includes(n));
      if (shared.length !== 1) return { met: false };
      const n = shared[0]!;
      // Nothing else may touch the joining node, or current could split there.
      for (const [id, r] of Object.entries(ctx.snap.parts)) {
        if (id === ia || id === ib || !ctx.doc.parts[id]) continue;
        if (Object.values(r.pinNodes ?? {}).some((x) => x >= 0 && merge(x) === n))
          return { met: false };
      }
      return { met: true };
    }
    case 'conditional': {
      const now = o.inputs.map((i) => inputValue(ctx, i.role, i.key));
      const caseIndex = o.cases.findIndex((c) => c.values.every((v, i) => v === now[i]));
      if (caseIndex < 0) return { met: false, caseIndex };
      return { ...evaluate(o.cases[caseIndex]!.then, ctx), caseIndex };
    }
    case 'no-damage':
      return {
        // Over its rating counts too: an overloaded part fails later than objectives settle.
        met:
          !ctx.attemptDamaged &&
          !Object.values(ctx.snap.parts).some((r) => r.damage || (r.load ?? 0) > 1),
      };
    case 'all':
      return { met: o.of.every((x) => evaluate(x, ctx).met) };
    case 'any':
      return { met: o.of.some((x) => evaluate(x, ctx).met) };
  }
}
