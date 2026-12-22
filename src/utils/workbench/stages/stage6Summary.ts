import { CRITTER_MAP } from '../../../data/critters';
import type { ModuleCoolingAnalysis } from '../../../data/geysers';
import { WIKI_PLANT_MAP } from '../../../data/plants';
import { computeCritterMetabolismMult, getSupportMultiplier } from '../../calculations';
import { computePlantEffectiveRates } from '../../plantGrowth';
import {
  type LiveGrazingLoopRow,
  type LogisticsSummary,
  type PresetFlowStatus,
  type SapTreeFoodConsumptionRow,
  type WorkbenchAnalysis,
  type WorkbenchFlowRow,
  getWireTier,
} from '../types';
import type {
  PipelineInput,
  Stage1StaticResult,
  Stage2FlowResult,
  Stage3PowerResult,
} from './pipelineContext';

export interface Stage6PreThermalSummary {
  netInputs: WorkbenchFlowRow[];
  netOutputs: WorkbenchFlowRow[];
  internalFlows: WorkbenchFlowRow[];
  liveGrazingLoops: LiveGrazingLoopRow[];
  allRows: WorkbenchFlowRow[];
  sapTreeFoodConsumptions: SapTreeFoodConsumptionRow[];
  presetFlowStatuses: PresetFlowStatus[];
  bom: Array<{ materialId: string; amountKg: number }>;
  wireTier: ReturnType<typeof getWireTier>;
}

/**
 * Stage 6A: Classify internal ecological/industrial loops, live grazing loops,
 * stochastic flow bounds, preset progress tracking, BOM, and wire tier.
 */
