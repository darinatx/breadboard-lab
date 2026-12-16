/**
 * Reference circuits R1–R12 with hand-calculated expectations (REQ-SIM-005).
 * Shared by the reference tests and `npm run sim:demo`. Pure.
 */
import { circuit } from '../../circuit/builder.ts';
import type { CircuitDocument, InputValue, PartId } from '../../circuit/document.ts';
import type { SimSnapshot } from '../snapshot.ts';

export interface Check {
  label: string;
  /** 'rel': within `tol` fraction of expected. 'abs-max': |measured| < expected. */
  kind: 'rel' | 'abs-max';
  expected: number;
  unit: string;
  measure(s: SimSnapshot): number;
}

export interface ReferenceCase {
  id: string;
  title: string;
  doc: CircuitDocument;
  inputs?: ReadonlyArray<readonly [PartId, string, InputValue]>;
  checks: Check[];
}

export const REFERENCE_TOLERANCE = 0.02;

const current = (id: PartId) => (s: SimSnapshot) => s.parts[id]?.current ?? NaN;
const pinV = (id: PartId, pin: string) => (s: SimSnapshot) => s.parts[id]?.pinVoltages[pin] ?? NaN;

/** 9 V battery on the top rails, + at top+:1, − at top-:1. */
const withBattery9 = () => circuit().part('B1', 'battery-9v', { '+': 'top+:1', '-': 'top-:1' });

const r1 = withBattery9()
  .part('R1', 'resistor-470', { '1': 'top+:5', '2': 'a10' })
  .part('D1', 'led-red', { anode: 'b10', cathode: 'b12' })
  .wire('c12', 'top-:10')
  .build();

const r9 = withBattery9()
  .wire('top+:15', 'a20')
  .part('S1', 'pushbutton-tactile', { '1a': 'b20', '1b': 'f20', '2a': 'b22', '2b': 'f22' })
  .part('R1', 'resistor-470', { '1': 'c22', '2': 'a30' })
  .part('D1', 'led-red', { anode: 'b30', cathode: 'b32' })
  .wire('c32', 'top-:30')
  .build();

const r10 = withBattery9()
  .part('S1', 'slide-switch-spdt', { a: 'a40', common: 'a41', b: 'a42' })
  .wire('top+:35', 'b41')
  .part('R1', 'resistor-1000', { '1': 'b40', '2': 'top-:38' })
  .part('R2', 'resistor-2200', { '1': 'b42', '2': 'top-:42' })
  .build();

