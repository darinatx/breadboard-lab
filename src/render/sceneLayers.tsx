/** Wires, parts, probes and drag previews, in board units (Phase 3 design §8). */
import type { HoleKey } from '../board/keys.ts';
import type { CatalogEntry } from '../catalog/index.ts';
import type { CircuitDocument, PlacedPart, Point, Wire, WireColor } from '../circuit/document.ts';
import { holePoint } from '../circuit/geometry.ts';
import { pinPoints } from '../circuit/placement.ts';
import type { AppStore } from '../store/appStore.ts';
import type { Ghost } from '../store/editor.ts';
import { useMemo } from 'preact/hooks';
import { handleBeside, probeLean, type ProbeId } from '../circuit/layout.ts';
import { crossingsOf, type Crossing } from './crossings.ts';
import { bodyRectsOf } from './layout.ts';
import type { FocusItem } from './focus.ts';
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

/** A board handle's touch radius in board units: at least 22 CSS px (ui-guidelines Board handle). */
export function handleHitR(store: AppStore): number {
  const scale = store.viewport.value.scale;
  // 23, not 22: the radius is rounded to 0.001 units when drawn.
  return Math.max(0.45, scale > 0 ? 23 / scale : 0.45);
}

/**
 * A round grip on a selected board item (ui-guidelines Board handle): the dot as drawn, and an
 * invisible, larger circle that takes the pointer.
 */
function BoardHandle(props: {
  at: Point;
  region: string;
  r: number;
  hitR: number;
  bend?: boolean;
}) {
  return (
    <>
      <circle
        class={`wire__handle${props.bend ? ' wire__handle--bend' : ''}`}
        cx={fmt(props.at.x)}
        cy={fmt(props.at.y)}
        r={props.r}
      />
      <circle
        class="board-handle__hit"
        data-region={props.region}
        cx={fmt(props.at.x)}
        cy={fmt(props.at.y)}
        r={fmt(props.hitR)}
      />
    </>
  );
}

/** A four-way arrow, 0.3 units from center to tip (ui-guidelines Board handle: move grip). */
const ARROWS = (() => {
  const t = 0.3; // tip
  const h = 0.11; // arrowhead size
  return [
    `M${-t} 0H${t}M0 ${-t}V${t}`,
    `M${t - h} ${-h}L${t} 0L${t - h} ${h}`,
    `M${-t + h} ${-h}L${-t} 0L${-t + h} ${h}`,
    `M${-h} ${t - h}L0 ${t}L${h} ${t - h}`,
    `M${-h} ${-t + h}L0 ${-t}L${h} ${-t + h}`,
  ]
    .join('')
    .replace(/-?\d*\.\d+/g, (n) => String(Number(Number(n).toFixed(3))));
})();

/** The handle that moves a part's body: a light disc with a four-way arrow (REQ-LAY-006). */
function MoveGrip(props: { at: Point }) {
  return (
    <g transform={`translate(${fmt(props.at.x)} ${fmt(props.at.y)})`}>
      <circle class="board-handle--grip" r={0.5} />
      <path class="board-handle__arrows" d={ARROWS} />
    </g>
  );
}

export function WireShape(props: {
  /** Touch radius of the end and bend handles, in board units. */
  hitR?: number;
  id?: string;
  from: Point;
  to: Point;
  bends: readonly Point[];
  color: WireColor;
  selected?: boolean;
  /** End and bend handles; off for a wire that is one of several selected (REQ-INT-021). */
  handles?: boolean;
  ghost?: 'ok' | 'bad';
}) {
  const d = pathOf(props.from, props.bends, props.to);
  const hit = props.hitR ?? 0.45;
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
      {props.selected && (props.handles ?? true) && !props.ghost && (
        <>
          <BoardHandle at={props.from} region="end:from" r={0.45} hitR={hit} />
          <BoardHandle at={props.to} region="end:to" r={0.45} hitR={hit} />
          {props.bends.map((b, i) => (
            <BoardHandle key={i} at={b} region={`bend:${i}`} r={0.4} hitR={hit} bend />
          ))}
        </>
      )}
    </g>
  );
}

/** What the focus layer lifts, and what it fades (REQ-LAY-002). */
export interface Focus {
  item: FocusItem;
  faded: ReadonlySet<string>;
}
const NO_FOCUS: Focus = { item: null, faded: new Set() };

