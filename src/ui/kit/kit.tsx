/**
 * Shared UI components (specs/ui-guidelines.md §3, Phase 4b design §5, ADR-011).
 * Hook-free so every surface, on every screen size, renders them the same way.
 */
import type { ComponentChildren, JSX } from 'preact';

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-');

/** Icon-only button; the label is required and becomes its accessible name. */
export function IconButton(props: {
  label: string;
  onClick: () => void;
  children: ComponentChildren;
  title?: string | undefined;
  class?: string | undefined;
}) {
  return (
    <button
      type="button"
      class={`icon-button${props.class ? ` ${props.class}` : ''}`}
      aria-label={props.label}
      title={props.title ?? props.label}
      onClick={props.onClick}
    >
      <span aria-hidden="true">{props.children}</span>
    </button>
  );
}

/** Panel: title left, actions, Close last (guidelines §3). */
export function Panel(props: {
  title: string;
  children: ComponentChildren;
  actions?: ComponentChildren;
  onClose?: (() => void) | undefined;
  class?: string | undefined;
  role?: 'dialog' | 'region' | undefined;
  testId?: string | undefined;
  /** Hide the head where a sheet already shows the title. */
  bare?: boolean | undefined;
}) {
  return (
    <section
      class={`panel${props.class ? ` ${props.class}` : ''}`}
      aria-label={props.title}
      {...(props.role ? { role: props.role } : {})}
      {...(props.testId ? { 'data-testid': props.testId } : {})}
    >
      {!props.bare && (
        <div class="panel__head">
          <h2 class="panel__title">{props.title}</h2>
          <div class="panel__actions">
            {props.actions}
            {props.onClose && (
              <IconButton label={`Close ${props.title.toLowerCase()}`} onClick={props.onClose}>
                ×
              </IconButton>
            )}
          </div>
        </div>
      )}
      {props.children}
    </section>
  );
}

/** A titled group inside a panel. */
export function Section(props: { title: string; children: ComponentChildren }) {
  return (
    <div class="section">
      <h3 class="section__title">{props.title}</h3>
      {props.children}
    </div>
  );
}

/** Full-width setting: label and hint left, switch right (guidelines §3). */
export function SettingRow(props: {
  label: string;
  hint?: string | undefined;
  checked: boolean;
  onChange: (on: boolean) => void;
}) {
  const hintId = `hint-${slug(props.label)}`;
  return (
    <button
      type="button"
      role="switch"
      class="setting-row"
      aria-checked={props.checked}
      aria-label={props.label}
      {...(props.hint ? { 'aria-describedby': hintId } : {})}
      onClick={() => props.onChange(!props.checked)}
    >
      <span class="setting-row__text">
        <span class="setting-row__label">{props.label}</span>
        {props.hint && (
          <span class="setting-row__hint" id={hintId}>
            {props.hint}
          </span>
        )}
      </span>
      <span class="switch__track" aria-hidden="true">
        <span class="switch__thumb" />
      </span>
    </button>
  );
}

/** Label over value; never narrower than its value (guidelines §3). */
export function Tile(props: {
  label: string;
  value: string;
  class?: string | undefined;
  title?: string | undefined;
  valueAttrs?: Record<string, string> | undefined;
  attrs?: Record<string, string> | undefined;
  children?: ComponentChildren;
}) {
  return (
    <div
      class={`tile${props.class ? ` ${props.class}` : ''}`}
      {...(props.title ? { title: props.title } : {})}
      {...props.attrs}
    >
      <span class="tile__label">{props.label}</span>
      <span class="tile__value" {...props.valueAttrs}>
        {props.value}
      </span>
      {props.children}
    </div>
  );
}

/** Label left, value right: replaces bullet lists. */
export function Row(props: { label: string; children: ComponentChildren }) {
  return (
    <div class="row">
      <span class="row__label">{props.label}</span>
      <span class="row__value">{props.children}</span>
    </div>
  );
}

/** Keyboard keys, one keycap each. */
export function Keycap(props: { keys: readonly string[] }) {
  return (
    <span class="keys">
      {props.keys.map((k) => (
        <kbd key={k} class="keycap">
          {k}
        </kbd>
      ))}
    </span>
  );
}

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  /** Accessible name when the label is a symbol. */
  name?: string;
  /** Dimmed and not choosable (guidelines §6). */
  disabled?: boolean;
}

