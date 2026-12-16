/**
 * Contextual mistake detectors (Phase 5 design §5.4; REQ-LES-014). Each looks at the
 * document, the board and the snapshot, never at a specific part kind (ADR-006). Pure.
 */
import { separatePinsOf, type PartDef } from '../catalog/index.ts';
import { connectedHoles } from '../circuit/connectivity.ts';
import type { PartId, PlacedPart } from '../circuit/document.ts';
import type { EvalContext } from './evaluate.ts';
import type { DetectorId } from './schema.ts';

export interface Mistake {
  detector: DetectorId;
  /** The part to point at; '__meter' for the meter. */
  partId: PartId;
  /** Stable while the mistake persists: "detector:partId". */
  key: string;
  title: string;
  text: string;
}

export type DetectContext = Omit<EvalContext, 'binding'>;

/** Reverse voltage below which a dark polarized part counts as backwards. */
const BACKWARDS_V = 1;

function parts(ctx: DetectContext): [PlacedPart, PartDef][] {
  const out: [PlacedPart, PartDef][] = [];
  for (const p of Object.values(ctx.doc.parts)) {
    const e = ctx.catalog.variant(p.defId);
    if (e.ok) out.push([p, e.value.def]);
  }
  return out;
}

const mistake = (detector: DetectorId, partId: PartId, title: string, text: string): Mistake => ({
  detector,
  partId,
  key: `${detector}:${partId}`,
  title,
  text,
});

function ledBackwards(ctx: DetectContext): Mistake[] {
  const out: Mistake[] = [];
  for (const [p, def] of parts(ctx)) {
    if (!def.polarized || def.source || def.pins.length !== 2) continue;
    const r = ctx.snap.parts[p.id];
    if (!r?.included || !r.complete || r.damage || r.outputs['lit'] === true) continue;
    const [a, k] = def.pins;
    const v = (r.pinVoltages[a!.id] ?? 0) - (r.pinVoltages[k!.id] ?? 0);
    // A reversed LED may carry breakdown current (REQ-FAIL-005) but never lights.
    if (v < -BACKWARDS_V)
      out.push(
        mistake(
          'led-backwards',
          p.id,
          `${p.label} is in backwards`,
          `${p.label} only lights when current goes in at its long leg (+) and out at its short leg (−). Flip it round.`,
        ),
      );
  }
  return out;
}

function samePinNet(ctx: DetectContext, kind: 'one-strip' | 'not-across-channel'): Mistake[] {
  const out: Mistake[] = [];
  for (const [p, def] of parts(ctx)) {
    const sep = separatePinsOf(def);
    if (sep?.mistake !== kind) continue;
    const joined = sep.pairs.some(([a, b]) => {
      const ha = p.pinHoles[a];
      const hb = p.pinHoles[b];
      if (!ha || !hb) return false;
      const na = ctx.board.boardNetOf(ha);
      const nb = ctx.board.boardNetOf(hb);
      return na.ok && nb.ok && na.value === nb.value;
    });
    if (!joined) continue;
    out.push(
      kind === 'one-strip'
        ? mistake(
            'one-strip',
            p.id,
            `${p.label} has both legs in one strip`,
            `The 5 holes of a strip are joined inside the board, so current goes round ${p.label} instead of through it. Move one leg to another row.`,
          )
        : mistake(
            'not-across-channel',
            p.id,
            `${p.label} isn't across the channel`,
            `Both sides of ${p.label} sit in one strip, so they're always joined, pressed or not. Place it across the gap in the middle of the board.`,
          ),
    );
  }
  return out;
}

function wrongRail(ctx: DetectContext): Mistake[] {
  const out: Mistake[] = [];
  for (const [p, def] of parts(ctx)) {
    if (!def.source) continue;
    const plus = p.pinHoles[def.source.plus];
    const minus = p.pinHoles[def.source.minus];
    const onRail = (hole: string | null | undefined, sign: '+' | '-') =>
      !!hole && connectedHoles(ctx.board, ctx.doc, hole).some((h) => h.includes(`${sign}:`));
    if (onRail(plus, '-') || onRail(minus, '+'))
      out.push(
        mistake(
          'wrong-rail',
          p.id,
          `${p.label} is on the wrong rails`,
          `By habit + goes to the red rail and − to the blue rail. Swap ${p.label}'s connections so the colors match.`,
        ),
      );
  }
  return out;
}

function ammeterParallel(ctx: DetectContext): Mistake[] {
  const m = ctx.snap.meter;
  const p = ctx.snap.probeNodes;
  if (m?.mode !== 'A') return [];
  const text =
    'In amps mode the meter is almost a wire, so it must be part of the loop: open the circuit and put the meter in the gap.';
  if (m.state === 'fuse')
    return [mistake('ammeter-parallel', '__meter', 'The meter is across a part', text)];
  if (!p || p.red < 0 || p.black < 0 || p.red === p.black) return [];
  const across = Object.entries(ctx.snap.parts).some(([id, r]) => {
    if (!ctx.doc.parts[id]) return false;
    const ns = Object.values(r.pinNodes ?? {});
    return ns.includes(p.red) && ns.includes(p.black);
  });
  return across ? [mistake('ammeter-parallel', '__meter', 'The meter is across a part', text)] : [];
}

const DETECTORS: Record<DetectorId, (ctx: DetectContext) => Mistake[]> = {
  'led-backwards': ledBackwards,
  'one-strip': (ctx) => samePinNet(ctx, 'one-strip'),
  'wrong-rail': wrongRail,
  'not-across-channel': (ctx) => samePinNet(ctx, 'not-across-channel'),
  'ammeter-parallel': ammeterParallel,
};

/** Every active mistake for the enabled detectors, in detector order. */
export function detect(ids: readonly DetectorId[], ctx: DetectContext): Mistake[] {
  return ids.flatMap((id) => DETECTORS[id](ctx));
}