/** Items drawn as the drag ghost instead of in place: one part, one wire, or a group. */
export function draggedIds(store: AppStore): ReadonlySet<string> {
  const d = store.editor.drag.value;
  const g = d?.ghost;
  if (g?.kind === 'part' && g.partId) return new Set([g.partId]);
  if (g?.kind === 'wire' && g.wireId) return new Set([g.wireId]);
  if (g?.kind === 'items' && d?.target.kind === 'group')
    return new Set([...g.parts.map((p) => p.id), ...g.wires.map((w) => w.id)]);
  return new Set();
}

/** Whether a wire is selected, and whether it gets handles (only when it's the one item). */
function wireSelection(store: AppStore, id: string) {
  const sel = store.editor.selection.value;
  const one = sel?.kind === 'wire' && sel.id === id;
  return { selected: one || store.editor.selectedSet.value.wires.has(id), handles: one };
}

/** A board-colored band under the upper wire where it crosses another (REQ-LAY-009). */
function CrossingOutlines(props: { at: readonly Crossing[] }) {
  return (
    <>
      {props.at.map((c, i) => (
        <line
          key={i}
          class="wire__crossing"
          x1={fmt(c.at.x - c.along.x * c.half)}
          y1={fmt(c.at.y - c.along.y * c.half)}
          x2={fmt(c.at.x + c.along.x * c.half)}
          y2={fmt(c.at.y + c.along.y * c.half)}
        />
      ))}
    </>
  );
}

export function WiresLayer(props: { store: AppStore; doc: CircuitDocument; focus?: Focus }) {
  const { store, doc } = props;
  const focus = props.focus ?? NO_FOCUS;
  const crossings = useMemo(() => crossingsOf(doc), [doc]);
  const hidden = draggedIds(store);
  return (
    <g class="wires">
      {Object.values(doc.wires).map((w: Wire) => {
        if (hidden.has(w.id)) return null;
        if (focus.item?.kind === 'wire' && focus.item.id === w.id) return null;
        const from = holePoint(w.from);
        const to = holePoint(w.to);
        if (!from || !to) return null;
        return (
          <g key={w.id} class={focus.faded.has(w.id) ? 'is-faded' : undefined}>
            <CrossingOutlines at={crossings.filter((c) => c.wireId === w.id)} />
            <WireShape
              id={w.id}
              from={from}
              to={to}
              bends={w.bendPoints}
              color={w.color}
              {...wireSelection(store, w.id)}
              hitR={handleHitR(store)}
            />
          </g>
        );
      })}
    </g>
  );
}

/** A leg end or wire end, drawn in the ends layer above every body (REQ-LAY-001). */
export interface End {
  at: Point;
  kind: 'leg' | 'wire';
  id: string;
}

/** Every inserted leg's hole and every wire's two holes. */
export function endsOf(doc: CircuitDocument): End[] {
  const out: End[] = [];
  for (const part of Object.values(doc.parts))
    for (const hole of Object.values(part.pinHoles)) {
      const at = hole ? holePoint(hole) : null;
      if (at) out.push({ at, kind: 'leg', id: part.id });
    }
  for (const w of Object.values(doc.wires))
    for (const hole of [w.from, w.to]) {
      const at = holePoint(hole);
      if (at) out.push({ at, kind: 'wire', id: w.id });
    }
  return out;
}

