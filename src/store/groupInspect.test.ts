import { signal } from '@preact/signals';
import { describe, expect, it } from 'vitest';
import { circuit } from '../circuit/builder.ts';
import { endRef, type SelectionSet } from '../circuit/selection.ts';
import type { PartId } from '../circuit/document.ts';
import type { Damage, SimSnapshot } from '../sim/snapshot.ts';
import { solveDoc } from '../../tests/helpers/sim.ts';
import { testCatalog } from '../../tests/helpers/testCatalog.ts';
import { createEditor } from './editor.ts';
import { createGroupInspect } from './groupInspect.ts';

/** 9 V → R1 470 Ω → LED1, R2 in parallel with the LED's resistor, and two wires. */
function setup() {
  const doc = circuit()
    .part('B1', 'battery-9v', { '+': 'top+:1', '-': 'top-:1' })
    .part('R1', 'resistor-470', { '1': 'top+:5', '2': 'a10' })
    .part('LED1', 'led-red', { anode: 'b10', cathode: 'top-:12' })
    .part('R2', 'resistor-470', { '1': 'top+:20', '2': 'top-:22' })
    .wire('c30', 'c35')
    .wire('d40', 'd45')
    .build();
  const editor = createEditor(testCatalog, doc);
  const sim = {
    running: signal(false),
    snapshot: signal<SimSnapshot | null>(null),
    damage: signal<Readonly<Record<PartId, Damage>>>({}),
  };
  let t = 0;
  const g = createGroupInspect({ editor, catalog: testCatalog, sim, now: () => t });
  const run = () => {
    sim.snapshot.value = solveDoc(editor.doc.peek());
    sim.running.value = true;
  };
  return { editor, sim, g, run, tick: (ms: number) => (t += ms), doc };
}

const five: SelectionSet = {
  parts: new Set(['B1', 'R1', 'LED1', 'R2']),
  wires: new Set(['W1']),
  ends: new Set([endRef('W2', 'from')]),
};

describe('group inspector state', () => {
  it('REQ-INS-012: a view only while a group is selected', () => {
    const { editor, g } = setup();
    expect(g.view.value).toBeNull();
    editor.selectSet(five);
    expect(g.view.value?.heading).toBe('4 parts, 1 wire, 1 wire end selected');
    editor.select({ kind: 'part', id: 'R1' });
    expect(g.view.value).toBeNull();
  });

  it('REQ-INS-014: sorted by load while running; board order while stopped, the choice kept', () => {
    const { editor, g, run, sim } = setup();
    editor.selectSet(five);
    g.setOrder('load');
    expect(g.rowIds.value).toEqual(['B1', 'LED1', 'R1', 'R2']);
    run();
    // The LED at 75% of 20 mA leads R2, straight across 9 V at 69% of 250 mW.
    expect(g.rowIds.value[0]).toBe('LED1');
    expect(g.rowIds.value).toHaveLength(4);
    sim.running.value = false;
    expect(g.rowIds.value).toEqual(['B1', 'LED1', 'R1', 'R2']);
    expect(g.order.value).toBe('load');
  });

  it('REQ-INS-014: the order stays while the selection changes', () => {
    const { editor, g } = setup();
    editor.selectSet(five);
    g.setOrder('load');
    editor.selectSet({ ...five, parts: new Set(['R1', 'R2']) });
    expect(g.order.value).toBe('load');
  });

  it('REQ-INS-014: rows hold still for a second while sorted by load', () => {
    const { editor, g, run, sim, tick } = setup();
    editor.selectSet(five);
    g.setOrder('load');
    run();
    const before = [...g.rowIds.value];
    // Overload R2 in a new snapshot: the order waits for the hold to pass.
    const hot = (s: SimSnapshot): SimSnapshot => ({
      ...s,
      parts: { ...s.parts, R2: { ...s.parts['R2']!, power: 1 } },
    });
    tick(500);
    sim.snapshot.value = hot(sim.snapshot.peek()!);
    expect(g.rowIds.value).toEqual(before);
    tick(500);
    sim.snapshot.value = hot(sim.snapshot.peek()!);
    expect(g.rowIds.value[0]).toBe('R2');
  });

  it('REQ-INS-015: open a part, then go back to exactly the same set', () => {
    const { editor, g } = setup();
    editor.selectSet(five);
    g.openItem({ kind: 'part', id: 'LED1' });
    expect(editor.selection.value).toEqual({ kind: 'part', id: 'LED1' });
    expect(editor.group.value).toBeNull();
    expect(g.returnTo.value?.parts.size).toBe(4);
    g.back();
    expect(g.returnTo.value).toBeNull();
    const set = editor.group.value!;
    expect([...set.parts].sort()).toEqual(['B1', 'LED1', 'R1', 'R2']);
    expect([...set.wires]).toEqual(['W1']);
    expect([...set.ends]).toEqual([endRef('W2', 'from')]);
  });

  it('REQ-INS-015: selecting anything else, or nothing, drops the way back', () => {
    const { editor, g } = setup();
    editor.selectSet(five);
    g.openItem({ kind: 'part', id: 'LED1' });
    editor.select({ kind: 'part', id: 'R1' });
    expect(g.returnTo.value).toBeNull();
    editor.selectSet(five);
    g.openItem({ kind: 'wire', id: 'W1' });
    expect(g.returnTo.value).not.toBeNull();
    editor.select(null);
    expect(g.returnTo.value).toBeNull();
  });

  it('REQ-INS-015: deleting the opened part drops the way back', () => {
    const { editor, g } = setup();
    editor.selectSet(five);
    g.openItem({ kind: 'part', id: 'LED1' });
    editor.deleteSelected();
    // Deleting clears the selection, so the way back is gone too.
    expect(g.returnTo.value).toBeNull();
    g.back();
    expect(editor.group.value).toBeNull();
  });
});
