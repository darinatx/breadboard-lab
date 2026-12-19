/**
 * Shared text for part cards (Phase 7a design §2; REQ-SIM-022, REQ-CMP-014, 019, 020). Pure.
 * Like `catalog/capacitance.ts`, it serves a family of parts without naming one (ADR-006).
 */
import type { PartReading } from '../sim/snapshot.ts';
import { si } from '../ui/format.ts';
import type { CardInfo } from './visual.ts';

/** Three significant figures, as the inspector's tiles: "7.20 V", "12.3 mJ". */
export const short = (x: number, unit: string): string => si(x, unit, { digits: 3 });

/** Amps the way a port's limit is written: "0.5 A", "25 A", "80 mA". */
export function amps(x: number): string {
  const n = (v: number) => Number(v.toPrecision(2)).toString();
  return Math.abs(x) >= 0.1 ? `${n(x)} A` : `${n(x * 1e3)} mA`;
}

/**
 * A capacitor's card (REQ-SIM-022, REQ-CMP-014): its voltage and stored energy, while stopped as
 * well as running, and a warning when a polarized one is charged backwards.
 */
export function capacitorCard(
  reading: PartReading,
  running: boolean,
  polarized: boolean,
): CardInfo {
  const v = Number(reading.outputs['voltage'] ?? 0);
  const energy = Number(reading.outputs['energy'] ?? 0);
  const stored = { key: 'energy', label: 'Stored', value: short(energy, 'J') };
  // Running, the live Voltage tile is already there; stopped, the charge is the reading.
  const tiles = running
    ? [stored]
    : [{ key: 'charge', label: 'Voltage', value: short(v, 'V') }, stored];
  return {
    tiles,
    ...(polarized && reading.outputs['reverse'] === true
      ? { note: { text: 'Backwards: − leg is more positive', tone: 'danger' as const } }
      : {}),
  };
}
