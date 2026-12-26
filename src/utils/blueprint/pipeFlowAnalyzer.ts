import type {
  BlueprintBuildingDef,
  BlueprintDocument,
  BlueprintPortKind,
} from '../../types/blueprint';
import {
  DIR_E,
  DIR_N,
  DIR_S,
  DIR_W,
} from '../../types/blueprint';
import { cellKey, getTransformedPorts, parseCellKey } from './geometry';

export type PipeFlowLayer = 'liquid' | 'gas' | 'conveyor';

export type PipeFlowEdgeStatus = 'flow' | 'loop' | 'conflict';

export interface PipeFlowEdge {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  fromKey: string;
  toKey: string;
  status: PipeFlowEdgeStatus;
  /** True when this edge represents a bridge jump from white input -> green output */
  isBridgeJump?: boolean;
}

export interface PipeFlowAnalysis {
  layer: PipeFlowLayer;
  edges: PipeFlowEdge[];
  /** Cell keys belonging to at least one closed circulation loop */
  loopCellKeys: Set<string>;
  /** Cell keys belonging to at least one opposing-flow conflict edge */
  conflictCellKeys: Set<string>;
  /** Number of distinct closed circulation loops (SCCs with size >= 2) */
  loopCount: number;
  /** Count of directed non-bridge pipe edges with valid flow */
  activeEdgeCount: number;
  /** Count of pipe edges with opposing-flow conflict */
  conflictEdgeCount: number;
}

const DIR_OFFSETS: Array<{ bit: number; opp: number; dx: number; dy: number }> = [
  { bit: DIR_N, opp: DIR_S, dx: 0, dy: -1 },
  { bit: DIR_E, opp: DIR_W, dx: 1, dy: 0 },
  { bit: DIR_S, opp: DIR_N, dx: 0, dy: 1 },
  { bit: DIR_W, opp: DIR_E, dx: -1, dy: 0 },
];

function portMatchesLayer(kind: BlueprintPortKind, layer: PipeFlowLayer): 'in' | 'out' | null {
  if (layer === 'liquid') {
    if (kind === 'liquid_in') return 'in';
    if (kind === 'liquid_out') return 'out';
  } else if (layer === 'gas') {
    if (kind === 'gas_in') return 'in';
    if (kind === 'gas_out') return 'out';
  } else if (layer === 'conveyor') {
    if (kind === 'conveyor_in') return 'in';
    if (kind === 'conveyor_out') return 'out';
  }
  return null;
}

function isBridgeForLayer(def: BlueprintBuildingDef, layer: PipeFlowLayer): boolean {
  if (layer === 'liquid') return def.objectLayer === 'bridge_liquid';
  if (layer === 'gas') return def.objectLayer === 'bridge_gas';
  if (layer === 'conveyor') return def.objectLayer === 'bridge_conveyor';
  return false;
}

function bfsDistances(
  start: string,
  adj: Map<string, string[]>,
): Map<string, number> {
  const dist = new Map<string, number>();
  dist.set(start, 0);
  const queue: string[] = [start];
  let head = 0;
  while (head < queue.length) {
    const cur = queue[head++];
    const d = dist.get(cur)!;
    const neighbors = adj.get(cur);
    if (!neighbors) continue;
    for (const nxt of neighbors) {
      if (!dist.has(nxt)) {
        dist.set(nxt, d + 1);
        queue.push(nxt);
      }
    }
  }
  return dist;
}

/**
 * Tarjan's Strongly Connected Components algorithm on directed graph `dirAdj`.
 * Returns all SCCs with size >= 2 (true circulation cycles).
 */
function findCycleSccs(nodes: Set<string>, dirAdj: Map<string, Set<string>>): string[][] {
  let index = 0;
  const indices = new Map<string, number>();
  const lowlink = new Map<string, number>();
  const onStack = new Set<string>();
  const stack: string[] = [];
  const cycles: string[][] = [];

  const strongConnect = (v: string) => {
    indices.set(v, index);
    lowlink.set(v, index);
    index += 1;
    stack.push(v);
    onStack.add(v);

    const neighbors = dirAdj.get(v);
    if (neighbors) {
      for (const w of neighbors) {
        if (!indices.has(w)) {
          strongConnect(w);
          lowlink.set(v, Math.min(lowlink.get(v)!, lowlink.get(w)!));
        } else if (onStack.has(w)) {
          lowlink.set(v, Math.min(lowlink.get(v)!, indices.get(w)!));
        }
      }
    }

    if (lowlink.get(v) === indices.get(v)) {
      const comp: string[] = [];
      while (true) {
        const w = stack.pop()!;
        onStack.delete(w);
        comp.push(w);
        if (w === v) break;
      }
      if (comp.length >= 2) {
        cycles.push(comp);
      }
    }
  };

  for (const v of nodes) {
    if (!indices.has(v)) {
      strongConnect(v);
    }
  }

  return cycles;
}

