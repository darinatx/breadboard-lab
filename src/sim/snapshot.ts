/** Engine output types (Phase 2 design §8). Pure. */
import type { PartId, WireId } from '../circuit/document.ts';
import type { MeterReading } from './instruments/meter.ts';
import type { ScopeFrame } from './instruments/scope.ts';

export type SimStatus = 'ok' | 'not-converged' | 'no-circuit';

export type DiagnosticCode =
  | 'part-not-inserted'
  | 'invalid-hole'
  | 'unknown-part'
  | 'source-shorted'
  | 'no-power-source'
  | 'gmin-stepping'
  | 'source-stepping'
  | 'not-converged';

export interface Diagnostic {
  code: DiagnosticCode;
  partId?: PartId;
  wireId?: WireId;
  detail?: string;
}

export interface PartReading {
  included: boolean;
  complete: boolean;
  pinVoltages: Record<string, number>;
  pinCurrents: Record<string, number>;
  current: number;
  power: number;
  outputs: Record<string, number | boolean>;
  /** Heat, 0 = cold, 1 = fails (Phase 4 design §4). Above 1 only with damage off. */
  heat?: number;
  /** Load s: (I/Imax)² or P/Pmax; above 1 means overloaded. */
  load?: number;
  damage?: Damage;
  /** Node id of each pin, -1 when not inserted (lesson topology; Phase 5 design §3). */
  pinNodes?: Record<string, number>;
}

/** Permanent damage to a part (ADR-010); kept beside the document, keyed by part id. */
export interface Damage {
  kind: 'burned-out' | 'overheated' | 'blown' | 'vented';
  /** Sim time of the failure, seconds. */
  at: number;
  /** What failed, for parts with a 'model' failure effect (pot: 'A' or 'B'; ADR-016). */
  detail?: string;
}

/** A part reaching heat 1, with the evidence the "What happened?" card needs (design §6). */
export interface FailureEvent {
  /** '__meter' for the meter's fuse. */
  partId: PartId;
  kind: Damage['kind'];
  cause: 'overcurrent' | 'reverse-breakdown' | 'overpower' | 'overvoltage' | 'reverse-polarity';
  at: number;
  /** Damage was off: the part would have failed but keeps working. */
  wouldHave: boolean;
  quantity: 'current' | 'power' | 'voltage';
  /** Peak |current| (A) or power (W) during this overload, and its rating. */
  peak: number;
  rating: number;
  /** Seconds since the load last rose above 1. */
  overloadSeconds: number;
  /** Voltage across the part (first pin − last pin) at the peak. */
  partVoltage: number;
  /** The first power source in the part's island. */
  source?: { emf: number; rInternal: number };
}

export interface SimSnapshot {
  revision: number;
  status: SimStatus;
  /** Voltage of each pin node, by node id; reference nodes read 0. */
  nodeVoltages: number[];
  parts: Record<PartId, PartReading>;
  diagnostics: Diagnostic[];
  /** Multimeter reading, when the meter is on (ADR-009). */
  meter?: MeterReading;
  /** Node ids under the meter probes, -1 when not inserted (Phase 5 design §5.2). */
  probeNodes?: { red: number; black: number };
  /** Sim time, seconds (REQ-SIM-018). */
  simTime?: number;
  /** Fixed step in use on the stepped path, seconds; 0 on the DC path (REQ-SIM-020). */
  step?: number;
  /** The oscilloscope's screen, when it is on (REQ-INS-021…023; ADR-017). */
  scope?: ScopeFrame;
  /** Filled by the worker clock: chosen speed and the ratio achieved (REQ-SIM-023). */
  pace?: { speed: number; ratio: number; busy: boolean };
  /** Failures since the previous snapshot. */
  events?: FailureEvent[];
}
