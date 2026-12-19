import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { companion } from '../catalog/capacitance.ts';
import { circuit } from '../circuit/builder.ts';
import type { CircuitDocument } from '../circuit/document.ts';
import { kcl } from '../../tests/helpers/sim.ts';
import { testCatalog } from '../../tests/helpers/testCatalog.ts';
import { createEngine } from './engine.ts';
import type { ScopeConfig } from './instruments/scope.ts';
import { REFERENCE_CIRCUITS } from './reference/circuits.ts';

const battery = () => circuit().part('B1', 'battery-9v', { '+': 'top+:1', '-': 'top-:1' });

/** 9 V → button → 1 kΩ → 1 µF: pressing the button is a step input. */
const buttonRc = battery()
  .wire('top+:15', 'a20')
  .part('S1', 'pushbutton-tactile', { '1a': 'b20', '1b': 'f20', '2a': 'b22', '2b': 'f22' })
  .part('R1', 'resistor-1000', { '1': 'c22', '2': 'a30' })
  .part('C1', 'cap-elec-1u', { '+': 'b30', '-': 'top-:30' })
  .build();

const rc = battery()
  .part('R1', 'resistor-10000', { '1': 'top+:5', '2': 'a10' })
  .part('C1', 'cap-elec-100u', { '+': 'b10', '-': 'top-:10' })
  .build();

const capV = (e: ReturnType<typeof createEngine>) =>
  Number(e.solve().parts['C1']?.outputs['voltage'] ?? NaN);

describe('stepped path (Phase 7a design §5.3; ADR-016)', () => {
  it('REQ-SIM-019: trapezoidal alone rings on a too-big step; a backward-Euler start does not', () => {
    // An RC step response with h = 10τ, integrated by the companion model directly.
    const p = { c: 1e-6, esr: 1e-3, gLeak: 0 };
    const r = 100;
    const h = 10 * r * p.c;
    const run = (startBe: number) => {
      const st = new Float64Array(2);
      const vs: number[] = [];
      for (let k = 0; k < 6; k++) {
        const { g, vEq } = companion(p, { method: k < startBe ? 'be' : 'trap', h }, st);
        // 1 V through r into the branch: node voltage v = (1/r + g·vEq) / (1/r + g).
        const v = (1 / r + g * vEq) / (1 / r + g);
        const i = g * (v - vEq);
        st[0] = v - i * p.esr;
        st[1] = i;
        vs.push(st[0]);
      }
      return vs;
    };
    expect(Math.max(...run(0))).toBeGreaterThan(1.05);
    expect(Math.max(...run(2))).toBeLessThan(1.01);
  });

  it('REQ-SIM-019: pressing a button into an RC never overshoots the final value by 1%', () => {
    const e = createEngine(testCatalog);
    e.load(buttonRc, 1);
    e.advance(0.01);
    e.setInput('S1', 'pressed', true, 2);
    let peak = 0;
    for (let k = 0; k < 200; k++)
      peak = Math.max(peak, Number(e.advance(5e-5).parts['C1']?.outputs['voltage']));
    expect(peak).toBeLessThan(9 * 1.01);
    expect(peak).toBeGreaterThan(8.9);
  });

  it('REQ-SIM-019: circuits without a capacitor give the same snapshots as a fresh DC solve', () => {
    for (const c of REFERENCE_CIRCUITS) {
      const e = createEngine(testCatalog);
      e.load(c.doc, 1);
      for (const [id, key, value] of c.inputs ?? []) e.setInput(id, key, value, 1);
      const s = e.advance(0.05);
      expect(s.step).toBe(0);
      const fresh = createEngine(testCatalog);
      fresh.load(c.doc, 1);
      for (const [id, key, value] of c.inputs ?? []) fresh.setInput(id, key, value, 1);
      // Only the battery's drain over 50 ms separates them.
      const want = fresh.solve().nodeVoltages;
      s.nodeVoltages.forEach((v, i) =>
        expect(Math.abs(v - (want[i] as number))).toBeLessThan(1e-4 * Math.max(1, Math.abs(v))),
      );
    }
  });

  it('REQ-SIM-019, REQ-SIM-008: KCL holds at every snapshot of generated RC ladders', () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            r: fc.constantFrom('resistor-100', 'resistor-1000', 'resistor-10000'),
            c: fc.constantFrom('cap-elec-10u', 'cap-elec-100u', 'cap-ceramic-105'),
          }),
          { minLength: 1, maxLength: 5 },
        ),
        (stages) => {
          let b = battery().wire('top+:4', 'a5');
          stages.forEach((st, k) => {
            const row = 5 + k * 4;
            b = b.part(`R${k + 1}`, st.r, { '1': `b${row}`, '2': `a${row + 4}` });
            const pins = st.c.startsWith('cap-elec')
              ? { '+': `c${row + 4}`, '-': `top-:${row + 4}` }
              : { '1': `c${row + 4}`, '2': `top-:${row + 4}` };
            b = b.part(`C${k + 1}`, st.c, pins);
          });
          const doc: CircuitDocument = b.build();
          const e = createEngine(testCatalog);
          e.load(doc, 1);
          for (let k = 0; k < 5; k++) {
            const s = e.advance(0.003);
            const { residual, tol } = kcl(doc, s);
            expect(residual).toBeLessThan(Math.max(tol, 1e-7));
          }
        },
      ),
      { numRuns: 25 },
    );
  });

  it('REQ-SIM-019: the same document and steps give identical results', () => {
    const go = () => {
      const e = createEngine(testCatalog);
      e.load(buttonRc, 1);
      e.advance(0.002);
      e.setInput('S1', 'pressed', true, 2);
      return [0.001, 0.0037, 0.05].map((dt) => e.advance(dt));
    };
    expect(go()).toEqual(go());
  });

  it('REQ-SIM-020: sim time moves in whole steps, carrying the rest to the next call', () => {
    const e = createEngine(testCatalog);
    e.load(rc, 1);
    const s1 = e.advance(0.00025);
    expect(s1.step).toBe(1e-4);
    expect(s1.simTime).toBeCloseTo(0.0002, 12);
    expect(e.advance(0.00005).simTime).toBeCloseTo(0.0003, 12);
    expect(e.advance(0.01).simTime).toBeCloseTo(0.0103, 12);
  });
});

