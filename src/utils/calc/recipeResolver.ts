import { ALL_BUILDING_MAP, ALL_MATERIAL_MAP } from '../../data/activeCatalog';
import { SUPPORT_TOOLS } from '../../data/dlcs';
import { SHARED_CATALOG } from '../../data/sharedCatalog';
import type {
  BuildingEntry,
  BuildingFuelOption,
  BuildingRecipe,
  BuildingStageRuntimeConfig,
  BuildingStageSpec,
  ResourceFlow,
  StochasticYieldMode,
  TimeUnit,
} from '../../types/oni';
import type { SapTreeFoodConsumptionRow } from '../workbench/types';

export const SECONDS_PER_CYCLE = 600;

/**
 * Format a mass or special resource rate according to global TimeUnit.
 * Mass materials convert cleanly between kg/周期 (600s) and g/秒.
 * Special units (power_bank, radbolt, kcal, unit) stay in native unit/周期 (or /s if tiny).
 */
export function formatRate(
  amountPerCycle: number,
  materialId: string,
  timeUnit: TimeUnit,
  withSign = false,
): string {
  const mat = ALL_MATERIAL_MAP[materialId];
  const sign = withSign ? (amountPerCycle > 0 ? '+' : amountPerCycle < 0 ? '-' : '') : amountPerCycle < 0 ? '-' : '';
  const abs = Math.abs(amountPerCycle);

  if (mat?.unitType === 'power_bank') {
    return `${sign}${abs.toFixed(1)} 块/周期`;
  }
  if (mat?.unitType === 'radbolt') {
    return `${sign}${Math.round(abs).toLocaleString('en-US')} 颗/周期`;
  }
  if (mat?.unitType === 'kcal') {
    return `${sign}${Math.round(abs).toLocaleString('en-US')} kcal/周期`;
  }
  if (mat?.unitType === 'unit') {
    return `${sign}${abs.toFixed(2)} 个/周期`;
  }

  if (timeUnit === 'g_per_sec') {
    // kg/cycle * 1000 / 600 = g/s
    const gPerSec = (abs * 1000) / SECONDS_PER_CYCLE;
    if (gPerSec >= 1000) {
      return `${sign}${(gPerSec / 1000).toFixed(2)} kg/s`;
    }
    return `${sign}${gPerSec.toFixed(gPerSec >= 100 ? 0 : 1)} g/s`;
  }

  // Default: kg/周期
  if (abs >= 10000) {
    return `${sign}${(abs / 1000).toFixed(2)} t/周期`;
  }
  return `${sign}${abs.toFixed(abs >= 100 ? 1 : 2)} kg/周期`;
}

export function formatMassShort(kg: number): string {
  if (kg >= 10000) {
    return `${(kg / 1000).toFixed(2)} t`;
  }
  return `${kg.toLocaleString('en-US', { maximumFractionDigits: 1 })} kg`;
}

/**
 * Return a companion kg or kcal annotation for food rows in net IO / balance statistics:
 * - For concrete edible materials (e.g. bristle_berry, meal_lice, meat), converts mass -> kcal/周期.
 * - For abstract `food_kcal` rows when Experiment 52B cooked-food consumption is active, converts kcal -> kg/周期 (or g/s).
 */
