import {
  getActiveBuildingMap,
  getActiveBuildings,
  getActiveMaterialMap,
} from '../../data/activeCatalog';
import {
  CONDUIT_VARIANT_SPECS,
  getBlueprintDefMap,
  resolveBlueprintDefIdForCatalogBuilding,
} from '../../data/blueprintCatalog';
import {
  resolveBuildingConstruction,
  resolveConduitConstruction,
  resolveEffectivePrimaryMaterialId,
  resolveEffectiveSlotMaterialId,
} from '../../data/blueprintConstruction';
import { CRITTER_MAP } from '../../data/critters';
import { GEYSER_MAP, createDefaultGeyserInstance } from '../../data/geysers';
import { WIKI_PLANT_MAP } from '../../data/plants';
import type {
  BlueprintBomRow,
  BlueprintBuildingDef,
  BlueprintDocument,
  BlueprintRecipeQueueItem,
  ConduitLayerType,
} from '../../types/blueprint';
import type {
  BuildingEntry,
  BuildingRecipe,
  BuildingRecipeSlot,
  CritterSpec,
  DlcId,
  GeyserInstance,
  ModuleCritterItem,
  ModuleDomain,
  ModulePlantItem,
  PlantCritterBoost,
  StochasticYieldMode,
  UserCustomModule,
} from '../../types/oni';
import { canPlantUseFlowerPot } from '../plantGrowth';
import {
  type WorkbenchAnalysis,
  computeCustomModuleAnalysis,
  createBlankCustomModule,
} from '../workbenchCalc';
import { cellKey, getOccupiedCells } from './geometry';

export type BlueprintChecklistEntityKind = 'building' | 'plant' | 'critter' | 'geyser';

export interface BlueprintPendingChecklistItem {
  /** Unique identifier (defId for building/geyser, or prefixed key for plant/critter) */
  defId: string;
  /** Entity category for jumping to the right placement tool */
  kind: BlueprintChecklistEntityKind;
  /** Underlying entity ID: catalog buildingId, plantId, critterId, or geyserId */
  catalogBuildingId: string;
  name: string;
  requiredCount: number;
  placedCount: number;
  remainingCount: number;
}

export interface BlueprintRecognizedAuxiliaryBuilding {
  defId: string;
  name: string;
  count: number;
  powerW: number;
  roleNote?: string;
}

export interface BlueprintSkippedSyncItem {
  kind: BlueprintChecklistEntityKind;
  id: string;
  name: string;
  count: number;
  reason: 'dlc_disabled' | 'unknown';
  requiredDlc?: DlcId;
}

export interface BlueprintInferenceNote {
  id: string;
  label: string;
  detail: string;
}

export interface BlueprintWorkbenchSyncResult {
  /** Synthetic module assembled from blueprint buildings, plants, critters, and geysers */
  syntheticModule: UserCustomModule;
  /** Live 6-stage Workbench analysis */
  analysis: WorkbenchAnalysis;
  /** Number of production/functional catalog buildings placed in the blueprint */
  catalogMachineCount: number;
  /** Number of recognized plants placed in the blueprint */
  plantCount: number;
  /** Number of recognized critters placed in the blueprint */
  critterCount: number;
  /** Number of recognized geysers/volcanoes placed in the blueprint */
  geyserCount: number;
  /** Total recognized workbench entities (machines + plants + critters + geysers) */
  totalRecognizedCount: number;
  /** Inferred Workbench domain */
  inferredDomain: ModuleDomain;
  /** Smart context inferences applied automatically */
  inferences: BlueprintInferenceNote[];
  /** Non-catalog powered or ranch/farm support buildings (shown transparently) */
  auxiliaryBuildings: BlueprintRecognizedAuxiliaryBuilding[];
  /** Sum of peak powerW across auxiliary non-catalog buildings */
  auxiliaryPowerW: number;
  /** Entities skipped due to disabled DLC or unknown IDs */
  skippedItems: BlueprintSkippedSyncItem[];
  /** Complete engineering BOM: machines + structural tiles/doors + 5 conduits + liquids */
  bomRows: BlueprintBomRow[];
}

export interface ExtractedBlueprintWorkbenchData {
  buildings: BuildingEntry[];
  plants: ModulePlantItem[];
  critters: ModuleCritterItem[];
  geysers: GeyserInstance[];
  inferredDomain: ModuleDomain;
  inferences: BlueprintInferenceNote[];
  auxiliaryBuildings: BlueprintRecognizedAuxiliaryBuilding[];
  auxiliaryPowerW: number;
  skippedItems: BlueprintSkippedSyncItem[];
}

const AUXILIARY_ROLE_NOTES: Record<string, string> = {
  farm_station: '已自动为培育植物启用微肥加速 (+100%)',
  grooming_station: '陆生小动物驯化/照料设施',
  shearing_station: '产毛小动物修剪设施',
  milk_feeder: '咸乳补给与额外愉悦设施',
  underwater_milk_feeder: '水生咸乳补给与额外愉悦设施',
  underwater_critter_condo: '水生小动物额外愉悦设施',
  critter_feeder: '小动物固体喂食设施',
  fish_feeder: '水生小动物喂食设施',
  smart_battery: '发电启停自动化储能控制',
  power_transformer_small: '1 kW 支路变压保护',
  ceiling_light: '照明/光照条件补充',
  glass_ceiling_light: '强光照条件补充',
  sun_lamp: '高照度植物照明',
};

const METAL_VOLCANO_MATERIAL_TO_GEYSER_ID: Record<string, string> = {
  copper: 'copper_volcano',
  copper_ore: 'copper_volcano',
  molten_copper: 'copper_volcano',
  iron: 'iron_volcano',
  iron_ore: 'iron_volcano',
  molten_iron: 'iron_volcano',
  gold: 'gold_volcano',
  gold_amalgam: 'gold_volcano',
  molten_gold: 'gold_volcano',
  aluminum: 'aluminum_volcano',
  aluminum_ore: 'aluminum_volcano',
  molten_aluminum: 'aluminum_volcano',
  cobalt: 'cobalt_volcano',
  cobalt_ore: 'cobalt_volcano',
  molten_cobalt: 'cobalt_volcano',
  tungsten: 'tungsten_volcano',
  wolframite: 'tungsten_volcano',
  molten_tungsten: 'tungsten_volcano',
  niobium: 'niobium_volcano',
  molten_niobium: 'niobium_volcano',
  nickel: 'nickel_volcano',
  nickel_ore: 'nickel_volcano',
  molten_nickel: 'nickel_volcano',
};

const METAL_VOLCANO_GEYSER_IDS = new Set([
  'copper_volcano',
  'iron_volcano',
  'gold_volcano',
  'aluminum_volcano',
  'cobalt_volcano',
  'tungsten_volcano',
  'niobium_volcano',
  'nickel_volcano',
]);

const GEYSER_PREFAB_TO_ID: Record<string, string> = {
  GeyserGeneric_molten_copper: 'copper_volcano',
  GeyserGeneric_molten_iron: 'iron_volcano',
  GeyserGeneric_molten_gold: 'gold_volcano',
  GeyserGeneric_molten_aluminum: 'aluminum_volcano',
  GeyserGeneric_molten_cobalt: 'cobalt_volcano',
  GeyserGeneric_molten_tungsten: 'tungsten_volcano',
  GeyserGeneric_molten_niobium: 'niobium_volcano',
  GeyserGeneric_molten_nickel: 'nickel_volcano',
  GeyserGeneric_big_volcano: 'major_volcano',
  GeyserGeneric_small_volcano: 'minor_volcano',
};

function isGeyserDef(def: BlueprintBuildingDef | undefined): boolean {
  if (!def) return false;
  return (
    Boolean(def.geyserId) ||
    def.id === 'metal_volcano' ||
    Boolean(def.gamePrefabId?.startsWith('GeyserGeneric_'))
  );
}

