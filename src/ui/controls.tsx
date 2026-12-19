/** Run controls, history and tool buttons, selection bar, context menu, notice (design §10). */
import { Fragment, type Ref } from 'preact';
import { signal, type Signal } from '@preact/signals';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { AppStore } from '../store/appStore.ts';
import { WireSwatches } from './Inspector.tsx';
import { Icon } from './kit/icons.tsx';
import { Keycap, ValueSelect } from './kit/kit.tsx';
import { SliderRow } from './SliderRow.tsx';
import { createAnnouncer, type NumberInput } from './slider.ts';
import {
  SPEEDS,
  STEP_SIZES,
  runStatusText,
  speedText,
  stepSizeText,
  timeMenuHolds,
  type TimeMenuHolds,
} from './runStatus.ts';
import { setSize } from '../circuit/selection.ts';
import { bodyRectsOf } from '../render/layout.ts';
import { groupBoardBox, screenBox, toolbarPlace } from './selectionToolbar.ts';
import type { Box } from './inspectorSide.ts';

const mod =
  typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || '')
    ? '⌘'
    : 'Ctrl';

/**
 * The Run group (guidelines §4; Phase 7a §2.1): Run/Stop, Pause (Resume while paused), Step
 * (only while paused), Time (labelled with the speed; a Menu of speeds and step size), Reset.
 * The Time menu takes Step, Reset and Pause as the header narrows, and all three on phones.
 */
export function RunControls(props: {
  store: AppStore;
  phone?: boolean;
  width?: number;
  /** A lesson: its Repair all may move into the Time menu. */
  lesson?: boolean;
}) {
  const { store } = props;
  const phone = props.phone ?? false;
  const sim = store.sim;
  const running = sim.running.value;
  const paused = sim.paused.value;
  const holds = timeMenuHolds(props.width ?? Infinity, phone, props.lesson ?? false);
  return (
    <>
      {/* The main action: filled while stopped; Stop is plain with a red square (REQ-UI-002). */}
      <button
        type="button"
        class={`button run-button${running ? ' run-button--on' : ' button--primary'}`}
        aria-pressed={running}
        data-testid="run"
        onClick={() => sim.toggleRunning()}
      >
        <Icon name={running ? 'stop' : 'play'} />
        <span class="button__text">{running ? 'Stop' : 'Run'}</span>
      </button>
      {!holds.pause && (
        <button
          type="button"
          class="button"
          disabled={!running}
          aria-keyshortcuts="Space"
          data-testid="pause"
          title={paused ? 'Carry on running (Space)' : 'Freeze time, keep the power on (Space)'}
          onClick={() => (paused ? sim.resume() : sim.pause())}
        >
          <Icon name={paused ? 'play' : 'pause'} />
          <span class="button__text">{paused ? 'Resume' : 'Pause'}</span>
        </button>
      )}
      {!holds.step && (
        <button
          type="button"
          class="button"
          disabled={!(running && paused)}
          aria-keyshortcuts="."
          data-testid="step"
          title={`Move time on ${stepSizeText(sim.stepSize.value)} (.)`}
          onClick={() => sim.step()}
        >
          <Icon name="step" />
          <span class="button__text">Step</span>
        </button>
      )}
      <TimeButton store={store} phone={phone} holds={holds} />
      {!holds.reset && (
        <button type="button" class="button" data-testid="reset" onClick={() => sim.reset()}>
          <Icon name="reset" />
          <span class="button__text">Reset</span>
        </button>
      )}
    </>
  );
}

/** Whether the Time menu is open, per store, and how to stop listening when it closes. */
interface TimeMenuState {
  open: Signal<boolean>;
  off: (() => void) | null;
  /** The speed slider's latest polite announcement (guidelines Slider row). */
  said: Signal<string>;
  announce: ReturnType<typeof createAnnouncer>;
}
const timeMenus = new WeakMap<AppStore, TimeMenuState>();
function timeMenu(store: AppStore) {
  let m = timeMenus.get(store);
  if (!m)
    timeMenus.set(
      store,
      (m = { open: signal(false), off: null, said: signal(''), announce: createAnnouncer(500) }),
    );
  return m;
}

function closeTimeMenu(store: AppStore, refocus: boolean) {
  const m = timeMenu(store);
  m.off?.();
  m.off = null;
  m.open.value = false;
  if (refocus)
    [...document.querySelectorAll<HTMLElement>('.time-menu__button')]
      .find((b) => b.offsetParent !== null)
      ?.focus();
}

