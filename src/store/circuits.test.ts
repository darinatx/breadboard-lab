import { describe, expect, it } from 'vitest';
import { holePoint } from '../circuit/geometry.ts';
import { hundredParts } from '../save/fixtures/hundred.ts';
import { toSaveFile } from '../save/format.ts';
import { createAppStore, type KeyValueStorage } from './appStore.ts';
import {
  ENTRY_PREFIX,
  INDEX_KEY,
  SAVE_DELAY,
  UNDO_DELETE_MS,
  type LibraryStorage,
} from './circuits.ts';
import { LAST_SCREEN_KEY } from './lessonSession.ts';

/** localStorage-like storage, with switches to make it fail. */
function storage(init: Record<string, string> = {}) {
  const data: Record<string, string> = { ...init };
  const s = {
    data,
    failWrites: false,
    getItem: (k: string) => data[k] ?? null,
    setItem(k: string, v: string) {
      if (s.failWrites) throw new Error('QuotaExceededError');
      data[k] = v;
    },
    removeItem: (k: string) => {
      delete data[k];
    },
    key: (i: number) => Object.keys(data)[i] ?? null,
    get length() {
      return Object.keys(data).length;
    },
  };
  return s;
}

/** A fake clock: `advance` runs the timers that are due. */
function fakeClock(start = 1_700_000_000_000) {
  let t = start;
  let timers: { at: number; f: () => void; id: number }[] = [];
  let next = 0;
  return {
    now: () => t,
    setTimeout(f: () => void, ms: number) {
      const id = ++next;
      timers.push({ at: t + ms, f, id });
      return () => {
        timers = timers.filter((x) => x.id !== id);
      };
    },
    advance(ms: number) {
      t += ms;
      const due = timers.filter((x) => x.at <= t);
      timers = timers.filter((x) => x.at > t);
      due.forEach((x) => x.f());
    },
  };
}

const open = (s: KeyValueStorage | null, clock = fakeClock()) => {
  const store = createAppStore(s, { clock });
  store.lessons.openSandbox();
  return { store, clock, e: store.editor, lib: store.circuits };
};

const place = (e: ReturnType<typeof open>['e'], defId: string, a: string, b: string) => {
  e.startPlacing(defId);
  e.placeAt(holePoint(a) ?? { x: NaN, y: NaN });
  e.placeAt(holePoint(b) ?? { x: NaN, y: NaN });
};

