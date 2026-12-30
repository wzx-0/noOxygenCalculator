import { ALL_MATERIAL_MAP } from '../../../data/activeCatalog';
import {
  type CoolingHeatItem,
  DEFAULT_COOLING_TARGET_TEMP_C,
  HOT_SOURCE_THRESHOLD_C,
  type ModuleCoolingAnalysis,
  buildCoolingHeatItem,
  calculateGeyserMetrics,
  finalizeCoolingAnalysis,
} from '../../../data/geysers';
import type { BuildingEntry } from '../../../types/oni';
import {
  getSupportMultiplier,
  normalizeLegacyBuildingEntry,
  resolveBuildingEffectiveRecipe,
} from '../../calculations';
import { clampBuildingDutyPct } from '../types';
import type { PipelineInput, Stage1StaticResult, Stage3PowerResult } from './pipelineContext';

/**
 * Stage 5: High-temperature sensible heat, coolant refinery heat &
 * 200°C closed-loop Steam Chamber cooling analysis.
 * Purely dependent on Stage 1 + Stage 3 + coolingTargetTempC so changing
 * target temperature skips Stages 1–4 completely via incremental caching.
 */
export function runStage5ThermalCooling(
  input: PipelineInput,
  stage1: Stage1StaticResult,
  stage3: Stage3PowerResult,
): ModuleCoolingAnalysis {
  const { mod, stochasticYieldMode, bldMap } = input;
  const { entryExpandedSlotsMap, geyserMetricsByInstanceId, extraCoolingItems } = stage1;
  const { buildingDetails } = stage3;

  const coolingTargetTempC = Math.max(
    -50,
    Math.min(
      300,
      Number.isFinite(mod.coolingTargetTempC as number)
        ? (mod.coolingTargetTempC as number)
        : DEFAULT_COOLING_TARGET_TEMP_C,
    ),
  );

  const getEffRecipe = (rawEntry: BuildingEntry) => {
    const norm = normalizeLegacyBuildingEntry(rawEntry);
    return resolveBuildingEffectiveRecipe(bldMap[norm.buildingId], norm, stochasticYieldMode);
  };

  const coolingItems: CoolingHeatItem[] = [...extraCoolingItems];
  let hasHotCoolingSources = extraCoolingItems.some((it) => it.outputTempC >= HOT_SOURCE_THRESHOLD_C);
  let existingTurbines = 0;
  let existingAquatuners = 0;
  const openSteamTurbineIds = new Set([
    'steam_turbine',
    'steam_condenser_cycle',
    'ir_steam_engine_generator',
  ]);
  const inModuleSteamProduced = stage1.flows.get('steam')?.prod || 0;
  let remainingCoveredSteamWater = inModuleSteamProduced;
  const hasOpenSteamSource =
    inModuleSteamProduced > 0.001 || (stage1.presetInputByMat.get('steam') || 0) > 0.001;

  for (const entry of mod.buildings) {
    if (entry.count <= 0) continue;
    if (
      entry.buildingId === 'steam_turbine' ||
      entry.buildingId === 'steam_turbine_closed_loop' ||
      entry.buildingId === 'steam_condenser_cycle'
    ) {
      existingTurbines += entry.count;
    } else if (entry.buildingId === 'ir_steam_engine_generator') {
      existingTurbines += entry.count / 3;
    } else if (entry.buildingId === 'thermo_aquatuner') {
      existingAquatuners += entry.count;
    }

    const detail = buildingDetails[entry.instanceId];
    const mult = getSupportMultiplier(entry);
    const slots = entryExpandedSlotsMap.get(entry.instanceId);
    const slotList =
      slots && slots.length > 0
        ? slots.map((s) => ({
            slotId: s.slotId,
            buildingId: s.buildingId,
            effRecipe: s.effRecipe,
            effDutyPct:
              detail?.slotDetails?.find((sd) =>
                s.stageId ? sd.stageId === s.stageId : sd.slotIndex === s.slotIndex,
              )?.effectiveDutyPct ?? clampBuildingDutyPct(s.uptimePercent, s.effRecipe),
          }))
        : (() => {
            const normEntry = normalizeLegacyBuildingEntry(entry);
            const effRecipe = getEffRecipe(entry);
            if (!effRecipe) return [];
            return [
              {
                slotId: 'primary',
                buildingId: normEntry.buildingId,
                effRecipe,
                effDutyPct:
                  detail?.effectiveDutyPct ?? clampBuildingDutyPct(entry.uptimePercent, effRecipe),
              },
            ];
          })();

    for (const sItem of slotList) {
      const rawRecipe = bldMap[sItem.buildingId];
      if (!rawRecipe) continue;
      const flowScale = entry.count * (sItem.effDutyPct / 100) * mult;
      if (flowScale <= 0) continue;

      const sourceLabel = `${rawRecipe.name}${entry.count > 1 ? ` ×${entry.count}` : ''}`;
      const coolantHeat = (sItem.effRecipe.coolantHeatKdtu || 0) * flowScale;
      if (coolantHeat > 0.01) {
        hasHotCoolingSources = true;
        const primaryOut = sItem.effRecipe.outputs[0];
        coolingItems.push({
          sourceKind: 'coolant',
          sourceId: `${entry.instanceId}-coolant-${sItem.slotId}`,
          sourceName: `${sourceLabel} (冷却液精炼热)`,
          materialId: primaryOut?.materialId || 'water',
          amountPerCycle: primaryOut ? primaryOut.amountPerCycle * flowScale : 0,
          massGs: primaryOut ? (primaryOut.amountPerCycle * flowScale * 1000) / 600 : 0,
          shc: 4.179,
          outputTempC: 200,
          targetTempC: 125,
          heatKdtu: coolantHeat,
          highTempHeatKdtu: coolantHeat,
          lowTempHeatKdtu: 0,
        });
      }
      for (const out of sItem.effRecipe.outputs) {
        const outTemp = out.outputTempC ?? rawRecipe.outputTempC ?? sItem.effRecipe.outputTempC;
        if (outTemp === undefined || !Number.isFinite(outTemp)) continue;
        const mat = ALL_MATERIAL_MAP[out.materialId];
        if (mat?.unitType && mat.unitType !== 'mass') continue;
        let totalAmount = out.amountPerCycle * flowScale;
        if (totalAmount <= 0) continue;
        // Avoid double-counting 95°C condensed water cooling when the upstream steam
        // inside the same module is already accounted for down to coolingTargetTempC.
        if (
          out.materialId === 'water' &&
          openSteamTurbineIds.has(sItem.buildingId) &&
          remainingCoveredSteamWater > 0.001
        ) {
          const covered = Math.min(totalAmount, remainingCoveredSteamWater);
          remainingCoveredSteamWater -= covered;
          totalAmount -= covered;
          if (totalAmount <= 0.001) continue;
        }
        if (outTemp >= HOT_SOURCE_THRESHOLD_C) {
          hasHotCoolingSources = true;
        }
        if (outTemp > coolingTargetTempC) {
          const item = buildCoolingHeatItem({
            sourceKind: 'building',
            sourceId: entry.instanceId,
            sourceName: sourceLabel,
            materialId: out.materialId,
            amountPerCycle: totalAmount,
            outputTempC: outTemp,
            targetTempC: coolingTargetTempC,
            shcOverride: mat?.shc,
          });
          if (item && item.heatKdtu > 0.01) {
            coolingItems.push(item);
          }
        }
      }
    }
  }

  for (const g of mod.geysers) {
    const m = geyserMetricsByInstanceId.get(g.instanceId) ?? calculateGeyserMetrics(g);
    if (!m || m.overallKgPerCycle <= 0) continue;
    if (m.tunedTempC >= HOT_SOURCE_THRESHOLD_C) {
      hasHotCoolingSources = true;
    }
    if (m.tunedTempC > coolingTargetTempC) {
      const sourceLabel = `${g.customLabel || m.spec.name}${g.count > 1 ? ` ×${g.count}` : ''}`;
      for (const eff of m.effectiveOutputs) {
        if (eff.amountPerCycle <= 0) continue;
        const item = buildCoolingHeatItem({
          sourceKind: 'geyser',
          sourceId: g.instanceId,
          sourceName: sourceLabel,
          materialId: eff.materialId,
          amountPerCycle: eff.amountPerCycle,
          outputTempC: m.tunedTempC,
          targetTempC: coolingTargetTempC,
        });
        if (item && item.heatKdtu > 0.01) {
          coolingItems.push(item);
        }
      }
    }
  }

  return finalizeCoolingAnalysis(
    hasHotCoolingSources ? coolingItems : [],
    coolingTargetTempC,
    hasHotCoolingSources,
    existingTurbines,
    existingAquatuners,
    hasOpenSteamSource,
  );
}