/** The keys a segmented control moves its choice by: one step, wrapping, or to an end. */
const SEGMENT_STEP: Record<string, number> = {
  ArrowRight: 1,
  ArrowDown: 1,
  ArrowLeft: -1,
  ArrowUp: -1,
};

/**
 * The choice a key moves a segmented control to (guidelines §3): arrows step and wrap, Home and
 * End go to the ends, disabled segments are skipped. Null for any other key.
 */
export function segmentedKey<T extends string>(
  options: readonly SegmentedOption<T>[],
  value: T,
  key: string,
): T | null {
  const open = options.filter((o) => !o.disabled);
  if (open.length === 0) return null;
  if (key === 'Home') return open[0]?.value ?? null;
  if (key === 'End') return open[open.length - 1]?.value ?? null;
  const step = SEGMENT_STEP[key];
  if (step === undefined) return null;
  const i = open.findIndex((o) => o.value === value);
  const from = i < 0 ? (step > 0 ? -1 : 0) : i;
  return open[(from + step + open.length) % open.length]?.value ?? null;
}

/**
 * 2–5 exclusive choices, equal widths, the chosen one filled. One Tab stop; arrow keys, Home and
 * End move the choice, which follows the focus.
 */
export function Segmented<T extends string>(props: {
  label: string;
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (v: T) => void;
  optionClass?: string | undefined;
}): JSX.Element {
  const chosen = props.options.some((o) => o.value === props.value && !o.disabled);
  const first = props.options.find((o) => !o.disabled)?.value;
  return (
    <div
      class="segmented"
      role="radiogroup"
      aria-label={props.label}
      onKeyDown={(ev: KeyboardEvent) => {
        const next = segmentedKey(props.options, props.value, ev.key);
        if (next === null) return;
        // Ours alone: the board's arrow keys (pan, a selected knob) don't also act.
        ev.preventDefault();
        ev.stopPropagation();
        props.onChange(next);
        const host = ev.currentTarget as HTMLElement | null;
        host?.querySelector<HTMLElement>(`[data-option="${CSS.escape(next)}"]`)?.focus();
      }}
    >
      {props.options.map((o) => {
        const on = props.value === o.value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            aria-label={o.name ?? o.label}
            tabIndex={on || (!chosen && o.value === first) ? 0 : -1}
            data-option={o.value}
            class={`segmented__option${props.optionClass ? ` ${props.optionClass}` : ''}`}
            disabled={o.disabled}
            onClick={() => props.onChange(o.value)}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** Full-width list row: leading, title over subtitle, trailing meta (Phase 5; guidelines §3). */
export function ListRow(props: {
  title: string;
  subtitle?: string | undefined;
  leading?: ComponentChildren;
  trailing?: ComponentChildren;
  disabled?: boolean | undefined;
  onClick: () => void;
  testId?: string | undefined;
}) {
  return (
    <button
      type="button"
      class="list-row"
      disabled={props.disabled}
      onClick={props.onClick}
      {...(props.testId ? { 'data-testid': props.testId } : {})}
    >
      {props.leading !== undefined && <span class="list-row__leading">{props.leading}</span>}
      <span class="list-row__text">
        <span class="list-row__title">{props.title}</span>
        {props.subtitle && <span class="list-row__subtitle">{props.subtitle}</span>}
      </span>
      {props.trailing !== undefined && <span class="list-row__trailing">{props.trailing}</span>}
    </button>
  );
}

/** Three stars; never interactive (Phase 5; guidelines §3). */
export function StarRating(props: { stars: number }) {
  const n = Math.max(0, Math.min(3, props.stars));
  return (
    <span class="stars" role="img" aria-label={`${n} of 3 stars`} data-stars={n}>
      {[0, 1, 2].map((i) => (
        <svg
          key={i}
          class={`star${i < n ? ' star--on' : ''}`}
          viewBox="0 0 20 20"
          aria-hidden="true"
        >
          <path d="M10 2.8l2.2 4.6 5 .7-3.6 3.5.9 5-4.5-2.4-4.5 2.4.9-5L2.8 8.1l5-.7z" />
        </svg>
      ))}
    </span>
  );
}

/** Objective row: status icon, text, optional live line (Phase 5; guidelines §3). */
export function ChecklistRow(props: {
  done: boolean;
  children: ComponentChildren;
  live?: string | undefined;
  liveStatus?: 'ok' | 'warn' | undefined;
  testId?: string | undefined;
}) {
  return (
    <li
      class={`checklist-row${props.done ? ' checklist-row--done' : ''}`}
      data-done={String(props.done)}
      {...(props.testId ? { 'data-testid': props.testId } : {})}
    >
      <svg class="checklist-row__icon" viewBox="0 0 20 20" aria-hidden="true">
        <path
          d={
            props.done
              ? 'M10 2.5a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15zM6.5 10.2l2.4 2.4 4.6-5'
              : 'M10 2.5a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15z'
          }
        />
      </svg>
      <span class="checklist-row__text">
        <span>
          <span class="visually-hidden">{props.done ? 'Done: ' : 'To do: '}</span>
          {props.children}
        </span>
        {props.live && (
          <span class={`checklist-row__live status-text--${props.liveStatus ?? 'warn'}`}>
            {props.live}
          </span>
        )}
      </span>
    </li>
  );
}

/** Setting row with a button on the right instead of a switch (Phase 5; guidelines §3). */
export function SettingActionRow(props: {
  label: string;
  hint?: string | undefined;
  action: string;
  onClick: () => void;
}) {
  return (
    <div class="setting-row setting-row--action">
      <span class="setting-row__text">
        <span class="setting-row__label">{props.label}</span>
        {props.hint && <span class="setting-row__hint">{props.hint}</span>}
      </span>
      <button type="button" class="button" onClick={props.onClick}>
        {props.action}
      </button>
    </div>
  );
}

/** Labelled one-line text field (Phase 6; guidelines Text field). Read-only fields select all. */
export function TextField(props: {
  label: string;
  value: string;
  onInput?: ((v: string) => void) | undefined;
  readOnly?: boolean | undefined;
  hint?: string | undefined;
  error?: string | undefined;
  maxLength?: number | undefined;
  testId?: string | undefined;
  onEnter?: (() => void) | undefined;
}) {
  const id = `field-${slug(props.label)}`;
  const note = props.error ?? props.hint;
  return (
    <div class="text-field">
      <label class="text-field__label" for={id}>
        {props.label}
      </label>
      <input
        id={id}
        class="text-field__input"
        type="text"
        value={props.value}
        readOnly={props.readOnly}
        spellcheck={false}
        autocomplete="off"
        {...(props.maxLength ? { maxLength: props.maxLength } : {})}
        {...(props.testId ? { 'data-testid': props.testId } : {})}
        {...(note ? { 'aria-describedby': `${id}-note` } : {})}
        {...(props.error ? { 'aria-invalid': true } : {})}
        onFocus={(e) => props.readOnly && (e.currentTarget as HTMLInputElement).select()}
        onInput={(e) => props.onInput?.((e.currentTarget as HTMLInputElement).value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && props.onEnter) {
            e.preventDefault();
            props.onEnter();
          }
        }}
      />
      {note && (
        <span
          id={`${id}-note`}
          class={`text-field__note${props.error ? ' status-text--warn' : ''}`}
        >
          {note}
        </span>
      )}
    </div>
  );
}

export interface ValueSelectOption {
  value: string;
  label: string;
}

/**
 * Value select (guidelines §3): a native select drawn like the value menu's button, for a short
 * list where a second popover would stack on the first. Touch opens the platform's picker.
 * Named by a visible label (`id` + `<label for>`) or by `label` as its aria-label.
 */
export function ValueSelect(props: {
  options: readonly ValueSelectOption[];
  value: string;
  onChange: (v: string) => void;
  id?: string | undefined;
  /** Its aria-label, when no visible label names it. */
  label?: string | undefined;
  testId?: string | undefined;
}): JSX.Element {
  return (
    <span class="value-select">
      <select
        class="value-select__control"
        value={props.value}
        {...(props.id ? { id: props.id } : {})}
        {...(props.label ? { 'aria-label': props.label } : {})}
        {...(props.testId ? { 'data-testid': props.testId } : {})}
        onChange={(e: { currentTarget: { value: string } }) =>
          props.onChange(e.currentTarget.value)
        }
      >
        {props.options.map((o) => (
          <option key={o.value} value={o.value} selected={o.value === props.value}>
            {o.label}
          </option>
        ))}
      </select>
      <svg class="value__chevron" viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">
        <path d="M3 4.5 6 7.5 9 4.5" />
      </svg>
    </span>
  );
}