describe('circuit library (Phase 6 design §5.1, §5.9)', () => {
  it('REQ-SBX-001, REQ-SAVE-002: the Sandbox opens a new "Circuit 1" the first time', () => {
    const { lib, e } = open(storage());
    expect(lib.current.value?.name).toBe('Circuit 1');
    expect(Object.keys(e.doc.value.parts)).toEqual([]);
    expect(e.allowance()).toBeNull();
  });

  it('REQ-SAVE-001: edits, switch states and the meter are saved within 1 s and come back after a reload', () => {
    const s = storage();
    const { store, clock, e } = open(s);
    place(e, 'resistor-470', 'a10', 'a14');
    place(e, 'slide-switch-spdt', 'f20', 'f20');
    const sw = Object.values(e.doc.value.parts).find((p) => p.defId === 'slide-switch-spdt');
    store.sim.setInput(sw!.id, 'position', 'b');
    e.setMeterMode('V');
    e.setProbe('red', 'b10');
    clock.advance(SAVE_DELAY);
    const before = { doc: e.doc.value, inputs: store.sim.inputs.value, meter: e.meterConfig.value };
    const again = createAppStore(s, { clock });
    expect(again.lessons.screen.value).toEqual({ kind: 'sandbox' });
    expect(again.editor.doc.value).toEqual(before.doc);
    expect(again.sim.inputs.value).toEqual(before.inputs);
    expect(again.editor.meterConfig.value).toEqual(before.meter);
  });

  it('REQ-SAVE-001: a burst of edits writes once, after the delay; drag previews are never saved', () => {
    const s = storage();
    const writes: string[] = [];
    const spy: LibraryStorage = {
      ...s,
      getItem: s.getItem,
      setItem: (k, v) => (writes.push(k), s.setItem(k, v)),
    };
    const { clock, e, lib } = open(spy as KeyValueStorage);
    writes.length = 0;
    place(e, 'resistor-470', 'a10', 'a14');
    place(e, 'resistor-220', 'b20', 'b24');
    expect(writes).toEqual([]);
    clock.advance(SAVE_DELAY);
    expect(writes.filter((k) => k.startsWith(ENTRY_PREFIX))).toHaveLength(1);
    expect(lib.current.value?.parts).toBe(2);
  });

  it('REQ-SAVE-001: saving the 100-part reference circuit takes under 50 ms', () => {
    const { lib, store } = open(storage());
    const f = hundredParts();
    lib.add(toSaveFile(f, 'x'));
    expect(Object.keys(store.editor.doc.value.parts)).toHaveLength(100);
    const t = performance.now();
    lib.saveNow();
    expect(performance.now() - t).toBeLessThan(50);
  });

  it('REQ-SAVE-002: new, rename, duplicate and open', () => {
    const { lib, e } = open(storage());
    place(e, 'resistor-470', 'a10', 'a14');
    const first = lib.currentId.value!;
    lib.rename(first, '  Lamp  ');
    expect(lib.current.value?.name).toBe('Lamp');
    const copy = lib.duplicate(first)!;
    expect(lib.items.value.find((m) => m.id === copy)?.name).toBe('Lamp (2)');
    const second = lib.newCircuit();
    // "Circuit 1" was renamed, so the number is free again.
    expect(lib.current.value?.name).toBe('Circuit 1');
    lib.newCircuit();
    expect(lib.current.value?.name).toBe('Circuit 2');
    expect(Object.keys(e.doc.value.parts)).toEqual([]);
    expect(lib.open(first)).toBe(true);
    expect(Object.keys(e.doc.value.parts)).toHaveLength(1);
    expect(lib.items.value.map((m) => m.id)).toEqual(expect.arrayContaining([first, copy, second]));
    expect(lib.items.value).toHaveLength(4);
    lib.rename(first, '   ');
    expect(lib.current.value?.name).toBe('Lamp');
  });

  it('REQ-SAVE-002: delete offers Undo for 10 s; deleting the open circuit opens another', () => {
    const { lib, clock } = open(storage());
    const a = lib.currentId.value!;
    const b = lib.newCircuit();
    lib.remove(b);
    expect(lib.toast.value).toMatchObject({ text: 'Deleted Circuit 2', action: 'undo-delete' });
    expect(lib.currentId.value).toBe(a);
    expect(lib.undoRemove()).toBe(true);
    expect(lib.items.value.some((m) => m.id === b)).toBe(true);
    lib.remove(b);
    clock.advance(UNDO_DELETE_MS + 1);
    expect(lib.undoRemove()).toBe(false);
  });

  it('REQ-SAVE-003: a refused write keeps the circuit open, says so and offers Export', () => {
    const s = storage();
    const { lib, e, clock } = open(s);
    s.failWrites = true;
    place(e, 'resistor-470', 'a10', 'a14');
    clock.advance(SAVE_DELAY);
    expect(lib.saveFailed.value).toBe(true);
    expect(lib.toast.value).toMatchObject({
      text: "Couldn't save on this device",
      action: 'export',
    });
    expect(Object.keys(e.doc.value.parts)).toHaveLength(1);
    s.failWrites = false;
    place(e, 'resistor-220', 'b20', 'b24');
    clock.advance(SAVE_DELAY);
    expect(lib.saveFailed.value).toBe(false);
  });

  it('REQ-SAVE-003: without storage the Sandbox still works, in memory', () => {
    const { lib, e } = open(null);
    expect(lib.persistent).toBe(false);
    place(e, 'resistor-470', 'a10', 'a14');
    expect(lib.saveNow()).toBe(true);
  });

  it('REQ-SAVE-003: an unreadable entry is marked, and the others still open', () => {
    const s = storage();
    const { lib } = open(s);
    const good = lib.currentId.value!;
    const bad = lib.newCircuit();
    lib.saveNow();
    s.data[ENTRY_PREFIX + bad] = '{oops';
    s.data[LAST_SCREEN_KEY] = 'sandbox';
    const again = createAppStore(s, { clock: fakeClock() });
    expect(again.circuits.open(bad)).toBe(false);
    expect(again.circuits.items.value.find((m) => m.id === bad)?.broken).toBe(true);
    expect(again.circuits.open(good)).toBe(true);
    expect(again.circuits.exportOf(bad)?.text).toBe('{oops');
  });

  it('REQ-SAVE-003: a lost or corrupt index is rebuilt from the entries', () => {
    const s = storage();
    const { lib } = open(s);
    lib.rename(lib.currentId.value!, 'Keeper');
    s.data[INDEX_KEY] = 'not json';
    const again = createAppStore(s, { clock: fakeClock() });
    expect(again.circuits.items.value.map((m) => m.name)).toEqual(['Keeper']);
  });

  it('REQ-SAVE-006: import adds a new circuit under a free name; a bad file changes nothing', () => {
    const { lib, e } = open(storage());
    place(e, 'resistor-470', 'a10', 'a14');
    const exported = lib.exportOf(lib.currentId.value!)!;
    expect(exported.filename).toBe('Circuit 1.breadboard.json');
    const before = e.doc.value;
    const bad = lib.importText('{"nope": 1}');
    expect(bad.ok).toBe(false);
    expect(e.doc.value).toBe(before);
    const r = lib.importText(exported.text);
    expect(r.ok).toBe(true);
    expect(lib.current.value?.name).toBe('Circuit 1 (2)');
    expect(e.doc.value.parts).toEqual(before.parts);
  });
});
