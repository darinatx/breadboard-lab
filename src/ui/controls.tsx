/** Run controls, history and tool buttons, selection bar, context menu, notice (design §10). */
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { AppStore } from '../store/appStore.ts';
import { WireSwatches } from './Inspector.tsx';
import { Icon } from './kit/icons.tsx';
import { Keycap } from './kit/kit.tsx';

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

export function SelectionBar(props: { store: AppStore }) {
  const { store } = props;
  const e = store.editor;
  const sel = e.selection.value;
  if (!sel) return null;
  return (
    <div class="selection-bar" role="toolbar" aria-label="Selected item">
      {sel.kind === 'part' && <ReplaceButton store={store} partId={sel.id} />}
      {sel.kind === 'part' && <PartActionButton store={store} partId={sel.id} />}
      <button type="button" class="button" onClick={() => e.deleteSelected()}>
        Delete
      </button>
      <button type="button" class="button" onClick={() => store.inspect(sel)}>
        {sel.kind === 'wire' ? 'Color' : 'Inspect'}
      </button>
    </div>
  );
}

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
  return (
    <div
      ref={ref}
      class="menu"
      role="menu"
      data-testid="context-menu"
      style={
        pos
          ? { left: `${pos.left}px`, top: `${pos.top}px` }
          : { left: `${m.x}px`, top: `${m.y}px`, visibility: 'hidden' }
      }
    >
      {m.target.kind === 'part' && (
        <ReplaceButton store={store} partId={m.target.id} menu after={done} />
      )}
      {m.target.kind === 'part' && (
        <PartActionButton store={store} partId={m.target.id} menu after={done} />
      )}
      <button type="button" role="menuitem" class="menu__item" onClick={() => e.deleteSelected()}>
        Delete
        <Keycap keys={['Del']} />
      </button>
      <button
        type="button"
        role="menuitem"
        class="menu__item"
        onClick={() => (done(), store.inspect(m.target))}
      >
        Inspect
      </button>
      {m.target.kind === 'wire' && <WireSwatches store={store} id={m.target.id} onDone={done} />}
      {(m.here?.length ?? 0) > 1 && (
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
