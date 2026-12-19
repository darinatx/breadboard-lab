import { describe, expect, it } from 'vitest';
import { testCatalog } from '../../tests/helpers/testCatalog.ts';
import { REFERENCE_CIRCUITS } from '../sim/reference/circuits.ts';
import { circuit } from '../circuit/builder.ts';
import { holePoint } from '../circuit/geometry.ts';
import { createEngine } from '../sim/engine.ts';
import type { Timers } from '../worker/clock.ts';
import { createInlineWorker, createSimHost } from '../worker/host.ts';
import { createAppStore, DAMAGE_ENABLED_KEY, type KeyValueStorage } from './appStore.ts';

const flush = () => new Promise((r) => setTimeout(r, 0));
const doc = (id: string) => {
  const c = REFERENCE_CIRCUITS.find((x) => x.id === id);
  if (!c) throw new Error(id);
  return c.doc;
};

describe('simulation bridge', () => {
  it('REQ-INS-001: stopped by default; Run lights the LED; Stop turns it off', async () => {
    const store = createAppStore(null, { catalog: testCatalog });
    store.editor.resetDocument(doc('R1'));
    await flush();
    expect(store.sim.running.value).toBe(false);
    expect(store.sim.snapshot.value?.parts['D1']?.outputs['lit']).toBeUndefined();
    store.sim.setRunning(true);
    await flush();
    expect(store.sim.snapshot.value?.parts['D1']?.outputs['lit']).toBe(true);
    store.sim.setRunning(false);
    await flush();
    expect(store.sim.snapshot.value?.status).toBe('no-circuit');
  });

  it('REQ-INS-001: edits while running re-solve; drags do not until dropped', async () => {
    const store = createAppStore(null, { catalog: testCatalog });
    store.editor.resetDocument(doc('R1'));
    store.sim.setRunning(true);
    await flush();
    const rev = store.sim.snapshot.value?.revision ?? 0;
    store.editor.beginDrag({ kind: 'part', partId: 'R1' }, { x: 5, y: 14 });
    store.editor.updateDrag({ x: 8, y: 14 });
    await flush();
    expect(store.sim.snapshot.value?.revision).toBe(rev);
    store.editor.select({ kind: 'part', id: 'D1' });
    store.editor.cancelDrag();
    store.editor.deleteSelected();
    await flush();
    expect(store.sim.snapshot.value?.revision).toBeGreaterThan(rev);
    expect(store.sim.snapshot.value?.parts['D1']).toBeUndefined();
  });

  it('REQ-INS-004: pressing the R9 button lights the LED and is not an undoable edit', async () => {
    const store = createAppStore(null, { catalog: testCatalog });
    store.editor.resetDocument(doc('R9 released'));
    store.sim.setRunning(true);
    await flush();
    store.sim.setInput('S1', 'pressed', true);
    await flush();
    expect(store.sim.snapshot.value?.parts['D1']?.outputs['lit']).toBe(true);
    expect(store.editor.undoable.value).toBe(false);
    store.sim.setInput('S1', 'pressed', false);
    await flush();
    expect(store.sim.snapshot.value?.parts['D1']?.outputs['lit']).toBe(false);
  });

  it('REQ-INS-002: Reset stops and returns switches and buttons to default, document unchanged', async () => {
    const store = createAppStore(null, { catalog: testCatalog });
    store.editor.resetDocument(doc('R10 a'));
    const before = store.editor.doc.value;
    store.sim.setRunning(true);
    store.sim.setInput('S1', 'position', 'b');
    await flush();
    store.sim.reset();
    await flush();
    expect(store.sim.running.value).toBe(false);
    expect(store.sim.inputOf('S1', 'position')).toBe('a');
    expect(store.editor.doc.value).toBe(before);
    store.sim.setRunning(true);
    await flush();
    expect(
      Math.abs((store.sim.snapshot.value?.parts['B1']?.current ?? 0) / (9 / 1001.55) - 1),
    ).toBeLessThan(0.02);
  });

  it('REQ-SIM-022, REQ-INS-002: Reset powers off before the engine resets, so no clock tick moves the reset engine on', async () => {
    // Found in T16: with the reset sent first, a tick between it and the power-off charged a
    // capacitor for one more 5 ms chunk after Reset (about 0.045 V on the 10 kΩ + 100 µF).
    const base = createSimHost(() => createInlineWorker(createEngine(testCatalog)));
    const calls: string[] = [];
    const host = {
      ...base,
      setPowered(on: boolean) {
        calls.push(`power ${on}`);
        return base.setPowered(on);
      },
      setPaused(on: boolean) {
        calls.push(`paused ${on}`);
        return base.setPaused(on);
      },
      reset() {
        calls.push('reset');
        return base.reset();
      },
    };
    const store = createAppStore(null, { catalog: testCatalog, host });
    store.editor.resetDocument(doc('R10 a'));
    store.sim.setRunning(true);
    store.sim.pause();
    store.sim.setInput('S1', 'position', 'b');
    await flush();
    calls.length = 0;
    store.sim.reset();
    expect([...calls].sort()).toEqual(['paused false', 'power false', 'reset']);
    expect(calls.at(-1)).toBe('reset');
    await flush();
    expect(store.sim.inputOf('S1', 'position')).toBe('a');
  });

  it('REQ-INS-007: the meter config reaches the worker and the reading comes back', async () => {
    const store = createAppStore(null, { catalog: testCatalog });
    store.editor.resetDocument(doc('R2'));
    store.sim.setRunning(true);
    store.editor.setMeterMode('V');
    store.editor.setProbe('red', 'c10');
    store.editor.setProbe('black', 'top-:20');
    await flush();
    expect(Math.abs((store.sim.snapshot.value?.meter?.value ?? 0) / 4.5 - 1)).toBeLessThan(0.02);
  });

  it('REQ-INT-016: hover highlight follows wires', () => {
    const store = createAppStore(null, { catalog: testCatalog });
    store.editor.toggleWireMode();
    store.editor.wireTap({ x: 10, y: 12 });
    store.editor.wireTap({ x: 20, y: 12 });
    store.setHover('a10');
    expect(store.highlightedHoles.value).toHaveLength(10);
  });
});

