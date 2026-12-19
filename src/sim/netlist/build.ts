/** Circuit document → netlist (Phase 2 design §6; REQ-SIM-001, 002). Pure. */
import { createBoard } from '../../board/board.ts';
import type { HoleKey } from '../../board/keys.ts';
import type { Catalog, Device, PartDef, VariantDef } from '../../catalog/index.ts';
import type { CircuitDocument, PartId } from '../../circuit/document.ts';
import type { Diagnostic } from '../snapshot.ts';
import { UnionFind } from './unionFind.ts';

export interface NetDevice {
  partId: PartId;
  def: PartDef;
  variant: VariantDef;
  device: Device;
  /** Global node of each terminal: pins (def order) then internal nodes. */
  terminals: number[];
}

export interface Netlist {
  /** Nodes that contain pins (0 … pinNodeCount − 1); internal nodes follow. */
  pinNodeCount: number;
  nodeCount: number;
  nodeHoles: HoleKey[][];
  devices: NetDevice[];
  /** Parts left out of the solve. */
  excluded: PartId[];
  diagnostics: Diagnostic[];
}

const byId = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

export interface BuildOptions {
  /** Parts left out entirely (failed open, Phase 4 design §6). */
  omit?: ReadonlySet<PartId>;
  /** Numeric params replaced per part (damaged batteries, battery charge). */
  overrides?: Readonly<Record<PartId, Readonly<Record<string, number | string>>>>;
}

export function buildNetlist(
  doc: CircuitDocument,
  catalog: Catalog,
  options: BuildOptions = {},
): Netlist {
  const board = createBoard(doc.board);
  const diagnostics: Diagnostic[] = [];
  const uf = new UnionFind();
  const netIndex = new Map<string, number>();
  for (const net of board.boardNets()) netIndex.set(net, uf.add());
  const netOfHole = (h: unknown): number | null => {
    if (typeof h !== 'string') return null;
    const r = board.boardNetOf(h);
    return r.ok ? (netIndex.get(r.value) ?? null) : null;
  };

  for (const id of Object.keys(doc.wires ?? {}).sort(byId)) {
    const w = doc.wires[id];
    const a = netOfHole(w?.from);
    const b = netOfHole(w?.to);
    if (a === null || b === null) {
      diagnostics.push({ code: 'invalid-hole', wireId: id });
      continue;
    }
    uf.union(a, b);
  }

  // Resolve parts in id order.
  type Pending = { partId: PartId; def: PartDef; variant: VariantDef; pinNets: number[] };
  const pending: Pending[] = [];
  const excluded: PartId[] = [];
  for (const partId of Object.keys(doc.parts ?? {}).sort(byId)) {
    if (options.omit?.has(partId)) {
      excluded.push(partId);
      continue;
    }
    const p = doc.parts[partId];
    const entry = p ? catalog.variant(p.defId) : null;
    if (!p || !entry || !entry.ok) {
      diagnostics.push({ code: 'unknown-part', partId });
      excluded.push(partId);
      continue;
    }
    const { def, variant } = entry.value;
    const pinNets: number[] = [];
    let missing = false;
    let invalid = false;
    for (const pin of def.pins) {
      const hole = p.pinHoles?.[pin.id];
      if (hole === null || hole === undefined) {
        missing = true;
        continue;
      }
      const net = netOfHole(hole);
      if (net === null) invalid = true;
      else pinNets.push(net);
    }
    if (invalid) diagnostics.push({ code: 'invalid-hole', partId });
    if (missing || invalid) {
      diagnostics.push({ code: 'part-not-inserted', partId });
      excluded.push(partId);
      continue;
    }
    pending.push({ partId, def, variant, pinNets });
  }

  // Number merged nets that carry pins, in order of first appearance.
  const nodeOfRoot = new Map<number, number>();
  for (const p of pending) {
    for (const net of p.pinNets) {
      const root = uf.find(net);
      if (!nodeOfRoot.has(root)) nodeOfRoot.set(root, nodeOfRoot.size);
    }
  }
  const pinNodeCount = nodeOfRoot.size;
  const nodeHoles: HoleKey[][] = Array.from({ length: pinNodeCount }, () => []);
  for (const [net, idx] of netIndex) {
    const node = nodeOfRoot.get(uf.find(idx));
    if (node === undefined) continue;
    const holes = board.holesInBoardNet(net);
    if (holes.ok) nodeHoles[node]?.push(...holes.value);
  }

  let nextNode = pinNodeCount;
  const devices: NetDevice[] = [];
  for (const p of pending) {
    const model = catalog.model(p.def.kind);
    if (!model.ok) {
      diagnostics.push({ code: 'unknown-part', partId: p.partId });
      excluded.push(p.partId);
      continue;
    }
    const override = options.overrides?.[p.partId];
    const device = model.value.create(
      override ? { ...p.variant.params, ...override } : p.variant.params,
    );
    const terminals = p.pinNets.map((net) => nodeOfRoot.get(uf.find(net)) as number);
    for (let k = 0; k < device.internalNodes; k++) terminals.push(nextNode++);
    devices.push({ partId: p.partId, def: p.def, variant: p.variant, device, terminals });
  }

  return { pinNodeCount, nodeCount: nextNode, nodeHoles, devices, excluded, diagnostics };
}
