import { WIRE_TIER_SPECS } from '../../data/blueprintCatalog';
import {
  type BlueprintBuildingDef,
  type BlueprintDocument,
  DIR_E,
  DIR_N,
  DIR_S,
  DIR_W,
  type PowerCircuitInfo,
  type WireTierId,
} from '../../types/blueprint';
import { cellKey, getTransformedPorts, parseCellKey } from './geometry';

export interface BlueprintPowerAnalysis {
  circuits: PowerCircuitInfo[];
  /** Cell key "x,y" -> circuit index */
  cellToCircuitIndex: Record<string, number>;
  totalPeakLoadW: number;
  totalGenerationW: number;
  overloadedCircuitCount: number;
  mixedWireWarningCount: number;
}

const WIRE_TIERS_SET = new Set<string>([
  'wire_1kw',
  'wire_2kw',
  'wire_4kw_insulated',
  'heavi_20kw',
  'heavi_50kw',
]);

function isWireTier(v: string): v is WireTierId {
  return WIRE_TIERS_SET.has(v);
}

const BRIDGE_TIER_MAP: Record<string, WireTierId> = {
  wire_bridge_1kw: 'wire_1kw',
  wire_bridge_2kw: 'wire_2kw',
  wire_bridge_4kw: 'wire_4kw_insulated',
  heavi_joint_plate_20kw: 'heavi_20kw',
  heavi_joint_plate_50kw: 'heavi_50kw',
};

const DIR_OFFSETS: Array<{ dir: number; opp: number; dx: number; dy: number }> = [
  { dir: DIR_N, opp: DIR_S, dx: 0, dy: -1 },
  { dir: DIR_E, opp: DIR_W, dx: 1, dy: 0 },
  { dir: DIR_S, opp: DIR_N, dx: 0, dy: 1 },
  { dir: DIR_W, opp: DIR_E, dx: -1, dy: 0 },
];

/**
 * Analyze electrical circuits across all 5 wire tiers (1kW / 2kW / 4kW insulated / 20kW / 50kW).
 * - Respects wire bridges & heavi-watt joint plates as cross-tile conductors.
 * - Keeps primary (power_in) and secondary (power_out) sides of Power Transformers isolated!
 * - Flags both circuit overload (peakLoadW > minWireCapW) and mixed-wire bottlenecks
 *   (e.g., a 4kW insulated circuit accidentally containing a 1kW normal wire segment).
 */
