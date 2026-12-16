/** Wires, parts, probes and drag previews, in board units (Phase 3 design §8). */
import type { CatalogEntry } from '../catalog/index.ts';
import type { CircuitDocument, PlacedPart, Point, Wire, WireColor } from '../circuit/document.ts';
import { holePoint } from '../circuit/geometry.ts';
import { pinPoints } from '../circuit/placement.ts';
import type { AppStore } from '../store/appStore.ts';
import type { Ghost } from '../store/editor.ts';
import { fmt, type Appearance } from './visual.ts';
import { visualFor } from './visualRegistry.ts';

export const WIRE_HEX: Record<WireColor, string> = {
  red: '#d9363e',
  black: '#222222',
  blue: '#2f6fd6',
  green: '#2f9e44',
  yellow: '#e9c01c',
  orange: '#ef7d16',
  white: '#f4f4f4',
  purple: '#8b48c9',
};

const pathOf = (from: Point, bends: readonly Point[], to: Point) =>
  [from, ...bends, to].map((p, i) => `${i === 0 ? 'M' : 'L'} ${fmt(p.x)} ${fmt(p.y)}`).join(' ');

export function WireShape(props: {
  id?: string;
  from: Point;
  to: Point;
  bends: readonly Point[];
  color: WireColor;
  selected?: boolean;
  ghost?: 'ok' | 'bad';
}) {
  const d = pathOf(props.from, props.bends, props.to);
  return (
    <g
      class={`wire${props.selected ? ' wire--selected' : ''}${props.ghost ? ` wire--ghost wire--ghost-${props.ghost}` : ''}`}
      {...(props.id && !props.ghost ? { 'data-wire-id': props.id } : {})}
      data-color={props.color}
    >
      {!props.ghost && <path class="wire__hit" d={d} data-region="line" />}
      <path class="wire__line" d={d} stroke={WIRE_HEX[props.color]} />
      <circle class="wire__end" cx={fmt(props.from.x)} cy={fmt(props.from.y)} r={0.2} />
      <circle class="wire__end" cx={fmt(props.to.x)} cy={fmt(props.to.y)} r={0.2} />
      {props.selected && !props.ghost && (
        <>
          <circle
            class="wire__handle"
            data-region="end:from"
            cx={fmt(props.from.x)}
            cy={fmt(props.from.y)}
            r={0.45}
          />
          <circle
            class="wire__handle"
            data-region="end:to"
            cx={fmt(props.to.x)}
            cy={fmt(props.to.y)}
            r={0.45}
          />
          {props.bends.map((b, i) => (
            <circle
              key={i}
              class="wire__handle wire__handle--bend"
              data-region={`bend:${i}`}
              cx={fmt(b.x)}
              cy={fmt(b.y)}
              r={0.4}
            />
          ))}
        </>
      )}
    </g>
  );
}

export function WiresLayer(props: { store: AppStore; doc: CircuitDocument }) {
  const { store, doc } = props;
  const sel = store.editor.selection.value;
  const dragging = store.editor.drag.value?.ghost;
  const hidden = dragging?.kind === 'wire' ? dragging.wireId : null;
  return (
    <g class="wires">
      {Object.values(doc.wires).map((w: Wire) => {
        if (w.id === hidden) return null;
        const from = holePoint(w.from);
        const to = holePoint(w.to);
        if (!from || !to) return null;
        return (
          <WireShape
            key={w.id}
            id={w.id}
            from={from}
            to={to}
            bends={w.bendPoints}
            color={w.color}
            selected={sel?.kind === 'wire' && sel.id === w.id}
          />
        );
      })}
    </g>
  );
}

export function PartShape(props: {
  store: AppStore;
  part: PlacedPart;
  entry: CatalogEntry;
  pins: Record<string, Point>;
  body?: Point | undefined;
  appearance: Appearance;
}) {
  const { store, part, entry, appearance } = props;
  const visual = visualFor(entry.def.kind);
  if (!visual) return null;
  const sim = store.sim;
  const ghost = appearance === 'ghost' || appearance === 'ghost-invalid';
  const reading = !ghost && sim.running.value ? (sim.snapshot.value?.parts[part.id] ?? null) : null;
  const inputs: Record<string, string | number | boolean> = {};
  for (const i of entry.def.inputs ?? []) {
    const v = sim.inputOf(part.id, i.key);
    if (v !== undefined) inputs[i.key] = v;
  }
  return visual.Body({
    part,
    def: entry.def,
    variant: entry.variant,
    pins: props.pins,
    ...(props.body ? { body: props.body } : {}),
    reading: reading && reading.included ? reading : null,
    inputs,
    ...(!ghost && (entry.def.inputs ?? []).some((i) => i.type === 'boolean')
      ? {
          latched:
            store.latched.value.has(part.id) &&
            (entry.def.inputs ?? []).every((i) => i.type !== 'boolean' || inputs[i.key] === true),
        }
      : {}),
    appearance,
    damage: ghost ? null : (sim.damage.value[part.id] ?? null),
  });
}

