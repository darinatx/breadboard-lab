import { describe, expect, it } from 'vitest';
import { signal } from '@preact/signals';
import { sampleLesson } from '../../tests/helpers/sampleLesson.ts';
import { testCatalog } from '../../tests/helpers/testCatalog.ts';
import { circuit } from '../circuit/builder.ts';
import type { CircuitDocument } from '../circuit/document.ts';
import { createAppStore, type KeyValueStorage } from './appStore.ts';
import { createPins, PIN_LIMIT } from './pins.ts';

/** Four resistors, R1…R4. */
const fourParts = (): CircuitDocument =>
  circuit()
    .part('R1', 'resistor-470', { '1': 'a5', '2': 'a9' })
    .part('R2', 'resistor-470', { '1': 'a15', '2': 'a19' })
    .part('R3', 'resistor-470', { '1': 'a25', '2': 'a29' })
    .part('R4', 'resistor-470', { '1': 'a35', '2': 'a39' })
    .build();

/** The store on its own signals (design §5.9). */
function bare() {
  const doc = signal(fourParts());
  const generation = signal(0);
  const lessonId = signal<string | null>(null);
  const layout = signal<'phone' | 'wide'>('wide');
  const pins = createPins({ doc, generation, lessonId, layout });
  return { doc, generation, lessonId, layout, pins };
}

function memory(): KeyValueStorage & { data: Record<string, string> } {
  const data: Record<string, string> = {};
  return { data, getItem: (k) => data[k] ?? null, setItem: (k, v) => void (data[k] = v) };
}

const lessons = () => ({
  files: { 'x/test-first-light.json': sampleLesson() },
  index: { chapters: [{ chapter: 1, title: 'Basics', lessons: ['test-first-light'] }] },
});

/** The whole app store in the Sandbox with R1…R4 on the board. */
function app(storage: KeyValueStorage | null = null) {
  const store = createAppStore(storage, { catalog: testCatalog, lessons: lessons() });
  store.lessons.openSandbox();
  store.editor.resetDocument(fourParts());
  return store;
}

describe('pinned cards store (Phase 7a design §5.9)', () => {
  it('REQ-INS-024: toggle pins a part and unpins it again', () => {
    const { pins } = bare();
    pins.toggle('R1');
    expect(pins.ids.value).toEqual(['R1']);
    expect(pins.isPinned('R1')).toBe(true);
    pins.toggle('R1');
    expect(pins.ids.value).toEqual([]);
    pins.toggle('R2');
    pins.unpin('R2');
    expect(pins.ids.value).toEqual([]);
  });

  it('REQ-INS-024: at most 2 pins on wide screens; a third replaces the oldest', () => {
    const { pins } = bare();
    expect(PIN_LIMIT).toEqual({ wide: 2, phone: 1 });
    pins.toggle('R1');
    pins.toggle('R2');
    expect(pins.ids.value).toEqual(['R1', 'R2']);
    pins.toggle('R3');
    expect(pins.ids.value).toEqual(['R2', 'R3']);
    pins.toggle('R4');
    expect(pins.ids.value).toEqual(['R3', 'R4']);
  });

  it('REQ-INS-024: 1 pin on phones; a new pin replaces it, and going to a phone keeps the newest', () => {
    const { pins, layout } = bare();
    pins.toggle('R1');
    pins.toggle('R2');
    layout.value = 'phone';
    expect(pins.ids.value).toEqual(['R2']);
    pins.toggle('R3');
    expect(pins.ids.value).toEqual(['R3']);
    layout.value = 'wide';
    expect(pins.ids.value).toEqual(['R3']);
  });

  it('REQ-INS-024: a part that is not on the board is not pinned', () => {
    const { pins } = bare();
    pins.toggle('nope');
    expect(pins.ids.value).toEqual([]);
  });

  it('REQ-INS-024: deleting a pinned part drops its pin, and undo does not bring the pin back', () => {
    const store = app();
    store.pins.toggle('R1');
    store.pins.toggle('R2');
    store.editor.select({ kind: 'part', id: 'R1' });
    store.editor.deleteSelected();
    expect(store.pins.ids.value).toEqual(['R2']);
    store.editor.undo();
    expect(store.editor.doc.value.parts['R1']).toBeDefined();
    expect(store.pins.ids.value).toEqual(['R2']);
  });

  it('REQ-INS-024: starting a lesson drops every pin, and so does leaving it', () => {
    const store = app();
    store.pins.toggle('R1');
    expect(store.lessons.openLesson('test-first-light')).toBe(true);
    expect(store.pins.ids.value).toEqual([]);
    store.pins.toggle('R1');
    expect(store.pins.ids.value).toEqual(['R1']);
    store.lessons.exitLesson();
    expect(store.pins.ids.value).toEqual([]);
  });

  it('REQ-INS-024: a lesson change with the same document still drops the pins', () => {
    const { pins, lessonId } = bare();
    pins.toggle('R1');
    lessonId.value = 'a';
    expect(pins.ids.value).toEqual([]);
    pins.toggle('R1');
    lessonId.value = null;
    expect(pins.ids.value).toEqual([]);
  });

  it('REQ-INS-024: opening a circuit drops every pin', () => {
    const store = app(memory());
    const first = store.circuits.current.value!.id;
    store.pins.toggle('R1');
    store.circuits.newCircuit();
    expect(store.pins.ids.value).toEqual([]);
    store.editor.resetDocument(fourParts());
    store.pins.toggle('R3');
    expect(store.circuits.open(first)).toBe(true);
    expect(store.pins.ids.value).toEqual([]);
  });

  it('REQ-INS-024: a new document by any route drops every pin', () => {
    const { pins, generation } = bare();
    pins.toggle('R1');
    generation.value++;
    expect(pins.ids.value).toEqual([]);
  });

  it('REQ-INS-024: Replace keeps the pin on the new part', () => {
    const store = app();
    store.pins.toggle('R2');
    store.sim.damage.value = { R2: { kind: 'burned-out', at: 0 } };
    const id = store.replacePart('R2');
    expect(id).not.toBeNull();
    expect(store.pins.ids.value).toEqual([id]);
  });

  it('REQ-INS-024: Repair all keeps each pin on its new part', () => {
    const store = app();
    store.pins.toggle('R1');
    store.pins.toggle('R3');
    store.sim.damage.value = {
      R1: { kind: 'burned-out', at: 0 },
      R3: { kind: 'burned-out', at: 0 },
    };
    const ids = store.repairAll();
    expect(ids).toHaveLength(2);
    expect([...store.pins.ids.value].sort()).toEqual([...ids].sort());
  });

  it('REQ-INS-024: pins are not saved', () => {
    const s = memory();
    const store = app(s);
    store.circuits.flush();
    const file = () => ({ ...store.circuits.currentFile()!, savedAt: '' });
    const before = file();
    const stored = { ...s.data };
    store.pins.toggle('R1');
    store.pins.toggle('R2');
    store.circuits.flush();
    expect(file()).toEqual(before);
    expect(s.data).toEqual(stored);
    const again = createAppStore(s, { catalog: testCatalog, lessons: lessons() });
    expect(again.pins.ids.value).toEqual([]);
  });
});
