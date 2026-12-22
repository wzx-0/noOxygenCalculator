import { ALL_MATERIAL_MAP as MATERIAL_MAP } from '../../data/activeCatalog';
import { CRITTER_MAP } from '../../data/critters';
import { WIKI_PLANT_MAP } from '../../data/plants';
import type { DlcId, PlantCritterBoost, PlantEntry, RanchEntry, TimeUnit } from '../../types/oni';
import { computePlantEffectiveRates } from '../plantGrowth';
import {
  type CritterEggAndSpaceMetrics,
  applyCritterByproductProcessing,
  computeCritterEggAndSpaceMetrics,
  computeCritterMetabolismMult,
  getRanchFoodEquivKcalPerKg,
} from './critterMetrics';
import { type PlantOutputCandidate, resolveLivePlantSpec } from './ecoIndexes';
import { collectCritterFixedByproducts } from './entityEvaluators';
import { formatRate } from './recipeResolver';
import {
  type LivePredationLoopRow,
  type LivePreySupplyStatus,
  type ResolvedCritterDietBreakdown,
  resolveCritterDietsAndLivePredation,
} from './livePredation';

export interface RanchLivePlantRequirement {
  critterName: string;
  plantId?: string;
  plantName: string;
  /** Rounded count required in active plantMode (matches Desktop `count` & Mobile `requiredCount`) */
  count: number;
  requiredCount: number;
  domesticCount: number;
  wildCount: number;
  exactDomestic: number;
  exactWild: number;
  installedCount: number;
  mode: 'domestic' | 'wild';
  fertNote?: string;
}

export interface RanchSharedLoopItem {
  materialId: string;
  produced: number;
  consumed: number;
  net: number;
  internalMatched: number;
  directionLabel: string;
  suggestedPlant?: PlantOutputCandidate;
  existingPlantEntry?: PlantEntry;
}

export interface RanchMissingPlantSupply {
  materialId: string;
  requiredPerCycle: number;
  bestPlant: PlantOutputCandidate;
  domesticCount: number;
  wildCount: number;
}

export interface RanchForwardSummary {
  plantInputs: Record<string, number>;
  plantOutputs: Record<string, number>;
  critterInputs: Record<string, number>;
  critterOutputs: Record<string, number>;
  totalProducedByMaterial: Record<string, number>;
  sharedLoops: RanchSharedLoopItem[];
  missingPlantSupplies: RanchMissingPlantSupply[];
  netInputs: Array<[string, number]>;
  netOutputs: Array<[string, number]>;
  deficits: Array<{ materialId: string; net: number }>;
  surpluses: Array<{ materialId: string; net: number }>;
  livePlants: RanchLivePlantRequirement[];
  livePredationLoops: LivePredationLoopRow[];
  dietBreakdowns: Record<string, ResolvedCritterDietBreakdown>;
  preySupplyStatuses: Record<string, LivePreySupplyStatus>;
  totalCritters: number;
  totalStables: number;
  totalStables96: number;
  totalCritterTiles: number;
  totalTiles: number;
  totalEggsPerCycle: number;
  totalEggs: number;
  totalDomesticPlants: number;
  totalWildPlants: number;
  totalPlants: number;
  totalMutatedPlants: number;
  hasExuberantGerms: boolean;
  estimatedDuplicantsFed: number;
}

export interface ComputeRanchForwardSummaryInput {
  ranches: RanchEntry[];
  plants: PlantEntry[];
  enabledDlcs: DlcId[];
  timeUnit: TimeUnit;
  plantsByOutputMaterial: Map<string, PlantOutputCandidate[]>;
}

const shortName = (name: string): string => name.split('(')[0].trim();

/**
 * Shared forward-aggregation engine for Desktop `RanchingModule` and Mobile `MobileRanchingView`.
 * Unifies Plant + Critter + Multi-Diet + Live-Predation + Internal Co-Cultivation balance.
 */