export const REFERENCE_CIRCUITS: readonly ReferenceCase[] = [
  {
    id: 'R1',
    title: '9 V → 470 Ω → red LED',
    doc: r1,
    checks: [
      {
        label: 'LED current',
        kind: 'rel',
        expected: (9 - 2.0) / 471.5,
        unit: 'A',
        measure: current('D1'),
      },
    ],
  },
  {
    id: 'R2',
    title: '9 V across a 10 kΩ + 10 kΩ divider',
    doc: withBattery9()
      .part('R1', 'resistor-10000', { '1': 'top+:5', '2': 'a10' })
      .part('R2', 'resistor-10000', { '1': 'b10', '2': 'top-:8' })
      .build(),
    checks: [
      {
        label: 'V mid',
        kind: 'rel',
        expected: (9 * 10000) / 20001.5,
        unit: 'V',
        measure: pinV('R1', '2'),
      },
    ],
  },
  {
    id: 'R3',
    title: '9 V → 1 kΩ → (2.2 kΩ ∥ 4.7 kΩ)',
    doc: withBattery9()
      .part('R1', 'resistor-1000', { '1': 'top+:5', '2': 'a10' })
      .part('R2', 'resistor-2200', { '1': 'b10', '2': 'top-:8' })
      .part('R3', 'resistor-4700', { '1': 'c10', '2': 'top-:9' })
      .build(),
    checks: [
      {
        label: 'Current',
        kind: 'rel',
        expected: 9 / (1001.5 + (2200 * 4700) / 6900),
        unit: 'A',
        measure: current('R1'),
      },
      {
        label: 'V across pair',
        kind: 'rel',
        expected: (9 * ((2200 * 4700) / 6900)) / (1001.5 + (2200 * 4700) / 6900),
        unit: 'V',
        measure: pinV('R1', '2'),
      },
    ],
  },
  {
    id: 'R4',
    title: 'Wire directly across a 9 V battery',
    doc: withBattery9().wire('top+:3', 'top-:3').build(),
    checks: [
      { label: 'Short current', kind: 'rel', expected: 6, unit: 'A', measure: current('B1') },
    ],
  },
  {
    id: 'R5',
    title: 'Two 9 V batteries in series → 1 kΩ',
    doc: circuit()
      .part('B1', 'battery-9v', { '+': 'a5', '-': 'top-:1' })
      .part('B2', 'battery-9v', { '+': 'a8', '-': 'b5' })
      .part('R1', 'resistor-1000', { '1': 'b8', '2': 'top-:20' })
      .build(),
    checks: [
      { label: 'Current', kind: 'rel', expected: 18 / 1003, unit: 'A', measure: current('R1') },
    ],
  },
  {
    id: 'R6',
    title: '9 V → 1 kΩ → diode (forward)',
    doc: withBattery9()
      .part('R1', 'resistor-1000', { '1': 'top+:5', '2': 'a10' })
      .part('D1', 'diode-1n4001', { anode: 'b10', cathode: 'b12' })
      .wire('c12', 'top-:10')
      .build(),
    checks: [
      {
        label: 'Diode current',
        kind: 'rel',
        expected: (9 - 0.7) / 1001.5,
        unit: 'A',
        measure: current('D1'),
      },
    ],
  },
  {
    id: 'R7',
    title: 'AA ×4 → 330 Ω → green LED',
    doc: circuit()
      .part('B1', 'battery-aa4', { '+': 'top+:1', '-': 'top-:1' })
      .part('R1', 'resistor-330', { '1': 'top+:5', '2': 'a10' })
      .part('D1', 'led-green', { anode: 'b10', cathode: 'b12' })
      .wire('c12', 'top-:10')
      .build(),
    checks: [
      {
        label: 'LED current',
        kind: 'rel',
        expected: (6 - 2.2) / 330.6,
        unit: 'A',
        measure: current('D1'),
      },
    ],
  },
  {
    id: 'R8',
    title: '9 V → 470 Ω → red LED reversed (5 V breakdown)',
    doc: withBattery9()
      .part('R1', 'resistor-470', { '1': 'top+:5', '2': 'a10' })
      .part('D1', 'led-red', { anode: 'b12', cathode: 'b10' })
      .wire('c12', 'top-:10')
      .build(),
    checks: [
      {
        label: 'Reverse current',
        kind: 'rel',
        // Breakdown voltage at this current: 5 + 2·VT·ln(I / 1 mA) + 2 Ω·I ≈ 5.125 V (hand iteration).
        expected: (9 - 5.1253) / 471.5,
        unit: 'A',
        measure: (s) => -(s.parts['D1']?.current ?? NaN),
      },
    ],
  },
  {
    id: 'R9 released',
    title: '9 V → pushbutton (released) → 470 Ω → red LED',
    doc: r9,
    checks: [
      {
        label: '|LED current|',
        kind: 'abs-max',
        expected: 1e-6,
        unit: 'A',
        measure: current('D1'),
      },
    ],
  },
  {
    id: 'R9 pressed',
    title: '9 V → pushbutton (pressed) → 470 Ω → red LED',
    doc: r9,
    inputs: [['S1', 'pressed', true]],
    checks: [
      {
        label: 'LED current',
        kind: 'rel',
        expected: (9 - 2.0) / 471.5,
        unit: 'A',
        measure: current('D1'),
      },
    ],
  },
  {
    id: 'R10 a',
    title: '9 V → slide switch at a → 1 kΩ',
    doc: r10,
    checks: [
      { label: 'Current', kind: 'rel', expected: 9 / 1001.55, unit: 'A', measure: current('B1') },
    ],
  },
  {
    id: 'R10 b',
    title: '9 V → slide switch at b → 2.2 kΩ',
    doc: r10,
    inputs: [['S1', 'position', 'b']],
    checks: [
      { label: 'Current', kind: 'rel', expected: 9 / 2201.55, unit: 'A', measure: current('B1') },
    ],
  },
  {
    id: 'R11',
    title: '9 V → 1 kΩ into an empty strip',
    doc: withBattery9().part('R1', 'resistor-1000', { '1': 'top+:5', '2': 'a10' }).build(),
    checks: [
      { label: '|Current|', kind: 'abs-max', expected: 1e-9, unit: 'A', measure: current('R1') },
    ],
  },
  {
    id: 'R12',
    title: '9 V and AA ×2 in parallel',
    doc: withBattery9().part('B2', 'battery-aa2', { '+': 'top+:3', '-': 'top-:3' }).build(),
    checks: [
      {
        label: 'Circulating current',
        kind: 'rel',
        expected: 6 / 1.8,
        unit: 'A',
        measure: current('B1'),
      },
    ],
  },
];

export interface CheckResult {
  caseId: string;
  label: string;
  expected: number;
  actual: number;
  unit: string;
  /** Percentage difference for 'rel' checks; null for bound checks. */
  diffPercent: number | null;
  pass: boolean;
  kind: Check['kind'];
}

export function evaluate(c: ReferenceCase, s: SimSnapshot): CheckResult[] {
  return c.checks.map((ch) => {
    const actual = ch.measure(s);
    if (ch.kind === 'abs-max') {
      return {
        caseId: c.id,
        label: ch.label,
        expected: ch.expected,
        actual,
        unit: ch.unit,
        diffPercent: null,
        pass: Number.isFinite(actual) && Math.abs(actual) < ch.expected,
        kind: ch.kind,
      };
    }
    const diff = (actual - ch.expected) / ch.expected;
    return {
      caseId: c.id,
      label: ch.label,
      expected: ch.expected,
      actual,
      unit: ch.unit,
      diffPercent: diff * 100,
      pass: Number.isFinite(actual) && Math.abs(diff) <= REFERENCE_TOLERANCE,
      kind: ch.kind,
    };
  });
}