export function analyzeBlueprintPower(
  doc: BlueprintDocument,
  defMap: Record<string, BlueprintBuildingDef>,
): BlueprintPowerAnalysis {
  const powerWires = doc.conduits.power || {};
  const adjacency = new Map<string, Set<string>>();
  const cellTiers = new Map<string, WireTierId[]>();

  const ensureNode = (k: string) => {
    if (!adjacency.has(k)) adjacency.set(k, new Set());
  };
  const addEdge = (a: string, b: string) => {
    ensureNode(a);
    ensureNode(b);
    adjacency.get(a)!.add(b);
    adjacency.get(b)!.add(a);
  };
  const recordTier = (k: string, tier: WireTierId) => {
    const arr = cellTiers.get(k);
    if (arr) arr.push(tier);
    else cellTiers.set(k, [tier]);
  };

  // 1. Add wire cells and their explicit NESW connections
  for (const [k, cell] of Object.entries(powerWires)) {
    ensureNode(k);
    if (isWireTier(cell.variant)) {
      recordTier(k, cell.variant);
    }
    const { x, y } = parseCellKey(k);
    for (const d of DIR_OFFSETS) {
      if ((cell.connections & d.dir) !== 0) {
        const nk = cellKey(x + d.dx, y + d.dy);
        if (powerWires[nk]) {
          addEdge(k, nk);
        }
      }
    }
  }

  // 2. Track building power ports, bridges, joint plates, and transformers
  interface PortAttachment {
    uid: string;
    def: BlueprintBuildingDef;
    portKind: 'power_in' | 'power_out' | 'power_joint';
  }
  const portAttachments = new Map<string, PortAttachment[]>();

  for (const inst of doc.buildings) {
    const def = defMap[inst.defId];
    if (!def) continue;
    const ports = getTransformedPorts(def, inst.x, inst.y, inst.rotation, inst.flippedX);

    // Wire bridges connect their 2 power endpoints directly across the gap
    if (def.objectLayer === 'bridge_power' && ports.length >= 2) {
      const ka = cellKey(ports[0].wx, ports[0].wy);
      const kb = cellKey(ports[1].wx, ports[1].wy);
      addEdge(ka, kb);
      const bTier = BRIDGE_TIER_MAP[def.id];
      if (bTier) {
        recordTier(ka, bTier);
        recordTier(kb, bTier);
      }
      continue;
    }

    // Heavi-Watt Joint Plate connects wire segments on opposite sides of the wall
    if (def.id === 'heavi_joint_plate_20kw' || def.id === 'heavi_joint_plate_50kw') {
      const k = cellKey(inst.x, inst.y);
      ensureNode(k);
      const jTier = BRIDGE_TIER_MAP[def.id];
      if (jTier) recordTier(k, jTier);
      for (const d of DIR_OFFSETS) {
        const nk = cellKey(inst.x + d.dx, inst.y + d.dy);
        if (powerWires[nk]) {
          addEdge(k, nk);
        }
      }
      continue;
    }

    // Power consumers, generators, batteries, and transformers attach to their port cells.
    // Note: Transformers intentionally do NOT bridge power_in to power_out!
    for (const p of ports) {
      if (p.kind === 'power_in' || p.kind === 'power_out' || p.kind === 'power_joint') {
        const pk = cellKey(p.wx, p.wy);
        const list = portAttachments.get(pk);
        const att: PortAttachment = { uid: inst.uid, def, portKind: p.kind };
        if (list) list.push(att);
        else portAttachments.set(pk, [att]);
      }
    }
  }

  // 3. Connected components via BFS
  const visited = new Set<string>();
  const circuits: PowerCircuitInfo[] = [];
  const cellToCircuitIndex: Record<string, number> = {};

  for (const startKey of adjacency.keys()) {
    if (visited.has(startKey)) continue;
    const queue = [startKey];
    visited.add(startKey);
    const componentKeys: string[] = [];
    let head = 0;
    while (head < queue.length) {
      const cur = queue[head++];
      componentKeys.push(cur);
      const neighbors = adjacency.get(cur);
      if (neighbors) {
        for (const n of neighbors) {
          if (!visited.has(n)) {
            visited.add(n);
            queue.push(n);
          }
        }
      }
    }

    let minWireCapW = Infinity;
    let maxWireCapW = 0;
    let minTier: WireTierId = 'wire_1kw';
    let wireCount = 0;
    let peakLoadW = 0;
    let generationW = 0;
    let transformerCapW: number | null = null;

    const seenConsumers = new Set<string>();
    const seenGenerators = new Set<string>();

    for (const ck of componentKeys) {
      if (powerWires[ck]) wireCount++;
      const tiers = cellTiers.get(ck);
      if (tiers) {
        for (const t of tiers) {
          const cap = WIRE_TIER_SPECS[t].maxWatts;
          if (cap < minWireCapW) {
            minWireCapW = cap;
            minTier = t;
          }
          if (cap > maxWireCapW) {
            maxWireCapW = cap;
          }
        }
      }

      const atts = portAttachments.get(ck);
      if (atts) {
        for (const att of atts) {
          if (att.def.transformerCapW) {
            // Transformer secondary side delivers power up to transformerCapW
            if (att.portKind === 'power_out') {
              transformerCapW = (transformerCapW ?? 0) + att.def.transformerCapW;
            }
            continue;
          }
          const pw = att.def.powerW ?? 0;
          if (pw > 0 && !seenConsumers.has(att.uid)) {
            seenConsumers.add(att.uid);
            peakLoadW += pw;
          } else if (pw < 0 && !seenGenerators.has(att.uid)) {
            seenGenerators.add(att.uid);
            generationW += Math.abs(pw);
          }
        }
      }
    }

    if (minWireCapW === Infinity) {
      minWireCapW = 1000;
      maxWireCapW = 1000;
    }

    const isOverloaded = peakLoadW > minWireCapW;
    const hasMixedWireBottleneck = maxWireCapW > minWireCapW;

    const warnings: string[] = [];
    if (isOverloaded) {
      warnings.push(
        `峰值负载 ${Math.round(peakLoadW)} W 超过回路最低线缆上限 ${minWireCapW.toLocaleString('en-US')} W（${WIRE_TIER_SPECS[minTier].shortName}）`,
      );
    }
    if (hasMixedWireBottleneck) {
      warnings.push(
        `存在混线瓶颈：回路混接了 ${WIRE_TIER_SPECS[minTier].shortName}，拉低整路至 ${minWireCapW / 1000} kW`,
      );
    }
    if (transformerCapW !== null && peakLoadW > transformerCapW && !isOverloaded) {
      warnings.push(
        `负载 ${Math.round(peakLoadW)} W 超过变压器额定输出 ${transformerCapW} W，可能掉电`,
      );
    }

    const cIdx = circuits.length;
    for (const ck of componentKeys) {
      cellToCircuitIndex[ck] = cIdx;
    }

    circuits.push({
      id: `circuit-${cIdx + 1}`,
      index: cIdx + 1,
      cells: componentKeys.map(parseCellKey),
      wireCount,
      minWireCapW,
      maxWireCapW,
      minTier,
      peakLoadW,
      generationW,
      transformerCapW,
      isOverloaded,
      hasMixedWireBottleneck,
      consumerBuildingUids: Array.from(seenConsumers),
      generatorBuildingUids: Array.from(seenGenerators),
      warningText: warnings.length > 0 ? warnings.join('；') : undefined,
    });
  }

  let totalPeakLoadW = 0;
  let totalGenerationW = 0;
  let overloadedCircuitCount = 0;
  let mixedWireWarningCount = 0;

  for (const c of circuits) {
    totalPeakLoadW += c.peakLoadW;
    totalGenerationW += c.generationW;
    if (c.isOverloaded) overloadedCircuitCount++;
    if (c.hasMixedWireBottleneck) mixedWireWarningCount++;
  }

  return {
    circuits,
    cellToCircuitIndex,
    totalPeakLoadW,
    totalGenerationW,
    overloadedCircuitCount,
    mixedWireWarningCount,
  };
}