describe('simulation bridge, failures (Phase 4)', () => {
  const noResistor = () =>
    circuit()
      .part('B1', 'battery-9v', { '+': 'top+:1', '-': 'top-:1' })
      .part('D1', 'led-red', { anode: 'top+:10', cathode: 'top-:10' })
      .build();

  /** A store whose in-process worker runs a clock on fake time. */
  function clocked(storage: KeyValueStorage | null = null) {
    let t = 0;
    let fn: (() => void) | null = null;
    const timers: Timers = {
      now: () => t,
      setInterval: (f) => ((fn = f), 1),
      clearInterval: () => (fn = null),
    };
    const host = createSimHost(() => createInlineWorker(createEngine(testCatalog), timers));
    const store = createAppStore(storage, { catalog: testCatalog, host });
    const runFor = async (ms: number) => {
      for (let k = 0; k < ms / 50; k++) {
        t += 50;
        fn?.();
      }
      await flush();
    };
    return { store, runFor };
  }

  it('REQ-FAIL-014, REQ-SIM-018: a failure queues a card with the part label and shows damage', async () => {
    const { store, runFor } = clocked();
    store.editor.resetDocument(noResistor());
    store.sim.setRunning(true);
    await flush();
    await runFor(200);
    expect(store.sim.damage.value['D1']?.kind).toBe('burned-out');
    expect(store.sim.failures.value.map((f) => [f.event.partId, f.label])).toEqual([['D1', 'D1']]);
    expect(store.sim.simTime.value).toBeGreaterThan(0.1);
    store.sim.dismissFailure();
    expect(store.sim.failures.value).toEqual([]);
  });

  it('REQ-FAIL-015: Replace is one undoable edit; Undo brings the damaged part back', async () => {
    const { store, runFor } = clocked();
    store.editor.resetDocument(noResistor());
    store.sim.setRunning(true);
    await flush();
    await runFor(100);
    const newId = store.replacePart('D1');
    expect(newId).not.toBeNull();
    expect(store.sim.failures.value).toEqual([]);
    expect(store.editor.doc.value.parts['D1']).toBeUndefined();
    expect(store.editor.doc.value.parts[newId ?? '']?.label).toBe('D1');
    expect(store.editor.selection.value).toEqual({ kind: 'part', id: newId });
    store.editor.undo();
    await flush();
    expect(store.editor.doc.value.parts['D1']).toBeDefined();
    expect(store.sim.snapshot.value?.parts['D1']?.damage?.kind).toBe('burned-out');
  });

  it('REQ-FAIL-015: Replace while running stops the simulation, so the new part is not powered', async () => {
    const { store, runFor } = clocked();
    store.editor.resetDocument(noResistor());
    store.sim.setRunning(true);
    await flush();
    await runFor(100);
    const newId = store.replacePart('D1') ?? '';
    await flush();
    expect(store.sim.running.value).toBe(false);
    await runFor(500);
    expect(store.sim.damage.value[newId]).toBeUndefined();
    expect(store.sim.failures.value).toEqual([]);
  });

  it('REQ-SBX-003: Repair all replaces every damaged part in one undoable edit and stops the run', async () => {
    const { store, runFor } = clocked();
    store.editor.resetDocument(
      circuit()
        .part('B1', 'battery-9v', { '+': 'top+:1', '-': 'top-:1' })
        .part('D1', 'led-red', { anode: 'top+:10', cathode: 'top-:10' })
        .part('D2', 'led-green', { anode: 'top+:14', cathode: 'top-:14' })
        .build(),
    );
    store.sim.setRunning(true);
    await flush();
    await runFor(200);
    expect([...store.damagedParts.value].sort()).toEqual(['D1', 'D2']);
    const ids = store.repairAll();
    await flush();
    expect(ids).toHaveLength(2);
    expect(store.sim.running.value).toBe(false);
    expect(store.damagedParts.value).toEqual([]);
    expect(store.sim.failures.value).toEqual([]);
    const parts = store.editor.doc.value.parts;
    expect(ids.map((id) => parts[id]?.label).sort()).toEqual(['D1', 'D2']);
    expect(ids.map((id) => parts[id]?.pinHoles.anode).sort()).toEqual(['top+:10', 'top+:14']);
    store.editor.undo();
    await flush();
    expect([...store.damagedParts.value].sort()).toEqual(['D1', 'D2']);
    store.editor.redo();
    await flush();
    expect(store.damagedParts.value).toEqual([]);
    expect(store.repairAll()).toEqual([]);
  });

  it('REQ-FAIL-015: after a damaged part is deleted, a new part never reuses its id', async () => {
    const { store, runFor } = clocked();
    store.editor.resetDocument(
      circuit()
        .part('B1', 'battery-9v', { '+': 'top+:1', '-': 'top-:1' })
        .part('p1', 'led-red', { anode: 'top+:10', cathode: 'top-:10' })
        .build(),
    );
    store.sim.setRunning(true);
    await flush();
    await runFor(100);
    store.editor.select({ kind: 'part', id: 'p1' });
    store.editor.deleteSelected();
    store.editor.startPlacing('resistor-470');
    store.editor.placeAt(holePoint('a30') ?? { x: 0, y: 0 });
    store.editor.placeAt(holePoint('a34') ?? { x: 0, y: 0 });
    const ids = Object.keys(store.editor.doc.value.parts);
    expect(ids).toHaveLength(2);
    expect(ids).not.toContain('p1');
    await flush();
    const fresh = ids.find((id) => id !== 'B1') ?? '';
    expect(store.sim.snapshot.value?.parts[fresh]?.damage).toBeUndefined();
  });

  it('REQ-FAIL-003: Reset stops, cools and keeps damage', async () => {
    const { store, runFor } = clocked();
    store.editor.resetDocument(noResistor());
    store.sim.setRunning(true);
    await flush();
    await runFor(300);
    store.sim.reset();
    await flush();
    expect(store.sim.running.value).toBe(false);
    expect(store.sim.simTime.value).toBe(0);
    expect(store.sim.damage.value['D1']?.kind).toBe('burned-out');
  });

  it('REQ-FAIL-016: the damage setting is persisted and reaches the engine', async () => {
    const saved = new Map<string, string>();
    const storage = {
      getItem: (k: string) => saved.get(k) ?? null,
      setItem: saved.set.bind(saved),
    };
    const { store, runFor } = clocked(storage);
    expect(store.sim.damageEnabled.value).toBe(true);
    store.setDamageEnabled(false);
    expect(saved.get(DAMAGE_ENABLED_KEY)).toBe('0');
    store.editor.resetDocument(noResistor());
    store.sim.setRunning(true);
    await flush();
    await runFor(200);
    expect(store.sim.damage.value).toEqual({});
    expect(store.sim.failures.value[0]?.event.wouldHave).toBe(true);
    expect(store.sim.snapshot.value?.parts['D1']?.outputs['lit']).toBe(true);
    expect(clocked(storage).store.sim.damageEnabled.value).toBe(false);
  });

  it('REQ-FAIL-015: a different document clears damage and cards', async () => {
    const { store, runFor } = clocked();
    store.editor.resetDocument(noResistor());
    store.sim.setRunning(true);
    await flush();
    await runFor(100);
    store.editor.resetDocument(noResistor());
    await flush();
    expect(store.sim.damage.value).toEqual({});
    expect(store.sim.failures.value).toEqual([]);
    expect(store.sim.snapshot.value?.parts['D1']?.damage).toBeUndefined();
  });

  it('REQ-FAIL-011: a blown meter fuse is shown and can be replaced', async () => {
    const { store, runFor } = clocked();
    store.editor.resetDocument(noResistor());
    store.editor.setMeterMode('A');
    store.editor.setProbe('red', 'top+:20');
    store.editor.setProbe('black', 'top-:20');
    store.sim.setRunning(true);
    await flush();
    await runFor(100);
    expect(store.sim.snapshot.value?.meter?.state).toBe('fuse');
    store.sim.replaceMeterFuse();
    await flush();
    expect(store.sim.snapshot.value?.meter?.state).not.toBe('fuse');
  });

  it('REQ-INS-019: Pause keeps the LED lit and time still; Step advances it; Stop ends the pause', async () => {
    const store = createAppStore(null, { catalog: testCatalog });
    store.editor.resetDocument(doc('R1'));
    store.sim.setRunning(true);
    await flush();
    store.sim.pause();
    await flush();
    expect(store.sim.paused.value).toBe(true);
    expect(store.sim.snapshot.value?.parts['D1']?.outputs['lit']).toBe(true);
    const t = store.sim.simTime.value;
    store.sim.setStepSize(0.1);
    store.sim.step();
    await flush();
    expect(store.sim.simTime.value).toBeCloseTo(t + 0.1, 9);
    store.sim.setRunning(false);
    expect(store.sim.paused.value).toBe(false);
    // Not running: Pause and Step do nothing.
    store.sim.pause();
    store.sim.step();
    expect(store.sim.paused.value).toBe(false);
  });

  it('REQ-INS-020: speed is clamped to 0.01×–10× and kept across Stop and Run', async () => {
    const store = createAppStore(null, { catalog: testCatalog });
    store.sim.setSpeed(50);
    expect(store.sim.speed.value).toBe(10);
    store.sim.setSpeed(0.1);
    store.sim.setRunning(true);
    store.sim.setRunning(false);
    expect(store.sim.speed.value).toBe(0.1);
  });
});
