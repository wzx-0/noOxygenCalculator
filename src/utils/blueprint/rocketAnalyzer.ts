import type {
  BlueprintBuildingDef,
  BlueprintBuildingInstance,
  BlueprintDocument,
} from '../../types/blueprint';

/** Absolute max rocket module stack height in ONI Spaced Out! (ROCKETRY.ROCKET_HEIGHT.VERY_TALL). */
export const ROCKET_GLOBAL_MAX_HEIGHT = 35;

export interface RocketEngineSpec {
  id: string;
  label: string;
  maxHeight: number;
  hasInternalFuelTank: boolean;
  requireOxidizer: boolean;
  fuelLabel: string;
}

/**
 * Exact Spaced Out! rocket engine constraints verified from scratch/decomp_latest/:
 * - TUNING/ROCKETRY.cs (VERY_SHORT=10, SHORT=16, MEDIUM=20, TALL=25, VERY_TALL=35)
 * - *Engine*Config.cs & RocketEngineCluster.cs (requireOxidizer defaults to true)
 */
export const ROCKET_ENGINE_SPECS: Record<string, RocketEngineSpec> = {
  co2_engine: {
    id: 'co2_engine',
    label: '二氧化碳引擎',
    maxHeight: 10,
    hasInternalFuelTank: true,
    requireOxidizer: false,
    fuelLabel: '二氧化碳',
  },
  sugar_engine: {
    id: 'sugar_engine',
    label: '蔗糖引擎',
    maxHeight: 16,
    hasInternalFuelTank: true,
    requireOxidizer: true,
    fuelLabel: '蔗糖',
  },
  kerosene_engine_cluster_small: {
    id: 'kerosene_engine_cluster_small',
    label: '小型石油引擎',
    maxHeight: 20,
    hasInternalFuelTank: true,
    requireOxidizer: true,
    fuelLabel: '石油',
  },
  hep_engine: {
    id: 'hep_engine',
    label: '辐射粒子引擎',
    maxHeight: 20,
    hasInternalFuelTank: true,
    requireOxidizer: false,
    fuelLabel: '辐射粒子',
  },
  steam_engine_cluster: {
    id: 'steam_engine_cluster',
    label: '蒸汽引擎',
    maxHeight: 25,
    hasInternalFuelTank: true,
    requireOxidizer: false,
    fuelLabel: '蒸汽',
  },
  kerosene_engine_cluster: {
    id: 'kerosene_engine_cluster',
    label: '石油引擎',
    maxHeight: 35,
    hasInternalFuelTank: false,
    requireOxidizer: true,
    fuelLabel: '石油',
  },
  biodiesel_engine_cluster: {
    id: 'biodiesel_engine_cluster',
    label: '生物柴油引擎',
    maxHeight: 35,
    hasInternalFuelTank: false,
    requireOxidizer: true,
    fuelLabel: '生物柴油',
  },
  hydrogen_engine_cluster: {
    id: 'hydrogen_engine_cluster',
    label: '液氢引擎',
    maxHeight: 35,
    hasInternalFuelTank: false,
    requireOxidizer: true,
    fuelLabel: '液氢',
  },
};

/** Modules tagged GameTags.NoseRocketModule (no top BuildingAttachPoint). */
export const ROCKET_NOSECONE_IDS = new Set<string>([
  'nosecone_basic',
  'nosecone_harvest',
  'habitat_module_small',
]);

/** Modules tagged GameTags.LaunchButtonRocketModule (can pilot / issue launch). */
export const ROCKET_COMMAND_IDS = new Set<string>([
  'habitat_module_small',
  'habitat_module_medium',
  'robo_pilot_module',
]);

/** External liquid fuel tank module (IFuelTank). */
export const ROCKET_FUEL_TANK_IDS = new Set<string>([
  'liquid_fuel_tank_cluster',
]);