function resolveGeyserIdForBlueprintInst(
  def: BlueprintBuildingDef,
  materialId: string | undefined,
  allowedDlcSet: Set<DlcId>,
  referenceGeyserId?: string,
): string | null {
  if (def.geyserId) return def.geyserId;
  if (def.id === 'metal_volcano') {
    if (
      referenceGeyserId &&
      METAL_VOLCANO_GEYSER_IDS.has(referenceGeyserId) &&
      GEYSER_MAP[referenceGeyserId] &&
      allowedDlcSet.has(GEYSER_MAP[referenceGeyserId].dlc)
    ) {
      return referenceGeyserId;
    }
    if (materialId && METAL_VOLCANO_MATERIAL_TO_GEYSER_ID[materialId]) {
      const candidate = METAL_VOLCANO_MATERIAL_TO_GEYSER_ID[materialId];
      if (GEYSER_MAP[candidate] && allowedDlcSet.has(GEYSER_MAP[candidate].dlc)) {
        return candidate;
      }
    }
    return 'copper_volcano';
  }
  if (def.gamePrefabId && GEYSER_PREFAB_TO_ID[def.gamePrefabId]) {
    return GEYSER_PREFAB_TO_ID[def.gamePrefabId];
  }
  return null;
}

function chooseBestDietForCritter(
  spec: CritterSpec,
  allowedDlcSet: Set<DlcId>,
  blueprintPlantIds: Set<string>,
  blueprintProducedMaterials: Set<string>,
  preferredDietId?: string,
): { dietId: string; inferredReason?: string } {
  const validDiets = spec.diets.filter((d) => !d.dlc || allowedDlcSet.has(d.dlc));
  const pool = validDiets.length > 0 ? validDiets : spec.diets;
  if (pool.length === 0) return { dietId: '' };

  if (preferredDietId && pool.some((d) => d.id === preferredDietId)) {
    return { dietId: preferredDietId };
  }

  // 1. Live grazing plant explicitly placed in the blueprint (e.g. Drecko + Balm Lily, Pip + Arbor Tree)
  for (const diet of pool) {
    if (diet.livePlant?.plantId && blueprintPlantIds.has(diet.livePlant.plantId)) {
      return {
        dietId: diet.id,
        inferredReason:
          diet.id !== pool[0].id
            ? `匹配画布活体啃食植物「${WIKI_PLANT_MAP[diet.livePlant.plantId]?.name || diet.livePlant.plantId}」`
            : undefined,
      };
    }
  }

  // 2. Direct input material produced by blueprint plants or machines (e.g. Bonbon -> Nectar -> Spigot Seal)
  for (const diet of pool) {
    if (diet.input?.materialId && blueprintProducedMaterials.has(diet.input.materialId)) {
      return {
        dietId: diet.id,
        inferredReason:
          diet.id !== pool[0].id ? `匹配画布自产饲料（${diet.label}）` : undefined,
      };
    }
  }

  return { dietId: pool[0].id };
}

export interface RecipeQueueWeightItem {
  id: string;
  catalogBuildingId: string;
  mode: 'forever' | 'count';
  count: number;
  /** Share of a single physical machine's time (0..1; may sum > 1 if mixed forever+count) */
  share: number;
}

/**
 * Compute per-recipe time-share weights for a blueprint building's multi-recipe queue.
 * Shared between BlueprintRecipeQueuePanel (UI) and extractWorkbenchEntitiesFromBlueprint (calc).
 */
export function computeRecipeQueueWeights(
  queue: readonly BlueprintRecipeQueueItem[] | undefined,
  activeBuildingMap?: Record<string, BuildingRecipe>,
): RecipeQueueWeightItem[] {
  if (!queue || queue.length === 0) return [];
  const active = queue.filter(
    (item) =>
      item.enabled !== false &&
      Boolean(item.catalogBuildingId) &&
      (!activeBuildingMap || Boolean(activeBuildingMap[item.catalogBuildingId])),
  );
  if (active.length === 0) return [];
  if (active.length === 1) {
    const only = active[0];
    return [
      {
        id: only.id,
        catalogBuildingId: only.catalogBuildingId,
        mode: only.mode,
        count: Math.max(1, Math.round(only.count || 1)),
        share: 1,
      },
    ];
  }
  const foreverItems = active.filter((i) => i.mode === 'forever');
  const countItems = active.filter((i) => i.mode === 'count');

  if (countItems.length === 0) {
    const share = 1 / foreverItems.length;
    return foreverItems.map((i) => ({
      id: i.id,
      catalogBuildingId: i.catalogBuildingId,
      mode: 'forever',
      count: Math.max(1, Math.round(i.count || 1)),
      share,
    }));
  }

  if (foreverItems.length === 0) {
    const totalCount = countItems.reduce((sum, i) => sum + Math.max(1, Math.round(i.count || 1)), 0);
    return countItems.map((i) => {
      const c = Math.max(1, Math.round(i.count || 1));
      return {
        id: i.id,
        catalogBuildingId: i.catalogBuildingId,
        mode: 'count',
        count: c,
        share: c / totalCount,
      };
    });
  }

  // Mixed mode: forever items share 100% baseline; count items stay visible as parallel queued jobs
  const foreverShare = 1 / foreverItems.length;
  const countShare = Math.min(0.2, 1 / countItems.length);
  return active.map((i) => {
    const c = Math.max(1, Math.round(i.count || 1));
    return {
      id: i.id,
      catalogBuildingId: i.catalogBuildingId,
      mode: i.mode,
      count: c,
      share: i.mode === 'forever' ? foreverShare : countShare,
    };
  });
}

/**
 * Resolve the effective primary catalogBuildingId for a blueprint instance,
 * preferring the first active item in recipeQueue when present.
 */
export function resolvePrimaryCatalogIdForInstance(
  inst: { catalogBuildingId?: string; recipeQueue?: readonly BlueprintRecipeQueueItem[] },
  def: BlueprintBuildingDef | undefined,
): string | undefined {
  if (inst.recipeQueue && inst.recipeQueue.length > 0) {
    const firstActive = inst.recipeQueue.find((q) => q.enabled !== false && q.catalogBuildingId);
    if (firstActive) return firstActive.catalogBuildingId;
  }
  return inst.catalogBuildingId || def?.catalogBuildingId;
}

/**
 * Full entity extraction & context-aware inference from a BlueprintDocument:
 * - Production & logistics machines (with multi-recipe context inference)
 * - Plants (with wild/natural_tile, flower_pot trick, Farm Station, and critter pollination detection)
 * - Critters (with live-plant/self-produced diet matching and aquatic/incubator context)
 * - Geysers / Metal Volcanoes (with Geotuner count detection)
 * - Auxiliary powered/support buildings & DLC-skipped diagnostics
 */
