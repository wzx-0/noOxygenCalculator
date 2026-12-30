import { ALL_MATERIAL_MAP } from '../../../data/activeCatalog';
import { CRITTER_MAP } from '../../../data/critters';
import { calculateGeyserMetrics, type GeyserCalcMetrics, type CoolingHeatItem } from '../../../data/geysers';
import { WIKI_PLANT_MAP } from '../../../data/plants';
import type { BuildingEntry, DlcId } from '../../../types/oni';
import {
  type AppliedByproductProcessingResult,
  type CritterEggAndSpaceMetrics,
  applyCritterByproductProcessing,
  computeCritterEggAndSpaceMetrics,
  computeCritterMetabolismMult,
  getSupportMultiplier,
  isStochasticBuilding,
  isStochasticFlow,
  normalizeLegacyBuildingEntry,
  buildStageVirtualRecipe,
  hasParallelStages,
  resolveBuildingEffectiveRecipe,
  resolveBuildingStageConfigs,
  resolveCritterDietsAndLivePredation,
  resolveParallelMachineRatedPowerAndHeat,
  resolveStochasticFlowAmount,
} from '../../calculations';
import {
  collectCritterFixedByproducts,
  resolveBuildingOverloadScale,
} from '../../calc/entityEvaluators';
import { computePlantEffectiveRates } from '../../plantGrowth';
import {
  type ModuleCritterSummary,
  resolveEffectiveAutoDutyBasis,
  resolveEffectiveAutoDutyMaterialId,
} from '../types';
import {
  type ExpandedSlot,
  type FlowAccumulator,
  type PipelineInput,
  type SolverSlotItem,
  type Stage1StaticResult,
  type StochasticRangeAccumulator,
  addFlowCons,
  addFlowProd,
  runModuleContributors,
} from './pipelineContext';

/**
 * Stage 1: Collect BOM, flags, external preset boundaries, Critters, Plants,
 * Geysers, manual-only non-logistics buildings, and registered ModuleContributors.
 */
