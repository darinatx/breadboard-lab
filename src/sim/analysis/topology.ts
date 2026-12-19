/**
 * Islands, reference nodes and the complete-circuit flag (Phase 2 design §6;
 * REQ-SIM-003, 004, 010). Pure.
 */
import type { InputMap, PartId } from '../../circuit/document.ts';
import type { Diagnostic } from '../snapshot.ts';
import type { Netlist } from '../netlist/build.ts';
import { UnionFind } from '../netlist/unionFind.ts';

export interface Topology {
  /** Unknown index of each node, or −1 for reference nodes. */
  unknownOf: Int32Array;
  unknowns: number;
  /** Reference node of each node's island. */
  referenceOf: Int32Array;
  powered: boolean;
  /** Whether each node's island contains a power source (meter Ω check, Phase 3 §7.2). */
  nodePowered: boolean[];
  complete: Set<PartId>;
  /**
   * Bridges of non-source parts: dead-end branches that carry no current at DC, so their two
   * nodes are at one voltage. The solver ties each pair firmly (Phase 2 design §7, REQ-SIM-007).
   */
  ties: Edge[];
  diagnostics: Diagnostic[];
}

export interface Edge {
  a: number;
  b: number;
  partId: PartId;
  /** The part is a power source (never tied). */
  source: boolean;
}

/** Edges that are bridges (removing them disconnects their endpoints). Iterative Tarjan. */
function findBridges(nodeCount: number, edges: Edge[]): Set<number> {
  const adj: { to: number; e: number }[][] = Array.from({ length: nodeCount }, () => []);
  edges.forEach((ed, i) => {
    if (ed.a === ed.b) return;
    adj[ed.a]?.push({ to: ed.b, e: i });
    adj[ed.b]?.push({ to: ed.a, e: i });
  });
  const disc = new Int32Array(nodeCount).fill(-1);
  const low = new Int32Array(nodeCount);
  const bridges = new Set<number>();
  let time = 0;
  for (let start = 0; start < nodeCount; start++) {
    if (disc[start] !== -1) continue;
    const stack: { node: number; parentEdge: number; i: number }[] = [
      { node: start, parentEdge: -1, i: 0 },
    ];
    disc[start] = low[start] = time++;
    while (stack.length > 0) {
      const top = stack[stack.length - 1] as { node: number; parentEdge: number; i: number };
      const list = adj[top.node] as { to: number; e: number }[];
      if (top.i < list.length) {
        const { to, e } = list[top.i] as { to: number; e: number };
        top.i++;
        if (e === top.parentEdge) continue;
        if (disc[to] === -1) {
          disc[to] = low[to] = time++;
          stack.push({ node: to, parentEdge: e, i: 0 });
        } else {
          low[top.node] = Math.min(low[top.node] as number, disc[to] as number);
        }
      } else {
        stack.pop();
        const parent = stack[stack.length - 1];
        if (parent) {
          low[parent.node] = Math.min(low[parent.node] as number, low[top.node] as number);
          if ((low[top.node] as number) > (disc[parent.node] as number))
            bridges.add(top.parentEdge);
        }
      }
    }
  }
  return bridges;
}

export interface TopologyOptions {
  /**
   * Reactive parts (capacitors) hold charge, so while the circuit is powered they can drive an
   * island on their own (Phase 7a design §5.1; REQ-SIM-022). Off for unpowered solves.
   */
  reactiveSources?: boolean;
}

export function analyzeTopology(
  net: Netlist,
  inputsOf: (partId: PartId) => InputMap,
  options: TopologyOptions = {},
): Topology {
  const diagnostics: Diagnostic[] = [];
  const uf = new UnionFind();
  for (let i = 0; i < net.nodeCount; i++) uf.add();
  const edges: Edge[] = [];

  for (const d of net.devices) {
    const t = d.terminals;
    for (const [pa, pb] of d.device.paths(inputsOf(d.partId))) {
      const a = t[pa];
      const b = t[pb];
      if (a === undefined || b === undefined) continue;
      uf.union(a, b);
      // A capacitor is never tied: a dead-end one still holds a voltage across it.
      edges.push({ a, b, partId: d.partId, source: !!d.def.source || !!d.device.reactive });
    }
    // Internal nodes belong to their device's island.
    for (let k = d.def.pins.length; k < t.length; k++) uf.union(t[k] as number, t[0] as number);
    if (d.def.source) {
      const plus = d.def.pins.findIndex((p) => p.id === d.def.source?.plus);
      const minus = d.def.pins.findIndex((p) => p.id === d.def.source?.minus);
      if (t[plus] !== undefined && t[plus] === t[minus])
        diagnostics.push({ code: 'source-shorted', partId: d.partId });
    }
  }

  // Reference per island: first source's − node (devices are in part-id order), else lowest node.
  const refOfRoot = new Map<number, number>();
  const poweredRoots = new Set<number>();
  for (const d of net.devices) {
    if (!d.def.source) continue;
    const minus = d.def.pins.findIndex((p) => p.id === d.def.source?.minus);
    const node = d.terminals[minus];
    if (node === undefined) continue;
    const root = uf.find(node);
    if (!refOfRoot.has(root)) refOfRoot.set(root, node);
    poweredRoots.add(root);
  }
  if (options.reactiveSources)
    for (const d of net.devices) {
      if (!d.device.reactive) continue;
      const node = d.terminals[0];
      if (node !== undefined) poweredRoots.add(uf.find(node));
    }
  const referenceOf = new Int32Array(net.nodeCount);
  const unknownOf = new Int32Array(net.nodeCount);
  let unknowns = 0;
  for (let n = 0; n < net.nodeCount; n++) {
    const root = uf.find(n);
    if (!refOfRoot.has(root)) refOfRoot.set(root, n);
    const ref = refOfRoot.get(root) as number;
    referenceOf[n] = ref;
    unknownOf[n] = ref === n ? -1 : unknowns++;
  }

  const bridges = findBridges(net.nodeCount, edges);
  const complete = new Set<PartId>();
  edges.forEach((e, i) => {
    if (e.a !== e.b && !bridges.has(i) && poweredRoots.has(uf.find(e.a))) complete.add(e.partId);
  });

  const ties = edges.filter((e, i) => e.a !== e.b && !e.source && bridges.has(i));

  const nodePowered = Array.from({ length: net.nodeCount }, (_, n) => poweredRoots.has(uf.find(n)));
  return {
    unknownOf,
    unknowns,
    referenceOf,
    powered: poweredRoots.size > 0,
    nodePowered,
    complete,
    ties,
    diagnostics,
  };
}