export function runStage6Summary(
  input: PipelineInput,
  stage1: Stage1StaticResult,
  stage3: Stage3PowerResult,
): Stage6PreThermalSummary {
  const { mod } = input;
  const { flows, stochasticRanges, bomMap } = stage1;
  const { powerProducedPeakW, powerConsumedW, powerConsumedPeakW } = stage3;

  const wireTier = getWireTier(
    Math.max(powerConsumedPeakW, powerProducedPeakW),
    powerConsumedW,
  );

  const spacedOutEnabled = !input.enabledDlcs || input.enabledDlcs.includes('spaced_out');
  const plantOutMats = new Map<string, string[]>();
  const plantInMats = new Map<string, string[]>();
  for (const p of mod.plants) {
    const spec = WIKI_PLANT_MAP[p.plantId];
    if (!spec || p.count <= 0) continue;
    const rates = computePlantEffectiveRates(spec, {
      count: p.count,
      wild: p.wild,
      flowerPot: p.flowerPot,
      critterBoost: p.critterBoost,
      farmerTouch: p.farmerTouch,
      mutation: p.mutation,
      spacedOutEnabled,
    });
    const pShort = spec.name.split('(')[0].trim();
    for (const o of rates.outputs) {
      if (o.amountPerCycle > 0) {
        const list = plantOutMats.get(o.materialId) || [];
        if (!list.includes(pShort)) list.push(pShort);
        plantOutMats.set(o.materialId, list);
      }
    }
    for (const i of rates.inputs) {
      if (i.amountPerCycle > 0) {
        const list = plantInMats.get(i.materialId) || [];
        if (!list.includes(pShort)) list.push(pShort);
        plantInMats.set(i.materialId, list);
      }
    }
  }

  const critterInMats = new Map<string, string[]>();
  const critterOutMats = new Map<string, string[]>();
  const liveGrazingLoops: LiveGrazingLoopRow[] = [];

  for (const c of mod.critters) {
    const spec = CRITTER_MAP[c.critterId];
    if (!spec || c.count <= 0) continue;
    const cShort = spec.name.split('(')[0].trim();
    const breakdown = stage1.dietBreakdowns[c.uid];
    const activeSlots = breakdown
      ? breakdown.slots.filter((s) => s.effectiveScale > 1e-6)
      : (() => {
          const fallbackDiet = spec.diets.find((d) => d.id === c.dietId) || spec.diets[0];
          if (!fallbackDiet) return [];
          const meta = computeCritterMetabolismMult(spec.isAquatic, c.tameHappy, c.aquaticGroomed);
          return [{ diet: fallbackDiet, effectiveScale: c.count * meta }];
        })();

    for (const slot of activeSlots) {
      const diet = slot.diet;
      if (diet.input && diet.input.amountPerCycle > 0) {
        const list = critterInMats.get(diet.input.materialId) || [];
        if (!list.includes(cShort)) list.push(cShort);
        critterInMats.set(diet.input.materialId, list);
      }
      for (const o of diet.outputs) {
        if (o.amountPerCycle > 0) {
          const list = critterOutMats.get(o.materialId) || [];
          if (!list.includes(cShort)) list.push(cShort);
          critterOutMats.set(o.materialId, list);
        }
      }
      if (diet.livePlant) {
        const canonicalId = diet.livePlant.plantId;
        const matchedEntries = mod.plants.filter((p) => {
          const ps = WIKI_PLANT_MAP[p.plantId];
          if (!ps || p.count <= 0) return false;
          if (canonicalId && p.plantId === canonicalId) return true;
          const pClean = ps.name.split('(')[0].trim();
          return (
            ps.name.includes(diet.livePlant!.plantName) ||
            diet.livePlant!.plantName.includes(pClean) ||
            ps.enName.toLowerCase().includes(diet.livePlant!.enPlantName.toLowerCase())
          );
        });
        const installedPlants = matchedEntries.reduce((s, p) => s + p.count, 0);
        const wildMode = matchedEntries.length > 0 && matchedEntries.every((p) => p.wild);
        const installedDomesticEquiv = matchedEntries.reduce((s, p) => {
          const ps = WIKI_PLANT_MAP[p.plantId];
          if (!ps) return s;
          const r = computePlantEffectiveRates(ps, {
            count: p.count,
            wild: p.wild,
            flowerPot: p.flowerPot,
            critterBoost: p.critterBoost,
            farmerTouch: p.farmerTouch,
            mutation: p.mutation,
            spacedOutEnabled,
          });
          return s + p.count * r.harvestFrequencyMultiplier;
        }, 0);
        const requiredDomesticEquiv = diet.livePlant.domesticPerCritter * slot.effectiveScale;
        const avgFreqPerPlant =
          installedPlants > 0 ? installedDomesticEquiv / installedPlants : wildMode ? 0.25 : 1.0;
        const requiredPlants =
          avgFreqPerPlant > 0.0001
            ? Math.ceil(requiredDomesticEquiv / avgFreqPerPlant - 1e-6)
            : Math.ceil(
                (wildMode ? diet.livePlant.wildPerCritter : diet.livePlant.domesticPerCritter) *
                  slot.effectiveScale -
                  1e-6,
              );
        liveGrazingLoops.push({
          critterId: spec.id,
          critterName: cShort,
          critterCount: c.count,
          plantId: matchedEntries[0]?.plantId || canonicalId,
          plantName: diet.livePlant.plantName,
          requiredPlants,
          installedPlants,
          wildMode,
          satisfied: installedDomesticEquiv + 1e-6 >= requiredDomesticEquiv,
        });
      }
    }
  }

  const allRows: WorkbenchFlowRow[] = Array.from(flows.entries())
    .map(([materialId, v]) => {
      const internalUsed = Math.min(v.prod, v.cons);
      let loopKind: WorkbenchFlowRow['loopKind'];
      let loopNote: string | undefined;
      if (internalUsed > 0.001) {
        const pOuts = plantOutMats.get(materialId);
        const cIns = critterInMats.get(materialId);
        const cOuts = critterOutMats.get(materialId);
        const pIns = plantInMats.get(materialId);
        if (pOuts && cIns) {
          loopKind = 'eat_harvest';
          loopNote = `吃产出 · ${cIns.join('/')} ← ${pOuts.join('/')}`;
        } else if (cOuts && pIns) {
          loopKind = 'fertilize_plant';
          loopNote = `排泄供植 · ${pIns.join('/')} ← ${cOuts.join('/')}`;
        } else {
          loopKind = 'industrial';
        }
      }
      const stoch = stochasticRanges.get(materialId);
      const hasTemp = v.tempMassSum > 1e-6;
      const outputTempC = hasTemp ? Number((v.tempWeightedSum / v.tempMassSum).toFixed(1)) : undefined;
      const outputTempMinC =
        hasTemp && v.minTempC !== undefined ? Number(v.minTempC.toFixed(1)) : undefined;
      const outputTempMaxC =
        hasTemp && v.maxTempC !== undefined ? Number(v.maxTempC.toFixed(1)) : undefined;
      return {
        materialId,
        produced: v.prod,
        consumed: v.cons,
        net: v.prod - v.cons,
        internalUsed,
        loopKind,
        loopNote,
        ...(outputTempC !== undefined
          ? {
              outputTempC,
              outputTempMinC,
              outputTempMaxC,
            }
          : {}),
        ...(stoch?.hasStochastic
          ? {
              hasStochasticSource: true,
              minProduced: stoch.min,
              expectedProduced: stoch.expected,
              maxProduced: stoch.max,
            }
          : {}),
      };
    })
    .sort((a, b) => Math.abs(b.net) - Math.abs(a.net));

  const netInputs = allRows.filter((r) => r.net < -0.001).sort((a, b) => a.net - b.net);
  const netOutputs = allRows.filter((r) => r.net > 0.001).sort((a, b) => b.net - a.net);
  const internalFlows = allRows
    .filter((r) => r.internalUsed > 0.001)
    .sort((a, b) => b.internalUsed - a.internalUsed);

  const bom = Array.from(bomMap.entries())
    .map(([materialId, amountKg]) => ({ materialId, amountKg }))
    .sort((a, b) => b.amountKg - a.amountKg);

  const presetFlowStatuses: PresetFlowStatus[] = (mod.presetFlows || [])
    .filter((pf) => pf && pf.materialId)
    .map((pf) => {
      const target = Math.max(0, Number(pf.amountPerCycle) || 0);
      const row = flows.get(pf.materialId);
      const actual =
        pf.direction === 'input'
          ? Math.max(0, (row?.cons || 0) - (row?.prod || 0))
          : Math.max(0, (row?.prod || 0) - (row?.cons || 0));
      const remaining = target - actual;
      const tol = Math.max(0.05, target * 0.002);
      let status: PresetFlowStatus['status'] = 'met';
      if (target > 0) {
        if (remaining > tol) status = 'under';
        else if (remaining < -tol) status = 'over';
        else status = 'met';
      } else if (actual > 0.05) {
        status = 'over';
      }
      return {
        id: pf.id,
        direction: pf.direction,
        materialId: pf.materialId,
        targetPerCycle: target,
        actualPerCycle: actual,
        remainingPerCycle: remaining,
        status,
      };
    });

  // Aggregate Experiment 52B (SapTree) food mass (kg) & calorie (kcal) consumption
  const sapFoodMap = new Map<string, SapTreeFoodConsumptionRow>();
  for (const [instanceId, slots] of stage1.entryExpandedSlotsMap.entries()) {
    const detail = stage3.buildingDetails[instanceId];
    for (const slot of slots) {
      const foodSpec = slot.effRecipe.foodSpec;
      if (!foodSpec || slot.entry.count <= 0) continue;
      const slotDetail = detail?.slotDetails?.find((sd) => sd.slotIndex === slot.slotIndex);
      const effDutyPct = slotDetail?.effectiveDutyPct ?? detail?.effectiveDutyPct ?? slot.uptimePercent;
      const speedMult = getSupportMultiplier(slot.entry);
      const flowScale = slot.entry.count * (effDutyPct / 100) * speedMult;
      if (flowScale <= 1e-6) continue;
      const massKg = foodSpec.massKgPerCycle * flowScale;
      const kcal = foodSpec.kcalPerCycle * flowScale;
      const sapOut =
        (slot.effRecipe.outputs.find((o) => o.materialId === 'resin')?.amountPerCycle || 0) *
        flowScale;
      const inputMatId = slot.effRecipe.inputs[0]?.materialId || 'food_kcal';
      const existing = sapFoodMap.get(slot.buildingId);
      if (existing) {
        existing.massKgPerCycle += massKg;
        existing.kcalPerCycle += kcal;
        existing.sapKgPerCycle += sapOut;
      } else {
        sapFoodMap.set(slot.buildingId, {
          buildingId: slot.buildingId,
          foodName: foodSpec.foodName,
          materialId: inputMatId,
          iconKey: foodSpec.iconKey,
          kcalPerKg: foodSpec.kcalPerKg,
          massKgPerCycle: massKg,
          kcalPerCycle: kcal,
          sapKgPerCycle: sapOut,
          isRawMaterial: Boolean(foodSpec.isRawMaterial),
        });
      }
    }
  }
  const sapTreeFoodConsumptions = Array.from(sapFoodMap.values()).sort(
    (a, b) => b.kcalPerCycle - a.kcalPerCycle,
  );

  return {
    netInputs,
    netOutputs,
    internalFlows,
    liveGrazingLoops,
    allRows,
    sapTreeFoodConsumptions,
    presetFlowStatuses,
    bom,
    wireTier,
  };
}

