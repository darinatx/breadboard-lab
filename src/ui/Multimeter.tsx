/** Multimeter: display, mode control, continuity light, probe docks (REQ-INS-005…009, REQ-UI-006). */
import { holeName } from './holeText.ts';
import { useEffect, useMemo } from 'preact/hooks';
import { createBeeper, webAudioTone } from '../audio/beep.ts';
import { useDragToBoard } from '../interact/useDragToBoard.ts';
import type { MeterMode } from '../sim/instruments/meter.ts';
import type { AppStore } from '../store/appStore.ts';
import { meterText } from './format.ts';
import { Panel, Section, Segmented } from './kit/kit.tsx';

const MODES: { mode: MeterMode; label: string; name: string }[] = [
  { mode: 'off', label: 'Off', name: 'Off' },
  { mode: 'V', label: 'V', name: 'Volts' },
  { mode: 'A', label: 'A', name: 'Amps' },
  { mode: 'ohm', label: 'Ω', name: 'Ohms' },
  { mode: 'continuity', label: '•))', name: 'Continuity' },
];

/** On wide screens a titled panel; on phones (`bare`) the sheet shows the title. */
export function Multimeter(props: { store: AppStore; bare?: boolean }) {
  const { store } = props;
  const m = store.editor.meter.value;
  const reading = store.sim.snapshot.value?.meter;
  const live = m.mode !== 'off' && reading?.mode === m.mode ? reading : undefined;
  const text =
    m.mode === 'off' ? 'OFF' : live ? meterText(live) : m.red && m.black ? '…' : '- - - -';
  const continuity = m.mode === 'continuity' && live?.continuity === true;

  const beeper = useMemo(
    () =>
      createBeeper({
        tone: webAudioTone,
        muted: () => store.muted.value,
        unlocked: () => store.gestured.value,
      }),
    [store],
  );
  useEffect(() => beeper.set(continuity), [beeper, continuity, store.muted.value]);
  useEffect(() => () => beeper.set(false), [beeper]);

  const placed = m.red !== null || m.black !== null;
  return (
    <Panel
      title="Multimeter"
      bare={props.bare}
      onClose={() => store.editor.setMeterMode('off')}
      class="meter"
      testId="multimeter"
    >
      <div class="meter__body" data-mode={m.mode}>
        <div class="meter__display" aria-live="polite" data-testid="meter-display">
          <span class="meter__value">{text}</span>
          {m.mode === 'continuity' && (
            <span
              class={`meter__beep${continuity ? ' meter__beep--on' : ''}`}
              data-testid="continuity"
              data-on={String(continuity)}
              role="img"
              aria-label={continuity ? 'Connected' : 'Not connected'}
            />
          )}
        </div>
        {live?.state === 'fuse' && (
          <div class="meter__fuse" data-testid="meter-fuse">
            <p class="meter__hint">The amps fuse has blown. V, Ω and continuity still work.</p>
            <button
              type="button"
              class="button button--primary"
              onClick={() => store.sim.replaceMeterFuse()}
            >
              Replace fuse
            </button>
          </div>
        )}
        {live?.state === 'powered' && (
          <p class="meter__hint" data-testid="meter-hint">
            Stop the simulation or disconnect the battery to measure resistance
          </p>
        )}
        <Segmented
          label="Meter mode"
          options={MODES.map((x) => ({ value: x.mode, label: x.label, name: x.name }))}
          value={m.mode}
          onChange={(mode) => store.editor.setMeterMode(mode)}
          optionClass="meter__mode"
        />
        <Section title="Probes">
          <div class="meter__docks">
            <ProbeDock store={store} color="red" />
            <ProbeDock store={store} color="black" />
          </div>
          <p class="meter__probe-hint">
            {placed ? 'Tap a placed probe to put it back.' : 'Drag a probe onto the board.'}
          </p>
        </Section>
      </div>
    </Panel>
  );
}

function ProbeDock(props: { store: AppStore; color: 'red' | 'black' }) {
  const { store, color } = props;
  const placed = store.editor.meter.value[color];
  const drag = useDragToBoard(
    store,
    () => ({ kind: 'probe', probe: color }),
    () => {
      if (placed) store.editor.setProbe(color, null);
    },
  );
  return (
    <button
      type="button"
      class={`probe-dock probe-dock--${color}`}
      data-testid={`dock-${color}`}
      data-placed={placed ?? ''}
      aria-label={
        placed
          ? `${color} probe in ${holeName(placed)}; tap to put it back`
          : `Drag the ${color} probe onto the board`
      }
      {...drag}
    >
      <span class="probe-dock__grip" aria-hidden="true" />
      <span class="probe-dock__text">
        {placed ? holeName(placed) : color === 'red' ? 'Red +' : 'Black −'}
      </span>
    </button>
  );
}
