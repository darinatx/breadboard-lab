/**
 * The player's circuit library on this device (Phase 6 design §5.1, §5.9; REQ-SAVE-001…003, 006,
 * 008). Keeps an index and one entry per circuit in localStorage, autosaves the open circuit, and
 * turns storage failures into messages instead of lost work.
 */
import { batch, computed, effect, signal, type ReadonlySignal } from '@preact/signals';
import type { Catalog } from '../catalog/index.ts';
import { emptyCircuit } from '../circuit/document.ts';
import { err, ok, type Result } from '../core/result.ts';
import {
  cleanName,
  fromSaveFile,
  toSaveFile,
  type Circuit,
  type SaveFileV2,
} from '../save/format.ts';
import { loadSaveFile, type LoadError } from '../save/migrate.ts';

export const INDEX_KEY = 'bbl.circuits.index';
export const ENTRY_PREFIX = 'bbl.circuit.';
/** Delay before an edit is written; a burst of edits writes once (design §5.1). */
export const SAVE_DELAY = 300;
/** How long Undo stays offered after a delete (REQ-SAVE-002). */
export const UNDO_DELETE_MS = 10_000;

export interface LibraryStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
  key?(index: number): string | null;
  readonly length?: number;
}

export interface CircuitMeta {
  id: string;
  name: string;
  /** ms since the epoch. */
  updatedAt: number;
  parts: number;
  /** Stored, but can't be read (REQ-SAVE-003). */
  broken?: true;
}

interface Index {
  v: 1;
  last: string | null;
  items: CircuitMeta[];
}

export type LibraryToast =
  | { id: number; text: string; action?: undefined }
  | { id: number; text: string; action: 'undo-delete' | 'export' };

/** What the editor holds now, minus the name. */
export type Content = Omit<Circuit, 'name'>;

export interface LibraryDeps {
  storage: LibraryStorage | null;
  catalog: Catalog;
  now?: () => number;
  setTimeout?: (f: () => void, ms: number) => () => void;
  /** The editor's committed document, switch states and meter, right now. */
  content: () => Content;
  /** Changes whenever the content does (autosave watches it). */
  changes: ReadonlySignal<unknown>;
  /** Puts a circuit into the editor and simulation: a new document, not an edit. */
  load: (c: Content) => void;
  /** True while the Sandbox is the open screen. */
  active: ReadonlySignal<boolean>;
}

const NUMBERED = /^Circuit (\d+)$/;

