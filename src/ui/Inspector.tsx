/**
 * Inspector for the selected part or wire (REQ-INS-010, REQ-INT-013, REQ-INT-018), with
 * limits, heat and damage (REQ-INS-011, REQ-FAIL-012, REQ-FAIL-015).
 */
import { holeName } from './holeText.ts';
import { WIRE_COLORS } from '../circuit/document.ts';
import { WIRE_HEX } from '../render/sceneLayers.tsx';
import type { AppStore } from '../store/appStore.ts';
import {
  ratingsOf,
  type FailureDef,
  type PartDef,
  type PinDef,
  type Ratings,
} from '../catalog/define.ts';
import type { PartReading } from '../sim/snapshot.ts';
import { limitRows, pinShort, ratingTiles, si, type LimitRow } from './format.ts';
import { ValueMenu } from './ValueMenu.tsx';
import { acrossOf, DAMAGE_TEXT, heatShown, partStatus, shownValue } from './inspectorValues.ts';
import { PartActionButton } from './controls.tsx';
import { GroupInspector } from './GroupInspector.tsx';
import { Icon } from './kit/icons.tsx';
import { setSize } from '../circuit/selection.ts';

export function Inspector(props: { store: AppStore; onClose?: (() => void) | undefined }) {
  const { store, onClose } = props;
  const sel = store.editor.selection.value;
  if (!sel && store.editor.group.value) return <GroupInspector store={store} onClose={onClose} />;
  if (!sel) return <p class="inspector__empty">Select a part or wire to see it here.</p>;
  return (
    <>
      <BackToGroup store={store} />
      {sel.kind === 'part' ? (
        <PartInspector store={store} id={sel.id} onClose={onClose} />
      ) : (
        <WireInspector store={store} id={sel.id} onClose={onClose} />
      )}
    </>
  );
}

/** Back to the group this card was opened from (REQ-INS-015). */
export function BackToGroup(props: { store: AppStore }) {
  const back = props.store.groupInspect.returnTo.value;
  if (!back) return null;
  return (
    <button
      type="button"
      class="button button--ghost inspector__back"
      data-testid="inspector-back"
      onClick={() => props.store.groupInspect.back()}
    >
      <Icon name="back" />
      Back to {setSize(back)} selected
    </button>
  );
}

/** Label and name, then icon actions (compact inspector, Phase 3 design §10 rev. 2). */
function Head(props: {
  store: AppStore;
  label: string;
  name: string;
  partId?: string;
  onClose?: (() => void) | undefined;
}) {
  const { store } = props;
  return (
    <div class="inspector__head">
      <div class="inspector__title">
        <h3 class="inspector__label">{props.label}</h3>
        <span class="inspector__name">{props.name}</span>
      </div>
      <div class="inspector__tools">
        {props.partId !== undefined && (
          <PartActionButton store={store} partId={props.partId} icon />
        )}
        <button
          type="button"
          class="icon-button inspector__icon"
          aria-label="Delete"
          title="Delete (Delete key)"
          onClick={() => store.editor.deleteSelected()}
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            width="18"
            height="18"
            class="inspector__glyph"
          >
            <path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" />
          </svg>
        </button>
        {props.onClose && (
          <button
            type="button"
            class="icon-button inspector__icon"
            aria-label="Close inspector"
            onClick={props.onClose}
          >
            <span aria-hidden="true">×</span>
          </button>
        )}
      </div>
    </div>
  );
}

