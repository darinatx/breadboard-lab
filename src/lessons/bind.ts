/**
 * Role binding (Phase 5 design §5.1; REQ-LES-006): locked part, then a part labelled with
 * the role's name, then whichever assignment of same-kind parts meets the most objectives.
 * Pure.
 */
import type { PartId } from '../circuit/document.ts';
import { evaluate, type Binding, type EvalContext } from './evaluate.ts';
import type { Lesson } from './schema.ts';

/** Above this many assignments, bind in label order instead of searching. */
const MAX_ASSIGNMENTS = 5000;

const natural = new Intl.Collator('en', { numeric: true });

/** Every injective map of `roles` into `parts` (a role may also get none). */
function assignments(roles: string[], parts: PartId[]): (PartId | null)[][] {
  const out: (PartId | null)[][] = [];
  const pick = (i: number, used: Set<PartId>, acc: (PartId | null)[]) => {
    if (i === roles.length) {
      out.push([...acc]);
      return;
    }
    for (const p of parts) {
      if (used.has(p)) continue;
      used.add(p);
      acc.push(p);
      pick(i + 1, used, acc);
      acc.pop();
      used.delete(p);
    }
    acc.push(null);
    pick(i + 1, used, acc);
    acc.pop();
  };
  pick(0, new Set(), []);
  return out;
}

export function bindRoles(
  lesson: Lesson,
  ctx: Omit<EvalContext, 'binding'>,
  prev: Binding | null = null,
): Binding {
  const fixed: Record<string, PartId | null> = {};
  const used = new Set<PartId>();
  const kindOf = (id: PartId): string | null => {
    const p = ctx.doc.parts[id];
    const e = p ? ctx.catalog.variant(p.defId) : null;
    return e?.ok ? e.value.def.kind : null;
  };

  // 1. Locked parts.
  for (const [role, r] of Object.entries(lesson.roles))
    if (r.part !== undefined && ctx.doc.parts[r.part]) {
      fixed[role] = r.part;
      used.add(r.part);
    }
  // 2. Labels.
  for (const [role, r] of Object.entries(lesson.roles)) {
    if (role in fixed) continue;
    const match = Object.values(ctx.doc.parts).find(
      (p) => p.label === role && !used.has(p.id) && kindOf(p.id) === r.kind,
    );
    if (match) {
      fixed[role] = match.id;
      used.add(match.id);
    }
  }
  // 3. Search the rest, kind by kind.
  const open = Object.keys(lesson.roles)
    .filter((r) => !(r in fixed))
    .sort(natural.compare);
  if (open.length === 0) return fixed;
  const groups = new Map<string, string[]>();
  for (const role of open) {
    const k = lesson.roles[role]!.kind;
    groups.set(k, [...(groups.get(k) ?? []), role]);
  }
  const options = [...groups].map(([kind, roles]) => {
    const parts = Object.values(ctx.doc.parts)
      .filter((p) => !used.has(p.id) && kindOf(p.id) === kind)
      .sort((a, b) => natural.compare(a.label, b.label))
      .map((p) => p.id);
    return { roles, maps: assignments(roles, parts) };
  });
  const total = options.reduce((n, o) => n * o.maps.length, 1);

  const build = (choice: number[]): Record<string, PartId | null> => {
    const b = { ...fixed };
    options.forEach((o, i) => o.roles.forEach((role, j) => (b[role] = o.maps[choice[i]!]![j]!)));
    return b;
  };
  // Label order (the first assignment of each group) is the fallback and the tie-break.
  if (total > MAX_ASSIGNMENTS) return build(options.map(() => 0));

  const score = (b: Binding) =>
    lesson.objectives.reduce(
      (n, g) => n + (evaluate(g.check, { ...ctx, binding: b }).met ? 1 : 0),
      0,
    );
  const same = (a: Binding, b: Binding | null) => !!b && Object.keys(a).every((k) => a[k] === b[k]);

  let best: Binding | null = null;
  let bestScore = -1;
  let keptPrev = false;
  const choice = options.map(() => 0);
  for (let n = 0; n < total; n++) {
    let rest = n;
    for (let i = options.length - 1; i >= 0; i--) {
      const len = options[i]!.maps.length;
      choice[i] = rest % len;
      rest = Math.floor(rest / len);
    }
    const b = build(choice);
    const s = score(b);
    const isPrev = same(b, prev);
    if (s > bestScore || (s === bestScore && isPrev && !keptPrev)) {
      best = b;
      bestScore = s;
      keptPrev = isPrev;
    }
  }
  return best ?? fixed;
}
