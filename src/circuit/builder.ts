/** Compact circuit construction for tests, the demo and the dev harness. Pure. */
import type { HoleKey } from '../board/keys.ts';
import type { CircuitDocument, PartId } from './document.ts';

export interface CircuitBuilder {
  part(id: PartId, defId: string, pins: Record<string, HoleKey | null>): CircuitBuilder;
  wire(from: HoleKey, to: HoleKey): CircuitBuilder;
  splitRails(on?: boolean): CircuitBuilder;
  build(): CircuitDocument;
}

export function circuit(): CircuitBuilder {
  const doc: CircuitDocument = {
    schemaVersion: 1,
    board: { splitRails: false },
    parts: {},
    wires: {},
  };
  let wireCount = 0;
  const b: CircuitBuilder = {
    part(id, defId, pins) {
      doc.parts[id] = { id, defId, label: id, rotation: 0, pinHoles: { ...pins } };
      return b;
    },
    wire(from, to) {
      wireCount++;
      const id = `W${wireCount}`;
      doc.wires[id] = { id, from, to, color: 'green', bendPoints: [] };
      return b;
    },
    splitRails(on = true) {
      doc.board = { splitRails: on };
      return b;
    },
    build() {
      return JSON.parse(JSON.stringify(doc)) as CircuitDocument;
    },
  };
  return b;
}
