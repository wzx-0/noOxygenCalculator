import { getActiveBuildingMap, getActiveMaterialMap } from '../../data/activeCatalog';
import {
  CONDUIT_VARIANT_SPECS,
  getBlueprintDefMap,
  resolveBlueprintDefIdForCatalogBuilding,
} from '../../data/blueprintCatalog';
import type {
  BlueprintBomRow,
  BlueprintDocument,
  ConduitLayerType,
} from '../../types/blueprint';
import type {
  BuildingEntry,
  DlcId,
  StochasticYieldMode,
  UserCustomModule,
} from '../../types/oni';
import {
  type WorkbenchAnalysis,
  computeCustomModuleAnalysis,
  createBlankCustomModule,
} from '../workbenchCalc';

export interface BlueprintPendingChecklistItem {
  defId: string;
  catalogBuildingId: string;
  name: string;
  requiredCount: number;
  placedCount: number;
  remainingCount: number;
}

export interface BlueprintWorkbenchSyncResult {
  /** Synthetic module assembled from blueprint production buildings (inheriting linkedModule settings) */
  syntheticModule: UserCustomModule;
  /** Live 6-stage Workbench analysis */
  analysis: WorkbenchAnalysis;
  /** Number of production/functional catalog buildings placed in the blueprint */
  catalogMachineCount: number;
  /** Complete engineering BOM: machines + structural tiles/doors + 5 conduits + liquids */
  bomRows: BlueprintBomRow[];
}

/**
 * Aggregate blueprint catalog buildings into BuildingEntry[] suitable for Module Workbench.
 * Preserves uptime, support tools, and extraRecipes from an existing module when synced.
 */
export function extractBuildingEntriesFromBlueprint(
  doc: BlueprintDocument,
  enabledDlcs: DlcId[],
  referenceModule?: UserCustomModule | null,
): BuildingEntry[] {
  const defMap = getBlueprintDefMap(enabledDlcs);
  const activeBuildingMap = getActiveBuildingMap(enabledDlcs);
  const counts = new Map<string, number>();

  for (const inst of doc.buildings) {
    const def = defMap[inst.defId];
    if (!def) continue;
    const bid = inst.catalogBuildingId || def.catalogBuildingId;
    if (!bid || !activeBuildingMap[bid]) continue;
    counts.set(bid, (counts.get(bid) || 0) + 1);
  }

  const refByBuildingId = new Map<string, BuildingEntry>();
  if (referenceModule) {
    for (const entry of referenceModule.buildings) {
      if (!refByBuildingId.has(entry.buildingId)) {
        refByBuildingId.set(entry.buildingId, entry);
      }
    }
  }

  const entries: BuildingEntry[] = [];
  let idx = 0;
  for (const [buildingId, count] of counts.entries()) {
    const ref = refByBuildingId.get(buildingId);
    const spec = activeBuildingMap[buildingId];
    entries.push({
      instanceId: ref?.instanceId || `bp-b-${++idx}-${buildingId}`,
      buildingId,
      count,
      uptimePercent: ref ? ref.uptimePercent : Math.round((spec?.defaultUptime ?? 1) * 100),
      autoDutyFromFlow: ref?.autoDutyFromFlow,
      autoDutyBasis: ref?.autoDutyBasis,
      autoDutyMaterialId: ref?.autoDutyMaterialId,
      supportEnabled: ref?.supportEnabled ?? false,
      supportStacks: ref?.supportStacks ?? 0,
      enabledStages: ref?.enabledStages,
      selectedFuelId: ref?.selectedFuelId,
      extraRecipes: ref?.extraRecipes,
    });
  }
  return entries;
}

/**
 * Compute full engineering BOM across machines, structures, backwalls, 5 conduit layers, and liquids.
 */
