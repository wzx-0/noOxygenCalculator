import { ALL_BUILDING_MAP, ALL_MATERIAL_MAP, getActiveBuildingMap } from '../data/activeCatalog';
import {
  BYPRODUCT_PROCESSORS_BY_INPUT,
  BYPRODUCT_PROCESSOR_MAP,
  CRITTER_MAP,
  FOOD_RECIPES,
} from '../data/critters';
import { DLC_LIST, SUPPORT_TOOLS } from '../data/dlcs';
import { getPlantOutputMultiplier, isWildOnlyPlant } from '../data/envSpecs';
import { calculateGeyserMetrics } from '../data/geysers';
import {
  BuildingEntry,
  CritterByproductProcessor,
  CritterSpec,
  DlcId,
  DuplicantConfig,
  EggOutputMode,
  FoodRecipe,
  FoodRecipeIngredient,
  GeyserInstance,
  MaterialBalanceRow,
  PlantEntry,
  RanchEntry,
  ResourceFlow,
  TimeUnit,
} from '../types/oni';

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

export interface ColonyBalanceResult {
  rows: MaterialBalanceRow[];
  netPowerW: number;
  powerProducedW: number;
  powerConsumedW: number;
  netHeatKdtu: number;
  deficitCount: number;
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

  const addProduce = (materialId: string, amount: number, label: string) => {
    if (amount <= 0) return;
    const row = ensureRow(materialId);
    row.producedPerCycle += amount;
    row.sources.push({ label, amountPerCycle: amount });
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
    addProduce('gunk', lubePerCycle, `仿生复制人废油泥 ×${duplicants.bionicCount}`);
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
  for (const entry of buildings) {
    const recipe = activeBuildingMap[entry.buildingId];
    if (!recipe || entry.count <= 0) continue;
    if (!enabledDlcs.includes(recipe.dlc)) continue;

    const uptime = Math.max(0, Math.min(1, entry.uptimePercent / 100));
    const speedMult = getSupportMultiplier(entry);
    // Throughput scales by count * uptime * speedMult
    const flowScale = entry.count * uptime * speedMult;
    // Continuous active power/heat scales with count * uptime; when support tool speeds up batch throughput
    // for the same active uptime window, machine runs at rated powerW while processing more batches per cycle.
    // Note: if supportEnabled is on, we show both throughput increase and realistic duty power.
    const activeScale = entry.count * uptime;

    const labelSuffix =
      speedMult > 1 ? ` ×${entry.count} (+${Math.round((speedMult - 1) * 100)}%)` : ` ×${entry.count}`;
    const label = `${recipe.name}${labelSuffix}`;

    if (recipe.powerW < 0) {
      powerProducedW += Math.abs(recipe.powerW) * activeScale;
    } else if (recipe.powerW > 0) {
      powerConsumedW += recipe.powerW * activeScale;
    }

    netHeatKdtu += recipe.heatKdtu * activeScale;

    for (const inp of recipe.inputs) {
      addConsume(inp.materialId, inp.amountPerCycle * flowScale, label);
    }
    for (const out of recipe.outputs) {
      addProduce(out.materialId, out.amountPerCycle * flowScale, label);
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
        addConsume(
          diet.livePlant.plantFertilizer.materialId,
          diet.livePlant.plantFertilizer.amountPerCycle * plantsNeeded,
          `${diet.livePlant.plantName}施肥 (${plantsNeeded}株)`,
        );
      }
      const metrics = computeCritterEggAndSpaceMetrics(
        critter,
        r.count,
        r.tameHappy,
        r.aquaticGroomed,
        r.eggMode,
      );
      if (metrics.meatKgPerCycle > 0) {
        addProduce(metrics.meatMaterialId, metrics.meatKgPerCycle, `${critter.name}孵化产肉`);
      }
      if (metrics.rawEggKgPerCycle > 0) {
        addProduce('raw_egg', metrics.rawEggKgPerCycle, `${critter.name}敲蛋打蛋`);
      }

      const rawByproducts: Array<{ materialId: string; amountPerCycle: number; sourceTag: string }> = [];
      for (const out of diet.outputs) {
        rawByproducts.push({
          materialId: out.materialId,
          amountPerCycle: out.amountPerCycle * r.count * metabolismMult,
          sourceTag: label,
        });
      }
      if (critter.shearingOutputs) {
        for (const sh of critter.shearingOutputs) {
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
            metrics.eggMode === 'crack_egg' ? `${critter.name}敲蛋蛋壳` : `${critter.name}孵化蛋壳`,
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

    // 5b. Linked Plant Cultivation (Domestic 1.0x + Fertilizer / Wild 0.25x zero-fertilizer / wild_only locked natural yield)
    if (plantSpecMap && plants.length > 0) {
      for (const p of plants) {
        const spec = plantSpecMap[p.plantId];
        if (!spec || p.count <= 0 || !enabledDlcs.includes(spec.dlc)) continue;
        const wildOnly = isWildOnlyPlant(p.plantId);
        const effectiveWild = wildOnly || p.wild;
        const mult = getPlantOutputMultiplier(p.plantId, p.wild);
        const label = `${spec.name.split('(')[0].trim()} ${wildOnly ? '仅野生' : effectiveWild ? '野生' : '培育'} ×${p.count}`;
        if (!effectiveWild) {
          for (const inp of spec.inputs) {
            addConsume(inp.materialId, inp.amountPerCycle * p.count, label);
          }
        }
        for (const out of spec.outputs) {
          addProduce(out.materialId, out.amountPerCycle * p.count * mult, label);
        }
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
    if (metrics.overallKgPerCycle > 0) {
      addProduce(
        metrics.spec.outputMaterialId,
        metrics.overallKgPerCycle,
        `${baseLabel}${metrics.spec.twoStageDrill ? ' (第1段喷发)' : ''}${tunerTag}`,
      );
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
): number {
  if (critter.isAquatic) {
    if (tameHappy && aquaticGroomed) return critter.eggsPerCycleHappy;
    if (tameHappy) return critter.eggsPerCycleHappy * 0.45;
    return critter.eggsPerCycleWild;
  }
  return tameHappy ? critter.eggsPerCycleHappy : critter.eggsPerCycleWild;
}

export interface CritterEggAndSpaceMetrics {
  canLayEggs: boolean;
  eggMode: EggOutputMode;
  eggsPerCritterPerCycle: number;
  /** Cycles per egg for 1 critter (null if non-egg-laying) */
  eggIntervalCycles: number | null;
  totalEggsPerCycle: number;
  tilesPerCritter: number;
  maxPer96Room: number;
  totalTilesNeeded: number;
  roomsNeeded96: number;
  eggMassKg: number;
  meatMaterialId: 'meat' | 'pacu_fillet' | 'tough_meat';
  meatKgPerCycle: number;
  rawEggKgPerCycle: number;
  eggShellKgPerCycle: number;
  /** Side-by-side comparison yields for Hatch vs Crack Egg */
  hatchMeatKgPerCycle: number;
  hatchEggShellKgPerCycle: number;
  crackRawEggKgPerCycle: number;
  crackEggShellKgPerCycle: number;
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
): CritterEggAndSpaceMetrics {
  const safeCount = Math.max(0, count);
  const canLayEggs = critter.eggsPerCycleHappy > 0;
  const resolvedMode: EggOutputMode =
    canLayEggs && eggMode === 'crack_egg' ? 'crack_egg' : 'hatch_meat';

  const eggsPerCritterPerCycle = computeEggsPerCycle(critter, tameHappy, aquaticGroomed);
  const eggIntervalCycles =
    eggsPerCritterPerCycle > 0.0001 ? 1 / eggsPerCritterPerCycle : null;
  const totalEggsPerCycle = eggsPerCritterPerCycle * safeCount;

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

  const hatchMeatKgPerCycle =
    totalEggsPerCycle > 0 && critter.meatKgPerDeath > 0
      ? totalEggsPerCycle * critter.meatKgPerDeath
      : 0;
  const hatchEggShellKgPerCycle =
    totalEggsPerCycle > 0 && critter.eggShellKgPerEgg > 0
      ? totalEggsPerCycle * critter.eggShellKgPerEgg
      : 0;

  // Egg Cracker splits egg mass 50% Raw Egg + 50% Egg Shell
  const crackRawEggKgPerCycle =
    totalEggsPerCycle > 0 && eggMassKg > 0 ? totalEggsPerCycle * (eggMassKg * 0.5) : 0;
  const crackEggShellKgPerCycle = crackRawEggKgPerCycle;

  return {
    canLayEggs,
    eggMode: resolvedMode,
    eggsPerCritterPerCycle,
    eggIntervalCycles,
    totalEggsPerCycle,
    tilesPerCritter,
    maxPer96Room,
    totalTilesNeeded,
    roomsNeeded96,
    eggMassKg,
    meatMaterialId,
    meatKgPerCycle: resolvedMode === 'hatch_meat' ? hatchMeatKgPerCycle : 0,
    rawEggKgPerCycle: resolvedMode === 'crack_egg' ? crackRawEggKgPerCycle : 0,
    eggShellKgPerCycle:
      resolvedMode === 'crack_egg' ? crackEggShellKgPerCycle : hatchEggShellKgPerCycle,
    hatchMeatKgPerCycle,
    hatchEggShellKgPerCycle,
    crackRawEggKgPerCycle,
    crackEggShellKgPerCycle,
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

export interface ReverseRanchPlan {
  recipeName: string;
  targetDupes: number;
  totalKcalPerCycle: number;
  rawMeatKgPerCycle: number;
  primaryMaterialId: FoodRecipe['primaryMaterialId'];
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
  otherRecipeIngredients: Array<{
    materialId: string;
    requiredPerCycle: number;
    unitLabel: FoodRecipeIngredient['unitLabel'];
    role: FoodRecipeIngredient['role'];
    intermediateLabel?: string;
    note?: string;
  }>;
  byproducts: Array<{ materialId: string; amountPerCycle: number }>;
  note?: string;
}

export function computeReverseRanchPlan(
  targetDupes: number,
  recipeId: string,
  aquaticGroomed: boolean,
): ReverseRanchPlan | null {
  const recipe = FOOD_RECIPES.find((r) => r.id === recipeId);
  if (!recipe) return null;
  const critter = CRITTER_MAP[recipe.recommendedCritterId];
  if (!critter) return null;
  const diet = critter.diets[0];
  const totalKcalPerCycle = Math.max(1, targetDupes) * 1000;
  const portionsPerCycle = totalKcalPerCycle / recipe.kcalPerUnit;
  const rawMeatKgPerCycle = portionsPerCycle * recipe.primaryAmountPerUnit;

  const isEggRecipe = recipe.primaryMaterialId === 'raw_egg';
  const eggMode: EggOutputMode = isEggRecipe ? 'crack_egg' : 'hatch_meat';
  const perOneMetrics = computeCritterEggAndSpaceMetrics(
    critter,
    1,
    true,
    aquaticGroomed,
    eggMode,
  );
  const primaryPerCritterPerCycle = Math.max(
    0.05,
    isEggRecipe ? perOneMetrics.rawEggKgPerCycle : perOneMetrics.meatKgPerCycle,
  );
  const critterCount = Math.ceil(rawMeatKgPerCycle / primaryPerCritterPerCycle);
  const groupMetrics = computeCritterEggAndSpaceMetrics(
    critter,
    critterCount,
    true,
    aquaticGroomed,
    eggMode,
  );
  const maxPerStable = groupMetrics.maxPer96Room;
  const stablesCount96Tile = groupMetrics.roomsNeeded96;
  const metMult = computeCritterMetabolismMult(critter.isAquatic, true, aquaticGroomed);

  const byproducts: Array<{ materialId: string; amountPerCycle: number }> = [];
  for (const o of diet.outputs) {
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
      byproducts.push({
        materialId: s.materialId,
        amountPerCycle: s.amountPerCycle * critterCount * metMult,
      });
    }
  }

  let feedSummary = diet.label;
  if (diet.input) {
    const mat = ALL_MATERIAL_MAP[diet.input.materialId];
    const totalFeed = diet.input.amountPerCycle * critterCount * metMult;
    feedSummary = `${mat?.name || diet.input.materialId} ${totalFeed.toFixed(1)} kg/周期`;
  }

  const otherRecipeIngredients = recipe.otherIngredients.map((ing) => ({
    materialId: ing.materialId,
    requiredPerCycle: portionsPerCycle * ing.amountPerUnit,
    unitLabel: ing.unitLabel,
    role: ing.role,
    intermediateLabel: ing.intermediateLabel,
    note: ing.note,
  }));

  return {
    recipeName: recipe.name,
    targetDupes,
    totalKcalPerCycle,
    rawMeatKgPerCycle,
    primaryMaterialId: recipe.primaryMaterialId,
    eggMode,
    portionsPerCycle,
    critterName: critter.name,
    critterCount,
    tilesPerCritter: groupMetrics.tilesPerCritter,
    totalTilesNeeded: groupMetrics.totalTilesNeeded,
    stablesCount96Tile,
    maxPerStable,
    eggIntervalCycles: groupMetrics.eggIntervalCycles,
    totalEggsPerCycle: groupMetrics.totalEggsPerCycle,
    dietLabel: diet.label,
    feedSummary,
    livePlantDomestic: diet.livePlant ? Math.ceil(diet.livePlant.domesticPerCritter * critterCount * metMult) : null,
    livePlantWild: diet.livePlant ? Math.ceil(diet.livePlant.wildPerCritter * critterCount * metMult) : null,
    livePlantName: diet.livePlant ? diet.livePlant.plantName : null,
    otherRecipeIngredients,
    byproducts,
    note: recipe.plantSupplementNote || critter.u60Note,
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