export function extractWorkbenchEntitiesFromBlueprint(
  doc: BlueprintDocument,
  enabledDlcs: DlcId[],
  referenceModule?: UserCustomModule | null,
  availableGeysers?: GeyserInstance[],
): ExtractedBlueprintWorkbenchData {
  const allowedDlcSet = new Set<DlcId>(['base', ...enabledDlcs]);
  const defMap = getBlueprintDefMap(enabledDlcs);
  const allDefMap = getBlueprintDefMap();
  const activeBuildingMap = getActiveBuildingMap(enabledDlcs);
  const activeBuildings = getActiveBuildings(enabledDlcs);

  const prefabToCatalogId = new Map<string, string>();
  for (const b of activeBuildings) {
    if (b.gamePrefabId && !prefabToCatalogId.has(b.gamePrefabId)) {
      prefabToCatalogId.set(b.gamePrefabId, b.id);
    }
  }

  const inferences: BlueprintInferenceNote[] = [];
  const seenInferenceIds = new Set<string>();
  const addInference = (id: string, label: string, detail: string) => {
    if (seenInferenceIds.has(id)) return;
    seenInferenceIds.add(id);
    inferences.push({ id, label, detail });
  };

  const skippedMap = new Map<string, BlueprintSkippedSyncItem>();
  const addSkipped = (item: Omit<BlueprintSkippedSyncItem, 'count'>, inc = 1) => {
    const key = `${item.kind}:${item.id}:${item.reason}`;
    const existing = skippedMap.get(key);
    if (existing) existing.count += inc;
    else skippedMap.set(key, { ...item, count: inc });
  };

  const auxMap = new Map<string, BlueprintRecognizedAuxiliaryBuilding>();
  const addAuxiliary = (def: BlueprintBuildingDef) => {
    const existing = auxMap.get(def.id);
    const power = def.powerW || 0;
    if (existing) {
      existing.count += 1;
      existing.powerW += power;
    } else {
      auxMap.set(def.id, {
        defId: def.id,
        name: def.name,
        count: 1,
        powerW: power,
        roleNote: AUXILIARY_ROLE_NOTES[def.id],
      });
    }
  };

  // --- Pass 1: Scan substrate cells, context flags, liquid cells, and geysers ---
  const substrateByCell = new Map<string, string>();
  let hasFarmStation = false;
  let hasIncubator = false;
  let geotunerCount = 0;

  const refMetalVolcano = referenceModule?.geysers.find((g) =>
    METAL_VOLCANO_GEYSER_IDS.has(g.geyserId),
  );
  const geyserCounts = new Map<string, number>();
  const boundGeyserByInstId = new Map<string, GeyserInstance>();
  for (const g of availableGeysers ?? []) {
    boundGeyserByInstId.set(g.instanceId, g);
  }
  for (const g of referenceModule?.geysers ?? []) {
    if (!boundGeyserByInstId.has(g.instanceId)) {
      boundGeyserByInstId.set(g.instanceId, g);
    }
  }
  const boundGeysersOut: GeyserInstance[] = [];

  for (const inst of doc.buildings) {
    const def = defMap[inst.defId];
    if (!def) {
      const anyDef = allDefMap[inst.defId];
      if (anyDef && !allowedDlcSet.has(anyDef.dlc)) {
        addSkipped({
          kind: 'building',
          id: anyDef.id,
          name: anyDef.name,
          reason: 'dlc_disabled',
          requiredDlc: anyDef.dlc,
        });
      }
      continue;
    }

    if (
      def.id === 'natural_tile' ||
      def.id === 'flower_pot' ||
      def.id === 'farm_tile' ||
      def.id === 'hydroponic_tile' ||
      def.id === 'planter_box'
    ) {
      substrateByCell.set(cellKey(inst.x, inst.y), def.id);
    }

    if (def.id === 'farm_station') hasFarmStation = true;
    if (def.id === 'incubator') hasIncubator = true;
    if (def.id === 'geotuner') geotunerCount += 1;

    if (isGeyserDef(def)) {
      const bound = inst.boundGeyserInstanceId
        ? boundGeyserByInstId.get(inst.boundGeyserInstanceId)
        : undefined;
      const gid =
        bound?.geyserId ??
        resolveGeyserIdForBlueprintInst(
          def,
          inst.materialId,
          allowedDlcSet,
          refMetalVolcano?.geyserId,
        );
      if (gid) {
        const gSpec = GEYSER_MAP[gid];
        if (gSpec && !allowedDlcSet.has(gSpec.dlc)) {
          addSkipped({
            kind: 'geyser',
            id: gid,
            name: gSpec.name,
            reason: 'dlc_disabled',
            requiredDlc: gSpec.dlc,
          });
        } else if (gSpec) {
          if (bound) {
            boundGeysersOut.push({
              ...bound,
              count: 1,
            });
          } else {
            geyserCounts.set(gid, (geyserCounts.get(gid) || 0) + 1);
          }
          if (def.id === 'metal_volcano' && !bound && !refMetalVolcano) {
            addInference(
              `geyser:${gid}`,
              `金属火山 → ${gSpec.name}`,
              '画布中的通用金属火山已按默认金属火山映射（可在属性面板绑定具体实测火山，或在工作台切换金属品种）',
            );
          }
        }
      }
    }
  }

  const clampedGeotuners = Math.min(5, geotunerCount);
  const refGeyserById = new Map<string, GeyserInstance>();
  if (referenceModule) {
    for (const g of referenceModule.geysers) {
      if (!refGeyserById.has(g.geyserId)) refGeyserById.set(g.geyserId, g);
    }
  }

  const geysers: GeyserInstance[] = [];
  let gIdx = 0;
  const boundAgg = new Map<string, GeyserInstance>();
  for (const bg of boundGeysersOut) {
    const prev = boundAgg.get(bg.instanceId);
    if (prev) {
      prev.count += bg.count;
    } else {
      boundAgg.set(bg.instanceId, {
        ...bg,
        geotunerCount: bg.geotunerCount || clampedGeotuners,
      });
    }
  }
  for (const bg of boundAgg.values()) {
    geysers.push(bg);
  }
  for (const [geyserId, count] of geyserCounts.entries()) {
    const ref = refGeyserById.get(geyserId);
    if (ref) {
      geysers.push({
        ...ref,
        count,
        geotunerCount: ref.geotunerCount ?? clampedGeotuners,
      });
    } else {
      const base = createDefaultGeyserInstance(geyserId, undefined, clampedGeotuners);
      geysers.push({
        ...base,
        instanceId: `bp-g-${++gIdx}-${geyserId}`,
        count,
      });
    }
  }
  if (geysers.length > 0 && clampedGeotuners > 0) {
    addInference(
      'geotuner_link',
      `地质调谐仪 ×${clampedGeotuners}`,
      `已自动为画布间歇泉/火山配置 ${clampedGeotuners} 台调谐仪增产`,
    );
  }

  // --- Pass 2: Extract Plants with substrate / Farm Station / pollination context ---
  const rawCritterIds = new Set<string>();
  for (const c of doc.critters || []) {
    const cSpec = CRITTER_MAP[c.critterId];
    if (cSpec && allowedDlcSet.has(cSpec.dlc)) {
      rawCritterIds.add(c.critterId);
    }
  }
  const rawPlantIds = new Set<string>();
  for (const p of doc.plants || []) {
    const pSpec = WIKI_PLANT_MAP[p.plantId];
    if (pSpec && allowedDlcSet.has(pSpec.dlc)) {
      rawPlantIds.add(p.plantId);
    }
  }

  const hasGrubgrub = rawCritterIds.has('grubgrub');
  const hasMimika = rawPlantIds.has('plant_mimika_bud') || rawCritterIds.has('mimika');
  const hasSweetle = rawCritterIds.has('sweetle');

  const plantBuckets = new Map<
    string,
    { plantId: string; wild: boolean; flowerPot: boolean; count: number }
  >();

  for (const p of doc.plants || []) {
    const spec = WIKI_PLANT_MAP[p.plantId];
    if (!spec) {
      addSkipped({
        kind: 'plant',
        id: p.plantId,
        name: p.plantId,
        reason: 'unknown',
      });
      continue;
    }
    if (!allowedDlcSet.has(spec.dlc)) {
      addSkipped({
        kind: 'plant',
        id: spec.id,
        name: spec.name,
        reason: 'dlc_disabled',
        requiredDlc: spec.dlc,
      });
      continue;
    }

    const sameSub = substrateByCell.get(cellKey(p.x, p.y));
    const adjSub = p.hanging
      ? substrateByCell.get(cellKey(p.x, p.y - 1))
      : substrateByCell.get(cellKey(p.x, p.y + 1));
    const substrate = sameSub || adjSub;

    const effectiveWild = Boolean(
      p.wild || spec.wildOnly || (p.wild === undefined && substrate === 'natural_tile'),
    );
    const effectiveFlowerPot =
      !effectiveWild && canPlantUseFlowerPot(spec) && substrate === 'flower_pot';

    const key = `${spec.id}|${effectiveWild ? 1 : 0}|${effectiveFlowerPot ? 1 : 0}`;
    const existing = plantBuckets.get(key);
    if (existing) existing.count += 1;
    else {
      plantBuckets.set(key, {
        plantId: spec.id,
        wild: effectiveWild,
        flowerPot: effectiveFlowerPot,
        count: 1,
      });
    }
  }

  const refPlantByKey = new Map<string, ModulePlantItem>();
  const refPlantById = new Map<string, ModulePlantItem>();
  if (referenceModule) {
    for (const rp of referenceModule.plants) {
      const k = `${rp.plantId}|${rp.wild ? 1 : 0}|${rp.flowerPot ? 1 : 0}`;
      if (!refPlantByKey.has(k)) refPlantByKey.set(k, rp);
      if (!refPlantById.has(rp.plantId)) refPlantById.set(rp.plantId, rp);
    }
  }

  const plants: ModulePlantItem[] = [];
  let pIdx = 0;
  for (const bucket of plantBuckets.values()) {
    const spec = WIKI_PLANT_MAP[bucket.plantId]!;
    const k = `${bucket.plantId}|${bucket.wild ? 1 : 0}|${bucket.flowerPot ? 1 : 0}`;
    const ref = refPlantByKey.get(k) || refPlantById.get(bucket.plantId);

    let inferredBoost: PlantCritterBoost = 'none';
    if (hasGrubgrub) inferredBoost = 'grubgrub';
    else if (hasMimika && bucket.plantId !== 'plant_mimika_bud') inferredBoost = 'mimika';
    else if (hasSweetle) inferredBoost = 'sweetle';

    const critterBoost = ref?.critterBoost ?? inferredBoost;
    const farmerTouch = ref?.farmerTouch ?? (!bucket.wild && hasFarmStation);

    let inferredPrey = ref?.preferredPreyCritterId;
    if (!inferredPrey && spec.livePrey) {
      if (hasMimika && spec.livePrey.compatiblePreyIds.includes('mimika')) {
        inferredPrey = 'mimika';
        addInference(
          `plant_prey:${spec.id}:mimika`,
          `${spec.name.split(' ')[0]} → 捕食拟芽虫`,
          '检测到画布种植拟芽，自动匹配拟芽虫为活体猎物',
        );
      } else {
        const presentPrey = spec.livePrey.compatiblePreyIds.find((cid) => rawCritterIds.has(cid));
        if (presentPrey) inferredPrey = presentPrey;
      }
    }

    if (bucket.flowerPot) {
      addInference(
        `flower_pot:${spec.id}`,
        `${spec.name.split(' ')[0]} → 花盆白嫖`,
        '检测到植株位于花盆上方且仅需固体肥料，已自动启用花盆免肥',
      );
    }
    if (!ref && inferredBoost !== 'none') {
      const boostLabel =
        inferredBoost === 'grubgrub'
          ? '果虫磨蹭 +50%'
          : inferredBoost === 'mimika'
            ? '拟芽授粉 +25%'
            : '甜素照料 +5%';
      addInference(
        `plant_boost:${inferredBoost}`,
        `作物自动授粉：${boostLabel}`,
        '检测到画布中存在授粉/磨蹭生物，已自动计入作物生长加速',
      );
    }
    if (!ref && farmerTouch) {
      addInference(
        'farm_station_touch',
        '农业站微肥 +100%',
        '检测到画布中存在农业站，已为培育作物启用农业站微肥加成',
      );
    }

    plants.push({
      uid: ref?.uid || `bp-p-${++pIdx}-${bucket.plantId}`,
      plantId: bucket.plantId,
      count: bucket.count,
      wild: bucket.wild,
      flowerPot: bucket.flowerPot || undefined,
      critterBoost: critterBoost !== 'none' ? critterBoost : undefined,
      farmerTouch: farmerTouch || undefined,
      mutation: ref?.mutation,
      preferredPreyCritterId: inferredPrey,
    });
  }

  // --- Pass 3: Collect initial produced materials (from plants, geysers, non-ambiguous buildings) ---
  const producedMaterials = new Set<string>();
  const blueprintPlantIds = new Set<string>(plants.map((p) => p.plantId));
  let hasOpenSteamSource = false;
  let hasSteelRefinery = false;

  for (const p of plants) {
    const spec = WIKI_PLANT_MAP[p.plantId];
    if (!spec) continue;
    for (const o of spec.outputs) producedMaterials.add(o.materialId);
  }
  for (const g of geysers) {
    const gSpec = GEYSER_MAP[g.geyserId];
    if (!gSpec) continue;
    producedMaterials.add(gSpec.outputMaterialId);
    if (gSpec.outputMaterialId === 'steam') hasOpenSteamSource = true;
  }

  const liquidMaterials = new Set<string>();
  for (const liq of Object.values(doc.liquids || {})) {
    if (liq?.materialId) liquidMaterials.add(liq.materialId);
  }

  // Preliminary scan of catalog buildings to know what materials & steam sources exist
  for (const inst of doc.buildings) {
    const def = defMap[inst.defId];
    if (!def || isGeyserDef(def)) continue;
    const bid =
      (inst.catalogBuildingId && activeBuildingMap[inst.catalogBuildingId]
        ? inst.catalogBuildingId
        : undefined) ||
      (def.catalogBuildingId && activeBuildingMap[def.catalogBuildingId]
        ? def.catalogBuildingId
        : undefined) ||
      (def.gamePrefabId ? prefabToCatalogId.get(def.gamePrefabId) : undefined);
    if (!bid) continue;
    const spec = activeBuildingMap[bid];
    if (!spec) continue;
    if (bid === 'metal_refinery_steel') hasSteelRefinery = true;
    // Do not count steam_turbine's own outputs as an open steam source
    const group = spec.machineGroup || spec.id;
    if (group !== 'steam_turbine') {
      for (const o of spec.outputs) {
        producedMaterials.add(o.materialId);
        if (o.materialId === 'steam' && o.amountPerCycle > 0.001) {
          hasOpenSteamSource = true;
        }
      }
    }
  }

  // --- Pass 4: Extract Critters with smart diet matching ---
  const critterCounts = new Map<string, number>();
  for (const c of doc.critters || []) {
    const spec = CRITTER_MAP[c.critterId];
    if (!spec) {
      addSkipped({
        kind: 'critter',
        id: c.critterId,
        name: c.critterId,
        reason: 'unknown',
      });
      continue;
    }
    if (!allowedDlcSet.has(spec.dlc)) {
      addSkipped({
        kind: 'critter',
        id: spec.id,
        name: spec.name,
        reason: 'dlc_disabled',
        requiredDlc: spec.dlc,
      });
      continue;
    }
    critterCounts.set(spec.id, (critterCounts.get(spec.id) || 0) + 1);
  }

  const refCritterById = new Map<string, ModuleCritterItem>();
  if (referenceModule) {
    for (const rc of referenceModule.critters) {
      if (!refCritterById.has(rc.critterId)) refCritterById.set(rc.critterId, rc);
    }
  }

  const critters: ModuleCritterItem[] = [];
  let cIdx = 0;
  for (const [critterId, count] of critterCounts.entries()) {
    const spec = CRITTER_MAP[critterId]!;
    const ref = refCritterById.get(critterId);
    const chosen = chooseBestDietForCritter(
      spec,
      allowedDlcSet,
      blueprintPlantIds,
      producedMaterials,
      ref?.dietId,
    );
    if (chosen.inferredReason) {
      addInference(
        `critter_diet:${critterId}:${chosen.dietId}`,
        `${spec.name.split(' ')[0]} → ${spec.diets.find((d) => d.id === chosen.dietId)?.label || chosen.dietId}`,
        chosen.inferredReason,
      );
    }

    // Add critter excretion & shearing outputs to producedMaterials for downstream machine inference
    const dietObj = spec.diets.find((d) => d.id === chosen.dietId);
    if (dietObj) {
      for (const o of dietObj.outputs) producedMaterials.add(o.materialId);
    }
    for (const so of spec.shearingOutputs || []) producedMaterials.add(so.materialId);

    const inferredIncubation =
      ref?.incubationBoost ?? (hasIncubator ? 'incubator_lullaby' : undefined);

    critters.push({
      uid: ref?.uid || `bp-c-${++cIdx}-${critterId}`,
      critterId,
      dietId: chosen.dietId,
      count,
      tameHappy: ref?.tameHappy ?? true,
      aquaticGroomed: ref?.aquaticGroomed ?? Boolean(spec.isAquatic),
      eggMode: ref?.eggMode ?? 'hatch_meat',
      incubationBoost: inferredIncubation,
      seaquineMilkMode: ref?.seaquineMilkMode,
      happinessBonus: ref?.happinessBonus,
      processingOptions: ref?.processingOptions ? { ...ref.processingOptions } : undefined,
      preferredPreyCritterId: ref?.preferredPreyCritterId,
      extraDiets: ref?.extraDiets ? ref.extraDiets.map((ex) => ({ ...ex })) : undefined,
    });
  }

  // --- Pass 5: Extract Buildings with context-aware multi-recipe inference ---
  const refByBuildingId = new Map<string, BuildingEntry>();
  const refByMachineGroup = new Map<string, BuildingEntry>();
  if (referenceModule) {
    for (const entry of referenceModule.buildings) {
      if (!refByBuildingId.has(entry.buildingId)) {
        refByBuildingId.set(entry.buildingId, entry);
      }
      const r = activeBuildingMap[entry.buildingId];
      const grp = r?.machineGroup || entry.buildingId;
      if (!refByMachineGroup.has(grp)) {
        refByMachineGroup.set(grp, entry);
      }
    }
  }

  const buildingCounts = new Map<string, number>();
  // When any building instance uses multi-recipe recipeQueue, aggregate by machineGroup
  // so Workbench receives one physical machine pool with concurrent extraRecipes slots.
  const queuedGroupCounts = new Map<string, number>();
  const queuedGroupShares = new Map<string, Map<string, number>>();
  const queuedGroupMeta = new Map<string, { hasCountJob: boolean; totalCountJobs: number }>();
  const hasPowerWires = Object.keys(doc.conduits.power || {}).length > 0;
  let poweredAirlockCount = 0;
  let totalAirlockCount = 0;

  for (const inst of doc.buildings) {
    const def = defMap[inst.defId];
    if (!def || isGeyserDef(def)) continue;

    const rawCatalogId =
      (inst.catalogBuildingId && activeBuildingMap[inst.catalogBuildingId]
        ? inst.catalogBuildingId
        : undefined) ||
      (def.catalogBuildingId && activeBuildingMap[def.catalogBuildingId]
        ? def.catalogBuildingId
        : undefined) ||
      (def.gamePrefabId ? prefabToCatalogId.get(def.gamePrefabId) : undefined);

    if (!rawCatalogId || !activeBuildingMap[rawCatalogId]) {
      // Collect noteworthy non-catalog powered or ranch/farm/logistics support buildings
      const isNoteworthyAux =
        def.objectLayer === 'building' &&
        ((def.powerW && def.powerW !== 0) || Boolean(AUXILIARY_ROLE_NOTES[def.id]));
      if (isNoteworthyAux) {
        addAuxiliary(def);
      }
      continue;
    }

    if (rawCatalogId === 'mechanized_airlock') {
      totalAirlockCount += 1;
      if (hasPowerWires) {
        const occ = getOccupiedCells(def, inst.x, inst.y, inst.rotation);
        if (occ.some((c) => Boolean(doc.conduits.power[cellKey(c.x, c.y)]))) {
          poweredAirlockCount += 1;
        }
      }
    }

    const baseSpec = activeBuildingMap[rawCatalogId];
    const group = baseSpec.machineGroup || baseSpec.id;
    const queueWeights = computeRecipeQueueWeights(inst.recipeQueue, activeBuildingMap);
    if (queueWeights.length > 0) {
      queuedGroupCounts.set(group, (queuedGroupCounts.get(group) || 0) + 1);
      let shareMap = queuedGroupShares.get(group);
      if (!shareMap) {
        shareMap = new Map();
        queuedGroupShares.set(group, shareMap);
      }
      let hasCountJob = false;
      let totalCountJobs = 0;
      for (const qw of queueWeights) {
        shareMap.set(qw.catalogBuildingId, (shareMap.get(qw.catalogBuildingId) || 0) + qw.share);
        if (qw.mode === 'count') {
          hasCountJob = true;
          totalCountJobs += qw.count;
        }
      }
      if (hasCountJob) {
        const prevMeta = queuedGroupMeta.get(group) || { hasCountJob: false, totalCountJobs: 0 };
        queuedGroupMeta.set(group, {
          hasCountJob: true,
          totalCountJobs: prevMeta.totalCountJobs + totalCountJobs,
        });
      }
      continue;
    }

    const isExplicitInstanceOverride = Boolean(
      inst.catalogBuildingId &&
        inst.catalogBuildingId !== def.catalogBuildingId &&
        activeBuildingMap[inst.catalogBuildingId],
    );
    const refForGroup = refByMachineGroup.get(group);

    let resolvedId = rawCatalogId;
    if (!isExplicitInstanceOverride && !refForGroup) {
      // Context-aware multi-recipe inference
      if (
        group === 'steam_turbine' &&
        !hasOpenSteamSource &&
        activeBuildingMap['steam_turbine_closed_loop']
      ) {
        resolvedId = 'steam_turbine_closed_loop';
        addInference(
          'recipe:steam_turbine_closed_loop',
          '蒸汽涡轮机 → 闭环蒸汽室删热',
          '画布无开放蒸汽源，自动按闭环蒸汽室核算（消除多余蒸汽/水收支）',
        );
      } else if (group === 'petroleum_generator') {
        if (
          producedMaterials.has('ethanol') &&
          !producedMaterials.has('petroleum') &&
          activeBuildingMap['petroleum_generator_ethanol']
        ) {
          resolvedId = 'petroleum_generator_ethanol';
          addInference(
            'recipe:petroleum_generator_ethanol',
            '石油发电机 → 乙醇燃料',
            '检测到画布自产乙醇，自动切换为乙醇燃料闭合循环',
          );
        } else if (
          producedMaterials.has('biodiesel') &&
          !producedMaterials.has('petroleum') &&
          activeBuildingMap['petroleum_generator_biodiesel']
        ) {
          resolvedId = 'petroleum_generator_biodiesel';
          addInference(
            'recipe:petroleum_generator_biodiesel',
            '石油发电机 → 生物柴油燃料',
            '检测到画布自产生物柴油，自动切换为生物柴油燃料',
          );
        }
      } else if (group === 'polymer_press') {
        if (
          producedMaterials.has('nectar') &&
          !producedMaterials.has('petroleum') &&
          activeBuildingMap['polymer_press_nectar']
        ) {
          resolvedId = 'polymer_press_nectar';
          addInference(
            'recipe:polymer_press_nectar',
            '聚合物压塑器 → 花蜜配方',
            '检测到画布产出花蜜，自动切换花蜜塑化配方',
          );
        } else if (
          producedMaterials.has('natural_resin') &&
          !producedMaterials.has('petroleum') &&
          activeBuildingMap['polymer_press_resin']
        ) {
          resolvedId = 'polymer_press_resin';
          addInference(
            'recipe:polymer_press_resin',
            '聚合物压塑器 → 树脂配方',
            '检测到画布产出树脂，自动切换树脂塑化配方',
          );
        } else if (
          producedMaterials.has('brackwax') &&
          !producedMaterials.has('petroleum') &&
          activeBuildingMap['polymer_press_brackwax']
        ) {
          resolvedId = 'polymer_press_brackwax';
          addInference(
            'recipe:polymer_press_brackwax',
            '聚合物压塑器 → 咸乳蜡配方',
            '检测到画布产出咸乳蜡，自动切换咸乳蜡塑化配方',
          );
        }
      } else if (group === 'rock_crusher' && !hasSteelRefinery) {
        if (critterCounts.has('slogo') && activeBuildingMap['rock_crusher_slogo']) {
          resolvedId = 'rock_crusher_slogo';
          addInference(
            'recipe:rock_crusher_slogo',
            '碎石机 → 缓螺壳磨石灰',
            '检测到画布养殖缓螺，自动切换缓螺壳磨石灰配方',
          );
        } else if (critterCounts.has('glidgo') && activeBuildingMap['rock_crusher_glidgo']) {
          resolvedId = 'rock_crusher_glidgo';
          addInference(
            'recipe:rock_crusher_glidgo',
            '碎石机 → 金螺壳磨金汞齐',
            '检测到画布养殖金螺，自动切换金螺壳配方',
          );
        } else if (critterCounts.has('pokeshell') && activeBuildingMap['rock_crusher_pokeshell']) {
          resolvedId = 'rock_crusher_pokeshell';
        } else if (critterCounts.has('oakshell') && activeBuildingMap['rock_crusher_oakshell']) {
          resolvedId = 'rock_crusher_oakshell';
        }
      } else if (group === 'desalinator') {
        if (
          liquidMaterials.has('polluted_brine') &&
          !liquidMaterials.has('salt_water') &&
          activeBuildingMap['desalinator_murky_brine']
        ) {
          resolvedId = 'desalinator_murky_brine';
          addInference(
            'recipe:desalinator_murky_brine',
            '脱盐器 → 污染浓盐水',
            '检测到画布液池含污染浓盐水，自动切换对应脱盐配方',
          );
        } else if (
          liquidMaterials.has('brine') &&
          !liquidMaterials.has('salt_water') &&
          activeBuildingMap['desalinator_brine']
        ) {
          resolvedId = 'desalinator_brine';
          addInference(
            'recipe:desalinator_brine',
            '脱盐器 → 浓盐水',
            '检测到画布液池含浓盐水，自动切换浓盐水脱盐配方',
          );
        }
      }
    } else if (!isExplicitInstanceOverride && refForGroup) {
      // Preserve the recipe already chosen by the user in the linked Workbench module
      resolvedId = refForGroup.buildingId;
    }

    buildingCounts.set(resolvedId, (buildingCounts.get(resolvedId) || 0) + 1);
  }

  const AUTO_LOGISTICS_ROLES = new Set([
    'pump',
    'loader',
    'sweeper',
    'filter',
    'shutoff',
    'cooling',
  ]);
  const unpoweredAirlocksOnly =
    hasPowerWires && totalAirlockCount > 0 && poweredAirlockCount === 0;
  if (unpoweredAirlocksOnly) {
    addInference(
      'airlock:unpowered',
      '机械气闸未接电 → 0% 待机',
      '检测到机械气闸未接入电线，按无电控温门/气闸 0W 核算',
    );
  }

  const buildings: BuildingEntry[] = [];
  let bIdx = 0;

  // Merge non-queued buildingCounts into queued groups if the same machineGroup also has queued instances
  const queuedStandaloneIds = new Map<string, Map<string, number>>();
  for (const [buildingId, count] of buildingCounts.entries()) {
    const spec = activeBuildingMap[buildingId];
    const grp = spec?.machineGroup || buildingId;
    if (queuedGroupCounts.has(grp)) {
      queuedGroupCounts.set(grp, (queuedGroupCounts.get(grp) || 0) + count);
      let shareMap = queuedGroupShares.get(grp);
      if (!shareMap) {
        shareMap = new Map();
        queuedGroupShares.set(grp, shareMap);
      }
      shareMap.set(buildingId, (shareMap.get(buildingId) || 0) + count);
      if (!queuedStandaloneIds.has(grp)) queuedStandaloneIds.set(grp, new Map());
      queuedStandaloneIds.get(grp)!.set(buildingId, count);
      continue;
    }
    const ref = refByBuildingId.get(buildingId) || refByMachineGroup.get(grp);

    const isAutoLogistics = Boolean(
      spec?.logisticsSpec &&
        spec.logisticsSpec.medium !== 'control' &&
        AUTO_LOGISTICS_ROLES.has(spec.logisticsSpec.role),
    );
    const isAutoClosedTurbine = buildingId === 'steam_turbine_closed_loop';
    const isAutoOpenTurbine = buildingId === 'steam_turbine' && hasOpenSteamSource;

    const defaultAutoDuty = isAutoLogistics || isAutoClosedTurbine || isAutoOpenTurbine;
    const defaultUptime =
      buildingId === 'mechanized_airlock' && unpoweredAirlocksOnly
        ? 0
        : Math.round((spec?.defaultUptime ?? 1) * 100);

    buildings.push({
      instanceId: ref?.instanceId || `bp-b-${++bIdx}-${buildingId}`,
      buildingId,
      count,
      uptimePercent: ref ? ref.uptimePercent : defaultUptime,
      autoDutyFromFlow: ref ? ref.autoDutyFromFlow : defaultAutoDuty || undefined,
      autoDutyBasis: ref
        ? ref.autoDutyBasis
        : isAutoOpenTurbine
          ? 'supply'
          : undefined,
      autoDutyMaterialId: ref
        ? ref.autoDutyMaterialId
        : isAutoOpenTurbine
          ? 'steam'
          : undefined,
      supportEnabled: ref?.supportEnabled ?? false,
      supportStacks: ref?.supportStacks ?? 0,
      enabledStages: ref?.enabledStages,
      stageConfigs: ref?.stageConfigs,
      selectedFuelId: ref?.selectedFuelId,
      extraRecipes: ref?.extraRecipes,
    });
  }

  for (const [grp, totalCount] of queuedGroupCounts.entries()) {
    const shareMap = queuedGroupShares.get(grp);
    if (!shareMap || shareMap.size === 0) continue;
    const entries = Array.from(shareMap.entries()).sort((a, b) => b[1] - a[1]);
    const [primaryId, primaryShare] = entries[0];
    const primarySpec = activeBuildingMap[primaryId];
    const ref = refByBuildingId.get(primaryId) || refByMachineGroup.get(grp);
    const qMeta = queuedGroupMeta.get(grp);

    const toUptimePct = (share: number, isSinglePureDefault: boolean) => {
      if (isSinglePureDefault) {
        return ref ? ref.uptimePercent : Math.round((primarySpec?.defaultUptime ?? 1) * 100);
      }
      return Math.round((share / Math.max(1, totalCount)) * 1000) / 10;
    };

    const isSingle = entries.length === 1;
    const extraRecipes: BuildingRecipeSlot[] = entries.slice(1).map(([bid, share], idx) => ({
      slotId: `bp-q-${grp}-${idx + 1}`,
      buildingId: bid,
      uptimePercent: Math.round((share / Math.max(1, totalCount)) * 1000) / 10,
    }));

    if (qMeta?.hasCountJob && primarySpec) {
      addInference(
        `recipe_queue:${grp}`,
        `${primarySpec.machineName || primarySpec.name} → 定次配方队列`,
        `含 ${qMeta.totalCountJobs} 次定次生产目标，已按配方权重同步至工作台并行核算`,
      );
    }

    buildings.push({
      instanceId: ref?.instanceId || `bp-b-${++bIdx}-${primaryId}`,
      buildingId: primaryId,
      count: totalCount,
      uptimePercent: toUptimePct(primaryShare, isSingle && !qMeta?.hasCountJob),
      autoDutyFromFlow: isSingle ? ref?.autoDutyFromFlow : undefined,
      autoDutyBasis: isSingle ? ref?.autoDutyBasis : undefined,
      autoDutyMaterialId: isSingle ? ref?.autoDutyMaterialId : undefined,
      supportEnabled: ref?.supportEnabled ?? false,
      supportStacks: ref?.supportStacks ?? 0,
      enabledStages: ref?.enabledStages,
      stageConfigs: ref?.stageConfigs,
      selectedFuelId: ref?.selectedFuelId,
      extraRecipes: extraRecipes.length > 0 ? extraRecipes : undefined,
    });
  }

  // --- Pass 6: Infer ModuleDomain ---
  const hasIndustrialMachine = buildings.some((entry) => {
    const spec = activeBuildingMap[entry.buildingId];
    if (!spec || spec.logisticsSpec) return false;
    return (
      spec.inputs.length > 0 ||
      spec.outputs.length > 0 ||
      spec.powerW < 0 ||
      spec.category === 'refining' ||
      spec.category === 'oxygen' ||
      spec.category === 'power'
    );
  });

  let inferredDomain: ModuleDomain = 'industrial';
  if (critters.length > 0 && plants.length > 0) {
    inferredDomain = 'hybrid';
  } else if (critters.length > 0 && hasIndustrialMachine) {
    inferredDomain = 'hybrid';
  } else if (plants.length > 0 && hasIndustrialMachine) {
    inferredDomain = 'hybrid';
  } else if (critters.length > 0) {
    inferredDomain = 'ranching';
  } else if (plants.length > 0) {
    inferredDomain = 'farming';
  } else {
    inferredDomain = 'industrial';
  }

  const auxiliaryBuildings = Array.from(auxMap.values()).sort(
    (a, b) => Math.abs(b.powerW) - Math.abs(a.powerW) || b.count - a.count,
  );
  const auxiliaryPowerW = auxiliaryBuildings.reduce((sum, a) => sum + a.powerW, 0);
  const skippedItems = Array.from(skippedMap.values());

  return {
    buildings,
    plants,
    critters,
    geysers,
    inferredDomain,
    inferences,
    auxiliaryBuildings,
    auxiliaryPowerW,
    skippedItems,
  };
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
  return extractWorkbenchEntitiesFromBlueprint(doc, enabledDlcs, referenceModule).buildings;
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
    const slots =
      def.constructionSlots !== undefined
        ? def.constructionSlots
        : resolveBuildingConstruction(def).constructionSlots;
    if (slots.length === 0) continue;

    const cat: BlueprintBomRow['category'] =
      def.objectLayer === 'tile' || def.objectLayer === 'door'
        ? 'structure'
        : def.objectLayer.startsWith('bridge_') ||
            def.objectLayer.startsWith('pipe_sensor_') ||
            def.objectLayer === 'logic_node'
          ? 'conduit'
          : 'building';

    slots.forEach((slot, idx) => {
      const matId = resolveEffectiveSlotMaterialId(inst, idx, slot);
      if (matId) addMass(matId, cat, slot.massKg);
    });
  }

  for (const bw of Object.values(doc.backwalls)) {
    if (bw.defId === 'pixel_pack') {
      // PixelPack is 4x1 = 100 kg Glasses + 25 kg RefinedMetal => 25 kg glass + 6.25 kg gold per backwall cell
      const primaryMat = resolveEffectivePrimaryMaterialId(bw.materialId, 'glass', 'glass');
      addMass(primaryMat, 'structure', 25);
      addMass('gold', 'structure', 6.25);
      continue;
    }
    if (bw.defId === 'glass_drywall') {
      const matId = resolveEffectivePrimaryMaterialId(bw.materialId, 'glass', 'glass');
      addMass(matId, 'structure', 100);
      continue;
    }
    const def = defMap[bw.defId];
    const resolved = def ? resolveBuildingConstruction(def) : null;
    if (resolved && resolved.constructionSlots.length > 0) {
      resolved.constructionSlots.forEach((slot, idx) => {
        const matId =
          idx === 0
            ? resolveEffectivePrimaryMaterialId(bw.materialId, slot.category, slot.defaultMaterialId)
            : slot.defaultMaterialId;
        if (matId) addMass(matId, 'structure', slot.massKg);
      });
    } else {
      const fallbackMass = bw.defId === 'tempshift_plate' ? 800 : 100;
      const fallbackCat = bw.defId === 'tempshift_plate' ? 'any_buildable' : 'raw_mineral_or_wood';
      const matId = resolveEffectivePrimaryMaterialId(bw.materialId, fallbackCat, 'igneous_rock');
      addMass(matId, 'structure', fallbackMass);
    }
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
      const resolved = resolveConduitConstruction(cell.variant);
      resolved.slots.forEach((slot, idx) => {
        const matId =
          idx === 0
            ? resolveEffectivePrimaryMaterialId(cell.materialId, slot.category, slot.defaultMaterialId)
            : slot.defaultMaterialId;
        if (matId) addMass(matId, 'conduit', slot.massKg);
      });
    }
  }

  for (const liq of Object.values(doc.liquids)) {
    addMass(liq.materialId, 'liquid', liq.massKg || 0);
  }

  return Array.from(buckets.values()).sort((a, b) => b.massKg - a.massKg);
}

