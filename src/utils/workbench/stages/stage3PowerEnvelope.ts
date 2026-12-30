import { ALL_MATERIAL_MAP } from '../../../data/activeCatalog';
import { CRITTER_MAP } from '../../../data/critters';
import type { AutoDutyBasis, BuildingEntry } from '../../../types/oni';
import {
  getSupportMultiplier,
  isStochasticBuilding,
  normalizeLegacyBuildingEntry,
  resolveBuildingEffectiveRecipe,
  resolveParallelMachineRatedPowerAndHeat,
} from '../../calculations';
import {
  type BuildingPowerDutyDetail,
  type BuildingSlotDutyDetail,
  clampBuildingDutyPct,
  isUnlimitedPhaseChangeRecipe,
  makeDutyRange,
  resolveEffectiveAutoDutyBasis,
  resolveEffectiveAutoDutyMaterialId,
} from '../types';
import type {
  MediumWorkloads,
  PipelineInput,
  Stage1StaticResult,
  Stage2FlowResult,
  Stage3PowerResult,
} from './pipelineContext';

/**
 * Helper to compute medium transport workloads and installed logistics capacities
 * required by both Stage 3 (logistics building duty) and Stage 4 (4-channel sizing).
 */
export function computeMediumWorkloads(
  input: PipelineInput,
  stage1: Stage1StaticResult,
): MediumWorkloads {
  const { mod, bldMap } = input;
  const { flows, hasSteamTurbine, totalCritters, totalPlants } = stage1;

  let gasFlowKgPerCycle = 0;
  let liquidFlowKgPerCycle = 0;
  let solidInputKgPerCycle = 0;
  let solidOutputKgPerCycle = 0;
  const gasItems: Array<{ materialId: string; amountPerCycle: number }> = [];
  const liquidItems: Array<{ materialId: string; amountPerCycle: number }> = [];
  const solidItems: Array<{ materialId: string; amountPerCycle: number }> = [];

  for (const [matId, v] of flows.entries()) {
    const mat = ALL_MATERIAL_MAP[matId];
    if (!mat) continue;
    if (mat.unitType && mat.unitType !== 'mass') continue;

    if (mat.state === 'gas') {
      if (matId === 'steam' && hasSteamTurbine) continue;
      const moveAmt = Math.max(v.prod, v.cons);
      if (moveAmt > 0.01) {
        gasFlowKgPerCycle += moveAmt;
        gasItems.push({ materialId: matId, amountPerCycle: moveAmt });
      }
    } else if (mat.state === 'liquid') {
      const moveAmt = Math.max(v.prod, v.cons);
      if (moveAmt > 0.01) {
        liquidFlowKgPerCycle += moveAmt;
        liquidItems.push({ materialId: matId, amountPerCycle: moveAmt });
      }
    } else if (mat.state === 'solid') {
      solidInputKgPerCycle += v.cons;
      solidOutputKgPerCycle += v.prod;
      const moveAmt = v.prod + v.cons;
      if (moveAmt > 0.01) {
        solidItems.push({ materialId: matId, amountPerCycle: moveAmt });
      }
    }
  }
  gasItems.sort((a, b) => b.amountPerCycle - a.amountPerCycle);
  liquidItems.sort((a, b) => b.amountPerCycle - a.amountPerCycle);
  solidItems.sort((a, b) => b.amountPerCycle - a.amountPerCycle);

  const solidTotalKgPerCycle = solidInputKgPerCycle + solidOutputKgPerCycle;

  let installedGasPumpCap = 0;
  let installedGasPumpCount = 0;
  let installedGasPumpPeakW = 0;
  let installedLiquidPumpCap = 0;
  let installedLiquidPumpCount = 0;
  let installedLiquidPumpPeakW = 0;
  let installedLoaderCap = 0;
  let installedLoaderCount = 0;
  let installedLoaderPeakW = 0;
  let installedSweeperCount = 0;
  let installedSweeperPeakW = 0;

  for (const entry of mod.buildings) {
    const r = bldMap[entry.buildingId];
    if (!r || !r.logisticsSpec || entry.count <= 0) continue;
    const spec = r.logisticsSpec;
    const cap = (spec.maxThroughputKgPerCycle || 0) * entry.count;
    const peakW = Math.max(0, r.powerW) * entry.count;
    if (spec.medium === 'gas' && spec.role === 'pump') {
      installedGasPumpCap += cap;
      installedGasPumpCount += entry.count;
      installedGasPumpPeakW += peakW;
    } else if (spec.medium === 'liquid' && spec.role === 'pump') {
      installedLiquidPumpCap += cap;
      installedLiquidPumpCount += entry.count;
      installedLiquidPumpPeakW += peakW;
    } else if (spec.medium === 'solid' && spec.role === 'loader') {
      installedLoaderCap += cap;
      installedLoaderCount += entry.count;
      installedLoaderPeakW += peakW;
    } else if (spec.medium === 'solid' && spec.role === 'sweeper') {
      installedSweeperCount += entry.count;
      installedSweeperPeakW += peakW;
    }
  }

  const estimatedSweeperTrips =
    (solidTotalKgPerCycle > 0 ? Math.max(1, solidTotalKgPerCycle / 180) : 0) +
    totalCritters * 1.8 +
    totalPlants * 0.4;
  const totalSweeperActiveSeconds = estimatedSweeperTrips * 2.8;

  return {
    gasFlowKgPerCycle,
    liquidFlowKgPerCycle,
    solidInputKgPerCycle,
    solidOutputKgPerCycle,
    solidTotalKgPerCycle,
    gasItems,
    liquidItems,
    solidItems,
    installedGasPumpCap,
    installedGasPumpCount,
    installedGasPumpPeakW,
    installedLiquidPumpCap,
    installedLiquidPumpCount,
    installedLiquidPumpPeakW,
    installedLoaderCap,
    installedLoaderCount,
    installedLoaderPeakW,
    installedSweeperCount,
    installedSweeperPeakW,
    estimatedSweeperTrips,
    totalSweeperActiveSeconds,
  };
}