describe('stiff capacitors (REQ-SIM-020)', () => {
  it('REQ-SIM-020: 1 nF across the 9 V battery settles to 9 V within two steps and never rings', () => {
    const e = createEngine(testCatalog);
    e.load(battery().part('C1', 'cap-ceramic-102', { '1': 'top+:5', '2': 'top-:5' }).build(), 1);
    const first = e.advance(2e-4);
    expect(first.step).toBe(1e-4);
    const vs: number[] = [];
    for (let k = 0; k < 20; k++) vs.push(Number(e.advance(1e-4).parts['C1']?.outputs['voltage']));
    for (const v of vs) expect(Math.abs(v - 9)).toBeLessThan(1e-3);
  });
});

describe('charge as part state (REQ-SIM-022)', () => {
  it('REQ-SIM-022: charge holds across Stop and Run, and Reset empties it', () => {
    const e = createEngine(testCatalog);
    e.load(rc, 1);
    e.advance(2);
    const v = capV(e);
    expect(v).toBeGreaterThan(7);
    e.setPowered(false, 2);
    expect(capV(e)).toBeCloseTo(v, 6);
    e.advance(5);
    expect(capV(e)).toBeCloseTo(v, 6);
    e.setPowered(true, 3);
    expect(capV(e)).toBeCloseTo(v, 6);
    e.reset();
    expect(capV(e)).toBe(0);
  });

  it('REQ-SIM-022: moving a charged capacitor keeps its charge, and so does undoing the move', () => {
    const e = createEngine(testCatalog);
    e.load(rc, 1);
    e.advance(2);
    const v = capV(e);
    const moved = battery()
      .part('R1', 'resistor-10000', { '1': 'top+:5', '2': 'a10' })
      .part('C1', 'cap-elec-100u', { '+': 'd40', '-': 'd42' })
      .build();
    e.load(moved, 2);
    expect(capV(e)).toBeCloseTo(v, 6);
    e.load(rc, 3);
    expect(capV(e)).toBeCloseTo(v, 3);
  });

  it('REQ-SIM-022: deleting or replacing the capacitor clears its charge', () => {
    const e = createEngine(testCatalog);
    e.load(rc, 1);
    e.advance(2);
    e.load(battery().part('R1', 'resistor-10000', { '1': 'top+:5', '2': 'a10' }).build(), 2);
    e.load(rc, 3);
    expect(capV(e)).toBe(0);
    e.advance(2);
    e.setDamage({ C1: { kind: 'vented', at: 1 } });
    e.setDamage({});
    expect(capV(e)).toBe(0);
  });

  it('REQ-SIM-022: the battery taken out while running, the capacitor keeps its voltage', () => {
    const e = createEngine(testCatalog);
    e.load(rc, 1);
    e.advance(5);
    const v = capV(e);
    const noBattery = circuit()
      .part('R1', 'resistor-10000', { '1': 'top+:5', '2': 'a10' })
      .part('C1', 'cap-elec-100u', { '+': 'b10', '-': 'top-:10' })
      .build();
    e.load(noBattery, 2);
    e.advance(1);
    // Only its own 1 MΩ leakage: τ = 100 s.
    expect(capV(e) / v).toBeGreaterThan(0.98);
    expect(capV(e) / v).toBeLessThan(1);
  });
});