/** Opens the Time menu; a press outside it or Escape closes it (guidelines Menu / popover). */
function openTimeMenu(store: AppStore) {
  const m = timeMenu(store);
  if (m.open.peek()) return;
  const outside = (ev: PointerEvent) => {
    if (!(ev.target instanceof Element) || !ev.target.closest('.time-menu'))
      closeTimeMenu(store, false);
  };
  const key = (ev: KeyboardEvent) => {
    if (ev.key === 'Escape') closeTimeMenu(store, true);
  };
  const t = setTimeout(() => document.addEventListener('pointerdown', outside), 0);
  document.addEventListener('keydown', key);
  m.off = () => {
    clearTimeout(t);
    document.removeEventListener('pointerdown', outside);
    document.removeEventListener('keydown', key);
  };
  m.open.value = true;
}

/** Time: labelled with the speed ("1×"); opens the Time menu (REQ-INS-020). */
export function TimeButton(props: { store: AppStore; phone: boolean; holds: TimeMenuHolds }) {
  const { store } = props;
  const open = timeMenu(store).open.value;
  const label = speedText(store.sim.speed.value);
  return (
    <div class="time-menu">
      <button
        type="button"
        class="button time-menu__button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`Time: ${label}`}
        data-testid="time"
        title="Speed and step size"
        onClick={() => (open ? closeTimeMenu(store, false) : openTimeMenu(store))}
      >
        <Icon name="chevron" />
        <span class="button__text">{label}</span>
      </button>
      {open && (
        <TimeMenuView
          store={store}
          phone={props.phone}
          holds={props.holds}
          onDone={() => closeTimeMenu(store, true)}
        />
      )}
    </div>
  );
}

const STEP_OPTIONS = STEP_SIZES.map((v) => ({ value: String(v), label: stepSizeText(v) }));

/** Speed as a Slider row over the seven speeds, by index (design §2.1). */
const SPEED_DEF: NumberInput = {
  type: 'number',
  key: 'speed',
  label: 'Speed',
  min: 0,
  max: SPEEDS.length - 1,
  step: 1,
  default: SPEEDS.indexOf(1),
  unit: '',
};
const speedAt = (i: number) => SPEEDS[Math.round(i)] ?? 1;
const speedIndex = (v: number) => {
  const i = (SPEEDS as readonly number[]).indexOf(v);
  return i < 0 ? SPEEDS.indexOf(1) : i;
};

const speedAtText = (i: number) => speedText(speedAt(i));

const HOLDS_NONE: TimeMenuHolds = { pause: false, step: false, reset: false, repair: false };

function StepSizeSelect(props: { store: AppStore; id?: string; label?: string }) {
  const sim = props.store.sim;
  return (
    <ValueSelect
      id={props.id}
      label={props.label}
      testId="step-size"
      value={String(sim.stepSize.value)}
      options={STEP_OPTIONS}
      onChange={(v) => {
        // Only the size: the next Step uses it (design §2.1).
        const next = STEP_SIZES.find((x) => String(x) === v);
        if (next !== undefined) sim.setStepSize(next);
      }}
    />
  );
}

/**
 * The Time menu, a non-modal dialog (guidelines Menu / popover; REQ-INS-019, 020): one row of
 * the Run controls it holds (Pause, Step with its size beside it, Reset), a lesson's Repair all,
 * then Speed as a Slider row over the seven speeds. Where the header shows Step, the size is its
 * own row. Pause, Step, the size and the speed leave it open; Reset and Repair all close it.
 * Hook-free.
 */
