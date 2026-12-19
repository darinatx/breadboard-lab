/**
 * Slider row (guidelines §3; Phase 7a design §2.1, §5.8; REQ-INS-025, REQ-UI-011): label and
 * value in words above a full-width range, with − and + step buttons. Hook-free view; the
 * part card's `PartSliders` sends values to the sim at frame rate and announces them.
 */
import { useMemo, useRef, useState } from 'preact/hooks';
import { normalizeInput } from '../catalog/inputs.ts';
import type { AppStore } from '../store/appStore.ts';
import {
  createAnnouncer,
  createLiveSlider,
  nudge,
  sliderKey,
  valueText,
  type NumberInput,
} from './slider.ts';

export function SliderRow(props: {
  id: string;
  def: NumberInput;
  value: number;
  /** While dragging: a snapped value. */
  onInput: (v: number) => void;
  /** A release, a key or a button: the value to keep. */
  onCommit: (v: number) => void;
  /** Why the value can't change ("Set by the lesson"); disables the row. */
  fixed?: string | undefined;
  /** The latest polite announcement. */
  announce?: string | undefined;
  /** The value in words, when not the input's own ("0.1×" for the Time menu's speeds). */
  text?: ((v: number) => string) | undefined;
}) {
  const { id, def, value, fixed } = props;
  const words = props.text ?? ((v: number) => valueText(def, v));
  const snap = (raw: string) => normalizeInput(def, Number(raw)) as number | null;
  const hintId = `${id}-hint`;
  const name = def.label.toLowerCase();
  const fill = ((value - def.min) / (def.max - def.min)) * 100;
  return (
    <div class="slider-row" data-input={def.key}>
      <div class="slider-row__head">
        <label class="slider-row__label" for={id}>
          {def.label}
        </label>
        <span class="slider-row__value" data-value={def.key}>
          {words(value)}
        </span>
      </div>
      <div class="slider-row__track">
        <button
          type="button"
          class="icon-button slider-row__step"
          aria-label={`Decrease ${name}`}
          disabled={!!fixed || value <= def.min}
          onClick={() => props.onCommit(nudge(def, value, -1))}
        >
          <span aria-hidden="true">−</span>
        </button>
        <input
          type="range"
          class="slider"
          id={id}
          min={def.min}
          max={def.max}
          step={def.step}
          value={value}
          disabled={!!fixed}
          aria-valuetext={words(value)}
          {...(fixed ? { 'aria-describedby': hintId } : {})}
          style={{ '--fill': `${fill.toFixed(2)}%` }}
          onKeyDown={(e: { key: string; preventDefault(): void }) => {
            const next = sliderKey(def, value, e.key);
            if (next === null) return;
            e.preventDefault();
            props.onCommit(next);
          }}
          onInput={(e: { currentTarget: { value: string } }) => {
            const v = snap(e.currentTarget.value);
            if (v !== null) props.onInput(v);
          }}
          // The release is the native `change`, added here rather than as onChange: the app
          // loads preact/compat, whose vnode hook turns an input's onChange into a second
          // `input` listener, which would commit every movement (T17, exit review).
          ref={(el: HTMLInputElement | null) => {
            if (!el) return;
            const release = () => {
              const v = snap(el.value);
              if (v !== null) props.onCommit(v);
            };
            el.addEventListener('change', release);
            return () => el.removeEventListener('change', release);
          }}
        />
        <button
          type="button"
          class="icon-button slider-row__step"
          aria-label={`Increase ${name}`}
          disabled={!!fixed || value >= def.max}
          onClick={() => props.onCommit(nudge(def, value, 1))}
        >
          <span aria-hidden="true">+</span>
        </button>
      </div>
      {fixed && (
        <p class="slider-row__hint" id={hintId}>
          {fixed}
        </p>
      )}
      <span class="visually-hidden" aria-live="polite">
        {props.announce ?? ''}
      </span>
    </div>
  );
}

const ANNOUNCE_MS = 500;

/** One live slider: frame-rate sending while dragging, polite announcements (design §5.8). */
function LiveSlider(props: { store: AppStore; partId: string; def: NumberInput }) {
  const { store, partId, def } = props;
  const [said, setSaid] = useState('');
  const announcer = useRef(createAnnouncer(ANNOUNCE_MS)).current;
  const live = useMemo(
    () =>
      createLiveSlider<number>(
        (v) => store.sim.setInput(partId, def.key, v),
        (cb) => requestAnimationFrame(cb),
        (v, force) => {
          const text = announcer(valueText(def, v), performance.now(), force);
          if (text !== null) setSaid(text);
        },
      ),
    [store, partId, def, announcer],
  );
  const cur = store.sim.inputOf(partId, def.key);
  const value = typeof cur === 'number' ? cur : def.default;
  return (
    <SliderRow
      id={`slider-${partId}-${def.key}`}
      def={def}
      value={value}
      announce={said}
      onInput={live.onInput}
      onCommit={live.onCommit}
    />
  );
}

/** A part's number inputs as Slider rows; inputs aren't edits, so nothing goes to undo. */
export function PartSliders(props: {
  store: AppStore;
  partId: string;
  inputs: readonly NumberInput[];
}) {
  if (props.inputs.length === 0) return null;
  return (
    <div class="slider-rows" data-testid="sliders">
      {props.inputs.map((d) => (
        <LiveSlider key={d.key} store={props.store} partId={props.partId} def={d} />
      ))}
    </div>
  );
}
