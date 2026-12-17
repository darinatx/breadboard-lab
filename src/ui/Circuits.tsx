/**
 * The Sandbox's circuits (Phase 6 design §UI components, §5.10): the Circuit menu in the
 * header, the My circuits panel, and the Rename, Delete, Share and shared-link dialogs.
 * REQ-SAVE-002, 006, 008; REQ-SBX-002, 003 (phone menu).
 */
import { signal } from '@preact/signals';
import { useEffect, useRef, useState } from 'preact/hooks';
import { NAME_MAX } from '../save/format.ts';
import type { AppStore } from '../store/appStore.ts';
import type { CircuitMeta } from '../store/circuits.ts';
import { DamageButton, downloadCurrent, downloadExport, RepairAllButton } from './controls.tsx';
import { Dialog } from './kit/Dialog.tsx';
import { Icon } from './kit/icons.tsx';
import { ListRow, TextField } from './kit/kit.tsx';
import { ConfirmDialog } from './lesson/ConfirmDialog.tsx';

type CircuitDialog =
  | { kind: 'rename'; id: string; name: string }
  | { kind: 'delete'; id: string; name: string }
  | { kind: 'share' }
  | { kind: 'error'; title: string; message: string };

/** The one open circuits dialog (UI state only). */
const dialog = signal<CircuitDialog | null>(null);

/** Picks a file and imports it; a refusal says why and leaves the open circuit (REQ-SAVE-007). */
export function importFile(store: AppStore, file?: File) {
  const run = (f: File) => {
    void f.text().then((text) => {
      const r = store.circuits.importText(text);
      if (!r.ok)
        dialog.value = { kind: 'error', title: "Can't open that file", message: r.error.message };
      else store.openPanel(null);
    });
  };
  if (file) return run(file);
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.json,application/json';
  input.onchange = () => {
    const f = input.files?.[0];
    if (f) run(f);
  };
  input.click();
}

/** The header title in the Sandbox: the circuit's name, opening the Circuit menu. */
export function CircuitMenu(props: {
  store: AppStore;
  /** Damage and Repair all live here where the header has no room (phones, narrow screens). */
  simulation: boolean;
}) {
  const { store } = props;
  const lib = store.circuits;
  const phone = store.layout.value === 'phone';
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const meta = lib.current.value;
  useEffect(() => {
    if (!open) return;
    const outside = (ev: PointerEvent) => {
      if (!ref.current?.contains(ev.target as Node)) setOpen(false);
    };
    const key = (ev: KeyboardEvent) => ev.key === 'Escape' && setOpen(false);
    const t = setTimeout(() => document.addEventListener('pointerdown', outside), 0);
    document.addEventListener('keydown', key);
    return () => {
      clearTimeout(t);
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', key);
    };
  }, [open]);
  const item = (label: string, testId: string, run: () => void) => (
    <button
      type="button"
      role="menuitem"
      class="menu__item"
      data-testid={testId}
      onClick={() => {
        setOpen(false);
        run();
      }}
    >
      {label}
    </button>
  );
  const name = meta?.name ?? 'Sandbox';
  return (
    <div class="circuit-menu" ref={ref}>
      <button
        type="button"
        class="button button--ghost circuit-menu__button"
        aria-haspopup="menu"
        aria-expanded={open}
        data-testid="circuit-menu"
        onClick={() => setOpen(!open)}
      >
        <h1 class="bar__title" data-testid="bar-title">
          {name}
        </h1>
        <Icon name="chevron" />
      </button>
      {open && (
        <div class={`menu circuit-menu__menu${phone ? ' menu--sheet' : ''}`} role="menu">
          {item('My circuits', 'menu-my-circuits', () => store.openPanel('circuits'))}
          {item('New', 'menu-new', () => lib.newCircuit())}
          {meta &&
            item('Rename', 'menu-rename', () => {
              dialog.value = { kind: 'rename', id: meta.id, name: meta.name };
            })}
          {meta && item('Duplicate', 'menu-duplicate', () => openCopy(store, meta.id))}
          {item('Share', 'menu-share', () => (dialog.value = { kind: 'share' }))}
          {item('Export', 'menu-export', () => downloadCurrent(store))}
          {item('Import', 'menu-import', () => importFile(store))}
          {props.simulation && (
            <>
              <div class="menu__heading">Simulation</div>
              <DamageButton store={store} menu />
              <RepairAllButton store={store} menu after={() => setOpen(false)} />
            </>
          )}
        </div>
      )}
    </div>
  );
}

const openCopy = (store: AppStore, id: string) => {
  const copy = store.circuits.duplicate(id);
  if (copy) store.circuits.open(copy);
};