export function computeBlueprintBom(
  doc: BlueprintDocument,
  enabledDlcs: DlcId[],
): BlueprintBomRow[] {
  const defMap = getBlueprintDefMap(enabledDlcs);
  const matMap = getActiveMaterialMap(enabledDlcs);
  const buckets = new Map<string, BlueprintBomRow>();

  const addMass = (
    materialId: string,
    category: BlueprintBomRow['category'],
    massKg: number,
  ) => {
    if (!massKg || massKg <= 0) return;
    const key = `${category}:${materialId}`;
    const existing = buckets.get(key);
    if (existing) {
      existing.massKg += massKg;
    } else {
      buckets.set(key, {
        materialId,
        name: matMap[materialId]?.name || materialId,
        category,
        massKg,
      });
    }
  };

  for (const inst of doc.buildings) {
    const def = defMap[inst.defId];
    if (!def) continue;
    const matId = inst.materialId || def.defaultMaterialId || 'copper_ore';
    const mass = def.buildCostKg ?? def.width * def.height * 100;
    const cat: BlueprintBomRow['category'] =
      def.objectLayer === 'tile' || def.objectLayer === 'door'
        ? 'structure'
        : def.objectLayer.startsWith('bridge_') ||
            def.objectLayer.startsWith('pipe_sensor_') ||
            def.objectLayer === 'logic_node'
          ? 'conduit'
          : 'building';
    addMass(matId, cat, mass);
  }

  for (const bw of Object.values(doc.backwalls)) {
    const def = defMap[bw.defId];
    const matId = bw.materialId || def?.defaultMaterialId || 'granite';
    const mass = def?.buildCostKg ?? 400;
    addMass(matId, 'structure', mass);
  }

  const conduitLayers: ConduitLayerType[] = [
    'liquid',
    'gas',
    'power',
    'automation',
    'conveyor',
  ];
  for (const layer of conduitLayers) {
    const map = doc.conduits[layer];
    if (!map) continue;
    for (const cell of Object.values(map)) {
      const spec = CONDUIT_VARIANT_SPECS[cell.variant];
      if (!spec) continue;
      addMass(cell.materialId || spec.defaultMaterialId, 'conduit', spec.massPerTileKg);
    }
  }

  for (const liq of Object.values(doc.liquids)) {
    addMass(liq.materialId, 'liquid', liq.massKg || 0);
  }

  return Array.from(buckets.values()).sort((a, b) => b.massKg - a.massKg);
}

/**
 * Live shadow analysis reusing the exact 6-stage Workbench pure-function pipeline.
 */
export function analyzeBlueprintWithWorkbench(
  doc: BlueprintDocument,
  enabledDlcs: DlcId[],
  linkedModule?: UserCustomModule | null,
  stochasticYieldMode: StochasticYieldMode = 'expected',
): BlueprintWorkbenchSyncResult {
  const entries = extractBuildingEntriesFromBlueprint(doc, enabledDlcs, linkedModule);
  const baseModule = linkedModule || createBlankCustomModule('industrial', doc.name);
  const syntheticModule: UserCustomModule = {
    ...baseModule,
    id: linkedModule?.id || `bp-shadow-${doc.id}`,
    name: doc.name,
    buildings: entries,
  };

  const analysis = computeCustomModuleAnalysis(
    syntheticModule,
    1.0,
    enabledDlcs,
    stochasticYieldMode,
  );
  const catalogMachineCount = entries.reduce((sum, e) => sum + e.count, 0);
  const bomRows = computeBlueprintBom(doc, enabledDlcs);

  return {
    syntheticModule,
    analysis,
    catalogMachineCount,
    bomRows,
  };
}

/**
 * Build a pending placement checklist comparing a Workbench module's buildings
 * against what has already been placed in the blueprint canvas.
 */
export function buildPendingChecklistFromModule(
  doc: BlueprintDocument,
  module: UserCustomModule | null | undefined,
  enabledDlcs: DlcId[],
): BlueprintPendingChecklistItem[] {
  if (!module || module.buildings.length === 0) return [];
  const defMap = getBlueprintDefMap(enabledDlcs);
  const activeBuildingMap = getActiveBuildingMap(enabledDlcs);

  const requiredByDef = new Map<
    string,
    { defId: string; catalogBuildingId: string; name: string; requiredCount: number }
  >();

  for (const entry of module.buildings) {
    if (entry.count <= 0) continue;
    const defId = resolveBlueprintDefIdForCatalogBuilding(entry.buildingId, enabledDlcs);
    if (!defId) continue;
    const def = defMap[defId];
    const bSpec = activeBuildingMap[entry.buildingId];
    const existing = requiredByDef.get(defId);
    if (existing) {
      existing.requiredCount += Math.ceil(entry.count);
    } else {
      requiredByDef.set(defId, {
        defId,
        catalogBuildingId: entry.buildingId,
        name: def?.name || bSpec?.name || entry.buildingId,
        requiredCount: Math.ceil(entry.count),
      });
    }
  }

  const placedByDef = new Map<string, number>();
  for (const inst of doc.buildings) {
    placedByDef.set(inst.defId, (placedByDef.get(inst.defId) || 0) + 1);
  }

  return Array.from(requiredByDef.values()).map((item) => {
    const placed = placedByDef.get(item.defId) || 0;
    return {
      ...item,
      placedCount: placed,
      remainingCount: Math.max(0, item.requiredCount - placed),
    };
  });
}

/**
 * Sync blueprint catalog buildings back into an existing Workbench module (or create a new one).
 */
export function buildSyncedWorkbenchModuleFromBlueprint(
  doc: BlueprintDocument,
  enabledDlcs: DlcId[],
  existingModule?: UserCustomModule | null,
): UserCustomModule {
  const entries = extractBuildingEntriesFromBlueprint(doc, enabledDlcs, existingModule);
  if (existingModule) {
    return {
      ...existingModule,
      buildings: entries,
    };
  }
  const blank = createBlankCustomModule('industrial', `${doc.name}（蓝图同步）`);
  return {
    ...blank,
    buildings: entries,
  };
}
