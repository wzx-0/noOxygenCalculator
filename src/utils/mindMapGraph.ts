import { COMMON_HUB_MATERIALS } from '../data/graphConstants';
import {
  TimeUnit,
  WikiGraphEdge,
  WikiGraphNode,
  WikiSubgraphPreset,
} from '../types/oni';
import { formatRate } from './calculations';

export const GRAPH_NODE_W = 244;
export const GRAPH_BASE_H = 72;
export const GRAPH_COL_GAP = 440;
export const GRAPH_VERT_GAP = 34;

export interface InlineMaterialTag {
  nodeId: string;
  materialId: string;
  label: string;
  rateText: string;
  isCommon: boolean;
}

export interface NodeCardMeta {
  /** Other unexpanded outputs produced by this converter (clickable to materialize & explore uses + other sources) */
  byproductTags: InlineMaterialTag[];
  /** Common hub inputs collapsed into lightweight inline port tags (clickable to promote) */
  commonInputPorts: InlineMaterialTag[];
  /** Unexpanded upstream neighbor node IDs in the active exploration pool */
  unexpandedUpIds: string[];
  /** Unexpanded downstream neighbor node IDs in the active exploration pool */
  unexpandedDownIds: string[];
  /** Whether clicking collapse on left/right can safely fold exclusive branches */
  canCollapseUp: boolean;
  canCollapseDown: boolean;
  /** Exact rendered SVG height of this node card */
  cardHeight: number;
}

export interface PositionedGraphNode {
  node: WikiGraphNode;
  x: number;
  y: number;
  w: number;
  h: number;
  col: number;
}

/** Trim overly long Chinese/English labels nicely for inline port tags */
export function shortMaterialLabel(label: string): string {
  const clean = label.split('(')[0].split('/')[0].trim();
  return clean.length > 6 ? `${clean.slice(0, 5)}…` : clean;
}

/**
 * Determine which material nodes should be collapsed into lightweight inline port tags
 * to eliminate spiderweb hub edges.
 */
export function computePortizedHubSet(
  candidateNodes: WikiGraphNode[],
  portizeCommonMaterials: boolean,
  promotedHubIds: ReadonlySet<string>,
  exemptNodeIds: ReadonlySet<string>,
): Set<string> {
  const hidden = new Set<string>();
  if (!portizeCommonMaterials) return hidden;

  for (const n of candidateNodes) {
    if (
      n.type === 'material' &&
      COMMON_HUB_MATERIALS.has(n.id) &&
      !promotedHubIds.has(n.id) &&
      !exemptNodeIds.has(n.id)
    ) {
      hidden.add(n.id);
    }
  }
  return hidden;
}

/**
 * Build a clean initial Layer-0 starter set for Mind-Map mode:
 * curated 3~6 roots + immediate non-hub neighbors of the focus node (capped at 4)
 * so the canvas opens uncluttered yet immediately connected and actionable.
 */
export function buildInitialMindMapIds(
  preset: WikiSubgraphPreset,
  poolNodes: WikiGraphNode[],
  poolEdges: WikiGraphEdge[],
  portizeCommonMaterials: boolean,
): Set<string> {
  const poolNodeMap = new Map(poolNodes.map((n) => [n.id, n]));
  const roots = (preset.mindMapRoots && preset.mindMapRoots.length > 0
    ? preset.mindMapRoots
    : [preset.focusNodeId]
  ).filter((id) => poolNodeMap.has(id));

  const visible = new Set<string>(roots);
  if (visible.size === 0 && poolNodes.length > 0) {
    visible.add(poolNodes[0].id);
  }

  const focusId = poolNodeMap.has(preset.focusNodeId)
    ? preset.focusNodeId
    : Array.from(visible)[0];

  if (focusId) {
    visible.add(focusId);
    const rootSet = new Set(roots);
    // Add up to 2 direct upstream and 2 direct downstream non-hub neighbors of focusId
    let upAdded = 0;
    let downAdded = 0;
    for (const e of poolEdges) {
      if (e.target === focusId && upAdded < 2 && poolNodeMap.has(e.source)) {
        const isHub =
          portizeCommonMaterials &&
          COMMON_HUB_MATERIALS.has(e.source) &&
          !rootSet.has(e.source);
        if (!isHub && !visible.has(e.source)) {
          visible.add(e.source);
          upAdded++;
        }
      }
      if (e.source === focusId && downAdded < 2 && poolNodeMap.has(e.target)) {
        const isHub =
          portizeCommonMaterials &&
          COMMON_HUB_MATERIALS.has(e.target) &&
          !rootSet.has(e.target);
        if (!isHub && !visible.has(e.target)) {
          visible.add(e.target);
          downAdded++;
        }
      }
    }
  }

  return visible;
}

