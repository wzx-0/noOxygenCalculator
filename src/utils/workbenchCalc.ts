import {
  ALL_BUILDING_MAP,
  getActiveBuildingMap,
  getDlcCatalogKey,
} from '../data/activeCatalog';
import { CRITTER_MAP } from '../data/critters';
import {
  AQUATUNER_PWATER_HEAT_KDTU,
  COOLING_TARGET_PRESETS,
  type CoolingHeatItem,
  DEFAULT_COOLING_TARGET_TEMP_C,
  HOT_SOURCE_THRESHOLD_C,
  type ModuleCoolingAnalysis,
  STEAM_TURBINE_MAX_HEAT_KDTU,
  createDefaultGeyserInstance,
} from '../data/geysers';
import type {
  DlcId,
  GeyserInstance,
  StochasticYieldMode,
  UserCustomModule,
  WorkbenchEntry,
} from '../types/oni';
import { normalizeLegacyBuildingEntry } from './calculations';
import { createBlankCustomModule } from './workbench/moduleFactory';
import {
  type PipelineInput,
  type Stage1StaticResult,
  type Stage2FlowResult,
  type Stage3PowerResult,
  getModuleContributorVersion,
  registerModuleContributor,
  unregisterModuleContributor,
} from './workbench/stages/pipelineContext';
import { runStage1StaticEntities } from './workbench/stages/stage1StaticEntities';
import { runStage2FlowSolver } from './workbench/stages/stage2FlowSolver';
import {
  computeMediumWorkloads,
  runStage3PowerEnvelope,
} from './workbench/stages/stage3PowerEnvelope';
import { runStage4Logistics } from './workbench/stages/stage4Logistics';
import { runStage5ThermalCooling } from './workbench/stages/stage5ThermalCooling';
import {
  type Stage6PreThermalSummary,
  assembleWorkbenchAnalysis,
  runStage6Summary,
} from './workbench/stages/stage6Summary';
import type { LogisticsSummary, WorkbenchAnalysis } from './workbench/types';

export {
  AQUATUNER_PWATER_HEAT_KDTU,
  COOLING_TARGET_PRESETS,
  DEFAULT_COOLING_TARGET_TEMP_C,
  HOT_SOURCE_THRESHOLD_C,
  STEAM_TURBINE_MAX_HEAT_KDTU,
  registerModuleContributor,
  unregisterModuleContributor,
};
export type { CoolingHeatItem, ModuleCoolingAnalysis };
export * from './workbench/types';
export * from './workbench/moduleFactory';
export * from './workbench/mineProcessors';
export * from './workbench/presetCandidates';

interface PreThermalSnapshot {
  buildings: UserCustomModule['buildings'];
  critters: UserCustomModule['critters'];
  plants: UserCustomModule['plants'];
  geysers: UserCustomModule['geysers'];
  extraBom: UserCustomModule['extraBom'];
  presetFlows: UserCustomModule['presetFlows'];
  stage1: Stage1StaticResult;
  stage2: Stage2FlowResult;
  stage3: Stage3PowerResult;
  logistics: LogisticsSummary;
  summary: Stage6PreThermalSummary;
}

const MODULE_ANALYSIS_CACHE = new WeakMap<UserCustomModule, Map<string, WorkbenchAnalysis>>();
/**
 * Stage-level incremental cache keyed by `mod.buildings` array reference.
 * When the user adjusts `coolingTargetTempC` alone (preserving entity array references),
 * Stages 1-4 & 6 are skipped completely and only Stage 5 Thermal Cooling recomputes.
 */
const PRE_THERMAL_CACHE = new WeakMap<
  UserCustomModule['buildings'],
  Map<string, PreThermalSnapshot>
>();

function matchesPreThermalSnapshot(mod: UserCustomModule, snap: PreThermalSnapshot): boolean {
  return (
    snap.buildings === mod.buildings &&
    snap.critters === mod.critters &&
    snap.plants === mod.plants &&
    snap.geysers === mod.geysers &&
    snap.extraBom === mod.extraBom &&
    snap.presetFlows === mod.presetFlows
  );
}