/** External oxidizer tank modules (OxidizerTank). */
export const ROCKET_OXIDIZER_TANK_IDS = new Set<string>([
  'small_oxidizer_tank',
  'oxidizer_tank_cluster',
  'oxidizer_tank_liquid_cluster',
]);

/** All 32 Spaced Out! stackable cluster rocket modules. */
export const ROCKET_CLUSTER_MODULE_IDS = new Set<string>([
  ...Object.keys(ROCKET_ENGINE_SPECS),
  ...ROCKET_NOSECONE_IDS,
  ...ROCKET_COMMAND_IDS,
  ...ROCKET_FUEL_TANK_IDS,
  ...ROCKET_OXIDIZER_TANK_IDS,
  'orbital_cargo_module',
  'scout_module',
  'pioneer_module',
  'solid_cargo_bay_small',
  'liquid_cargo_bay_small',
  'gas_cargo_bay_small',
  'cargo_bay_cluster',
  'liquid_cargo_bay_cluster',
  'gas_cargo_bay_cluster',
  'research_cluster_module',
  'special_cargo_bay_cluster',
  'battery_module',
  'solar_panel_module',
  'artifact_cargo_bay',
  'scanner_module',
]);

export function isRocketClusterModule(defId: string): boolean {
  return ROCKET_CLUSTER_MODULE_IDS.has(defId);
}

export type BlueprintRocketIssueCode =
  | 'height_exceeded'
  | 'multiple_engines'
  | 'module_below_engine'
  | 'module_above_nosecone'
  | 'missing_launch_pad'
  | 'missing_engine'
  | 'missing_command'
  | 'missing_nosecone'
  | 'missing_fuel_tank'
  | 'missing_oxidizer_tank';

export interface BlueprintRocketIssue {
  id: string;
  code: BlueprintRocketIssueCode;
  severity: 'error' | 'warning';
  title: string;
  message: string;
  x: number;
  y: number;
}

export interface BlueprintRocketSummary {
  id: string;
  /** Bottom grid Y of the rocket modules (exclusive; i.e. top edge of launch_pad when present) */
  baseY: number;
  /** Top grid Y of the highest rocket module */
  topY: number;
  /** Bottom-most Y including launch_pad */
  bottomY: number;
  minX: number;
  maxX: number;
  centerX: number;
  anchorX: number;
  anchorY: number;
  totalHeight: number;
  maxHeight: number;
  moduleCount: number;
  hasLaunchPad: boolean;
  engineDefId: string | null;
  engineName: string | null;
  engineCount: number;
  hasCommand: boolean;
  hasNosecone: boolean;
  hasFuelTank: boolean;
  hasOxidizerTank: boolean;
  needsFuelTank: boolean;
  needsOxidizerTank: boolean;
  isHeightExceeded: boolean;
  isValid: boolean;
  missingLabels: string[];
  issues: BlueprintRocketIssue[];
}

export interface BlueprintRocketAnalysis {
  rockets: BlueprintRocketSummary[];
  issueCount: number;
  errorCount: number;
}

interface RocketNode {
  inst: BlueprintBuildingInstance;
  def: BlueprintBuildingDef;
  isPad: boolean;
  cx: number;
  top: number;
  bottom: number;
  left: number;
  right: number;
}

function areHorizontallyAligned(a: RocketNode, b: RocketNode): boolean {
  return Math.abs(a.cx - b.cx) <= 0.6;
}

function areVerticallyStacked(a: RocketNode, b: RocketNode): boolean {
  return a.bottom === b.top || b.bottom === a.top;
}

