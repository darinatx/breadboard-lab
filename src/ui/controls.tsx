/** Run controls, history and tool buttons, selection bar, context menu, notice (design §10). */
import { Fragment, type Ref } from 'preact';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { AppStore } from '../store/appStore.ts';
import { WireSwatches } from './Inspector.tsx';
import { Icon } from './kit/icons.tsx';
import { Keycap } from './kit/kit.tsx';
import { setSize } from '../circuit/selection.ts';
import { bodyRectsOf } from '../render/layout.ts';
import { groupBoardBox, screenBox, toolbarPlace } from './selectionToolbar.ts';
import type { Box } from './inspectorSide.ts';

const mod =
  typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || '')
    ? '⌘'
    : 'Ctrl';

export function RunControls(props: { store: AppStore; compact?: boolean }) {
  const { store } = props;
  const running = store.sim.running.value;
  return (
    <>
      {/* The main action: filled while stopped; Stop is plain with a red square (REQ-UI-002). */}
      <button
        type="button"
        class={`button run-button${running ? ' run-button--on' : ' button--primary'}`}
        aria-pressed={running}
        data-testid="run"
        onClick={() => store.sim.toggleRunning()}
      >
        <Icon name={running ? 'stop' : 'play'} />
        <span class="button__text">{running ? 'Stop' : 'Run'}</span>
      </button>
      <button type="button" class="button" data-testid="reset" onClick={() => store.sim.reset()}>
        <Icon name="reset" />
        <span class="button__text">Reset</span>
      </button>
    </>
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

export function MeterButton(props: { store: AppStore }) {
  const { store } = props;
  const e = store.editor;
  const phone = store.layout.value === 'phone';
  const lesson = store.lessons.lesson.value;
  const on = phone ? e.sheet.value === 'meter' : e.meter.value.mode !== 'off';
  if (lesson && !lesson.tools.meter && lesson.start.meter === undefined) return null;
  return (
    <button
      type="button"
      class="button"
      aria-pressed={on}
      data-testid="meter-button"
      onClick={() => {
        if (phone) e.openSheet(e.sheet.value === 'meter' ? null : 'meter');
        else e.setMeterMode(on ? 'off' : 'V');
      }}
    >
      <Icon name="meter" />
      <span class="button__text">Meter</span>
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
        <RunControls store={store} />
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
