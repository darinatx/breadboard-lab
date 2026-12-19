import { describe, expect, it } from 'vitest';
import { circuit } from '../circuit/builder.ts';
import type { FailureEvent } from '../sim/snapshot.ts';
import { engineFor, run } from '../../tests/helpers/clock.ts';
import { failureText, suggestResistor } from './failureText.ts';

const STOCK = [10, 22, 47, 100, 180, 220, 330, 390, 470, 560, 1000];
const nine = () => circuit().part('B1', 'battery-9v', { '+': 'top+:1', '-': 'top-:1' });
const firstEvent = (doc: ReturnType<ReturnType<typeof nine>['build']>, seconds = 2) => {
  const ev = run(engineFor(doc), seconds, 0.01).events[0];
  if (!ev) throw new Error('no failure');
  return ev;
};
const within2 = (got: number, want: number) => expect(Math.abs(got / want - 1)).toBeLessThan(0.02);
/** The first number (with its unit) after `prefix` in the text. */
const numberAfter = (text: string, prefix: string): number => {
  const m = new RegExp(`${prefix}\\s*([0-9.]+)\\s*(m|µ)?`).exec(text);
  if (!m) throw new Error(`no number after "${prefix}" in: ${text}`);
  const scale = m[2] === 'm' ? 1e-3 : m[2] === 'µ' ? 1e-6 : 1;
  return Number(m[1]) * scale;
};

