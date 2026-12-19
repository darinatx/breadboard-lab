/**
 * The oscilloscope as the guidelines' Scope card (Phase 7a design §2.1, §5.6; REQ-INS-021…023):
 * the screen with traces and the trigger level first, then the probe line (chips with the
 * channel switches), Time/div, Auto and Trigger, then per channel V/div, position and the
 * readouts. A floating Panel on wide
 * screens; on phones it sits in the Instruments sheet beside the meter (`bare`).
 */
import type { JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { ScopeProbe } from '../circuit/layout.ts';
import { useDragToBoard, type DragHandlers } from '../interact/useDragToBoard.ts';
import type { ScopeFrame, ScopeTrigger } from '../sim/instruments/scope.ts';
import type { AppStore } from '../store/appStore.ts';
import { DIVS_X, DIVS_Y, type ScopeState } from '../store/scope.ts';
import { holeName } from './holeText.ts';
import { Icon } from './kit/icons.tsx';
import { Panel, Tile } from './kit/kit.tsx';
import {
  DIV,
  levelFromY,
  levelKey,
  offsetText,
  readoutTiles,
  SCREEN_H,
  SCREEN_W,
  timeDivText,
  tracePath,
  voltsDivText,
  yOf,
} from './scopeView.ts';

export interface ScopeActions {
  setOn(ch: 0 | 1, on: boolean): void;
  stepTimePerDiv(dir: 1 | -1): void;
  stepVoltsPerDiv(ch: 0 | 1, dir: 1 | -1): void;
  stepOffset(ch: 0 | 1, dir: 1 | -1): void;
  setTrigger(t: Partial<ScopeTrigger>): void;
  rearm(): void;
  auto(): void;
  /** Opens or closes the Trigger menu. */
  menu(open: boolean): void;
  close(): void;
}

type PointerHandler = (e: PointerEvent & { currentTarget: HTMLElement }) => void;
export interface LevelHandlers {
  onPointerDown: PointerHandler;
  onPointerMove: PointerHandler;
  onPointerUp: PointerHandler;
  onKeyDown(e: KeyboardEvent): void;
}

export interface ScopeCardProps {
  state: ScopeState;
  /** The latest frame from the worker, if any. */
  frame: ScopeFrame | undefined;
  drags: Record<ScopeProbe, DragHandlers>;
  menuOpen: boolean;
  /** The trigger level while its marker is dragged; sent on release. */
  levelDraft: number | null;
  level: LevelHandlers;
  actions: ScopeActions;
  /** In the phone's Instruments sheet: no title row; Turn off at the end. */
  bare?: boolean | undefined;
}

const CHANNELS = [0, 1] as const;
const MODES: { value: ScopeTrigger['mode']; label: string }[] = [
  { value: 'off', label: 'Off' },
  { value: 'auto', label: 'Auto' },
  { value: 'single', label: 'Single' },
];
const EDGES: { value: ScopeTrigger['edge']; label: string }[] = [
  { value: 'rise', label: 'Rising edge' },
  { value: 'fall', label: 'Falling edge' },
];
const triggerText = (t: ScopeTrigger) =>
  t.mode === 'off'
    ? 'Off'
    : `${t.mode === 'auto' ? 'Auto' : 'Single'} · CH${t.source + 1} ${t.edge === 'rise' ? '↑' : '↓'}`;

/** The card itself: hook-free, so it renders the same in tests, on a panel or in a sheet. */
export function ScopeCard(props: ScopeCardProps): JSX.Element {
  const { state: s, frame, actions } = props;
  const trig = s.trigger;
  const src = s.channels[trig.source];
  const level = props.levelDraft ?? trig.level;
  const levelY = yOf(level, src);
  const status =
    frame?.trigger === 'waiting'
      ? 'Waiting for trigger'
      : frame?.trigger === 'held'
        ? 'Held'
        : null;
  return (
    <Panel
      title="Oscilloscope"
      bare={props.bare}
      onClose={actions.close}
      class="scope"
      testId="oscilloscope"
    >
      <div class="scope__body">
        <div
          class="scope__screen"
          data-testid="scope-screen"
          data-trigger={frame?.trigger ?? 'none'}
        >
          <svg
            class="scope__svg"
            viewBox={`0 0 ${SCREEN_W} ${SCREEN_H}`}
            preserveAspectRatio="none"
            role="img"
            aria-label={`Scope screen, ${timeDivText(s.timePerDiv)} per division`}
          >
            {Array.from({ length: DIVS_X - 1 }, (_, i) => (
              <line
                key={`x${i}`}
                class={`scope__grid${i === DIVS_X / 2 - 1 ? ' scope__grid--mid' : ''}`}
                x1={(i + 1) * DIV}
                x2={(i + 1) * DIV}
                y1={0}
                y2={SCREEN_H}
              />
            ))}
            {Array.from({ length: DIVS_Y - 1 }, (_, i) => (
              <line
                key={`y${i}`}
                class={`scope__grid${i === DIVS_Y / 2 - 1 ? ' scope__grid--mid' : ''}`}
                x1={0}
                x2={SCREEN_W}
                y1={(i + 1) * DIV}
                y2={(i + 1) * DIV}
              />
            ))}
            {CHANNELS.map((ch) => {
              const c = s.channels[ch];
              const y0 = yOf(0, c);
              return c.on && c.probe !== null && y0 >= 0 && y0 <= SCREEN_H ? (
                <polygon
                  key={`z${ch}`}
                  class={`scope__zero scope__zero--${ch + 1}`}
                  points={`0,${y0 - 8} 10,${y0} 0,${y0 + 8}`}
                />
              ) : null;
            })}
            {trig.mode !== 'off' && (
              <line
                class={`scope__level-line scope__level-line--${trig.source + 1}`}
                x1={0}
                x2={SCREEN_W}
                y1={levelY}
                y2={levelY}
              />
            )}
            {CHANNELS.map((ch) => {
              const f = frame?.channels[ch];
              return f ? (
                <path
                  key={`t${ch}`}
                  class={`scope__trace scope__trace--${ch + 1}`}
                  d={tracePath(f, s.channels[ch])}
                />
              ) : null;
            })}
          </svg>
          {status && <span class="scope__status">{status}</span>}
          {trig.mode !== 'off' && (
            <button
              type="button"
              role="slider"
              class={`scope__level scope__level--${trig.source + 1}`}
              aria-label="Trigger level"
              aria-orientation="vertical"
              aria-valuenow={level}
              aria-valuetext={offsetText(level)}
              data-testid="scope-level"
              style={{
                top: `${Math.max(0, Math.min(100, (levelY / SCREEN_H) * 100)).toFixed(2)}%`,
              }}
              onPointerDown={props.level.onPointerDown}
              onPointerMove={props.level.onPointerMove}
              onPointerUp={props.level.onPointerUp}
              onKeyDown={props.level.onKeyDown}
            >
              <span class="scope__level-mark" aria-hidden="true" />
            </button>
          )}
        </div>
        {/* The probe line: CH1, CH2 and Ground with the channel switches, one row (guidelines:
            Scope card), under the screen so the screen leads at half height on phones. */}
        <div class="scope__probes" data-testid="scope-probes" role="group" aria-label="Probes">
          {CHANNELS.map((ch) => (
            <div key={ch} class={`scope__probe scope__probe--${ch + 1}`}>
              <ProbeChip
                probe={ch === 0 ? 'ch1' : 'ch2'}
                label={`CH${ch + 1}`}
                hole={s.channels[ch].probe}
                drag={props.drags[ch === 0 ? 'ch1' : 'ch2']}
              />
              <button
                type="button"
                role="switch"
                class="switch"
                aria-checked={s.channels[ch].on}
                aria-label={`Channel ${ch + 1}`}
                data-testid={`scope-on-${ch + 1}`}
                onClick={() => actions.setOn(ch, !s.channels[ch].on)}
              >
                <span class="switch__track" aria-hidden="true">
                  <span class="switch__thumb" />
                </span>
              </button>
            </div>
          ))}
          <div class="scope__probe scope__probe--ground">
            <ProbeChip probe="ground" label="Ground" hole={s.ground} drag={props.drags.ground} />
          </div>
        </div>
        <p class="scope__hint" data-testid="scope-reference">
          {s.ground ? 'Channels read against the ground clip' : 'Channels read against 0 V'}
        </p>
        <div class="scope__controls">
          <Stepper
            label="Time/div"
            name="time per division"
            value={timeDivText(s.timePerDiv)}
            testId="scope-time"
            onStep={(d) => actions.stepTimePerDiv(d)}
          />
          <button type="button" class="button" data-testid="scope-auto" onClick={actions.auto}>
            Auto
          </button>
          <div class="scope__trigger">
            <button
              type="button"
              class="button scope__trigger-button"
              aria-haspopup="menu"
              aria-expanded={props.menuOpen}
              data-testid="scope-trigger"
              onClick={() => actions.menu(!props.menuOpen)}
            >
              Trigger
              <span class="menu__value">{triggerText(trig)}</span>
              <Icon name="chevron" />
            </button>
          </div>
          {frame?.trigger === 'held' && (
            <button
              type="button"
              class="button button--primary"
              data-testid="scope-rearm"
              onClick={actions.rearm}
            >
              Re-arm
            </button>
          )}
        </div>
        {/* In the card's flow, so a scrolling card never clips it. */}
        {props.menuOpen && <TriggerMenu trigger={trig} actions={actions} />}
        <div class="scope__channels">
          {CHANNELS.map((ch) => {
            const c = s.channels[ch];
            const f = frame?.channels[ch];
            const state = c.probe === null ? 'no-probe' : !c.on ? 'off' : 'live';
            return (
              <div
                key={ch}
                class={`scope__channel scope__channel--${ch + 1}`}
                role="group"
                aria-label={`Channel ${ch + 1}`}
              >
                <h3 class="section__title scope__channel-title">
                  <span class={`scope__dot scope__dot--${ch + 1}`} aria-hidden="true" />
                  CH{ch + 1}
                </h3>
                <Stepper
                  label="V/div"
                  name={`channel ${ch + 1} volts per division`}
                  value={voltsDivText(c.voltsPerDiv)}
                  testId={`scope-vdiv-${ch + 1}`}
                  onStep={(d) => actions.stepVoltsPerDiv(ch, d)}
                />
                <Stepper
                  label="Position"
                  name={`channel ${ch + 1} position`}
                  value={offsetText(c.offset)}
                  testId={`scope-offset-${ch + 1}`}
                  onStep={(d) => actions.stepOffset(ch, d)}
                />
                <div
                  class="tiles scope__readouts"
                  data-testid={`scope-readouts-${ch + 1}`}
                  data-state={state}
                >
                  {state === 'no-probe' ? (
                    <p class="scope__hint">No probe</p>
                  ) : state === 'off' ? (
                    <p class="scope__hint">Turned off</p>
                  ) : (
                    readoutTiles(
                      f?.readouts ?? {
                        max: NaN,
                        min: NaN,
                        pkpk: NaN,
                        avg: NaN,
                        freq: null,
                        period: null,
                      },
                    ).map((t) => (
                      <Tile
                        key={t.label}
                        label={t.label}
                        value={t.value}
                        class="scope__tile"
                        attrs={{ 'data-readout': t.label }}
                      >
                        {t.sub && <span class="scope__sub">{t.sub}</span>}
                      </Tile>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
        {props.bare && (
          <button
            type="button"
            class="button button--ghost scope__off"
            data-testid="scope-off"
            onClick={actions.close}
          >
            Turn off
          </button>
        )}
      </div>
    </Panel>
  );
}

/** A probe's dock, as a Tile: drag it onto the board; tap a placed one to put it back. */
function ProbeChip(props: {
  probe: ScopeProbe;
  label: string;
  hole: string | null;
  drag: DragHandlers;
}) {
  const { probe, hole } = props;
  const name = probe === 'ground' ? 'ground clip' : `channel ${probe.slice(2)} probe`;
  return (
    <button
      type="button"
      class={`tile scope__chip scope__chip--${probe}`}
      data-testid={`scope-dock-${probe}`}
      data-placed={hole ?? ''}
      aria-label={
        hole
          ? `${props.label} ${name} in ${holeName(hole)}; tap to put it back`
          : `Drag the ${name} onto the board`
      }
      {...props.drag}
    >
      <span class="tile__label">
        <span class={`scope__grip scope__grip--${probe}`} aria-hidden="true" />
        {props.label}
      </span>
      <span class="tile__value">{hole ? holeName(hole) : 'No probe'}</span>
    </button>
  );
}

/** − value + (guidelines: Scope card controls). */
function Stepper(props: {
  label: string;
  name: string;
  value: string;
  testId: string;
  onStep: (dir: 1 | -1) => void;
}) {
  return (
    <div class="stepper" role="group" aria-label={props.label} data-testid={props.testId}>
      <span class="stepper__label">{props.label}</span>
      <div class="stepper__row">
        <button
          type="button"
          class="icon-button stepper__step"
          aria-label={`Decrease ${props.name}`}
          onClick={() => props.onStep(-1)}
        >
          <span aria-hidden="true">−</span>
        </button>
        <output class="stepper__value" aria-live="polite">
          {props.value}
        </output>
        <button
          type="button"
          class="icon-button stepper__step"
          aria-label={`Increase ${props.name}`}
          onClick={() => props.onStep(1)}
        >
          <span aria-hidden="true">+</span>
        </button>
      </div>
    </div>
  );
}

/** Trigger: mode, edge and source, the chosen ones checked (REQ-INS-022). */
function TriggerMenu(props: { trigger: ScopeTrigger; actions: ScopeActions }) {
  const { trigger: t, actions } = props;
  const radio = (value: string, on: boolean, text: string, set: Partial<ScopeTrigger>) => (
    <button
      key={value}
      type="button"
      role="menuitemradio"
      aria-checked={on}
      class="menu__item"
      data-value={value}
      onClick={() => {
        actions.setTrigger(set);
        actions.menu(false);
      }}
    >
      {text}
      {on && <Icon name="check-circle" />}
    </button>
  );
  return (
    <div class="menu scope__menu" role="menu" aria-label="Trigger" data-testid="scope-trigger-menu">
      {MODES.map((m) => radio(m.value, t.mode === m.value, m.label, { mode: m.value }))}
      <div class="menu__heading">Edge</div>
      {EDGES.map((e) => radio(e.value, t.edge === e.value, e.label, { edge: e.value }))}
      <div class="menu__heading">Source</div>
      {CHANNELS.map((ch) => radio(String(ch), t.source === ch, `CH${ch + 1}`, { source: ch }))}
    </div>
  );
}

/** The scope card wired to the store: probe drags, the Trigger menu and the level marker. */
export function Oscilloscope(props: { store: AppStore; bare?: boolean }) {
  const { store } = props;
  const scope = store.scope;
  const s = scope.state.value;
  const frame = store.sim.snapshot.value?.scope;
  const [menuOpen, setMenuOpen] = useState(false);
  const [draft, setDraft] = useState<number | null>(null);
  const dragging = useRef(false);
  /** Tapping a placed probe's chip puts it back on the card. */
  const putBack = (probe: ScopeProbe) => () => {
    const st = scope.state.peek();
    const placed = probe === 'ground' ? st.ground : st.channels[probe === 'ch1' ? 0 : 1].probe;
    if (placed) scope.setProbe(probe, null);
  };
  const drags = {
    ch1: useDragToBoard(store, () => ({ kind: 'probe', probe: 'ch1' }), putBack('ch1')),
    ch2: useDragToBoard(store, () => ({ kind: 'probe', probe: 'ch2' }), putBack('ch2')),
    ground: useDragToBoard(store, () => ({ kind: 'probe', probe: 'ground' }), putBack('ground')),
  };

  // A press outside the Trigger menu or Escape closes it (guidelines Menu / popover). It opens
  // in the card's flow, so it is scrolled into view.
  useEffect(() => {
    if (!menuOpen) return;
    document
      .querySelector('[data-testid="scope-trigger-menu"]')
      ?.scrollIntoView?.({ block: 'nearest' });
    const outside = (ev: PointerEvent) => {
      if (!(ev.target instanceof Element) || !ev.target.closest('.scope__trigger, .scope__menu'))
        setMenuOpen(false);
    };
    const key = (ev: KeyboardEvent) => {
      if (ev.key !== 'Escape') return;
      setMenuOpen(false);
      document.querySelector<HTMLElement>('[data-testid="scope-trigger"]')?.focus();
    };
    const t = setTimeout(() => document.addEventListener('pointerdown', outside), 0);
    document.addEventListener('keydown', key);
    return () => {
      clearTimeout(t);
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', key);
    };
  }, [menuOpen]);

  const src = s.channels[s.trigger.source];
  const levelAt = (e: PointerEvent & { currentTarget: HTMLElement }) => {
    const screen = e.currentTarget.closest('.scope__screen')?.getBoundingClientRect();
    if (!screen || screen.height <= 0) return null;
    return levelFromY(((e.clientY - screen.top) / screen.height) * SCREEN_H, src);
  };
  const level: LevelHandlers = {
    onPointerDown(e) {
      if (e.button !== 0) return;
      e.preventDefault();
      e.currentTarget.setPointerCapture?.(e.pointerId);
      e.currentTarget.focus();
      dragging.current = true;
      setDraft(s.trigger.level);
    },
    onPointerMove(e) {
      if (!dragging.current) return;
      const v = levelAt(e);
      if (v !== null) setDraft(v);
    },
    onPointerUp(e) {
      if (!dragging.current) return;
      dragging.current = false;
      const v = levelAt(e) ?? draft;
      setDraft(null);
      // Sent on release: each change of level starts the screen again.
      if (v !== null && v !== s.trigger.level) scope.setTrigger({ level: v });
    },
    onKeyDown(e) {
      const v = levelKey(s.trigger.level, src, e.key);
      if (v === null) return;
      e.preventDefault();
      scope.setTrigger({ level: v });
    },
  };
  const actions: ScopeActions = {
    setOn: (ch, on) => scope.setOn(ch, on),
    stepTimePerDiv: (d) => scope.stepTimePerDiv(d),
    stepVoltsPerDiv: (ch, d) => scope.stepVoltsPerDiv(ch, d),
    stepOffset: (ch, d) => scope.stepOffset(ch, d),
    setTrigger: (t) => scope.setTrigger(t),
    rearm: () => scope.rearm(),
    auto: () => scope.autoSet(store.sim.snapshot.peek()?.scope),
    menu: (open) => setMenuOpen(open),
    close: () => {
      scope.close();
      if (props.bare) store.showInstrument('meter');
    },
  };
  return (
    <ScopeCard
      state={s}
      frame={frame}
      drags={drags}
      menuOpen={menuOpen}
      levelDraft={draft}
      level={level}
      actions={actions}
      bare={props.bare}
    />
  );
}
