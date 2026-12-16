import { ALL_MATERIAL_MAP } from '../../data/activeCatalog';
import { CRITTER_MAP, FOOD_RECIPES } from '../../data/critters';
import { SHARED_CATALOG } from '../../data/sharedCatalog';
import type {
  EggOutputMode,
  FoodRecipe,
  FoodRecipeIngredient,
  ResourceFlow,
} from '../../types/oni';
import {
  computeCritterEggAndSpaceMetrics,
  computeCritterMetabolismMult,
} from './critterMetrics';

export interface FoodIngredientRequirement {
  ingredient: FoodRecipeIngredient;
  requiredPerCycle: number;
  availablePerCycle: number;
  deficitPerCycle: number;
  coverageRatio: number;
  suggestedPlantId?: string;
  suggestedPlantName?: string;
  suggestedPlantDomesticCount: number | null;
  suggestedPlantWildCount: number | null;
  suggestedCritterId?: string;
  suggestedCritterName?: string;
}

export interface FoodProcessingChainResult {
  recipe: FoodRecipe;
  primaryAvailable: number;
  potentialPortionsPerCycle: number;
  potentialKcalPerCycle: number;
  potentialDupesFed: number;
  otherRequirements: FoodIngredientRequirement[];
  constrainedPortionsPerCycle: number;
  constrainedKcalPerCycle: number;
  constrainedDupesFed: number;
  limitingMaterialId: string | null;
  allSupplied: boolean;
}

export function computeFoodProcessingChain(
  recipe: FoodRecipe,
  availableMaterials: Record<string, number>,
  plantSpecMap: Record<string, { id: string; name: string; outputs: ResourceFlow[] }>,
): FoodProcessingChainResult {
  const primaryAvailable = Math.max(0, availableMaterials[recipe.primaryMaterialId] || 0);
  const potentialPortionsPerCycle =
    recipe.primaryAmountPerUnit > 0 ? primaryAvailable / recipe.primaryAmountPerUnit : 0;
  const potentialKcalPerCycle = potentialPortionsPerCycle * recipe.kcalPerUnit;
  const potentialDupesFed = potentialKcalPerCycle / 1000;

  let constrainedPortionsPerCycle = potentialPortionsPerCycle;
  let limitingMaterialId: string | null = null;

  const otherRequirements: FoodIngredientRequirement[] = recipe.otherIngredients.map((ing) => {
    const requiredPerCycle = potentialPortionsPerCycle * ing.amountPerUnit;
    const availablePerCycle = Math.max(0, availableMaterials[ing.materialId] || 0);
    const deficitPerCycle = Math.max(0, requiredPerCycle - availablePerCycle);
    const coverageRatio =
      requiredPerCycle > 0.0001 ? Math.min(1, availablePerCycle / requiredPerCycle) : 1;

    if (ing.amountPerUnit > 0) {
      const capPortions = availablePerCycle / ing.amountPerUnit;
      if (capPortions < constrainedPortionsPerCycle - 0.0001) {
        constrainedPortionsPerCycle = capPortions;
        limitingMaterialId = ing.materialId;
      }
    }

    let suggestedPlantName: string | undefined;
    let suggestedPlantDomesticCount: number | null = null;
    let suggestedPlantWildCount: number | null = null;
    if (ing.suggestedPlantId && plantSpecMap[ing.suggestedPlantId]) {
      const pSpec = plantSpecMap[ing.suggestedPlantId];
      suggestedPlantName = pSpec.name;
      const outFlow = pSpec.outputs.find((o) => o.materialId === ing.materialId);
      if (outFlow && outFlow.amountPerCycle > 0 && deficitPerCycle > 0.0001) {
        suggestedPlantDomesticCount = Math.ceil(deficitPerCycle / outFlow.amountPerCycle);
        suggestedPlantWildCount = Math.ceil(deficitPerCycle / (outFlow.amountPerCycle * 0.25));
      }
    }

    let suggestedCritterName: string | undefined;
    if (ing.suggestedCritterId && CRITTER_MAP[ing.suggestedCritterId]) {
      suggestedCritterName = CRITTER_MAP[ing.suggestedCritterId].name;
    }

    return {
      ingredient: ing,
      requiredPerCycle,
      availablePerCycle,
      deficitPerCycle,
      coverageRatio,
      suggestedPlantId: ing.suggestedPlantId,
      suggestedPlantName,
      suggestedPlantDomesticCount,
      suggestedPlantWildCount,
      suggestedCritterId: ing.suggestedCritterId,
      suggestedCritterName,
    };
  });

  const constrainedKcalPerCycle = constrainedPortionsPerCycle * recipe.kcalPerUnit;
  const constrainedDupesFed = constrainedKcalPerCycle / 1000;
  const allSupplied = otherRequirements.every((r) => r.deficitPerCycle <= 0.0001);

  return {
    recipe,
    primaryAvailable,
    potentialPortionsPerCycle,
    potentialKcalPerCycle,
    potentialDupesFed,
    otherRequirements,
    constrainedPortionsPerCycle,
    constrainedKcalPerCycle,
    constrainedDupesFed,
    limitingMaterialId,
    allSupplied,
  };
}