export function TimeMenuView(props: {
  store: AppStore;
  /** A bottom sheet rather than a dropdown. */
  phone: boolean;
  holds?: TimeMenuHolds;
  onDone: () => void;
}) {
  const { store, onDone } = props;
  const holds = props.holds ?? HOLDS_NONE;
  const sim = store.sim;
  const running = sim.running.value;
  const paused = sim.paused.value;
  const m = timeMenu(store);
  const index = speedIndex(sim.speed.value);
  // Seven speeds: a drag sends at most six changes, so each goes at once.
  const send = (i: number, release: boolean) => {
    const v = speedAt(i);
    if (v !== sim.speed.peek()) sim.setSpeed(v);
    const said = m.announce(speedText(v), performance.now(), release);
    if (said !== null) m.said.value = said;
  };
  const actions = holds.pause || holds.step || holds.reset;
  // The header's and the phone toolbar's menus can both be in the page: ids differ.
  const where = props.phone ? '-sheet' : '';
  return (
    <div
      class={`menu time-menu__menu${props.phone ? ' menu--sheet' : ''}`}
      role="dialog"
      aria-label="Time"
      data-testid="time-menu"
    >
      {actions && (
        <div class="time-menu__actions">
          {holds.pause && (
            <button
              type="button"
              class="button time-menu__action"
              disabled={!running}
              data-testid="pause"
              onClick={() => (paused ? sim.resume() : sim.pause())}
            >
              <Icon name={paused ? 'play' : 'pause'} />
              <span class="button__text">{paused ? 'Resume' : 'Pause'}</span>
            </button>
          )}
          {holds.step && (
            <div class="time-menu__step">
              <button
                type="button"
                class="button time-menu__action"
                disabled={!(running && paused)}
                data-testid="step"
                onClick={() => sim.step()}
              >
                <Icon name="step" />
                <span class="button__text">Step</span>
              </button>
              <StepSizeSelect store={store} label="Step size" />
            </div>
          )}
          {holds.reset && (
            <button
              type="button"
              class="button time-menu__action"
              data-testid="reset"
              onClick={() => {
                sim.reset();
                onDone();
              }}
            >
              <Icon name="reset" />
              <span class="button__text">Reset</span>
            </button>
          )}
        </div>
      )}
      {holds.repair && (
        <div class="time-menu__actions">
          <RepairAllButton store={store} after={onDone} />
        </div>
      )}
      <div class="time-menu__speed">
        <SliderRow
          id={`time-speed${where}`}
          def={SPEED_DEF}
          value={index}
          text={speedAtText}
          announce={m.said.value}
          onInput={(i) => send(i, false)}
          onCommit={(i) => send(i, true)}
        />
      </div>
      {!holds.step && (
        <div class="time-menu__row">
          <label class="time-menu__label" for={`time-step-size${where}`}>
            Step size
          </label>
          <StepSizeSelect store={store} id={`time-step-size${where}`} />
        </div>
      )}
    </div>
  );
}

/** The board's status pill: Running, the speed, too busy, or Paused at the sim time (REQ-SIM-023). */
export function RunPill(props: { store: AppStore }) {
  const sim = props.store.sim;
  const running = sim.running.value;
  const paused = running && sim.paused.value;
  const text = runStatusText({
    running,
    paused,
    speed: sim.speed.value,
    pace: running && !paused ? sim.pace.value : null,
    // Read only while paused, so a running pill doesn't redraw for every snapshot's time.
    simTime: paused ? sim.simTime.value : 0,
  });
  if (text === null) return null;
  const busy = !paused && text.endsWith('(too busy)');
  return (
    <div
      class={`run-pill${paused ? ' run-pill--paused' : ''}${busy ? ' run-pill--busy' : ''}`}
      role="status"
      data-testid="running"
    >
      <span class="run-pill__dot" aria-hidden="true" />
      {text}
    </div>
  );
}

export function HistoryButtons(props: { store: AppStore }) {
  const e = props.store.editor;
  return (
    <>
      <button
        type="button"
        class="button"
        aria-label="Undo"
        disabled={!e.undoable.value}
        onClick={() => e.undo()}
      >
        <Icon name="undo" />
        <span class="button__text">Undo</span>
      </button>
      <button
        type="button"
        class="button"
        aria-label="Redo"
        disabled={!e.redoable.value}
        onClick={() => e.redo()}
      >
        <Icon name="redo" />
        <span class="button__text">Redo</span>
      </button>
    </>
  );
}

export function WireButton(props: { store: AppStore }) {
  const e = props.store.editor;
  if (props.store.lessons.lesson.value?.tools.wire === false) return null;
  const on = e.tool.value.kind === 'wiring';
  return (
    <button
      type="button"
      class="button"
      aria-pressed={on}
      data-testid="wire-mode"
      onClick={() => e.toggleWireMode()}
    >
      <Icon name="wire" />
      <span class="button__text">Wire</span>
    </button>
  );
}

