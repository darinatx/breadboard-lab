/**
 * Junction test rigs: forward voltage at a target current, and reverse current at −5 V,
 * solved through the real engine.
 */
import { circuit } from '../../src/circuit/builder.ts';
import { solveDoc } from './sim.ts';

/** Drives `defId` forward from a 9 V battery through `resistorDefId`; returns its current and forward voltage. */
export function forwardPoint(defId: string, resistorDefId: string): { i: number; vf: number } {
  const s = solveDoc(
    circuit()
      .part('B1', 'battery-9v', { '+': 'top+:1', '-': 'top-:1' })
      .part('R1', resistorDefId, { '1': 'top+:5', '2': 'a10' })
      .part('D1', defId, { anode: 'b10', cathode: 'top-:10' })
      .build(),
  );
  const d = s.parts['D1'];
  return {
    i: d?.current ?? NaN,
    vf: (d?.pinVoltages['anode'] ?? NaN) - (d?.pinVoltages['cathode'] ?? NaN),
  };
}

/** Forward voltage at exactly `iTarget` by interpolating Vf over the log of current. */
export function vfAt(defId: string, iTarget: number): number {
  const RS = [
    10, 12, 15, 18, 22, 27, 33, 39, 47, 56, 68, 82, 100, 120, 150, 180, 220, 270, 330, 390, 470,
    560, 680, 820, 1000, 1200, 1500, 1800, 2200, 2700, 3300, 3900, 4700, 5600, 6800, 8200, 10000,
  ];
  const pts = RS.map((r) => forwardPoint(defId, `resistor-${r}`)).sort((a, b) => a.i - b.i);
  for (let k = 1; k < pts.length; k++) {
    const lo = pts[k - 1];
    const hi = pts[k];
    if (lo && hi && lo.i <= iTarget && hi.i >= iTarget) {
      const t = (Math.log(iTarget) - Math.log(lo.i)) / (Math.log(hi.i) - Math.log(lo.i));
      return lo.vf + t * (hi.vf - lo.vf);
    }
  }
  return NaN;
}

/** Current with the part reversed across about 4.1 V, below an LED's 5 V breakdown. */
export function reverseCurrentAt4V(defId: string): number {
  // 9 V across a 4.7 kΩ + 3.9 kΩ divider gives ≈ 4.08 V at the mid node; cathode → mid, anode → 0 V.
  const s = solveDoc(
    circuit()
      .part('B1', 'battery-9v', { '+': 'top+:1', '-': 'top-:1' })
      .part('R1', 'resistor-4700', { '1': 'top+:5', '2': 'a10' })
      .part('R2', 'resistor-3900', { '1': 'b10', '2': 'top-:6' })
      .part('D1', defId, { anode: 'top-:12', cathode: 'c10' })
      .build(),
  );
  const d = s.parts['D1'];
  const vRev = (d?.pinVoltages['cathode'] ?? 0) - (d?.pinVoltages['anode'] ?? 0);
  if (vRev < 3.9) return NaN;
  return d?.current ?? NaN;
}

/** Current with the part reversed across about 5 V (returns NaN if the rig gives less than 4.5 V). */
export function reverseCurrentAt5V(defId: string): number {
  // 9 V across a 3.9 kΩ + 4.7 kΩ divider gives ≈ 4.9 V at the mid node; cathode → mid, anode → 0 V.
  const s = solveDoc(
    circuit()
      .part('B1', 'battery-9v', { '+': 'top+:1', '-': 'top-:1' })
      .part('R1', 'resistor-3900', { '1': 'top+:5', '2': 'a10' })
      .part('R2', 'resistor-4700', { '1': 'b10', '2': 'top-:6' })
      .part('D1', defId, { anode: 'top-:12', cathode: 'c10' })
      .build(),
  );
  const d = s.parts['D1'];
  const vRev = (d?.pinVoltages['cathode'] ?? 0) - (d?.pinVoltages['anode'] ?? 0);
  if (vRev < 4.5) return NaN;
  return d?.current ?? NaN;
}
