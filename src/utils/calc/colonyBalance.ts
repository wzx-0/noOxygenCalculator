import { ALL_MATERIAL_MAP, getActiveBuildingMap } from '../../data/activeCatalog';
import { CRITTER_MAP } from '../../data/critters';
import { calculateGeyserMetrics } from '../../data/geysers';
import type {
  BuildingEntry,
  DlcId,
  DuplicantConfig,
  GeyserInstance,
  MaterialBalanceRow,
  PlantEntry,
  RanchEntry,
  ResourceFlow,
  StochasticYieldMode,
} from '../../types/oni';
import { getEggModeShortLabel } from '../critterLifecycle';
import { computePlantEffectiveRates } from '../plantGrowth';
import {
  type CritterEggAndSpaceMetrics,
  applyCritterByproductProcessing,
  computeCritterEggAndSpaceMetrics,
  computeCritterMetabolismMult,
  getRanchFoodEquivKcalPerKg,
} from './critterMetrics';
import {
  collectCritterFixedByproducts,
  resolveBuildingOverloadScale,
} from './entityEvaluators';
import { resolveCritterDietsAndLivePredation } from './livePredation';
import { type SapTreeFoodConsumptionRow } from '../workbench/types';
import {
  getSupportMultiplier,
  isStochasticFlow,
  normalizeLegacyBuildingEntry,
  buildStageVirtualRecipe,
  hasParallelStages,
  resolveBuildingEffectiveRecipe,
  resolveBuildingStageConfigs,
  resolveParallelMachineRatedPowerAndHeat,
  resolveStochasticFlowAmount,
} from './recipeResolver';

export interface ColonyBalanceResult {
  rows: MaterialBalanceRow[];
  sapTreeFoodConsumptions: SapTreeFoodConsumptionRow[];
  netPowerW: number;
  powerProducedW: number;
  powerConsumedW: number;
  netHeatKdtu: number;
  deficitCount: number;
}

export interface LinkedModuleContribution {
  moduleId: string;
  name: string;
  copies: number;
  powerProducedW: number;
  powerConsumedW: number;
  netHeatKdtu: number;
  /** Optional metadata; colony ledger folds net-surplus meat/egg/omelette post-pass to prevent double counting */
  foodKcalPerCycle?: number;
  rows: Array<{ materialId: string; net: number }>;
  sapTreeFoodConsumptions?: SapTreeFoodConsumptionRow[];
}

const RANCH_FOOD_AUTO_FOLD_IDS = [
  'meat',
  'pacu_fillet',
  'shellfish_meat',
  'prehistoric_pacu_fillet',
  'tough_meat',
  'squid_meat',
  'raw_egg',
  'omelette',
] as const;