export interface ReversePlanCritterNeed {
  critterId: string;
  critterName: string;
  dietId: string;
  count: number;
  stablesCount96Tile: number;
  maxPerStable: number;
  tilesPerCritter: number;
  totalTilesNeeded: number;
  eggMode: EggOutputMode;
  materialId: string;
  requiredPerCycle: number;
  source: 'primary' | 'secondary';
}

export interface ReversePlanPlantNeed {
  plantId: string;
  plantName: string;
  materialId: string;
  requiredPerCycle: number;
  unitLabel: FoodRecipeIngredient['unitLabel'];
  domesticCount: number;
  wildCount: number;
  isWildOnly: boolean;
  source: 'primary' | 'secondary' | 'live_feed';
}

export interface ReverseRanchPlan {
  recipeId: string;
  recipeName: string;
  cookedIn: string;
  quality: number;
  kcalPerUnit: number;
  targetDupes: number;
  totalKcalPerCycle: number;
  rawMeatKgPerCycle: number;
  primaryMaterialId: FoodRecipe['primaryMaterialId'];
  primaryUnitLabel: FoodRecipeIngredient['unitLabel'];
  isPlantPrimary: boolean;
  eggMode: EggOutputMode;
  portionsPerCycle: number;
  critterName: string;
  critterCount: number;
  tilesPerCritter: number;
  totalTilesNeeded: number;
  stablesCount96Tile: number;
  maxPerStable: number;
  eggIntervalCycles: number | null;
  totalEggsPerCycle: number;
  dietLabel: string;
  feedSummary: string;
  livePlantDomestic: number | null;
  livePlantWild: number | null;
  livePlantName: string | null;
  requiredCritters: ReversePlanCritterNeed[];
  requiredPlants: ReversePlanPlantNeed[];
  otherRecipeIngredients: Array<{
    materialId: string;
    requiredPerCycle: number;
    unitLabel: FoodRecipeIngredient['unitLabel'];
    role: FoodRecipeIngredient['role'];
    intermediateLabel?: string;
    suggestedPlantId?: string;
    suggestedCritterId?: string;
    note?: string;
  }>;
  byproducts: Array<{ materialId: string; amountPerCycle: number }>;
  note?: string;
}

const CATALOG_PLANT_MAP = Object.fromEntries(SHARED_CATALOG.plants.map((p) => [p.id, p]));