export function runStage1StaticEntities(input: PipelineInput): Stage1StaticResult {
  const { mod, pipeWireFactor, enabledDlcs, stochasticYieldMode, bldMap } = input;

  const flows = new Map<string, FlowAccumulator>();
  const stochasticRanges = new Map<string, StochasticRangeAccumulator>();
  const staticProd = new Map<string, number>();
  const staticCons = new Map<string, number>();
  const bomMap = new Map<string, number>();
  const dlcs = new Set<DlcId>(['base']);
  const entryByInstanceId = new Map<string, BuildingEntry>();

  let baseHeatKdtu = 0;
  let potentialTurbineW = 0;
  let smartStorageCount = 0;
  let hasSteamTurbine = false;
  let hasStochasticBuildings = false;
  let solidHandlingBuildings = 0;
  let totalCritters = 0;
  let totalPlants = 0;

  const addCons = (matId: string, amt: number) => addFlowCons(flows, matId, amt);
  const addProd = (
    matId: string,
    amt: number,
    stochBounds?: { min: number; expected: number; max: number },
    outputTempC?: number,
  ) => addFlowProd(flows, stochasticRanges, matId, amt, stochBounds, outputTempC);

  const addStaticProd = (matId: string, amt: number) => {
    if (amt <= 0) return;
    staticProd.set(matId, (staticProd.get(matId) || 0) + amt);
  };
  const addStaticCons = (matId: string, amt: number) => {
    if (amt <= 0) return;
    staticCons.set(matId, (staticCons.get(matId) || 0) + amt);
  };

  for (const ex of mod.extraBom) {
    bomMap.set(ex.materialId, (bomMap.get(ex.materialId) || 0) + ex.amountKg * pipeWireFactor);
  }

  // External boundary preset flows (solver boundary & progress tracking only)
  const presetInputByMat = new Map<string, number>();
  const presetOutputByMat = new Map<string, number>();
  for (const pf of mod.presetFlows || []) {
    if (!pf || !pf.materialId || !(pf.amountPerCycle > 0)) continue;
    if (pf.direction === 'input') {
      presetInputByMat.set(pf.materialId, (presetInputByMat.get(pf.materialId) || 0) + pf.amountPerCycle);
    } else if (pf.direction === 'output') {
      presetOutputByMat.set(pf.materialId, (presetOutputByMat.get(pf.materialId) || 0) + pf.amountPerCycle);
    }
  }

  // Buildings BOM & global flags
  for (const entry of mod.buildings) {
    entryByInstanceId.set(entry.instanceId, entry);
    const r = bldMap[entry.buildingId];
    if (!r || entry.count <= 0) continue;
    dlcs.add(r.dlc);
    if (isStochasticBuilding(r)) hasStochasticBuildings = true;
    if (!hasStochasticBuildings && entry.extraRecipes?.length) {
      for (const ex of entry.extraRecipes) {
        if (isStochasticBuilding(bldMap[ex.buildingId])) {
          hasStochasticBuildings = true;
          break;
        }
      }
    }
    if (r.id === 'smart_storage_bin') smartStorageCount += entry.count;
    if (
      r.id === 'steam_turbine' ||
      r.id === 'steam_turbine_closed_loop' ||
      r.id === 'steam_condenser_cycle'
    ) {
      hasSteamTurbine = true;
    }
    const ceilCount = Math.ceil(entry.count);
    for (const c of r.construction ?? []) {
      bomMap.set(c.materialId, (bomMap.get(c.materialId) || 0) + c.amountKg * ceilCount);
    }
  }

  // Plants (run before critter extraDiet resolution so internal harvest supply is visible)
  const spacedOutEnabled = !enabledDlcs || enabledDlcs.includes('spaced_out');
  for (const p of mod.plants) {
    const spec = WIKI_PLANT_MAP[p.plantId];
    if (!spec || p.count <= 0) continue;
    dlcs.add(spec.dlc);
    totalPlants += p.count;
    const rates = computePlantEffectiveRates(spec, {
      count: p.count,
      wild: p.wild,
      flowerPot: p.flowerPot,
      critterBoost: p.critterBoost,
      farmerTouch: p.farmerTouch,
      mutation: p.mutation,
      spacedOutEnabled,
    });
    if (rates.mutation !== 'original') {
      dlcs.add('spaced_out');
    }
    for (const inp of rates.inputs) {
      addCons(inp.materialId, inp.amountPerCycle);
      addStaticCons(inp.materialId, inp.amountPerCycle);
    }
    for (const out of rates.outputs) {
      addProd(out.materialId, out.amountPerCycle);
      addStaticProd(out.materialId, out.amountPerCycle);
    }
  }

  // Geysers / Volcanoes (cached per instanceId for reuse in Stage 5 Thermal)
  const geyserMetricsByInstanceId = new Map<string, GeyserCalcMetrics>();
  let geotunerPowerW = 0;
  let geyserDrillAvgPowerW = 0;
  let geyserDrillPeakPowerW = 0;
  for (const g of mod.geysers) {
    const m = calculateGeyserMetrics(g);
    if (!m) continue;
    geyserMetricsByInstanceId.set(g.instanceId, m);
    dlcs.add(m.spec.dlc);
    if (m.effectiveOutputs.length > 0) {
      for (const eff of m.effectiveOutputs) {
        if (eff.amountPerCycle > 0) {
          addProd(eff.materialId, eff.amountPerCycle, undefined, m.tunedTempC);
          addStaticProd(eff.materialId, eff.amountPerCycle);
        }
      }
    }
    if (m.secondaryOutputMaterialId && m.secondaryOutputKgPerCycle > 0) {
      addProd(m.secondaryOutputMaterialId, m.secondaryOutputKgPerCycle);
      addStaticProd(m.secondaryOutputMaterialId, m.secondaryOutputKgPerCycle);
    }
    if (m.drillInputMaterialId && m.drillInputKgPerCycle > 0) {
      addCons(m.drillInputMaterialId, m.drillInputKgPerCycle);
      addStaticCons(m.drillInputMaterialId, m.drillInputKgPerCycle);
    }
    if (m.drillAvgPowerW > 0) {
      geyserDrillAvgPowerW += m.drillAvgPowerW;
      geyserDrillPeakPowerW += m.drillPeakPowerW;
    }
    if (m.geotunerCount > 0 && m.geotunerConsumedKgPerCycle > 0) {
      addCons(m.geotunerMaterialId, m.geotunerConsumedKgPerCycle);
      addStaticCons(m.geotunerMaterialId, m.geotunerConsumedKgPerCycle);
      geotunerPowerW += m.geotunerPowerW;
    }
    baseHeatKdtu += m.extractableHeatKdtu;
    potentialTurbineW += m.estimatedTurbineW;
  }

  // Pluggable ModuleContributors (extension hook for future features)
  let contributorPowerProducedW = 0;
  let contributorPowerProducedPeakW = 0;
  let contributorPowerConsumedW = 0;
  let contributorPowerConsumedMinW = 0;
  let contributorPowerConsumedPeakW = 0;
  const extraCoolingItems: CoolingHeatItem[] = [];

  for (const contrib of runModuleContributors(mod, enabledDlcs)) {
    for (const inp of contrib.inputs || []) {
      addCons(inp.materialId, inp.amountPerCycle);
      addStaticCons(inp.materialId, inp.amountPerCycle);
    }
    for (const out of contrib.outputs || []) {
      addProd(out.materialId, out.amountPerCycle);
      addStaticProd(out.materialId, out.amountPerCycle);
    }
    for (const b of contrib.bom || []) {
      bomMap.set(b.materialId, (bomMap.get(b.materialId) || 0) + b.amountKg);
    }
    if (contrib.coolingItems?.length) extraCoolingItems.push(...contrib.coolingItems);
    contributorPowerProducedW += contrib.powerProducedW || 0;
    contributorPowerProducedPeakW += contrib.powerProducedPeakW || 0;
    contributorPowerConsumedW += contrib.powerConsumedW || 0;
    contributorPowerConsumedMinW += contrib.powerConsumedMinW || 0;
    contributorPowerConsumedPeakW += contrib.powerConsumedPeakW || 0;
    baseHeatKdtu += contrib.heatKdtu || 0;
  }

  const getSlotEffRecipe = (slot: {
    buildingId: string;
    enabledStages?: string[];
    selectedFuelId?: string;
  }) => {
    const norm = normalizeLegacyBuildingEntry(slot);
    return resolveBuildingEffectiveRecipe(bldMap[norm.buildingId], norm, stochasticYieldMode);
  };
  const getSlotExpectedRecipe = (slot: {
    buildingId: string;
    enabledStages?: string[];
    selectedFuelId?: string;
  }) => {
    const norm = normalizeLegacyBuildingEntry(slot);
    return resolveBuildingEffectiveRecipe(bldMap[norm.buildingId], norm, 'expected');
  };

  const expandNonLogisticsSlots = (entry: BuildingEntry): ExpandedSlot[] => {
    const normEntry = normalizeLegacyBuildingEntry(entry);
    const primaryBaseRecipe = bldMap[normEntry.buildingId];
    if (
      primaryBaseRecipe &&
      !primaryBaseRecipe.logisticsSpec &&
      hasParallelStages(primaryBaseRecipe) &&
      (!entry.extraRecipes || entry.extraRecipes.length === 0)
    ) {
      const stageConfigs = resolveBuildingStageConfigs(primaryBaseRecipe, entry);
      const out: ExpandedSlot[] = [];
      (primaryBaseRecipe.stages || []).forEach((st, idx) => {
        const cfg = stageConfigs[st.id];
        if (!cfg || !cfg.enabled) return;
        const effR = buildStageVirtualRecipe(primaryBaseRecipe, st, stochasticYieldMode);
        const expR = buildStageVirtualRecipe(primaryBaseRecipe, st, 'expected');
        out.push({
          key: `${entry.instanceId}#stage:${st.id}`,
          entry,
          slotId: `stage:${st.id}`,
          slotIndex: idx,
          buildingId: normEntry.buildingId,
          stageId: st.id,
          isParallelStage: true,
          uptimePercent: cfg.uptimePercent,
          autoDutyFromFlow: Boolean(cfg.autoDutyFromFlow),
          autoDutyBasis: cfg.autoDutyBasis,
          autoDutyMaterialId: cfg.autoDutyMaterialId,
          enabledStages: [st.id],
          selectedFuelId: entry.selectedFuelId,
          effRecipe: effR,
          expRecipe: expR,
        });
      });
      return out;
    }

    const rawSlots = [
      {
        slotId: 'primary',
        slotIndex: 0,
        buildingId: entry.buildingId,
        uptimePercent: entry.uptimePercent,
        autoDutyFromFlow: Boolean(entry.autoDutyFromFlow),
        autoDutyBasis: entry.autoDutyBasis,
        autoDutyMaterialId: entry.autoDutyMaterialId,
        enabledStages: entry.enabledStages,
        selectedFuelId: entry.selectedFuelId,
      },
      ...(entry.extraRecipes || []).map((ex, idx) => ({
        slotId: ex.slotId || `extra_${idx + 1}`,
        slotIndex: idx + 1,
        buildingId: ex.buildingId,
        uptimePercent: ex.uptimePercent,
        autoDutyFromFlow: Boolean(ex.autoDutyFromFlow),
        autoDutyBasis: ex.autoDutyBasis,
        autoDutyMaterialId: ex.autoDutyMaterialId,
        enabledStages: ex.enabledStages,
        selectedFuelId: ex.selectedFuelId,
      })),
    ];

    const out: ExpandedSlot[] = [];
    for (const s of rawSlots) {
      const effR = getSlotEffRecipe(s);
      const expR = getSlotExpectedRecipe(s);
      if (!effR || !expR || effR.logisticsSpec) continue;
      out.push({
        key: `${entry.instanceId}#${s.slotIndex}`,
        entry,
        ...s,
        effRecipe: effR,
        expRecipe: expR,
      });
    }
    return out;
  };

  // Manual-only non-logistics buildings (fixed uptime with joint multi-slot overload capping)
  const solverSlots: SolverSlotItem[] = [];
  const manualMachineSlotEffPct = new Map<string, number>();
  const manualMachineSlotRawPct = new Map<string, number>();
  const entryExpandedSlotsMap = new Map<string, ExpandedSlot[]>();

  for (const entry of mod.buildings) {
    if (entry.count <= 0) continue;
    const primaryR = getSlotEffRecipe(entry);
    if (!primaryR || primaryR.logisticsSpec) continue;

    const slots = expandNonLogisticsSlots(entry);
    if (slots.length === 0) continue;
    entryExpandedSlotsMap.set(entry.instanceId, slots);

    const anyAuto = slots.some((s) => {
      if (!s.autoDutyFromFlow) return false;
      const b = resolveEffectiveAutoDutyBasis(s, s.expRecipe);
      return b !== null;
    });

    if (anyAuto) {
      for (const s of slots) {
        const b = s.autoDutyFromFlow ? resolveEffectiveAutoDutyBasis(s, s.expRecipe) : null;
        const targetMat = b ? resolveEffectiveAutoDutyMaterialId(s, b, s.expRecipe) : null;
        solverSlots.push({
          slot: s,
          isAuto: Boolean(s.autoDutyFromFlow && b),
          basis: b,
          targetMaterialId: targetMat,
        });
      }
      continue;
    }

    const isParallel = slots.length > 0 && slots.every((s) => s.isParallelStage);
    const { rawPcts, overloadScale: scale } = isParallel
      ? {
          rawPcts: slots.map((s) => Math.max(0, Math.min(100, s.uptimePercent))),
          overloadScale: 1,
        }
      : resolveBuildingOverloadScale(
          slots.map((s) => ({ uptimePercent: s.uptimePercent, recipe: s.effRecipe })),
        );
    const mult = getSupportMultiplier(entry);
    let touchesSolid = false;
    let maxParallelUptime = 0;

    slots.forEach((s, idx) => {
      const rawPct = rawPcts[idx];
      const effPct = rawPct * scale;
      manualMachineSlotRawPct.set(s.key, rawPct);
      manualMachineSlotEffPct.set(s.key, effPct);

      const uptime = effPct / 100;
      if (isParallel && uptime > maxParallelUptime) maxParallelUptime = uptime;
      const activeScale = entry.count * uptime;
      const flowScale = entry.count * uptime * mult;

      for (const inp of s.effRecipe.inputs) {
        addCons(inp.materialId, inp.amountPerCycle * flowScale);
        addStaticCons(inp.materialId, inp.amountPerCycle * flowScale);
        if (ALL_MATERIAL_MAP[inp.materialId]?.state === 'solid') touchesSolid = true;
      }
      const rawRecipe = bldMap[s.buildingId];
      for (let i = 0; i < s.effRecipe.outputs.length; i++) {
        const out = s.effRecipe.outputs[i];
        const expOut = s.expRecipe.outputs[i] || out;
        const outTemp = out.outputTempC ?? rawRecipe?.outputTempC ?? s.effRecipe.outputTempC;
        if (isStochasticFlow(expOut)) {
          addProd(
            out.materialId,
            out.amountPerCycle * flowScale,
            {
              min: resolveStochasticFlowAmount(expOut, 'conservative') * flowScale,
              expected: expOut.amountPerCycle * flowScale,
              max: resolveStochasticFlowAmount(expOut, 'optimistic') * flowScale,
            },
            outTemp,
          );
        } else {
          addProd(out.materialId, out.amountPerCycle * flowScale, undefined, outTemp);
        }
        addStaticProd(out.materialId, out.amountPerCycle * flowScale);
        if (ALL_MATERIAL_MAP[out.materialId]?.state === 'solid') touchesSolid = true;
      }
      if (!isParallel) {
        baseHeatKdtu += s.effRecipe.heatKdtu * activeScale + (s.effRecipe.coolantHeatKdtu || 0) * flowScale;
      }
    });

    if (isParallel && maxParallelUptime > 0) {
      const baseRec = bldMap[normalizeLegacyBuildingEntry(entry).buildingId];
      const activeStageIds = new Set(slots.map((s) => s.stageId));
      const activeStages = (baseRec?.stages || []).filter((st) => activeStageIds.has(st.id));
      const { ratedHeatKdtu } = resolveParallelMachineRatedPowerAndHeat(baseRec, activeStages);
      baseHeatKdtu += ratedHeatKdtu * entry.count * maxParallelUptime;
    }

    if (touchesSolid) solidHandlingBuildings += entry.count;
  }

  // Critters Pass 1: Compute lifecycle metrics & fixed non-diet outputs to build internal supply pool
  const perCritterMetrics: Record<string, CritterEggAndSpaceMetrics> = {};
  const perCritterProcessing: Record<string, AppliedByproductProcessingResult> = {};
  const fixedByproductsByUid = new Map<
    string,
    Array<{ materialId: string; amountPerCycle: number; sourceTag: string }>
  >();
  let totalCritterTiles = 0;
  let totalCritterStables96 = 0;
  let totalEggsPerCycle = 0;
  let critterMeatKg = 0;
  let critterFilletKg = 0;
  let critterShellfishMeatKg = 0;
  let critterPrehistoricFilletKg = 0;
  let critterToughMeatKg = 0;
  let critterSquidMeatKg = 0;
  let critterRawEggKg = 0;
  let critterEggShellKg = 0;

  const baselineProd = new Map<string, number>(staticProd);
  const baselineCons = new Map<string, number>(staticCons);
  const addBaselineProd = (matId: string, amt: number) => {
    if (amt <= 0) return;
    baselineProd.set(matId, (baselineProd.get(matId) || 0) + amt);
  };
  const addBaselineCons = (matId: string, amt: number) => {
    if (amt <= 0) return;
    baselineCons.set(matId, (baselineCons.get(matId) || 0) + amt);
  };

  for (const c of mod.critters) {
    const spec = CRITTER_MAP[c.critterId];
    if (!spec || c.count <= 0) continue;
    dlcs.add(spec.dlc);
    totalCritters += c.count;
    const primaryDiet = spec.diets.find((d) => d.id === c.dietId) || spec.diets[0];
    if (!primaryDiet) continue;

    const metaMult = computeCritterMetabolismMult(spec.isAquatic, c.tameHappy, c.aquaticGroomed);
    const scale = c.count * metaMult;

    const metrics = computeCritterEggAndSpaceMetrics(
      spec,
      c.count,
      c.tameHappy,
      c.aquaticGroomed,
      c.eggMode,
      c.incubationBoost,
      c.seaquineMilkMode,
      c.happinessBonus,
    );
    perCritterMetrics[c.uid] = metrics;
    totalCritterTiles += metrics.totalTilesNeeded;
    totalCritterStables96 += metrics.roomsNeeded96;
    totalEggsPerCycle += metrics.totalEggsPerCycle;

    if (metrics.meatKgPerCycle > 0) {
      addBaselineProd(metrics.meatMaterialId, metrics.meatKgPerCycle);
    }
    if (metrics.rawEggKgPerCycle > 0) {
      const eggMatId = metrics.eggMode === 'bin_heat_omelette' ? 'omelette' : 'raw_egg';
      addBaselineProd(eggMatId, metrics.rawEggKgPerCycle);
    }

    const fixedRaw = collectCritterFixedByproducts(spec, metrics, scale);
    fixedByproductsByUid.set(c.uid, fixedRaw);

    const fixedProcessed = applyCritterByproductProcessing(fixedRaw, c.processingOptions);
    for (const inp of fixedProcessed.extraInputs) addBaselineCons(inp.materialId, inp.amountPerCycle);
    for (const out of fixedProcessed.finalOutputs) addBaselineProd(out.materialId, out.amountPerCycle);

    // Single-diet critters have 100% deterministic diet outputs/inputs, visible to multi-diet siblings
    const hasExtras = Boolean(
      c.extraDiets && c.extraDiets.some((ex) => ex && ex.dietId && ex.dietId !== primaryDiet.id),
    );
    if (!hasExtras) {
      if (primaryDiet.input) {
        addBaselineCons(primaryDiet.input.materialId, primaryDiet.input.amountPerCycle * scale);
      }
      const dietRaw = primaryDiet.outputs.map((out) => ({
        materialId: out.materialId,
        amountPerCycle: out.amountPerCycle * scale,
        sourceTag: spec.name,
      }));
      if (dietRaw.length > 0) {
        const dietProc = applyCritterByproductProcessing(dietRaw, c.processingOptions);
        for (const inp of dietProc.extraInputs) addBaselineCons(inp.materialId, inp.amountPerCycle);
        for (const out of dietProc.finalOutputs) addBaselineProd(out.materialId, out.amountPerCycle);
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

  // Single-pass deterministic multi-diet & live-prey predation resolver
  const livePredationResult = resolveCritterDietsAndLivePredation({
    critters: mod.critters,
    critterMetrics: perCritterMetrics,
    plants: mod.plants,
    availableInternalMaterialSupply,
    spacedOutEnabled,
  });

  // Critters Pass 2: Emit resolved diet flows, fixed lifecycle outputs, and byproduct processing
  const addCritterMeatStat = (matId: CritterEggAndSpaceMetrics['meatMaterialId'], kg: number) => {
    if (kg <= 0) return;
    if (matId === 'meat') critterMeatKg += kg;
    else if (matId === 'pacu_fillet') critterFilletKg += kg;
    else if (matId === 'shellfish_meat') critterShellfishMeatKg += kg;
    else if (matId === 'prehistoric_pacu_fillet') critterPrehistoricFilletKg += kg;
    else if (matId === 'tough_meat') critterToughMeatKg += kg;
    else critterSquidMeatKg += kg;
  };

  for (const c of mod.critters) {
    const spec = CRITTER_MAP[c.critterId];
    const metrics = perCritterMetrics[c.uid];
    const breakdown = livePredationResult.dietBreakdowns[c.uid];
    if (!spec || !metrics || !breakdown || c.count <= 0) continue;

    if (metrics.meatKgPerCycle > 0) {
      addProd(metrics.meatMaterialId, metrics.meatKgPerCycle);
      addStaticProd(metrics.meatMaterialId, metrics.meatKgPerCycle);
      addCritterMeatStat(metrics.meatMaterialId, metrics.meatKgPerCycle);
    }
    if (metrics.rawEggKgPerCycle > 0) {
      const eggMatId = metrics.eggMode === 'bin_heat_omelette' ? 'omelette' : 'raw_egg';
      addProd(eggMatId, metrics.rawEggKgPerCycle);
      addStaticProd(eggMatId, metrics.rawEggKgPerCycle);
      critterRawEggKg += metrics.rawEggKgPerCycle;
    }

    const rawByproducts: Array<{ materialId: string; amountPerCycle: number; sourceTag: string }> = [];
    for (const slot of breakdown.slots) {
      if (slot.effectiveScale <= 1e-6) continue;
      if (slot.diet.input) {
        addCons(slot.diet.input.materialId, slot.diet.input.amountPerCycle * slot.effectiveScale);
        addStaticCons(
          slot.diet.input.materialId,
          slot.diet.input.amountPerCycle * slot.effectiveScale,
        );
      }
      const outMult = slot.outputMultiplier ?? 1;
      for (const out of slot.diet.outputs) {
        rawByproducts.push({
          materialId: out.materialId,
          amountPerCycle: out.amountPerCycle * slot.effectiveScale * outMult,
          sourceTag: spec.name,
        });
      }
    }
    const fixedRaw = fixedByproductsByUid.get(c.uid);
    if (fixedRaw?.length) rawByproducts.push(...fixedRaw);

    const processed = applyCritterByproductProcessing(rawByproducts, c.processingOptions);
    perCritterProcessing[c.uid] = processed;
    for (const inp of processed.extraInputs) {
      addCons(inp.materialId, inp.amountPerCycle);
      addStaticCons(inp.materialId, inp.amountPerCycle);
    }
    for (const out of processed.finalOutputs) {
      addProd(out.materialId, out.amountPerCycle);
      addStaticProd(out.materialId, out.amountPerCycle);
      if (out.materialId === 'egg_shell') {
        critterEggShellKg += out.amountPerCycle;
      }
    }
  }

  // Emit unconsumed live-prey overflow starvation meat (never double-counting eaten live prey)
  for (const ov of livePredationResult.overflowMeatFlows) {
    if (ov.amountPerCycle <= 1e-6) continue;
    addProd(ov.materialId, ov.amountPerCycle);
    addStaticProd(ov.materialId, ov.amountPerCycle);
    addCritterMeatStat(ov.materialId, ov.amountPerCycle);
  }

  const critterSummary: ModuleCritterSummary = {
    totalCritters,
    totalTilesNeeded: totalCritterTiles,
    totalStables96: totalCritterStables96,
    totalEggsPerCycle,
    meatKgPerCycle: critterMeatKg,
    pacuFilletKgPerCycle: critterFilletKg,
    shellfishMeatKgPerCycle: critterShellfishMeatKg,
    prehistoricPacuFilletKgPerCycle: critterPrehistoricFilletKg,
    toughMeatKgPerCycle: critterToughMeatKg,
    squidMeatKgPerCycle: critterSquidMeatKg,
    rawEggKgPerCycle: critterRawEggKg,
    eggShellKgPerCycle: critterEggShellKg,
    perCritter: perCritterMetrics,
    perCritterProcessing,
    perCritterDietBreakdown: livePredationResult.dietBreakdowns,
    perCritterLivePrey: livePredationResult.preySupplyStatuses,
  };

  return {
    flows,
    stochasticRanges,
    staticProd,
    staticCons,
    presetInputByMat,
    presetOutputByMat,
    bomMap,
    dlcs,
    bldMap,
    entryByInstanceId,
    entryExpandedSlotsMap,
    solverSlots,
    manualMachineSlotEffPct,
    manualMachineSlotRawPct,
    critterSummary,
    livePredationLoops: livePredationResult.livePredationLoops,
    dietBreakdowns: livePredationResult.dietBreakdowns,
    geyserMetricsByInstanceId,
    extraCoolingItems,
    baseHeatKdtu,
    potentialTurbineW,
    smartStorageCount,
    hasSteamTurbine,
    hasStochasticBuildings,
    solidHandlingBuildings,
    totalCritters,
    totalPlants,
    geotunerPowerW,
    geyserDrillAvgPowerW,
    geyserDrillPeakPowerW,
    contributorPowerProducedW,
    contributorPowerProducedPeakW,
    contributorPowerConsumedW,
    contributorPowerConsumedMinW,
    contributorPowerConsumedPeakW,
  };
}