/**
 * Compute inline byproduct tags, portized common-input tags, expand/collapse handles,
 * and exact dynamic height for every rendered node card.
 */
export function buildNodeCardMetaMap(params: {
  renderedNodes: WikiGraphNode[];
  renderedEdges: WikiGraphEdge[];
  poolNodes: WikiGraphNode[];
  poolEdges: WikiGraphEdge[];
  fullDlcNodes: WikiGraphNode[];
  fullDlcEdges: WikiGraphEdge[];
  portizedHubIds: ReadonlySet<string>;
  rootAnchorIds: ReadonlySet<string>;
  portizeCommonMaterials: boolean;
  promotedHubIds: ReadonlySet<string>;
  timeUnit: TimeUnit;
}): Map<string, NodeCardMeta> {
  const {
    renderedNodes,
    renderedEdges,
    poolNodes,
    poolEdges,
    fullDlcNodes,
    fullDlcEdges,
    portizedHubIds,
    rootAnchorIds,
    portizeCommonMaterials,
    promotedHubIds,
    timeUnit,
  } = params;

  const renderedIdSet = new Set(renderedNodes.map((n) => n.id));
  const poolNodeMap = new Map(poolNodes.map((n) => [n.id, n]));
  const fullNodeMap = new Map(fullDlcNodes.map((n) => [n.id, n]));

  // Adjacency maps on pool + full DLC dataset
  const poolIn = new Map<string, WikiGraphEdge[]>();
  const poolOut = new Map<string, WikiGraphEdge[]>();
  for (const e of poolEdges) {
    const outL = poolOut.get(e.source);
    if (outL) outL.push(e);
    else poolOut.set(e.source, [e]);
    const inL = poolIn.get(e.target);
    if (inL) inL.push(e);
    else poolIn.set(e.target, [e]);
  }

  const fullIn = new Map<string, WikiGraphEdge[]>();
  const fullOut = new Map<string, WikiGraphEdge[]>();
  for (const e of fullDlcEdges) {
    const outL = fullOut.get(e.source);
    if (outL) outL.push(e);
    else fullOut.set(e.source, [e]);
    const inL = fullIn.get(e.target);
    if (inL) inL.push(e);
    else fullIn.set(e.target, [e]);
  }

  // Rendered degree tracking for safe collapse checks
  const renderedIn = new Map<string, Set<string>>();
  const renderedOut = new Map<string, Set<string>>();
  for (const e of renderedEdges) {
    if (!renderedOut.has(e.source)) renderedOut.set(e.source, new Set());
    renderedOut.get(e.source)!.add(e.target);
    if (!renderedIn.has(e.target)) renderedIn.set(e.target, new Set());
    renderedIn.get(e.target)!.add(e.source);
  }

  const isPortizedMaterial = (nodeId: string): boolean => {
    if (!portizeCommonMaterials) return false;
    if (portizedHubIds.has(nodeId)) return true;
    const n = fullNodeMap.get(nodeId);
    return Boolean(
      n &&
        n.type === 'material' &&
        COMMON_HUB_MATERIALS.has(nodeId) &&
        !promotedHubIds.has(nodeId) &&
        !rootAnchorIds.has(nodeId) &&
        !renderedIdSet.has(nodeId),
    );
  };

  const metaMap = new Map<string, NodeCardMeta>();

  for (const node of renderedNodes) {
    const byproductTags: InlineMaterialTag[] = [];
    const commonInputPorts: InlineMaterialTag[] = [];
    const seenByproduct = new Set<string>();
    const seenInput = new Set<string>();

    // For converters (building / critter / plant / geyser), show ALL other unexpanded outputs as clickable byproduct tags
    // and any portized common inputs as clickable inline input ports.
    if (node.type !== 'material') {
      const outEdges = fullOut.get(node.id) || [];
      for (const e of outEdges) {
        if (e.relation !== 'produces') continue;
        const tgt = fullNodeMap.get(e.target);
        if (!tgt || tgt.type !== 'material') continue;
        if (renderedIdSet.has(tgt.id)) continue; // already shown as an active card on canvas
        if (seenByproduct.has(tgt.id)) continue;
        seenByproduct.add(tgt.id);
        byproductTags.push({
          nodeId: tgt.id,
          materialId: e.materialId,
          label: shortMaterialLabel(tgt.label),
          rateText: e.note || formatRate(e.ratePerCycle, e.materialId, timeUnit),
          isCommon: COMMON_HUB_MATERIALS.has(tgt.id),
        });
      }
      // Show distinctive non-common byproducts first (e.g. 氯气 / 铁矿石 / 粘蛋白 / 化石), then common outputs (氢气 / CO2 / 蛋壳)
      byproductTags.sort((a, b) => Number(a.isCommon) - Number(b.isCommon));

      const inEdges = fullIn.get(node.id) || [];
      for (const e of inEdges) {
        if (e.relation !== 'consumes') continue;
        const src = fullNodeMap.get(e.source);
        if (!src || src.type !== 'material') continue;
        if (renderedIdSet.has(src.id)) continue;
        if (!isPortizedMaterial(src.id)) continue;
        if (seenInput.has(src.id)) continue;
        seenInput.add(src.id);
        commonInputPorts.push({
          nodeId: src.id,
          materialId: e.materialId,
          label: shortMaterialLabel(src.label),
          rateText: e.note || formatRate(e.ratePerCycle, e.materialId, timeUnit),
          isCommon: true,
        });
      }
    }

    // Collect unexpanded upstream & downstream neighbors (prefer preset pool; fallback to full enabled DLC pool)
    const upCandidates: string[] = [];
    const downCandidates: string[] = [];
    const upSeen = new Set<string>();
    const downSeen = new Set<string>();

    const collectNeighbors = (edges: WikiGraphEdge[], dir: 'up' | 'down', nodeLookup: Map<string, WikiGraphNode>) => {
      for (const e of edges) {
        const nbId = dir === 'up' ? e.source : e.target;
        if (nbId === node.id || renderedIdSet.has(nbId)) continue;
        if (!nodeLookup.has(nbId)) continue;
        if (isPortizedMaterial(nbId)) continue;
        if (dir === 'up') {
          if (!upSeen.has(nbId)) {
            upSeen.add(nbId);
            upCandidates.push(nbId);
          }
        } else {
          if (!downSeen.has(nbId)) {
            downSeen.add(nbId);
            downCandidates.push(nbId);
          }
        }
      }
    };

    collectNeighbors(poolIn.get(node.id) || [], 'up', poolNodeMap);
    collectNeighbors(poolOut.get(node.id) || [], 'down', poolNodeMap);

    // If node is outside the narrow preset pool (e.g. brought in via byproduct exploration) or has 0 pool neighbors,
    // allow expanding from the full enabled-DLC dataset as well!
    if (upCandidates.length === 0) {
      collectNeighbors(fullIn.get(node.id) || [], 'up', fullNodeMap);
    }
    if (downCandidates.length === 0) {
      collectNeighbors(fullOut.get(node.id) || [], 'down', fullNodeMap);
    }

    // Can collapse upstream if at least one direct rendered upstream node is a non-root leaf only feeding this node
    const curUp = renderedIn.get(node.id) || new Set<string>();
    let canCollapseUp = false;
    for (const u of curUp) {
      if (rootAnchorIds.has(u)) continue;
      const uOut = renderedOut.get(u) || new Set<string>();
      if (uOut.size <= 1) {
        canCollapseUp = true;
        break;
      }
    }

    const curDown = renderedOut.get(node.id) || new Set<string>();
    let canCollapseDown = false;
    for (const v of curDown) {
      if (rootAnchorIds.has(v)) continue;
      const vIn = renderedIn.get(v) || new Set<string>();
      if (vIn.size <= 1) {
        canCollapseDown = true;
        break;
      }
    }

    let cardHeight = GRAPH_BASE_H;
    if (byproductTags.length > 0) cardHeight += 24;
    if (commonInputPorts.length > 0) cardHeight += 22;

    metaMap.set(node.id, {
      byproductTags,
      commonInputPorts,
      unexpandedUpIds: upCandidates,
      unexpandedDownIds: downCandidates,
      canCollapseUp,
      canCollapseDown,
      cardHeight,
    });
  }

  return metaMap;
}