/** The ends layer: never hit-tested; the visuals' own end regions stay for that (ADR-014). */
export function EndsLayer(props: { store: AppStore; doc: CircuitDocument }) {
  const { store, doc } = props;
  const set = store.editor.selectedSet.value;
  const hidden = draggedIds(store);
  return (
    <g class="ends" aria-hidden="true">
      {endsOf(doc).map((e, i) =>
        hidden.has(e.id) ? null : (
          <circle
            key={i}
            class={`end end--${e.kind}${(e.kind === 'leg' ? set.parts : set.wires).has(e.id) ? ' end--selected' : ''}`}
            cx={fmt(e.at.x)}
            cy={fmt(e.at.y)}
            r={e.kind === 'leg' ? 0.22 : 0.2}
          />
        ),
      )}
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

export function PartsLayer(props: { store: AppStore; doc: CircuitDocument; focus?: Focus }) {
  const { store, doc } = props;
  const focus = props.focus ?? NO_FOCUS;
  const set = store.editor.selectedSet.value;
  const hidden = draggedIds(store);
  return (
    <g class="parts">
      {Object.values(doc.parts).map((part) => {
        if (hidden.has(part.id)) return null;
        if (focus.item?.kind === 'part' && focus.item.id === part.id) return null;
        const entry = store.catalog.variant(part.defId);
        if (!entry.ok) return null;
        return (
          <g key={part.id} class={focus.faded.has(part.id) ? 'is-faded' : undefined}>
            <PartShape
              store={store}
              part={part}
              entry={entry.value}
              pins={pinPoints(part)}
              body={part.body}
              appearance={set.parts.has(part.id) ? 'selected' : 'normal'}
            />
          </g>
        );
      })}
    </g>
  );
}

/** The dragged or placed item, drawn translucent (red when it can't go there). */
/** The focused part or wire, drawn above everything but probes and ghosts (REQ-LAY-002). */
export function FocusLayer(props: { store: AppStore; doc: CircuitDocument; focus: Focus }) {
  const { store, doc, focus } = props;
  const item = focus.item;
  const sel = store.editor.selection.value;
  const g = store.editor.drag.value?.ghost;
  if (!item || draggedIds(store).has(item.id)) return null;
  if (item.kind === 'wire') {
    const w = doc.wires[item.id];
    const from = w ? holePoint(w.from) : null;
    const to = w ? holePoint(w.to) : null;
    if (!w || !from || !to) return null;
    return (
      <g class="focus">
        <WireShape
          id={w.id}
          from={from}
          to={to}
          bends={w.bendPoints}
          color={w.color}
          {...wireSelection(store, w.id)}
          hitR={handleHitR(store)}
        />
      </g>
    );
  }
  const part = doc.parts[item.id];
  const entry = part ? store.catalog.variant(part.defId) : null;
  if (!part || !entry?.ok) return null;
  // A selected part with a one-sided body gets a bend handle beside it (REQ-LAY-006).
  const pins = pinPoints(part);
  const dome =
    !g && entry.value.def.sidedBody && sel?.kind === 'part' && sel.id === part.id
      ? (visualFor(entry.value.def.kind)?.bodyAt?.(pins, part) ?? null)
      : null;
  const legs = Object.values(pins);
  const legMid = legs.length
    ? {
        x: legs.reduce((t, p) => t + p.x, 0) / legs.length,
        y: legs.reduce((t, p) => t + p.y, 0) / legs.length,
      }
    : null;
  const grip = dome && legMid ? handleBeside(dome, legMid) : null;
  return (
    <g class="focus">
      {/* The handle's touch area goes under the part, so a tap on the dome still reaches it. */}
      {grip && (
        <g data-dome-of={part.id}>
          <circle
            class="board-handle__hit"
            data-region="dome"
            cx={fmt(grip.x)}
            cy={fmt(grip.y)}
            r={fmt(handleHitR(store))}
          />
        </g>
      )}
      <PartShape
        store={store}
        part={part}
        entry={entry.value}
        pins={pinPoints(part)}
        body={part.body}
        appearance={store.editor.selectedSet.value.parts.has(part.id) ? 'selected' : 'normal'}
      />
      {grip && (
        <g data-dome-of={part.id} class="dome-handle">
          <MoveGrip at={grip} />
        </g>
      )}
    </g>
  );
}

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
        ...(ghost.bodySide ? { bodySide: ghost.bodySide } : {}),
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
      return <Probe probe={ghost.probe} at={ghost.point} ghost />;
    case 'items':
      return <ItemsGhost store={store} ghost={ghost} />;
    case 'area':
      return (
        <polygon
          class="selection-area"
          aria-hidden="true"
          points={ghost.points.map((p) => `${fmt(p.x)},${fmt(p.y)}`).join(' ')}
        />
      );
  }
}

