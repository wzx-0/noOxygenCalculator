import {
  ALL_BUILDING_MAP,
  getActiveBuildings,
  getActiveGeysers,
  getActiveMaterialMap,
  getActiveMaterials,
} from './activeCatalog';
import { CRITTERS } from './critters';
import { SHARED_CATALOG } from './sharedCatalog';
import {
  calculateGeyserMetrics,
  createDefaultGeyserInstance,
} from './geysers';
import {
  DlcId,
  GeyserInstance,
  TimeUnit,
  WikiGraphDataset,
  WikiGraphEdge,
  WikiGraphNode,
  WikiSubgraphPreset,
} from '../types/oni';
import { formatRate } from '../utils/calculations';
import {
  getBuildingDisplay,
  getCritterDisplay,
  getPlantDisplay,
} from '../utils/entityDisplay';

export interface EcoConverterSpec {
  id: string;
  type: 'plant';
  name: string;
  enName: string;
  dlc: DlcId;
  category: string;
  unitLabel: string;
  inputs: Array<{ materialId: string; amountPerCycle: number }>;
  outputs: Array<{ materialId: string; amountPerCycle: number }>;
  note: string;
  iconKey?: string;
  gamePrefabId?: string;
}

export const WIKI_PLANTS: EcoConverterSpec[] = SHARED_CATALOG.plants;

export const WIKI_PLANT_MAP: Record<string, EcoConverterSpec> = Object.fromEntries(
  WIKI_PLANTS.map((p) => [p.id, p]),
);

/**
 * Compile the full ONI Wiki Knowledge Graph dynamically from all verified dictionaries:
 * - 150+ Materials (gases, liquids, raw minerals, metal ores, refined metals, crops, Aquatic/DLC intermediates)
 * - 140+ Building Recipes & Thermal Processes & Logistics Utilities
 * - 61 Critter Species & Morphs (Base + all 5 DLCs, including all 9 Aquatic critters + Morb)
 * - 40 Plants (Base + Spaced Out + Frosty + Prehistoric + all 9 Aquatic 4-biome plants)
 * - 29 Geysers, Vents, Metal Volcanoes & Aquatic Springs/Fissures
 */
