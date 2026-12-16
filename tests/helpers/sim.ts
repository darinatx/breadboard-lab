/** Test helpers: solve a document with the test catalog. */
import type { CircuitDocument, InputValue, PartId } from '../../src/circuit/document.ts';
import { GMIN } from '../../src/sim/analysis/solve.ts';
import { createEngine, type EngineOptions } from '../../src/sim/engine.ts';
import { buildNetlist } from '../../src/sim/netlist/build.ts';
import type { SimSnapshot } from '../../src/sim/snapshot.ts';
import { testCatalog } from './testCatalog.ts';

export function solveDoc(
  doc: CircuitDocument,
  inputs: ReadonlyArray<readonly [PartId, string, InputValue]> = [],
  options: EngineOptions = {},
): SimSnapshot {
  const engine = createEngine(testCatalog, options);
  engine.load(doc, 1);
  for (const [id, key, value] of inputs) engine.setInput(id, key, value, 1);
  return engine.solve();
}

/**
 * Independent KCL check from a snapshot: groups every included part's pin currents by
 * netlist node and returns the largest |Σ| (gmin leak included) at non-reference nodes,
 * plus each part's own |Σ pin currents|, and the
 * REQ-SIM-008 tolerance for this circuit.
 */
export function kcl(doc: CircuitDocument, s: SimSnapshot): { residual: number; tol: number } {
  const net = buildNetlist(doc, testCatalog);
  const sums = new Map<number, number>();
  let biggest = 0;
  for (const d of net.devices) {
    const reading = s.parts[d.partId];
    if (!reading) continue;
    d.def.pins.forEach((pin, i) => {
      const node = d.terminals[i] as number;
      const current = reading.pinCurrents[pin.id] ?? 0;
      biggest = Math.max(biggest, Math.abs(current));
      sums.set(node, (sums.get(node) ?? 0) + current);
    });
  }
  let residual = 0;
  for (const [node, sum] of sums) {
    const v = s.nodeVoltages[node] ?? 0;
    // Reference nodes (exactly 0 V) also collect every node's gmin leak; their balance
    // follows from the others plus each part's own balance, checked below.
    if (v === 0) continue;
    residual = Math.max(residual, Math.abs(sum + GMIN * v));
  }
  for (const d of net.devices) {
    const reading = s.parts[d.partId];
    if (!reading) continue;
    const own = Object.values(reading.pinCurrents).reduce((a, b) => a + b, 0);
    residual = Math.max(residual, Math.abs(own));
  }
  return { residual, tol: Math.max(1e-9, 1e-6 * biggest) };
}