describe('surges (REQ-FAIL-023)', () => {
  it('REQ-FAIL-023: 1000 µF straight across the 9 V battery damages nothing', () => {
    const e = createEngine(testCatalog);
    e.load(battery().part('C1', 'cap-elec-1000u', { '+': 'top+:5', '-': 'top-:5' }).build(), 1);
    const first = e.advance(0.0001);
    expect(Math.abs(first.parts['B1']?.current ?? 0)).toBeGreaterThan(3);
    let events = 0;
    for (let k = 0; k < 40; k++) events += e.advance(0.05).events?.length ?? 0;
    expect(events).toBe(0);
    expect(e.solve().parts['B1']?.damage).toBeUndefined();
    expect(Number(e.solve().parts['C1']?.outputs['voltage'])).toBeGreaterThan(8.9);
  });

  it('REQ-FAIL-023: a charged 1000 µF shorted by a wire is not damaged', () => {
    const e = createEngine(testCatalog);
    const doc = battery().part('C1', 'cap-elec-1000u', { '+': 'top+:5', '-': 'top-:5' }).build();
    e.load(doc, 1);
    e.advance(0.5);
    e.load(
      circuit().part('C1', 'cap-elec-1000u', { '+': 'a10', '-': 'a12' }).wire('b10', 'b12').build(),
      2,
    );
    let events = 0;
    for (let k = 0; k < 20; k++) events += e.advance(0.05).events?.length ?? 0;
    expect(events).toBe(0);
    expect(Math.abs(capV(e))).toBeLessThan(0.01);
  });
});

