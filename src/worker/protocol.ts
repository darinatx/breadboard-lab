/**
 * Main thread ⇄ simulation worker messages (Phase 2 design §9; REQ-SIM-014).
 * v2 (Phase 3 design §7.3) adds setPowered and setMeter; v3 (Phase 4 design §8) adds reset,
 * the damage setting and map, and the meter fuse. v4 (Phase 7a design §3.3) adds Pause, Step,
 * speed and the oscilloscope. While powered and not paused the worker's clock also posts
 * snapshots on its own.
 */
import type { CircuitDocument, InputValue, PartId } from '../circuit/document.ts';
import type { MeterConfig } from '../sim/instruments/meter.ts';
import type { ScopeConfig } from '../sim/instruments/scope.ts';
import type { Damage, SimSnapshot } from '../sim/snapshot.ts';

export const PROTOCOL_VERSION = 4;

/** Step sizes (REQ-INS-019) and speeds (REQ-INS-020). */
export const STEP_SIZES = [0.001, 0.01, 0.1] as const;
export const MIN_SPEED = 0.01;
export const MAX_SPEED = 10;

export type ToWorker =
  | { v: 4; type: 'load'; revision: number; doc: CircuitDocument }
  | { v: 4; type: 'setInput'; revision: number; partId: PartId; key: string; value: InputValue }
  | { v: 4; type: 'setPowered'; revision: number; on: boolean }
  | { v: 4; type: 'setMeter'; revision: number; meter: MeterConfig | null }
  | { v: 4; type: 'reset'; revision: number }
  | { v: 4; type: 'setDamageEnabled'; revision: number; on: boolean }
  | { v: 4; type: 'setDamage'; revision: number; damage: Record<PartId, Damage> }
  | { v: 4; type: 'replaceMeterFuse'; revision: number }
  | { v: 4; type: 'setPaused'; revision: number; on: boolean }
  | { v: 4; type: 'step'; revision: number; seconds: number }
  | { v: 4; type: 'setSpeed'; revision: number; speed: number }
  | { v: 4; type: 'setScope'; revision: number; scope: ScopeConfig | null };

export type FromWorker =
  | { v: 4; type: 'snapshot'; snapshot: SimSnapshot }
  | { v: 4; type: 'error'; revision?: number; message: string };

/**
 * The buffers a snapshot can hand over without copying (the scope's columns). Each frame has
 * buffers of its own (`Scope.frame`), so a transfer never empties one the worker still uses.
 */
export function transferables(m: FromWorker): ArrayBuffer[] {
  if (m.type !== 'snapshot' || !m.snapshot.scope) return [];
  const out: ArrayBuffer[] = [];
  for (const ch of m.snapshot.scope.channels)
    if (ch) out.push(ch.min.buffer as ArrayBuffer, ch.max.buffer as ArrayBuffer);
  return out;
}

/** The parts of a Worker the host uses; lets tests supply an in-process or crashing stand-in. */
export interface WorkerLike {
  postMessage(msg: ToWorker): void;
  terminate(): void;
  onmessage: ((msg: FromWorker) => void) | null;
  onerror: ((error: unknown) => void) | null;
}