export function formatFoodDualHint(
  materialId: string,
  amountPerCycle: number,
  timeUnit: TimeUnit,
  sapTreeFoods?: SapTreeFoodConsumptionRow[],
): string | null {
  const abs = Math.abs(amountPerCycle);
  if (abs <= 1e-4) return null;

  if (materialId === 'food_kcal') {
    const cooked = (sapTreeFoods || []).filter((f) => !f.isRawMaterial && f.kcalPerCycle > 1e-4);
    if (cooked.length === 0) return null;
    const totalKcal = cooked.reduce((s, f) => s + f.kcalPerCycle, 0);
    const totalMassKg = cooked.reduce((s, f) => s + f.massKgPerCycle, 0);
    if (totalKcal <= 1e-4 || totalMassKg <= 1e-4) return null;
    const foodTag = cooked.length === 1 ? cooked[0].foodName : `${cooked.length}种食物`;
    if (Math.abs(abs - totalKcal) / totalKcal <= 0.01) {
      const massStr = formatRate(totalMassKg, 'bristle_berry', timeUnit, false);
      return `≈ ${massStr} · ${foodTag}`;
    }
    if (abs < totalKcal) {
      const massStr = formatRate((abs / totalKcal) * totalMassKg, 'bristle_berry', timeUnit, false);
      return `≈ ${massStr} · ${foodTag}`;
    }
    const massStr = formatRate(totalMassKg, 'bristle_berry', timeUnit, false);
    return `含树液树 ${massStr} (${Math.round(totalKcal).toLocaleString('en-US')} kcal) · ${foodTag}`;
  }

  const spec = SHARED_CATALOG.foodEnergyByMaterial?.[materialId];
  if (!spec || spec.isCookedEnergy || !spec.kcalPerUnit || spec.kcalPerUnit <= 0) {
    return null;
  }
  const kcal = Math.round(abs * spec.kcalPerUnit);
  if (kcal <= 0) return null;
  return `≈ ${kcal.toLocaleString('en-US')} kcal/周期`;
}

/**
 * Compute U60 Support Building speed multiplier for a building instance.
 */
export function getSupportMultiplier(entry: BuildingEntry): number {
  const recipe = ALL_BUILDING_MAP[entry.buildingId];
  if (!recipe || !recipe.supportCategory || !entry.supportEnabled) {
    return 1.0;
  }
  const tool = SUPPORT_TOOLS[recipe.supportCategory];
  if (!tool) return 1.0;
  const stacks = tool.stackable
    ? Math.max(1, Math.min(tool.maxStacks, entry.supportStacks || 1))
    : 1;
  return 1 + tool.speedBonusPerUnit * stacks;
}

/**
 * Resolve which stage IDs are currently active for a multi-stage building entry.
 * If entry.enabledStages is undefined/omitted, falls back to each stage's defaultEnabled (default true).
 */
export function hasParallelStages(recipe: BuildingRecipe | undefined): boolean {
  return Boolean(recipe?.stages && recipe.stages.length > 0);
}

export function resolveEnabledStageIds(
  recipe: BuildingRecipe | undefined,
  entry?: Pick<BuildingEntry, 'enabledStages' | 'stageConfigs'>,
): string[] {
  if (!recipe?.stages || recipe.stages.length === 0) return [];
  if (entry?.stageConfigs) {
    return recipe.stages
      .filter((s) => {
        const cfg = entry.stageConfigs?.[s.id];
        if (cfg !== undefined) return Boolean(cfg.enabled);
        if (entry.enabledStages !== undefined) return entry.enabledStages.includes(s.id);
        return s.defaultEnabled !== false;
      })
      .map((s) => s.id);
  }
  if (entry?.enabledStages !== undefined) {
    const allowed = new Set(recipe.stages.map((s) => s.id));
    return entry.enabledStages.filter((id) => allowed.has(id));
  }
  return recipe.stages.filter((s) => s.defaultEnabled !== false).map((s) => s.id);
}

/**
 * Resolve normalized per-stage runtime configs for a parallel multi-stage building,
 * falling back cleanly to legacy enabledStages + entry-level uptime/autoDuty fields.
 */
export function resolveBuildingStageConfigs(
  recipe: BuildingRecipe | undefined,
  entry?: Pick<
    BuildingEntry,
    | 'enabledStages'
    | 'stageConfigs'
    | 'uptimePercent'
    | 'autoDutyFromFlow'
    | 'autoDutyBasis'
    | 'autoDutyMaterialId'
  >,
): Record<string, BuildingStageRuntimeConfig> {
  const result: Record<string, BuildingStageRuntimeConfig> = {};
  if (!recipe?.stages || recipe.stages.length === 0) return result;
  const legacyEnabled = new Set(
    resolveEnabledStageIds(recipe, { enabledStages: entry?.enabledStages }),
  );
  const fallbackUptime = Math.max(0, Math.min(100, entry?.uptimePercent ?? 100));
  const fallbackAuto = Boolean(entry?.autoDutyFromFlow);

  for (const st of recipe.stages) {
    const existing = entry?.stageConfigs?.[st.id];
    if (existing) {
      result[st.id] = {
        enabled: Boolean(existing.enabled),
        uptimePercent: Math.max(0, Math.min(100, Number.isFinite(existing.uptimePercent) ? existing.uptimePercent : fallbackUptime)),
        autoDutyFromFlow: Boolean(existing.autoDutyFromFlow),
        autoDutyBasis: existing.autoDutyBasis,
        autoDutyMaterialId: existing.autoDutyMaterialId ?? null,
      };
    } else {
      result[st.id] = {
        enabled: legacyEnabled.has(st.id),
        uptimePercent: fallbackUptime,
        autoDutyFromFlow: fallbackAuto,
        autoDutyBasis: fallbackAuto ? entry?.autoDutyBasis : undefined,
        autoDutyMaterialId: fallbackAuto ? (entry?.autoDutyMaterialId ?? null) : null,
      };
    }
  }
  return result;
}