export function assembleWorkbenchAnalysis(
  stage1: Stage1StaticResult,
  stage2: Stage2FlowResult,
  stage3: Stage3PowerResult,
  logistics: LogisticsSummary,
  coolingAnalysis: ModuleCoolingAnalysis,
  summary: Stage6PreThermalSummary,
): WorkbenchAnalysis {
  return {
    netInputs: summary.netInputs,
    netOutputs: summary.netOutputs,
    internalFlows: summary.internalFlows,
    liveGrazingLoops: summary.liveGrazingLoops,
    livePredationLoops: stage1.livePredationLoops,
    allRows: summary.allRows,
    sapTreeFoodConsumptions: summary.sapTreeFoodConsumptions,
    presetFlowStatuses: summary.presetFlowStatuses,
    powerProducedW: stage3.powerProducedW,
    powerProducedPeakW: stage3.powerProducedPeakW,
    powerConsumedW: stage3.powerConsumedW,
    powerConsumedMinW: stage3.powerConsumedMinW,
    powerConsumedPeakW: stage3.powerConsumedPeakW,
    netPowerW: stage3.powerProducedW - stage3.powerConsumedW,
    netHeatKdtu: stage3.netHeatKdtu,
    potentialTurbineW: stage1.potentialTurbineW,
    smartStorageCount: stage1.smartStorageCount,
    bom: summary.bom,
    requiredDlcs: Array.from(stage1.dlcs),
    buildingDetails: stage3.buildingDetails,
    wireTier: summary.wireTier,
    logistics,
    critterSummary: stage1.critterSummary,
    hasStochasticBuildings: stage1.hasStochasticBuildings,
    coolingAnalysis,
    solverDiagnostics: stage2.solverDiagnostics,
  };
}