function collectRocketComponents(
  buildings: readonly BlueprintBuildingInstance[],
  defMap: Record<string, BlueprintBuildingDef>,
): RocketNode[][] {
  const nodes: RocketNode[] = [];
  for (const inst of buildings) {
    const isPad = inst.defId === 'launch_pad';
    if (!isPad && !isRocketClusterModule(inst.defId)) continue;
    const def = defMap[inst.defId];
    if (!def) continue;
    nodes.push({
      inst,
      def,
      isPad,
      cx: inst.x + def.width / 2,
      top: inst.y,
      bottom: inst.y + def.height,
      left: inst.x,
      right: inst.x + def.width,
    });
  }
  if (nodes.length === 0) return [];

  const visited = new Uint8Array(nodes.length);
  const components: RocketNode[][] = [];
  for (let i = 0; i < nodes.length; i++) {
    if (visited[i]) continue;
    const comp: RocketNode[] = [];
    const queue: number[] = [i];
    visited[i] = 1;
    while (queue.length > 0) {
      const cur = queue.shift()!;
      const nodeA = nodes[cur];
      comp.push(nodeA);
      for (let j = 0; j < nodes.length; j++) {
        if (visited[j]) continue;
        const nodeB = nodes[j];
        // Never chain two launch_pads directly through each other without a module
        if (nodeA.isPad && nodeB.isPad) continue;
        if (areHorizontallyAligned(nodeA, nodeB) && areVerticallyStacked(nodeA, nodeB)) {
          visited[j] = 1;
          queue.push(j);
        }
      }
    }
    components.push(comp);
  }
  return components;
}