/**
 * Build a standalone single-stage virtual recipe for parallel stage slot solving.
 */
export function buildStageVirtualRecipe(
  baseRecipe: BuildingRecipe,
  stage: BuildingStageSpec,
  yieldMode: StochasticYieldMode = 'expected',
): BuildingRecipe {
  return {
    ...baseRecipe,
    powerW: stage.powerW ?? 0,
    heatKdtu: stage.heatKdtu ?? 0,
    inputs: stage.inputs,
    outputs: applyStochasticYieldToOutputs(stage.outputs, yieldMode),
    stages: undefined,
  };
}

/**
 * Rated full-load power and heat for a parallel multi-stage physical machine.
 * In ONI, a building's EnergyConsumer draws full rated nameplate power whenever ANY stage converter is active
 * (verified against IR decomp configs), so average power & heat scale with max(stage effective duties)
 * rather than summing stage duties or disabling nameplate power when a downstream stage is toggled off.
 * Uses Math.max against allStages sum only as a safety floor if catalog metadata lags behind stages[].
 */
export function resolveParallelMachineRatedPowerAndHeat(
  baseRecipe: BuildingRecipe | undefined,
  activeStages: BuildingStageSpec[],
): { ratedPowerW: number; ratedHeatKdtu: number } {
  if (!baseRecipe || activeStages.length === 0) {
    return { ratedPowerW: 0, ratedHeatKdtu: 0 };
  }
  const allStages = baseRecipe.stages || activeStages;
  const sumAllStageAbsPower = allStages.reduce((acc, st) => acc + Math.abs(st.powerW ?? 0), 0);
  const sumAllStageHeat = allStages.reduce((acc, st) => acc + (st.heatKdtu ?? 0), 0);
  const sign = baseRecipe.powerW < 0 ? -1 : 1;
  const ratedPowerAbs = Math.max(Math.abs(baseRecipe.powerW), sumAllStageAbsPower);
  const ratedHeatKdtu = Math.max(baseRecipe.heatKdtu, sumAllStageHeat);
  return {
    ratedPowerW: sign * ratedPowerAbs,
    ratedHeatKdtu,
  };
}

/**
 * Compute next enabledStages array after toggling a single stageId.
 */
export function toggleBuildingStageId(
  recipe: BuildingRecipe,
  entry: Pick<BuildingEntry, 'enabledStages'>,
  stageId: string,
): string[] {
  const current = new Set(resolveEnabledStageIds(recipe, entry));
  if (current.has(stageId)) {
    current.delete(stageId);
  } else {
    current.add(stageId);
  }
  return (recipe.stages || []).filter((s) => current.has(s.id)).map((s) => s.id);
}

export function isStochasticFlow(flow: ResourceFlow | undefined): boolean {
  if (!flow) return false;
  return Boolean(
    flow.stochasticKind ||
      flow.minPerCycle !== undefined ||
      flow.maxPerCycle !== undefined ||
      flow.chance !== undefined,
  );
}

export function isStochasticBuilding(recipe: BuildingRecipe | undefined): boolean {
  if (!recipe) return false;
  return Boolean(recipe.stochasticMeta || recipe.outputs.some((o) => isStochasticFlow(o)));
}

export function resolveStochasticFlowAmount(
  flow: ResourceFlow,
  yieldMode: StochasticYieldMode = 'expected',
): number {
  if (yieldMode === 'conservative' && flow.minPerCycle !== undefined) {
    return flow.minPerCycle;
  }
  if (yieldMode === 'optimistic' && flow.maxPerCycle !== undefined) {
    return flow.maxPerCycle;
  }
  return flow.amountPerCycle;
}