/**
 * Live shadow analysis reusing the exact 6-stage Workbench pure-function pipeline
 * across buildings, plants, critters, and geysers/volcanoes.
 */
export function analyzeBlueprintWithWorkbench(
  doc: BlueprintDocument,
  enabledDlcs: DlcId[],
  linkedModule?: UserCustomModule | null,
  stochasticYieldMode: StochasticYieldMode = 'expected',
  availableGeysers?: GeyserInstance[],
): BlueprintWorkbenchSyncResult {
  const extracted = extractWorkbenchEntitiesFromBlueprint(
    doc,
    enabledDlcs,
    linkedModule,
    availableGeysers,
  );
  const baseModule = linkedModule || createBlankCustomModule(extracted.inferredDomain, doc.name);
  const syntheticModule: UserCustomModule = {
    ...baseModule,
    id: linkedModule?.id || `bp-shadow-${doc.id}`,
    name: doc.name,
    domain: linkedModule?.domain || extracted.inferredDomain,
    buildings: extracted.buildings,
    plants: extracted.plants,
    critters: extracted.critters,
    geysers: extracted.geysers,
  };

  const analysis = computeCustomModuleAnalysis(
    syntheticModule,
    1.0,
    enabledDlcs,
    stochasticYieldMode,
  );
  const catalogMachineCount = extracted.buildings.reduce((sum, e) => sum + e.count, 0);
  const plantCount = extracted.plants.reduce((sum, p) => sum + p.count, 0);
  const critterCount = extracted.critters.reduce((sum, c) => sum + c.count, 0);
  const geyserCount = extracted.geysers.reduce((sum, g) => sum + g.count, 0);
  const totalRecognizedCount = catalogMachineCount + plantCount + critterCount + geyserCount;
  const bomRows = computeBlueprintBom(doc, enabledDlcs);

  return {
    syntheticModule,
    analysis,
    catalogMachineCount,
    plantCount,
    critterCount,
    geyserCount,
    totalRecognizedCount,
    inferredDomain: extracted.inferredDomain,
    inferences: extracted.inferences,
    auxiliaryBuildings: extracted.auxiliaryBuildings,
    auxiliaryPowerW: extracted.auxiliaryPowerW,
    skippedItems: extracted.skippedItems,
    bomRows,
  };
}