/** Several parts and wires being moved or pasted, translucent (REQ-INT-022, 023). */
function ItemsGhost(props: { store: AppStore; ghost: Extract<Ghost, { kind: 'items' }> }) {
  const { store, ghost } = props;
  const { x, y } = ghost.offset;
  return (
    <g
      class="ghost"
      data-ghost-valid={String(ghost.valid)}
      data-ghost-items={ghost.parts.length + ghost.wires.length}
      {...(x || y ? { transform: `translate(${fmt(x)} ${fmt(y)})` } : {})}
    >
      {ghost.wires.map((w) => {
        const from = holePoint(w.from);
        const to = holePoint(w.to);
        return from && to ? (
          <WireShape
            key={w.id}
            from={from}
            to={to}
            bends={w.bendPoints}
            color={w.color}
            ghost={ghost.valid ? 'ok' : 'bad'}
          />
        ) : null;
      })}
      {ghost.parts.map((p) => {
        const entry = store.catalog.variant(p.defId);
        return entry.ok ? (
          <PartShape
            key={p.id}
            store={store}
            part={p}
            entry={entry.value}
            pins={pinPoints(p)}
            body={p.body}
            appearance={ghost.valid ? 'ghost' : 'ghost-invalid'}
          />
        ) : null;
      })}
    </g>
  );
}

/** The number on a scope probe's grip, so channels differ by more than color. */
const PROBE_MARK: Partial<Record<ProbeId, string>> = { ch1: '1', ch2: '2', ground: '⏚' };

/**
 * A probe in a hole: the meter's red and black, or the scope's CH1, CH2 and ground clip in the
 * scope colors (REQ-INS-005, REQ-INS-021). Its lead is the shaft; `data-probe` makes it draggable.
 */
export function Probe(props: {
  probe: ProbeId;
  at: Point;
  /** Unit direction of the handle; defaults to the probe's usual lean (REQ-LAY-005). */
  lean?: Point;
  ghost?: boolean;
}) {
  const { at, probe } = props;
  // Tip in the hole, handle leaning away so it doesn't hide what it measures.
  const lean = props.lean ?? probeLean(at, [], probe);
  const SHAFT = 2.68;
  const hx = at.x + lean.x * SHAFT;
  const hy = at.y + lean.y * SHAFT;
  const angle = (Math.atan2(lean.x, -lean.y) * 180) / Math.PI;
  const mark = PROBE_MARK[probe];
  return (
    <g
      class={`probe probe--${probe}${props.ghost ? ' probe--ghost' : ''}`}
      {...(props.ghost ? {} : { 'data-probe': probe })}
    >
      <line class="probe__shaft" x1={fmt(at.x)} y1={fmt(at.y)} x2={fmt(hx)} y2={fmt(hy)} />
      <g transform={`rotate(${fmt(angle)} ${fmt(hx)} ${fmt(hy)})`}>
        <rect
          class="probe__grip"
          x={fmt(hx - 0.45)}
          y={fmt(hy - 1.6)}
          width={0.9}
          height={1.8}
          rx={0.3}
        />
        {mark && (
          <text class="probe__mark" x={fmt(hx)} y={fmt(hy - 0.5)} aria-hidden="true">
            {mark}
          </text>
        )}
      </g>
      <circle class="probe__tip" cx={fmt(at.x)} cy={fmt(at.y)} r={0.3} />
    </g>
  );
}

/** The meter's probes while it's on, and the scope's while it's open (REQ-INS-005, 021). */
export function ProbesLayer(props: { store: AppStore }) {
  const m = props.store.editor.meter.value;
  const sc = props.store.scope.state.value;
  const d = props.store.editor.drag.value?.target;
  const doc = props.store.editor.doc.value;
  const catalog = props.store.catalog;
  // Recomputed when a probe's hole or the parts change, not while dragging (design §5 Probes).
  const bodies = useMemo(() => [...bodyRectsOf(doc, catalog).values()].flat(), [doc, catalog]);
  const placed: [ProbeId, HoleKey | null][] = [
    ...(sc.open
      ? ([
          ['ground', sc.ground],
          ['ch2', sc.channels[1].probe],
          ['ch1', sc.channels[0].probe],
        ] as [ProbeId, HoleKey | null][])
      : []),
    ...(m.mode !== 'off'
      ? ([
          ['black', m.black],
          ['red', m.red],
        ] as [ProbeId, HoleKey | null][])
      : []),
  ];
  if (placed.length === 0) return null;
  return (
    <g class="probes">
      {placed.map(([probe, hole]) => {
        if (hole === null || (d?.kind === 'probe' && d.probe === probe)) return null;
        const at = holePoint(hole);
        return at ? (
          <Probe key={probe} probe={probe} at={at} lean={probeLean(at, bodies, probe)} />
        ) : null;
      })}
    </g>
  );
}
