import { BUILDING_MAP } from '../data/buildings';
import { CRITTER_MAP, FOOD_RECIPES } from '../data/critters';
import { DLC_LIST, SUPPORT_TOOLS } from '../data/dlcs';
import { calculateGeyserMetrics } from '../data/geysers';
import { MATERIAL_MAP } from '../data/materials';
import {
  BuildingEntry,
  DlcId,
  DuplicantConfig,
  GeyserInstance,
  MaterialBalanceRow,
  RanchEntry,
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
  const mat = MATERIAL_MAP[materialId];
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
  const recipe = BUILDING_MAP[entry.buildingId];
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

  for (const entry of buildings) {
    const recipe = BUILDING_MAP[entry.buildingId];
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
      for (const out of diet.outputs) {
        addProduce(out.materialId, out.amountPerCycle * r.count * metabolismMult, label);
      }
      if (critter.shearingOutputs) {
        for (const sh of critter.shearingOutputs) {
          addProduce(sh.materialId, sh.amountPerCycle * r.count * metabolismMult, `${critter.name}修剪/挤奶`);
        }
      }
      const eggsPerCycle = computeEggsPerCycle(critter, r.tameHappy, r.aquaticGroomed) * r.count;
      if (eggsPerCycle > 0 && critter.meatKgPerDeath > 0) {
        const meatMatId =
          critter.meatType === 'pacu_fillet'
            ? 'pacu_fillet'
            : critter.meatType === 'tough_meat'
              ? 'tough_meat'
              : 'meat';
        addProduce(meatMatId, eggsPerCycle * critter.meatKgPerDeath, `${critter.name}产肉`);
      }
      if (eggsPerCycle > 0 && critter.eggShellKgPerEgg > 0) {
        addProduce('egg_shell', eggsPerCycle * critter.eggShellKgPerEgg, `${critter.name}蛋壳`);
      }
    }
  }

  // 6. Analyzed Geysers & Volcanoes (including Geotuner amplification & consumables)
  for (const g of geysers) {
    const metrics = calculateGeyserMetrics(g);
    if (!metrics || !enabledDlcs.includes(metrics.spec.dlc)) continue;
    const tunerTag =
      metrics.geotunerCount > 0 ? ` · ${metrics.geotunerCount}台调谐 (+${metrics.geotunerCount * 20}%)` : '';
    addProduce(
      metrics.spec.outputMaterialId,
      metrics.overallKgPerCycle,
      `${g.customLabel || metrics.spec.name}${g.count > 1 ? ` ×${g.count}` : ''}${tunerTag}`,
    );
    if (metrics.geotunerCount > 0) {
      addConsume(
        metrics.geotunerMaterialId,
        metrics.geotunerConsumedKgPerCycle,
        `${g.customLabel || metrics.spec.name} 地热调谐 ×${metrics.geotunerCount}`,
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

export interface ReverseRanchPlan {
  recipeName: string;
  targetDupes: number;
  totalKcalPerCycle: number;
  rawMeatKgPerCycle: number;
  critterName: string;
  critterCount: number;
  stablesCount96Tile: number;
  maxPerStable: number;
  dietLabel: string;
  feedSummary: string;
  livePlantDomestic: number | null;
  livePlantWild: number | null;
  livePlantName: string | null;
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
  const rawMeatKgPerCycle = (totalKcalPerCycle / 1000) * recipe.rawMeatKgPer1000Kcal;

  const eggsPerCritter = computeEggsPerCycle(critter, true, aquaticGroomed);
  const meatPerCritterPerCycle = Math.max(0.05, eggsPerCritter * critter.meatKgPerDeath);
  const critterCount = Math.ceil(rawMeatKgPerCycle / meatPerCritterPerCycle);
  const maxPerStable = Math.max(1, Math.floor(96 / critter.tilesPerCritter));
  const stablesCount96Tile = Math.ceil(critterCount / maxPerStable);
  const metMult = computeCritterMetabolismMult(critter.isAquatic, true, aquaticGroomed);

  const byproducts: Array<{ materialId: string; amountPerCycle: number }> = [];
  for (const o of diet.outputs) {
    byproducts.push({
      materialId: o.materialId,
      amountPerCycle: o.amountPerCycle * critterCount * metMult,
    });
  }
  if (critter.eggShellKgPerEgg > 0) {
    byproducts.push({
      materialId: 'egg_shell',
      amountPerCycle: eggsPerCritter * critterCount * critter.eggShellKgPerEgg,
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
    const mat = MATERIAL_MAP[diet.input.materialId];
    const totalFeed = diet.input.amountPerCycle * critterCount * metMult;
    feedSummary = `${mat?.name || diet.input.materialId} ${totalFeed.toFixed(1)} kg/周期`;
  }

  return {
    recipeName: recipe.name,
    targetDupes,
    totalKcalPerCycle,
    rawMeatKgPerCycle,
    critterName: critter.name,
    critterCount,
    stablesCount96Tile,
    maxPerStable,
    dietLabel: diet.label,
    feedSummary,
    livePlantDomestic: diet.livePlant ? Math.ceil(diet.livePlant.domesticPerCritter * critterCount * metMult) : null,
    livePlantWild: diet.livePlant ? Math.ceil(diet.livePlant.wildPerCritter * critterCount * metMult) : null,
    livePlantName: diet.livePlant ? diet.livePlant.plantName : null,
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
    const mat = MATERIAL_MAP[row.materialId];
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
  for (const b of buildings) {
    const recipe = BUILDING_MAP[b.buildingId];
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