export function createCircuitLibrary(deps: LibraryDeps) {
  const now = deps.now ?? (() => Date.now());
  const later =
    deps.setTimeout ??
    ((f: () => void, ms: number) => {
      const t = setTimeout(f, ms);
      return () => clearTimeout(t);
    });

  /** Storage that works, or null: circuits are then kept in memory only (REQ-SAVE-003). */
  const storage = (() => {
    const s = deps.storage;
    if (!s) return null;
    try {
      s.getItem(INDEX_KEY);
      return s;
    } catch {
      return null;
    }
  })();
  const memory = new Map<string, string>();
  const read = (key: string): string | null => {
    if (!storage) return memory.get(key) ?? null;
    try {
      return storage.getItem(key);
    } catch {
      return null;
    }
  };
  /** Throws when the device refuses (caller turns that into a message). */
  const write = (key: string, value: string) => {
    if (storage) storage.setItem(key, value);
    else memory.set(key, value);
  };
  const drop = (key: string) => {
    try {
      if (storage) storage.removeItem?.(key);
      else memory.delete(key);
    } catch {
      // Leaving a stale entry is harmless: it isn't in the index.
    }
  };

  const items = signal<readonly CircuitMeta[]>([]);
  const currentId = signal<string | null>(null);
  const toast = signal<LibraryToast | null>(null);
  /** The last save failed (REQ-SAVE-003). */
  const saveFailed = signal(false);
  const persistent = storage !== null;
  let lastId: string | null = null;
  let toastId = 0;
  let idCounter = 0;
  let pending: (() => void) | null = null;
  let removed: { meta: CircuitMeta; text: string | null; at: number } | null = null;
  /** Skip the autosave the load itself causes. */
  let loading = false;

  const say = (text: string, action?: 'undo-delete' | 'export') => {
    toast.value = action ? { id: ++toastId, text, action } : { id: ++toastId, text };
  };

  // ── Index ────────────────────────────────────────────────────────────
  const metaOf = (id: string, f: SaveFileV2, updatedAt: number): CircuitMeta => ({
    id,
    name: f.name,
    updatedAt,
    parts: f.parts.length,
  });

  const loadEntry = (id: string): Result<SaveFileV2, LoadError> => {
    const text = read(ENTRY_PREFIX + id);
    if (text === null) return err({ code: 'not-circuit', message: "This circuit can't be found." });
    return loadSaveFile(text, deps.catalog);
  };

  function readIndex(): Index | null {
    const raw = read(INDEX_KEY);
    if (!raw) return null;
    try {
      const v = JSON.parse(raw) as Partial<Index>;
      if (v?.v !== 1 || !Array.isArray(v.items)) return null;
      const items = v.items.filter(
        (m): m is CircuitMeta =>
          !!m &&
          typeof m.id === 'string' &&
          typeof m.name === 'string' &&
          typeof m.updatedAt === 'number' &&
          typeof m.parts === 'number',
      );
      return { v: 1, last: typeof v.last === 'string' ? v.last : null, items };
    } catch {
      return null;
    }
  }

  /** Rebuilds the index from the stored entries (index lost or unreadable; design §6). */
  function rebuildIndex(): Index {
    const ids: string[] = [];
    if (storage?.key && typeof storage.length === 'number') {
      for (let i = 0; i < storage.length; i++) {
        const k = storage.key(i);
        if (k?.startsWith(ENTRY_PREFIX)) ids.push(k.slice(ENTRY_PREFIX.length));
      }
    } else {
      for (const k of memory.keys())
        if (k.startsWith(ENTRY_PREFIX)) ids.push(k.slice(ENTRY_PREFIX.length));
    }
    const out: CircuitMeta[] = ids.map((id) => {
      const r = loadEntry(id);
      if (!r.ok) return { id, name: 'Unreadable circuit', updatedAt: 0, parts: 0, broken: true };
      return metaOf(id, r.value, Date.parse(r.value.savedAt) || 0);
    });
    return { v: 1, last: null, items: out };
  }

  const writeIndex = () => {
    const idx: Index = { v: 1, last: lastId, items: [...items.peek()] };
    write(INDEX_KEY, JSON.stringify(idx));
  };

  {
    const idx = readIndex() ?? rebuildIndex();
    items.value = idx.items;
    lastId = idx.last;
  }

  const newId = () => `c${now().toString(36)}${(idCounter++).toString(36)}`;
  const nameTaken = (name: string) => items.peek().some((m) => m.name === name);
  /** "Lamp", then "Lamp (2)", "Lamp (3)", … (REQ-SAVE-006). */
  const uniqueName = (name: string) => {
    const base = cleanName(name);
    if (!nameTaken(base)) return base;
    for (let n = 2; ; n++) {
      const suffix = ` (${n})`;
      const candidate = `${base.slice(0, 60 - suffix.length)}${suffix}`;
      if (!nameTaken(candidate)) return candidate;
    }
  };
  /** "Circuit 1", "Circuit 2", …: one more than the highest used (REQ-SAVE-002). */
  const nextNumberedName = () => {
    let max = 0;
    for (const m of items.peek()) {
      const k = NUMBERED.exec(m.name);
      if (k) max = Math.max(max, Number(k[1]));
    }
    return `Circuit ${max + 1}`;
  };

  const upsert = (meta: CircuitMeta) => {
    const list = items.peek().filter((m) => m.id !== meta.id);
    items.value = [meta, ...list].sort((a, b) => b.updatedAt - a.updatedAt);
  };

  /** Writes a file under an id; false (and a message) when the device refuses. */
  const store = (id: string, f: SaveFileV2): boolean => {
    try {
      write(ENTRY_PREFIX + id, JSON.stringify(f));
      upsert(metaOf(id, f, Date.parse(f.savedAt) || now()));
      writeIndex();
      if (saveFailed.peek()) saveFailed.value = false;
      return true;
    } catch {
      if (!saveFailed.peek()) say("Couldn't save on this device", 'export');
      saveFailed.value = true;
      return false;
    }
  };

  const current = computed(() => items.value.find((m) => m.id === currentId.value) ?? null);

  const fileOfCurrent = (): SaveFileV2 | null => {
    const id = currentId.peek();
    const meta = current.peek();
    if (!id || !meta) return null;
    return toSaveFile({ name: meta.name, ...deps.content() }, new Date(now()).toISOString());
  };

  /** Saves the open circuit now (REQ-SAVE-001). */
  function saveNow(): boolean {
    pending?.();
    pending = null;
    const id = currentId.peek();
    const f = fileOfCurrent();
    return id && f ? store(id, f) : false;
  }

  function show(id: string, c: Content) {
    loading = true;
    batch(() => {
      deps.load(c);
      currentId.value = id;
    });
    loading = false;
    lastId = id;
    try {
      writeIndex();
    } catch {
      // Not remembering the last circuit is harmless.
    }
  }

  const blank = (): Content => ({
    doc: emptyCircuit(),
    inputs: {},
    meter: { mode: 'off', red: null, black: null },
  });

  function create(name: string, c: Content): string {
    const id = newId();
    const f = toSaveFile({ name, ...c }, new Date(now()).toISOString());
    if (!store(id, f)) {
      // Still open it, kept in memory (REQ-SAVE-003).
      upsert(metaOf(id, f, now()));
      memory.set(ENTRY_PREFIX + id, JSON.stringify(f));
    }
    return id;
  }

  // ── Autosave (design §5.1) ───────────────────────────────────────────
  const disposeAutosave = effect(() => {
    void deps.changes.value;
    const active = deps.active.value;
    if (loading || !active || currentId.peek() === null) return;
    pending?.();
    pending = later(() => {
      pending = null;
      saveNow();
    }, SAVE_DELAY);
  });

  const lib = {
    items,
    currentId,
    current,
    toast,
    saveFailed,
    /** False when circuits can't be kept on this device (REQ-SAVE-003). */
    persistent,

    /** Opens the last circuit used, or a new one (design §5.9). */
    openSandbox(): void {
      const last = lastId && items.peek().find((m) => m.id === lastId && !m.broken);
      if (last && lib.open(last.id)) return;
      const first = items.peek().find((m) => !m.broken);
      if (first && lib.open(first.id)) return;
      lib.newCircuit();
    },
    /** Opens a stored circuit; false (and a message) if it can't be read. */
    open(id: string): boolean {
      if (currentId.peek() && currentId.peek() !== id) saveNow();
      const r = loadEntry(id);
      if (!r.ok) {
        const m = items.peek().find((x) => x.id === id);
        if (m && !m.broken) upsert({ ...m, broken: true });
        say(r.error.message);
        return false;
      }
      const c = fromSaveFile(r.value);
      show(id, { doc: c.doc, inputs: c.inputs, meter: c.meter });
      return true;
    },
    newCircuit(): string {
      if (currentId.peek()) saveNow();
      const id = create(nextNumberedName(), blank());
      show(id, blank());
      return id;
    },
    rename(id: string, name: string): void {
      const clean = cleanName(name, '');
      if (!clean) return;
      if (id === currentId.peek()) {
        const f = fileOfCurrent();
        if (f) store(id, { ...f, name: clean });
        return;
      }
      const r = loadEntry(id);
      if (r.ok) store(id, { ...r.value, name: clean, savedAt: new Date(now()).toISOString() });
    },
    duplicate(id: string): string | null {
      if (id === currentId.peek()) saveNow();
      const r = loadEntry(id);
      if (!r.ok) return null;
      const c = fromSaveFile(r.value);
      return create(uniqueName(c.name), { doc: c.doc, inputs: c.inputs, meter: c.meter });
    },
    /** Deletes; Undo is offered for 10 s (REQ-SAVE-002). */
    remove(id: string): void {
      const meta = items.peek().find((m) => m.id === id);
      if (!meta) return;
      if (id === currentId.peek()) saveNow();
      removed = { meta, text: read(ENTRY_PREFIX + id), at: now() };
      drop(ENTRY_PREFIX + id);
      items.value = items.peek().filter((m) => m.id !== id);
      if (lastId === id) lastId = null;
      try {
        writeIndex();
      } catch {
        // The entry is gone; a stale index row is dropped on the next rebuild.
      }
      say(`Deleted ${meta.name}`, 'undo-delete');
      if (id === currentId.peek()) {
        currentId.value = null;
        if (deps.active.peek()) lib.openSandbox();
      }
    },
    undoRemove(): boolean {
      const r = removed;
      if (!r || now() - r.at > UNDO_DELETE_MS || r.text === null) return false;
      removed = null;
      try {
        write(ENTRY_PREFIX + r.meta.id, r.text);
        upsert(r.meta);
        writeIndex();
      } catch {
        say("Couldn't save on this device");
        return false;
      }
      toast.value = null;
      return true;
    },
    /** Adds a checked file as a new circuit and opens it (REQ-SAVE-006, 008). */
    add(f: SaveFileV2): string {
      const c = fromSaveFile(f);
      const id = create(uniqueName(c.name), { doc: c.doc, inputs: c.inputs, meter: c.meter });
      lib.open(id);
      return id;
    },
    /** Imports text from a file; the open circuit is unchanged on failure (REQ-SAVE-007). */
    importText(text: string): Result<string, LoadError> {
      const r = loadSaveFile(text, deps.catalog);
      if (!r.ok) return r;
      return ok(lib.add(r.value));
    },
    /** File name and text to export; an unreadable entry exports raw (REQ-SAVE-003, 006). */
    exportOf(id: string): { filename: string; text: string } | null {
      if (id === currentId.peek()) saveNow();
      const meta = items.peek().find((m) => m.id === id);
      const text =
        id === currentId.peek()
          ? JSON.stringify(fileOfCurrent(), null, 2)
          : (read(ENTRY_PREFIX + id) ?? null);
      if (!meta || text === null) return null;
      const safe = meta.name.replace(/[\\/:*?"<>|]+/g, '-');
      return { filename: `${safe}.breadboard.json`, text };
    },
    /** The open circuit as a file, for Share (REQ-SAVE-008). */
    currentFile: fileOfCurrent,
    saveNow,
    /** Write any pending save at once (page hidden or closing). */
    flush(): void {
      if (pending) saveNow();
    },
    dismissToast(): void {
      toast.value = null;
    },
    dispose(): void {
      pending?.();
      disposeAutosave();
    },
  };
  return lib;
}

export type CircuitLibrary = ReturnType<typeof createCircuitLibrary>;
