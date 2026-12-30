import { ALL_MATERIAL_MAP, getActiveBuildingMap } from '../../data/activeCatalog';
import { CRITTER_MAP } from '../../data/critters';
import { DLC_LIST } from '../../data/dlcs';
import type {
  BuildingEntry,
  DlcId,
  DuplicantConfig,
  RanchEntry,
  TimeUnit,
} from '../../types/oni';
import type { ColonyBalanceResult } from './colonyBalance';
import { formatRate, getSupportMultiplier } from './recipeResolver';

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
    lines.push(`- **${recipe.name}** ×${b.count} (运行效率 ${b.uptimePercent}%${supportStr})`);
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