/**
 * Build a pending placement checklist comparing a Workbench module's buildings,
 * plants, critters, and geysers against what has already been placed in the blueprint canvas.
 */
export function buildPendingChecklistFromModule(
  doc: BlueprintDocument,
  module: UserCustomModule | null | undefined,
  enabledDlcs: DlcId[],
): BlueprintPendingChecklistItem[] {
  if (!module) return [];
  const hasAny =
    module.buildings.length > 0 ||
    module.plants.length > 0 ||
    module.critters.length > 0 ||
    module.geysers.length > 0;
  if (!hasAny) return [];

  const defMap = getBlueprintDefMap(enabledDlcs);
  const activeBuildingMap = getActiveBuildingMap(enabledDlcs);
  const items: BlueprintPendingChecklistItem[] = [];

  // 1. Buildings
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

  for (const item of requiredByDef.values()) {
    const placed = placedByDef.get(item.defId) || 0;
    items.push({
      ...item,
      kind: 'building',
      placedCount: placed,
      remainingCount: Math.max(0, item.requiredCount - placed),
    });
  }

  // 2. Plants
  const requiredPlants = new Map<string, number>();
  for (const p of module.plants) {
    if (p.count <= 0) continue;
    requiredPlants.set(p.plantId, (requiredPlants.get(p.plantId) || 0) + Math.ceil(p.count));
  }
  const placedPlants = new Map<string, number>();
  for (const p of doc.plants || []) {
    placedPlants.set(p.plantId, (placedPlants.get(p.plantId) || 0) + 1);
  }
  for (const [plantId, req] of requiredPlants.entries()) {
    const placed = placedPlants.get(plantId) || 0;
    items.push({
      defId: `plant:${plantId}`,
      kind: 'plant',
      catalogBuildingId: plantId,
      name: WIKI_PLANT_MAP[plantId]?.name || plantId,
      requiredCount: req,
      placedCount: placed,
      remainingCount: Math.max(0, req - placed),
    });
  }

  // 3. Critters
  const requiredCritters = new Map<string, number>();
  for (const c of module.critters) {
    if (c.count <= 0) continue;
    requiredCritters.set(c.critterId, (requiredCritters.get(c.critterId) || 0) + Math.ceil(c.count));
  }
  const placedCritters = new Map<string, number>();
  for (const c of doc.critters || []) {
    placedCritters.set(c.critterId, (placedCritters.get(c.critterId) || 0) + 1);
  }
  for (const [critterId, req] of requiredCritters.entries()) {
    const placed = placedCritters.get(critterId) || 0;
    items.push({
      defId: `critter:${critterId}`,
      kind: 'critter',
      catalogBuildingId: critterId,
      name: CRITTER_MAP[critterId]?.name || critterId,
      requiredCount: req,
      placedCount: placed,
      remainingCount: Math.max(0, req - placed),
    });
  }

  // 4. Geysers & Volcanoes (specific defs + legacy generic metal_volcano)
  const requiredGeysers = new Map<string, number>();
  for (const g of module.geysers) {
    if (g.count > 0) {
      requiredGeysers.set(g.geyserId, (requiredGeysers.get(g.geyserId) || 0) + Math.ceil(g.count));
    }
  }
  let remainingGenericMetalVolcanoes = placedByDef.get('metal_volcano') || 0;
  for (const [gid, req] of requiredGeysers.entries()) {
    const specificDefId = `geyser_${gid}`;
    const placedSpecific = placedByDef.get(specificDefId) || 0;
    let placedGeneric = 0;
    if (METAL_VOLCANO_GEYSER_IDS.has(gid) && remainingGenericMetalVolcanoes > 0) {
      const deficit = Math.max(0, req - placedSpecific);
      placedGeneric = Math.min(remainingGenericMetalVolcanoes, deficit);
      remainingGenericMetalVolcanoes -= placedGeneric;
    }
    const placed = placedSpecific + placedGeneric;
    const def = defMap[specificDefId];
    items.push({
      defId: def ? specificDefId : 'metal_volcano',
      kind: 'geyser',
      catalogBuildingId: gid,
      name: def?.name || GEYSER_MAP[gid]?.name || gid,
      requiredCount: req,
      placedCount: placed,
      remainingCount: Math.max(0, req - placed),
    });
  }

  return items;
}

