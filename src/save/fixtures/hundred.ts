/**
 * The 100-part reference circuit for Phase 6 size and speed tests (REQ-SAVE-001, 008): 100
 * two-leg parts in neat blocks and 100 wires from the rails, each with one bend.
 */
import { catalog } from '../../catalog/index.ts';
import type { PlacedPart, Wire } from '../../circuit/document.ts';
import type { Circuit } from '../format.ts';

export function hundredParts(): Circuit {
  const cols = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'];
  const kinds = [
    'resistor-220',
    'resistor-470',
    'resistor-1000',
    'led-red',
    'led-green',
    'diode-1n4001',
  ];
  const parts: Record<string, PlacedPart> = {};
  const wires: Record<string, Wire> = {};
  const count = new Map<string, number>();
  for (let k = 0; k < 100; k++) {
    const col = cols[k % 10] as string;
    const g = Math.floor(k / 10);
    const defId = kinds[k % kinds.length] as string;
    const def = catalog.variant(defId);
    if (!def.ok) throw new Error(defId);
    const prefix = def.value.def.labelPrefix;
    const n = (count.get(prefix) ?? 0) + 1;
    count.set(prefix, n);
    const [p1, p2] = def.value.def.pins.map((p) => p.id) as [string, string];
    parts[`p${k + 1}`] = {
      id: `p${k + 1}`,
      defId,
      label: `${prefix}${n}`,
      rotation: 0,
      pinHoles: { [p1]: `${col}${4 * g + 1}`, [p2]: `${col}${4 * g + 4}` },
    };
    const rail = k < 50 ? `top+:${k + 1}` : `bottom-:${k - 49}`;
    wires[`w${k + 1}`] = {
      id: `w${k + 1}`,
      from: rail,
      to: `${col}${4 * g + 2}`,
      color: k < 50 ? 'red' : 'black',
      bendPoints: [{ x: 4 * g + 1.37, y: (k % 7) + 0.41 }],
      routed: true,
    };
  }
  return {
    name: 'Hundred',
    doc: { schemaVersion: 1, board: { splitRails: false }, parts, wires },
    inputs: {},
    meter: { mode: 'off', red: null, black: null },
  };
}