export function buildWikiGraphDataset(
  userGeysers?: GeyserInstance[],
  enabledDlcs?: DlcId[],
): WikiGraphDataset {
  const MATERIALS = getActiveMaterials(enabledDlcs);
  const MATERIAL_MAP = getActiveMaterialMap(enabledDlcs);
  const BUILDINGS = getActiveBuildings(enabledDlcs);
  const GEYSERS = getActiveGeysers(enabledDlcs);

  const nodes: WikiGraphNode[] = [];
  const edges: WikiGraphEdge[] = [];
  const nodeIds = new Set<string>();
  const edgeKeys = new Set<string>();

  const pushNode = (node: WikiGraphNode) => {
    if (!nodeIds.has(node.id)) {
      nodeIds.add(node.id);
      nodes.push(node);
    }
  };

  const pushEdge = (edge: WikiGraphEdge) => {
    const dedupeKey = `${edge.source}->${edge.target}:${edge.relation}:${edge.materialId}`;
    if (!edgeKeys.has(dedupeKey)) {
      edgeKeys.add(dedupeKey);
      edges.push(edge);
    }
  };

  // 1. Materials (Gases, Liquids, Raw Minerals, Metal Ores, Refined Metals, Crops, Specials)
  for (const m of MATERIALS) {
    pushNode({
      id: `mat:${m.id}`,
      type: 'material',
      label: m.name,
      enLabel: m.enName,
      dlc: m.dlc,
      category: m.category,
      wikiNote: m.hazardNote ? `${m.note || ''}（${m.hazardNote}）` : m.note,
      wikiUrl: `https://oxygennotincluded.wiki.gg/wiki/${encodeURIComponent(
        m.enName.split('(')[0].trim().replace(/\s+/g, '_'),
      )}`,
    });
  }

  // 2. Buildings (Active vanilla + DLC + optional Industrial Revolution)
  for (const b of BUILDINGS) {
    const bNodeId = `bld:${b.id}`;
    const bDisp = getBuildingDisplay(b);
    pushNode({
      id: bNodeId,
      type: 'building',
      label: bDisp.name,
      enLabel: bDisp.purpose || b.enName,
      dlc: b.dlc,
      category: b.category,
      unitLabel: '台',
      powerW: b.powerW,
      heatKdtu: b.heatKdtu,
      wikiNote: b.note,
      wikiUrl: `https://oxygennotincluded.wiki.gg/wiki/${encodeURIComponent(
        b.enName.split('(')[0].trim().replace(/\s+/g, '_'),
      )}`,
    });

    for (const inp of b.inputs) {
      if (MATERIAL_MAP[inp.materialId]) {
        pushEdge({
          id: `e:${inp.materialId}->${bNodeId}`,
          source: `mat:${inp.materialId}`,
          target: bNodeId,
          ratePerCycle: inp.amountPerCycle,
          materialId: inp.materialId,
          relation: 'consumes',
        });
      }
    }
    for (const out of b.outputs) {
      if (MATERIAL_MAP[out.materialId]) {
        pushEdge({
          id: `e:${bNodeId}->${out.materialId}`,
          source: bNodeId,
          target: `mat:${out.materialId}`,
          ratePerCycle: out.amountPerCycle,
          materialId: out.materialId,
          relation: 'produces',
        });
      }
    }
  }

  const enabledDlcSet = enabledDlcs ? new Set<DlcId>(enabledDlcs) : null;
  const isMatEnabled = (matId: string): boolean => {
    const m = MATERIAL_MAP[matId];
    if (!m) return false;
    if (!enabledDlcSet) return true;
    return enabledDlcSet.has(m.dlc);
  };

  // 3. Critters (All 38 Species & Morphs — emitting ALL diet inputs & outputs!)
  for (const c of CRITTERS) {
    const cNodeId = `crt:${c.id}`;
    const cDisp = getCritterDisplay(c);
    const fmtCycle = (v: number) =>
      Math.abs(v - Math.round(v)) < 0.05 ? String(Math.round(v)) : v.toFixed(1);
    const eggNote =
      c.eggsPerCycleHappy > 0
        ? `产蛋周期：满幸福每 ${fmtCycle(1 / c.eggsPerCycleHappy)} 周期/枚（野生每 ${fmtCycle(1 / Math.max(0.0001, c.eggsPerCycleWild))} 周期/枚）`
        : '不产蛋';
    const baseNote = c.u60Note || c.diets[0]?.environmentNote || c.diets[0]?.label || '';
    pushNode({
      id: cNodeId,
      type: 'critter',
      label: cDisp.name,
      enLabel: cDisp.purpose || c.enName,
      dlc: c.dlc,
      category: c.isAquatic ? '水生小动物' : '陆生小动物',
      unitLabel: '只',
      wikiNote: `需空间 ${c.tilesPerCritter} 格/只 · ${eggNote}${baseNote ? `。${baseNote}` : ''}`,
      wikiUrl: `https://oxygennotincluded.wiki.gg/wiki/${encodeURIComponent(
        c.enName.split('/')[0].trim().replace(/\s+/g, '_'),
      )}`,
    });

    for (let dIdx = 0; dIdx < c.diets.length; dIdx++) {
      const diet = c.diets[dIdx];
      if (diet.dlc && enabledDlcSet && !enabledDlcSet.has(diet.dlc)) continue;
      const critterActive = !enabledDlcSet || enabledDlcSet.has(c.dlc);
      if (critterActive) {
        if (diet.input && !isMatEnabled(diet.input.materialId)) continue;
        if (diet.outputs.some((o) => !isMatEnabled(o.materialId))) continue;
      }
      if (diet.input && MATERIAL_MAP[diet.input.materialId]) {
        pushEdge({
          id: `e:${diet.input.materialId}->${cNodeId}:${dIdx}`,
          source: `mat:${diet.input.materialId}`,
          target: cNodeId,
          ratePerCycle: diet.input.amountPerCycle,
          materialId: diet.input.materialId,
          relation: 'consumes',
        });
      }
      for (const out of diet.outputs) {
        if (MATERIAL_MAP[out.materialId]) {
          pushEdge({
            id: `e:${cNodeId}->${out.materialId}:${dIdx}`,
            source: cNodeId,
            target: `mat:${out.materialId}`,
            ratePerCycle: out.amountPerCycle,
            materialId: out.materialId,
            relation: 'produces',
          });
        }
      }
    }

    if (c.shearingOutputs) {
      for (const sh of c.shearingOutputs) {
        if (MATERIAL_MAP[sh.materialId]) {
          pushEdge({
            id: `e:${cNodeId}->sh:${sh.materialId}`,
            source: cNodeId,
            target: `mat:${sh.materialId}`,
            ratePerCycle: sh.amountPerCycle,
            materialId: sh.materialId,
            relation: 'produces',
            note: `修剪/挤取 ${sh.amountPerCycle >= 1 ? `${sh.amountPerCycle}` : sh.amountPerCycle.toFixed(2)}`,
          });
        }
      }
    }
    if (c.eggsPerCycleHappy > 0 && c.meatKgPerDeath > 0) {
      const meatId =
        c.meatType === 'pacu_fillet'
          ? 'pacu_fillet'
          : c.meatType === 'tough_meat'
            ? 'tough_meat'
            : 'meat';
      if (MATERIAL_MAP[meatId]) {
        pushEdge({
          id: `e:${cNodeId}->meat:${meatId}`,
          source: cNodeId,
          target: `mat:${meatId}`,
          ratePerCycle: Number((c.eggsPerCycleHappy * c.meatKgPerDeath).toFixed(3)),
          materialId: meatId,
          relation: 'produces',
          note: meatId === 'tough_meat' ? '产硬肉' : meatId === 'pacu_fillet' ? '产鱼片' : '产肉',
        });
      }
    }
    if (c.eggsPerCycleHappy > 0 && c.eggShellKgPerEgg > 0) {
      pushEdge({
        id: `e:${cNodeId}->shell`,
        source: cNodeId,
        target: 'mat:egg_shell',
        ratePerCycle: Number((c.eggsPerCycleHappy * c.eggShellKgPerEgg).toFixed(3)),
        materialId: 'egg_shell',
        relation: 'produces',
        note: '蛋壳',
      });
    }
  }

  // 4. Plants (All 26 Plants)
  for (const p of WIKI_PLANTS) {
    const pNodeId = `plt:${p.id}`;
    const pDisp = getPlantDisplay(p);
    pushNode({
      id: pNodeId,
      type: 'plant',
      label: pDisp.name,
      enLabel: pDisp.purpose || p.enName,
      dlc: p.dlc,
      category: p.category,
      unitLabel: p.unitLabel,
      wikiNote: p.note,
      wikiUrl: `https://oxygennotincluded.wiki.gg/wiki/${encodeURIComponent(
        p.enName.split('(')[0].trim().replace(/\s+/g, '_'),
      )}`,
    });

    const plantActive = !enabledDlcSet || enabledDlcSet.has(p.dlc);
    for (const inp of p.inputs) {
      if (MATERIAL_MAP[inp.materialId] && (!plantActive || isMatEnabled(inp.materialId))) {
        pushEdge({
          id: `e:${inp.materialId}->${pNodeId}`,
          source: `mat:${inp.materialId}`,
          target: pNodeId,
          ratePerCycle: inp.amountPerCycle,
          materialId: inp.materialId,
          relation: 'consumes',
        });
      }
    }
    for (const out of p.outputs) {
      if (MATERIAL_MAP[out.materialId] && (!plantActive || isMatEnabled(out.materialId))) {
        pushEdge({
          id: `e:${pNodeId}->${out.materialId}`,
          source: pNodeId,
          target: `mat:${out.materialId}`,
          ratePerCycle: out.amountPerCycle,
          materialId: out.materialId,
          relation: 'produces',
        });
      }
    }
  }

  // 5. All 26 Wiki Geysers, Vents & Metal Volcanoes
  const userGeyserByType = new Map<string, GeyserInstance>();
  if (userGeysers) {
    for (const ug of userGeysers) {
      if (!userGeyserByType.has(ug.geyserId)) {
        userGeyserByType.set(ug.geyserId, ug);
      }
    }
  }

  for (const g of GEYSERS) {
    const gNodeId = `gey:${g.id}`;
    const custom = userGeyserByType.get(g.id);
    const inst = custom
      ? { ...custom, count: 1 }
      : createDefaultGeyserInstance(g.id);
    const metrics = calculateGeyserMetrics(inst);
    const avgKgPerCycle = metrics ? Number(metrics.overallKgPerCycle.toFixed(1)) : 180;

    pushNode({
      id: gNodeId,
      type: 'geyser',
      label:
        custom && metrics && metrics.geotunerCount > 0
          ? `${g.name} (${metrics.geotunerCount}调谐)`
          : custom
            ? `${g.name} (已分析)`
            : g.name,
      enLabel: g.enName,
      dlc: g.dlc,
      category:
        g.category === 'metal_volcano'
          ? '金属火山'
          : g.category === 'water'
            ? '水源间歇泉'
            : g.category === 'gas'
              ? '气体喷孔'
              : '火山/油硫泉',
      unitLabel: '座',
      powerW: metrics && metrics.estimatedTurbineW > 50 ? -Math.round(metrics.estimatedTurbineW) : 0,
      heatKdtu: metrics ? Number(metrics.extractableHeatKdtu.toFixed(1)) : 0,
      wikiNote: `${g.note}（全周期均值 ${avgKgPerCycle} kg/周期，喷出温度 ${metrics ? metrics.tunedTempC : g.outputTempC}°C${
        metrics && metrics.geotunerCount > 0
          ? `，已启用 ${metrics.geotunerCount} 台地热调谐 +${metrics.geotunerCount * 20}%`
          : '，可配 0~5 台地质调谐仪最高 +100% 增产'
      }）`,
      wikiUrl: `https://oxygennotincluded.wiki.gg/wiki/${encodeURIComponent(
        g.enName.replace(/\s+/g, '_'),
      )}`,
    });

    if (MATERIAL_MAP[g.outputMaterialId] && avgKgPerCycle > 0) {
      pushEdge({
        id: `e:${gNodeId}->${g.outputMaterialId}`,
        source: gNodeId,
        target: `mat:${g.outputMaterialId}`,
        ratePerCycle: avgKgPerCycle,
        materialId: g.outputMaterialId,
        relation: 'produces',
        note: g.twoStageDrill ? g.twoStageDrill.stage1Label : undefined,
      });
    }
    if (
      metrics &&
      metrics.secondaryOutputMaterialId &&
      metrics.secondaryOutputKgPerCycle > 0 &&
      MATERIAL_MAP[metrics.secondaryOutputMaterialId]
    ) {
      pushEdge({
        id: `e:${gNodeId}->${metrics.secondaryOutputMaterialId}:drill`,
        source: gNodeId,
        target: `mat:${metrics.secondaryOutputMaterialId}`,
        ratePerCycle: Number(metrics.secondaryOutputKgPerCycle.toFixed(1)),
        materialId: metrics.secondaryOutputMaterialId,
        relation: 'produces',
        note: g.twoStageDrill?.stage2Label || '钻机破除产出',
      });
    }
    if (
      metrics &&
      metrics.drillInputMaterialId &&
      metrics.drillInputKgPerCycle > 0 &&
      MATERIAL_MAP[metrics.drillInputMaterialId]
    ) {
      pushEdge({
        id: `e:${metrics.drillInputMaterialId}->${gNodeId}:drill`,
        source: `mat:${metrics.drillInputMaterialId}`,
        target: gNodeId,
        ratePerCycle: Number(metrics.drillInputKgPerCycle.toFixed(1)),
        materialId: metrics.drillInputMaterialId,
        relation: 'consumes',
        note: `${g.twoStageDrill?.drillBuildingName || '海洋钻机'}钻破耗材`,
      });
    }
  }

  // 6. Complete Ecological Grazing, Phase Change & Critter Morph Evolution Links (SSOT from shared/catalog.json)
  const extraLinks = SHARED_CATALOG.graphExtraLinks || [];

  const nodeByIdForExtra = new Map(nodes.map((n) => [n.id, n]));
  for (const l of extraLinks) {
    if (nodeIds.has(l.source) && nodeIds.has(l.target)) {
      if (enabledDlcSet) {
        const sn = nodeByIdForExtra.get(l.source);
        const tn = nodeByIdForExtra.get(l.target);
        if (sn && tn) {
          const sOn = enabledDlcSet.has(sn.dlc);
          const tOn = enabledDlcSet.has(tn.dlc);
          if (sOn !== tOn) continue;
        }
      }
      pushEdge({
        id: `ex:${l.source}->${l.target}:${l.relation}`,
        ...l,
      });
    }
  }

  return {
    schemaVersion: '2.0.0',
    gameVersion: 'Oxygen Not Included U60 + All 5 DLCs (Complete Wiki)',
    generatedAt: '2026-11-29',
    sourceWiki: 'https://oxygennotincluded.wiki.gg',
    nodes,
    edges,
  };
}