export function PartsLayer(props: { store: AppStore; doc: CircuitDocument }) {
  const { store, doc } = props;
  const sel = store.editor.selection.value;
  const g = store.editor.drag.value?.ghost;
  const hidden = g?.kind === 'part' ? g.partId : null;
  return (
    <g class="parts">
      {Object.values(doc.parts).map((part) => {
        if (part.id === hidden) return null;
        const entry = store.catalog.variant(part.defId);
        if (!entry.ok) return null;
        return (
          <PartShape
            key={part.id}
            store={store}
            part={part}
            entry={entry.value}
            pins={pinPoints(part)}
            body={part.body}
            appearance={sel?.kind === 'part' && sel.id === part.id ? 'selected' : 'normal'}
          />
        );
      })}
    </g>
  );
}

/** The dragged or placed item, drawn translucent (red when it can't go there). */
export function GhostLayer(props: { store: AppStore; ghost: Ghost | null }) {
  const { store, ghost } = props;
  if (!ghost) return null;
  switch (ghost.kind) {
    case 'part': {
      const entry = store.catalog.variant(ghost.defId);
      if (!entry.ok) return null;
      const existing = ghost.partId ? store.editor.doc.value.parts[ghost.partId] : undefined;
      const part: PlacedPart = existing ?? {
        id: '__ghost',
        defId: ghost.defId,
        label: '',
        rotation: ghost.rotation,
        pinHoles: {},
      };
      return (
        <g class="ghost" data-ghost-valid={String(ghost.valid)}>
          <PartShape
            store={store}
            part={part}
            entry={entry.value}
            pins={ghost.points}
            body={ghost.body}
            appearance={ghost.valid ? 'ghost' : 'ghost-invalid'}
          />
        </g>
      );
    }
    case 'wire':
      return (
        <g class="ghost" data-ghost-valid={String(ghost.valid)}>
          <WireShape
            from={ghost.from}
            to={ghost.to}
            bends={ghost.bendPoints}
            color={ghost.color}
            ghost={ghost.valid ? 'ok' : 'bad'}
          />
        </g>
      );
    case 'rubber':
      return (
        <g class="ghost" data-ghost-valid={String(ghost.valid)}>
          <WireShape
            from={ghost.from}
            to={ghost.to}
            bends={[]}
            color={store.editor.wirePalette.value}
            ghost={ghost.valid ? 'ok' : 'bad'}
          />
        </g>
      );
    case 'probe':
      return <Probe color={ghost.color} at={ghost.point} ghost />;
  }
}

export function Probe(props: { color: 'red' | 'black'; at: Point; ghost?: boolean }) {
  const { at, color } = props;
  // Tip in the hole, handle angled up and away so it doesn't hide neighbouring holes.
  const dir = color === 'red' ? -1 : 1;
  const hx = at.x + dir * 1.2;
  const hy = at.y - 2.4;
  return (
    <g
      class={`probe probe--${color}${props.ghost ? ' probe--ghost' : ''}`}
      {...(props.ghost ? {} : { 'data-probe': color })}
    >
      <line class="probe__shaft" x1={fmt(at.x)} y1={fmt(at.y)} x2={fmt(hx)} y2={fmt(hy)} />
      <rect
        class="probe__grip"
        x={fmt(hx - 0.45)}
        y={fmt(hy - 1.6)}
        width={0.9}
        height={1.8}
        rx={0.3}
        transform={`rotate(${dir * 25} ${fmt(hx)} ${fmt(hy)})`}
      />
      <circle class="probe__tip" cx={fmt(at.x)} cy={fmt(at.y)} r={0.3} />
    </g>
  );
}

export function ProbesLayer(props: { store: AppStore }) {
  const m = props.store.editor.meter.value;
  const d = props.store.editor.drag.value?.target;
  if (m.mode === 'off') return null;
  return (
    <g class="probes">
      {(['black', 'red'] as const).map((color) => {
        const hole = m[color];
        if (hole === null || (d?.kind === 'probe' && d.color === color)) return null;
        const at = holePoint(hole);
        return at ? <Probe key={color} color={color} at={at} /> : null;
      })}
    </g>
  );
}