export function getStochasticYieldModeLabel(mode: StochasticYieldMode): string {
  if (mode === 'conservative') return '保守';
  if (mode === 'optimistic') return '乐观';
  return '期望';
}

function applyStochasticYieldToOutputs(
  outputs: ResourceFlow[],
  yieldMode: StochasticYieldMode,
): ResourceFlow[] {
  if (yieldMode === 'expected') return outputs;
  let changed = false;
  const mapped = outputs.map((out) => {
    const resolved = resolveStochasticFlowAmount(out, yieldMode);
    if (resolved !== out.amountPerCycle) {
      changed = true;
      return { ...out, amountPerCycle: resolved };
    }
    return out;
  });
  return changed ? mapped : outputs;
}

/**
 * Legacy buildingId -> canonical (buildingId, selectedFuelId) migration map
 * after consolidating fuel-crossed Mk II Asteroid Auger Drill recipes into separate fuelOptions.
 */
export const LEGACY_BUILDING_FUEL_MAP: Record<
  string,
  { buildingId: string; selectedFuelId: string }
> = {
  ir_laser_drill_tungsten_biodiesel: { buildingId: 'ir_laser_drill', selectedFuelId: 'biodiesel' },
  ir_laser_drill_tungsten_ethanol: { buildingId: 'ir_laser_drill', selectedFuelId: 'ethanol' },
  ir_laser_drill_diamond: { buildingId: 'ir_laser_drill', selectedFuelId: 'petroleum' },
  ir_laser_drill_diamond_petroleum: { buildingId: 'ir_laser_drill', selectedFuelId: 'petroleum' },
  ir_laser_drill_diamond_biodiesel: { buildingId: 'ir_laser_drill', selectedFuelId: 'biodiesel' },
  ir_laser_drill_diamond_ethanol: { buildingId: 'ir_laser_drill', selectedFuelId: 'ethanol' },
  ir_laser_drill_guided_rare: {
    buildingId: 'ir_laser_drill_guided_mantle',
    selectedFuelId: 'petroleum',
  },
  ir_laser_drill_guided_rare_biodiesel: {
    buildingId: 'ir_laser_drill_guided_mantle',
    selectedFuelId: 'biodiesel',
  },
  ir_laser_drill_guided_chemical: {
    buildingId: 'ir_laser_drill_guided_soft',
    selectedFuelId: 'petroleum',
  },
};

export function normalizeLegacyBuildingEntry<
  T extends { buildingId: string; selectedFuelId?: string },
>(entry: T): T {
  const mig = LEGACY_BUILDING_FUEL_MAP[entry.buildingId];
  if (!mig) return entry;
  return {
    ...entry,
    buildingId: mig.buildingId,
    selectedFuelId: entry.selectedFuelId || mig.selectedFuelId,
  };
}

export function resolveSelectedFuelOption(
  recipe: BuildingRecipe | undefined,
  entry?: Pick<BuildingEntry, 'selectedFuelId'>,
): BuildingFuelOption | undefined {
  if (!recipe?.fuelOptions || recipe.fuelOptions.length === 0) return undefined;
  if (entry?.selectedFuelId) {
    const match = recipe.fuelOptions.find((f) => f.materialId === entry.selectedFuelId);
    if (match) return match;
  }
  return recipe.fuelOptions[0];
}

function applySelectedFuelToInputs(
  recipe: BuildingRecipe,
  inputs: ResourceFlow[],
  entry?: Pick<BuildingEntry, 'selectedFuelId'>,
): ResourceFlow[] {
  const chosen = resolveSelectedFuelOption(recipe, entry);
  if (!chosen || !recipe.fuelOptions || recipe.fuelOptions.length === 0) return inputs;
  const fuelMatSet = new Set(recipe.fuelOptions.map((f) => f.materialId));
  let replaced = false;
  let changed = false;
  const next = inputs.map((inp) => {
    if (!replaced && fuelMatSet.has(inp.materialId)) {
      replaced = true;
      if (
        inp.materialId !== chosen.materialId ||
        Math.abs(inp.amountPerCycle - chosen.amountPerCycle) > 1e-6
      ) {
        changed = true;
        return { ...inp, materialId: chosen.materialId, amountPerCycle: chosen.amountPerCycle };
      }
    }
    return inp;
  });
  if (!replaced) {
    changed = true;
    next.push({ materialId: chosen.materialId, amountPerCycle: chosen.amountPerCycle });
  }
  return changed ? next : inputs;
}