const _BASE_GRAPH_FOR_PRESETS = buildWikiGraphDataset(undefined, [
  'base',
  'spaced_out',
  'frosty',
  'bionic',
  'prehistoric',
  'aquatic',
  'industrial_rev',
]);

/**
 * Automatically collect 100% of all nodes introduced by a specific DLC
 * (all machines/buildings, critters & morphs, plants, geysers/volcanoes, and materials),
 * plus all directly connected I/O material nodes (and phase-change/evolution neighbors),
 * plus curated cross-DLC bridge nodes so each single-DLC Full-Route Preset has zero omissions.
 */
function buildDlcFullRouteNodeIds(dlc: DlcId, bridgeNodeIds: string[] = []): string[] {
  const idSet = new Set<string>();
  const nodeMap = new Map(_BASE_GRAPH_FOR_PRESETS.nodes.map((n) => [n.id, n]));

  for (const n of _BASE_GRAPH_FOR_PRESETS.nodes) {
    if (n.dlc === dlc) {
      idSet.add(n.id);
    }
  }

  const ownSet = new Set(idSet);
  for (const e of _BASE_GRAPH_FOR_PRESETS.edges) {
    if (ownSet.has(e.source)) {
      const t = nodeMap.get(e.target);
      if (t && (t.type === 'material' || t.dlc === dlc)) {
        idSet.add(t.id);
      }
    }
    if (ownSet.has(e.target)) {
      const s = nodeMap.get(e.source);
      if (s && (s.type === 'material' || s.dlc === dlc)) {
        idSet.add(s.id);
      }
    }
  }

  for (const bId of bridgeNodeIds) {
    if (nodeMap.has(bId)) {
      idSet.add(bId);
    }
  }

  return Array.from(idSet);
}