export function analyzeBlueprintRockets(
  doc: BlueprintDocument,
  defMap: Record<string, BlueprintBuildingDef>,
): BlueprintRocketAnalysis {
  const components = collectRocketComponents(doc.buildings, defMap);
  const rockets: BlueprintRocketSummary[] = [];
  let issueCount = 0;
  let errorCount = 0;

  let seq = 0;
  for (const comp of components) {
    const modules = comp.filter((n) => !n.isPad);
    // Ignore empty launch pads with no modules built on top yet
    if (modules.length === 0) continue;

    seq++;
    const pads = comp.filter((n) => n.isPad);
    modules.sort((a, b) => b.top - a.top); // bottom-to-top

    const totalHeight = modules.reduce((sum, m) => sum + m.def.height, 0);
    const engines = modules.filter((m) => m.def.id in ROCKET_ENGINE_SPECS);
    const primaryEngine = engines[0] || null;
    const engineSpec = primaryEngine ? ROCKET_ENGINE_SPECS[primaryEngine.def.id] : null;
    const maxHeight = engineSpec ? engineSpec.maxHeight : ROCKET_GLOBAL_MAX_HEIGHT;

    const hasLaunchPad = pads.length > 0;
    const hasCommand = modules.some((m) => ROCKET_COMMAND_IDS.has(m.def.id));
    const nosecones = modules.filter((m) => ROCKET_NOSECONE_IDS.has(m.def.id));
    const hasNosecone = nosecones.length > 0;
    const hasFuelTank = modules.some((m) => ROCKET_FUEL_TANK_IDS.has(m.def.id));
    const hasOxidizerTank = modules.some((m) => ROCKET_OXIDIZER_TANK_IDS.has(m.def.id));
    const needsFuelTank = engineSpec ? !engineSpec.hasInternalFuelTank : false;
    const needsOxidizerTank = engineSpec ? engineSpec.requireOxidizer : false;
    const isHeightExceeded = totalHeight > maxHeight;

    const minX = Math.min(...comp.map((n) => n.left));
    const maxX = Math.max(...comp.map((n) => n.right));
    const topY = Math.min(...modules.map((m) => m.top));
    const baseY = Math.max(...modules.map((m) => m.bottom));
    const bottomY = Math.max(...comp.map((n) => n.bottom));
    const centerX = primaryEngine
      ? primaryEngine.cx
      : hasLaunchPad
        ? pads[0].cx
        : modules[0].cx;
    const anchorX = Math.floor(centerX);
    const anchorY = Math.max(0, baseY - 1);

    const issues: BlueprintRocketIssue[] = [];
    const missingLabels: string[] = [];
    const push = (
      code: BlueprintRocketIssueCode,
      severity: 'error' | 'warning',
      title: string,
      message: string,
      x = anchorX,
      y = anchorY,
    ) => {
      issues.push({
        id: `rocket-${seq}-${code}-${issues.length + 1}`,
        code,
        severity,
        title,
        message,
        x,
        y,
      });
    };

    if (isHeightExceeded) {
      const label = engineSpec ? `「${engineSpec.label}」` : '眼冒金星火箭';
      push(
        'height_exceeded',
        'error',
        `超高 ${totalHeight}/${maxHeight} 格`,
        `超出${label}原版高度上限（当前 ${totalHeight} 格，上限 ${maxHeight} 格）。`,
        anchorX,
        topY,
      );
      missingLabels.push(`超高 ${totalHeight}/${maxHeight}`);
    }
    if (engines.length > 1) {
      push(
        'multiple_engines',
        'error',
        '存在多个引擎',
        `同一火箭检测到 ${engines.length} 个引擎，原版单火箭仅支持 1 个主引擎。`,
        Math.floor(engines[1].cx),
        engines[1].top,
      );
    }
    if (primaryEngine && modules.some((m) => m !== primaryEngine && m.top >= primaryEngine.bottom)) {
      push(
        'module_below_engine',
        'error',
        '引擎下方存在舱段',
        `「${primaryEngine.def.name}」必须位于火箭最底部（发射台正上方）。`,
        Math.floor(primaryEngine.cx),
        primaryEngine.bottom - 1,
      );
    }
    if (nosecones.length > 0) {
      const lowestNose = nosecones[0];
      const aboveNose = modules.find((m) => m !== lowestNose && m.top < lowestNose.top);
      if (aboveNose) {
        push(
          'module_above_nosecone',
          'error',
          '鼻锥上方存在舱段',
          `「${lowestNose.def.name}」顶部无挂点，不可在其上方继续堆叠「${aboveNose.def.name}」。`,
          Math.floor(aboveNose.cx),
          aboveNose.top,
        );
      }
    }

    if (!hasLaunchPad) {
      push(
        'missing_launch_pad',
        'warning',
        '未放火箭发射台',
        '下方未连接「火箭发射台」，发射前需将火箭建造在发射台正上方。',
      );
      missingLabels.push('缺发射台');
    }
    if (engines.length === 0) {
      push(
        'missing_engine',
        'error',
        '缺少火箭引擎',
        '需要 1 个火箭引擎作为底座推进器（如二氧化碳/蒸汽/石油/液氢引擎）。',
      );
      missingLabels.push('缺引擎');
    }
    if (!hasCommand) {
      push(
        'missing_command',
        'error',
        '缺少指挥/驾驶舱',
        '需要安装「单人太空舱」「太空舱」或「自动驾驶舱」。',
      );
      missingLabels.push('缺指挥舱');
    }
    if (!hasNosecone) {
      push(
        'missing_nosecone',
        'error',
        '缺少鼻锥',
        '顶部需要安装「基础鼻锥」「钻头前锥」或自带鼻锥的「单人太空舱」。',
      );
      missingLabels.push('缺鼻锥');
    }
    if (needsFuelTank && !hasFuelTank) {
      push(
        'missing_fuel_tank',
        'error',
        '缺少液态燃料舱',
        `「${engineSpec!.label}」无内置燃料箱，需额外挂载「大型液态燃料舱」以加注${engineSpec!.fuelLabel}。`,
      );
      missingLabels.push('缺燃料舱');
    }
    if (needsOxidizerTank && !hasOxidizerTank) {
      push(
        'missing_oxidizer_tank',
        'error',
        '缺少氧化剂舱',
        `「${engineSpec!.label}」需要氧化剂，需额外挂载「小型固体氧化剂舱」「大型固体氧化剂舱」或「液态氧化剂舱」。`,
      );
      missingLabels.push('缺氧化剂舱');
    }

    issueCount += issues.length;
    errorCount += issues.filter((i) => i.severity === 'error').length;

    rockets.push({
      id: `rocket-${seq}`,
      baseY,
      topY,
      bottomY,
      minX,
      maxX,
      centerX,
      anchorX,
      anchorY,
      totalHeight,
      maxHeight,
      moduleCount: modules.length,
      hasLaunchPad,
      engineDefId: primaryEngine?.def.id ?? null,
      engineName: engineSpec?.label ?? null,
      engineCount: engines.length,
      hasCommand,
      hasNosecone,
      hasFuelTank,
      hasOxidizerTank,
      needsFuelTank,
      needsOxidizerTank,
      isHeightExceeded,
      isValid: issues.length === 0,
      missingLabels,
      issues,
    });
  }

  return { rockets, issueCount, errorCount };
}