export function computeReverseRanchPlan(
  targetDupes: number,
  recipeId: string,
  aquaticGroomed: boolean,
): ReverseRanchPlan | null {
  const recipe = FOOD_RECIPES.find((r) => r.id === recipeId);
  if (!recipe) return null;

  const safeDupes = Math.max(1, targetDupes);
  const totalKcalPerCycle = safeDupes * 1000;
  const portionsPerCycle = totalKcalPerCycle / Math.max(1, recipe.kcalPerUnit);
  const primaryAmountNeeded = portionsPerCycle * recipe.primaryAmountPerUnit;
  const primaryUnitLabel: FoodRecipeIngredient['unitLabel'] = recipe.primaryUnitLabel || 'kg';

  const requiredCritters: ReversePlanCritterNeed[] = [];
  const requiredPlants: ReversePlanPlantNeed[] = [];
  const byproducts: Array<{ materialId: string; amountPerCycle: number }> = [];

  const addPlantNeed = (
    plantId: string,
    materialId: string,
    requiredPerCycle: number,
    unitLabel: FoodRecipeIngredient['unitLabel'],
    source: ReversePlanPlantNeed['source'],
    overrideDomestic?: number,
    overrideWild?: number,
  ) => {
    const pSpec = CATALOG_PLANT_MAP[plantId];
    if (!pSpec) return;
    const outFlow = pSpec.outputs.find((o) => o.materialId === materialId);
    const rate = outFlow?.amountPerCycle || 0;
    const domesticCount =
      overrideDomestic !== undefined
        ? Math.max(1, overrideDomestic)
        : rate > 0
          ? Math.max(1, Math.ceil(requiredPerCycle / rate))
          : 1;
    const wildCount =
      overrideWild !== undefined
        ? Math.max(1, overrideWild)
        : rate > 0
          ? Math.max(1, Math.ceil(requiredPerCycle / (rate * 0.25)))
          : domesticCount * 4;

    const existing = requiredPlants.find((p) => p.plantId === plantId && p.materialId === materialId);
    if (existing) {
      existing.requiredPerCycle += requiredPerCycle;
      existing.domesticCount += domesticCount;
      existing.wildCount += wildCount;
    } else {
      requiredPlants.push({
        plantId,
        plantName: pSpec.name.split('(')[0].trim(),
        materialId,
        requiredPerCycle,
        unitLabel,
        domesticCount,
        wildCount,
        isWildOnly: Boolean(pSpec.wildOnly),
        source,
      });
    }
  };

  const addCritterNeedForMaterial = (
    critterId: string,
    materialId: string,
    requiredPerCycle: number,
    source: 'primary' | 'secondary',
  ) => {
    const critter = CRITTER_MAP[critterId];
    if (!critter) return null;
    const diet = critter.diets[0];
    if (!diet) return null;
    const isEgg = materialId === 'raw_egg';
    const eggMode: EggOutputMode = isEgg ? 'bin_heat_omelette' : 'hatch_drown';
    const perOneMetrics = computeCritterEggAndSpaceMetrics(
      critter,
      1,
      true,
      aquaticGroomed,
      eggMode,
      'natural',
      'none',
    );
    const metMult = computeCritterMetabolismMult(critter.isAquatic, true, aquaticGroomed);

    let perCritterRate = 0;
    if (isEgg) {
      perCritterRate = perOneMetrics.rawEggKgPerCycle;
    } else if (materialId === perOneMetrics.meatMaterialId) {
      perCritterRate = perOneMetrics.meatKgPerCycle;
    } else {
      const dietOut = diet.outputs.find((o) => o.materialId === materialId);
      const shearOut = (critter.shearingOutputs || []).find((o) => o.materialId === materialId);
      perCritterRate =
        ((dietOut?.amountPerCycle || 0) + (shearOut?.amountPerCycle || 0)) * metMult;
    }
    const safePerCritter = Math.max(0.05, perCritterRate);
    const critterCount = Math.max(1, Math.ceil(requiredPerCycle / safePerCritter));
    const groupMetrics = computeCritterEggAndSpaceMetrics(
      critter,
      critterCount,
      true,
      aquaticGroomed,
      eggMode,
      'natural',
      'none',
    );

    const existing = requiredCritters.find((c) => c.critterId === critter.id && c.dietId === diet.id);
    if (existing) {
      existing.count += critterCount;
      existing.requiredPerCycle += requiredPerCycle;
      existing.totalTilesNeeded = existing.count * existing.tilesPerCritter;
      existing.stablesCount96Tile =
        existing.maxPerStable > 0 ? Math.ceil(existing.count / existing.maxPerStable) : 0;
    } else {
      requiredCritters.push({
        critterId: critter.id,
        critterName: critter.name,
        dietId: diet.id,
        count: critterCount,
        stablesCount96Tile: groupMetrics.roomsNeeded96,
        maxPerStable: groupMetrics.maxPer96Room,
        tilesPerCritter: groupMetrics.tilesPerCritter,
        totalTilesNeeded: groupMetrics.totalTilesNeeded,
        eggMode,
        materialId,
        requiredPerCycle,
        source,
      });
    }

    // Collect byproducts
    for (const o of diet.outputs) {
      if (o.materialId === materialId) continue;
      byproducts.push({
        materialId: o.materialId,
        amountPerCycle: o.amountPerCycle * critterCount * metMult,
      });
    }
    if (groupMetrics.eggShellKgPerCycle > 0) {
      byproducts.push({
        materialId: 'egg_shell',
        amountPerCycle: groupMetrics.eggShellKgPerCycle,
      });
    }
    if (critter.shearingOutputs) {
      for (const s of critter.shearingOutputs) {
        if (s.materialId === materialId) continue;
        byproducts.push({
          materialId: s.materialId,
          amountPerCycle: s.amountPerCycle * critterCount * metMult,
        });
      }
    }

    return { critter, diet, critterCount, groupMetrics, metMult, eggMode };
  };

  let primaryCritterResult: ReturnType<typeof addCritterNeedForMaterial> = null;
  let isPlantPrimary = false;

  if (recipe.recommendedCritterId && CRITTER_MAP[recipe.recommendedCritterId]) {
    primaryCritterResult = addCritterNeedForMaterial(
      recipe.recommendedCritterId,
      recipe.primaryMaterialId,
      primaryAmountNeeded,
      'primary',
    );
  } else if (recipe.recommendedPlantId && CATALOG_PLANT_MAP[recipe.recommendedPlantId]) {
    isPlantPrimary = true;
    addPlantNeed(
      recipe.recommendedPlantId,
      recipe.primaryMaterialId,
      primaryAmountNeeded,
      primaryUnitLabel,
      'primary',
    );
  } else {
    // Mineral / building-only emergency food (e.g. Mush Bar, Mush Fry)
    isPlantPrimary = true;
  }

  // Secondary ingredients: automatically resolve companion plants & critters!
  const otherRecipeIngredients = recipe.otherIngredients.map((ing) => {
    const req = portionsPerCycle * ing.amountPerUnit;
    if (ing.suggestedPlantId && CATALOG_PLANT_MAP[ing.suggestedPlantId]) {
      addPlantNeed(ing.suggestedPlantId, ing.materialId, req, ing.unitLabel, 'secondary');
    } else if (ing.suggestedCritterId && CRITTER_MAP[ing.suggestedCritterId]) {
      addCritterNeedForMaterial(ing.suggestedCritterId, ing.materialId, req, 'secondary');
    }
    return {
      materialId: ing.materialId,
      requiredPerCycle: req,
      unitLabel: ing.unitLabel,
      role: ing.role,
      intermediateLabel: ing.intermediateLabel,
      suggestedPlantId: ing.suggestedPlantId,
      suggestedCritterId: ing.suggestedCritterId,
      note: ing.note,
    };
  });

  // Merge duplicate byproducts
  const bpMap = new Map<string, number>();
  for (const bp of byproducts) {
    bpMap.set(bp.materialId, (bpMap.get(bp.materialId) || 0) + bp.amountPerCycle);
  }
  const mergedByproducts = Array.from(bpMap.entries()).map(([materialId, amountPerCycle]) => ({
    materialId,
    amountPerCycle,
  }));

  if (primaryCritterResult) {
    const { critter, diet, critterCount, groupMetrics, metMult, eggMode } = primaryCritterResult;
    let feedSummary = diet.label;
    if (diet.input) {
      const mat = ALL_MATERIAL_MAP[diet.input.materialId];
      const totalFeed = diet.input.amountPerCycle * critterCount * metMult;
      feedSummary = `${mat?.name || diet.input.materialId} ${totalFeed.toFixed(1)} kg/周期`;
    }

    return {
      recipeId: recipe.id,
      recipeName: recipe.name,
      cookedIn: recipe.cookedIn,
      quality: recipe.quality,
      kcalPerUnit: recipe.kcalPerUnit,
      targetDupes: safeDupes,
      totalKcalPerCycle,
      rawMeatKgPerCycle: primaryAmountNeeded,
      primaryMaterialId: recipe.primaryMaterialId,
      primaryUnitLabel,
      isPlantPrimary: false,
      eggMode,
      portionsPerCycle,
      critterName: critter.name,
      critterCount,
      tilesPerCritter: groupMetrics.tilesPerCritter,
      totalTilesNeeded: groupMetrics.totalTilesNeeded,
      stablesCount96Tile: groupMetrics.roomsNeeded96,
      maxPerStable: groupMetrics.maxPer96Room,
      eggIntervalCycles: groupMetrics.eggIntervalCycles,
      totalEggsPerCycle: groupMetrics.totalEggsPerCycle,
      dietLabel: diet.label,
      feedSummary,
      livePlantDomestic: diet.livePlant
        ? Math.ceil(diet.livePlant.domesticPerCritter * critterCount * metMult)
        : null,
      livePlantWild: diet.livePlant
        ? Math.ceil(diet.livePlant.wildPerCritter * critterCount * metMult)
        : null,
      livePlantName: diet.livePlant ? diet.livePlant.plantName : null,
      requiredCritters,
      requiredPlants,
      otherRecipeIngredients,
      byproducts: mergedByproducts,
      note: recipe.plantSupplementNote || critter.u60Note,
    };
  }

  // Plant-primary recipe summary (e.g. Berry Sludge, Pepper Bread, Mushroom Wrap, Spicy Tofu, etc.)
  const primaryPlant = requiredPlants[0];
  const primarySpec = recipe.recommendedPlantId ? CATALOG_PLANT_MAP[recipe.recommendedPlantId] : undefined;
  const fertParts = (primarySpec?.inputs || []).map((inp) => {
    const mName = ALL_MATERIAL_MAP[inp.materialId]?.name || inp.materialId;
    const total = inp.amountPerCycle * (primaryPlant?.domesticCount || 1);
    return `${mName} ${total.toFixed(1)} kg/周期`;
  });

  return {
    recipeId: recipe.id,
    recipeName: recipe.name,
    cookedIn: recipe.cookedIn,
    quality: recipe.quality,
    kcalPerUnit: recipe.kcalPerUnit,
    targetDupes: safeDupes,
    totalKcalPerCycle,
    rawMeatKgPerCycle: primaryAmountNeeded,
    primaryMaterialId: recipe.primaryMaterialId,
    primaryUnitLabel,
    isPlantPrimary,
    eggMode: 'hatch_drown',
    portionsPerCycle,
    critterName: primaryPlant?.plantName || '',
    critterCount: primaryPlant?.domesticCount || 0,
    tilesPerCritter: 0,
    totalTilesNeeded: 0,
    stablesCount96Tile: 0,
    maxPerStable: 0,
    eggIntervalCycles: null,
    totalEggsPerCycle: 0,
    dietLabel: '农作物种植',
    feedSummary: fertParts.length > 0 ? fertParts.join(' · ') : '零施肥 / 野生即可',
    livePlantDomestic: null,
    livePlantWild: null,
    livePlantName: null,
    requiredCritters,
    requiredPlants,
    otherRecipeIngredients,
    byproducts: mergedByproducts,
    note: recipe.plantSupplementNote || primarySpec?.note,
  };
}
