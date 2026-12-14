import { ALL_BUILDING_MAP, ALL_MATERIAL_MAP, getActiveBuildingMap } from '../data/activeCatalog';
import {
  BYPRODUCT_PROCESSORS_BY_INPUT,
  BYPRODUCT_PROCESSOR_MAP,
  CRITTER_MAP,
  FOOD_RECIPES,
} from '../data/critters';
import { DLC_LIST, SUPPORT_TOOLS } from '../data/dlcs';
import { calculateGeyserMetrics } from '../data/geysers';
import { SHARED_CATALOG } from '../data/sharedCatalog';
import { computePlantEffectiveRates } from './plantGrowth';
import {
  BuildingEntry,
  BuildingFuelOption,
  BuildingRecipe,
  CritterByproductProcessor,
  CritterLifecycleSpec,
  CritterSpec,
  DlcId,
  DuplicantConfig,
  EggOutputMode,
  FoodRecipe,
  FoodRecipeIngredient,
  GeyserInstance,
  IncubationBoostMode,
  MaterialBalanceRow,
  PlantEntry,
  RanchEntry,
  ResolvedEggOutputMode,
  ResourceFlow,
  SeaquineMilkMode,
  StochasticYieldMode,
  TimeUnit,
} from '../types/oni';
import {
  CritterStartupSimulationResult,
  getCritterLifecycleSpec,
  getEggModeShortLabel,
  resolveEggOutputMode,
  simulateCritterStartupToSteadyState,
} from './critterLifecycle';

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
export function resolveEnabledStageIds(
  recipe: BuildingRecipe | undefined,
  entry?: Pick<BuildingEntry, 'enabledStages'>,
): string[] {
  if (!recipe?.stages || recipe.stages.length === 0) return [];
  if (entry?.enabledStages !== undefined) {
    const allowed = new Set(recipe.stages.map((s) => s.id));
    return entry.enabledStages.filter((id) => allowed.has(id));
  }
  return recipe.stages.filter((s) => s.defaultEnabled !== false).map((s) => s.id);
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

export interface ColonyBalanceResult {
  rows: MaterialBalanceRow[];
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
  foodKcalPerCycle: number;
  rows: Array<{ materialId: string; net: number }>;
}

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
    { name: string; dlc: DlcId; inputs: ResourceFlow[]; outputs: ResourceFlow[] }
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
    const lubePerCycle = 4 * duplicants.bionicCount; // 20 kg per 5 cycles
    const banksPerCycle = 1.0 * duplicants.bionicCount; // 120 kJ / cycle = 200 W avg
    addConsume('oxygen', o2PerCycle, `仿生复制人氧气罐 ×${duplicants.bionicCount}`);
    addProduce('carbon_dioxide', co2PerCycle, `仿生复制人排气 ×${duplicants.bionicCount}`);
    addConsume('power_bank', banksPerCycle, `仿生复制人能耗 ×${duplicants.bionicCount}`);
    addConsume('lubricant', lubePerCycle, `仿生复制人润滑油 ×${duplicants.bionicCount}`);
    addProduce('gunk', lubePerCycle, `仿生复制人粘渣油 ×${duplicants.bionicCount}`);
  }

  // 3. Flydo Robots (only when bionic DLC enabled)
  if (enabledDlcs.includes('bionic') && duplicants.flydoCount > 0) {
    const flydoBanks = 0.5 * duplicants.flydoCount; // 60 kJ / cycle = 100 W avg
    addConsume('power_bank', flydoBanks, `飞度机器人 (Flydo) ×${duplicants.flydoCount}`);
  }

  // 4. Buildings
  let powerProducedW = 0;
  let powerConsumedW = 0;
  let netHeatKdtu = 0;

  const activeBuildingMap = getActiveBuildingMap(enabledDlcs);
  for (const rawEntry of buildings) {
    const entry = normalizeLegacyBuildingEntry(rawEntry);
    if (entry.count <= 0) continue;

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
        const rawPct = Math.max(0, Math.min(100, normSlot.uptimePercent));
        return { slot: normSlot, rawRecipe, recipe, expectedRecipe, rawPct };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    if (resolvedSlots.length === 0) continue;

    const totalRawPct = resolvedSlots.reduce((s, item) => s + item.rawPct, 0);
    const overloadScale = totalRawPct > 100 ? 100 / totalRawPct : 1;
    const speedMult = getSupportMultiplier(entry);

    for (const item of resolvedSlots) {
      const { recipe, expectedRecipe, rawPct } = item;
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
    }
  }

  // 5. Optional linked Ranches
  if (includeRanchesInLoop) {
    for (const r of ranches) {
      const critter = CRITTER_MAP[r.critterId];
      if (!critter || r.count <= 0 || !enabledDlcs.includes(critter.dlc)) continue;
      const diet = critter.diets.find((d) => d.id === r.dietId) || critter.diets[0];
      if (!diet) continue;

      const metabolismMult = computeCritterMetabolismMult(critter.isAquatic, r.tameHappy, r.aquaticGroomed);
      const label = `${critter.name}养殖 ×${r.count}`;

      if (diet.input) {
        addConsume(diet.input.materialId, diet.input.amountPerCycle * r.count * metabolismMult, label);
      }
      if (diet.livePlant && r.plantMode === 'domestic' && diet.livePlant.plantFertilizer) {
        const plantsNeeded = Math.ceil(diet.livePlant.domesticPerCritter * r.count * metabolismMult);
        let alreadyPlanted = 0;
        if (includePlantsInLoop && plants.length > 0 && diet.livePlant.plantId) {
          alreadyPlanted = plants
            .filter((p) => p.plantId === diet.livePlant!.plantId && p.count > 0)
            .reduce((s, p) => s + p.count, 0);
        }
        const shortfall = Math.max(0, plantsNeeded - alreadyPlanted);
        if (shortfall > 0) {
          addConsume(
            diet.livePlant.plantFertilizer.materialId,
            diet.livePlant.plantFertilizer.amountPerCycle * shortfall,
            `${diet.livePlant.plantName}施肥 (${shortfall}株)`,
          );
        }
      }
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
      if (metrics.meatKgPerCycle > 0) {
        const meatTag =
          metrics.eggMode === 'bin_heat_omelette' || metrics.eggMode === 'crack_grill_omelette'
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

      const rawByproducts: Array<{ materialId: string; amountPerCycle: number; sourceTag: string }> = [];
      for (const out of diet.outputs) {
        rawByproducts.push({
          materialId: out.materialId,
          amountPerCycle: out.amountPerCycle * r.count * metabolismMult,
          sourceTag: label,
        });
      }
      if (metrics.starvationPassiveOutput && metrics.starvationPassiveOutput.amountPerCycle > 0) {
        rawByproducts.push({
          materialId: metrics.starvationPassiveOutput.materialId,
          amountPerCycle: metrics.starvationPassiveOutput.amountPerCycle,
          sourceTag: `${critter.name}散养区活体(约${Math.round(metrics.starvationLiveCount)}只)`,
        });
      }
      if (critter.shearingOutputs) {
        for (const sh of critter.shearingOutputs) {
          // Seaquine Ovolene milking deducts 50% reproduction progress and scales dynamically by seaquineMilkMode
          if (critter.id === 'seaquine' && sh.materialId === 'ovolene') {
            if (metrics.seaquineOvoleneKgPerCycle > 0) {
              rawByproducts.push({
                materialId: 'ovolene',
                amountPerCycle: metrics.seaquineOvoleneKgPerCycle,
                sourceTag: `${critter.name}抽卵浆(-50%繁育)`,
              });
            }
            continue;
          }
          rawByproducts.push({
            materialId: sh.materialId,
            amountPerCycle: sh.amountPerCycle * r.count * metabolismMult,
            sourceTag: `${critter.name}修剪/挤奶`,
          });
        }
      }
      if (metrics.eggShellKgPerCycle > 0) {
        rawByproducts.push({
          materialId: 'egg_shell',
          amountPerCycle: metrics.eggShellKgPerCycle,
          sourceTag:
            metrics.eggMode === 'bin_heat_omelette'
              ? `${critter.name}失活/补种蛋壳`
              : metrics.eggMode === 'crack_grill_omelette'
                ? `${critter.name}敲蛋/补种蛋壳`
                : `${critter.name}孵化蛋壳`,
        });
      }

      const processed = applyCritterByproductProcessing(rawByproducts, r.processingOptions);
      for (const inp of processed.extraInputs) {
        addConsume(inp.materialId, inp.amountPerCycle, `${critter.name}${inp.sourceTag}`);
      }
      for (const out of processed.finalOutputs) {
        addProduce(out.materialId, out.amountPerCycle, out.sourceTag);
      }
    }
  }

  // 5b. Linked Plant Cultivation (independent of Animals toggle)
  if (includePlantsInLoop && plantSpecMap && plants.length > 0) {
    for (const p of plants) {
        const spec = plantSpecMap[p.plantId];
        if (!spec || p.count <= 0 || !enabledDlcs.includes(spec.dlc)) continue;
        const rates = computePlantEffectiveRates(
          { id: p.plantId, inputs: spec.inputs, outputs: spec.outputs },
          {
            count: p.count,
            wild: p.wild,
            flowerPot: p.flowerPot,
            critterBoost: p.critterBoost,
            farmerTouch: p.farmerTouch,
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

  // 5. Independent Custom Modules linked to Colony Loop (separate per-module attribution)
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
    if (mod.foodKcalPerCycle * copies > 1) {
      addProduce('food_kcal', mod.foodKcalPerCycle * copies, `${mLabel} 肉蛋估算`);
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

  const deficitCount = rows.filter((r) => r.netPerCycle < -0.001).length;

  return {
    rows,
    netPowerW: powerProducedW - powerConsumedW,
    powerProducedW,
    powerConsumedW,
    netHeatKdtu,
    deficitCount,
  };
}

export function computeCritterMetabolismMult(
  isAquatic: boolean,
  tameHappy: boolean,
  aquaticGroomed: boolean,
): number {
  if (isAquatic) {
    if (tameHappy && aquaticGroomed) return 1.0;
    if (tameHappy) return 0.65; // Tame without Aquatic Grooming Station (ungroomed / glum penalty)
    return 0.25; // Wild
  }
  return tameHappy ? 1.0 : 0.25;
}

export function computeEggsPerCycle(
  critter: { isAquatic: boolean; eggsPerCycleHappy: number; eggsPerCycleWild: number },
  tameHappy: boolean,
  aquaticGroomed: boolean,
  happinessBonus = 0,
): number {
  const safeBonus = Math.max(0, Math.min(8, happinessBonus || 0));
  const totalHappiness = 4 + safeBonus;
  // ONI U60 official formula: each +1 happiness above 0 adds +225% of base wild rate (so H=4 -> 10x, H=7 -> 16.75x, H=10 -> 23.5x).
  const scaledHappyRate =
    safeBonus === 0
      ? critter.eggsPerCycleHappy
      : critter.eggsPerCycleWild > 0 && Math.abs(critter.eggsPerCycleHappy / critter.eggsPerCycleWild - 10) < 0.05
        ? critter.eggsPerCycleWild * (1 + 2.25 * totalHappiness)
        : critter.eggsPerCycleHappy * ((1 + 2.25 * totalHappiness) / 10);

  if (critter.isAquatic) {
    if (tameHappy && aquaticGroomed) return scaledHappyRate;
    if (tameHappy) return critter.eggsPerCycleHappy * 0.45;
    return critter.eggsPerCycleWild;
  }
  return tameHappy ? scaledHappyRate : critter.eggsPerCycleWild;
}

export interface StarvationPassiveOutputSummary {
  materialId: string;
  amountPerCycle: number;
  perCritterRate: number;
  note: string;
}

export interface CritterEggAndSpaceMetrics {
  canLayEggs: boolean;
  eggMode: ResolvedEggOutputMode;
  incubationBoost: IncubationBoostMode;
  seaquineMilkMode: SeaquineMilkMode;
  /** Extra happiness above standard groomed (+4) */
  happinessBonus: number;
  /** Effective total happiness (0 wild, 4+bonus groomed tame) */
  totalHappiness: number;
  /** Adult daily fertility gain in %/cycle (e.g. 156.67%/c for 25c critter at H=+10) */
  adultFertilityPctPerCycle: number;
  lifecycle: CritterLifecycleSpec;
  /** True when user picked hatch_drown for an aquatic/amphibious critter that cannot drown */
  drownBlockedWarning: boolean;
  /** Lifecycle-averaged egg laying rate per slot per cycle (accounting for baby stage in self-replacing ranch) */
  eggsPerCritterPerCycle: number;
  /** Cycles per egg for 1 critter slot (null if non-egg-laying or 0 egg rate) */
  eggIntervalCycles: number | null;
  totalEggsPerCycle: number;
  /** Eggs/cycle that MUST hatch to replace aging adults (count / lifespanCycles) */
  replacementEggsPerCycle: number;
  /** True when totalEggsPerCycle >= required replacement rate (herd is self-sustaining) */
  isSelfSustaining: boolean;
  /** Surplus eggs/cycle available for excess slaughter / starvation room / bin inactivation / cracking */
  excessEggsPerCycle: number;
  /** Steady-state live critters resident in starvation room (only >0 in hatch_starve mode) */
  starvationLiveCount: number;
  /** Steady-state incubating excess eggs in starvation room (only >0 in hatch_starve mode) */
  starvationEggBufferCount: number;
  /** Steady-state total entities (live + eggs) in starvation room */
  starvationTotalPeakCount: number;
  /** Passive material secreted by live critters in starvation room (e.g. Slogo/Glidgo Mucin) */
  starvationPassiveOutput: StarvationPassiveOutputSummary | null;
  /** Dynamic Seaquine Ovolene output (kg/cycle) considering -50% fertility per 100 kg milking */
  seaquineOvoleneKgPerCycle: number;
  /** Ambient heated omelette kcal/cycle if bin_heat_omelette (2800 kcal per kg raw egg, 0 power/labor) */
  autoHeatedOmeletteKcalPerCycle: number;
  tilesPerCritter: number;
  maxPer96Room: number;
  totalTilesNeeded: number;
  roomsNeeded96: number;
  eggMassKg: number;
  meatMaterialId: 'meat' | 'pacu_fillet' | 'tough_meat';
  meatKgPerCycle: number;
  rawEggKgPerCycle: number;
  eggShellKgPerCycle: number;
  /** Side-by-side comparison yields for Hatch vs Crack/Bin Egg (excess eggs + replacement meat) */
  hatchMeatKgPerCycle: number;
  hatchEggShellKgPerCycle: number;
  crackRawEggKgPerCycle: number;
  crackEggShellKgPerCycle: number;
  /** Discrete startup simulation from 1 egg (0% incubation) -> steady state */
  startup: CritterStartupSimulationResult;
}

export function getCritterEggMassKg(
  critter: Pick<CritterSpec, 'id' | 'eggShellKgPerEgg' | 'eggsPerCycleHappy'>,
): number {
  if (critter.eggsPerCycleHappy <= 0) return 0;
  // Standard ONI rule: hatching drops 50% of egg mass as Egg Shell; cracking splits 50% Raw Egg + 50% Egg Shell.
  // Pokeshell / Oakshell / Sanishell drop molts instead of egg_shell on hatch (eggShellKgPerEgg = 0), while their roe weighs 2 kg when cracked.
  return critter.eggShellKgPerEgg > 0 ? critter.eggShellKgPerEgg * 2 : 2;
}

export function computeCritterEggAndSpaceMetrics(
  critter: Pick<
    CritterSpec,
    | 'id'
    | 'isAquatic'
    | 'eggsPerCycleHappy'
    | 'eggsPerCycleWild'
    | 'tilesPerCritter'
    | 'meatKgPerDeath'
    | 'meatType'
    | 'eggShellKgPerEgg'
  >,
  count: number,
  tameHappy: boolean,
  aquaticGroomed: boolean,
  eggMode?: EggOutputMode,
  incubationBoost: IncubationBoostMode = 'natural',
  seaquineMilkMode: SeaquineMilkMode = 'sustain_milk',
  happinessBonus = 0,
): CritterEggAndSpaceMetrics {
  const safeCount = Math.max(0, count);
  const canLayEggs = critter.eggsPerCycleHappy > 0;
  const lifecycle = getCritterLifecycleSpec(critter.id);
  const resolvedMode = resolveEggOutputMode(eggMode, canLayEggs, lifecycle);
  const drownBlockedWarning = canLayEggs && resolvedMode === 'hatch_drown' && !lifecycle.canDrown;

  const effectiveBonus = tameHappy && (!critter.isAquatic || aquaticGroomed) ? Math.max(0, Math.min(8, happinessBonus || 0)) : 0;
  const totalHappiness = !tameHappy
    ? 0
    : critter.isAquatic && !aquaticGroomed
      ? 1
      : 4 + effectiveBonus;

  // Adult laying rate while mature (eggs/cycle/adult)
  const adultBaseEggsPerCycle = computeEggsPerCycle(
    critter,
    tameHappy,
    aquaticGroomed,
    effectiveBonus,
  );
  const adultFertilityPctPerCycle = adultBaseEggsPerCycle * 100;

  const adultLifespan = Math.max(1, lifecycle.lifespanCycles - lifecycle.babyCycles);
  // Full-lifecycle steady-state slot average: each self-replacing ranch slot spends babyCycles maturing + adultLifespan laying
  const adultFraction =
    lifecycle.lifespanCycles > 0 && lifecycle.lifespanCycles < 999
      ? adultLifespan / lifecycle.lifespanCycles
      : 1;
  const slotBaseEggsPerCycle = adultBaseEggsPerCycle * adultFraction;
  const requiredRepPerCritter =
    canLayEggs && lifecycle.lifespanCycles > 0 && lifecycle.lifespanCycles < 999
      ? 1 / lifecycle.lifespanCycles
      : 0;

  // Seaquine special mechanic: milking 100 kg Ovolene at >=75% fertility deducts 50% fertility (0.5 egg progress)
  // => 1.0 egg progress diverted to milking produces 200 kg Ovolene.
  const isSeaquine = critter.id === 'seaquine';
  let eggsPerCritterPerCycle = slotBaseEggsPerCycle;
  let seaquineOvoleneKgPerCycle = 0;

  if (isSeaquine && safeCount > 0) {
    if (seaquineMilkMode === 'full_milk') {
      eggsPerCritterPerCycle = 0;
      seaquineOvoleneKgPerCycle = safeCount * slotBaseEggsPerCycle * 200;
    } else if (seaquineMilkMode === 'sustain_milk') {
      const reservedForRep = Math.min(slotBaseEggsPerCycle, requiredRepPerCritter);
      const milkableFertility = Math.max(0, slotBaseEggsPerCycle - reservedForRep);
      eggsPerCritterPerCycle = reservedForRep;
      seaquineOvoleneKgPerCycle = safeCount * milkableFertility * 200;
    } else {
      // 'none': full breeding, 0 Ovolene
      eggsPerCritterPerCycle = slotBaseEggsPerCycle;
      seaquineOvoleneKgPerCycle = 0;
    }
  }

  const eggIntervalCycles =
    eggsPerCritterPerCycle > 0.0001 ? 1 / eggsPerCritterPerCycle : null;
  const totalEggsPerCycle = eggsPerCritterPerCycle * safeCount;

  const requiredReplacementEggsPerCycle = canLayEggs ? safeCount * requiredRepPerCritter : 0;
  const isSelfSustaining =
    canLayEggs && totalEggsPerCycle + 1e-6 >= requiredReplacementEggsPerCycle;
  const replacementEggsPerCycle = canLayEggs
    ? Math.min(totalEggsPerCycle, requiredReplacementEggsPerCycle)
    : 0;
  const excessEggsPerCycle = Math.max(0, totalEggsPerCycle - replacementEggsPerCycle);

  // Starvation-room steady-state population & passive secretions (e.g. Slogo/Glidgo Mucin in hatch_starve)
  const effectiveStarveLife = Math.min(lifecycle.lifespanCycles, lifecycle.starveCycles);
  const starvationLiveCount =
    resolvedMode === 'hatch_starve' && excessEggsPerCycle > 0
      ? excessEggsPerCycle * effectiveStarveLife
      : 0;
  const starvationEggBufferCount =
    resolvedMode === 'hatch_starve' && excessEggsPerCycle > 0
      ? excessEggsPerCycle * lifecycle.incubationCycles
      : 0;
  const starvationTotalPeakCount = starvationLiveCount + starvationEggBufferCount;
  const starvationPassiveOutput: StarvationPassiveOutputSummary | null =
    resolvedMode === 'hatch_starve' &&
    lifecycle.starvationPassiveOutput &&
    starvationLiveCount > 0.01
      ? {
          materialId: lifecycle.starvationPassiveOutput.materialId,
          amountPerCycle: starvationLiveCount * lifecycle.starvationPassiveOutput.amountPerCycle,
          perCritterRate: lifecycle.starvationPassiveOutput.amountPerCycle,
          note: lifecycle.starvationPassiveOutput.note,
        }
      : null;

  const tilesPerCritter = critter.tilesPerCritter;
  const maxPer96Room = tilesPerCritter > 0 ? Math.max(1, Math.floor(96 / tilesPerCritter)) : 99;
  const totalTilesNeeded = safeCount * tilesPerCritter;
  const roomsNeeded96 =
    safeCount > 0 && tilesPerCritter > 0 ? Math.ceil(safeCount / maxPer96Room) : 0;

  const eggMassKg = getCritterEggMassKg(critter);
  const meatMaterialId: 'meat' | 'pacu_fillet' | 'tough_meat' =
    critter.meatType === 'pacu_fillet'
      ? 'pacu_fillet'
      : critter.meatType === 'tough_meat'
        ? 'tough_meat'
        : 'meat';

  // Hatch-all modes (hatch_drown / hatch_starve): replacement eggs replace dying adults + excess eggs hatch & die
  const hatchMeatKgPerCycle =
    totalEggsPerCycle > 0 && critter.meatKgPerDeath > 0
      ? totalEggsPerCycle * critter.meatKgPerDeath
      : 0;
  const hatchEggShellKgPerCycle =
    totalEggsPerCycle > 0 && critter.eggShellKgPerEgg > 0
      ? totalEggsPerCycle * critter.eggShellKgPerEgg
      : 0;

  // Egg-to-Omelette modes (bin_heat_omelette / crack_grill_omelette):
  // replacement eggs MUST hatch (yielding dying-adult meat + hatch shell), ONLY excess eggs yield Raw Egg + crack shell!
  const crackRawEggKgPerCycle =
    excessEggsPerCycle > 0 && eggMassKg > 0 ? excessEggsPerCycle * (eggMassKg * 0.5) : 0;
  const crackReplacementMeatKgPerCycle =
    replacementEggsPerCycle > 0 && critter.meatKgPerDeath > 0
      ? replacementEggsPerCycle * critter.meatKgPerDeath
      : 0;
  const crackEggShellKgPerCycle =
    replacementEggsPerCycle * critter.eggShellKgPerEgg + crackRawEggKgPerCycle;

  const isOmeletteMode =
    resolvedMode === 'bin_heat_omelette' || resolvedMode === 'crack_grill_omelette';
  const meatKgPerCycle = isOmeletteMode ? crackReplacementMeatKgPerCycle : hatchMeatKgPerCycle;
  const rawEggKgPerCycle = isOmeletteMode ? crackRawEggKgPerCycle : 0;
  const eggShellKgPerCycle = isOmeletteMode ? crackEggShellKgPerCycle : hatchEggShellKgPerCycle;
  const autoHeatedOmeletteKcalPerCycle =
    resolvedMode === 'bin_heat_omelette' ? rawEggKgPerCycle * 2800 : 0;

  // Pass adult laying rate to discrete simulator (it simulates babyCycles + adultLifespan explicitly!)
  const startup = simulateCritterStartupToSteadyState(
    critter,
    Math.max(1, safeCount),
    adultBaseEggsPerCycle,
    resolvedMode,
    incubationBoost,
    seaquineMilkMode,
  );

  return {
    canLayEggs,
    eggMode: resolvedMode,
    incubationBoost,
    seaquineMilkMode,
    happinessBonus: effectiveBonus,
    totalHappiness,
    adultFertilityPctPerCycle,
    lifecycle,
    drownBlockedWarning,
    eggsPerCritterPerCycle,
    eggIntervalCycles,
    totalEggsPerCycle,
    replacementEggsPerCycle,
    isSelfSustaining,
    excessEggsPerCycle,
    starvationLiveCount,
    starvationEggBufferCount,
    starvationTotalPeakCount,
    starvationPassiveOutput,
    seaquineOvoleneKgPerCycle,
    autoHeatedOmeletteKcalPerCycle,
    tilesPerCritter,
    maxPer96Room,
    totalTilesNeeded,
    roomsNeeded96,
    eggMassKg,
    meatMaterialId,
    meatKgPerCycle,
    rawEggKgPerCycle,
    eggShellKgPerCycle,
    hatchMeatKgPerCycle,
    hatchEggShellKgPerCycle,
    crackRawEggKgPerCycle,
    crackEggShellKgPerCycle,
    startup,
  };
}

export interface ProcessableByproductGroup {
  inputMaterialId: string;
  rawAmountPerCycle: number;
  activeProcessor: CritterByproductProcessor | null;
  processors: CritterByproductProcessor[];
}

export interface AppliedByproductProcessingResult {
  finalOutputs: Array<{
    materialId: string;
    amountPerCycle: number;
    sourceTag: string;
    fromProcessor?: string;
  }>;
  extraInputs: Array<{
    materialId: string;
    amountPerCycle: number;
    sourceTag: string;
  }>;
  processableGroups: ProcessableByproductGroup[];
}

/**
 * Applies any selected critter byproduct processors (e.g. Ovolene -> Caviar + Mucin,
 * Brackene -> Brackwax/Plastic + Brine, Coquina -> Pearl + Lime, Molt/Egg Shell -> Lime, etc.).
 */
export function applyCritterByproductProcessing(
  rawOutputs: Array<{ materialId: string; amountPerCycle: number; sourceTag: string }>,
  processingOptions?: Record<string, string>,
): AppliedByproductProcessingResult {
  const finalOutputs: AppliedByproductProcessingResult['finalOutputs'] = [];
  const extraInputs: AppliedByproductProcessingResult['extraInputs'] = [];
  const rawByMat = new Map<string, number>();

  for (const item of rawOutputs) {
    if (item.amountPerCycle <= 0) continue;
    rawByMat.set(item.materialId, (rawByMat.get(item.materialId) || 0) + item.amountPerCycle);

    const chosenId = processingOptions?.[item.materialId];
    const proc =
      chosenId && chosenId !== 'raw' ? BYPRODUCT_PROCESSOR_MAP[chosenId] : undefined;

    if (proc && proc.inputMaterialId === item.materialId) {
      if (proc.extraInputsPerKg) {
        for (const extra of proc.extraInputsPerKg) {
          extraInputs.push({
            materialId: extra.materialId,
            amountPerCycle: item.amountPerCycle * extra.ratio,
            sourceTag: `(${proc.station})`,
          });
        }
      }
      for (const out of proc.outputsPerKg) {
        finalOutputs.push({
          materialId: out.materialId,
          amountPerCycle: item.amountPerCycle * out.ratio,
          sourceTag: `${item.sourceTag} · ${proc.station}`,
          fromProcessor: proc.id,
        });
      }
    } else {
      finalOutputs.push({
        materialId: item.materialId,
        amountPerCycle: item.amountPerCycle,
        sourceTag: item.sourceTag,
      });
    }
  }

  const processableGroups: ProcessableByproductGroup[] = [];
  for (const [matId, amt] of rawByMat.entries()) {
    const processors = BYPRODUCT_PROCESSORS_BY_INPUT[matId];
    if (!processors || processors.length === 0) continue;
    const chosenId = processingOptions?.[matId];
    const activeProcessor =
      chosenId && chosenId !== 'raw' && BYPRODUCT_PROCESSOR_MAP[chosenId]?.inputMaterialId === matId
        ? BYPRODUCT_PROCESSOR_MAP[chosenId]
        : null;
    processableGroups.push({
      inputMaterialId: matId,
      rawAmountPerCycle: amt,
      activeProcessor,
      processors,
    });
  }

  return {
    finalOutputs,
    extraInputs,
    processableGroups,
  };
}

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

/**
 * Generate a clean, ready-to-share Markdown colony report.
 */
export function generateMarkdownReport(
  enabledDlcs: DlcId[],
  timeUnit: TimeUnit,
  duplicants: DuplicantConfig,
  buildings: BuildingEntry[],
  ranches: RanchEntry[],
  balance: ColonyBalanceResult,
  stockpiles: Record<string, number>,
): string {
  const dlcNames = DLC_LIST.filter((d) => enabledDlcs.includes(d.id))
    .map((d) => d.name)
    .join(' / ');

  const lines: string[] = [
    `# 缺氧 ONI U60 殖民地配比与数值报告`,
    ``,
    `- **启用版本/DLC**: ${dlcNames}`,
    `- **显示单位**: ${timeUnit === 'kg_per_cycle' ? 'kg/周期 (600s)' : 'g/秒'}`,
    `- **人口配置**: 普通复制人 ${duplicants.normalCount} 名 · 仿生复制人 ${duplicants.bionicCount} 名 · 飞度机器人 ${duplicants.flydoCount} 台`,
    `- **净电力**: ${balance.netPowerW >= 0 ? '+' : ''}${Math.round(balance.netPowerW)} W (发电 ${Math.round(balance.powerProducedW)} W / 耗电 ${Math.round(balance.powerConsumedW)} W)`,
    `- **净产热**: ${balance.netHeatKdtu >= 0 ? '+' : ''}${balance.netHeatKdtu.toFixed(1)} kDTU/s`,
    ``,
    `## 1. 物质收支汇总`,
    `| 物质 | 总产出 | 总消耗 | 净收支 | 状态 / 剩余周期 |`,
    `| :--- | ---: | ---: | ---: | :--- |`,
  ];

  for (const row of balance.rows) {
    const mat = ALL_MATERIAL_MAP[row.materialId];
    const name = mat ? mat.name : row.materialId;
    const prod = formatRate(row.producedPerCycle, row.materialId, timeUnit);
    const cons = formatRate(row.consumedPerCycle, row.materialId, timeUnit);
    const net = formatRate(row.netPerCycle, row.materialId, timeUnit, true);
    let status = '盈余';
    if (row.netPerCycle < -0.001) {
      const stock = stockpiles[row.materialId] || 0;
      const cyclesLeft = stock > 0 ? (stock / Math.abs(row.netPerCycle)).toFixed(1) : '0.0';
      status = `赤字 (余 ${cyclesLeft} 周期)`;
    } else if (Math.abs(row.netPerCycle) <= 0.001) {
      status = '平衡';
    }
    lines.push(`| ${name} | ${prod} | ${cons} | ${net} | ${status} |`);
  }

  lines.push(``, `## 2. 生产建筑清单`);
  const activeReportBldMap = getActiveBuildingMap(enabledDlcs);
  for (const b of buildings) {
    const recipe = activeReportBldMap[b.buildingId];
    if (!recipe || !enabledDlcs.includes(recipe.dlc)) continue;
    const mult = getSupportMultiplier(b);
    const supportStr = mult > 1 ? ` · U60 辅助加速 +${Math.round((mult - 1) * 100)}%` : '';
    lines.push(`- **${recipe.name}** ×${b.count} (稼动率 ${b.uptimePercent}%${supportStr})`);
  }

  if (ranches.length > 0) {
    lines.push(``, `## 3. 畜牧养殖清单`);
    for (const r of ranches) {
      const c = CRITTER_MAP[r.critterId];
      if (!c || !enabledDlcs.includes(c.dlc)) continue;
      const stateStr = c.isAquatic
        ? r.aquaticGroomed
          ? '驯化+水生梳理站'
          : r.tameHappy
            ? '驯化未梳理'
            : '野生'
        : r.tameHappy
          ? '驯化快乐'
          : '野生';
      lines.push(`- **${c.name}** ×${r.count} (${stateStr})`);
    }
  }

  return lines.join('\n');
}