/** "12 parts · 3 min ago", or why it can't be opened. */
export function circuitSubtitle(m: CircuitMeta, now: number): string {
  if (m.broken) return "Can't open";
  const parts = `${m.parts} ${m.parts === 1 ? 'part' : 'parts'}`;
  return `${parts} · ${ago(now - m.updatedAt)}`;
}

function ago(ms: number): string {
  const min = Math.floor(ms / 60000);
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.floor(h / 24);
  return d === 1 ? 'yesterday' : `${d} days ago`;
}

/** The My circuits panel body: one row per circuit, newest first (REQ-SAVE-002). */
export function CircuitsList(props: { store: AppStore }) {
  const { store } = props;
  const lib = store.circuits;
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const items = [...lib.items.value].sort((a, b) => b.updatedAt - a.updatedAt);
  const now = Date.now();
  const current = lib.currentId.value;
  return (
    <div class="circuits">
      {!lib.persistent && (
        <p class="circuits__note status-text--warn">Not kept on this device: export to keep it.</p>
      )}
      <ul class="circuits__list" data-testid="circuits-list">
        {items.map((m) => (
          <li key={m.id} class="circuits__row" data-circuit={m.name}>
            <ListRow
              title={m.name}
              subtitle={circuitSubtitle(m, now)}
              disabled={m.broken}
              leading={m.id === current ? <Icon name="check-circle" /> : <Icon name="circle" />}
              onClick={() => {
                if (lib.open(m.id)) store.openPanel(null);
              }}
            />
            <button
              type="button"
              class="icon-button circuits__more"
              aria-label={`More for ${m.name}`}
              aria-haspopup="menu"
              aria-expanded={menuFor === m.id}
              onClick={() => setMenuFor(menuFor === m.id ? null : m.id)}
            >
              <Icon name="more" />
            </button>
            {menuFor === m.id && <RowMenu store={store} meta={m} onDone={() => setMenuFor(null)} />}
          </li>
        ))}
      </ul>
    </div>
  );
}

function RowMenu(props: { store: AppStore; meta: CircuitMeta; onDone: () => void }) {
  const { store, meta, onDone } = props;
  const lib = store.circuits;
  const row = (label: string, run: () => void) => (
    <button
      type="button"
      role="menuitem"
      class="menu__item"
      onClick={() => {
        onDone();
        run();
      }}
    >
      {label}
    </button>
  );
  return (
    <div class="menu circuits__menu" role="menu" data-testid="circuit-row-menu">
      {!meta.broken && row('Open', () => lib.open(meta.id) && store.openPanel(null))}
      {!meta.broken &&
        row('Rename', () => (dialog.value = { kind: 'rename', id: meta.id, name: meta.name }))}
      {!meta.broken && row('Duplicate', () => lib.duplicate(meta.id))}
      {row(meta.broken ? 'Export raw' : 'Export', () => downloadExport(store, meta.id))}
      {row('Delete', () => (dialog.value = { kind: 'delete', id: meta.id, name: meta.name }))}
    </div>
  );
}

/** My circuits header actions: New (primary) and Import. */
export function CircuitsActions(props: { store: AppStore }) {
  const { store } = props;
  return (
    <>
      <button
        type="button"
        class="button"
        data-testid="circuits-import"
        onClick={() => importFile(store)}
      >
        Import
      </button>
      <button
        type="button"
        class="button button--primary"
        data-testid="circuits-new"
        onClick={() => {
          store.circuits.newCircuit();
          store.openPanel(null);
        }}
      >
        New
      </button>
    </>
  );
}

/** Every circuits dialog, and the shared-link question at start-up. */
export function CircuitDialogs(props: { store: AppStore }) {
  const { store } = props;
  const phone = store.layout.value === 'phone';
  const d = dialog.value;
  const close = () => (dialog.value = null);
  const incoming = store.incoming.value;
  if (incoming)
    return incoming.ok ? (
      <ConfirmDialog
        title="Open shared circuit?"
        confirm="Open"
        phone={phone}
        onConfirm={() => store.acceptIncoming()}
        onCancel={() => store.dismissIncoming()}
      >
        <strong>{incoming.file.name}</strong> is added to My circuits. Nothing you have is changed.
      </ConfirmDialog>
    ) : (
      <Dialog
        title="Can't open that link"
        phone={phone}
        onClose={() => store.dismissIncoming()}
        testId="link-error"
        actions={
          <button
            type="button"
            class="button button--primary"
            onClick={() => store.dismissIncoming()}
          >
            OK
          </button>
        }
      >
        <p class="dialog__text">{incoming.message}</p>
      </Dialog>
    );
  if (!d) return null;
  switch (d.kind) {
    case 'rename':
      return <RenameDialog store={store} id={d.id} name={d.name} phone={phone} onClose={close} />;
    case 'delete':
      return (
        <ConfirmDialog
          title="Delete circuit?"
          confirm="Delete"
          phone={phone}
          onConfirm={() => {
            close();
            store.circuits.remove(d.id);
          }}
          onCancel={close}
        >
          <strong>{d.name}</strong> is removed from this device. You can undo for a few seconds.
        </ConfirmDialog>
      );
    case 'share':
      return <ShareDialog store={store} phone={phone} onClose={close} />;
    case 'error':
      return (
        <Dialog
          title={d.title}
          phone={phone}
          onClose={close}
          testId="circuit-error"
          actions={
            <button type="button" class="button button--primary" onClick={close}>
              OK
            </button>
          }
        >
          <p class="dialog__text">{d.message}</p>
        </Dialog>
      );
  }
}