/**
 * Placement-time rule warnings for Spaced Out! rocket modules.
 * Only enforces structural rules (height cap, single engine, no stacking above nosecone or below engine);
 * missing-module hints stay non-blocking in rocket diagnostics so rockets can be built bottom-up.
 */
export function validateRocketModulePlacement(
  doc: BlueprintDocument,
  def: BlueprintBuildingDef,
  x: number,
  y: number,
  defMap: Record<string, BlueprintBuildingDef>,
  ignoreUid?: string,
): string[] {
  if (!isRocketClusterModule(def.id)) return [];

  const cand: BlueprintBuildingInstance = {
    uid: '__rocket_cand__',
    defId: def.id,
    x,
    y,
    rotation: 0,
  };
  const buildings = ignoreUid
    ? doc.buildings.filter((b) => b.uid !== ignoreUid)
    : doc.buildings;
  const components = collectRocketComponents([...buildings, cand], defMap);
  const comp = components.find((c) => c.some((n) => n.inst.uid === '__rocket_cand__'));
  if (!comp) return [];

  const modules = comp.filter((n) => !n.isPad);
  const warnings: string[] = [];
  const engines = modules.filter((m) => m.def.id in ROCKET_ENGINE_SPECS);
  const primaryEngine = engines.sort((a, b) => b.top - a.top)[0] || null;
  const engineSpec = primaryEngine ? ROCKET_ENGINE_SPECS[primaryEngine.def.id] : null;
  const totalHeight = modules.reduce((sum, m) => sum + m.def.height, 0);
  const maxHeight = engineSpec ? engineSpec.maxHeight : ROCKET_GLOBAL_MAX_HEIGHT;
  const candNode = modules.find((m) => m.inst.uid === '__rocket_cand__')!;

  if (engines.length > 1) {
    warnings.push('原版火箭规则：同一火箭仅支持 1 个主引擎');
  }
  if (primaryEngine && modules.some((m) => m !== primaryEngine && !(m.def.id in ROCKET_ENGINE_SPECS) && m.top >= primaryEngine.bottom)) {
    warnings.push(`原版火箭规则：「${primaryEngine.def.name}」必须位于火箭最底部`);
  }
  const otherNosecone = modules.find(
    (m) => m.inst.uid !== candNode.inst.uid && ROCKET_NOSECONE_IDS.has(m.def.id),
  );
  if (otherNosecone && candNode.top < otherNosecone.top) {
    warnings.push(`原版火箭规则：「${otherNosecone.def.name}」顶部无挂点，不可继续堆叠`);
  }
  if (
    ROCKET_NOSECONE_IDS.has(candNode.def.id) &&
    modules.some((m) => m.inst.uid !== candNode.inst.uid && m.top < candNode.top)
  ) {
    warnings.push(`原版火箭规则：「${candNode.def.name}」为鼻锥，上方不可存在其他舱段`);
  }
  if (totalHeight > maxHeight) {
    const label = engineSpec ? `「${engineSpec.label}」` : '眼冒金星火箭';
    warnings.push(`原版高度限制：超出${label}上限（${totalHeight}/${maxHeight} 格）`);
  }

  return warnings;
}