/**
 * Resolve effective inputs, outputs, powerW, and heatKdtu for a building entry with optional stages,
 * optional selectable fuel (fuelOptions), and optional stochastic yield tier ('conservative' | 'expected' | 'optimistic').
 * Intermediate materials produced by an active stage and consumed by another active stage cancel internally,
 * while disabled downstream stages expose upstream intermediates as net outputs.
 */
export function resolveBuildingEffectiveRecipe(
  recipe: BuildingRecipe | undefined,
  entry?: Pick<BuildingEntry, 'enabledStages' | 'selectedFuelId'>,
  yieldMode: StochasticYieldMode = 'expected',
): BuildingRecipe | undefined {
  if (!recipe) return recipe;

  if (!recipe.stages || recipe.stages.length === 0) {
    const nextInputs = applySelectedFuelToInputs(recipe, recipe.inputs, entry);
    const nextOutputs = applyStochasticYieldToOutputs(recipe.outputs, yieldMode);
    if (nextInputs === recipe.inputs && nextOutputs === recipe.outputs) return recipe;
    return {
      ...recipe,
      inputs: nextInputs,
      outputs: nextOutputs,
    };
  }

  const activeIds = new Set(resolveEnabledStageIds(recipe, entry));
  const activeStages = recipe.stages.filter((s) => activeIds.has(s.id));

  if (activeStages.length === 0) {
    return {
      ...recipe,
      powerW: 0,
      heatKdtu: 0,
      inputs: [],
      outputs: [],
    };
  }

  const rawIn = new Map<string, number>();
  const rawOut = new Map<string, number>();
  const rawOutTemp = new Map<string, number>();
  let totalPowerW = 0;
  let totalHeatKdtu = 0;
  let hasStagePower = false;
  let hasStageHeat = false;

  for (const st of activeStages) {
    for (const inp of st.inputs) {
      rawIn.set(inp.materialId, (rawIn.get(inp.materialId) || 0) + inp.amountPerCycle);
    }
    for (const out of st.outputs) {
      rawOut.set(
        out.materialId,
        (rawOut.get(out.materialId) || 0) + resolveStochasticFlowAmount(out, yieldMode),
      );
      const t = out.outputTempC ?? recipe.outputTempC;
      if (t !== undefined) {
        const prevT = rawOutTemp.get(out.materialId);
        rawOutTemp.set(out.materialId, prevT !== undefined ? Math.max(prevT, t) : t);
      }
    }
    if (st.powerW !== undefined) {
      totalPowerW += st.powerW;
      hasStagePower = true;
    }
    if (st.heatKdtu !== undefined) {
      totalHeatKdtu += st.heatKdtu;
      hasStageHeat = true;
    }
  }

  const netInputs: ResourceFlow[] = [];
  const netOutputs: ResourceFlow[] = [];
  const allMatIds = new Set<string>([...rawIn.keys(), ...rawOut.keys()]);

  for (const matId of allMatIds) {
    const iAmt = rawIn.get(matId) || 0;
    const oAmt = rawOut.get(matId) || 0;
    const diff = oAmt - iAmt;
    if (diff < -1e-6) {
      netInputs.push({ materialId: matId, amountPerCycle: Number((-diff).toFixed(4)) });
    } else if (diff > 1e-6) {
      const outTemp = rawOutTemp.get(matId);
      netOutputs.push({
        materialId: matId,
        amountPerCycle: Number(diff.toFixed(4)),
        ...(outTemp !== undefined ? { outputTempC: outTemp } : {}),
      });
    }
  }

  return {
    ...recipe,
    powerW: hasStagePower ? totalPowerW : recipe.powerW,
    heatKdtu: hasStageHeat ? totalHeatKdtu : recipe.heatKdtu,
    inputs: netInputs,
    outputs: netOutputs,
  };
}