/**
 * Stage 3: Compute per-building duty cycle, min/avg/peak power envelope,
 * per-slot breakdown, manual slot suggestion previews, and net heat.
 */
export function runStage3PowerEnvelope(
  input: PipelineInput,
  stage1: Stage1StaticResult,
  stage2: Stage2FlowResult,
  workloads: MediumWorkloads,
): Stage3PowerResult {
  const { mod, stochasticYieldMode, bldMap } = input;
  const {
    flows,
    presetInputByMat,
    presetOutputByMat,
    entryExpandedSlotsMap,
    manualMachineSlotEffPct,
    manualMachineSlotRawPct,
    geotunerPowerW,
    geyserDrillAvgPowerW,
    geyserDrillPeakPowerW,
    contributorPowerProducedW,
    contributorPowerProducedPeakW,
    contributorPowerConsumedW,
    contributorPowerConsumedMinW,
    contributorPowerConsumedPeakW,
  } = stage1;
  const {
    flowAutoDutyPct,
    flowAutoSuggestedPct,
    flowAutoLimitingMat,
    flowAutoResolvedBasis,
    flowAutoResolvedTargetMat,
    baseHeatKdtu,
  } = stage2;

  const getEffRecipe = (rawEntry: BuildingEntry) => {
    const norm = normalizeLegacyBuildingEntry(rawEntry);
    return resolveBuildingEffectiveRecipe(bldMap[norm.buildingId], norm, stochasticYieldMode);
  };

  let powerProducedW = contributorPowerProducedW;
  let powerProducedPeakW = contributorPowerProducedPeakW;
  let powerConsumedW = contributorPowerConsumedW;
  let powerConsumedMinW = contributorPowerConsumedMinW;
  let powerConsumedPeakW = contributorPowerConsumedPeakW;
  let logisticsHeatKdtu = 0;
  let closedTurbineHeatDeltaKdtu = 0;

  let equipPositiveHeatKdtu = 0;
  let directSteamHeatKdtu = 0;
  for (const m of stage1.geyserMetricsByInstanceId.values()) {
    if (m.spec.outputMaterialId !== 'steam' && m.extractableHeatKdtu > 0) {
      directSteamHeatKdtu += m.extractableHeatKdtu;
    }
  }

  const deferredThermalCooling: Array<{
    entry: BuildingEntry;
    r: NonNullable<ReturnType<typeof getEffRecipe>>;
  }> = [];
  const deferredClosedTurbines: Array<{
    entry: BuildingEntry;
    slots: NonNullable<ReturnType<typeof entryExpandedSlotsMap.get>>;
  }> = [];

  const buildingDetails: Record<string, BuildingPowerDutyDetail> = {};

  for (const entry of mod.buildings) {
    const r = getEffRecipe(entry);
    if (!r || entry.count <= 0) continue;

    const spec = r.logisticsSpec;

    // Logistics buildings remain single-slot
    if (spec) {
      if (spec.medium === 'thermal' && spec.role === 'cooling') {
        deferredThermalCooling.push({ entry, r });
        continue;
      }

      const isGenerator = r.powerW < 0;
      const peakW = Math.abs(r.powerW) * entry.count;
      let flowSuggestedDutyPct: number | null = null;
      let overloaded = false;

      if (spec.medium === 'gas' && spec.role === 'pump') {
        flowSuggestedDutyPct =
          workloads.installedGasPumpCap > 0
            ? (workloads.gasFlowKgPerCycle / workloads.installedGasPumpCap) * 100
            : 0;
        overloaded = flowSuggestedDutyPct > 100.5;
      } else if (spec.medium === 'gas' && (spec.role === 'filter' || spec.role === 'shutoff')) {
        const cap = (spec.maxThroughputKgPerCycle || 600) * entry.count;
        flowSuggestedDutyPct = cap > 0 ? (workloads.gasFlowKgPerCycle / cap) * 100 : 0;
        overloaded = flowSuggestedDutyPct > 100.5;
      } else if (spec.medium === 'liquid' && spec.role === 'pump') {
        flowSuggestedDutyPct =
          workloads.installedLiquidPumpCap > 0
            ? (workloads.liquidFlowKgPerCycle / workloads.installedLiquidPumpCap) * 100
            : 0;
        overloaded = flowSuggestedDutyPct > 100.5;
      } else if (spec.medium === 'liquid' && (spec.role === 'filter' || spec.role === 'shutoff')) {
        const cap = (spec.maxThroughputKgPerCycle || 6000) * entry.count;
        flowSuggestedDutyPct = cap > 0 ? (workloads.liquidFlowKgPerCycle / cap) * 100 : 0;
        overloaded = flowSuggestedDutyPct > 100.5;
      } else if (spec.medium === 'solid' && spec.role === 'loader') {
        flowSuggestedDutyPct =
          workloads.installedLoaderCap > 0
            ? (workloads.solidTotalKgPerCycle / workloads.installedLoaderCap) * 100
            : 0;
        overloaded = flowSuggestedDutyPct > 100.5;
      } else if (spec.medium === 'solid' && (spec.role === 'filter' || spec.role === 'shutoff')) {
        const cap = (spec.maxThroughputKgPerCycle || 12000) * entry.count;
        flowSuggestedDutyPct = cap > 0 ? (workloads.solidTotalKgPerCycle / cap) * 100 : 0;
        overloaded = flowSuggestedDutyPct > 100.5;
      } else if (spec.medium === 'solid' && spec.role === 'sweeper') {
        const rawPct =
          workloads.installedSweeperCount > 0
            ? ((workloads.totalSweeperActiveSeconds / 600) * 100) / workloads.installedSweeperCount
            : 0;
        flowSuggestedDutyPct =
          workloads.estimatedSweeperTrips > 0 ? Math.min(85, Math.max(4, rawPct)) : 0;
      }

      const autoDutyMode: 'logistics' | null =
        entry.autoDutyFromFlow && flowSuggestedDutyPct !== null ? 'logistics' : null;
      const autoDutyActive = autoDutyMode !== null;
      const effectiveDutyPct = autoDutyActive
        ? Math.min(100, Math.max(0, flowSuggestedDutyPct!))
        : Math.min(100, Math.max(0, entry.uptimePercent));
      const dutyRangePct = makeDutyRange(effectiveDutyPct, r.powerW === 0);
      const avgW = peakW * (effectiveDutyPct / 100);
      const minW = 0;
      const effectiveHeatKdtu = r.heatKdtu * entry.count * (effectiveDutyPct / 100);

      if (isGenerator) {
        powerProducedW += avgW;
        powerProducedPeakW += peakW;
      } else {
        powerConsumedW += avgW;
        powerConsumedMinW += minW;
        powerConsumedPeakW += peakW;
      }
      logisticsHeatKdtu += effectiveHeatKdtu;
      if (effectiveHeatKdtu > 0 && spec.role !== 'heating') {
        equipPositiveHeatKdtu += effectiveHeatKdtu;
      }

      buildingDetails[entry.instanceId] = {
        instanceId: entry.instanceId,
        buildingId: entry.buildingId,
        isLogistics: true,
        isUnlimitedPhaseChange: false,
        autoDutyActive,
        autoDutyMode,
        autoDutyBasis: null,
        autoDutyTargetMaterialId: null,
        limitingMaterialId: null,
        effectiveDutyPct,
        rawTotalDemandPct: flowSuggestedDutyPct ?? effectiveDutyPct,
        overloadScale:
          overloaded && flowSuggestedDutyPct && flowSuggestedDutyPct > 100
            ? 100 / flowSuggestedDutyPct
            : 1,
        recommendedCount:
          overloaded && flowSuggestedDutyPct
            ? Math.max(entry.count + 1, Math.ceil((entry.count * flowSuggestedDutyPct) / 100 - 1e-6))
            : entry.count,
        flowSuggestedDutyPct,
        dutyRangePct,
        overloaded,
        minPowerW: minW,
        avgPowerW: avgW,
        peakPowerW: peakW,
        effectiveHeatKdtu,
        isGenerator,
        isStochastic: false,
      };
      continue;
    }

    // Non-logistics physical machine (1 or more concurrent recipe slots)
    const slots = entryExpandedSlotsMap.get(entry.instanceId) || [];
    if (slots.length === 0) continue;

    if (slots.length === 1 && slots[0].buildingId === 'steam_turbine_closed_loop') {
      deferredClosedTurbines.push({ entry, slots });
      continue;
    }

    const mult = getSupportMultiplier(entry);
    const allUnlimited = slots.every((s) => isUnlimitedPhaseChangeRecipe(s.effRecipe));
    const isParallelMultiStage = slots.length > 0 && slots.every((s) => s.isParallelStage);
    const slotDetails: BuildingSlotDutyDetail[] = [];

    let rawTotalDemandPct = 0;
    let totalEffectiveDutyPct = 0;
    let totalConsAvgW = 0;
    let totalProdAvgW = 0;
    let maxConsPeakW = 0;
    let maxProdPeakW = 0;
    let totalEffectiveHeatKdtu = 0;
    let primaryByproductConflictHint: string | undefined;

    for (const s of slots) {
      const sr = s.effRecipe;
      const sExpR = s.expRecipe;
      const slotIsGen = sr.powerW < 0;
      const slotPeakW = Math.abs(sr.powerW) * entry.count;

      let slotAutoBasis: AutoDutyBasis | null = resolveEffectiveAutoDutyBasis(s, sr);
      let slotAutoTargetMat: string | null = resolveEffectiveAutoDutyMaterialId(
        s,
        slotAutoBasis,
        sr,
      );
      let slotAutoMode: 'supply' | 'demand' | null = null;
      let slotFlowSuggested: number | null = null;
      let slotDemandSuggested: number | null = null;
      let slotDemandLimiting: string | null = null;
      let slotLimiting: string | null = null;
      let slotRawDemandPct = clampBuildingDutyPct(s.uptimePercent, sr);
      let slotEffDutyPct = slotRawDemandPct;

      if (flowAutoDutyPct.has(s.key)) {
        slotEffDutyPct = flowAutoDutyPct.get(s.key) ?? 0;
        slotRawDemandPct = flowAutoSuggestedPct.get(s.key) ?? slotEffDutyPct;
        const resolvedB = flowAutoResolvedBasis.get(s.key) ?? null;
        if (s.autoDutyFromFlow && resolvedB) {
          slotAutoMode = resolvedB;
          slotAutoBasis = resolvedB;
          slotAutoTargetMat = flowAutoResolvedTargetMat.get(s.key) ?? null;
          slotFlowSuggested = slotRawDemandPct;
          slotLimiting = flowAutoLimitingMat.get(s.key) ?? null;
          if (resolvedB === 'demand') {
            slotDemandSuggested = slotFlowSuggested;
            slotDemandLimiting = slotLimiting;
          }
        }
      } else if (manualMachineSlotEffPct.has(s.key)) {
        slotEffDutyPct = manualMachineSlotEffPct.get(s.key) ?? slotRawDemandPct;
        slotRawDemandPct = manualMachineSlotRawPct.get(s.key) ?? slotRawDemandPct;
      }

      // Read-only suggestion preview for manual slots
      if (!slotAutoMode && (sr.inputs.length > 0 || sr.outputs.length > 0)) {
        const curFlowScale = entry.count * (slotEffDutyPct / 100) * mult;
        let minRatioPct: number | null = null;
        let limInMat: string | null = null;
        if (sr.inputs.length > 0) {
          const targetIn = slotAutoBasis === 'supply' ? slotAutoTargetMat : null;
          const candIns = targetIn ? sr.inputs.filter((inp) => inp.materialId === targetIn) : sr.inputs;
          for (const inp of candIns) {
            const fullDemand = inp.amountPerCycle * entry.count * mult;
            if (fullDemand <= 0) continue;
            const selfOut = sr.outputs
              .filter((o) => o.materialId === inp.materialId)
              .reduce((acc, o) => acc + o.amountPerCycle * curFlowScale, 0);
            const totalProd = Math.max(
              0,
              (flows.get(inp.materialId)?.prod || 0) +
                (presetInputByMat.get(inp.materialId) || 0) -
                selfOut,
            );
            if (!targetIn && totalProd <= 1e-6) continue;
            const selfCons = inp.amountPerCycle * curFlowScale;
            const otherCons = Math.max(0, (flows.get(inp.materialId)?.cons || 0) - selfCons);
            const availForMe = Math.max(0, totalProd - otherCons);
            const ratioPct = (availForMe / fullDemand) * 100;
            if (minRatioPct === null || ratioPct < minRatioPct) {
              minRatioPct = ratioPct;
              limInMat = inp.materialId;
            }
          }
        }

        let maxDemPct: number | null = null;
        let limOutMat: string | null = null;
        if (sExpR.outputs.length > 0) {
          const targetOut = slotAutoBasis === 'demand' ? slotAutoTargetMat : null;
          const candOuts = targetOut
            ? sExpR.outputs.filter((out) => out.materialId === targetOut)
            : sExpR.outputs;
          for (const out of candOuts) {
            const fullSupply = out.amountPerCycle * entry.count * mult;
            if (fullSupply <= 0) continue;
            const selfIn = sr.inputs
              .filter((i) => i.materialId === out.materialId)
              .reduce((acc, i) => acc + i.amountPerCycle * curFlowScale, 0);
            const totalCons = Math.max(
              0,
              (flows.get(out.materialId)?.cons || 0) +
                (presetOutputByMat.get(out.materialId) || 0) -
                selfIn,
            );
            if (!targetOut && totalCons <= 1e-6) continue;
            const selfProd = out.amountPerCycle * curFlowScale;
            const otherProd = Math.max(0, (flows.get(out.materialId)?.prod || 0) - selfProd);
            const needForMe = Math.max(0, totalCons - otherProd);
            const ratioPct = (needForMe / fullSupply) * 100;
            if (maxDemPct === null || ratioPct > maxDemPct) {
              maxDemPct = ratioPct;
              limOutMat = out.materialId;
            }
          }
        }

        if (maxDemPct !== null) {
          slotDemandSuggested = maxDemPct;
          slotDemandLimiting = limOutMat;
        }
        if (slotAutoBasis === 'demand' && maxDemPct !== null) {
          slotFlowSuggested = maxDemPct;
          slotLimiting = limOutMat;
        } else if (minRatioPct !== null) {
          slotFlowSuggested = minRatioPct;
          slotLimiting = limInMat;
        } else if (maxDemPct !== null) {
          slotFlowSuggested = maxDemPct;
          slotLimiting = limOutMat;
          slotAutoBasis = 'demand';
        }
      }

      if (
        s.slotIndex === 0 &&
        slotAutoMode !== 'demand' &&
        (slotFlowSuggested === null || slotFlowSuggested <= 0.01) &&
        mod.critters.length > 0
      ) {
        for (const inp of sr.inputs) {
          const conflictingCritter = mod.critters.find(
            (c) =>
              c.count > 0 &&
              c.processingOptions &&
              c.processingOptions[inp.materialId] &&
              c.processingOptions[inp.materialId] !== 'raw',
          );
          if (conflictingCritter) {
            const cName = CRITTER_MAP[conflictingCritter.critterId]?.name || conflictingCritter.critterId;
            const mName = ALL_MATERIAL_MAP[inp.materialId]?.name || inp.materialId;
            primaryByproductConflictHint = `${cName}已开启内置「${mName}」副产物加工，请将其切回「原样」以交由本建筑核算使用率`;
            break;
          }
        }
      }

      const slotAvgW = slotPeakW * (slotEffDutyPct / 100);
      const slotEquipHeatKdtu = sr.heatKdtu * entry.count * (slotEffDutyPct / 100);
      const slotCoolantHeatKdtu =
        (sr.coolantHeatKdtu || 0) * entry.count * (slotEffDutyPct / 100) * mult;
      const slotHeatKdtu = slotEquipHeatKdtu + slotCoolantHeatKdtu;

      if (!isParallelMultiStage) {
        if (slotEquipHeatKdtu > 0) equipPositiveHeatKdtu += slotEquipHeatKdtu;
        if (slotCoolantHeatKdtu > 0) directSteamHeatKdtu += slotCoolantHeatKdtu;

        rawTotalDemandPct += slotRawDemandPct;
        totalEffectiveDutyPct += slotEffDutyPct;
        totalEffectiveHeatKdtu += slotHeatKdtu;
        if (slotIsGen) {
          totalProdAvgW += slotAvgW;
          maxProdPeakW = Math.max(maxProdPeakW, slotPeakW);
        } else {
          totalConsAvgW += slotAvgW;
          maxConsPeakW = Math.max(maxConsPeakW, slotPeakW);
        }
      }

      slotDetails.push({
        slotId: s.slotId,
        slotIndex: s.slotIndex,
        buildingId: s.buildingId,
        stageId: s.stageId,
        isParallelStage: s.isParallelStage,
        autoDutyActive: slotAutoMode !== null,
        autoDutyMode: slotAutoMode,
        autoDutyBasis: slotAutoBasis,
        autoDutyTargetMaterialId: slotAutoTargetMat,
        limitingMaterialId: slotLimiting,
        rawDemandPct: slotRawDemandPct,
        effectiveDutyPct: slotEffDutyPct,
        flowSuggestedDutyPct: slotFlowSuggested,
        demandSuggestedDutyPct: slotDemandSuggested,
        demandLimitingMaterialId: slotDemandLimiting,
        avgPowerW: slotAvgW,
        effectiveHeatKdtu: slotHeatKdtu,
        isGenerator: slotIsGen,
        isStochastic: isStochasticBuilding(bldMap[s.buildingId]),
      });
    }

    if (isParallelMultiStage) {
      rawTotalDemandPct = slotDetails.reduce((m, sd) => Math.max(m, sd.rawDemandPct), 0);
      totalEffectiveDutyPct = slotDetails.reduce((m, sd) => Math.max(m, sd.effectiveDutyPct), 0);
      const baseRec = bldMap[normalizeLegacyBuildingEntry(entry).buildingId];
      const activeStageIds = new Set(slots.map((sl) => sl.stageId));
      const activeStages = (baseRec?.stages || []).filter((st) => activeStageIds.has(st.id));
      const { ratedPowerW, ratedHeatKdtu } = resolveParallelMachineRatedPowerAndHeat(baseRec, activeStages);
      const machinePeakW = Math.abs(ratedPowerW) * entry.count;
      const machineAvgW = machinePeakW * (totalEffectiveDutyPct / 100);
      const machineHeat = ratedHeatKdtu * entry.count * (totalEffectiveDutyPct / 100);
      totalEffectiveHeatKdtu = machineHeat;
      if (machineHeat > 0) equipPositiveHeatKdtu += machineHeat;
      if (ratedPowerW < 0) {
        totalProdAvgW = machineAvgW;
        maxProdPeakW = machinePeakW;
      } else if (ratedPowerW > 0) {
        totalConsAvgW = machineAvgW;
        maxConsPeakW = machinePeakW;
      }
    }

    const primarySlot = slotDetails[0];
    const overloaded = !allUnlimited && rawTotalDemandPct > 100.5;
    const overloadScale = !allUnlimited && rawTotalDemandPct > 100 ? 100 / rawTotalDemandPct : 1;
    const recommendedCount = overloaded
      ? Math.max(entry.count + 1, Math.ceil((entry.count * rawTotalDemandPct) / 100 - 1e-6))
      : entry.count;

    const isGenerator = maxProdPeakW > 0 && maxConsPeakW === 0;
    const peakW = isGenerator ? maxProdPeakW : Math.max(maxConsPeakW, maxProdPeakW);
    const avgW = isGenerator ? totalProdAvgW : totalConsAvgW;
    const minW = !isGenerator && totalEffectiveDutyPct >= 95 ? maxConsPeakW : 0;

    if (totalProdAvgW > 0 || maxProdPeakW > 0) {
      powerProducedW += totalProdAvgW;
      powerProducedPeakW += maxProdPeakW;
    }
    if (totalConsAvgW > 0 || maxConsPeakW > 0) {
      powerConsumedW += totalConsAvgW;
      powerConsumedMinW += minW;
      powerConsumedPeakW += maxConsPeakW;
    }

    const dutyRangePct: [number, number] =
      totalEffectiveDutyPct >= 95
        ? [Math.round(totalEffectiveDutyPct), Math.round(totalEffectiveDutyPct)]
        : makeDutyRange(totalEffectiveDutyPct, peakW === 0);

    const anyAutoActive = slotDetails.some((sd) => sd.autoDutyActive);

    buildingDetails[entry.instanceId] = {
      instanceId: entry.instanceId,
      buildingId: entry.buildingId,
      isLogistics: false,
      isUnlimitedPhaseChange: allUnlimited,
      isParallelMultiStage,
      autoDutyActive: anyAutoActive,
      autoDutyMode: primarySlot.autoDutyMode,
      autoDutyBasis: primarySlot.autoDutyBasis,
      autoDutyTargetMaterialId: primarySlot.autoDutyTargetMaterialId,
      limitingMaterialId: primarySlot.limitingMaterialId,
      byproductConflictHint: primaryByproductConflictHint,
      effectiveDutyPct: totalEffectiveDutyPct,
      rawTotalDemandPct,
      overloadScale,
      recommendedCount,
      slotDetails,
      flowSuggestedDutyPct:
        slots.length > 1 ? rawTotalDemandPct : primarySlot.flowSuggestedDutyPct,
      demandSuggestedDutyPct: primarySlot.demandSuggestedDutyPct,
      demandLimitingMaterialId: primarySlot.demandLimitingMaterialId,
      dutyRangePct,
      overloaded,
      minPowerW: minW,
      avgPowerW: avgW,
      peakPowerW: peakW,
      effectiveHeatKdtu: totalEffectiveHeatKdtu,
      isGenerator,
      isStochastic: slotDetails.some((sd) => sd.isStochastic),
    };
  }

  // Pass B: Thermal cooling logistics (Thermo Aquatuner / Thermo Regulator)
  // Uses strictly positive heat loads (never poisoned by negative Steam Turbine deletion)
  const hasClosedLoopTurbines = deferredClosedTurbines.length > 0;
  let totalCoolingCapKdtu = 0;
  for (const { entry, r } of deferredThermalCooling) {
    const heatCapPerUnit = r.id === 'thermo_aquatuner' ? 585.06 : 33.6;
    totalCoolingCapKdtu += heatCapPerUnit * entry.count;
  }
  const aquatunerLoadKdtu = hasClosedLoopTurbines
    ? (equipPositiveHeatKdtu + 0.1 * directSteamHeatKdtu) / 0.9
    : equipPositiveHeatKdtu + directSteamHeatKdtu;

  let aquatunerRejectedHeatKdtu = 0;
  for (const { entry, r } of deferredThermalCooling) {
    const isGenerator = r.powerW < 0;
    const peakW = Math.abs(r.powerW) * entry.count;
    const heatCapPerUnit = r.id === 'thermo_aquatuner' ? 585.06 : 33.6;
    const flowSuggestedDutyPct =
      totalCoolingCapKdtu > 0 && aquatunerLoadKdtu > 0.001
        ? (aquatunerLoadKdtu / totalCoolingCapKdtu) * 100
        : 0;
    const overloaded = flowSuggestedDutyPct > 100.5;
    const autoDutyMode: 'logistics' | null = entry.autoDutyFromFlow ? 'logistics' : null;
    const autoDutyActive = autoDutyMode !== null;
    const effectiveDutyPct = autoDutyActive
      ? Math.min(100, Math.max(0, flowSuggestedDutyPct))
      : Math.min(100, Math.max(0, entry.uptimePercent));
    const dutyRangePct = makeDutyRange(effectiveDutyPct, r.powerW === 0);
    const avgW = peakW * (effectiveDutyPct / 100);
    const minW = 0;
    const effectiveHeatKdtu = r.heatKdtu * entry.count * (effectiveDutyPct / 100);

    aquatunerRejectedHeatKdtu += heatCapPerUnit * entry.count * (effectiveDutyPct / 100);

    if (isGenerator) {
      powerProducedW += avgW;
      powerProducedPeakW += peakW;
    } else {
      powerConsumedW += avgW;
      powerConsumedMinW += minW;
      powerConsumedPeakW += peakW;
    }
    logisticsHeatKdtu += effectiveHeatKdtu;

    buildingDetails[entry.instanceId] = {
      instanceId: entry.instanceId,
      buildingId: entry.buildingId,
      isLogistics: true,
      isUnlimitedPhaseChange: false,
      autoDutyActive,
      autoDutyMode,
      autoDutyBasis: null,
      autoDutyTargetMaterialId: null,
      limitingMaterialId: null,
      effectiveDutyPct,
      rawTotalDemandPct: flowSuggestedDutyPct,
      overloadScale: overloaded && flowSuggestedDutyPct > 100 ? 100 / flowSuggestedDutyPct : 1,
      recommendedCount: overloaded
        ? Math.max(entry.count + 1, Math.ceil((entry.count * flowSuggestedDutyPct) / 100 - 1e-6))
        : entry.count,
      flowSuggestedDutyPct,
      dutyRangePct,
      overloaded,
      minPowerW: minW,
      avgPowerW: avgW,
      peakPowerW: peakW,
      effectiveHeatKdtu,
      isGenerator,
      isStochastic: false,
    };
  }

  // Pass C: Closed-loop Steam Turbines coupled to real steam-chamber heat input
  // (direct refinery coolant + volcano/geyser heat + Aquatuner rejected heat)
  const totalClosedTurbineCount = deferredClosedTurbines.reduce((sum, x) => sum + x.entry.count, 0);
  const steamChamberHeatKdtu = directSteamHeatKdtu + aquatunerRejectedHeatKdtu;

  for (const { entry, slots } of deferredClosedTurbines) {
    const s = slots[0];
    const sr = s.effRecipe;
    const slotPeakW = Math.abs(sr.powerW) * entry.count;
    const flowSuggestedDutyPct =
      totalClosedTurbineCount > 0 && steamChamberHeatKdtu > 0.001
        ? (steamChamberHeatKdtu / (877.59 * totalClosedTurbineCount)) * 100
        : 0;
    const autoDutyActive = Boolean(entry.autoDutyFromFlow);
    const manualStage1DutyPct =
      manualMachineSlotEffPct.get(s.key) ?? clampBuildingDutyPct(s.uptimePercent, sr);
    const rawTotalDemandPct = autoDutyActive ? flowSuggestedDutyPct : manualStage1DutyPct;
    const effectiveDutyPct = autoDutyActive
      ? Math.min(100, Math.max(0, flowSuggestedDutyPct))
      : manualStage1DutyPct;
    const overloaded = rawTotalDemandPct > 100.5;
    const avgW = slotPeakW * (effectiveDutyPct / 100);
    const actualHeatKdtu = sr.heatKdtu * entry.count * (effectiveDutyPct / 100);
    const stage1HeatKdtu = sr.heatKdtu * entry.count * (manualStage1DutyPct / 100);
    if (autoDutyActive) {
      closedTurbineHeatDeltaKdtu += actualHeatKdtu - stage1HeatKdtu;
    }

    powerProducedW += avgW;
    powerProducedPeakW += slotPeakW;

    const slotDetails: BuildingSlotDutyDetail[] = [
      {
        slotId: s.slotId,
        slotIndex: s.slotIndex,
        buildingId: s.buildingId,
        autoDutyActive,
        autoDutyMode: null,
        autoDutyBasis: null,
        autoDutyTargetMaterialId: null,
        limitingMaterialId: null,
        rawDemandPct: rawTotalDemandPct,
        effectiveDutyPct,
        flowSuggestedDutyPct,
        demandSuggestedDutyPct: null,
        demandLimitingMaterialId: null,
        avgPowerW: avgW,
        effectiveHeatKdtu: actualHeatKdtu,
        isGenerator: true,
        isStochastic: false,
      },
    ];

    const dutyRangePct: [number, number] =
      effectiveDutyPct >= 95
        ? [Math.round(effectiveDutyPct), Math.round(effectiveDutyPct)]
        : makeDutyRange(effectiveDutyPct, slotPeakW === 0);

    buildingDetails[entry.instanceId] = {
      instanceId: entry.instanceId,
      buildingId: entry.buildingId,
      isLogistics: false,
      isUnlimitedPhaseChange: false,
      autoDutyActive,
      autoDutyMode: autoDutyActive ? 'logistics' : null,
      autoDutyBasis: null,
      autoDutyTargetMaterialId: null,
      limitingMaterialId: null,
      effectiveDutyPct,
      rawTotalDemandPct,
      overloadScale: overloaded && rawTotalDemandPct > 100 ? 100 / rawTotalDemandPct : 1,
      recommendedCount: overloaded
        ? Math.max(entry.count + 1, Math.ceil((entry.count * rawTotalDemandPct) / 100 - 1e-6))
        : entry.count,
      slotDetails,
      flowSuggestedDutyPct,
      demandSuggestedDutyPct: null,
      demandLimitingMaterialId: null,
      dutyRangePct,
      overloaded,
      minPowerW: 0,
      avgPowerW: avgW,
      peakPowerW: slotPeakW,
      effectiveHeatKdtu: actualHeatKdtu,
      isGenerator: true,
      isStochastic: false,
    };
  }

  if (geotunerPowerW > 0) {
    powerConsumedW += geotunerPowerW;
    powerConsumedMinW += geotunerPowerW;
    powerConsumedPeakW += geotunerPowerW;
  }
  if (geyserDrillAvgPowerW > 0) {
    powerConsumedW += geyserDrillAvgPowerW;
    powerConsumedPeakW += geyserDrillPeakPowerW;
  }

  return {
    buildingDetails,
    powerProducedW,
    powerProducedPeakW,
    powerConsumedW,
    powerConsumedMinW,
    powerConsumedPeakW,
    netHeatKdtu: baseHeatKdtu + logisticsHeatKdtu + closedTurbineHeatDeltaKdtu,
  };
}
