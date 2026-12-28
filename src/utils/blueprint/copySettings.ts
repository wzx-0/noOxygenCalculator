import {
  isMaterialAllowedForCategory,
  patchBuildingSlotMaterial,
  resolveBuildingConstruction,
  resolveEffectiveSlotMaterialId,
} from '../../data/blueprintConstruction';
import type {
  BlueprintBuildingDef,
  BlueprintBuildingInstance,
  BlueprintCopySettingsScope,
  BlueprintRecipeQueueItem,
} from '../../types/blueprint';
import { getAutomationControlSpec } from './automationSettings';
import { getPlanterSpec } from './plantRegistry';
import { hasAutomatableComponent, isTreeFilterableBuilding } from './storageFilterCatalog';

export interface CopySettingsMeta {
  hasMaterials: boolean;
  hasRecipes: boolean;
  hasAutomation: boolean;
  hasStorage: boolean;
  hasPlant: boolean;
  hasDoor: boolean;
  slotCount: number;
}

export function getCopyableSettingsMeta(
  source: BlueprintBuildingInstance,
  def: BlueprintBuildingDef | undefined,
): CopySettingsMeta {
  if (!def || source.modPrefabId) {
    return {
      hasMaterials: false,
      hasRecipes: false,
      hasAutomation: false,
      hasStorage: false,
      hasPlant: false,
      hasDoor: false,
      slotCount: 0,
    };
  }
  const resolved = resolveBuildingConstruction(def);
  const hasMaterials =
    resolved.materialCategory !== 'none' && resolved.constructionSlots.length > 0;
  const hasRecipes =
    Boolean(def.catalogBuildingId) ||
    Boolean(source.catalogBuildingId) ||
    Boolean(source.recipeQueue && source.recipeQueue.length > 0);
  const hasAutomation = Boolean(getAutomationControlSpec(def.id)) || Boolean(source.note);
  const hasStorage = isTreeFilterableBuilding(def.id);
  const hasPlant = Boolean(getPlanterSpec(def.id));
  const hasDoor = def.objectLayer === 'door';

  return {
    hasMaterials,
    hasRecipes,
    hasAutomation,
    hasStorage,
    hasPlant,
    hasDoor,
    slotCount: resolved.constructionSlots.length,
  };
}

export function createDefaultCopyScope(
  source: BlueprintBuildingInstance,
  def: BlueprintBuildingDef | undefined,
): BlueprintCopySettingsScope {
  const meta = getCopyableSettingsMeta(source, def);
  return {
    materials: meta.hasMaterials,
    recipes: meta.hasRecipes,
    automation: meta.hasAutomation,
    storage: meta.hasStorage,
    plant: meta.hasPlant,
    door: meta.hasDoor,
  };
}

export interface CopySettingsApplyResult {
  applied: boolean;
  patch: Partial<BlueprintBuildingInstance>;
  appliedFields: Array<keyof BlueprintCopySettingsScope>;
  materialSlotsCopied: number;
  skippedReason?: string;
}

function cloneRecipeQueueForCopy(
  queue: readonly BlueprintRecipeQueueItem[] | undefined,
): BlueprintRecipeQueueItem[] | undefined {
  if (!queue || queue.length === 0) return undefined;
  return queue.map((item, idx) => ({
    ...item,
    id: `rq_${Date.now().toString(36)}_${idx}_${Math.random().toString(36).slice(2, 5)}`,
  }));
}

/**
 * Pure ONI-style CopyBuildingSettings engine with full multi-slot construction material support.
 * - Same building type (source.defId === target.defId): copies all enabled compatible settings.
 * - Different building type: copies construction materials slot-by-slot wherever the material
 *   is allowed for the target slot's ONI material category (same-category match first, then any slot).
 */