/** Select mode: drag an area or tap items to add them (REQ-INT-021). */
export function SelectButton(props: { store: AppStore }) {
  const e = props.store.editor;
  return (
    <button
      type="button"
      class="button"
      aria-pressed={e.tool.value.kind === 'selecting'}
      data-testid="select-mode"
      title="Drag around parts or click them to select several"
      onClick={() => e.toggleSelectMode()}
    >
      <Icon name="select" />
      <span class="button__text">Select</span>
    </button>
  );
}

/** The permanent-damage setting as a toolbar toggle, Sandbox only (REQ-SBX-002). */
export function DamageButton(props: { store: AppStore; menu?: boolean }) {
  const { store } = props;
  const on = store.sim.damageEnabled.value;
  return (
    <button
      type="button"
      class={props.menu ? 'menu__item' : 'button'}
      {...(props.menu ? { role: 'menuitemcheckbox', 'aria-checked': on } : { 'aria-pressed': on })}
      data-testid="damage-toggle"
      title="Permanent damage: parts that overheat break and stay broken"
      onClick={() => store.setDamageEnabled(!on)}
    >
      {props.menu ? (
        <>
          Permanent damage
          <span class="menu__value">{on ? 'On' : 'Off'}</span>
        </>
      ) : (
        <>
          <Icon name="bolt" />
          <span class="button__text">{on ? 'Damage on' : 'Damage off'}</span>
        </>
      )}
    </button>
  );
}

/** Repair all, while something is damaged (REQ-SBX-003). */
export function RepairAllButton(props: { store: AppStore; menu?: boolean; after?: () => void }) {
  const { store } = props;
  const n = store.damagedParts.value.length;
  if (n === 0) return null;
  return (
    <button
      type="button"
      class={props.menu ? 'menu__item' : 'button'}
      {...(props.menu ? { role: 'menuitem' } : {})}
      data-testid="repair-all"
      title={`Put in new parts for the ${n} damaged`}
      onClick={() => {
        store.repairAll();
        props.after?.();
      }}
    >
      <span class="button__text">Repair all</span>
    </button>
  );
}

/** Paste on wide screens, beside Undo and Redo (REQ-INT-023). */
export function PasteButton(props: { store: AppStore }) {
  const { store } = props;
  const e = store.editor;
  return (
    <button
      type="button"
      class="button"
      aria-label="Paste"
      disabled={!e.clipboard.value}
      aria-pressed={e.tool.value.kind === 'pasting'}
      data-testid="paste"
      title="Paste what you copied (Ctrl+V)"
      onClick={() => (e.tool.value.kind === 'pasting' ? e.cancel() : store.startPaste())}
    >
      <Icon name="paste" />
      <span class="button__text">Paste</span>
    </button>
  );
}

export function MeterButton(props: {
  store: AppStore;
  /** Below 700 px on wide screens: opens the Instruments card (Meter / Scope) instead. */
  card?: boolean;
}) {
  const { store } = props;
  const e = store.editor;
  const phone = store.layout.value === 'phone';
  const lesson = store.lessons.lesson.value;
  const on = phone
    ? e.sheet.value === 'meter'
    : props.card
      ? store.instrumentsCard.value
      : e.meter.value.mode !== 'off';
  if (lesson && !lesson.tools.meter && lesson.start.meter === undefined) return null;
  return (
    <button
      type="button"
      class="button"
      aria-pressed={on}
      data-testid="meter-button"
      onClick={() => {
        if (phone) e.openSheet(e.sheet.value === 'meter' ? null : 'meter');
        else if (props.card) store.instrumentsCard.value = !on;
        else e.setMeterMode(on ? 'off' : 'V');
      }}
    >
      <Icon name="meter" />
      <span class="button__text">Meter</span>
    </button>
  );
}

/**
 * Scope: opens the oscilloscope card, wide screens from 700 px only; phones and narrower wide
 * screens reach it from the Instruments sheet or card (REQ-INS-021). Lessons don't offer it yet
 * (Phase 7a2).
 */
export function ScopeButton(props: { store: AppStore }) {
  const { store } = props;
  if (store.lessons.lesson.value) return null;
  const open = store.scope.state.value.open;
  return (
    <button
      type="button"
      class="button"
      aria-pressed={open}
      data-testid="scope-button"
      title="Oscilloscope: voltage over time"
      onClick={() => store.scope.toggle()}
    >
      <Icon name="scope" />
      <span class="button__text">Scope</span>
    </button>
  );
}

