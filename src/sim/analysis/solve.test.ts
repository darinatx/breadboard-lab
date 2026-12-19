import { describe, expect, it } from 'vitest';
import { circuit } from '../../circuit/builder.ts';
import { solveDoc } from '../../../tests/helpers/sim.ts';
import { REFERENCE_CIRCUITS } from '../reference/circuits.ts';
import { createSystem, solveDense } from '../mna/dense.ts';
import { createEngine } from '../engine.ts';
import { createAssembler } from './solve.ts';
import type { Topology } from './topology.ts';
import type { Netlist } from '../netlist/build.ts';
import type { StampContext } from '../../catalog/define.ts';
import { testCatalog } from '../../../tests/helpers/testCatalog.ts';

const finite = (s: ReturnType<typeof solveDoc>) =>
  s.nodeVoltages.every(Number.isFinite) &&
  Object.values(s.parts).every(
    (p) =>
      Number.isFinite(p.current) &&
      Number.isFinite(p.power) &&
      Object.values(p.pinVoltages).every(Number.isFinite) &&
      Object.values(p.pinCurrents).every(Number.isFinite),
  );

describe('solver', () => {
  it('REQ-SIM-006: dense LU solves a small system and reports singular ones as null', () => {
    const s = createSystem(2);
    s.a.set([2, 1, 1, 3]);
    s.b.set([3, 5]);
    const x = solveDense(s);
    expect(x?.[0]).toBeCloseTo(0.8, 12);
    expect(x?.[1]).toBeCloseTo(1.4, 12);
    const singular = createSystem(2);
    singular.a.set([1, 1, 1, 1]);
    expect(solveDense(singular)).toBeNull();
  });

  it.each(REFERENCE_CIRCUITS.filter((c) => /R1$|R6|R7/.test(c.id)).map((c) => [c.id, c] as const))(
    'REQ-SIM-006: with Newton–Raphson forced to fail, %s runs the fallback chain and reports it',
    (_id, c) => {
      const s = solveDoc(c.doc, c.inputs, { maxIterations: 1 });
      const codes = s.diagnostics.map((d) => d.code);
      expect(['ok', 'not-converged']).toContain(s.status);
      if (s.status === 'ok')
        expect(codes.some((x) => x === 'gmin-stepping' || x === 'source-stepping')).toBe(true);
      else expect(codes).toContain('not-converged');
      expect(finite(s)).toBe(true);
    },
  );

  it('REQ-SIM-007: floating parts, self-shorted parts and unpowered islands solve with finite values', () => {
    const s = solveDoc(
      circuit()
        .part('B1', 'battery-9v', { '+': 'top+:1', '-': 'top-:1' })
        .part('R1', 'resistor-470', { '1': 'top+:5', '2': 'top-:5' })
        .part('F1', 'resistor-1000', { '1': 'a30', '2': 'a31' })
        .part('S1', 'resistor-1000', { '1': 'a40', '2': 'b40' })
        .part('D9', 'led-blue', { anode: 'a50', cathode: 'a51' })
        .part('R9', 'resistor-1000', { '1': 'b51', '2': 'b50' })
        .build(),
    );
    expect(s.status).toBe('ok');
    expect(finite(s)).toBe(true);
    for (const id of ['F1', 'S1', 'D9', 'R9'])
      expect(Math.abs(s.parts[id]?.current ?? 1)).toBeLessThan(1e-9);
  });

  /**
   * A 10 µF capacitor charging through 1 kΩ (τ = 10 ms, so h = 50 µs), feeding an LED behind
   * 470 Ω: the LED switches on partway, so the Jacobian changes regime during the run.
   */
  const ledCharge = circuit()
    .part('B1', 'battery-9v', { '+': 'top+:1', '-': 'top-:1' })
    .part('R1', 'resistor-1000', { '1': 'top+:10', '2': 'a10' })
    .part('C1', 'cap-elec-10u', { '+': 'b10', '-': 'top-:10' })
    .part('R2', 'resistor-470', { '1': 'c10', '2': 'a14' })
    .part('D1', 'led-red', { anode: 'b14', cathode: 'b16' })
    .wire('c16', 'top-:16')
    .build();

  it('REQ-SIM-024: chord Newton steps give the same answers as plain Newton through an LED switching on', () => {
    const fast = createEngine(testCatalog);
    const plain = createEngine(testCatalog, { chord: false });
    for (const e of [fast, plain]) e.load(ledCharge, 1);
    let lit = 0;
    for (let k = 0; k < 40; k++) {
      const a = fast.advance(0.001);
      const b = plain.advance(0.001);
      expect(a.step).toBe(5e-5);
      expect(a.status).toBe('ok');
      for (let i = 0; i < a.nodeVoltages.length; i++)
        expect(Math.abs((a.nodeVoltages[i] ?? 0) - (b.nodeVoltages[i] ?? 0))).toBeLessThan(1e-5);
      expect(a.parts['D1']?.outputs['lit']).toBe(b.parts['D1']?.outputs['lit']);
      if (a.parts['D1']?.outputs['lit'] === true) lit++;
    }
    // The LED really did switch on partway through.
    expect(lit).toBeGreaterThan(5);
    expect(lit).toBeLessThan(40);
    expect(fast.solverStats.factors).toBeLessThan(plain.solverStats.factors / 10);
  });

  it('REQ-SIM-024: in steady state a step takes one iteration and no new factorization', () => {
    const e = createEngine(testCatalog);
    e.load(ledCharge, 1);
    e.advance(0.2); // 20 τ: settled
    const before = { ...e.solverStats };
    e.advance(0.01); // 200 steps of 50 µs
    const steps = e.solverStats.steps - before.steps;
    expect(steps).toBe(200);
    expect(e.solverStats.factors - before.factors).toBe(0);
    expect((e.solverStats.iterations - before.iterations) / steps).toBeLessThan(1.05);
  });

  it('REQ-SIM-024: a pressed button changes the circuit and the next step factors afresh', () => {
    const e = createEngine(testCatalog);
    const withCap = circuit()
      .part('B1', 'battery-9v', { '+': 'top+:1', '-': 'top-:1' })
      .wire('top+:15', 'a20')
      .part('S1', 'pushbutton-tactile', { '1a': 'b20', '1b': 'f20', '2a': 'b22', '2b': 'f22' })
      .part('R1', 'resistor-1000', { '1': 'c22', '2': 'a30' })
      .part('C1', 'cap-elec-10u', { '+': 'b30', '-': 'top-:30' })
      .part('R2', 'resistor-470', { '1': 'c30', '2': 'a34' })
      .part('D1', 'led-red', { anode: 'b34', cathode: 'b36' })
      .wire('c36', 'top-:36')
      .build();
    e.load(withCap, 2);
    e.advance(0.01);
    const before = e.solverStats.factors;
    e.setInput('S1', 'pressed', true, 3);
    e.advance(0.0001);
    expect(e.solverStats.factors).toBeGreaterThan(before);
    // Charging with the LED coming on: far fewer factorizations than steps.
    const mid = { ...e.solverStats };
    e.advance(0.05);
    expect(e.solverStats.factors - mid.factors).toBeLessThan(
      (e.solverStats.steps - mid.steps) / 20,
    );
    expect(e.solve().parts['D1']?.outputs['lit']).toBe(true);
  });

  it('REQ-SIM-024: the kept stamping clears and computes residuals over entries stamped later too', () => {
    // A device that joins nodes 0 and 1 only once switched on, and leaks each to ground.
    let on = false;
    const device = {
      nonlinear: false,
      stamp(ctx: StampContext) {
        ctx.conductance(0, 2, 1);
        ctx.conductance(1, 2, 2);
        if (on) ctx.conductance(0, 1, 5);
        ctx.current(2, 0, 1);
      },
      reading: () => ({ pinCurrents: [0, 0, 0], current: 0, power: 0, outputs: {} }),
    };
    const net = {
      pinNodeCount: 3,
      nodeCount: 3,
      nodeHoles: [[], [], []],
      devices: [{ partId: 'X', terminals: [0, 1, 2], device }],
      excluded: [],
      diagnostics: [],
    } as unknown as Netlist;
    const topo = {
      unknownOf: Int32Array.from([0, 1, -1]),
      unknowns: 2,
      ties: [],
    } as unknown as Topology;
    const sys = createSystem(2);
    const asm = createAssembler(sys, net, topo, [{}], [undefined], { method: 'dc', h: 0 });
    const x = Float64Array.from([0.3, -0.2]);
    const dense = () => {
      const r = new Float64Array(2);
      for (let i = 0; i < 2; i++) {
        r[i] = sys.b[i] as number;
        for (let j = 0; j < 2; j++)
          r[i] = (r[i] as number) - (sys.a[i * 2 + j] as number) * (x[j] as number);
      }
      return r;
    };
    const got = new Float64Array(2);
    for (const state of [false, true, false]) {
      on = state;
      asm.assemble(x, 0, 1);
      // Off again: the 5 S entries are cleared, not left over.
      expect(sys.a[1]).toBeCloseTo(state ? -5 : 0, 12);
      asm.residual(x, got);
      const want = dense();
      for (let i = 0; i < 2; i++) expect(got[i]).toBeCloseTo(want[i] ?? NaN, 12);
    }
  });
});