describe('oscilloscope in the engine (ADR-017)', () => {
  const scopeCfg = (over: Partial<ScopeConfig> = {}): ScopeConfig => ({
    channels: [
      { probe: 'c30', on: true },
      { probe: null, on: true },
    ],
    ground: null,
    timePerDiv: 0.05,
    trigger: { mode: 'off', source: 0, edge: 'rise', level: 1 },
    armed: 0,
    ...over,
  });

  /** 9 V → button → 1 kΩ → 100 µF (τ ≈ 0.1 s); the capacitor's + is in strip 30. */
  const charger = battery()
    .wire('top+:15', 'a20')
    .part('S1', 'pushbutton-tactile', { '1a': 'b20', '1b': 'f20', '2a': 'b22', '2b': 'f22' })
    .part('R1', 'resistor-1000', { '1': 'c22', '2': 'a30' })
    .part('C1', 'cap-elec-100u', { '+': 'b30', '-': 'top-:30' })
    .build();

  it('REQ-INS-021, REQ-INS-022: Single at 1 V rising holds the whole charging curve from the trigger', () => {
    const e = createEngine(testCatalog);
    e.load(charger, 1);
    e.setScope(scopeCfg({ trigger: { mode: 'single', source: 0, edge: 'rise', level: 1 } }));
    for (let k = 0; k < 4; k++) expect(e.advance(0.05).scope?.trigger).toBe('waiting');
    e.setInput('S1', 'pressed', true, 2);
    let f = e.advance(0.05).scope;
    expect(f?.trigger).toBe('triggered');
    for (let k = 0; k < 12; k++) f = e.advance(0.05).scope;
    expect(f?.trigger).toBe('held');
    const ch = f?.channels[0];
    if (!ch || !f) throw new Error('frame');
    // The edge is one division in: before it about 0 V, then the curve rising to about 9 V·(1 − e^−4.5).
    expect(ch.max[40]).toBeLessThan(1);
    expect(ch.min[60]).toBeGreaterThan(1);
    expect(ch.readouts.max).toBeGreaterThan(8.8);
    // Every column after the edge is filled and the curve never falls.
    let last = -Infinity;
    for (let i = 55; i < 500; i++) {
      expect(Number.isNaN(ch.max[i] as number)).toBe(false);
      expect(ch.max[i] as number).toBeGreaterThanOrEqual(last - 1e-6);
      last = ch.max[i] as number;
    }
    // Held: more running doesn't change it.
    expect(e.advance(0.5).scope?.t0).toBe(f.t0);
  });

  it('REQ-INS-023: a switch toggled every 5 ms of sim time reads 100 Hz and a 10.00 ms period', () => {
    const doc = battery()
      .part('SW1', 'slide-switch-spdt', { a: 'a40', common: 'a41', b: 'a42' })
      .wire('top+:35', 'b41')
      .part('R1', 'resistor-1000', { '1': 'b40', '2': 'top-:40' })
      .build();
    const e = createEngine(testCatalog);
    e.load(doc, 1);
    e.setScope(
      scopeCfg({
        channels: [
          { probe: 'c40', on: true },
          { probe: null, on: false },
        ],
        timePerDiv: 0.005,
      }),
    );
    let pos: 'a' | 'b' = 'a';
    let s = e.advance(0.005);
    for (let k = 0; k < 40; k++) {
      pos = pos === 'a' ? 'b' : 'a';
      e.setInput('SW1', 'position', pos, 2);
      s = e.advance(0.005);
    }
    const r = s.scope?.channels[0]?.readouts;
    expect(Math.abs((r?.freq ?? 0) / 100 - 1)).toBeLessThan(0.01);
    expect((r?.period ?? 0).toFixed(5)).toBe('0.01000');
    expect(s.scope?.channels[1]).toBeNull();
  });

  it('REQ-INS-021: with the ground clip placed, channels read against it; an empty strip reads 0 V', () => {
    const e = createEngine(testCatalog);
    e.load(charger, 1);
    e.setInput('S1', 'pressed', true, 2);
    e.setScope(
      scopeCfg({
        channels: [
          { probe: 'c22', on: true },
          { probe: 'j60', on: true },
        ],
        ground: 'c30',
      }),
    );
    const f = e.advance(1).scope;
    // c22 is above the resistor, c30 the capacitor: the resistor's own small drop after 10 τ.
    expect(f?.groundPlaced).toBe(true);
    expect(Math.abs(f?.channels[0]?.readouts.avg ?? 9)).toBeLessThan(0.5);
    e.setScope(
      scopeCfg({
        channels: [
          { probe: 'j60', on: true },
          { probe: null, on: true },
        ],
      }),
    );
    const g = e.advance(0.1).scope;
    expect(g?.channels[0]?.readouts.max).toBe(0);
    expect(g?.groundPlaced).toBe(false);
  });
});
