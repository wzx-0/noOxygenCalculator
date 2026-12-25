import {
  type BlueprintBuildingDef,
  type BlueprintConnectivityAudit,
  type BlueprintConnectivityIssue,
  type BlueprintDocument,
  type BlueprintPortKind,
  type ConduitLayerType,
  DIR_E,
  DIR_N,
  DIR_S,
  DIR_W,
} from '../../types/blueprint';
import {
  ALL_CONDUIT_LAYERS,
  cellKey,
  getTransformedPorts,
  parseCellKey,
} from './geometry';

const DIR_OFFSETS: Array<{ dir: number; opp: number; dx: number; dy: number }> = [
  { dir: DIR_N, opp: DIR_S, dx: 0, dy: -1 },
  { dir: DIR_E, opp: DIR_W, dx: 1, dy: 0 },
  { dir: DIR_S, opp: DIR_N, dx: 0, dy: 1 },
  { dir: DIR_W, opp: DIR_E, dx: -1, dy: 0 },
];

function portKindToLayer(kind: BlueprintPortKind): ConduitLayerType {
  if (kind === 'liquid_in' || kind === 'liquid_out') return 'liquid';
  if (kind === 'gas_in' || kind === 'gas_out') return 'gas';
  if (kind === 'power_in' || kind === 'power_out' || kind === 'power_joint') return 'power';
  if (kind === 'conveyor_in' || kind === 'conveyor_out') return 'conveyor';
  return 'automation';
}

function isInputPort(kind: BlueprintPortKind): boolean {
  return (
    kind === 'liquid_in' ||
    kind === 'gas_in' ||
    kind === 'power_in' ||
    kind === 'conveyor_in' ||
    kind === 'logic_in' ||
    kind === 'logic_reset'
  );
}

function isOutputPort(kind: BlueprintPortKind): boolean {
  return (
    kind === 'liquid_out' ||
    kind === 'gas_out' ||
    kind === 'power_out' ||
    kind === 'conveyor_out' ||
    kind === 'logic_out'
  );
}

function isBridgeForLayer(layer: ConduitLayerType, objectLayer: BlueprintBuildingDef['objectLayer']): boolean {
  return objectLayer === `bridge_${layer}`;
}

function shouldCheckAutomationPort(def: BlueprintBuildingDef): boolean {
  return (
    def.category === 'automation' ||
    def.objectLayer === 'logic_node' ||
    def.objectLayer === 'bridge_automation' ||
    def.objectLayer.startsWith('pipe_sensor_')
  );
}

const LAYER_DISPLAY_NAME: Record<ConduitLayerType, string> = {
  liquid: '液管',
  gas: '气管',
  power: '电线',
  automation: '信号线',
  conveyor: '轨道',
};

const PORT_DISPLAY_NAME: Record<BlueprintPortKind, string> = {
  liquid_in: '进液口(白)',
  liquid_out: '出液口(绿)',
  gas_in: '进气口(白)',
  gas_out: '出气口(绿)',
  power_in: '电源输入口',
  power_out: '发电输出口',
  power_joint: '高负荷接合口',
  logic_in: '信号输入口',
  logic_out: '信号输出口',
  logic_reset: '信号复位口',
  conveyor_in: '轨道输入口(白)',
  conveyor_out: '轨道输出口(绿)',
};

interface AttachedPortInfo {
  buildingUid: string;
  def: BlueprintBuildingDef;
  kind: BlueprintPortKind;
  wx: number;
  wy: number;
}

/**
 * Pure static topology auditor across all 5 conduit layers:
 * 1. Detects unconnected building ports (auto-skips optional automation ports on regular machines)
 * 2. Detects same-cell port overlaps across distinct buildings on the same layer
 * 3. Traces connected conduit components (jumping across bridges) to flag networks missing inputs or outputs
 */