/**
 * Click-to-Explore a Byproduct (or Portized Common Material):
 * Materializes the material onto the canvas AND simultaneously expands up to `maxPerSide`
 * downstream uses (consumers/phase changes) AND up to `maxPerSide` alternative upstream sources
 * (producers excluding the originating converter), prioritizing the active preset pool and
 * supplementing from the full enabled-DLC dataset.
 */
export function computeByproductExploration(params: {
  materialNodeId: string;
  sourceConverterId?: string;
  currentVisibleIds: ReadonlySet<string>;
  poolNodes: WikiGraphNode[];
  poolEdges: WikiGraphEdge[];
  fullDlcNodes: WikiGraphNode[];
  fullDlcEdges: WikiGraphEdge[];
  maxPerSide?: number;
}): {
  nextVisibleIds: Set<string>;
  addedUpstream: string[];
  addedDownstream: string[];
} {
  const {
    materialNodeId,
    sourceConverterId,
    currentVisibleIds,
    poolNodes,
    poolEdges,
    fullDlcNodes,
    fullDlcEdges,
    maxPerSide = 4,
  } = params;

  const poolIdSet = new Set(poolNodes.map((n) => n.id));
  const fullNodeMap = new Map(fullDlcNodes.map((n) => [n.id, n]));
  const nextVisible = new Set<string>(currentVisibleIds);
  nextVisible.add(materialNodeId);
  if (sourceConverterId && fullNodeMap.has(sourceConverterId)) {
    nextVisible.add(sourceConverterId);
  }

  // Rank candidates: items in current preset pool first, then buildings/critters/plants/geysers over raw materials, then higher flow rate
  const typeScore = (id: string) => {
    const n = fullNodeMap.get(id);
    if (!n) return 0;
    if (n.type === 'building') return 5;
    if (n.type === 'critter') return 4;
    if (n.type === 'plant') return 3;
    if (n.type === 'geyser') return 2;
    return 1;
  };

  // 1. Downstream uses (consumes / phase_change / grazes)
  const rawDownEdges = [...poolEdges, ...fullDlcEdges].filter(
    (e) =>
      e.source === materialNodeId &&
      e.target !== materialNodeId &&
      fullNodeMap.has(e.target),
  );
  const downMap = new Map<string, { id: string; inPool: boolean; score: number; rate: number }>();
  for (const e of rawDownEdges) {
    if (nextVisible.has(e.target)) continue;
    const prev = downMap.get(e.target);
    const inPool = poolIdSet.has(e.target);
    if (!prev || (inPool && !prev.inPool) || e.ratePerCycle > prev.rate) {
      downMap.set(e.target, {
        id: e.target,
        inPool,
        score: typeScore(e.target),
        rate: e.ratePerCycle,
      });
    }
  }
  const sortedDown = Array.from(downMap.values())
    .sort(
      (a, b) =>
        Number(b.inPool) - Number(a.inPool) || b.score - a.score || b.rate - a.rate,
    )
    .slice(0, maxPerSide)
    .map((x) => x.id);

  // 2. Alternative upstream sources (produces / phase_change targeting materialNodeId)
  const rawUpEdges = [...poolEdges, ...fullDlcEdges].filter(
    (e) =>
      e.target === materialNodeId &&
      e.source !== materialNodeId &&
      e.source !== sourceConverterId &&
      fullNodeMap.has(e.source),
  );
  const upMap = new Map<string, { id: string; inPool: boolean; score: number; rate: number }>();
  for (const e of rawUpEdges) {
    if (nextVisible.has(e.source)) continue;
    const prev = upMap.get(e.source);
    const inPool = poolIdSet.has(e.source);
    if (!prev || (inPool && !prev.inPool) || e.ratePerCycle > prev.rate) {
      upMap.set(e.source, {
        id: e.source,
        inPool,
        score: typeScore(e.source),
        rate: e.ratePerCycle,
      });
    }
  }
  const sortedUp = Array.from(upMap.values())
    .sort(
      (a, b) =>
        Number(b.inPool) - Number(a.inPool) || b.score - a.score || b.rate - a.rate,
    )
    .slice(0, maxPerSide)
    .map((x) => x.id);

  for (const id of sortedDown) nextVisible.add(id);
  for (const id of sortedUp) nextVisible.add(id);

  return {
    nextVisibleIds: nextVisible,
    addedUpstream: sortedUp,
    addedDownstream: sortedDown,
  };
}