/** Phone toolbar (REQ-MOB-008). */
export function PhoneToolbar(props: { store: AppStore }) {
  const { store } = props;
  const e = store.editor;
  return (
    <nav class="toolbar phone-only" aria-label="Board tools">
      <SelectionBar store={store} />
      <div class="toolbar__row">
        <button
          type="button"
          class="button"
          aria-pressed={e.sheet.value === 'bin'}
          data-testid="parts-button"
          onClick={() => e.openSheet(e.sheet.value === 'bin' ? null : 'bin')}
        >
          <Icon name="plus" />
          <span class="button__text">Parts</span>
        </button>
        <WireButton store={store} />
        <MeterButton store={store} />
        <span class="toolbar__sep" aria-hidden="true" />
        <RunControls store={store} phone />
        <span class="toolbar__sep" aria-hidden="true" />
        <HistoryButtons store={store} />
      </div>
    </nav>
  );
}

/** Rotate (parts with more than two legs) or Flip (polarized parts), or nothing (REQ-INT-009, 020). */
export function PartActionButton(props: {
  store: AppStore;
  partId: string;
  menu?: boolean;
  /** Icon-only, for the inspector's header row. */
  icon?: boolean;
  after?: () => void;
}) {
  const e = props.store.editor;
  const can = e.partActions(props.partId);
  const flip = can.flip;
  if (!can.rotate && !flip) return null;
  if (props.icon)
    return (
      <button
        type="button"
        class="icon-button inspector__icon"
        aria-label={flip ? 'Flip' : 'Rotate'}
        title={flip ? 'Swap the two legs (F)' : 'Turn 90° (R)'}
        onClick={() => (flip ? e.flipSelected() : e.rotateSelected())}
      >
        <span aria-hidden="true">{flip ? '⇄' : '↻'}</span>
      </button>
    );
  return (
    <button
      type="button"
      class={props.menu ? 'menu__item' : 'button'}
      {...(props.menu ? { role: 'menuitem' } : {})}
      title={flip ? 'Swap the two legs (F)' : 'Turn 90° (R)'}
      onClick={() => {
        if (flip) e.flipSelected();
        else e.rotateSelected();
        props.after?.();
      }}
    >
      {flip ? 'Flip' : 'Rotate'}
      {props.menu && <Keycap keys={[flip ? 'F' : 'R']} />}
    </button>
  );
}

/** Replace, offered only for a damaged part (REQ-FAIL-015). */
export function ReplaceButton(props: {
  store: AppStore;
  partId: string;
  menu?: boolean;
  after?: () => void;
}) {
  const { store, partId } = props;
  if (!store.sim.damage.value[partId]) return null;
  return (
    <button
      type="button"
      class={props.menu ? 'menu__item' : 'button button--primary'}
      {...(props.menu ? { role: 'menuitem' } : {})}
      title="Put in a new one, in the same holes"
      onClick={() => {
        store.replacePart(partId);
        props.after?.();
      }}
    >
      Replace
    </button>
  );
}

const countText = (n: number) => `${n} selected`;

/** The phone's row above the toolbar for one item or the clipboard (guidelines Selection bar). */
export function SelectionBar(props: { store: AppStore }) {
  const { store } = props;
  const e = store.editor;
  const sel = e.selection.value;
  const group = e.group.value;
  const tool = e.tool.value.kind;
  if (tool === 'pasting' || tool === 'placing' || tool === 'wiring') return null;
  if (group) return null;
  if (!sel) {
    if (!e.clipboard.value || tool === 'selecting') return null;
    return (
      <div class="selection-bar" role="toolbar" aria-label="Clipboard" data-testid="selection-bar">
        <span class="selection-bar__count">{clipCount(store)} copied</span>
        <button type="button" class="button" data-testid="paste" onClick={() => store.startPaste()}>
          Paste
        </button>
      </div>
    );
  }
  return (
    <div
      class="selection-bar"
      role="toolbar"
      aria-label="Selected item"
      data-testid="selection-bar"
    >
      {sel.kind === 'part' && <ReplaceButton store={store} partId={sel.id} />}
      {sel.kind === 'part' && <PartActionButton store={store} partId={sel.id} />}
      <button type="button" class="button" onClick={() => e.deleteSelected()}>
        Delete
      </button>
      <button type="button" class="button" onClick={() => store.inspect(sel)}>
        {sel.kind === 'wire' ? 'Color' : 'Inspect'}
      </button>
      {tool !== 'selecting' && (
        <button
          type="button"
          class="button"
          data-testid="select-more"
          onClick={() => e.toggleSelectMode()}
        >
          Select more
        </button>
      )}
    </div>
  );
}