describe('"What happened?" card text', () => {
  it('REQ-FAIL-014: LED with no resistor — names it, gives peak vs rating, and works the fix through', () => {
    const ev = firstEvent(
      nine().part('D1', 'led-red', { anode: 'top+:10', cathode: 'top-:10' }).build(),
    );
    const t = failureText({ event: ev, label: 'D1', name: 'LED', forwardVoltage: 2, stock: STOCK });
    expect(t.headline).toBe('LED D1 burned out.');
    // Hand calculation: Vf ≈ 2.0 + 2·VT·ln(1.93 A / 20 mA) ≈ 2.24 V; I = (9 − 2.24) ÷ (1.5 + 2) Ω.
    const hand = (9 - 2.24) / 3.5;
    within2(numberAfter(t.numbers, 'About'), hand);
    expect(t.numbers).toMatch(
      /through LED D1 — 9[0-9] times its 20 mA limit — for [0-9.]+ [mµ]s\./,
    );
    expect(t.cause).toContain("battery's own 1.5 Ω");
    expect(t.cause).toMatch(/\(9 V − 2 V\) ÷ 3\.[0-9] Ω ≈ [12]\.[0-9] A/);
    expect(t.fix).toBe('Add a resistor in series: 470 Ω gives about 15 mA.'); // A label that already names the kind isn't repeated.
    expect(failureText({ event: ev, label: 'LED1', name: 'LED', stock: STOCK }).headline).toBe(
      'LED1 burned out.',
    );
  });

  it('REQ-FAIL-014: a too-small resistor is named with its arithmetic and a bigger one suggested', () => {
    const ev = firstEvent(
      nine()
        .part('R1', 'resistor-100', { '1': 'top+:5', '2': 'a10' })
        .part('D1', 'led-red', { anode: 'b10', cathode: 'b12' })
        .wire('c12', 'top-:10')
        .build(),
      20,
    );
    const t = failureText({ event: ev, label: 'D1', name: 'LED', forwardVoltage: 2, stock: STOCK });
    expect(t.cause).toMatch(/^The resistance in series, about 1[0-9]{2} Ω, was too small:/);
    expect(t.fix).toBe('Use 470 Ω or more: it gives about 15 mA.');
  });

  it('REQ-FAIL-014: battery short — 9 V ÷ 1.5 Ω ≈ 6 A', () => {
    const ev = firstEvent(nine().wire('top+:10', 'top-:10').build());
    const t = failureText({ event: ev, label: 'B1', name: 'Battery', stock: STOCK });
    expect(t.headline).toBe('Battery B1 overheated.');
    within2(numberAfter(t.numbers, 'About'), 6);
    expect(t.cause).toContain('9 V ÷ 1.5 Ω ≈ 6 A');
    expect(t.fix).toBe(
      'Remove the short: every path from + to − needs something that limits the current.',
    );
  });

  it('REQ-FAIL-014: 100 Ω across 9 V — P = V²/R ≈ 0.79 W, about 3 times its rating', () => {
    const ev = firstEvent(
      nine().part('R1', 'resistor-100', { '1': 'top+:10', '2': 'top-:10' }).build(),
      5,
    );
    const t = failureText({ event: ev, label: 'R1', name: 'Resistor', stock: STOCK });
    expect(t.headline).toBe('Resistor R1 burned out.');
    // Hand calculation: V = 9 × 100 / 101.5 = 8.867 V; P = V²/100 = 0.786 W.
    within2(numberAfter(t.numbers, 'about'), 0.786);
    expect(t.numbers).toMatch(/3\.[01] times its 250 mW rating/);
    expect(t.cause).toMatch(/P = V² ÷ R = \(8\.9 V\)² ÷ 100 Ω ≈ 790 mW/);
    expect(t.fix).toBe('Use a bigger resistance, or a resistor rated for more power.');
  });

  it('REQ-FAIL-005, REQ-FAIL-014: reverse breakdown says it was backwards and to flip it', () => {
    const ev = firstEvent(
      nine().part('D1', 'led-red', { anode: 'top-:10', cathode: 'top+:10' }).build(),
    );
    const t = failureText({
      event: ev,
      label: 'D1',
      name: 'LED',
      forwardVoltage: 2,
      reverseRating: 5,
      stock: STOCK,
    });
    expect(t.cause).toBe(
      'It was connected backwards across 9 V, more than its 5 V reverse limit, so it broke down and conducted.',
    );
    expect(t.fix).toBe('Turn it around (Flip), and add a resistor in series.');
  });

  it('REQ-FAIL-010, REQ-FAIL-011, REQ-FAIL-016: fuse, meter fuse and would-have wording', () => {
    const base: FailureEvent = {
      partId: 'F1',
      kind: 'blown',
      cause: 'overcurrent',
      at: 0.0024,
      wouldHave: false,
      quantity: 'current',
      peak: 3.6,
      rating: 0.25,
      overloadSeconds: 0.0024,
      partVoltage: 3.6,
      source: { emf: 9, rInternal: 1.5 },
    };
    const fuse = failureText({ event: base, label: 'F1', name: 'Fuse', stock: STOCK });
    expect(fuse.headline).toBe('Fuse F1 blew.');
    expect(fuse.numbers).toBe(
      'About 3.6 A flowed through Fuse F1 — 14 times its 250 mA limit — for 2.4 ms.',
    );
    expect(fuse.cause).toBe('The fuse did its job: it opened before anything else was damaged.');
    expect(fuse.fix).toBe('Find the short or overload, then replace the fuse.');
    const meter = failureText({
      event: { ...base, partId: '__meter', peak: 5.6, rating: 0.4 },
      label: '',
      name: 'Multimeter',
      stock: STOCK,
    });
    expect(meter.headline).toBe("The meter's fuse blew.");
    expect(meter.cause).toMatch(/In amps mode the meter is almost a wire/);
    expect(meter.fix).toMatch(/put the meter in series/);
    const off = failureText({
      event: { ...base, wouldHave: true },
      label: 'F1',
      name: 'Fuse',
      stock: STOCK,
    });
    expect(off.headline).toBe(
      'Fuse F1 would have blown. Permanent damage is off, so it keeps working.',
    );
  });

  it('REQ-FAIL-014: the suggested resistor is the smallest stocked value giving at most 15 mA', () => {
    expect(suggestResistor(9, 2, 1.5, STOCK)).toBe(470); // 7 V ÷ 15 mA = 467 Ω
    expect(suggestResistor(3, 2, 0.3, STOCK)).toBe(100); // 1 V ÷ 15 mA = 67 Ω
    expect(suggestResistor(9, 2, 1.5, [10, 22])).toBe(22);
  });

  it('REQ-FAIL-021: an electrolytic in backwards — names the reversed voltage and the fix', () => {
    const ev = firstEvent(
      nine().part('C1', 'cap-elec-100u', { '+': 'top-:10', '-': 'top+:10' }).build(),
    );
    const t = failureText({ event: ev, label: 'C1', name: 'Electrolytic capacitor', stock: STOCK });
    expect(t.headline).toBe('Electrolytic capacitor C1 burst.');
    expect(t.numbers).toMatch(
      /^It had about 9 V across it the wrong way round — 9 times its 1 V reverse limit — for /,
    );
    expect(t.cause).toBe(
      'C1 was in backwards: its − leg was 9.0 V above its + leg. Electrolytics only take a voltage one way round.',
    );
    expect(t.fix).toBe('Turn it so the striped leg goes to −.');
  });

  it('REQ-FAIL-022: an electrolytic over its voltage — gives the numbers and the fix', () => {
    const doc = circuit()
      .part('B1', 'battery-9v', { '+': 'a1', '-': 'top-:1' })
      .part('B2', 'battery-9v', { '+': 'top+:3', '-': 'c1' })
      .part('C1', 'cap-elec-100u', { '+': 'top+:10', '-': 'top-:10' })
      .build();
    const ev = firstEvent(doc, 10);
    const t = failureText({ event: ev, label: 'C1', name: 'Electrolytic capacitor', stock: STOCK });
    within2(numberAfter(t.numbers, 'It had about'), 18);
    expect(t.numbers).toContain('its 16 V rating');
    expect(t.cause).toMatch(
      /^It had about 1[78](\.\d)? V across it, more than the 16 V printed on it\.$/,
    );
    expect(t.fix).toMatch(/^Use a can rated above 1[78](\.\d)? V, or lower the supply\.$/);
  });

  it('REQ-FAIL-021: "would have" wording for a vented can when damage is off', () => {
    const ev: FailureEvent = {
      partId: 'C1',
      kind: 'vented',
      cause: 'reverse-polarity',
      at: 0.01,
      wouldHave: true,
      quantity: 'voltage',
      peak: 9,
      rating: 1,
      overloadSeconds: 0.01,
      partVoltage: -9,
    };
    const t = failureText({ event: ev, label: 'C1', name: 'Electrolytic capacitor', stock: STOCK });
    expect(t.headline).toBe(
      'Electrolytic capacitor C1 would have burst. Permanent damage is off, so it keeps working.',
    );
  });
});