export function computeColonyBalance(
  enabledDlcs: DlcId[],
  duplicants: DuplicantConfig,
  buildings: BuildingEntry[],
  ranches: RanchEntry[],
  includeRanchesInLoop: boolean,
  geysers: GeyserInstance[] = [],
  plants: PlantEntry[] = [],
  plantSpecMap?: Record<
    string,
    {
      name: string;
      dlc: DlcId;
      growthCycles?: number;
      mutatable?: boolean;
      inputs: ResourceFlow[];
      outputs: ResourceFlow[];
    }
  >,
  linkedModules: LinkedModuleContribution[] = [],
  includePlantsInLoop: boolean = includeRanchesInLoop,
  stochasticYieldMode: StochasticYieldMode = 'expected',
): ColonyBalanceResult {
  const map = new Map<string, MaterialBalanceRow>();

  const ensureRow = (materialId: string): MaterialBalanceRow => {
    let row = map.get(materialId);
    if (!row) {
      row = {
        materialId,
        producedPerCycle: 0,
        consumedPerCycle: 0,
        netPerCycle: 0,
        sources: [],
        sinks: [],
      };
      map.set(materialId, row);
    }
    return row;
  };

  const addProduce = (
    materialId: string,
    amount: number,
    label: string,
    stochasticBounds?: { min: number; expected: number; max: number },
  ) => {
    if (amount <= 0 && !stochasticBounds) return;
    const row = ensureRow(materialId);
    if (amount > 0) {
      row.producedPerCycle += amount;
      row.sources.push({ label, amountPerCycle: amount });
    }
    if (stochasticBounds) {
      const prevBase = row.producedPerCycle - amount;
      if (!row.hasStochasticSource) {
        row.hasStochasticSource = true;
        row.minProducedPerCycle = prevBase + stochasticBounds.min;
        row.expectedProducedPerCycle = prevBase + stochasticBounds.expected;
        row.maxProducedPerCycle = prevBase + stochasticBounds.max;
      } else {
        row.minProducedPerCycle = (row.minProducedPerCycle ?? prevBase) + stochasticBounds.min;
        row.expectedProducedPerCycle =
          (row.expectedProducedPerCycle ?? prevBase) + stochasticBounds.expected;
        row.maxProducedPerCycle = (row.maxProducedPerCycle ?? prevBase) + stochasticBounds.max;
      }
    } else if (row.hasStochasticSource && amount > 0) {
      row.minProducedPerCycle = (row.minProducedPerCycle ?? 0) + amount;
      row.expectedProducedPerCycle = (row.expectedProducedPerCycle ?? 0) + amount;
      row.maxProducedPerCycle = (row.maxProducedPerCycle ?? 0) + amount;
    }
  };

  const addConsume = (materialId: string, amount: number, label: string) => {
    if (amount <= 0) return;
    const row = ensureRow(materialId);
    row.consumedPerCycle += amount;
    row.sinks.push({ label, amountPerCycle: amount });
  };

  // 1. Normal Duplicants
  if (duplicants.normalCount > 0) {
    const o2PerCycle = 60 * duplicants.normalOxygenModifier * duplicants.normalCount;
    const co2PerCycle = 1.2 * duplicants.normalCount;
    addConsume('oxygen', o2PerCycle, `普通复制人 ×${duplicants.normalCount}`);
    addProduce('carbon_dioxide', co2PerCycle, `普通复制人呼吸 ×${duplicants.normalCount}`);
    if (duplicants.includeDupeFoodKcal) {
      addConsume(
        'food_kcal',
        1000 * duplicants.normalCount,
        `普通复制人饮食 ×${duplicants.normalCount}`,
      );
    }
  }

  // 2. Bionic Duplicants (only when bionic DLC enabled)
  if (enabledDlcs.includes('bionic') && duplicants.bionicCount > 0) {
    const o2PerCycle = 60 * duplicants.bionicCount;
    const co2PerCycle = 1.2 * duplicants.bionicCount;
    const lubePerCycle = 20 * duplicants.bionicCount; // 200 kg per 10 cycles (BionicOilMonitor: -1/30 kg/s)
    const banksPerCycle = 1.0 * duplicants.bionicCount; // 120 kJ / cycle = 200 W avg
    addConsume('oxygen', o2PerCycle, `仿生复制人氧气罐 ×${duplicants.bionicCount}`);
    addProduce('carbon_dioxide', co2PerCycle, `仿生复制人排气 ×${duplicants.bionicCount}`);
    addConsume('power_bank', banksPerCycle, `仿生复制人能耗 ×${duplicants.bionicCount}`);
    addConsume('lubricant', lubePerCycle, `仿生复制人润滑油 ×${duplicants.bionicCount}`);
    addProduce('gunk', lubePerCycle, `仿生复制人粘渣油 ×${duplicants.bionicCount}`);
  }

  // 3. Flydo Robots (only when bionic DLC enabled)
  if (enabledDlcs.includes('bionic') && duplicants.flydoCount > 0) {
    const flydoBanks = 0.25 * duplicants.flydoCount; // 30 kJ / cycle = 50 W avg (FetchDroneConfig: -50 J/s, Electrobank 120 kJ)
    addConsume('power_bank', flydoBanks, `飞度机器人 (Flydo) ×${duplicants.flydoCount}`);
  }

  // 4. Buildings
  let powerProducedW = 0;
  let powerConsumedW = 0;
  let netHeatKdtu = 0;
  const sapFoodMap = new Map<string, SapTreeFoodConsumptionRow>();
  const addSapFood = (row: SapTreeFoodConsumptionRow, scale = 1) => {
    if (scale <= 1e-6) return;
    const existing = sapFoodMap.get(row.buildingId);
    if (existing) {
      existing.massKgPerCycle += row.massKgPerCycle * scale;
      existing.kcalPerCycle += row.kcalPerCycle * scale;
      existing.sapKgPerCycle += row.sapKgPerCycle * scale;
    } else {
      sapFoodMap.set(row.buildingId, {
        ...row,
        massKgPerCycle: row.massKgPerCycle * scale,
        kcalPerCycle: row.kcalPerCycle * scale,
        sapKgPerCycle: row.sapKgPerCycle * scale,
      });
    }
  };

  const activeBuildingMap = getActiveBuildingMap(enabledDlcs);
  for (const rawEntry of buildings) {
    const entry = normalizeLegacyBuildingEntry(rawEntry);
    if (entry.count <= 0) continue;

    // Parallel multi-stage building (e.g. IR staged refineries & built-in filter cultivators)
    const primaryBaseRecipe = activeBuildingMap[entry.buildingId];
    if (
      primaryBaseRecipe &&
      enabledDlcs.includes(primaryBaseRecipe.dlc) &&
      hasParallelStages(primaryBaseRecipe) &&
      (!entry.extraRecipes || entry.extraRecipes.length === 0)
    ) {
      const stageConfigs = resolveBuildingStageConfigs(primaryBaseRecipe, entry);
      const speedMult = getSupportMultiplier(entry);
      const labelSuffix =
        speedMult > 1 ? ` ×${entry.count} (+${Math.round((speedMult - 1) * 100)}%)` : ` ×${entry.count}`;
      const label = `${primaryBaseRecipe.name}${labelSuffix}`;
      const activeStages = (primaryBaseRecipe.stages || []).filter((st) => stageConfigs[st.id]?.enabled);
      let maxUptime = 0;
      for (const st of activeStages) {
        const cfg = stageConfigs[st.id];
        const uptime = Math.max(0, Math.min(100, cfg.uptimePercent)) / 100;
        if (uptime > maxUptime) maxUptime = uptime;
        const flowScale = entry.count * uptime * speedMult;
        if (flowScale <= 0) continue;
        const stEff = buildStageVirtualRecipe(primaryBaseRecipe, st, stochasticYieldMode);
        const stExp = buildStageVirtualRecipe(primaryBaseRecipe, st, 'expected');
        for (const inp of stEff.inputs) {
          addConsume(inp.materialId, inp.amountPerCycle * flowScale, label);
        }
        for (let i = 0; i < stEff.outputs.length; i++) {
          const out = stEff.outputs[i];
          const expOut = stExp.outputs[i] || out;
          if (isStochasticFlow(expOut)) {
            addProduce(out.materialId, out.amountPerCycle * flowScale, label, {
              min: resolveStochasticFlowAmount(expOut, 'conservative') * flowScale,
              expected: expOut.amountPerCycle * flowScale,
              max: resolveStochasticFlowAmount(expOut, 'optimistic') * flowScale,
            });
          } else {
            addProduce(out.materialId, out.amountPerCycle * flowScale, label);
          }
        }
      }
      if (maxUptime > 0) {
        const { ratedPowerW, ratedHeatKdtu } = resolveParallelMachineRatedPowerAndHeat(
          primaryBaseRecipe,
          activeStages,
        );
        const activeScale = entry.count * maxUptime;
        if (ratedPowerW < 0) {
          powerProducedW += Math.abs(ratedPowerW) * activeScale;
        } else if (ratedPowerW > 0) {
          powerConsumedW += ratedPowerW * activeScale;
        }
        netHeatKdtu += ratedHeatKdtu * activeScale;
      }
      continue;
    }

    // Expand primary + optional extraRecipes on the same physical machine
    const rawSlots = [
      {
        buildingId: entry.buildingId,
        uptimePercent: entry.uptimePercent,
        enabledStages: entry.enabledStages,
        selectedFuelId: entry.selectedFuelId,
      },
      ...(entry.extraRecipes || []).map((s) => ({
        buildingId: s.buildingId,
        uptimePercent: s.uptimePercent,
        enabledStages: s.enabledStages,
        selectedFuelId: s.selectedFuelId,
      })),
    ];

    const resolvedSlots = rawSlots
      .map((slot) => {
        const normSlot = normalizeLegacyBuildingEntry(slot);
        const rawRecipe = activeBuildingMap[normSlot.buildingId];
        if (!rawRecipe || !enabledDlcs.includes(rawRecipe.dlc)) return null;
        const recipe =
          resolveBuildingEffectiveRecipe(rawRecipe, normSlot, stochasticYieldMode) || rawRecipe;
        const expectedRecipe =
          resolveBuildingEffectiveRecipe(rawRecipe, normSlot, 'expected') || rawRecipe;
        return { slot: normSlot, rawRecipe, recipe, expectedRecipe, uptimePercent: normSlot.uptimePercent };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    if (resolvedSlots.length === 0) continue;

    const { rawPcts, overloadScale } = resolveBuildingOverloadScale(resolvedSlots);
    const speedMult = getSupportMultiplier(entry);

    for (let slotIdx = 0; slotIdx < resolvedSlots.length; slotIdx++) {
      const { recipe, expectedRecipe } = resolvedSlots[slotIdx];
      const rawPct = rawPcts[slotIdx];
      const uptime = (rawPct * overloadScale) / 100;
      const flowScale = entry.count * uptime * speedMult;
      const activeScale = entry.count * uptime;

      const labelSuffix =
        speedMult > 1 ? ` ×${entry.count} (+${Math.round((speedMult - 1) * 100)}%)` : ` ×${entry.count}`;
      const label = `${recipe.name}${labelSuffix}`;

      if (recipe.powerW < 0) {
        powerProducedW += Math.abs(recipe.powerW) * activeScale;
      } else if (recipe.powerW > 0) {
        powerConsumedW += recipe.powerW * activeScale;
      }

      netHeatKdtu += recipe.heatKdtu * activeScale + (recipe.coolantHeatKdtu || 0) * flowScale;

      for (const inp of recipe.inputs) {
        addConsume(inp.materialId, inp.amountPerCycle * flowScale, label);
      }
      for (let i = 0; i < recipe.outputs.length; i++) {
        const out = recipe.outputs[i];
        const expOut = expectedRecipe.outputs[i] || out;
        if (isStochasticFlow(expOut)) {
          addProduce(out.materialId, out.amountPerCycle * flowScale, label, {
            min: resolveStochasticFlowAmount(expOut, 'conservative') * flowScale,
            expected: expOut.amountPerCycle * flowScale,
            max: resolveStochasticFlowAmount(expOut, 'optimistic') * flowScale,
          });
        } else {
          addProduce(out.materialId, out.amountPerCycle * flowScale, label);
        }
      }

      if (recipe.foodSpec && flowScale > 1e-6) {
        const sapOut = recipe.outputs.find((o) => o.materialId === 'resin')?.amountPerCycle || 0;
        addSapFood({
          buildingId: recipe.id,
          foodName: recipe.foodSpec.foodName,
          materialId: recipe.inputs[0]?.materialId || 'food_kcal',
          iconKey: recipe.foodSpec.iconKey,
          kcalPerKg: recipe.foodSpec.kcalPerKg,
          massKgPerCycle: recipe.foodSpec.massKgPerCycle,
          kcalPerCycle: recipe.foodSpec.kcalPerCycle,
          sapKgPerCycle: sapOut,
          isRawMaterial: Boolean(recipe.foodSpec.isRawMaterial),
        }, flowScale);
      }
    }
  }

  // 5a. Linked Plant Cultivation (independent of Animals toggle; runs before Ranches for extraDiets supply visibility)
  const spacedOutEnabled = enabledDlcs.includes('spaced_out');
  const activePlants: PlantEntry[] = [];
  if (includePlantsInLoop && plantSpecMap && plants.length > 0) {
    for (const p of plants) {
      const spec = plantSpecMap[p.plantId];
      if (!spec || p.count <= 0 || !enabledDlcs.includes(spec.dlc)) continue;
      activePlants.push(p);
      const rates = computePlantEffectiveRates(
        {
          id: p.plantId,
          growthCycles: spec.growthCycles,
          mutatable: spec.mutatable,
          inputs: spec.inputs,
          outputs: spec.outputs,
        },
        {
          count: p.count,
          wild: p.wild,
          flowerPot: p.flowerPot,
          critterBoost: p.critterBoost,
          farmerTouch: p.farmerTouch,
          mutation: p.mutation,
          spacedOutEnabled,
        },
      );
      const label = `${spec.name.split('(')[0].trim()} ${rates.modeLabel} ×${p.count}`;
      for (const inp of rates.inputs) {
        addConsume(inp.materialId, inp.amountPerCycle, label);
      }
      for (const out of rates.outputs) {
        addProduce(out.materialId, out.amountPerCycle, label);
      }
    }
  }

  // 6. Analyzed Geysers & Volcanoes (including Geotuner amplification & two-stage Marine Drill)
  for (const g of geysers) {
    const metrics = calculateGeyserMetrics(g);
    if (!metrics || !enabledDlcs.includes(metrics.spec.dlc)) continue;
    const baseLabel = `${g.customLabel || metrics.spec.name}${g.count > 1 ? ` ×${g.count}` : ''}`;
    const tunerTag =
      metrics.geotunerCount > 0 ? ` · ${metrics.geotunerCount}台调谐 (+${metrics.geotunerCount * 20}%)` : '';
    if (metrics.effectiveOutputs.length > 0) {
      const phaseTag = metrics.phaseChanged ? ' [相变直出]' : '';
      for (const eff of metrics.effectiveOutputs) {
        if (eff.amountPerCycle > 0) {
          addProduce(
            eff.materialId,
            eff.amountPerCycle,
            `${baseLabel}${metrics.spec.twoStageDrill ? ' (第1段喷发)' : ''}${tunerTag}${phaseTag}`,
          );
        }
      }
    }
    if (metrics.secondaryOutputMaterialId && metrics.secondaryOutputKgPerCycle > 0) {
      addProduce(
        metrics.secondaryOutputMaterialId,
        metrics.secondaryOutputKgPerCycle,
        `${baseLabel} (第2段钻机破除)`,
      );
    }
    if (metrics.drillInputMaterialId && metrics.drillInputKgPerCycle > 0) {
      addConsume(
        metrics.drillInputMaterialId,
        metrics.drillInputKgPerCycle,
        `${baseLabel} ${metrics.spec.twoStageDrill?.drillBuildingName || '海洋钻机'}`,
      );
    }
    if (metrics.drillAvgPowerW > 0) {
      powerConsumedW += metrics.drillAvgPowerW;
    }
    if (metrics.geotunerCount > 0 && metrics.geotunerConsumedKgPerCycle > 0) {
      addConsume(
        metrics.geotunerMaterialId,
        metrics.geotunerConsumedKgPerCycle,
        `${baseLabel} 地热调谐 ×${metrics.geotunerCount}`,
      );
      powerConsumedW += metrics.geotunerPowerW;
    }
    if (metrics.extractableHeatKdtu > 0) {
      netHeatKdtu += metrics.extractableHeatKdtu;
    }
  }

  // 5b. Optional linked Ranches (with single-pass extraDiets & live-prey predation + overflow meat)
  if (includeRanchesInLoop) {
    const activeRanches = ranches.filter((r) => {
      const critter = CRITTER_MAP[r.critterId];
      return Boolean(critter && r.count > 0 && enabledDlcs.includes(critter.dlc));
    });

    const ranchMetrics: Record<string, CritterEggAndSpaceMetrics> = {};
    const fixedRawByUid = new Map<
      string,
      Array<{ materialId: string; amountPerCycle: number; sourceTag: string }>
    >();
    const baselineProd = new Map<string, number>();
    const baselineCons = new Map<string, number>();
    for (const [matId, row] of map.entries()) {
      if (row.producedPerCycle > 0) baselineProd.set(matId, row.producedPerCycle);
      if (row.consumedPerCycle > 0) baselineCons.set(matId, row.consumedPerCycle);
    }
    const addBaseProd = (m: string, a: number) => {
      if (a > 0) baselineProd.set(m, (baselineProd.get(m) || 0) + a);
    };
    const addBaseCons = (m: string, a: number) => {
      if (a > 0) baselineCons.set(m, (baselineCons.get(m) || 0) + a);
    };

    for (const r of activeRanches) {
      const critter = CRITTER_MAP[r.critterId]!;
      const primaryDiet = critter.diets.find((d) => d.id === r.dietId) || critter.diets[0];
      if (!primaryDiet) continue;
      const metabolismMult = computeCritterMetabolismMult(
        critter.isAquatic,
        r.tameHappy,
        r.aquaticGroomed,
      );
      const scale = r.count * metabolismMult;
      const metrics = computeCritterEggAndSpaceMetrics(
        critter,
        r.count,
        r.tameHappy,
        r.aquaticGroomed,
        r.eggMode,
        r.incubationBoost,
        r.seaquineMilkMode,
        r.happinessBonus,
      );
      ranchMetrics[r.instanceId] = metrics;

      if (metrics.meatKgPerCycle > 0) addBaseProd(metrics.meatMaterialId, metrics.meatKgPerCycle);
      if (metrics.rawEggKgPerCycle > 0) {
        addBaseProd(metrics.eggMode === 'bin_heat_omelette' ? 'omelette' : 'raw_egg', metrics.rawEggKgPerCycle);
      }

      const fixedRaw = collectCritterFixedByproducts(critter, metrics, scale, {
        seaquineOvoleneTag: (name) => `${name}抽卵浆(-50%繁育)`,
        shearingTag: (name) => `${name}修剪/挤奶`,
        eggShellTag: (name, eggMode) =>
          eggMode === 'bin_heat_omelette'
            ? `${name}失活/补种蛋壳`
            : eggMode === 'crack_grill_omelette'
              ? `${name}敲蛋/补种蛋壳`
              : `${name}孵化蛋壳`,
      });
      fixedRawByUid.set(r.instanceId, fixedRaw);

      const fixedProc = applyCritterByproductProcessing(fixedRaw, r.processingOptions);
      for (const inp of fixedProc.extraInputs) addBaseCons(inp.materialId, inp.amountPerCycle);
      for (const out of fixedProc.finalOutputs) addBaseProd(out.materialId, out.amountPerCycle);

      const hasExtras = Boolean(
        r.extraDiets && r.extraDiets.some((ex) => ex && ex.dietId && ex.dietId !== primaryDiet.id),
      );
      if (!hasExtras) {
        if (primaryDiet.input) addBaseCons(primaryDiet.input.materialId, primaryDiet.input.amountPerCycle * scale);
        const dietRaw = primaryDiet.outputs.map((o) => ({
          materialId: o.materialId,
          amountPerCycle: o.amountPerCycle * scale,
          sourceTag: critter.name,
        }));
        if (dietRaw.length > 0) {
          const dietProc = applyCritterByproductProcessing(dietRaw, r.processingOptions);
          for (const inp of dietProc.extraInputs) addBaseCons(inp.materialId, inp.amountPerCycle);
          for (const out of dietProc.finalOutputs) addBaseProd(out.materialId, out.amountPerCycle);
        }
      }
    }

    const availInternal = new Map<string, number>();
    for (const [m, p] of baselineProd.entries()) {
      const net = Math.max(0, p - (baselineCons.get(m) || 0));
      if (net > 1e-6) availInternal.set(m, net);
    }

    const predation = resolveCritterDietsAndLivePredation({
      critters: activeRanches.map((r) => ({ ...r, uid: r.instanceId })),
      critterMetrics: ranchMetrics,
      plants: activePlants.map((p) => ({ ...p, uid: p.instanceId })),
      availableInternalMaterialSupply: availInternal,
      spacedOutEnabled,
    });

    for (const r of activeRanches) {
      const critter = CRITTER_MAP[r.critterId]!;
      const metrics = ranchMetrics[r.instanceId];
      const breakdown = predation.dietBreakdowns[r.instanceId];
      if (!metrics || !breakdown) continue;
      const label = `${critter.name}养殖 ×${r.count}`;

      const rawByproducts: Array<{ materialId: string; amountPerCycle: number; sourceTag: string }> = [];
      for (const slot of breakdown.slots) {
        if (slot.effectiveScale <= 1e-6) continue;
        const diet = slot.diet;
        if (diet.input) {
          addConsume(diet.input.materialId, diet.input.amountPerCycle * slot.effectiveScale, label);
        }
        if (diet.livePlant && r.plantMode === 'domestic' && diet.livePlant.plantFertilizer) {
          const plantsNeeded = Math.ceil(diet.livePlant.domesticPerCritter * slot.effectiveScale);
          let alreadyPlantedEquiv = 0;
          if (includePlantsInLoop && plants.length > 0 && diet.livePlant.plantId) {
            for (const p of plants) {
              if (p.plantId !== diet.livePlant.plantId || p.count <= 0) continue;
              const ps = plantSpecMap?.[p.plantId];
              if (ps) {
                const pr = computePlantEffectiveRates(
                  {
                    id: p.plantId,
                    growthCycles: ps.growthCycles,
                    mutatable: ps.mutatable,
                    inputs: ps.inputs,
                    outputs: ps.outputs,
                  },
                  {
                    count: p.count,
                    wild: p.wild,
                    flowerPot: p.flowerPot,
                    critterBoost: p.critterBoost,
                    farmerTouch: p.farmerTouch,
                    mutation: p.mutation,
                    spacedOutEnabled,
                  },
                );
                alreadyPlantedEquiv += p.count * pr.harvestFrequencyMultiplier;
              } else {
                alreadyPlantedEquiv += p.count;
              }
            }
          }
          const shortfall = Math.max(0, Math.ceil(plantsNeeded - alreadyPlantedEquiv - 1e-6));
          if (shortfall > 0) {
            addConsume(
              diet.livePlant.plantFertilizer.materialId,
              diet.livePlant.plantFertilizer.amountPerCycle * shortfall,
              `${diet.livePlant.plantName}施肥 (${shortfall}株)`,
            );
          }
        }
        const outMult = slot.outputMultiplier ?? 1;
        for (const out of diet.outputs) {
          rawByproducts.push({
            materialId: out.materialId,
            amountPerCycle: out.amountPerCycle * slot.effectiveScale * outMult,
            sourceTag: label,
          });
        }
      }

      if (metrics.meatKgPerCycle > 0) {
        const meatTag =
          metrics.eggMode === 'bin_heat_omelette' ||
          metrics.eggMode === 'crack_grill_omelette' ||
          metrics.eggMode === 'hatch_live_prey'
            ? `${critter.name}老死补种产肉`
            : `${critter.name}${getEggModeShortLabel(metrics.eggMode)}`;
        addProduce(metrics.meatMaterialId, metrics.meatKgPerCycle, meatTag);
      }
      if (metrics.rawEggKgPerCycle > 0) {
        const isAutoOmelette = metrics.eggMode === 'bin_heat_omelette';
        const eggTag = isAutoOmelette
          ? `${critter.name}箱子失活加热煎蛋(>71℃免烤炉)`
          : `${critter.name}敲蛋桌生蛋`;
        addProduce(isAutoOmelette ? 'omelette' : 'raw_egg', metrics.rawEggKgPerCycle, eggTag);
      }

      const fixedRaw = fixedRawByUid.get(r.instanceId);
      if (fixedRaw?.length) rawByproducts.push(...fixedRaw);

      const processed = applyCritterByproductProcessing(rawByproducts, r.processingOptions);
      for (const inp of processed.extraInputs) {
        addConsume(inp.materialId, inp.amountPerCycle, `${critter.name}${inp.sourceTag}`);
      }
      for (const out of processed.finalOutputs) {
        addProduce(out.materialId, out.amountPerCycle, out.sourceTag);
      }
    }

    for (const ov of predation.overflowMeatFlows) {
      if (ov.amountPerCycle <= 1e-6) continue;
      addProduce(
        ov.materialId,
        ov.amountPerCycle,
        `${ov.critterName}活体饲料溢出饿死产肉 (${ov.overflowHeads.toFixed(2)}只/c)`,
      );
    }
  }

  // 7. Independent Custom Modules linked to Colony Loop (separate per-module attribution)
  for (const mod of linkedModules) {
    if (!mod || mod.copies <= 0) continue;
    const copies = mod.copies;
    const mLabel =
      Math.abs(copies - 1) > 0.001
        ? `[模块] ${mod.name} ×${Number(copies.toFixed(1))}`
        : `[模块] ${mod.name}`;
    powerProducedW += mod.powerProducedW * copies;
    powerConsumedW += mod.powerConsumedW * copies;
    netHeatKdtu += mod.netHeatKdtu * copies;
    for (const row of mod.rows) {
      if (row.net > 0.0001) addProduce(row.materialId, row.net * copies, mLabel);
      else if (row.net < -0.0001) addConsume(row.materialId, Math.abs(row.net) * copies, mLabel);
    }
    if (mod.sapTreeFoodConsumptions && mod.sapTreeFoodConsumptions.length > 0) {
      for (const sf of mod.sapTreeFoodConsumptions) {
        addSapFood(sf, copies);
      }
    }
  }

  // 8. Colony-wide post-pass: fold ONLY net-surplus meat/egg/omelette into food_kcal
  // after all cooking buildings, Experiment 52B, and cross-module consumptions are settled,
  // and deduct/hide the folded amount from the source material row to prevent double counting.
  for (const matId of RANCH_FOOD_AUTO_FOLD_IDS) {
    const row = map.get(matId);
    if (!row) continue;
    const netSurplus = row.producedPerCycle - row.consumedPerCycle;
    if (netSurplus <= 1e-4) continue;
    const kcalPerUnit = getRanchFoodEquivKcalPerKg(matId);
    const foldedKcal = netSurplus * kcalPerUnit;
    if (foldedKcal <= 1e-3) continue;

    const matName = ALL_MATERIAL_MAP[matId]?.name || matId;
    const foldSuffix = matId === 'omelette' ? `${matName}成品` : `${matName}折算`;

    if (row.consumedPerCycle <= 1e-4) {
      if (row.sources.length > 0) {
        for (const src of row.sources) {
          const srcKcal = src.amountPerCycle * kcalPerUnit;
          if (srcKcal > 1e-6) {
            addProduce('food_kcal', srcKcal, `${src.label} · ${foldSuffix}`);
          }
        }
      } else {
        addProduce('food_kcal', foldedKcal, foldSuffix);
      }
      map.delete(matId);
    } else {
      addConsume(matId, netSurplus, '净剩余折入成品食物热量');
      const foldLabel =
        row.sources.length === 1
          ? `${row.sources[0].label} · 净剩余${foldSuffix}`
          : `净剩余${foldSuffix}`;
      addProduce('food_kcal', foldedKcal, foldLabel);
    }
  }

  const rows: MaterialBalanceRow[] = Array.from(map.values())
    .map((r) => ({
      ...r,
      netPerCycle: r.producedPerCycle - r.consumedPerCycle,
    }))
    .sort((a, b) => {
      // Deficits first, then by absolute magnitude
      if (a.netPerCycle < -0.001 && b.netPerCycle >= -0.001) return -1;
      if (b.netPerCycle < -0.001 && a.netPerCycle >= -0.001) return 1;
      return Math.abs(b.netPerCycle) - Math.abs(a.netPerCycle);
    });

  const sapTreeFoodConsumptions = Array.from(sapFoodMap.values()).sort(
    (a, b) => b.kcalPerCycle - a.kcalPerCycle,
  );
  const deficitCount = rows.filter((r) => r.netPerCycle < -0.001).length;

  return {
    rows,
    sapTreeFoodConsumptions,
    netPowerW: powerProducedW - powerConsumedW,
    powerProducedW,
    powerConsumedW,
    netHeatKdtu,
    deficitCount,
  };
}