export function computeRanchForwardSummary(
  input: ComputeRanchForwardSummaryInput,
): RanchForwardSummary {
  const { ranches, plants, enabledDlcs, timeUnit, plantsByOutputMaterial } = input;

  const critterInputs: Record<string, number> = {};
  const critterOutputs: Record<string, number> = {};
  const plantInputs: Record<string, number> = {};
  const plantOutputs: Record<string, number> = {};

  const livePlants: RanchLivePlantRequirement[] = [];
  const plantedCountById: Record<string, number> = {};

  let totalCritters = 0;
  let totalStables = 0;
  let totalCritterTiles = 0;
  let totalEggsPerCycle = 0;
  let totalKcalRawMeat = 0;
  let totalDomesticPlants = 0;
  let totalWildPlants = 0;
  let totalMutatedPlants = 0;
  let hasExuberantGerms = false;

  const spacedOutEnabled = enabledDlcs.includes('spaced_out');
  const baselineProd = new Map<string, number>();
  const baselineCons = new Map<string, number>();
  const addBaseProd = (matId: string, amount: number) => {
    if (amount > 1e-6) {
      baselineProd.set(matId, (baselineProd.get(matId) || 0) + amount);
    }
  };
  const addBaseCons = (matId: string, amount: number) => {
    if (amount > 1e-6) {
      baselineCons.set(matId, (baselineCons.get(matId) || 0) + amount);
    }
  };

  const predatoryPlantInputs: Array<{
    uid: string;
    plantId: string;
    count: number;
    wild: boolean;
    flowerPot?: boolean;
    critterBoost?: PlantCritterBoost;
    farmerTouch?: boolean;
    mutation?: PlantEntry['mutation'];
    preferredPreyCritterId?: string;
  }> = [];

  // 1. Planted Crops FIRST so internal material supply is ready for multi-diet deduction
  for (const p of plants) {
    const spec = WIKI_PLANT_MAP[p.plantId];
    if (!spec || !enabledDlcs.includes(spec.dlc) || p.count <= 0) continue;
    plantedCountById[p.plantId] = (plantedCountById[p.plantId] || 0) + p.count;
    const rates = computePlantEffectiveRates(spec, {
      count: p.count,
      wild: p.wild,
      flowerPot: p.flowerPot,
      critterBoost: p.critterBoost,
      farmerTouch: p.farmerTouch,
      mutation: p.mutation,
      spacedOutEnabled,
    });
    if (rates.effectiveWild) totalWildPlants += p.count;
    else totalDomesticPlants += p.count;
    if (rates.mutation !== 'original') {
      totalMutatedPlants += p.count;
      if (rates.mutation === 'rottenHeaps') hasExuberantGerms = true;
    }

    for (const inp of rates.inputs) {
      plantInputs[inp.materialId] = (plantInputs[inp.materialId] || 0) + inp.amountPerCycle;
      addBaseCons(inp.materialId, inp.amountPerCycle);
    }
    for (const out of rates.outputs) {
      plantOutputs[out.materialId] = (plantOutputs[out.materialId] || 0) + out.amountPerCycle;
      addBaseProd(out.materialId, out.amountPerCycle);
    }
    if (spec.livePrey) {
      predatoryPlantInputs.push({
        uid: p.instanceId,
        plantId: p.plantId,
        count: p.count,
        wild: p.wild,
        flowerPot: p.flowerPot,
        critterBoost: p.critterBoost,
        farmerTouch: p.farmerTouch,
        mutation: p.mutation,
        preferredPreyCritterId: p.preferredPreyCritterId,
      });
    }
  }

  // 2. Precompute Critter Metrics & Fixed Internal Supply (for multi-diet & live-prey matching)
  const activeRanches: Array<{
    entry: RanchEntry;
    spec: (typeof CRITTER_MAP)[string];
    mult: number;
    metrics: CritterEggAndSpaceMetrics;
  }> = [];
  const critterMetricsMap: Record<string, CritterEggAndSpaceMetrics> = {};
  const fixedByproductsByUid = new Map<
    string,
    Array<{ materialId: string; amountPerCycle: number; sourceTag: string }>
  >();

  for (const r of ranches) {
    const c = CRITTER_MAP[r.critterId];
    if (!c || !enabledDlcs.includes(c.dlc) || r.count <= 0) continue;
    const mult = computeCritterMetabolismMult(c.isAquatic, r.tameHappy, r.aquaticGroomed);
    const scale = r.count * mult;
    const metrics = computeCritterEggAndSpaceMetrics(
      c,
      r.count,
      r.tameHappy,
      r.aquaticGroomed,
      r.eggMode,
      r.incubationBoost,
      r.seaquineMilkMode,
      r.happinessBonus,
    );
    activeRanches.push({ entry: r, spec: c, mult, metrics });
    critterMetricsMap[r.instanceId] = metrics;

    if (metrics.meatKgPerCycle > 0) {
      addBaseProd(metrics.meatMaterialId, metrics.meatKgPerCycle);
    }
    if (metrics.rawEggKgPerCycle > 0) {
      addBaseProd(
        metrics.eggMode === 'bin_heat_omelette' ? 'omelette' : 'raw_egg',
        metrics.rawEggKgPerCycle,
      );
    }

    const fixedRaw = collectCritterFixedByproducts(c, metrics, scale);
    fixedByproductsByUid.set(r.instanceId, fixedRaw);

    const fixedProc = applyCritterByproductProcessing(fixedRaw, r.processingOptions);
    for (const inp of fixedProc.extraInputs) addBaseCons(inp.materialId, inp.amountPerCycle);
    for (const out of fixedProc.finalOutputs) addBaseProd(out.materialId, out.amountPerCycle);

    const primaryDiet = c.diets.find((d) => d.id === r.dietId) || c.diets[0];
    const hasExtras = Boolean(
      primaryDiet &&
        r.extraDiets &&
        r.extraDiets.some((ex) => ex && ex.dietId && ex.dietId !== primaryDiet.id),
    );
    if (primaryDiet && !hasExtras) {
      if (primaryDiet.input) {
        addBaseCons(primaryDiet.input.materialId, primaryDiet.input.amountPerCycle * scale);
      }
      const dietRaw = primaryDiet.outputs.map((out) => ({
        materialId: out.materialId,
        amountPerCycle: out.amountPerCycle * scale,
        sourceTag: c.name,
      }));
      if (dietRaw.length > 0) {
        const dietProc = applyCritterByproductProcessing(dietRaw, r.processingOptions);
        for (const inp of dietProc.extraInputs) addBaseCons(inp.materialId, inp.amountPerCycle);
        for (const out of dietProc.finalOutputs) addBaseProd(out.materialId, out.amountPerCycle);
      }
    }
  }

  const availableInternalMaterialSupply = new Map<string, number>();
  for (const [matId, prodAmt] of baselineProd.entries()) {
    const netAvail = Math.max(0, prodAmt - (baselineCons.get(matId) || 0));
    if (netAvail > 1e-6) {
      availableInternalMaterialSupply.set(matId, netAvail);
    }
  }

  const predationResult = resolveCritterDietsAndLivePredation({
    critters: activeRanches.map(({ entry: r }) => ({
      uid: r.instanceId,
      critterId: r.critterId,
      dietId: r.dietId,
      count: r.count,
      tameHappy: r.tameHappy,
      aquaticGroomed: r.aquaticGroomed,
      eggMode: r.eggMode,
      incubationBoost: r.incubationBoost,
      seaquineMilkMode: r.seaquineMilkMode,
      happinessBonus: r.happinessBonus,
      preferredPreyCritterId: r.preferredPreyCritterId,
      extraDiets: r.extraDiets,
    })),
    critterMetrics: critterMetricsMap,
    plants: predatoryPlantInputs,
    availableInternalMaterialSupply,
    spacedOutEnabled,
  });

  // 3. Emit Resolved Critter Flows (Multi-Diet + Fixed Lifecycle + Live-Prey Overflow Meat)
  for (const { entry: r, spec: c, mult, metrics } of activeRanches) {
    const breakdown = predationResult.dietBreakdowns[r.instanceId];
    const fallbackDiet = c.diets.find((d) => d.id === r.dietId) || c.diets[0];
    const resolvedSlots = breakdown?.slots || [
      {
        slotIndex: 0,
        dietId: fallbackDiet.id,
        diet: fallbackDiet,
        isPrimary: true,
        share: 1,
        effectiveScale: r.count * mult,
        preferredPreyCritterId: r.preferredPreyCritterId,
      },
    ];

    totalCritters += r.count;
    totalStables += metrics.roomsNeeded96;
    totalCritterTiles += metrics.totalTilesNeeded;
    totalEggsPerCycle += metrics.totalEggsPerCycle;

    const rawByproducts: Array<{ materialId: string; amountPerCycle: number; sourceTag: string }> =
      [];

    for (const slot of resolvedSlots) {
      if (slot.effectiveScale <= 1e-6) continue;
      const diet = slot.diet;
      if (diet.input) {
        critterInputs[diet.input.materialId] =
          (critterInputs[diet.input.materialId] || 0) +
          diet.input.amountPerCycle * slot.effectiveScale;
      }
      if (diet.livePlant) {
        const mode = r.plantMode || 'domestic';
        const lpSpec = resolveLivePlantSpec(diet.livePlant);
        const exactDomestic = diet.livePlant.domesticPerCritter * slot.effectiveScale;
        const exactWild = diet.livePlant.wildPerCritter * slot.effectiveScale;
        const domesticCount = Math.ceil(exactDomestic - 1e-6);
        const wildCount = Math.ceil(exactWild - 1e-6);
        const plantCount = mode === 'domestic' ? domesticCount : wildCount;
        const installedCount = lpSpec ? plantedCountById[lpSpec.id] || 0 : 0;
        const shortfallCount = Math.max(0, plantCount - installedCount);

        let fertNote: string | undefined;
        if (mode === 'domestic' && diet.livePlant.plantFertilizer) {
          if (shortfallCount > 0) {
            const fertTotal = diet.livePlant.plantFertilizer.amountPerCycle * shortfallCount;
            critterInputs[diet.livePlant.plantFertilizer.materialId] =
              (critterInputs[diet.livePlant.plantFertilizer.materialId] || 0) + fertTotal;
            const fm = MATERIAL_MAP[diet.livePlant.plantFertilizer.materialId];
            fertNote = `未配部分需施肥 ${fm?.name || diet.livePlant.plantFertilizer.materialId} ${formatRate(
              fertTotal,
              diet.livePlant.plantFertilizer.materialId,
              timeUnit,
            )}`;
          } else {
            fertNote = '肥料已计入种植清单';
          }
        }
        livePlants.push({
          critterName: shortName(c.name),
          plantId: lpSpec?.id,
          plantName: diet.livePlant.plantName,
          count: plantCount,
          requiredCount: plantCount,
          domesticCount,
          wildCount,
          exactDomestic,
          exactWild,
          installedCount,
          mode,
          fertNote,
        });
      }
      const outMult = slot.outputMultiplier ?? 1;
      for (const out of diet.outputs) {
        rawByproducts.push({
          materialId: out.materialId,
          amountPerCycle: out.amountPerCycle * slot.effectiveScale * outMult,
          sourceTag: c.name,
        });
      }
    }

    if (metrics.meatKgPerCycle > 0) {
      critterOutputs[metrics.meatMaterialId] =
        (critterOutputs[metrics.meatMaterialId] || 0) + metrics.meatKgPerCycle;
      totalKcalRawMeat += metrics.meatKgPerCycle * getRanchFoodEquivKcalPerKg(metrics.meatMaterialId);
    }
    if (metrics.rawEggKgPerCycle > 0) {
      const isAutoOmelette = metrics.eggMode === 'bin_heat_omelette';
      const eggMatKey = isAutoOmelette ? 'omelette' : 'raw_egg';
      critterOutputs[eggMatKey] = (critterOutputs[eggMatKey] || 0) + metrics.rawEggKgPerCycle;
      totalKcalRawMeat += metrics.rawEggKgPerCycle * getRanchFoodEquivKcalPerKg(eggMatKey);
    }

    const fixedRaw = fixedByproductsByUid.get(r.instanceId);
    if (fixedRaw?.length) rawByproducts.push(...fixedRaw);

    const processed = applyCritterByproductProcessing(rawByproducts, r.processingOptions);
    for (const inp of processed.extraInputs) {
      critterInputs[inp.materialId] = (critterInputs[inp.materialId] || 0) + inp.amountPerCycle;
    }
    for (const out of processed.finalOutputs) {
      critterOutputs[out.materialId] = (critterOutputs[out.materialId] || 0) + out.amountPerCycle;
    }
  }

  // 3b. Unconsumed live-prey overflow converts to starvation dead meat (zero double-counting!)
  for (const flow of predationResult.overflowMeatFlows) {
    if (flow.amountPerCycle > 1e-6) {
      critterOutputs[flow.materialId] =
        (critterOutputs[flow.materialId] || 0) + flow.amountPerCycle;
      totalKcalRawMeat += flow.amountPerCycle * getRanchFoodEquivKcalPerKg(flow.materialId);
    }
  }

  // 4. Combine & Net Internal Loops
  const allMatIds = new Set<string>([
    ...Object.keys(critterInputs),
    ...Object.keys(critterOutputs),
    ...Object.keys(plantInputs),
    ...Object.keys(plantOutputs),
  ]);

  const sharedLoops: RanchSharedLoopItem[] = [];
  const missingPlantSupplies: RanchMissingPlantSupply[] = [];
  const netInputs: Array<[string, number]> = [];
  const netOutputs: Array<[string, number]> = [];
  const deficits: Array<{ materialId: string; net: number }> = [];
  const surpluses: Array<{ materialId: string; net: number }> = [];
  const totalProducedByMaterial: Record<string, number> = {};

  for (const matId of allMatIds) {
    const cIn = critterInputs[matId] || 0;
    const cOut = critterOutputs[matId] || 0;
    const pIn = plantInputs[matId] || 0;
    const pOut = plantOutputs[matId] || 0;

    const totalProduced = cOut + pOut;
    const totalConsumed = cIn + pIn;
    const net = totalProduced - totalConsumed;
    const internalMatched = Math.min(totalProduced, totalConsumed);

    if (totalProduced > 0) totalProducedByMaterial[matId] = totalProduced;

    if (totalProduced > 0 && totalConsumed > 0) {
      const directionLabel =
        pOut > 0 && cIn > 0
          ? '植物供给 → 小动物消耗'
          : cOut > 0 && pIn > 0
            ? '小动物产出 → 植物施肥'
            : '内部互供';
      const candidates = plantsByOutputMaterial.get(matId);
      const existingPlantEntry = plants.find((p) => {
        const spec = WIKI_PLANT_MAP[p.plantId];
        return Boolean(spec && spec.outputs.some((o) => o.materialId === matId));
      });
      sharedLoops.push({
        materialId: matId,
        produced: totalProduced,
        consumed: totalConsumed,
        net,
        internalMatched,
        directionLabel,
        suggestedPlant: candidates?.[0],
        existingPlantEntry,
      });
    } else if (cIn > 0 && pOut === 0) {
      const candidates = plantsByOutputMaterial.get(matId);
      if (candidates && candidates.length > 0) {
        const best = candidates[0];
        missingPlantSupplies.push({
          materialId: matId,
          requiredPerCycle: cIn,
          bestPlant: best,
          domesticCount: Math.ceil(cIn / best.amountPerCycle),
          wildCount: Math.ceil(cIn / (best.amountPerCycle * 0.25)),
        });
      }
    }

    if (net < -1e-4) {
      netInputs.push([matId, Math.abs(net)]);
      deficits.push({ materialId: matId, net });
    } else if (net > 1e-4) {
      netOutputs.push([matId, net]);
      surpluses.push({ materialId: matId, net });
    }
  }

  sharedLoops.sort((a, b) => a.net - b.net);
  netInputs.sort((a, b) => b[1] - a[1]);
  netOutputs.sort((a, b) => b[1] - a[1]);
  deficits.sort((a, b) => a.net - b.net);
  surpluses.sort((a, b) => b.net - a.net);

  return {
    plantInputs,
    plantOutputs,
    critterInputs,
    critterOutputs,
    totalProducedByMaterial,
    sharedLoops,
    missingPlantSupplies,
    netInputs,
    netOutputs,
    deficits,
    surpluses,
    livePlants,
    livePredationLoops: predationResult.livePredationLoops,
    dietBreakdowns: predationResult.dietBreakdowns,
    preySupplyStatuses: predationResult.preySupplyStatuses,
    totalCritters,
    totalStables,
    totalStables96: totalStables,
    totalCritterTiles,
    totalTiles: totalCritterTiles,
    totalEggsPerCycle,
    totalEggs: totalEggsPerCycle,
    totalDomesticPlants,
    totalWildPlants,
    totalPlants: totalDomesticPlants + totalWildPlants,
    totalMutatedPlants,
    hasExuberantGerms,
    estimatedDuplicantsFed: totalKcalRawMeat / 1000,
  };
}