function PartInspector(props: { store: AppStore; id: string; onClose?: (() => void) | undefined }) {
  const { store, id } = props;
  const part = store.editor.doc.value.parts[id];
  const entry = part ? store.catalog.variant(part.defId) : null;
  if (!part || !entry?.ok) return null;
  const { def, variant } = entry.value;
  const running = store.sim.running.value;
  const reading = running ? store.sim.snapshot.value?.parts[id] : undefined;
  const pins = def.pins;
  const status = partStatus(running, reading);
  const across = acrossOf(def, reading);
  const lit = reading?.outputs['lit'];
  const brightness = reading?.outputs['brightness'];
  const charge = reading?.outputs['charge'];
  const ratings = ratingsOf(def, variant);
  const damage = store.sim.damage.value[id];
  const live = !damage && !status && reading;
  // Out of its circuit, a hot part still cools: keep its heat bar (REQ-INS-011).
  const cooling = heatShown(running, reading, !!damage);
  const hasRatings = limitRows(ratings, { current: 0, power: 0, across: 0 }).length > 0;
  return (
    <div class="inspector" data-testid="inspector" data-inspect-part={id}>
      <Head
        store={store}
        label={part.label}
        name={variant.name}
        partId={id}
        onClose={props.onClose}
      />
      <div class="inspector__sub">
        <ValueMenu
          def={offeredVariants(def, store.editor.allowance(), part.defId)}
          defId={part.defId}
          onChoose={(d) => store.editor.setVariant(id, d)}
        />
        {live && typeof lit === 'boolean' && (
          <span class={`inspector__state${lit ? ' inspector__state--on' : ''}`} data-value="state">
            {lit ? `Lit, ${Math.round(Number(brightness ?? 0) * 100)}%` : 'Off'}
          </span>
        )}
        {damage && (
          <span class="inspector__state inspector__state--damaged" data-testid="inspector-damage">
            {DAMAGE_TEXT[damage.kind]}
          </span>
        )}
        {!damage && status && (
          <span class="inspector__state" data-testid="inspector-status">
            {status}
          </span>
        )}
        {live && typeof charge === 'number' && (
          <span class="inspector__state" data-value="charge">
            Charge {Math.round(charge * 100)}%
          </span>
        )}
      </div>
      {damage ? (
        <DamageNote store={store} id={id} effect={def.failure?.effect} />
      ) : status || !reading ? (
        <>
          <RatingList ratings={ratings} />
          {cooling !== null && hasRatings && <HeatBar heat={cooling} />}
        </>
      ) : (
        <Readings
          ratings={ratings}
          reading={reading}
          across={across}
          showVoltage={across !== null && pins.length === 2}
          shown={(x) => shownValue(def, x)}
          pins={pins}
        />
      )}
    </div>
  );
}

export function WireSwatches(props: { store: AppStore; id: string; onDone?: () => void }) {
  const { store, id } = props;
  const wire = store.editor.doc.value.wires[id];
  if (!wire) return null;
  return (
    <div class="swatches" role="radiogroup" aria-label="Wire color">
      {WIRE_COLORS.map((c) => (
        <button
          key={c}
          type="button"
          role="radio"
          aria-checked={wire.color === c}
          aria-label={c}
          class="swatch"
          style={{ background: WIRE_HEX[c] }}
          onClick={() => {
            store.editor.setWireColor(id, c);
            props.onDone?.();
          }}
        />
      ))}
    </div>
  );
}

function WireInspector(props: { store: AppStore; id: string; onClose?: (() => void) | undefined }) {
  const { store, id } = props;
  const wire = store.editor.doc.value.wires[id];
  if (!wire) return null;
  return (
    <div class="inspector" data-testid="inspector" data-inspect-wire={id}>
      <Head
        store={store}
        label="Wire"
        name={`${holeName(wire.from)} → ${holeName(wire.to)}`}
        onClose={props.onClose}
      />
      <WireSwatches store={store} id={id} />
    </div>
  );
}

/** A damaged part: what the damage does, and Replace (REQ-FAIL-012, REQ-FAIL-015). */
function DamageNote(props: {
  store: AppStore;
  id: string;
  effect: FailureDef['effect'] | undefined;
}) {
  return (
    <div class="inspector__damage">
      <p class="inspector__effect" data-testid="inspector-damage-effect">
        {props.effect === 'open'
          ? 'It no longer conducts, so the circuit is open here.'
          : 'It still works, but not as well as before.'}
      </p>
      <button
        type="button"
        class="button button--primary inspector__replace"
        onClick={() => props.store.replacePart(props.id)}
      >
        Replace
      </button>
    </div>
  );
}

