/** Test helpers for part visuals: expand the VNode tree (no DOM needed) and query it. */
import type { VNode } from 'preact';
import type { InputMap, Point } from '../../src/circuit/document.ts';
import type { CardInfo, PartVisualProps } from '../../src/render/visual.ts';
import { visualFor } from '../../src/render/visualRegistry.ts';
import type { Damage, PartReading } from '../../src/sim/snapshot.ts';
import { testCatalog } from './testCatalog.ts';

export interface El {
  type: string;
  props: Record<string, unknown>;
  children: El[];
}

/** Calls function components (hook-free ones) and returns plain elements. */
export function expand(node: unknown): El[] {
  if (node === null || node === undefined || typeof node === 'boolean') return [];
  if (Array.isArray(node)) return node.flatMap(expand);
  if (typeof node !== 'object') return [];
  const v = node as VNode<Record<string, unknown>>;
  if (typeof v.type === 'function') return expand((v.type as (p: unknown) => unknown)(v.props));
  const { children, ...props } = v.props ?? {};
  return [{ type: String(v.type), props, children: expand(children) }];
}

export function findAll(els: El[], pred: (e: El) => boolean): El[] {
  return els.flatMap((e) => [...(pred(e) ? [e] : []), ...findAll(e.children, pred)]);
}

export const byAttr = (els: El[], name: string, value?: string) =>
  findAll(els, (e) => (value === undefined ? name in e.props : e.props[name] === value));

const reading = (over: Partial<PartReading> = {}): PartReading => ({
  included: true,
  complete: true,
  pinVoltages: {},
  pinCurrents: {},
  current: 0,
  power: 0,
  outputs: {},
  ...over,
});

/** Renders a part's visual with the given reading and damage. */
export function renderPart(
  defId: string,
  pins: Record<string, Point>,
  opts: {
    reading?: Partial<PartReading> | null;
    damage?: Damage;
    body?: Point;
    inputs?: InputMap;
  } = {},
): El[] {
  const e = testCatalog.variant(defId);
  if (!e.ok) throw new Error(defId);
  const visual = visualFor(e.value.def.kind);
  if (!visual) throw new Error(`no visual for ${defId}`);
  const props: PartVisualProps = {
    part: { id: 'p1', defId, label: 'X1', rotation: 0, pinHoles: {} },
    def: e.value.def,
    variant: e.value.variant,
    pins,
    ...(opts.body ? { body: opts.body } : {}),
    reading: opts.reading === null ? null : reading(opts.reading ?? {}),
    inputs: opts.inputs ?? {},
    appearance: 'normal',
    damage: opts.damage ?? null,
  };
  return expand(visual.Body(props));
}

/** A part's inspector card lines for a reading (Phase 7a design §2), or null without a hook. */
export function cardOf(
  defId: string,
  over: Partial<PartReading>,
  opts: { running?: boolean; inputs?: InputMap } = {},
): CardInfo | null {
  const e = testCatalog.variant(defId);
  if (!e.ok) throw new Error(defId);
  const visual = visualFor(e.value.def.kind);
  if (!visual?.card) return null;
  return visual.card(reading(over), {
    variant: e.value.variant,
    inputs: opts.inputs ?? {},
    running: opts.running ?? true,
  });
}
