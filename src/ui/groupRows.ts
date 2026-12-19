/**
 * The group inspector's rows (Phase 6b design §3, §5.1, §5.2, §5.5; REQ-INS-012…014, 017):
 * one plain row per selected part, built the same way as the part card, plus sorting. Pure.
 */
import type { Catalog } from '../catalog/index.ts';
import { cardRatings } from '../catalog/inputs.ts';
import type { CircuitDocument, InputMap, PartId, WireColor, WireId } from '../circuit/document.ts';
import type { SelectionSet } from '../circuit/selection.ts';
import type { Damage, SimSnapshot } from '../sim/snapshot.ts';
import { limitRows, si, type LimitRow } from './format.ts';
import { holeName } from './holeText.ts';
import { acrossOf, DAMAGE_TEXT, heatShown, partStatus, shownValue } from './inspectorValues.ts';

export type SortOrder = 'board' | 'load';

export interface Load {
  key: LimitRow['key'];
  /** Live value ÷ limit: 0.74 for 14.85 mA of 20 mA. */
  fraction: number;
  level: LimitRow['level'];
  /** The limit alone, e.g. "20 mA". */
  max: string;
  /** The live value alone, e.g. "14.9 mA". */
  value: string;
}

export interface GroupRow {
  id: PartId;
  label: string;
  /** The variant's name, e.g. "Red LED". */
  name: string;
  /** Live values; null when stopped, waiting, idle or damaged. */
  live: { current: string; power: string; load: Load | null } | null;
  /** Heat bar value, or null for no bar (as the card). */
  heat: number | null;
  /** Why there are no live values ("Not plugged in", "Burned out"); null when live or stopped. */
  status: string | null;
  damaged: boolean;
}

export interface GroupView {
  heading: string;
  /** Board order. */
  rows: GroupRow[];
  /** "4 wires, 1 wire end" beside parts; null without parts or without wires. */
  wireLine: string | null;
  /** Each whole wire, only when no parts are selected. */
  wires: { id: WireId; color: WireColor; ends: string }[];
  stopped: boolean;
}

const SHORT = { digits: 3 } as const;

/** Labels by prefix, then number as a number (LED2 before LED10), then as text. */
export function byBoardOrder(a: string, b: string): number {
  const pa = /^(.*?)(\d+)$/.exec(a);
  const pb = /^(.*?)(\d+)$/.exec(b);
  if (pa && pb && pa[1] === pb[1]) {
    const d = Number(pa[2]) - Number(pb[2]);
    if (d !== 0) return d;
  }
  const ka = pa ? (pa[1] ?? '') : a;
  const kb = pb ? (pb[1] ?? '') : b;
  if (ka !== kb) return ka < kb ? -1 : 1;
  return a < b ? -1 : a > b ? 1 : 0;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function countParts(n: { wires: number; ends: number }): string[] {
  const out: string[] = [];
  if (n.wires) out.push(plural(n.wires, 'wire', 'wires'));
  if (n.ends) out.push(plural(n.ends, 'wire end', 'wire ends'));
  return out;
}

/** "3 parts, 4 wires selected" (REQ-INS-012, 017). */
export function countText(set: SelectionSet): string {
  const bits = set.parts.size ? [plural(set.parts.size, 'part', 'parts')] : [];
  bits.push(...countParts({ wires: set.wires.size, ends: set.ends.size }));
  return `${bits.join(', ')} selected`;
}

/** The rated value closest to its limit; ties go current, power, reverse. */
export function loadOf(rows: readonly LimitRow[]): Load | null {
  let best: LimitRow | null = null;
  for (const r of rows) if (!best || r.fraction > best.fraction) best = r;
  return (
    best && {
      key: best.key,
      fraction: best.fraction,
      level: best.level,
      max: best.max,
      value: best.value,
    }
  );
}

export function groupRows(input: {
  doc: CircuitDocument;
  catalog: Catalog;
  set: SelectionSet;
  running: boolean;
  snapshot: SimSnapshot | null | undefined;
  damage: Readonly<Record<PartId, Damage>>;
  /** Inputs as set, for limits a part sets itself (a bench supply's; design §2). */
  inputs?: Readonly<Record<PartId, InputMap>>;
}): GroupView {
  const { doc, catalog, set, running, snapshot, damage } = input;
  const rows: GroupRow[] = [];
  for (const id of set.parts) {
    const part = doc.parts[id];
    const entry = part ? catalog.variant(part.defId) : null;
    if (!part || !entry?.ok) continue;
    const { def, variant } = entry.value;
    const reading = running ? snapshot?.parts[id] : undefined;
    const dmg = damage[id];
    const status = partStatus(running, reading);
    const base = { id, label: part.label, name: variant.name, damaged: !!dmg };
    const heat = heatShown(running, reading, !!dmg);
    if (dmg) {
      rows.push({ ...base, live: null, heat: null, status: DAMAGE_TEXT[dmg.kind] });
      continue;
    }
    if (status || !reading) {
      rows.push({ ...base, live: null, heat, status: running ? status : null });
      continue;
    }
    const limits = limitRows(cardRatings(def, variant, input.inputs?.[id]), {
      current: reading.current,
      power: reading.power,
      across: acrossOf(def, reading) ?? 0,
    });
    rows.push({
      ...base,
      live: {
        current: si(shownValue(def, reading.current), 'A', SHORT),
        power: si(reading.power, 'W', SHORT),
        load: loadOf(limits),
      },
      heat,
      status: null,
    });
  }
  rows.sort((a, b) => byBoardOrder(a.label, b.label) || (a.id < b.id ? -1 : 1));
  const hasParts = rows.length > 0;
  const wireBits = countParts({ wires: set.wires.size, ends: set.ends.size });
  const wires = hasParts
    ? []
    : [...set.wires]
        .map((id) => doc.wires[id])
        .filter((w) => w !== undefined)
        .sort((a, b) => byBoardOrder(a.id, b.id))
        .map((w) => ({
          id: w.id,
          color: w.color,
          ends: `${holeName(w.from)} → ${holeName(w.to)}`,
        }));
  return {
    heading: countText(set),
    rows,
    wireLine: hasParts && wireBits.length ? wireBits.join(', ') : null,
    wires,
    stopped: !running,
  };
}

/** Rows in the chosen order (REQ-INS-014): by load, highest first, unloaded last in board order. */
export function sortRows(rows: readonly GroupRow[], order: SortOrder): GroupRow[] {
  const board = [...rows].sort((a, b) => byBoardOrder(a.label, b.label));
  if (order === 'board') return board;
  const f = (r: GroupRow) => r.live?.load?.fraction ?? -1;
  return board.sort((a, b) => f(b) - f(a));
}

export interface RowOrder {
  ids: PartId[];
  /** When the rows were last sorted (ms). */
  at: number;
  order: SortOrder;
}

/** Re-sort at most once a second while sorted by load, so rows hold still to be read (§5.2). */
export function reorder(
  prev: RowOrder,
  rows: readonly GroupRow[],
  order: SortOrder,
  now: number,
  holdMs = 1000,
): RowOrder {
  if (order !== prev.order || now - prev.at >= holdMs || prev.ids.length === 0)
    return { ids: sortRows(rows, order).map((r) => r.id), at: now, order };
  const present = new Set(rows.map((r) => r.id));
  const kept = prev.ids.filter((id) => present.has(id));
  const had = new Set(kept);
  const added = sortRows(
    rows.filter((r) => !had.has(r.id)),
    order,
  ).map((r) => r.id);
  return { ids: [...kept, ...added], at: prev.at, order };
}
