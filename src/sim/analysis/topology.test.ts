import { describe, expect, it } from 'vitest';
import { circuit } from '../../circuit/builder.ts';
import { solveDoc } from '../../../tests/helpers/sim.ts';

const ledCircuit = () =>
  circuit()
    .part('B1', 'battery-9v', { '+': 'top+:1', '-': 'top-:1' })
    .part('R1', 'resistor-470', { '1': 'top+:5', '2': 'a10' })
    .part('D1', 'led-red', { anode: 'b10', cathode: 'b12' })
    .wire('c12', 'top-:10');

describe('topology', () => {
  it('REQ-SIM-003: battery − reads 0 V and + its terminal voltage', () => {
    const s = solveDoc(ledCircuit().build());
    const b = s.parts['B1'];
    expect(b?.pinVoltages['-']).toBe(0);
    expect(b?.pinVoltages['+']).toBeCloseTo(b?.outputs['terminalVoltage'] as number, 12);
  });

  it('REQ-SIM-003: two separate battery circuits each read relative to their own −', () => {
    const s = solveDoc(
      circuit()
        .part('B1', 'battery-9v', { '+': 'a5', '-': 'a6' })
        .part('R1', 'resistor-1000', { '1': 'b5', '2': 'b6' })
        .part('B2', 'battery-aa2', { '+': 'a40', '-': 'a41' })
        .part('R2', 'resistor-1000', { '1': 'b40', '2': 'b41' })
        .build(),
    );
    expect(s.parts['B2']?.pinVoltages['-']).toBe(0);
    expect(s.parts['B2']?.pinVoltages['+']).toBeCloseTo((3 * 1000) / 1000.3, 4);
    expect(s.parts['B1']?.pinVoltages['+']).toBeCloseTo((9 * 1000) / 1001.5, 4);
  });

  it('REQ-SIM-003: no power source → no-circuit, every node 0 V', () => {
    const s = solveDoc(
      circuit()
        .part('R1', 'resistor-470', { '1': 'a5', '2': 'a10' })
        .part('D1', 'led-red', { anode: 'b10', cathode: 'b12' })
        .build(),
    );
    expect(s.status).toBe('no-circuit');
    expect(s.nodeVoltages.every((v) => v === 0)).toBe(true);
    expect(s.diagnostics).toContainEqual({ code: 'no-power-source' });
  });

  it('REQ-SIM-004: every part in a closed LED loop is complete', () => {
    const s = solveDoc(ledCircuit().build());
    expect(['B1', 'R1', 'D1'].map((id) => s.parts[id]?.complete)).toEqual([true, true, true]);
  });

  it('REQ-SIM-004: a resistor with one end in an empty strip is not complete; others stay complete', () => {
    const s = solveDoc(
      ledCircuit().part('R9', 'resistor-1000', { '1': 'top+:20', '2': 'a30' }).build(),
    );
    expect(s.parts['R9']?.complete).toBe(false);
    expect(s.parts['D1']?.complete).toBe(true);
  });

  it('REQ-SIM-004: with no battery no part is complete', () => {
    const s = solveDoc(
      circuit()
        .part('R1', 'resistor-470', { '1': 'a5', '2': 'a10' })
        .part('R2', 'resistor-470', { '1': 'b10', '2': 'b5' })
        .build(),
    );
    expect(Object.values(s.parts).some((p) => p.complete)).toBe(false);
  });

  it('REQ-SIM-004: a part with both legs in one strip is not complete (design open question 1)', () => {
    const s = solveDoc(
      ledCircuit().part('R9', 'resistor-1000', { '1': 'd10', '2': 'e10' }).build(),
    );
    expect(s.parts['R9']?.complete).toBe(false);
  });

  it('REQ-SIM-004: an open pushbutton breaks the loop; pressing completes it', () => {
    const doc = circuit()
      .part('B1', 'battery-9v', { '+': 'top+:1', '-': 'top-:1' })
      .wire('top+:15', 'a20')
      .part('S1', 'pushbutton-tactile', { '1a': 'b20', '1b': 'f20', '2a': 'b22', '2b': 'f22' })
      .part('R1', 'resistor-470', { '1': 'c22', '2': 'top-:22' })
      .build();
    expect(solveDoc(doc).parts['R1']?.complete).toBe(false);
    expect(solveDoc(doc, [['S1', 'pressed', true]]).parts['R1']?.complete).toBe(true);
  });
});