export const DLC_FULL_ROUTE_SHORTCUTS = SHARED_CATALOG.dlcRouteShortcuts;

export const COMMON_HUB_MATERIALS: ReadonlySet<string> = new Set([
  'mat:water',
  'mat:polluted_water',
  'mat:steam',
  'mat:salt_water',
  'mat:brine',
  'mat:oxygen',
  'mat:polluted_oxygen',
  'mat:carbon_dioxide',
  'mat:hydrogen',
  'mat:sand',
  'mat:dirt',
  'mat:polluted_dirt',
  'mat:salt',
  'mat:igneous_rock',
  'mat:sedimentary_rock',
  'mat:meat',
  'mat:egg_shell',
  'mat:food_kcal',
  'mat:plant_husk',
  'mat:refined_metal',
]);

export const WIKI_SUBGRAPH_PRESETS: WikiSubgraphPreset[] = SHARED_CATALOG.wikiSubgraphPresets;

export type EgoDirection = 'both' | 'upstream' | 'downstream';

/**
 * Extract a causal multi-hop subgraph around one or more focus nodes from the full dataset.
 * Uses directional BFS (upstream follows target<-source; downstream follows source->target)
 * so 3~6 hop chains trace real supply & consumption chains cleanly without sibling hub explosion.
 */
