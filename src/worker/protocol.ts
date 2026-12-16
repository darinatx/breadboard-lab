/**
 * Main thread ⇄ simulation worker messages (Phase 2 design §9; REQ-SIM-014).
 * v2 (Phase 3 design §7.3) adds setPowered and setMeter; v3 (Phase 4 design §8) adds reset,
 * the damage setting and map, and the meter fuse. While powered the worker's clock also
 * posts snapshots on its own.
 */
import type { CircuitDocument, InputValue, PartId } from '../circuit/document.ts';
import type { MeterConfig } from '../sim/instruments/meter.ts';
import type { Damage, SimSnapshot } from '../sim/snapshot.ts';

export const PROTOCOL_VERSION = 3;

export type ToWorker =
  | { v: 3; type: 'load'; revision: number; doc: CircuitDocument }
  | { v: 3; type: 'setInput'; revision: number; partId: PartId; key: string; value: InputValue }
  | { v: 3; type: 'setPowered'; revision: number; on: boolean }
  | { v: 3; type: 'setMeter'; revision: number; meter: MeterConfig | null }
  | { v: 3; type: 'reset'; revision: number }
  | { v: 3; type: 'setDamageEnabled'; revision: number; on: boolean }
  | { v: 3; type: 'setDamage'; revision: number; damage: Record<PartId, Damage> }
  | { v: 3; type: 'replaceMeterFuse'; revision: number };

export type FromWorker =
  | { v: 3; type: 'snapshot'; snapshot: SimSnapshot }
  | { v: 3; type: 'error'; revision?: number; message: string };

/** The parts of a Worker the host uses; lets tests supply an in-process or crashing stand-in. */
export interface WorkerLike {
  postMessage(msg: ToWorker): void;
  terminate(): void;
  onmessage: ((msg: FromWorker) => void) | null;
  onerror: ((error: unknown) => void) | null;
}
