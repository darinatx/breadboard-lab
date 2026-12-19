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

/**
 * Part-specific lines on the inspector card (Phase 7a design §2; ADR-006): the part folder says
 * what its outputs mean, and the generic inspector draws them. Pure.
 */
export interface CardInfo {
  /** Extra reading tiles, after the live readings (or alone while stopped). */
  tiles?: readonly { key: string; label: string; value: string }[];
  /** The state beside the value menu: "CV", "CC", "Off". */
  state?: { text: string; tone?: 'on' | 'warn' | 'danger' };
  /** One sentence under the tiles: why the part is off, or what is wrong. */
  note?: { text: string; tone: 'warn' | 'danger' };
}

export interface CardContext {
  variant: VariantDef;
  inputs: InputMap;
  /** False while stopped: the reading then holds only what the part keeps (a capacitor's charge). */
  running: boolean;
}

/** The chosen variant's looks, for its bin icon (Phase 7a design §2). */
export interface BinLook {
  /** The variant's colors: a resistor's bands, an LED's color. */
  swatch?: readonly string[] | undefined;
  /** Short text printed on the part: a battery's "6V", a ceramic's "104". */
  text?: string | undefined;
}

export interface PartVisual {
  kind: string;
  /**
   * The part's bin icon: the content of a 32 × 32 SVG, a likeness of its board body drawn in the
   * chosen variant (REQ-INT-001; guidelines: Bin row). With no look, the part's usual picture.
   */
  binIcon?(look: BinLook): VNode;
  /** Part-specific card lines from the latest reading, running or stopped. */
  card?(reading: PartReading, ctx: CardContext): CardInfo | null;
  /** Body and legs, in board units. Mark elements with data-region (body, leg:<pin>, actuator). */
  Body(props: PartVisualProps): VNode;
  /**
   * Where the body is drawn, legs excluded, as axis-aligned boxes in board units
   * (REQ-LAY-001, ADR-014). Pure: the router, lesson checks and focus layer use it.
   */
  bodyRects(pins: Readonly<Record<string, Point>>, part: PlacedPart): Rect[];
  /**
   * For a part whose body sits to one side of its legs: where the body's center is drawn, bent
   * (`part.body`) or not. The bend handle sits beside it (REQ-LAY-006). Pure.
   */
  bodyAt?(pins: Readonly<Record<string, Point>>, part: PlacedPart): Point | null;
}

/** An axis-aligned box in board units. */
import type { Rect } from '../circuit/layout.ts';
export type { Rect };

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
/** How long each box along a slanted body may be (design §2: they hug the slant). */
const SLANT_STEP = 0.5;

/**
 * Axis-aligned boxes covering a rectangle centered on c, `halfLen` along u and `halfWid` across.
 * Straight along a row or column it is one box; slanted, a row of boxes at most `SLANT_STEP`
 * long, so they don't claim the holes beside the slant (REQ-LAY-001).
 */
export function boxesAround(c: Point, u: Point, halfLen: number, halfWid: number): Rect[] {
  const straight = Math.abs(u.x) < 1e-6 || Math.abs(u.y) < 1e-6;
  const n = straight ? 1 : Math.max(1, Math.ceil((2 * halfLen) / SLANT_STEP));
  const h = halfLen / n;
  const ex = Math.abs(u.x) * h + Math.abs(u.y) * halfWid;
  const ey = Math.abs(u.y) * h + Math.abs(u.x) * halfWid;
  return Array.from({ length: n }, (_, i) => {
    const p = add(c, u, -halfLen + h * (2 * i + 1));
    return { x: fmt(p.x - ex), y: fmt(p.y - ey), w: fmt(2 * ex), h: fmt(2 * ey) };
  });
}
/** The box around a circle. */
export const boxOfCircle = (c: Point, r: number): Rect => ({
  x: fmt(c.x - r),
  y: fmt(c.y - r),
  w: fmt(2 * r),
  h: fmt(2 * r),
});