export function computeCustomModuleAnalysis(
  mod: UserCustomModule,
  pipeWireFactor = 1.0,
  enabledDlcs?: DlcId[],
  stochasticYieldMode: StochasticYieldMode = 'expected',
): WorkbenchAnalysis {
  const contribVer = getModuleContributorVersion();
  const cacheKey = `${pipeWireFactor}|${getDlcCatalogKey(enabledDlcs)}|${stochasticYieldMode}${contribVer > 0 ? `|c${contribVer}` : ''}`;
  let modCache = MODULE_ANALYSIS_CACHE.get(mod);
  if (modCache) {
    const hit = modCache.get(cacheKey);
    if (hit) return hit;
  } else {
    modCache = new Map();
    MODULE_ANALYSIS_CACHE.set(mod, modCache);
  }

  const bldMap = enabledDlcs ? getActiveBuildingMap(enabledDlcs) : ALL_BUILDING_MAP;
  const input: PipelineInput = {
    mod,
    pipeWireFactor,
    enabledDlcs,
    stochasticYieldMode,
    bldMap,
  };

  let preMap = PRE_THERMAL_CACHE.get(mod.buildings);
  let snapshot = preMap?.get(cacheKey);
  if (!snapshot || !matchesPreThermalSnapshot(mod, snapshot)) {
    const stage1 = runStage1StaticEntities(input);
    const stage2 = runStage2FlowSolver(stage1);
    const workloads = computeMediumWorkloads(input, stage1);
    const stage3 = runStage3PowerEnvelope(input, stage1, stage2, workloads);
    const logistics = runStage4Logistics(input, stage1, stage2, stage3, workloads);
    const summary = runStage6Summary(input, stage1, stage3);

    snapshot = {
      buildings: mod.buildings,
      critters: mod.critters,
      plants: mod.plants,
      geysers: mod.geysers,
      extraBom: mod.extraBom,
      presetFlows: mod.presetFlows,
      stage1,
      stage2,
      stage3,
      logistics,
      summary,
    };
    if (!preMap) {
      preMap = new Map();
      PRE_THERMAL_CACHE.set(mod.buildings, preMap);
    }
    preMap.set(cacheKey, snapshot);
  }

  // Stage 5 runs independently so coolingTargetTempC adjustments are near-instant
  const coolingAnalysis = runStage5ThermalCooling(input, snapshot.stage1, snapshot.stage3);

  const result = assembleWorkbenchAnalysis(
    snapshot.stage1,
    snapshot.stage2,
    snapshot.stage3,
    snapshot.logistics,
    coolingAnalysis,
    snapshot.summary,
  );
  modCache.set(cacheKey, result);
  return result;
}

/** Legacy adapter retained for any workbench-entry callers */
export function computeWorkbenchAnalysis(
  entries: WorkbenchEntry[],
  analyzedGeysers: GeyserInstance[],
  enabledDlcs?: DlcId[],
  stochasticYieldMode: StochasticYieldMode = 'expected',
): WorkbenchAnalysis {
  const bldMap = enabledDlcs ? getActiveBuildingMap(enabledDlcs) : ALL_BUILDING_MAP;
  const mod = createBlankCustomModule('industrial', 'temp');
  for (const e of entries) {
    if (e.nodeType === 'building') {
      const rawId = e.nodeId.replace(/^bld:/, '');
      const norm = normalizeLegacyBuildingEntry({
        buildingId: rawId,
        selectedFuelId: e.selectedFuelId,
      });
      const r = bldMap[norm.buildingId];
      mod.buildings.push({
        instanceId: e.uid,
        buildingId: norm.buildingId,
        count: e.count,
        uptimePercent: e.uptimePercent ?? (r ? Math.round(r.defaultUptime * 100) : 100),
        autoDutyFromFlow: e.autoDutyFromFlow,
        autoDutyBasis: e.autoDutyBasis,
        autoDutyMaterialId: e.autoDutyMaterialId,
        enabledStages: e.enabledStages,
        stageConfigs: e.stageConfigs,
        selectedFuelId: norm.selectedFuelId,
        supportEnabled: Boolean(e.supportEnabled),
        supportStacks: 1,
      });
    } else if (e.nodeType === 'critter') {
      const id = e.nodeId.replace(/^crt:/, '');
      const c = CRITTER_MAP[id];
      mod.critters.push({
        uid: e.uid,
        critterId: id,
        dietId: e.dietId || c?.diets[0]?.id || '',
        count: e.count,
        tameHappy: e.tameHappy ?? true,
        aquaticGroomed: e.aquaticGroomed ?? Boolean(c?.isAquatic),
        happinessBonus: e.happinessBonus,
        eggMode: e.eggMode ?? 'hatch_meat',
        incubationBoost: e.incubationBoost,
        seaquineMilkMode: e.seaquineMilkMode,
        processingOptions: e.processingOptions ? { ...e.processingOptions } : undefined,
        preferredPreyCritterId: e.preferredPreyCritterId,
        extraDiets: e.extraDiets ? e.extraDiets.map((ex) => ({ ...ex })) : undefined,
      });
    } else if (e.nodeType === 'plant') {
      mod.plants.push({
        uid: e.uid,
        plantId: e.nodeId.replace(/^plt:/, ''),
        count: e.count,
        wild: Boolean(e.plantWild),
        flowerPot: e.plantFlowerPot,
        critterBoost: e.plantCritterBoost,
        farmerTouch: e.plantFarmerTouch,
        mutation: e.plantMutation,
        preferredPreyCritterId: e.preferredPreyCritterId,
      });
    } else if (e.nodeType === 'geyser') {
      const id = e.nodeId.replace(/^gey:/, '');
      const base =
        analyzedGeysers.find((g) => g.geyserId === id) ||
        createDefaultGeyserInstance(id);
      mod.geysers.push({
        ...base,
        instanceId: e.uid,
        count: Math.max(1, e.count),
        geotunerCount: e.geotunerCount ?? base.geotunerCount ?? 0,
        fissureStageMode: e.fissureStageMode ?? base.fissureStageMode,
      });
    }
  }
  return computeCustomModuleAnalysis(mod, 1.0, enabledDlcs, stochasticYieldMode);
}