export function computeCopySettingsPatch(
  source: BlueprintBuildingInstance,
  target: BlueprintBuildingInstance,
  defMap: Record<string, BlueprintBuildingDef>,
  scope: BlueprintCopySettingsScope,
): CopySettingsApplyResult {
  const empty: CopySettingsApplyResult = {
    applied: false,
    patch: {},
    appliedFields: [],
    materialSlotsCopied: 0,
  };
  if (source.uid === target.uid) {
    return { ...empty, skippedReason: '源建筑自身' };
  }
  if (source.modPrefabId || target.modPrefabId) {
    return { ...empty, skippedReason: '第三方 Mod 占位块暂不支持复制设置' };
  }
  const srcDef = defMap[source.defId];
  const tgtDef = defMap[target.defId];
  if (!srcDef || !tgtDef) {
    return { ...empty, skippedReason: '未找到建筑定义' };
  }

  const sameDef = source.defId === target.defId;
  const patch: Partial<BlueprintBuildingInstance> = {};
  const appliedFields: Array<keyof BlueprintCopySettingsScope> = [];
  let materialSlotsCopied = 0;

  // 1. Construction Materials (all slots, works both same-def and cross-def by category compatibility)
  if (scope.materials) {
    const srcSlots = resolveBuildingConstruction(srcDef).constructionSlots;
    const tgtSlots = resolveBuildingConstruction(tgtDef).constructionSlots;
    if (srcSlots.length > 0 && tgtSlots.length > 0) {
      let workingTarget = {
        materialId: target.materialId,
        materialIds: target.materialIds ? [...target.materialIds] : undefined,
      };
      for (let tIdx = 0; tIdx < tgtSlots.length; tIdx++) {
        const tSlot = tgtSlots[tIdx];
        if (tSlot.category === 'none') continue;
        let chosenMatId: string | null = null;

        if (sameDef && tIdx < srcSlots.length) {
          const sMat = resolveEffectiveSlotMaterialId(source, tIdx, srcSlots[tIdx]);
          if (sMat && isMaterialAllowedForCategory(sMat, tSlot.category)) {
            chosenMatId = sMat;
          }
        } else {
          // Cross-def: prefer matching slot index with same/compatible category first
          if (tIdx < srcSlots.length) {
            const sMat = resolveEffectiveSlotMaterialId(source, tIdx, srcSlots[tIdx]);
            if (sMat && isMaterialAllowedForCategory(sMat, tSlot.category)) {
              chosenMatId = sMat;
            }
          }
          // Fallback: search any source slot whose effective material fits the target slot category
          if (!chosenMatId) {
            for (let sIdx = 0; sIdx < srcSlots.length; sIdx++) {
              const sMat = resolveEffectiveSlotMaterialId(source, sIdx, srcSlots[sIdx]);
              if (sMat && isMaterialAllowedForCategory(sMat, tSlot.category)) {
                chosenMatId = sMat;
                break;
              }
            }
          }
        }

        if (chosenMatId) {
          const matPatch = patchBuildingSlotMaterial(workingTarget, tgtSlots, tIdx, chosenMatId);
          workingTarget = {
            materialId: matPatch.materialId,
            materialIds: matPatch.materialIds,
          };
          materialSlotsCopied++;
        }
      }

      if (materialSlotsCopied > 0) {
        patch.materialId = workingTarget.materialId;
        patch.materialIds = workingTarget.materialIds;
        appliedFields.push('materials');
      }
    }
  }

  // 2. Same-building-type functional settings
  if (sameDef) {
    if (scope.recipes && (source.catalogBuildingId || (source.recipeQueue && source.recipeQueue.length > 0))) {
      patch.catalogBuildingId = source.catalogBuildingId;
      patch.recipeQueue = cloneRecipeQueueForCopy(source.recipeQueue);
      appliedFields.push('recipes');
    }

    if (scope.automation && (Boolean(getAutomationControlSpec(srcDef.id)) || source.note !== undefined)) {
      patch.note = source.note;
      appliedFields.push('automation');
    }

    if (scope.storage && isTreeFilterableBuilding(srcDef.id)) {
      patch.storageFilterTags = source.storageFilterTags
        ? [...source.storageFilterTags]
        : undefined;
      if (hasAutomatableComponent(srcDef.id)) {
        patch.automationOnly = source.automationOnly;
      }
      patch.onlyFetchMarkedItems = source.onlyFetchMarkedItems;
      appliedFields.push('storage');
    }

    if (scope.plant && getPlanterSpec(srcDef.id)) {
      patch.plantedSeedId = source.plantedSeedId;
      patch.plantedFilterTag = source.plantedFilterTag;
      patch.autoReplacePlant = source.autoReplacePlant;
      appliedFields.push('plant');
    }

    if (scope.door && srcDef.objectLayer === 'door') {
      patch.isOpen = source.isOpen;
      appliedFields.push('door');
    }
  } else if (isTreeFilterableBuilding(srcDef.id) && isTreeFilterableBuilding(tgtDef.id) && scope.storage) {
    // Storage filters are also cleanly compatible across storage bins / conveyor loaders
    patch.storageFilterTags = source.storageFilterTags ? [...source.storageFilterTags] : undefined;
    patch.onlyFetchMarkedItems = source.onlyFetchMarkedItems;
    if (hasAutomatableComponent(srcDef.id) && hasAutomatableComponent(tgtDef.id)) {
      patch.automationOnly = source.automationOnly;
    }
    appliedFields.push('storage');
  }

  if (appliedFields.length === 0) {
    return {
      ...empty,
      skippedReason: sameDef
        ? '当前未勾选任何可复制设置'
        : scope.materials
          ? '目标建筑材质类别不兼容'
          : '仅同类建筑可复制功能配置（可勾选「建造材料」跨建筑刷材质）',
    };
  }

  return {
    applied: true,
    patch,
    appliedFields,
    materialSlotsCopied,
  };
}

export const COPY_SCOPE_LABEL: Record<keyof BlueprintCopySettingsScope, string> = {
  materials: '建造材料',
  recipes: '配方队列',
  automation: '参数',
  storage: '筛选',
  plant: '作物',
  door: '门状态',
};

export function summarizeCopyFields(fields: Array<keyof BlueprintCopySettingsScope>): string {
  return fields.map((f) => COPY_SCOPE_LABEL[f]).join('、');
}