export function extractEgoSubgraph(
  dataset: WikiGraphDataset,
  focusNodeIds: string | string[],
  depth: number,
  enabledDlcs: DlcId[],
  respectDlc: boolean,
  direction: EgoDirection = 'both',
  maxNodes = 120,
): { nodes: WikiGraphNode[]; edges: WikiGraphEdge[]; truncated: boolean } {
  const nodeMap = new Map(dataset.nodes.map((n) => [n.id, n]));
  const allowedEdges = dataset.edges.filter((e) => {
    const s = nodeMap.get(e.source);
    const t = nodeMap.get(e.target);
    if (!s || !t) return false;
    if (respectDlc && (!enabledDlcs.includes(s.dlc) || !enabledDlcs.includes(t.dlc))) {
      return false;
    }
    return true;
  });

  const inAdj = new Map<string, WikiGraphEdge[]>();
  const outAdj = new Map<string, WikiGraphEdge[]>();
  for (const e of allowedEdges) {
    const outList = outAdj.get(e.source);
    if (outList) outList.push(e);
    else outAdj.set(e.source, [e]);
    const inList = inAdj.get(e.target);
    if (inList) inList.push(e);
    else inAdj.set(e.target, [e]);
  }

  const seeds = (Array.isArray(focusNodeIds) ? focusNodeIds : [focusNodeIds]).filter((id) =>
    nodeMap.has(id),
  );
  const visited = new Set<string>(seeds);
  const includedEdgeIds = new Set<string>();
  let upFrontier = new Set<string>(seeds);
  let downFrontier = new Set<string>(seeds);
  let truncated = false;

  const clampedDepth = Math.max(1, Math.min(6, Math.round(depth)));

  for (let step = 0; step < clampedDepth; step++) {
    const nextUp = new Set<string>();
    const nextDown = new Set<string>();

    if (direction === 'both' || direction === 'upstream') {
      for (const cur of upFrontier) {
        const edges = inAdj.get(cur) || [];
        for (const e of edges) {
          if (visited.has(e.source)) {
            includedEdgeIds.add(e.id);
            continue;
          }
          if (visited.size >= maxNodes) {
            truncated = true;
            break;
          }
          visited.add(e.source);
          includedEdgeIds.add(e.id);
          nextUp.add(e.source);
        }
        if (truncated) break;
      }
    }

    if (!truncated && (direction === 'both' || direction === 'downstream')) {
      for (const cur of downFrontier) {
        const edges = outAdj.get(cur) || [];
        for (const e of edges) {
          if (visited.has(e.target)) {
            includedEdgeIds.add(e.id);
            continue;
          }
          if (visited.size >= maxNodes) {
            truncated = true;
            break;
          }
          visited.add(e.target);
          includedEdgeIds.add(e.id);
          nextDown.add(e.target);
        }
        if (truncated) break;
      }
    }

    upFrontier = nextUp;
    downFrontier = nextDown;
    if (truncated || (upFrontier.size === 0 && downFrontier.size === 0)) break;
  }

  const subNodes = Array.from(visited)
    .map((id) => nodeMap.get(id))
    .filter((n): n is WikiGraphNode => Boolean(n));
  const subEdges = allowedEdges.filter(
    (e) =>
      visited.has(e.source) &&
      visited.has(e.target) &&
      (clampedDepth <= 2 || includedEdgeIds.has(e.id)),
  );

  return { nodes: subNodes, edges: subEdges, truncated };
}

export interface ChainRatioStage {
  node: WikiGraphNode;
  exactCount: number;
  ceilCount: number;
  role: 'target' | 'upstream' | 'downstream';
  drivenByMaterialId: string;
  flowRatePerCycle: number;
  powerW: number;
  heatKdtu: number;
}

export interface RouteBranchChoice {
  materialNodeId: string;
  materialLabel: string;
  selectedConverterId: string;
  options: Array<{ converterId: string; label: string; type: WikiGraphNode['type']; ratePerCycle: number }>;
}

export interface ChainRatioAnalysis {
  targetNode: WikiGraphNode;
  targetRatePerCycle: number;
  direction: 'upstream' | 'downstream';
  stages: ChainRatioStage[];
  branchChoices: RouteBranchChoice[];
  netPowerW: number;
  netHeatKdtu: number;
  rawInputs: Array<{ materialId: string; amountPerCycle: number }>;
  finalOutputs: Array<{ materialId: string; amountPerCycle: number }>;
  netMaterialFlows: Array<{
    materialId: string;
    produced: number;
    consumed: number;
    net: number;
  }>;
  constructionBom: Array<{ materialId: string; amountKg: number }>;
}

/**
 * Interactive Module Chain Solver with selectable routes (Machine / Critter / Plant / Geyser).
 */