/**
 * ONI-accurate Pipe Flow & Closed-Loop Analyzer for Liquid, Gas, and Conveyor overlays.
 *
 * Computes:
 * 1. Directed flow along connected pipe edges from Green outputs (*_out) toward White inputs (*_in),
 *    using monotonic source-to-sink propagation (handles splits, merges, parallel branches, and
 *    Aquatuner bypass loops without leaking into dead-end stubs).
 * 2. Bridge directional jumps (bridge_in -> bridge_out).
 * 3. Closed circulation loops via Tarjan SCC over directed pipe edges + bridge jumps +
 *    pass-through building links (e.g. Aquatuner, Reservoir, Valve, Filter).
 * 4. Opposing-flow conflicts (e.g. Green-White-Green-White confused pipe segments).
 */
export function analyzePipeFlow(
  doc: BlueprintDocument,
  defMap: Record<string, BlueprintBuildingDef>,
  layer: PipeFlowLayer,
): PipeFlowAnalysis {
  const cells = doc.conduits[layer] || {};
  const cellKeys = Object.keys(cells);
  if (cellKeys.length === 0) {
    return {
      layer,
      edges: [],
      loopCellKeys: new Set(),
      conflictCellKeys: new Set(),
      loopCount: 0,
      activeEdgeCount: 0,
      conflictEdgeCount: 0,
    };
  }

  // 1. Build undirected pipe adjacency graph & unique undirected edge list
  const adj = new Map<string, string[]>();
  const undirectedEdges: Array<{ u: string; v: string; ux: number; uy: number; vx: number; vy: number }> = [];
  const seenUndirected = new Set<string>();

  for (const u of cellKeys) {
    const cell = cells[u];
    const { x, y } = parseCellKey(u);
    if (!adj.has(u)) adj.set(u, []);
    for (const d of DIR_OFFSETS) {
      if (!(cell.connections & d.bit)) continue;
      const nx = x + d.dx;
      const ny = y + d.dy;
      const v = cellKey(nx, ny);
      const neighbor = cells[v];
      if (!neighbor || !(neighbor.connections & d.opp)) continue;
      adj.get(u)!.push(v);
      const edgeId = u < v ? `${u}|${v}` : `${v}|${u}`;
      if (!seenUndirected.has(edgeId)) {
        seenUndirected.add(edgeId);
        undirectedEdges.push({ u, v, ux: x, uy: y, vx: nx, vy: ny });
      }
    }
  }

  // 2. Collect Sources (*_out), Sinks (*_in), Bridge Jumps, and Pass-through Building Links
  const sources = new Set<string>();
  const sinks = new Set<string>();
  const bridgeJumps: Array<{ inKey: string; outKey: string; inX: number; inY: number; outX: number; outY: number }> = [];
  const passthroughLinks: Array<{ inKey: string; outKey: string }> = [];

  for (const inst of doc.buildings) {
    const def = defMap[inst.defId];
    if (!def || def.ports.length === 0) continue;
    const ports = getTransformedPorts(def, inst.x, inst.y, inst.rotation, inst.flippedX);
    const inPorts: Array<{ key: string; x: number; y: number }> = [];
    const outPorts: Array<{ key: string; x: number; y: number }> = [];

    for (const p of ports) {
      const dir = portMatchesLayer(p.kind, layer);
      if (!dir) continue;
      const k = cellKey(p.wx, p.wy);
      if (!cells[k]) continue; // Only ports actually touching a pipe cell participate
      if (dir === 'in') {
        sinks.add(k);
        inPorts.push({ key: k, x: p.wx, y: p.wy });
      } else {
        sources.add(k);
        outPorts.push({ key: k, x: p.wx, y: p.wy });
      }
    }

    if (isBridgeForLayer(def, layer)) {
      if (inPorts.length > 0 && outPorts.length > 0) {
        bridgeJumps.push({
          inKey: inPorts[0].key,
          outKey: outPorts[0].key,
          inX: inPorts[0].x,
          inY: inPorts[0].y,
          outX: outPorts[0].x,
          outY: outPorts[0].y,
        });
      }
    } else if (inPorts.length > 0 && outPorts.length > 0) {
      // Pass-through buildings (Aquatuner, Reservoir, Valve, Shutoff, Filter, etc.)
      for (const ip of inPorts) {
        for (const op of outPorts) {
          if (ip.key !== op.key) {
            passthroughLinks.push({ inKey: ip.key, outKey: op.key });
          }
        }
      }
    }
  }

  // 3. Monotonic Source -> Sink propagation on pipe edges
  const distFromSource = new Map<string, Map<string, number>>();
  for (const s of sources) {
    distFromSource.set(s, bfsDistances(s, adj));
  }
  const distToSink = new Map<string, Map<string, number>>();
  for (const t of sinks) {
    distToSink.set(t, bfsDistances(t, adj));
  }

  const fwdVotes = new Array<boolean>(undirectedEdges.length).fill(false);
  const bwdVotes = new Array<boolean>(undirectedEdges.length).fill(false);

  for (const s of sources) {
    const dS = distFromSource.get(s)!;
    for (const t of sinks) {
      if (s === t) continue;
      if (!dS.has(t)) continue; // Disconnected pipe components
      const dT = distToSink.get(t)!;
      for (let i = 0; i < undirectedEdges.length; i++) {
        const e = undirectedEdges[i];
        const su = dS.get(e.u);
        const sv = dS.get(e.v);
        if (su === undefined || sv === undefined) continue;
        const tu = dT.get(e.u);
        const tv = dT.get(e.v);
        if (tu === undefined || tv === undefined) continue;
        if (su < sv && tv < tu) {
          fwdVotes[i] = true;
        } else if (sv < su && tu < tv) {
          bwdVotes[i] = true;
        }
      }
    }
  }

  // 4. Collect directed edges & conflict edges
  const edges: PipeFlowEdge[] = [];
  const conflictCellKeys = new Set<string>();
  const dirAdj = new Map<string, Set<string>>();
  const activeNodes = new Set<string>();
  const addDirEdge = (a: string, b: string) => {
    activeNodes.add(a);
    activeNodes.add(b);
    let set = dirAdj.get(a);
    if (!set) {
      set = new Set<string>();
      dirAdj.set(a, set);
    }
    set.add(b);
  };

  let activeEdgeCount = 0;
  let conflictEdgeCount = 0;

  for (let i = 0; i < undirectedEdges.length; i++) {
    const e = undirectedEdges[i];
    const fwd = fwdVotes[i];
    const bwd = bwdVotes[i];
    if (fwd && bwd) {
      conflictEdgeCount += 1;
      conflictCellKeys.add(e.u);
      conflictCellKeys.add(e.v);
      edges.push({
        fromX: e.ux,
        fromY: e.uy,
        toX: e.vx,
        toY: e.vy,
        fromKey: e.u,
        toKey: e.v,
        status: 'conflict',
      });
    } else if (fwd) {
      activeEdgeCount += 1;
      addDirEdge(e.u, e.v);
      edges.push({
        fromX: e.ux,
        fromY: e.uy,
        toX: e.vx,
        toY: e.vy,
        fromKey: e.u,
        toKey: e.v,
        status: 'flow',
      });
    } else if (bwd) {
      activeEdgeCount += 1;
      addDirEdge(e.v, e.u);
      edges.push({
        fromX: e.vx,
        fromY: e.vy,
        toX: e.ux,
        toY: e.uy,
        fromKey: e.v,
        toKey: e.u,
        status: 'flow',
      });
    }
  }

  // Add bridge jump edges (always directional inKey -> outKey when both ends touch conduit cells)
  for (const br of bridgeJumps) {
    addDirEdge(br.inKey, br.outKey);
    edges.push({
      fromX: br.inX,
      fromY: br.inY,
      toX: br.outX,
      toY: br.outY,
      fromKey: br.inKey,
      toKey: br.outKey,
      status: 'flow',
      isBridgeJump: true,
    });
  }

  // Add internal pass-through links for SCC cycle detection only (not drawn as pipe arrows)
  for (const pt of passthroughLinks) {
    addDirEdge(pt.inKey, pt.outKey);
  }

  // 5. Detect closed circulation loops via Tarjan's SCC
  const cycleSccs = findCycleSccs(activeNodes, dirAdj);
  const nodeToCycleId = new Map<string, number>();
  const loopCellKeys = new Set<string>();
  cycleSccs.forEach((comp, idx) => {
    for (const k of comp) {
      nodeToCycleId.set(k, idx);
      loopCellKeys.add(k);
    }
  });

  for (const edge of edges) {
    if (edge.status === 'conflict') continue;
    const cFrom = nodeToCycleId.get(edge.fromKey);
    const cTo = nodeToCycleId.get(edge.toKey);
    if (cFrom !== undefined && cFrom === cTo) {
      edge.status = 'loop';
    }
  }

  return {
    layer,
    edges,
    loopCellKeys,
    conflictCellKeys,
    loopCount: cycleSccs.length,
    activeEdgeCount,
    conflictEdgeCount,
  };
}