/**
 * Collapse exclusive leaf branches on the upstream or downstream side of a node.
 */
export function computeDirectionCollapse(
  nodeId: string,
  direction: 'up' | 'down',
  currentVisibleIds: ReadonlySet<string>,
  rootAnchorIds: ReadonlySet<string>,
  renderedEdges: WikiGraphEdge[],
): Set<string> {
  const next = new Set<string>(currentVisibleIds);
  const inCount = new Map<string, Set<string>>();
  const outCount = new Map<string, Set<string>>();
  for (const e of renderedEdges) {
    if (!outCount.has(e.source)) outCount.set(e.source, new Set());
    outCount.get(e.source)!.add(e.target);
    if (!inCount.has(e.target)) inCount.set(e.target, new Set());
    inCount.get(e.target)!.add(e.source);
  }

  // BFS peel nodes exclusively attached to `nodeId` on the requested side (up to 2 hops)
  const frontier =
    direction === 'up'
      ? Array.from(inCount.get(nodeId) || [])
      : Array.from(outCount.get(nodeId) || []);

  const toRemove = new Set<string>();
  for (const candidate of frontier) {
    if (candidate === nodeId || rootAnchorIds.has(candidate)) continue;
    const otherLinks =
      direction === 'up'
        ? Array.from(outCount.get(candidate) || []).filter((x) => x !== nodeId && !toRemove.has(x))
        : Array.from(inCount.get(candidate) || []).filter((x) => x !== nodeId && !toRemove.has(x));
    if (otherLinks.length === 0) {
      toRemove.add(candidate);
    }
  }

  for (const id of toRemove) {
    next.delete(id);
  }
  return next;
}