const GROUP_ACTIONS = [
  { name: 'Copy', icon: 'copy', keys: `${mod}C` },
  { name: 'Cut', icon: 'cut', keys: `${mod}X` },
  { name: 'Duplicate', icon: 'duplicate', keys: `${mod}D` },
  { name: 'Delete', icon: 'trash', keys: 'Del' },
] as const;

/** Arrow keys move between a toolbar's buttons (guidelines Selection toolbar). */
function arrowFocus(ev: KeyboardEvent) {
  if (ev.key !== 'ArrowLeft' && ev.key !== 'ArrowRight') return;
  const bar = ev.currentTarget as HTMLElement;
  const all = [...bar.querySelectorAll<HTMLButtonElement>('button:not([disabled])')];
  const i = all.indexOf(document.activeElement as HTMLButtonElement);
  const next = all[(i + (ev.key === 'ArrowRight' ? 1 : all.length - 1)) % all.length];
  next?.focus();
  ev.preventDefault();
}

/**
 * The group's floating icon toolbar (guidelines Selection toolbar; REQ-INT-022, 023): the count,
 * then Copy, Cut, Duplicate and, after a divider, Delete. Icon only with a tooltip on a fine
 * pointer, with names under the icons on touch. Hook-free; `SelectionToolbar` places it.
 */
export function SelectionToolbarView(props: {
  store: AppStore;
  touch: boolean;
  barRef?: Ref<HTMLDivElement>;
  style?: Record<string, string>;
}) {
  const { store, touch } = props;
  const g = store.editor.group.value;
  if (!g || g.parts.size + g.wires.size === 0) return null;
  const run: Record<(typeof GROUP_ACTIONS)[number]['name'], () => void> = {
    Copy: () => store.copy(),
    Cut: () => store.cut(),
    Duplicate: () => store.duplicate(),
    Delete: () => store.editor.deleteSelected(),
  };
  return (
    <div
      {...(props.barRef ? { ref: props.barRef } : {})}
      class={`selection-toolbar${touch ? ' selection-toolbar--touch' : ''}`}
      role="toolbar"
      aria-label="Selected items"
      data-testid="selection-toolbar"
      {...(props.style ? { style: props.style } : {})}
      onKeyDown={arrowFocus}
    >
      <span class="selection-toolbar__count" data-testid="selection-count">
        {countText(setSize(g))}
      </span>
      {touch && (
        <button
          type="button"
          class="selection-toolbar__button"
          aria-label="Inspect"
          title="Inspect"
          onClick={() => store.inspectGroup()}
        >
          <Icon name="inspect" />
          <span class="selection-toolbar__text">Inspect</span>
        </button>
      )}
      {GROUP_ACTIONS.map((a) => (
        <Fragment key={a.name}>
          {a.name === 'Delete' && <span class="selection-toolbar__sep" aria-hidden="true" />}
          <button
            type="button"
            class={`selection-toolbar__button${a.name === 'Delete' ? ' selection-toolbar__button--danger' : ''}`}
            aria-label={a.name}
            title={`${a.name} (${a.keys})`}
            onClick={run[a.name]}
          >
            <Icon name={a.icon} />
            {touch && <span class="selection-toolbar__text">{a.name}</span>}
          </button>
        </Fragment>
      ))}
    </div>
  );
}