/**
 * Sync blueprint buildings, plants, critters, and geysers back into an existing Workbench module
 * (or create a new one with smart domain classification and synced notes).
 */
export function buildSyncedWorkbenchModuleFromBlueprint(
  doc: BlueprintDocument,
  enabledDlcs: DlcId[],
  existingModule?: UserCustomModule | null,
  availableGeysers?: GeyserInstance[],
): UserCustomModule {
  const extracted = extractWorkbenchEntitiesFromBlueprint(
    doc,
    enabledDlcs,
    existingModule,
    availableGeysers,
  );
  const nowIso = new Date().toISOString();

  if (existingModule) {
    return {
      ...existingModule,
      updatedAt: nowIso,
      buildings: extracted.buildings,
      plants: extracted.plants,
      critters: extracted.critters,
      geysers: extracted.geysers,
    };
  }

  const blank = createBlankCustomModule(extracted.inferredDomain, `${doc.name}（蓝图同步）`);
  const noteParts: string[] = [];
  if (doc.description) noteParts.push(doc.description);
  if (extracted.inferences.length > 0) {
    noteParts.push(
      `蓝图自动识别：${extracted.inferences.map((inf) => inf.label).join(' · ')}`,
    );
  }
  return {
    ...blank,
    updatedAt: nowIso,
    notes: noteParts.join('\n'),
    buildings: extracted.buildings,
    plants: extracted.plants,
    critters: extracted.critters,
    geysers: extracted.geysers,
  };
}

