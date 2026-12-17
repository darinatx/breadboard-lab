/**
 * Settings and Help panels (REQ-UI-003, REQ-UI-005, REQ-BB-010, REQ-BB-019, REQ-FAIL-016).
 * One shows at a time: a floating panel on wide screens, a sheet sized to its content on phones.
 * Neither is modal, so a press outside closes it without swallowing the press.
 */
import type { ComponentChildren } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import type { AppStore, PanelName } from '../store/appStore.ts';
import { helpSections } from './help.ts';
import { useState } from 'preact/hooks';
import { Keycap, Panel, Section, SettingActionRow, SettingRow } from './kit/kit.tsx';
import { ConfirmDialog } from './lesson/ConfirmDialog.tsx';
import { CircuitsActions, CircuitsList } from './Circuits.tsx';

const TITLES: Record<PanelName, string> = {
  settings: 'Settings',
  help: 'Help',
  circuits: 'My circuits',
};

export function SettingsContent(props: { store: AppStore }) {
  const { store } = props;
  const [confirmReset, setConfirmReset] = useState(false);
  return (
    <>
      <Section title="Board">
        <SettingRow
          label="Split rails"
          hint="Each rail breaks in the middle, like many real boards."
          checked={store.boardSpec.value.splitRails}
          onChange={(on) => store.setSplitRails(on)}
        />
      </Section>
      <Section title="Simulation">
        <SettingRow
          label="Permanent damage"
          hint="Off: parts heat and warn but never break."
          checked={store.sim.damageEnabled.value}
          onChange={(on) => store.setDamageEnabled(on)}
        />
      </Section>
      <Section title="Sound">
        <SettingRow
          label="Sound effects"
          hint="Failure sounds and the meter's continuity beep."
          checked={!store.muted.value}
          onChange={(on) => store.setMuted(!on)}
        />
      </Section>
      <Section title="Lessons">
        <SettingRow
          label="Unlock all lessons"
          hint="Open every lesson without finishing the ones before."
          checked={store.lessons.unlockAll.value}
          onChange={(on) => store.lessons.setUnlockAll(on)}
        />
        <SettingActionRow
          label="Lesson progress"
          hint="Stars and finished lessons on this device."
          action="Reset"
          onClick={() => setConfirmReset(true)}
        />
        {confirmReset && (
          <ConfirmDialog
            title="Reset lesson progress?"
            confirm="Reset progress"
            phone={store.layout.value === 'phone'}
            onConfirm={() => {
              setConfirmReset(false);
              store.lessons.resetProgress();
            }}
            onCancel={() => setConfirmReset(false)}
          >
            All stars are cleared and lessons lock again. This can't be undone.
          </ConfirmDialog>
        )}
      </Section>
    </>
  );
}

const isMac = () =>
  typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || '');

export function HelpContent(props: { store: AppStore }) {
  const sections = helpSections(props.store.detectedInput.value, isMac());
  return (
    <>
      {sections.map((s) => (
        <Section key={s.title} title={s.title}>
          {s.rows.map((r) => (
            <div class="help-row" key={r.action}>
              <span class="help-row__action">{r.action}</span>
              <span class="help-row__how">
                {r.gesture && <span class="help-row__gesture">{r.gesture}</span>}
                {r.keys && <Keycap keys={r.keys} />}
              </span>
            </div>
          ))}
        </Section>
      ))}
    </>
  );
}

/** The open panel, if any: floating on wide screens, a fitted sheet on phones. */
export function PanelHost(props: { store: AppStore; phone: boolean }) {
  const { store, phone } = props;
  const name = store.panel.value;
  const ref = useRef<HTMLDivElement>(null);
  const close = () => store.openPanel(null);

  useEffect(() => {
    if (!name) return;
    const outside = (ev: PointerEvent) => {
      const t = ev.target as Element | null;
      if (ref.current?.contains(t) || t?.closest?.('[data-panel-trigger], .dialog-scrim')) return;
      // A phone sheet stays until closed: the board under it is being worked on.
      if (!phone) close();
    };
    const key = (ev: KeyboardEvent) => ev.key === 'Escape' && close();
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', key);
    };
  }, [name, phone]);

  if (!name) return null;
  const title = TITLES[name];
  const body =
    name === 'settings' ? (
      <SettingsContent store={store} />
    ) : name === 'circuits' ? (
      <CircuitsList store={store} />
    ) : (
      <HelpContent store={store} />
    );
  return (
    <div ref={ref} class={phone ? 'panel-sheet' : 'panel-float'} data-testid={`panel-${name}`}>
      <Panel
        title={title}
        onClose={close}
        class={`panel--${name}`}
        role="dialog"
        {...(name === 'circuits' ? { actions: <CircuitsActions store={store} /> } : {})}
      >
        {body}
      </Panel>
    </div>
  );
}

/** Header button that opens or closes one panel. */
export function PanelButton(props: {
  store: AppStore;
  name: PanelName;
  children: ComponentChildren;
}) {
  const { store, name } = props;
  const open = store.panel.value === name;
  return (
    <button
      type="button"
      class="button"
      aria-haspopup="dialog"
      aria-expanded={open}
      data-panel-trigger={name}
      onClick={() => store.openPanel(open ? null : name)}
    >
      {props.children}
    </button>
  );
}