/**
 * Sugiyama-inspired Crossing-Minimized Barycenter Layered Layout with Dynamic Card Heights:
 * 1. Cycle-safe topological longest-path column assignment (0..10).
 * 2. 6 alternating left-to-right & right-to-left Barycenter sweeps to minimize edge crossings.
 * 3. Dynamic-height vertical packing + neighbor Y-alignment so connected nodes sit horizontally across.
 */
export function computeBarycenterLayout(
  nodes: WikiGraphNode[],
  edges: WikiGraphEdge[],
  cardMetaMap: Map<string, NodeCardMeta>,
  prevPositions?: Map<string, PositionedGraphNode>,
): { positions: Map<string, PositionedGraphNode>; width: number; height: number } {
  const idSet = new Set(nodes.map((n) => n.id));
  const hasPrevContext = Boolean(
    prevPositions &&
      prevPositions.size > 0 &&
      nodes.some((n) => prevPositions.has(n.id)),
  );

  const outAdj = new Map<string, string[]>();
  const inAdj = new Map<string, string[]>();
  for (const n of nodes) {
    outAdj.set(n.id, []);
    inAdj.set(n.id, []);
  }
  for (const e of edges) {
    if (!idSet.has(e.source) || !idSet.has(e.target) || e.source === e.target) continue;
    outAdj.get(e.source)!.push(e.target);
    inAdj.get(e.target)!.push(e.source);
  }

  // 1. Break cycles via DFS to get clean DAG edges for column layering
  const dfsState = new Map<string, 0 | 1 | 2>(); // 0=unvisited, 1=stack, 2=done
  const dagOut = new Map<string, string[]>();
  const dagInDeg = new Map<string, number>();
  for (const n of nodes) {
    dfsState.set(n.id, 0);
    dagOut.set(n.id, []);
    dagInDeg.set(n.id, 0);
  }

  // Start DFS from geysers & zero-indegree sources first for natural left-to-right flow
  const startOrder = [...nodes].sort((a, b) => {
    const degA = (inAdj.get(a.id) || []).length;
    const degB = (inAdj.get(b.id) || []).length;
    const gA = a.type === 'geyser' ? -1 : 0;
    const gB = b.type === 'geyser' ? -1 : 0;
    const prevColA = prevPositions?.get(a.id)?.col ?? 999;
    const prevColB = prevPositions?.get(b.id)?.col ?? 999;
    return (
      gA - gB ||
      degA - degB ||
      prevColA - prevColB ||
      a.label.localeCompare(b.label, 'zh-CN')
    );
  });

  const dfs = (u: string) => {
    dfsState.set(u, 1);
    for (const v of outAdj.get(u) || []) {
      const st = dfsState.get(v) || 0;
      if (st === 1) continue; // back-edge (cycle), skip for layering
      dagOut.get(u)!.push(v);
      dagInDeg.set(v, (dagInDeg.get(v) || 0) + 1);
      if (st === 0) dfs(v);
    }
    dfsState.set(u, 2);
  };
  for (const n of startOrder) {
    if (dfsState.get(n.id) === 0) dfs(n.id);
  }

  // Topological longest-path column assignment
  const colMap = new Map<string, number>();
  const queue: string[] = [];
  for (const n of startOrder) {
    if ((dagInDeg.get(n.id) || 0) === 0) {
      colMap.set(n.id, 0);
      queue.push(n.id);
    }
  }

  while (queue.length > 0) {
    const u = queue.shift()!;
    const uCol = colMap.get(u) || 0;
    for (const v of dagOut.get(u) || []) {
      const nextCol = Math.min(10, uCol + 1);
      if ((colMap.get(v) || 0) < nextCol) {
        colMap.set(v, nextCol);
      }
      const rem = (dagInDeg.get(v) || 1) - 1;
      dagInDeg.set(v, rem);
      if (rem <= 0) {
        queue.push(v);
      }
    }
  }

  for (const n of nodes) {
    if (!colMap.has(n.id)) colMap.set(n.id, 0);
  }

  // Pull isolated source nodes closer to their first downstream neighbor so lines stay short!
  for (const n of nodes) {
    const ins = inAdj.get(n.id) || [];
    const outs = outAdj.get(n.id) || [];
    if (ins.length === 0 && outs.length > 0) {
      let minChildCol = Infinity;
      for (const v of outs) {
        const c = colMap.get(v) ?? 0;
        if (c > 0 && c < minChildCol) minChildCol = c;
      }
      if (minChildCol !== Infinity && minChildCol > 1) {
        colMap.set(n.id, minChildCol - 1);
      }
    }
  }

  // Normalize columns to start at 0 with no empty gaps
  const usedCols = Array.from(new Set(Array.from(colMap.values()))).sort((a, b) => a - b);
  const colCompact = new Map<number, number>(usedCols.map((c, idx) => [c, idx]));
  const columns: WikiGraphNode[][] = usedCols.map(() => []);
  for (const n of nodes) {
    const c = colCompact.get(colMap.get(n.id) || 0) || 0;
    colMap.set(n.id, c);
    columns[c].push(n);
  }

  // Compute preferred vertical anchor Y for every node when incremental prevPositions exists:
  // - Existing nodes keep their exact previous center Y so sibling nodes NEVER randomly jump/shuffle!
  // - Newly added nodes inherit the average previous center Y of their connected existing neighbors!
  const getPreferredY = (n: WikiGraphNode): number | null => {
    if (!prevPositions) return null;
    const prev = prevPositions.get(n.id);
    if (prev) return prev.y + prev.h / 2;
    const neighbors = [...(inAdj.get(n.id) || []), ...(outAdj.get(n.id) || [])];
    let sum = 0;
    let cnt = 0;
    for (const nb of neighbors) {
      const nbPrev = prevPositions.get(nb);
      if (nbPrev) {
        sum += nbPrev.y + nbPrev.h / 2;
        cnt++;
      }
    }
    return cnt > 0 ? sum / cnt : null;
  };

  // Initial deterministic sort per column (preserving existing relative vertical order when expanding!)
  for (const colNodes of columns) {
    if (hasPrevContext) {
      colNodes.sort((a, b) => {
        const ya = getPreferredY(a);
        const yb = getPreferredY(b);
        if (ya !== null && yb !== null && Math.abs(ya - yb) > 1) {
          return ya - yb;
        }
        if (ya !== null && yb === null) return -1;
        if (ya === null && yb !== null) return 1;
        return a.type.localeCompare(b.type) || a.label.localeCompare(b.label, 'zh-CN');
      });
    } else {
      colNodes.sort(
        (a, b) =>
          a.type.localeCompare(b.type) || a.label.localeCompare(b.label, 'zh-CN'),
      );
    }
  }

  // 2. Barycenter sweeps to reduce edge crossings.
  // When expanding incrementally (hasPrevContext), keep existing nodes' relative column order locked
  // and only settle newly-added nodes cleanly next to their parent/child!
  const orderIndex = new Map<string, number>();
  const syncOrderIndex = () => {
    for (const colNodes of columns) {
      colNodes.forEach((n, idx) => orderIndex.set(n.id, idx));
    }
  };
  syncOrderIndex();

  const sweepCount = hasPrevContext ? 2 : 6;
  for (let sweep = 0; sweep < sweepCount; sweep++) {
    const forward = sweep % 2 === 0;
    const startCol = forward ? 1 : columns.length - 2;
    const endCol = forward ? columns.length : -1;
    const step = forward ? 1 : -1;

    for (let c = startCol; c !== endCol; c += step) {
      const colNodes = columns[c];
      if (!colNodes || colNodes.length <= 1) continue;
      const scored = colNodes.map((n, origIdx) => {
        const isExisting = Boolean(hasPrevContext && prevPositions?.has(n.id));
        const neighbors = forward ? inAdj.get(n.id) || [] : outAdj.get(n.id) || [];
        let sum = 0;
        let cnt = 0;
        for (const nb of neighbors) {
          const nbCol = colMap.get(nb);
          if (nbCol !== undefined && (forward ? nbCol < c : nbCol > c)) {
            const idx = orderIndex.get(nb);
            if (idx !== undefined) {
              const nbColLen = Math.max(1, columns[nbCol].length);
              sum += (idx + 0.5) / nbColLen;
              cnt++;
            }
          }
        }
        const origNorm = (origIdx + 0.5) / colNodes.length;
        // Existing nodes retain strong positional inertia so they don't jump around when expanding!
        const bary = isExisting
          ? origNorm
          : cnt > 0
            ? sum / cnt
            : origNorm;
        return { node: n, bary, origIdx };
      });
      scored.sort((a, b) => a.bary - b.bary || a.origIdx - b.origIdx);
      columns[c] = scored.map((s) => s.node);
      columns[c].forEach((n, idx) => orderIndex.set(n.id, idx));
    }
  }

  // 3. Dynamic-height vertical packing + centered column layout
  const getH = (id: string) => cardMetaMap.get(id)?.cardHeight || GRAPH_BASE_H;

  const colHeights = columns.map((colNodes) => {
    if (colNodes.length === 0) return 0;
    return (
      colNodes.reduce((acc, n) => acc + getH(n.id), 0) +
      Math.max(0, colNodes.length - 1) * GRAPH_VERT_GAP
    );
  });

  const maxColHeight = Math.max(460, ...colHeights);
  const totalHeight = maxColHeight + 150;
  const totalWidth = Math.max(960, Math.max(1, columns.length) * GRAPH_COL_GAP + 140);

  const positions = new Map<string, PositionedGraphNode>();

  columns.forEach((colNodes, c) => {
    const colH = colHeights[c];
    let curY = Math.max(78, (totalHeight - colH) / 2);
    for (const node of colNodes) {
      const h = getH(node.id);
      positions.set(node.id, {
        node,
        x: 64 + c * GRAPH_COL_GAP,
        y: curY,
        w: GRAPH_NODE_W,
        h,
        col: c,
      });
      curY += h + GRAPH_VERT_GAP;
    }
  });

  // Gentle 2-pass Y-alignment toward neighbor centers (without violating minimum vertical gap)
  for (let pass = 0; pass < 2; pass++) {
    for (let c = 1; c < columns.length; c++) {
      const colNodes = columns[c];
      if (colNodes.length === 0) continue;
      const desired = colNodes.map((n) => {
        const pos = positions.get(n.id)!;
        const lefts = (inAdj.get(n.id) || []).filter((nb) => (colMap.get(nb) ?? 99) < c);
        if (lefts.length === 0) return pos.y;
        const avgCenterY =
          lefts.reduce((sum, nb) => {
            const p = positions.get(nb);
            return sum + (p ? p.y + p.h / 2 : pos.y + pos.h / 2);
          }, 0) / lefts.length;
        return Math.max(78, avgCenterY - pos.h / 2);
      });

      // Enforce top-down non-overlap
      for (let i = 0; i < colNodes.length; i++) {
        const pos = positions.get(colNodes[i].id)!;
        if (i === 0) {
          pos.y = desired[0];
        } else {
          const prevPos = positions.get(colNodes[i - 1].id)!;
          const minY = prevPos.y + prevPos.h + GRAPH_VERT_GAP;
          pos.y = Math.max(minY, desired[i]);
        }
      }
    }
  }

  // Recompute final bounding height after alignment pass
  let maxBottom = totalHeight;
  for (const pos of positions.values()) {
    if (pos.y + pos.h + 72 > maxBottom) {
      maxBottom = pos.y + pos.h + 72;
    }
  }

  return {
    positions,
    width: totalWidth,
    height: maxBottom,
  };
}

export function getNodeLabelShort(nodeId: string, nodeMap: Map<string, WikiGraphNode>): string {
  const n = nodeMap.get(nodeId);
  if (!n) return nodeId;
  return n.label.split('(')[0].trim();
}