export function solveGraphChainRatios(
  poolNodes: WikiGraphNode[],
  poolEdges: WikiGraphEdge[],
  targetNodeId: string,
  targetRateOrCount: number,
  direction: 'upstream' | 'downstream',
  routeOverrides: Record<string, string> = {},
): ChainRatioAnalysis | null {
  const nodeMap = new Map(poolNodes.map((n) => [n.id, n]));
  const targetNode = nodeMap.get(targetNodeId);
  if (!targetNode || targetRateOrCount <= 0) return null;

  const converterDemands = new Map<
    string,
    {
      exactCount: number;
      role: 'target' | 'upstream' | 'downstream';
      drivenByMaterialId: string;
      flowRatePerCycle: number;
    }
  >();

  const branchChoicesMap = new Map<string, RouteBranchChoice>();
  const visitedConverters = new Set<string>();
  const visitedMaterials = new Set<string>();

  const propagateFromConverter = (
    convId: string,
    count: number,
    role: 'target' | 'upstream' | 'downstream',
    drivenByMat: string,
    flowRate: number,
    depth: number,
  ) => {
    if (depth > 6 || count <= 0.0001) return;
    const prev = converterDemands.get(convId);
    if (prev) {
      prev.exactCount += count;
      prev.flowRatePerCycle += flowRate;
    } else {
      converterDemands.set(convId, {
        exactCount: count,
        role,
        drivenByMaterialId: drivenByMat,
        flowRatePerCycle: flowRate,
      });
    }

    if (visitedConverters.has(convId)) return;
    visitedConverters.add(convId);

    if (direction === 'upstream') {
      const inEdges = poolEdges.filter(
        (e) => e.target === convId && (e.relation === 'consumes' || e.relation === 'grazes'),
      );
      // For critters with multiple alternative diets (e.g. Smooth Hatch 5 ores), pick only primary diet in solver to avoid summing 5 alternative feeds simultaneously!
      const isCritter = nodeMap.get(convId)?.type === 'critter';
      const effectiveInEdges = isCritter && inEdges.length > 1 ? [inEdges[0]] : inEdges;

      for (const inEdge of effectiveInEdges) {
        const neededAmount = inEdge.ratePerCycle * count;
        const srcNode = nodeMap.get(inEdge.source);
        if (!srcNode) continue;
        if (srcNode.type === 'material') {
          propagateMaterialUpstream(srcNode.id, neededAmount, depth + 1);
        } else {
          propagateFromConverter(
            srcNode.id,
            neededAmount,
            'upstream',
            inEdge.materialId,
            neededAmount,
            depth + 1,
          );
        }
      }
    } else {
      const outEdges = poolEdges.filter(
        (e) => e.source === convId && e.relation === 'produces',
      );
      for (const outEdge of outEdges) {
        const producedAmount = outEdge.ratePerCycle * count;
        const tgtNode = nodeMap.get(outEdge.target);
        if (tgtNode?.type === 'material') {
          propagateMaterialDownstream(tgtNode.id, producedAmount, depth + 1);
        }
      }
    }
  };

  const propagateMaterialUpstream = (matNodeId: string, neededRate: number, depth: number) => {
    if (depth > 6 || visitedMaterials.has(matNodeId)) return;
    visitedMaterials.add(matNodeId);

    const prodEdges = poolEdges.filter(
      (e) =>
        e.target === matNodeId &&
        e.relation === 'produces' &&
        nodeMap.get(e.source)?.type !== 'material',
    );
    if (prodEdges.length === 0) return;

    const priority: Record<string, number> = {
      building: 4,
      critter: 3,
      plant: 2,
      geyser: 1,
    };
    const sorted = [...prodEdges].sort((a, b) => {
      const na = nodeMap.get(a.source);
      const nb = nodeMap.get(b.source);
      const pDiff = (priority[nb?.type || ''] || 0) - (priority[na?.type || ''] || 0);
      return pDiff !== 0 ? pDiff : b.ratePerCycle - a.ratePerCycle;
    });

    const overrideId = routeOverrides[matNodeId];
    if (overrideId === '__RAW__') {
      const matNode = nodeMap.get(matNodeId);
      branchChoicesMap.set(matNodeId, {
        materialNodeId: matNodeId,
        materialLabel: matNode?.label || matNodeId,
        selectedConverterId: '__RAW__',
        options: sorted.map((e) => ({
          converterId: e.source,
          label: nodeMap.get(e.source)?.label || e.source,
          type: nodeMap.get(e.source)?.type || 'building',
          ratePerCycle: e.ratePerCycle,
        })),
      });
      return;
    }

    const chosen = sorted.find((e) => e.source === overrideId) || sorted[0];
    if (chosen.ratePerCycle <= 0) return;

    const matNode = nodeMap.get(matNodeId);
    branchChoicesMap.set(matNodeId, {
      materialNodeId: matNodeId,
      materialLabel: matNode?.label || matNodeId,
      selectedConverterId: chosen.source,
      options: sorted.map((e) => ({
        converterId: e.source,
        label: nodeMap.get(e.source)?.label || e.source,
        type: nodeMap.get(e.source)?.type || 'building',
        ratePerCycle: e.ratePerCycle,
      })),
    });

    const convCount = neededRate / chosen.ratePerCycle;
    propagateFromConverter(
      chosen.source,
      convCount,
      depth === 0 ? 'target' : 'upstream',
      chosen.materialId,
      neededRate,
      depth + 1,
    );
  };

  const propagateMaterialDownstream = (matNodeId: string, availRate: number, depth: number) => {
    if (depth > 6 || visitedMaterials.has(matNodeId)) return;
    visitedMaterials.add(matNodeId);

    const consEdges = poolEdges.filter(
      (e) =>
        e.source === matNodeId &&
        e.relation === 'consumes' &&
        nodeMap.get(e.target)?.type !== 'material',
    );
    if (consEdges.length === 0) return;

    const sorted = [...consEdges].sort((a, b) => b.ratePerCycle - a.ratePerCycle);
    const overrideId = routeOverrides[matNodeId];
    if (overrideId === '__RAW__') {
      const matNode = nodeMap.get(matNodeId);
      branchChoicesMap.set(matNodeId, {
        materialNodeId: matNodeId,
        materialLabel: matNode?.label || matNodeId,
        selectedConverterId: '__RAW__',
        options: sorted.map((e) => ({
          converterId: e.target,
          label: nodeMap.get(e.target)?.label || e.target,
          type: nodeMap.get(e.target)?.type || 'building',
          ratePerCycle: e.ratePerCycle,
        })),
      });
      return;
    }

    const chosen = sorted.find((e) => e.target === overrideId) || sorted[0];
    if (chosen.ratePerCycle <= 0) return;

    const matNode = nodeMap.get(matNodeId);
    branchChoicesMap.set(matNodeId, {
      materialNodeId: matNodeId,
      materialLabel: matNode?.label || matNodeId,
      selectedConverterId: chosen.target,
      options: sorted.map((e) => ({
        converterId: e.target,
        label: nodeMap.get(e.target)?.label || e.target,
        type: nodeMap.get(e.target)?.type || 'building',
        ratePerCycle: e.ratePerCycle,
      })),
    });

    const convCount = availRate / chosen.ratePerCycle;
    propagateFromConverter(
      chosen.target,
      convCount,
      depth === 0 ? 'target' : 'downstream',
      chosen.materialId,
      availRate,
      depth + 1,
    );
  };

  if (targetNode.type === 'material') {
    if (direction === 'upstream') {
      propagateMaterialUpstream(targetNode.id, targetRateOrCount, 0);
    } else {
      propagateMaterialDownstream(targetNode.id, targetRateOrCount, 0);
    }
  } else {
    propagateFromConverter(
      targetNode.id,
      targetRateOrCount,
      'target',
      targetNode.id,
      targetRateOrCount,
      0,
    );
  }

  const stages: ChainRatioStage[] = [];
  const matFlows = new Map<string, { prod: number; cons: number }>();
  const bomMap = new Map<string, number>();
  let netPowerW = 0;
  let netHeatKdtu = 0;

  for (const [convId, info] of converterDemands.entries()) {
    const node = nodeMap.get(convId);
    if (!node) continue;
    const powerW = -(node.powerW || 0) * info.exactCount;
    const heatKdtu = (node.heatKdtu || 0) * info.exactCount;
    netPowerW += powerW;
    netHeatKdtu += heatKdtu;

    const ceilCount = Math.ceil(info.exactCount);

    stages.push({
      node,
      exactCount: info.exactCount,
      ceilCount,
      role: info.role,
      drivenByMaterialId: info.drivenByMaterialId,
      flowRatePerCycle: info.flowRatePerCycle,
      powerW,
      heatKdtu,
    });

    if (node.type === 'building') {
      const bId = node.id.replace(/^bld:/, '');
      const recipe = ALL_BUILDING_MAP[bId];
      if (recipe) {
        for (const cm of recipe.construction ?? []) {
          bomMap.set(cm.materialId, (bomMap.get(cm.materialId) || 0) + cm.amountKg * ceilCount);
        }
      }
    }

    const isCritter = node.type === 'critter';
    const consEdgesForConv = poolEdges.filter(
      (e) => e.target === convId && e.relation === 'consumes',
    );
    const activeConsEdges =
      isCritter && consEdgesForConv.length > 1 ? [consEdgesForConv[0]] : consEdgesForConv;

    for (const e of activeConsEdges) {
      const cur = matFlows.get(e.materialId) || { prod: 0, cons: 0 };
      cur.cons += e.ratePerCycle * info.exactCount;
      matFlows.set(e.materialId, cur);
    }

    const prodEdgesForConv = poolEdges.filter(
      (e) => e.source === convId && e.relation === 'produces',
    );
    for (const e of prodEdgesForConv) {
      const cur = matFlows.get(e.materialId) || { prod: 0, cons: 0 };
      cur.prod += e.ratePerCycle * info.exactCount;
      matFlows.set(e.materialId, cur);
    }
  }

  const netMaterialFlows = Array.from(matFlows.entries())
    .map(([materialId, v]) => ({
      materialId,
      produced: v.prod,
      consumed: v.cons,
      net: v.prod - v.cons,
    }))
    .sort((a, b) => Math.abs(b.net) - Math.abs(a.net));

  const rawInputs = netMaterialFlows
    .filter((f) => f.net < -0.01)
    .map((f) => ({ materialId: f.materialId, amountPerCycle: Math.abs(f.net) }));

  const finalOutputs = netMaterialFlows
    .filter((f) => f.net > 0.01)
    .map((f) => ({ materialId: f.materialId, amountPerCycle: f.net }));

  const constructionBom = Array.from(bomMap.entries())
    .map(([materialId, amountKg]) => ({ materialId, amountKg }))
    .sort((a, b) => b.amountKg - a.amountKg);

  return {
    targetNode,
    targetRatePerCycle: targetRateOrCount,
    direction,
    stages,
    branchChoices: Array.from(branchChoicesMap.values()),
    netPowerW,
    netHeatKdtu,
    rawInputs,
    finalOutputs,
    netMaterialFlows,
    constructionBom,
  };
}

