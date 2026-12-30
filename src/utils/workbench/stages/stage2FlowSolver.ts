import { ALL_MATERIAL_MAP } from '../../../data/activeCatalog';
import type { AutoDutyBasis } from '../../../types/oni';
import {
  getSupportMultiplier,
  isStochasticFlow,
  normalizeLegacyBuildingEntry,
  resolveParallelMachineRatedPowerAndHeat,
  resolveStochasticFlowAmount,
} from '../../calculations';
import {
  type SolverDiagnostics,
  clampBuildingDutyPct,
  isUnlimitedPhaseChangeRecipe,
} from '../types';
import {
  type SolverSlotItem,
  type Stage1StaticResult,
  type Stage2FlowResult,
  addFlowCons,
  addFlowProd,
} from './pipelineContext';

export const MAX_FLOW_SOLVER_ITERATIONS = 30;
const CONVERGENCE_EPS = 1e-4;

/**
 * Stage 2: Bidirectional supply/demand auto-duty slot solver with
 * adaptive under-relaxation damping, 2-cycle oscillation detection,
 * and per-machine joint <= 100% overload capping.
 */
export function runStage2FlowSolver(stage1: Stage1StaticResult): Stage2FlowResult {
  const {
    flows,
    stochasticRanges,
    staticProd,
    staticCons,
    presetInputByMat,
    presetOutputByMat,
    entryByInstanceId,
    solverSlots,
  } = stage1;

  let baseHeatKdtu = stage1.baseHeatKdtu;
  let solidHandlingBuildings = stage1.solidHandlingBuildings;

  const flowAutoDutyPct = new Map<string, number>();
  const flowAutoSuggestedPct = new Map<string, number>();
  const flowAutoLimitingMat = new Map<string, string | null>();
  const flowAutoResolvedBasis = new Map<string, AutoDutyBasis | null>();
  const flowAutoResolvedTargetMat = new Map<string, string | null>();

  let iterations = 0;
  let converged = true;
  let damped = false;
  let maxResidualPct = 0;
  const oscillatingSlotKeySet = new Set<string>();

  if (solverSlots.length > 0) {
    for (const item of solverSlots) {
      const key = item.slot.key;
      const initPct = item.isAuto
        ? 0
        : clampBuildingDutyPct(item.slot.uptimePercent, item.slot.effRecipe);
      flowAutoDutyPct.set(key, initPct);
      flowAutoSuggestedPct.set(key, initPct);
      flowAutoLimitingMat.set(key, null);
      flowAutoResolvedBasis.set(key, item.basis);
      flowAutoResolvedTargetMat.set(key, item.targetMaterialId);
    }

    // Group solver slots by physical machine instanceId for joint <= 100% capping
    const slotsByMachine = new Map<string, SolverSlotItem[]>();
    for (const item of solverSlots) {
      const id = item.slot.entry.instanceId;
      const arr = slotsByMachine.get(id) || [];
      arr.push(item);
      slotsByMachine.set(id, arr);
    }

    const totalSupplyAutoFullDemandByMat = new Map<string, number>();
    const totalDemandAutoFullSupplyByMat = new Map<string, number>();

    for (const { slot, isAuto, basis, targetMaterialId } of solverSlots) {
      if (!isAuto || !basis) continue;
      const r = basis === 'demand' ? slot.expRecipe : slot.effRecipe;
      const mult = getSupportMultiplier(slot.entry);
      if (basis === 'supply') {
        for (const inp of r.inputs) {
          if (targetMaterialId && inp.materialId !== targetMaterialId) continue;
          const fullDemand = inp.amountPerCycle * slot.entry.count * mult;
          if (fullDemand > 0) {
            totalSupplyAutoFullDemandByMat.set(
              inp.materialId,
              (totalSupplyAutoFullDemandByMat.get(inp.materialId) || 0) + fullDemand,
            );
          }
        }
      } else {
        for (const out of r.outputs) {
          if (targetMaterialId && out.materialId !== targetMaterialId) continue;
          const fullSupply = out.amountPerCycle * slot.entry.count * mult;
          if (fullSupply > 0) {
            totalDemandAutoFullSupplyByMat.set(
              out.materialId,
              (totalDemandAutoFullSupplyByMat.get(out.materialId) || 0) + fullSupply,
            );
          }
        }
      }
    }

    const solverStaticProd = new Map<string, number>(staticProd);
    for (const [mId, amt] of presetInputByMat.entries()) {
      solverStaticProd.set(mId, (solverStaticProd.get(mId) || 0) + amt);
    }
    const solverStaticCons = new Map<string, number>(staticCons);
    for (const [mId, amt] of presetOutputByMat.entries()) {
      solverStaticCons.set(mId, (solverStaticCons.get(mId) || 0) + amt);
    }

    let dampingAlpha = 1.0;
    let prevMaxDelta = Number.POSITIVE_INFINITY;
    const prevDeltaBySlot = new Map<string, number>();
    converged = false;

    for (let iter = 0; iter < MAX_FLOW_SOLVER_ITERATIONS; iter++) {
      iterations = iter + 1;
      const currentProdByMat = new Map<string, number>(solverStaticProd);
      const currentConsByMat = new Map<string, number>(solverStaticCons);
      const participatingSupplyConsByMat = new Map<string, number>();
      const participatingDemandProdByMat = new Map<string, number>();
      const selfProdBySlot = new Map<string, Map<string, number>>();
      const selfConsBySlot = new Map<string, Map<string, number>>();

      for (const { slot, isAuto, basis, targetMaterialId } of solverSlots) {
        const r = basis === 'demand' ? slot.expRecipe : slot.effRecipe;
        const dutyFrac = (flowAutoDutyPct.get(slot.key) || 0) / 100;
        const flowScale = slot.entry.count * dutyFrac * getSupportMultiplier(slot.entry);

        const selfP = new Map<string, number>();
        for (const out of r.outputs) {
          const amt = out.amountPerCycle * flowScale;
          if (amt > 0) {
            currentProdByMat.set(out.materialId, (currentProdByMat.get(out.materialId) || 0) + amt);
            selfP.set(out.materialId, (selfP.get(out.materialId) || 0) + amt);
            if (isAuto && basis === 'demand' && (!targetMaterialId || targetMaterialId === out.materialId)) {
              participatingDemandProdByMat.set(
                out.materialId,
                (participatingDemandProdByMat.get(out.materialId) || 0) + amt,
              );
            }
          }
        }
        selfProdBySlot.set(slot.key, selfP);

        const selfC = new Map<string, number>();
        for (const inp of r.inputs) {
          const amt = inp.amountPerCycle * flowScale;
          if (amt > 0) {
            currentConsByMat.set(inp.materialId, (currentConsByMat.get(inp.materialId) || 0) + amt);
            selfC.set(inp.materialId, (selfC.get(inp.materialId) || 0) + amt);
            if (isAuto && basis === 'supply' && (!targetMaterialId || targetMaterialId === inp.materialId)) {
              participatingSupplyConsByMat.set(
                inp.materialId,
                (participatingSupplyConsByMat.get(inp.materialId) || 0) + amt,
              );
            }
          }
        }
        selfConsBySlot.set(slot.key, selfC);
      }

      // Compute uncapped desired duty per slot
      const nextRawByKey = new Map<string, number>();
      for (const { slot, isAuto, basis, targetMaterialId } of solverSlots) {
        if (!isAuto || !basis) {
          const fixedRaw = clampBuildingDutyPct(slot.uptimePercent, slot.effRecipe);
          nextRawByKey.set(slot.key, fixedRaw);
          flowAutoSuggestedPct.set(slot.key, fixedRaw);
          flowAutoLimitingMat.set(slot.key, null);
          continue;
        }

        const r = basis === 'demand' ? slot.expRecipe : slot.effRecipe;
        const mult = getSupportMultiplier(slot.entry);
        const selfP = selfProdBySlot.get(slot.key);
        const selfC = selfConsBySlot.get(slot.key);

        let chosenRatioPct: number | null = null;
        let limitingMat: string | null = targetMaterialId;

        if (basis === 'supply') {
          const candidateInputs = targetMaterialId
            ? r.inputs.filter((inp) => inp.materialId === targetMaterialId)
            : r.inputs;

          for (const inp of candidateInputs) {
            const fullDemand = inp.amountPerCycle * slot.entry.count * mult;
            if (fullDemand <= 0) continue;
            const selfOut = selfP?.get(inp.materialId) || 0;
            const otherProd = Math.max(0, (currentProdByMat.get(inp.materialId) || 0) - selfOut);
            if (!targetMaterialId && otherProd <= 1e-6) continue;

            const nonCompeteCons = Math.max(
              0,
              (currentConsByMat.get(inp.materialId) || 0) -
                (participatingSupplyConsByMat.get(inp.materialId) || 0),
            );
            const netAvailable = Math.max(0, otherProd - nonCompeteCons);
            const totalAutoDemand = totalSupplyAutoFullDemandByMat.get(inp.materialId) || fullDemand;
            const ratioPct = totalAutoDemand > 0 ? (netAvailable / totalAutoDemand) * 100 : 0;

            if (chosenRatioPct === null || ratioPct < chosenRatioPct) {
              chosenRatioPct = ratioPct;
              limitingMat = inp.materialId;
            }
          }
        } else {
          const candidateOutputs = targetMaterialId
            ? r.outputs.filter((out) => out.materialId === targetMaterialId)
            : r.outputs;

          for (const out of candidateOutputs) {
            const fullSupply = out.amountPerCycle * slot.entry.count * mult;
            if (fullSupply <= 0) continue;
            const selfIn = selfC?.get(out.materialId) || 0;
            const otherCons = Math.max(0, (currentConsByMat.get(out.materialId) || 0) - selfIn);
            if (!targetMaterialId && otherCons <= 1e-6) continue;

            const nonCompeteProd = Math.max(
              0,
              (currentProdByMat.get(out.materialId) || 0) -
                (participatingDemandProdByMat.get(out.materialId) || 0),
            );
            const netNeeded = Math.max(0, otherCons - nonCompeteProd);
            const totalAutoSupply = totalDemandAutoFullSupplyByMat.get(out.materialId) || fullSupply;
            const ratioPct = totalAutoSupply > 0 ? (netNeeded / totalAutoSupply) * 100 : 0;

            if (chosenRatioPct === null || ratioPct > chosenRatioPct) {
              chosenRatioPct = ratioPct;
              limitingMat = out.materialId;
            }
          }
        }

        const suggested = chosenRatioPct !== null ? Math.max(0, chosenRatioPct) : 0;
        nextRawByKey.set(slot.key, suggested);
        flowAutoSuggestedPct.set(slot.key, suggested);
        flowAutoLimitingMat.set(slot.key, limitingMat);
      }

      // Compute capped target per machine and detect 2-cycle sign-flip oscillations
      const cappedTargetByKey = new Map<string, number>();
      let rawMaxDelta = 0;
      let signFlipDetected = false;

      for (const machineItems of slotsByMachine.values()) {
        const allUnlimited = machineItems.every((item) =>
          isUnlimitedPhaseChangeRecipe(item.slot.effRecipe),
        );
        const isParallel = machineItems.every((item) => item.slot.isParallelStage);
        const rawSum = isParallel
          ? 0
          : machineItems.reduce(
              (acc, item) => acc + (nextRawByKey.get(item.slot.key) || 0),
              0,
            );
        const scale = !isParallel && !allUnlimited && rawSum > 100 ? 100 / rawSum : 1;

        for (const item of machineItems) {
          const raw = nextRawByKey.get(item.slot.key) || 0;
          const clamped = isParallel
            ? allUnlimited
              ? Math.max(0, raw)
              : Math.min(100, Math.max(0, raw))
            : raw * scale;
          cappedTargetByKey.set(item.slot.key, clamped);
          const prev = flowAutoDutyPct.get(item.slot.key) || 0;
          const signedDelta = clamped - prev;
          rawMaxDelta = Math.max(rawMaxDelta, Math.abs(signedDelta));

          const prevSigned = prevDeltaBySlot.get(item.slot.key);
          if (iter >= 2 && prevSigned !== undefined && signedDelta * prevSigned < -1e-3) {
            signFlipDetected = true;
            oscillatingSlotKeySet.add(item.slot.key);
          }
        }
      }

      // Engage adaptive under-relaxation damping only if oscillation or stalled residual is detected
      if (
        rawMaxDelta >= CONVERGENCE_EPS &&
        (signFlipDetected || (iter >= 4 && rawMaxDelta >= prevMaxDelta * 0.96))
      ) {
        damped = true;
        dampingAlpha = dampingAlpha > 0.66 ? 0.65 : Math.max(0.4, dampingAlpha * 0.85);
      }

      let appliedMaxDelta = 0;
      for (const item of solverSlots) {
        const key = item.slot.key;
        const prev = flowAutoDutyPct.get(key) || 0;
        const target = cappedTargetByKey.get(key) ?? prev;
        const nextVal = dampingAlpha < 0.999 ? prev + (target - prev) * dampingAlpha : target;
        const stepDelta = nextVal - prev;
        prevDeltaBySlot.set(key, stepDelta);
        appliedMaxDelta = Math.max(appliedMaxDelta, Math.abs(stepDelta));
        flowAutoDutyPct.set(key, nextVal);
      }

      maxResidualPct = rawMaxDelta;
      prevMaxDelta = rawMaxDelta;

      if (rawMaxDelta < CONVERGENCE_EPS || (damped && appliedMaxDelta < CONVERGENCE_EPS * 0.5)) {
        converged = true;
        break;
      }
    }

    // Apply converged slot flows & heat into module totals (using active stochasticYieldMode)
    const solidTouchedMachines = new Set<string>();
    const parallelMaxUptimeByMachine = new Map<string, { entry: typeof solverSlots[number]['slot']['entry']; maxUptime: number; stageIds: Set<string>; baseRecipeId: string }>();
    for (const { slot } of solverSlots) {
      const r = slot.effRecipe;
      const expR = slot.expRecipe;
      const uptime = (flowAutoDutyPct.get(slot.key) || 0) / 100;
      const mult = getSupportMultiplier(slot.entry);
      const activeScale = slot.entry.count * uptime;
      const flowScale = slot.entry.count * uptime * mult;

      for (const inp of r.inputs) {
        addFlowCons(flows, inp.materialId, inp.amountPerCycle * flowScale);
        if (ALL_MATERIAL_MAP[inp.materialId]?.state === 'solid') {
          solidTouchedMachines.add(slot.entry.instanceId);
        }
      }
      for (let i = 0; i < r.outputs.length; i++) {
        const out = r.outputs[i];
        const expOut = expR.outputs[i] || out;
        const outTemp = out.outputTempC ?? r.outputTempC;
        if (isStochasticFlow(expOut)) {
          addFlowProd(
            flows,
            stochasticRanges,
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
          addFlowProd(flows, stochasticRanges, out.materialId, out.amountPerCycle * flowScale, undefined, outTemp);
        }
        if (ALL_MATERIAL_MAP[out.materialId]?.state === 'solid') {
          solidTouchedMachines.add(slot.entry.instanceId);
        }
      }

      if (slot.isParallelStage) {
        const instId = slot.entry.instanceId;
        const rec = parallelMaxUptimeByMachine.get(instId) || {
          entry: slot.entry,
          maxUptime: 0,
          stageIds: new Set<string>(),
          baseRecipeId: normalizeLegacyBuildingEntry(slot.entry).buildingId,
        };
        if (uptime > rec.maxUptime) rec.maxUptime = uptime;
        if (slot.stageId) rec.stageIds.add(slot.stageId);
        parallelMaxUptimeByMachine.set(instId, rec);
      } else {
        baseHeatKdtu += r.heatKdtu * activeScale + (r.coolantHeatKdtu || 0) * flowScale;
      }
    }

    for (const pm of parallelMaxUptimeByMachine.values()) {
      if (pm.maxUptime <= 0) continue;
      // Approximate rated heat from first slot's baseRecipe via stage1.entryExpandedSlotsMap
      const firstSlot = stage1.entryExpandedSlotsMap.get(pm.entry.instanceId)?.[0];
      const baseRec = firstSlot ? (stage1.bldMap?.[pm.baseRecipeId] ?? firstSlot.effRecipe) : undefined;
      const activeStages = (baseRec?.stages || []).filter((st) => pm.stageIds.has(st.id));
      const { ratedHeatKdtu } = resolveParallelMachineRatedPowerAndHeat(baseRec, activeStages);
      baseHeatKdtu += ratedHeatKdtu * pm.entry.count * pm.maxUptime;
    }

    for (const instId of solidTouchedMachines) {
      const mEntry = entryByInstanceId.get(instId);
      if (mEntry) solidHandlingBuildings += mEntry.count;
    }
  }

  const solverDiagnostics: SolverDiagnostics = {
    iterations,
    maxIterations: MAX_FLOW_SOLVER_ITERATIONS,
    converged,
    damped,
    oscillatingSlotKeys: Array.from(oscillatingSlotKeySet),
    maxResidualPct,
  };

  return {
    flowAutoDutyPct,
    flowAutoSuggestedPct,
    flowAutoLimitingMat,
    flowAutoResolvedBasis,
    flowAutoResolvedTargetMat,
    baseHeatKdtu,
    solidHandlingBuildings,
    solverDiagnostics,
  };
}