export interface BlueprintWorkbenchDiffItem {
  key: string;
  kind: BlueprintChecklistEntityKind;
  entityId: string;
  name: string;
  blueprintCount: number;
  workbenchCount: number;
  delta: number;
}

export interface BlueprintWorkbenchDiffResult {
  isSynced: boolean;
  totalDiffItems: number;
  addedCount: number;
  removedCount: number;
  items: BlueprintWorkbenchDiffItem[];
}

const DIFF_KIND_ORDER: Record<BlueprintChecklistEntityKind, number> = {
  building: 0,
  plant: 1,
  critter: 2,
  geyser: 3,
};

/**
 * Compare entities extracted from the blueprint canvas against an existing Workbench module
 * so both sides can display live sync status and a clear diff preview before overwriting.
 */
export function computeBlueprintWorkbenchDiff(
  doc: BlueprintDocument,
  module: UserCustomModule | null | undefined,
  enabledDlcs: DlcId[],
  availableGeysers?: GeyserInstance[],
): BlueprintWorkbenchDiffResult | null {
  if (!module) return null;
  const extracted = extractWorkbenchEntitiesFromBlueprint(
    doc,
    enabledDlcs,
    module,
    availableGeysers,
  );
  const activeBuildingMap = getActiveBuildingMap(enabledDlcs);
  const items: BlueprintWorkbenchDiffItem[] = [];

  const diffBucket = (
    kind: BlueprintChecklistEntityKind,
    bpMap: Map<string, number>,
    wbMap: Map<string, number>,
    resolveName: (id: string) => string,
  ) => {
    const ids = new Set<string>([...bpMap.keys(), ...wbMap.keys()]);
    for (const id of ids) {
      const bpCount = bpMap.get(id) || 0;
      const wbCount = wbMap.get(id) || 0;
      const delta = Number((bpCount - wbCount).toFixed(4));
      if (Math.abs(delta) <= 1e-4) continue;
      items.push({
        key: `${kind}:${id}`,
        kind,
        entityId: id,
        name: resolveName(id),
        blueprintCount: Number(bpCount.toFixed(4)),
        workbenchCount: Number(wbCount.toFixed(4)),
        delta,
      });
    }
  };

  // Buildings
  const bpBuildings = new Map<string, number>();
  for (const e of extracted.buildings) {
    if (e.count > 0) bpBuildings.set(e.buildingId, (bpBuildings.get(e.buildingId) || 0) + e.count);
  }
  const wbBuildings = new Map<string, number>();
  for (const e of module.buildings) {
    if (e.count > 0) wbBuildings.set(e.buildingId, (wbBuildings.get(e.buildingId) || 0) + e.count);
  }
  diffBucket('building', bpBuildings, wbBuildings, (id) => activeBuildingMap[id]?.name || id);

  // Plants
  const bpPlants = new Map<string, number>();
  for (const e of extracted.plants) {
    if (e.count > 0) bpPlants.set(e.plantId, (bpPlants.get(e.plantId) || 0) + e.count);
  }
  const wbPlants = new Map<string, number>();
  for (const e of module.plants) {
    if (e.count > 0) wbPlants.set(e.plantId, (wbPlants.get(e.plantId) || 0) + e.count);
  }
  diffBucket('plant', bpPlants, wbPlants, (id) => WIKI_PLANT_MAP[id]?.name || id);

  // Critters
  const bpCritters = new Map<string, number>();
  for (const e of extracted.critters) {
    if (e.count > 0) bpCritters.set(e.critterId, (bpCritters.get(e.critterId) || 0) + e.count);
  }
  const wbCritters = new Map<string, number>();
  for (const e of module.critters) {
    if (e.count > 0) wbCritters.set(e.critterId, (wbCritters.get(e.critterId) || 0) + e.count);
  }
  diffBucket('critter', bpCritters, wbCritters, (id) => CRITTER_MAP[id]?.name || id);

  // Geysers
  const bpGeysers = new Map<string, number>();
  for (const e of extracted.geysers) {
    if (e.count > 0) bpGeysers.set(e.geyserId, (bpGeysers.get(e.geyserId) || 0) + e.count);
  }
  const wbGeysers = new Map<string, number>();
  for (const e of module.geysers) {
    if (e.count > 0) wbGeysers.set(e.geyserId, (wbGeysers.get(e.geyserId) || 0) + e.count);
  }
  diffBucket('geyser', bpGeysers, wbGeysers, (id) => GEYSER_MAP[id]?.name || id);

  items.sort((a, b) => {
    const kindDiff = DIFF_KIND_ORDER[a.kind] - DIFF_KIND_ORDER[b.kind];
    if (kindDiff !== 0) return kindDiff;
    const absDiff = Math.abs(b.delta) - Math.abs(a.delta);
    if (absDiff !== 0) return absDiff;
    return a.name.localeCompare(b.name, 'zh-CN');
  });

  const addedCount = items.filter((i) => i.delta > 0).length;
  const removedCount = items.filter((i) => i.delta < 0).length;

  return {
    isSynced: items.length === 0,
    totalDiffItems: items.length,
    addedCount,
    removedCount,
    items,
  };
}