export function exportSubgraphMermaid(
  nodes: WikiGraphNode[],
  edges: WikiGraphEdge[],
  timeUnit: TimeUnit,
): string {
  const safeId = (id: string) => id.replace(/[^a-zA-Z0-9_]/g, '_');
  const lines = [
    'flowchart LR',
    '  classDef material fill:#122536,stroke:#00D2FF,color:#E6EDF5',
    '  classDef building fill:#2B2514,stroke:#FFD600,color:#E6EDF5',
    '  classDef critter fill:#122B20,stroke:#00E676,color:#E6EDF5',
    '  classDef plant fill:#132B2B,stroke:#2DD4BF,color:#E6EDF5',
    '  classDef geyser fill:#241B36,stroke:#A78BFA,color:#E6EDF5',
    '',
  ];

  for (const n of nodes) {
    const sid = safeId(n.id);
    const cleanLabel = n.label.replace(/"/g, "'");
    if (n.type === 'material') {
      lines.push(`  ${sid}(["${cleanLabel}"]):::material`);
    } else if (n.type === 'building') {
      lines.push(`  ${sid}["${cleanLabel}"]:::building`);
    } else if (n.type === 'critter') {
      lines.push(`  ${sid}{{"${cleanLabel}"}}:::critter`);
    } else if (n.type === 'plant') {
      lines.push(`  ${sid}[/"${cleanLabel}"/]:::plant`);
    } else {
      lines.push(`  ${sid}[("${cleanLabel}")]:::geyser`);
    }
  }

  lines.push('');
  for (const e of edges) {
    const label = e.note || formatRate(e.ratePerCycle, e.materialId, timeUnit);
    const arrow = e.relation === 'mutates' || e.relation === 'phase_change' ? '-.->' : '-->';
    lines.push(`  ${safeId(e.source)} ${arrow}|"${label}"| ${safeId(e.target)}`);
  }

  return lines.join('\n');
}

export function exportSubgraphDot(
  nodes: WikiGraphNode[],
  edges: WikiGraphEdge[],
  timeUnit: TimeUnit,
): string {
  const safeId = (id: string) => `"${id}"`;
  const colorMap: Record<WikiGraphNode['type'], string> = {
    material: '#00D2FF',
    building: '#FFD600',
    critter: '#00E676',
    plant: '#2DD4BF',
    geyser: '#A78BFA',
  };

  const lines = [
    'digraph ONI_U60_Wiki_Graph {',
    '  rankdir=LR;',
    '  bgcolor="#14181F";',
    '  node [style=filled, fillcolor="#1E242E", fontcolor="#E6EDF5", fontname="sans-serif", shape=box];',
    '  edge [color="#64748B", fontcolor="#94A3B8", fontsize=10];',
  ];

  for (const n of nodes) {
    lines.push(
      `  ${safeId(n.id)} [label="${n.label.replace(/"/g, "'")}", color="${colorMap[n.type]}"];`,
    );
  }

  for (const e of edges) {
    const label = e.note || formatRate(e.ratePerCycle, e.materialId, timeUnit);
    const style = e.relation === 'mutates' ? ', style=dashed, color="#F472B6"' : '';
    lines.push(`  ${safeId(e.source)} -> ${safeId(e.target)} [label="${label}"${style}];`);
  }

  lines.push('}');
  return lines.join('\n');
}

export function validateExternalGraphJson(
  raw: string,
): { ok: true; dataset: WikiGraphDataset } | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.nodes) || !Array.isArray(parsed.edges)) {
      return { ok: false, error: '外置关系导图 JSON 必须包含 nodes 和 edges 数组。' };
    }
    if (parsed.nodes.length === 0) {
      return { ok: false, error: 'nodes 数组不能为空。' };
    }
    return {
      ok: true,
      dataset: {
        schemaVersion: parsed.schemaVersion || '2.0.0',
        gameVersion: parsed.gameVersion || 'External Wiki Graph',
        generatedAt: parsed.generatedAt || new Date().toISOString().slice(0, 10),
        sourceWiki: parsed.sourceWiki || 'External JSON',
        nodes: parsed.nodes,
        edges: parsed.edges,
      },
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? `JSON 解析失败：${err.message}` : 'JSON 语法无效。',
    };
  }
}
