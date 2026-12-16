/**
 * The tier-3 hint's working layout, drawn translucent under the real parts (Phase 5 design
 * §4; REQ-LES-013). Never interactive and never simulated: it isn't in the document.
 */
import type { CircuitDocument, PlacedPart, Wire } from '../circuit/document.ts';
import { holePoint } from '../circuit/geometry.ts';
import { pinPoints } from '../circuit/placement.ts';
import type { AppStore } from '../store/appStore.ts';
import { fmt } from './visual.ts';
import { PartShape, Probe, WireShape } from './sceneLayers.tsx';

export interface SolutionGhost {
  parts: readonly PlacedPart[];
  wires: readonly Wire[];
  meter?: { red: string; black: string } | undefined;
}

const sameHoles = (a: PlacedPart, b: PlacedPart) =>
  a.defId === b.defId && JSON.stringify(a.pinHoles) === JSON.stringify(b.pinHoles);
const sameEnds = (a: Wire, b: Wire) =>
  (a.from === b.from && a.to === b.to) || (a.from === b.to && a.to === b.from);

/** Ghost items not already built by the player. */
export function ghostToDraw(doc: CircuitDocument, ghost: SolutionGhost) {
  const real = Object.values(doc.parts);
  const wires = Object.values(doc.wires);
  return {
    parts: ghost.parts.filter((g) => !real.some((r) => sameHoles(r, g))),
    wires: ghost.wires.filter((g) => !wires.some((w) => sameEnds(w, g))),
  };
}

export function SolutionGhostLayer(props: { store: AppStore; ghost: SolutionGhost }) {
  const { store, ghost } = props;
  const { parts, wires } = ghostToDraw(store.editor.doc.value, ghost);
  return (
    <g class="solution-ghost" aria-hidden="true" data-testid="solution-ghost">
      {wires.map((w) => {
        const from = holePoint(w.from);
        const to = holePoint(w.to);
        return from && to ? (
          <WireShape
            key={w.id}
            from={from}
            to={to}
            bends={w.bendPoints}
            color={w.color}
            ghost="ok"
          />
        ) : null;
      })}
      {parts.map((p) => {
        const entry = store.catalog.variant(p.defId);
        if (!entry.ok) return null;
        const pins = pinPoints(p);
        return (
          <g key={p.id} data-ghost-part={p.defId}>
            <PartShape
              store={store}
              part={p}
              entry={entry.value}
              pins={pins}
              body={p.body}
              appearance="ghost"
            />
            {Object.values(pins).map((pt, i) => (
              <circle key={i} class="solution-ghost__pin" cx={fmt(pt.x)} cy={fmt(pt.y)} r={0.45} />
            ))}
          </g>
        );
      })}
      {ghost.meter &&
        (['black', 'red'] as const).map((c) => {
          const at = holePoint(ghost.meter![c]);
          return at ? <Probe key={c} color={c} at={at} ghost /> : null;
        })}
    </g>
  );
}
