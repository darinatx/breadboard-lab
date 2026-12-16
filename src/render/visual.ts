/**
 * Part-visual contract (Phase 3 design §8; ADR-006). Each part folder's `visual.tsx`
 * default-exports `defineVisual({...})`; the render layer finds them through the registry.
 */
import type { VNode } from 'preact';
import type { PartDef, VariantDef } from '../catalog/define.ts';
import type { InputMap, PlacedPart, Point } from '../circuit/document.ts';
import type { Damage, PartReading } from '../sim/snapshot.ts';

export type Appearance = 'normal' | 'selected' | 'ghost' | 'ghost-invalid';

export interface PartVisualProps {
  part: PlacedPart;
  def: PartDef;
  variant: VariantDef;
  /** Board-unit centers of the holes each pin is in (or would be in, for a ghost). */
  pins: Readonly<Record<string, Point>>;
  /** Body position for parts with flexible leads. */
  body?: Point;
  /** Null while stopped, for ghosts, and for parts the snapshot doesn't include. */
  reading: PartReading | null;
  inputs: InputMap;
  /** For parts with a held input: whether it is latched down (REQ-INS-004). */
  latched?: boolean;
  appearance: Appearance;
  /** Permanent damage (Phase 4 design §10), shown whether running or not. */
  damage?: Damage | null;
}

export interface PartVisual {
  kind: string;
  /** Body and legs, in board units. Mark elements with data-region (body, leg:<pin>, actuator). */
  Body(props: PartVisualProps): VNode;
}

export const defineVisual = (v: PartVisual): PartVisual => v;

// ── Small geometry helpers shared by visuals ──────────────────────────────
export const mid = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
export const angleDeg = (a: Point, b: Point): number =>
  (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
export const dist = (a: Point, b: Point): number => Math.hypot(b.x - a.x, b.y - a.y);
/** Unit vector from a to b (x axis if they coincide). */
export function unit(a: Point, b: Point): Point {
  const d = dist(a, b);
  return d === 0 ? { x: 1, y: 0 } : { x: (b.x - a.x) / d, y: (b.y - a.y) / d };
}
/** Left-hand normal of a direction: "up" for a part pointing right. */
export const normal = (u: Point): Point => ({ x: u.y, y: -u.x });
export const add = (a: Point, b: Point, k = 1): Point => ({ x: a.x + b.x * k, y: a.y + b.y * k });
export const fmt = (n: number) => Number(n.toFixed(3));