function RenameDialog(props: {
  store: AppStore;
  id: string;
  name: string;
  phone: boolean;
  onClose: () => void;
}) {
  const [name, setName] = useState(props.name);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const input = document.querySelector<HTMLInputElement>('[data-testid="rename-field"]');
    input?.focus();
    input?.select();
  }, []);
  const clean = name.trim();
  const save = () => {
    if (!clean) return;
    props.store.circuits.rename(props.id, clean);
    props.onClose();
  };
  return (
    <Dialog
      title="Rename circuit"
      phone={props.phone}
      onClose={props.onClose}
      testId="rename-dialog"
      actions={
        <>
          <button type="button" class="button" onClick={props.onClose}>
            Cancel
          </button>
          <button
            type="button"
            class="button button--primary"
            disabled={!clean}
            data-testid="rename-save"
            onClick={save}
          >
            Rename
          </button>
        </>
      }
    >
      <div ref={ref}>
        <TextField
          label="Name"
          value={name}
          maxLength={NAME_MAX}
          testId="rename-field"
          onInput={setName}
          onEnter={save}
          {...(!clean ? { error: 'A name needs at least one letter or number.' } : {})}
        />
      </div>
    </Dialog>
  );
}

type ShareState =
  | { kind: 'working' }
  | { kind: 'ready'; url: string; copied: boolean | null }
  | { kind: 'too-long'; length: number };

/** Share: the link to copy, or Export when the circuit is too big for one (REQ-SAVE-008). */
function ShareDialog(props: { store: AppStore; phone: boolean; onClose: () => void }) {
  const { store } = props;
  const [state, setState] = useState<ShareState>({ kind: 'working' });
  useEffect(() => {
    let live = true;
    void store.shareLink(location.href).then((r) => {
      if (!live || !r) return;
      setState(
        r.ok ? { kind: 'ready', url: r.url, copied: null } : { kind: 'too-long', length: r.length },
      );
    });
    return () => {
      live = false;
    };
  }, [store]);
  const copy = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setState({ kind: 'ready', url, copied: true });
    } catch {
      setState({ kind: 'ready', url, copied: false });
      document.querySelector<HTMLInputElement>('[data-testid="share-link"]')?.select();
    }
  };
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
  const name = store.circuits.current.value?.name ?? 'Circuit';
  return (
    <Dialog
      title="Share circuit"
      phone={props.phone}
      onClose={props.onClose}
      testId="share-dialog"
      actions={
        state.kind === 'too-long' ? (
          <>
            <button type="button" class="button" onClick={props.onClose}>
              Close
            </button>
            <button
              type="button"
              class="button button--primary"
              onClick={() => {
                downloadCurrent(store);
                props.onClose();
              }}
            >
              Export
            </button>
          </>
        ) : (
          <>
            {canShare && state.kind === 'ready' && (
              <button
                type="button"
                class="button"
                onClick={() =>
                  void navigator.share({ title: name, url: state.url }).catch(() => {})
                }
              >
                Share…
              </button>
            )}
            <button
              type="button"
              class="button button--primary"
              data-testid="share-copy"
              disabled={state.kind !== 'ready'}
              onClick={() => state.kind === 'ready' && void copy(state.url)}
            >
              Copy
            </button>
          </>
        )
      }
    >
      {state.kind === 'too-long' ? (
        <p class="dialog__text" data-testid="share-too-long">
          This circuit is too big for a link. Export it as a file and send that instead.
        </p>
      ) : (
        <>
          <p class="dialog__text">
            Anyone with this link can open a copy of <strong>{name}</strong>.
          </p>
          <TextField
            label="Link"
            value={state.kind === 'ready' ? state.url : 'Making the link…'}
            readOnly
            testId="share-link"
            {...(state.kind === 'ready' && state.copied === true ? { hint: 'Link copied' } : {})}
            {...(state.kind === 'ready' && state.copied === false
              ? { error: "Couldn't copy: select the link and copy it yourself." }
              : {})}
          />
        </>
      )}
    </Dialog>
  );
}