function RatingList(props: { ratings: Ratings }) {
  const tiles = ratingTiles(props.ratings);
  if (tiles.length === 0) return null;
  return (
    <div class="tiles" role="group" aria-label="Limits" data-testid="inspector-ratings">
      {tiles.map((t) => (
        <div class="tile" key={t.key} data-rating={t.key}>
          <span class="tile__label">{t.label}</span>
          <span class="tile__value">{t.value}</span>
        </div>
      ))}
    </div>
  );
}

/** Small reading tile: label, value and, for a rated value, its limit and a bar (REQ-INS-011). */
function Tile(props: {
  label: string;
  value: string;
  valueKey: string;
  limit?: LimitRow | undefined;
}) {
  const l = props.limit;
  return (
    <div
      class={`tile${l ? ` limit limit--${l.level}` : ''}`}
      {...(l ? { 'data-limit': l.key, 'data-level': l.level } : {})}
    >
      <span class="tile__label">{props.label}</span>
      <span class="tile__value" data-value={props.valueKey}>
        {props.value}
      </span>
      {l && (
        <>
          <span class="tile__limit" title={`Limit ${l.max}`}>
            of {l.max}
          </span>
          <span class="tile__bar" aria-hidden="true">
            <i style={{ width: `${Math.min(l.fraction, 1) * 100}%` }} />
          </span>
        </>
      )}
    </div>
  );
}

const SHORT = { digits: 3 } as const;

/** The part's heat, from cool to failing (REQ-INS-011). */
function HeatBar(props: { heat: number }) {
  return (
    <label class="heat">
      <span class="heat__label">Heat</span>
      <meter
        class="heat__bar"
        data-testid="heat"
        min={0}
        max={1}
        low={0.5}
        high={0.8}
        optimum={0}
        value={Math.min(props.heat, 1)}
      />
    </label>
  );
}

/** Live readings as tiles, limits inside them, the heat bar and pin tiles (REQ-INS-010, 011). */
function Readings(props: {
  ratings: Ratings;
  reading: PartReading;
  across: number | null;
  showVoltage: boolean;
  shown: (x: number) => number;
  pins: readonly PinDef[];
}) {
  const { reading, shown } = props;
  const rows = limitRows(props.ratings, {
    current: reading.current,
    power: reading.power,
    across: props.across ?? 0,
  });
  const row = (k: LimitRow['key']) => rows.find((r) => r.key === k);
  const heat = reading.heat ?? 0;
  return (
    <>
      <div class="tiles" data-testid="inspector-limits">
        {props.showVoltage && (
          <Tile
            label={row('reverse') ? 'Reverse' : 'Voltage'}
            valueKey="voltage"
            value={si(shown(props.across ?? 0), 'V', SHORT)}
            limit={row('reverse')}
          />
        )}
        <Tile
          label="Current"
          valueKey="current"
          value={si(shown(reading.current), 'A', SHORT)}
          limit={row('current')}
        />
        <Tile
          label="Power"
          valueKey="power"
          value={si(reading.power, 'W', SHORT)}
          limit={row('power')}
        />
      </div>
      {rows.length > 0 && <HeatBar heat={heat} />}
      <div class="tiles tiles--pins" aria-label="Pin voltages" role="group">
        {props.pins.map((p) => (
          <div class="tile tile--pin" key={p.id} data-pin={p.id} title={`Pin ${p.label}`}>
            <span class="tile__label">{pinShort(p.label)}</span>
            <span class="tile__value">{si(reading.pinVoltages[p.id] ?? 0, 'V', SHORT)}</span>
          </div>
        ))}
      </div>
    </>
  );
}

/** In a lesson the value menu offers only the bin's values, plus the current one. */
function offeredVariants(
  def: PartDef,
  allow: { parts: readonly { defId: string }[] } | null,
  current: string,
): PartDef {
  if (!allow) return def;
  return {
    ...def,
    variants: def.variants.filter(
      (v) => v.defId === current || allow.parts.some((p) => p.defId === v.defId),
    ),
  };
}