export function analyzeBlueprintConnectivity(
  doc: BlueprintDocument,
  defMap: Record<string, BlueprintBuildingDef>,
): BlueprintConnectivityAudit {
  const issues: BlueprintConnectivityIssue[] = [];
  const countsByLayer: Record<ConduitLayerType, number> = {
    liquid: 0,
    gas: 0,
    power: 0,
    automation: 0,
    conveyor: 0,
  };
  const unconnectedPortKeysByLayer: Record<ConduitLayerType, string[]> = {
    liquid: [],
    gas: [],
    power: [],
    automation: [],
    conveyor: [],
  };

  const pushIssue = (issue: Omit<BlueprintConnectivityIssue, 'id'>) => {
    countsByLayer[issue.layer]++;
    issues.push({
      ...issue,
      id: `conn-${issue.layer}-${issues.length + 1}`,
    });
  };

  // Pre-collect ports per conduit layer
  const portsByLayerCell: Record<ConduitLayerType, Map<string, AttachedPortInfo[]>> = {
    liquid: new Map(),
    gas: new Map(),
    power: new Map(),
    automation: new Map(),
    conveyor: new Map(),
  };

  // Pre-collect bridges per layer (each bridge connects its input/output ports across a gap)
  interface BridgeAuditEntry {
    a: string;
    b: string;
    buildingUid: string;
    def: BlueprintBuildingDef;
    portA: { kind: BlueprintPortKind; wx: number; wy: number };
    portB: { kind: BlueprintPortKind; wx: number; wy: number };
  }
  const bridgeEdgesByLayer: Record<ConduitLayerType, BridgeAuditEntry[]> = {
    liquid: [],
    gas: [],
    power: [],
    automation: [],
    conveyor: [],
  };

  // Track cells occupied by heavi-watt joint plates for power connectivity
  const powerJointCells = new Set<string>();

  for (const inst of doc.buildings) {
    const def = defMap[inst.defId];
    if (!def || def.ports.length === 0) continue;
    const ports = getTransformedPorts(def, inst.x, inst.y, inst.rotation, inst.flippedX);

    if (def.id === 'heavi_joint_plate_20kw' || def.id === 'heavi_joint_plate_50kw') {
      powerJointCells.add(cellKey(inst.x, inst.y));
    }

    // Collect bridges as topological connectors (bridges themselves are pass-throughs, not sources/sinks)
    for (const layer of ALL_CONDUIT_LAYERS) {
      if (isBridgeForLayer(layer, def.objectLayer)) {
        const layerPorts = ports.filter((p) => portKindToLayer(p.kind) === layer);
        if (layerPorts.length >= 2) {
          bridgeEdgesByLayer[layer].push({
            a: cellKey(layerPorts[0].wx, layerPorts[0].wy),
            b: cellKey(layerPorts[1].wx, layerPorts[1].wy),
            buildingUid: inst.uid,
            def,
            portA: { kind: layerPorts[0].kind, wx: layerPorts[0].wx, wy: layerPorts[0].wy },
            portB: { kind: layerPorts[1].kind, wx: layerPorts[1].wx, wy: layerPorts[1].wy },
          });
        }
      }
    }

    for (const p of ports) {
      const layer = portKindToLayer(p.kind);
      // Skip bridge endpoints from source/sink accounting & unconnected-port spam
      if (isBridgeForLayer(layer, def.objectLayer)) continue;
      if (p.kind === 'power_joint') continue;

      const k = cellKey(p.wx, p.wy);
      const list = portsByLayerCell[layer].get(k);
      const info: AttachedPortInfo = {
        buildingUid: inst.uid,
        def,
        kind: p.kind,
        wx: p.wx,
        wy: p.wy,
      };
      if (list) list.push(info);
      else portsByLayerCell[layer].set(k, [info]);
    }
  }

  for (const layer of ALL_CONDUIT_LAYERS) {
    const conduitMap = doc.conduits[layer] || {};
    const cellPortsMap = portsByLayerCell[layer];
    const unconnectedSet = new Set<string>();

    // 1. Port-level checks: unconnected ports & same-cell overlapping ports
    for (const [k, list] of cellPortsMap.entries()) {
      const hasConduit =
        Boolean(conduitMap[k]) ||
        (layer === 'power' && powerJointCells.has(k));

      // Check overlapping ports from different buildings on same cell (skip power & automation where sharing a wire cell is normal in ONI)
      if (
        (layer === 'liquid' || layer === 'gas' || layer === 'conveyor') &&
        list.length > 1
      ) {
        const uniqueUids = new Set(list.map((p) => p.buildingUid));
        if (uniqueUids.size > 1) {
          const names = list.map((p) => p.def.name).slice(0, 2).join(' 与 ');
          pushIssue({
            kind: 'port_overlap',
            severity: 'error',
            layer,
            x: list[0].wx,
            y: list[0].wy,
            buildingUid: list[0].buildingUid,
            title: `${LAYER_DISPLAY_NAME[layer]}端口同格重叠`,
            message: `${names} 的${LAYER_DISPLAY_NAME[layer]}端口重叠于 (${list[0].wx}, ${list[0].wy})，易引发管线堵塞或回流`,
          });
        }
      }

      if (!hasConduit) {
        for (const p of list) {
          // For automation layer, only audit dedicated automation buildings/sensors
          if (layer === 'automation' && !shouldCheckAutomationPort(p.def)) {
            continue;
          }
          // Skip passive storage/battery/sensor power checks when powerW is 0
          if (layer === 'power' && !p.def.powerW && !p.def.transformerCapW) {
            continue;
          }
          unconnectedSet.add(k);
          pushIssue({
            kind: 'unconnected_port',
            severity: 'warn',
            layer,
            x: p.wx,
            y: p.wy,
            buildingUid: p.buildingUid,
            title: `${p.def.name} 未接${LAYER_DISPLAY_NAME[layer]}`,
            message: `「${p.def.name}」的${PORT_DISPLAY_NAME[p.kind]} (${p.wx}, ${p.wy}) 尚未接入${LAYER_DISPLAY_NAME[layer]}`,
          });
        }
      }
    }

    // 1b. Bridge endpoint check: a pipe/wire/rail bridge only conducts when conduits sit under BOTH ports
    for (const br of bridgeEdgesByLayer[layer]) {
      const checkEnd = (
        endKey: string,
        port: { kind: BlueprintPortKind; wx: number; wy: number },
      ) => {
        const hasConduit =
          Boolean(conduitMap[endKey]) ||
          (layer === 'power' && powerJointCells.has(endKey));
        if (!hasConduit) {
          unconnectedSet.add(endKey);
          pushIssue({
            kind: 'unconnected_port',
            severity: 'warn',
            layer,
            x: port.wx,
            y: port.wy,
            buildingUid: br.buildingUid,
            title: `${br.def.name} ${PORT_DISPLAY_NAME[port.kind]}缺底管`,
            message: `「${br.def.name}」的${PORT_DISPLAY_NAME[port.kind]} (${port.wx}, ${port.wy}) 下方尚未敷设${LAYER_DISPLAY_NAME[layer]}，管桥无法导通`,
          });
        }
      };
      checkEnd(br.a, br.portA);
      checkEnd(br.b, br.portB);
    }

    unconnectedPortKeysByLayer[layer] = Array.from(unconnectedSet);

    // 2. Network-level topology checks (BFS across explicit NESW connections + bridges)
    //    Skip 'power' here because powerAnalyzer already provides rich 5-tier circuit diagnostics.
    if (layer === 'power') continue;

    const adj = new Map<string, Set<string>>();
    const ensureNode = (k: string) => {
      if (!adj.has(k)) adj.set(k, new Set());
    };
    const addEdge = (a: string, b: string) => {
      ensureNode(a);
      ensureNode(b);
      adj.get(a)!.add(b);
      adj.get(b)!.add(a);
    };

    for (const [k, cell] of Object.entries(conduitMap)) {
      ensureNode(k);
      const { x, y } = parseCellKey(k);
      for (const d of DIR_OFFSETS) {
        if ((cell.connections & d.dir) !== 0) {
          const nk = cellKey(x + d.dx, y + d.dy);
          if (conduitMap[nk]) {
            addEdge(k, nk);
          }
        }
      }
    }

    // Connect bridges only when both ends sit on conduits (or join the graph cleanly)
    for (const br of bridgeEdgesByLayer[layer]) {
      if (conduitMap[br.a] && conduitMap[br.b]) {
        addEdge(br.a, br.b);
      }
    }

    const visited = new Set<string>();
    for (const startKey of adj.keys()) {
      if (visited.has(startKey)) continue;
      const queue = [startKey];
      visited.add(startKey);
      let head = 0;
      const componentKeys: string[] = [];
      let inputCount = 0;
      let outputCount = 0;
      let samplePort: AttachedPortInfo | null = null;

      while (head < queue.length) {
        const cur = queue[head++];
        componentKeys.push(cur);
        const portsHere = cellPortsMap.get(cur);
        if (portsHere) {
          for (const p of portsHere) {
            if (!samplePort) samplePort = p;
            if (isInputPort(p.kind)) inputCount++;
            if (isOutputPort(p.kind)) outputCount++;
          }
        }
        const neighbors = adj.get(cur);
        if (neighbors) {
          for (const n of neighbors) {
            if (!visited.has(n)) {
              visited.add(n);
              queue.push(n);
            }
          }
        }
      }

      if (componentKeys.length < 2 || !samplePort) continue;

      if (layer === 'automation') {
        if (inputCount > 0 && outputCount === 0) {
          pushIssue({
            kind: 'no_producer_network',
            severity: 'warn',
            layer,
            x: samplePort.wx,
            y: samplePort.wy,
            buildingUid: samplePort.buildingUid,
            title: '信号线缺少信号源',
            message: `接入「${samplePort.def.name}」的信号网络共有 ${inputCount} 个输入口，但未接传感器或逻辑输出端`,
          });
        }
      } else {
        // Liquid / Gas / Conveyor: flow requires both green output (source) and white input (sink)
        if (inputCount > 0 && outputCount === 0) {
          pushIssue({
            kind: 'no_producer_network',
            severity: 'warn',
            layer,
            x: samplePort.wx,
            y: samplePort.wy,
            buildingUid: samplePort.buildingUid,
            title: `${LAYER_DISPLAY_NAME[layer]}网络缺少输出端(绿口)`,
            message: `接入「${samplePort.def.name}」的${LAYER_DISPLAY_NAME[layer]}仅有 ${inputCount} 个白口(输入)，未接绿口(输出/桥出口)`,
          });
        } else if (outputCount > 0 && inputCount === 0) {
          pushIssue({
            kind: 'no_consumer_network',
            severity: 'warn',
            layer,
            x: samplePort.wx,
            y: samplePort.wy,
            buildingUid: samplePort.buildingUid,
            title: `${LAYER_DISPLAY_NAME[layer]}网络缺少输入端(白口)`,
            message: `接入「${samplePort.def.name}」的${LAYER_DISPLAY_NAME[layer]}仅有 ${outputCount} 个绿口(输出)，未接白口(排口/用料口)`,
          });
        }
      }
    }
  }

  return {
    issues,
    countsByLayer,
    unconnectedPortKeysByLayer,
    totalCount: issues.length,
  };
}
