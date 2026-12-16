/** Lesson test helpers: run a document through the real engine; build lesson contexts. */
import { createBoard } from '../../src/board/board.ts';
import type { CircuitDocument, InputValue, PartId } from '../../src/circuit/document.ts';
import type { EvalContext, Inputs } from '../../src/lessons/evaluate.ts';
import type { MeterConfig } from '../../src/sim/instruments/meter.ts';
import { createEngine } from '../../src/sim/engine.ts';
import type { SimSnapshot } from '../../src/sim/snapshot.ts';
import { testCatalog } from './testCatalog.ts';

export function simulate(
  doc: CircuitDocument,
  opts: { meter?: MeterConfig; inputs?: Inputs; seconds?: number } = {},
): SimSnapshot {
  const e = createEngine(testCatalog);
  e.load(doc, 1);
  if (opts.meter) e.setMeter(opts.meter, 1);
  for (const [id, keys] of Object.entries(opts.inputs ?? {}))
    for (const [k, v] of Object.entries(keys)) e.setInput(id, k, v, 1);
  return opts.seconds ? e.advance(opts.seconds) : e.solve();
}

export function context(
  doc: CircuitDocument,
  snap: SimSnapshot,
  inputs: Inputs = {},
): Omit<EvalContext, 'binding'> {
  return { doc, board: createBoard(doc.board), catalog: testCatalog, snap, inputs };
}

export const inputsOf = (...xs: [PartId, string, InputValue][]): Inputs => {
  const out: Record<string, Record<string, InputValue>> = {};
  for (const [id, k, v] of xs) out[id] = { ...out[id], [k]: v };
  return out;
};
