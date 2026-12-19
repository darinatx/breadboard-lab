import { describe, expect, it } from 'vitest';
import { circuit } from '../../circuit/builder.ts';
import { testCatalog } from '../../../tests/helpers/testCatalog.ts';
import { createEngine } from '../engine.ts';

const V = 9;
const R_BATTERY = 1.5;

const rc = (r: number, c: string) =>
  circuit()
    .part('B1', 'battery-9v', { '+': 'top+:1', '-': 'top-:1' })
    .part('R1', `resistor-${r}`, { '1': 'top+:5', '2': 'a10' })
    .part('C1', c, { '+': 'b10', '-': 'top-:10' })
    .build();

/** Final voltage and τ of the charging curve, leakage included (REQ-CMP-014). */
function theory(r: number, c: string) {
  const e = testCatalog.variant(c);
  if (!e.ok) throw new Error(c);
  const cap = Number(e.value.variant.params['capacitance']);
  const gLeak = Number(e.value.variant.params['gLeak'] ?? 0);
  const rs = R_BATTERY + r;
  const rl = gLeak > 0 ? 1 / gLeak : Infinity;
  const vf = Number.isFinite(rl) ? (V * rl) / (rs + rl) : V;
  const rth = Number.isFinite(rl) ? (rs * rl) / (rs + rl) : rs;
  return { vf, tau: rth * cap };
}

const capV = (s: ReturnType<ReturnType<typeof createEngine>['advance']>) =>
  Number(s.parts['C1']?.outputs['voltage'] ?? NaN);

/** Runs `t` seconds in 50 ms ticks (as the worker does) and returns the capacitor voltage. */
function runFor(e: ReturnType<typeof createEngine>, t: number): number {
  let s = e.solve();
  let left = t;
  while (left > 1e-12) {
    const dt = Math.min(0.05, left);
    s = e.advance(dt);
    left -= dt;
  }
  return capV(s);
}

describe('RC timing (Phase 7a design §5.3; GAC-2)', () => {
  it('REQ-SIM-021: 9 V → 10 kΩ → 100 µF reaches 63.2% at τ and over 99% at 5τ (± 5%)', () => {
    const { vf, tau } = theory(10000, 'cap-elec-100u');
    const e = createEngine(testCatalog);
    e.load(rc(10000, 'cap-elec-100u'), 1);
    const atTau = runFor(e, tau);
    expect(Math.abs(atTau / vf / 0.632 - 1)).toBeLessThan(0.05);
    expect(Math.abs(atTau / (vf * (1 - Math.exp(-1))) - 1)).toBeLessThan(0.01);
    const at5 = runFor(e, 4 * tau);
    expect(at5 / vf).toBeGreaterThan(0.99);
  });

  it('REQ-SIM-021, REQ-SIM-022: the charged capacitor discharges through 10 kΩ to 36.8% at τ', () => {
    const e = createEngine(testCatalog);
    e.load(rc(10000, 'cap-elec-100u'), 1);
    const v0 = runFor(e, 8);
    // Same part ids, battery gone, the resistor now across the capacitor: the charge stays.
    e.load(
      circuit()
        .part('R1', 'resistor-10000', { '1': 'a10', '2': 'a14' })
        .part('C1', 'cap-elec-100u', { '+': 'b10', '-': 'b14' })
        .build(),
      2,
    );
    expect(capV(e.solve())).toBeCloseTo(v0, 6);
    const rl = 1e6;
    const tau = ((10000 * rl) / (10000 + rl)) * 1e-4;
    const v = runFor(e, tau);
    expect(Math.abs(v / v0 / 0.368 - 1)).toBeLessThan(0.05);
    expect(Math.abs(v / (v0 * Math.exp(-1)) - 1)).toBeLessThan(0.01);
  });

  it.each([
    [1000, 'cap-elec-1u'],
    [1000, 'cap-elec-100u'],
    [100000, 'cap-elec-100u'],
    [1000000, 'cap-elec-1000u'],
  ] as const)(
    'REQ-SIM-021: %i Ω with %s follows the charging curve within 5% from 0.2τ to 3τ',
    (r, c) => {
      const { vf, tau } = theory(r, c);
      const e = createEngine(testCatalog);
      e.load(rc(r, c), 1);
      let t = 0;
      for (const k of [0.2, 1, 3]) {
        const v = runFor(e, k * tau - t);
        t = k * tau;
        const want = vf * (1 - Math.exp(-k));
        expect(Math.abs(v / want - 1), `${k}τ`).toBeLessThan(0.05);
      }
    },
  );
});

describe('RC + LED fade (Phase 7a design §5.3)', () => {
  it('REQ-SIM-021: an LED fed by a charged 1000 µF goes dark within 5% of a hand-stepped reference', async () => {
    const { createJunction } = await import('../../catalog/junction.ts');
    const { LIT_THRESHOLD } = await import('../../parts/led/model.ts');
    const doc = circuit()
      .part('B1', 'battery-9v', { '+': 'top+:1', '-': 'top-:1' })
      .wire('top+:15', 'a20')
      .part('S1', 'pushbutton-tactile', { '1a': 'b20', '1b': 'f20', '2a': 'b22', '2b': 'f22' })
      .part('R1', 'resistor-100', { '1': 'c22', '2': 'a30' })
      .part('C1', 'cap-elec-1000u', { '+': 'b30', '-': 'top-:30' })
      .part('R2', 'resistor-470', { '1': 'c30', '2': 'a34' })
      .part('D1', 'led-red', { anode: 'b34', cathode: 'b36' })
      .wire('c36', 'top-:36')
      .build();
    const e = createEngine(testCatalog);
    e.load(doc, 1);
    e.setInput('S1', 'pressed', true, 2);
    e.advance(1);
    e.setInput('S1', 'pressed', false, 3);
    const v0 = Number(e.solve().parts['C1']?.outputs['voltage']);
    let tEngine = 0;
    while (e.solve().parts['D1']?.outputs['lit'] === true && tEngine < 30) {
      e.advance(0.01);
      tEngine += 0.01;
    }

    // Hand-stepped: C·dV/dt = −(I_LED(V) + V·gLeak), the LED behind 470 Ω, RK4 at 100 µs.
    const led = createJunction({ vRef: 2.0, iRef: 0.02, n: 2, rs: 2 });
    const C = 1e-3;
    const gLeak = 1e-5;
    const iAt = (v: number) => {
      // Solve v = i·(470 + rs) + vj, i = I(vj), by bisection on vj.
      let lo = -1;
      let hi = Math.min(v, 4);
      for (let k = 0; k < 80; k++) {
        const vj = (lo + hi) / 2;
        if (led.current(vj) * (470 + led.rs) + vj > v) hi = vj;
        else lo = vj;
      }
      return led.current(lo);
    };
    const dv = (v: number) => -(iAt(v) + v * gLeak) / C;
    let v = v0;
    let t = 0;
    const dt = 1e-4;
    while (iAt(v) >= LIT_THRESHOLD && t < 30) {
      const k1 = dv(v);
      const k2 = dv(v + (dt / 2) * k1);
      const k3 = dv(v + (dt / 2) * k2);
      const k4 = dv(v + dt * k3);
      v += (dt / 6) * (k1 + 2 * k2 + 2 * k3 + k4);
      t += dt;
    }
    expect(t).toBeGreaterThan(1);
    expect(Math.abs(tEngine / t - 1)).toBeLessThan(0.05);
  });
});