/** Places the toolbar just above the group as drawn (Phase 6 design rev. 2). */
export function SelectionToolbar(props: { store: AppStore; touch: boolean }) {
  const { store } = props;
  const e = store.editor;
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize_] = useState<{ w: number; h: number } | null>(null);
  const [zoom, setZoom] = useState<Box | null>(null);
  const group = e.group.value;
  const doc = e.doc.value;
  const view = store.viewport.value;
  const area = store.area.value;
  const busy = e.drag.value !== null || e.tool.value.kind === 'pasting';
  const box = useMemo(
    () => (group ? groupBoardBox(doc, group, bodyRectsOf(doc, store.catalog)) : null),
    [group, doc, store],
  );
  useLayoutEffect(() => {
    const el = ref.current;
    const next = el ? { w: el.offsetWidth, h: el.offsetHeight } : null;
    if (next?.w !== size?.w || next?.h !== size?.h) setSize_(next);
    // The zoom buttons float in the same area: keep clear of them.
    const host = el?.parentElement;
    const z = host?.querySelector('.zoom-float');
    const h = host?.getBoundingClientRect();
    const r = z?.getBoundingClientRect();
    const box =
      h && r
        ? {
            left: r.left - h.left,
            right: r.right - h.left,
            top: r.top - h.top,
            bottom: r.bottom - h.top,
          }
        : null;
    if (JSON.stringify(box) !== JSON.stringify(zoom)) setZoom(box);
  });
  if (!box || busy) return null;
  const pos = size
    ? toolbarPlace(screenBox(view, box), size, area, SPACE_2, zoom ? [zoom] : [])
    : { left: 0, top: 0 };
  return (
    <SelectionToolbarView
      store={store}
      touch={props.touch}
      barRef={ref}
      style={{
        left: `${pos.left}px`,
        top: `${pos.top}px`,
        ...(size ? {} : { visibility: 'hidden' }),
      }}
    />
  );
}

/** `--space-2`, the gap between the toolbar and the group. */
const SPACE_2 = 8;

const clipCount = (store: AppStore) => {
  const c = store.editor.clipboard.value;
  return c ? c.parts.length + c.wires.length : 0;
};

/** A board item's name in the menu's Here list, e.g. "R1 · 470 Ω resistor" or "Red wire". */
function itemName(store: AppStore, it: { kind: 'part' | 'wire'; id: string }): string {
  const doc = store.editor.doc.value;
  if (it.kind === 'wire') {
    const c = doc.wires[it.id]?.color ?? '';
    return `${c.charAt(0).toUpperCase()}${c.slice(1)} wire`;
  }
  const part = doc.parts[it.id];
  const entry = part ? store.catalog.variant(part.defId) : null;
  return part && entry?.ok ? `${part.label} · ${entry.value.variant.name}` : it.id;
}

/** Long-press / right-click menu (REQ-INT-011). */
export function ContextMenu(props: { store: AppStore }) {
  const { store } = props;
  const e = store.editor;
  const m = e.menu.value;
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  useLayoutEffect(() => {
    if (!m || !ref.current) return setPos(null);
    const area = store.area.value;
    const r = ref.current.getBoundingClientRect();
    setPos({
      left: Math.max(4, Math.min(m.x, area.w - r.width - 4)),
      top: Math.max(4, Math.min(m.y, area.h - r.height - 4)),
    });
  }, [m, store]);
  // The finger that opened the menu lifts over it: the click that follows must not choose an
  // item (a tall menu is moved up under the finger). Items work once it has lifted.
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    setArmed(false);
    if (!m) return;
    let t = setTimeout(() => setArmed(true), 1000);
    const up = () => {
      clearTimeout(t);
      t = setTimeout(() => setArmed(true), 300);
    };
    document.addEventListener('pointerup', up, { once: true });
    return () => {
      clearTimeout(t);
      document.removeEventListener('pointerup', up);
    };
  }, [m]);
  useEffect(() => {
    if (!m) return;
    const close = (ev: PointerEvent) => {
      if (!ref.current?.contains(ev.target as Node)) e.openMenu(null);
    };
    const t = setTimeout(() => document.addEventListener('pointerdown', close), 0);
    return () => {
      clearTimeout(t);
      document.removeEventListener('pointerdown', close);
    };
  }, [m, e]);
  if (!m) return null;
  const done = () => e.openMenu(null);
  const group = e.group.value;
  const armedStyle = armed ? {} : { pointerEvents: 'none' as const };
  return (
    <div
      ref={ref}
      class="menu"
      role="menu"
      data-testid="context-menu"
      data-armed={String(armed)}
      style={
        pos
          ? { left: `${pos.left}px`, top: `${pos.top}px`, ...armedStyle }
          : { left: `${m.x}px`, top: `${m.y}px`, visibility: 'hidden', ...armedStyle }
      }
    >
      {group && <div class="menu__heading">{countText(setSize(group))}</div>}
      {!group && m.target.kind === 'part' && (
        <ReplaceButton store={store} partId={m.target.id} menu after={done} />
      )}
      {!group && m.target.kind === 'part' && (
        <PartActionButton store={store} partId={m.target.id} menu after={done} />
      )}
      <button
        type="button"
        role="menuitem"
        class="menu__item"
        onClick={() => (done(), store.copy())}
      >
        Copy
        <Keycap keys={[mod, 'C']} />
      </button>
      <button
        type="button"
        role="menuitem"
        class="menu__item"
        onClick={() => (done(), store.cut())}
      >
        Cut
        <Keycap keys={[mod, 'X']} />
      </button>
      <button
        type="button"
        role="menuitem"
        class="menu__item"
        onClick={() => (done(), store.duplicate())}
      >
        Duplicate
        <Keycap keys={[mod, 'D']} />
      </button>
      {e.clipboard.value && (
        <button
          type="button"
          role="menuitem"
          class="menu__item"
          onClick={() => (done(), store.startPaste())}
        >
          Paste
          <Keycap keys={[mod, 'V']} />
        </button>
      )}
      <button
        type="button"
        role="menuitem"
        class="menu__item"
        onClick={() => (done(), e.deleteSelected())}
      >
        Delete
        <Keycap keys={['Del']} />
      </button>
      {!group && (
        <button
          type="button"
          role="menuitem"
          class="menu__item"
          onClick={() => (done(), store.inspect(m.target))}
        >
          Inspect
        </button>
      )}
      {e.tool.value.kind !== 'selecting' && (
        <button
          type="button"
          role="menuitem"
          class="menu__item"
          data-testid="select-several"
          onClick={() => (done(), e.toggleSelectMode())}
        >
          Select several
        </button>
      )}
      {!group && m.target.kind === 'wire' && (
        <WireSwatches store={store} id={m.target.id} onDone={done} />
      )}
      {!group && (m.here?.length ?? 0) > 1 && (
        <>
          <div class="menu__heading">Here</div>
          {m.here?.map((it) => {
            const on = it.kind === m.target.kind && it.id === m.target.id;
            return (
              <button
                key={`${it.kind}:${it.id}`}
                type="button"
                role="menuitemradio"
                aria-checked={on}
                class="menu__item"
                data-here={it.id}
                onClick={() => (done(), e.select(it))}
              >
                {itemName(store, it)}
                {on && <Icon name="check-circle" />}
              </button>
            );
          })}
        </>
      )}
    </div>
  );
}

export function Notice(props: { store: AppStore }) {
  const e = props.store.editor;
  const n = e.notice.value;
  useEffect(() => {
    if (!n) return;
    const t = setTimeout(() => e.dismissNotice(), 4000);
    return () => clearTimeout(t);
  }, [n, e]);
  return (
    <div class="notice-region" aria-live="polite" data-testid="notice">
      {n && (
        <div class="notice" key={n.id}>
          {n.text}
        </div>
      )}
    </div>
  );
}

/** One sentence and at most one action, bottom center (guidelines Toast; REQ-SAVE-002, 003). */
export function Toast(props: { store: AppStore }) {
  const { store } = props;
  const lib = store.circuits;
  const t = lib.toast.value;
  useEffect(() => {
    if (!t) return;
    const timer = setTimeout(() => lib.dismissToast(), t.action ? 10000 : 4000);
    return () => clearTimeout(timer);
  }, [t, lib]);
  return (
    <div class="toast-region" aria-live="polite" data-testid="toast">
      {t && (
        <div class="toast" key={t.id}>
          <span class="toast__text">{t.text}</span>
          {t.action && (
            <button
              type="button"
              class="button button--ghost"
              data-testid="toast-action"
              onClick={() => {
                lib.dismissToast();
                if (t.action === 'undo-delete') lib.undoRemove();
                else if (t.action === 'export') downloadCurrent(store);
              }}
            >
              {t.action === 'undo-delete' ? 'Undo' : 'Export'}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** Saves the open circuit as a file (REQ-SAVE-006). */
export function downloadCurrent(store: AppStore) {
  const id = store.circuits.currentId.peek();
  if (id) downloadExport(store, id);
}

export function downloadExport(store: AppStore, id: string) {
  const out = store.circuits.exportOf(id);
  if (!out) return;
  const url = URL.createObjectURL(new Blob([out.text], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = out.filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
