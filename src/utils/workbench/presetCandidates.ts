import { ALL_MATERIAL_MAP, getActiveBuildings } from '../../data/activeCatalog';
import { CRITTERS } from '../../data/critters';
import { WIKI_PLANTS } from '../../data/wikiGraph';
import type { DlcId, PresetFlowDirection, TimeUnit } from '../../types/oni';
import { computeCritterEggAndSpaceMetrics } from '../calc/critterMetrics';
import { computePlantEffectiveRates } from '../plantGrowth';

export type PresetUnitKind = 'building' | 'critter' | 'plant';

export interface PresetUnitCandidate {
  key: string;
  kind: PresetUnitKind;
  id: string;
  name: string;
  subtitle: string;
  dlc: DlcId;
  /** Matched rate per 1 unit per cycle in canonical material units */
  ratePerUnitPerCycle: number;
  /** Suggested count to match targetPerCycle (at least 1) */
  suggestedCount: number;
  /** Building-specific metadata */
  powerW?: number;
  isMultiIoForDirection?: boolean;
  /** Critter-specific metadata */
  dietId?: string;
  dietLabel?: string;
  /** Plant-specific metadata */
  wildOnly?: boolean;
}

export function isMassMaterial(materialId: string): boolean {
  const ut = ALL_MATERIAL_MAP[materialId]?.unitType;
  return !ut || ut === 'mass';
}

export function getPresetUnitLabel(materialId: string, timeUnit: TimeUnit): string {
  const mat = ALL_MATERIAL_MAP[materialId];
  if (mat?.unitType === 'power_bank') return '块/周期';
  if (mat?.unitType === 'radbolt') return '颗/周期';
  if (mat?.unitType === 'kcal') return 'kcal/周期';
  if (mat?.unitType === 'unit') return '个/周期';
  return timeUnit === 'g_per_sec' ? 'g/s' : 'kg/周期';
}

export function presetAmountToDisplay(
  amountPerCycle: number,
  materialId: string,
  timeUnit: TimeUnit,
): number {
  if (!Number.isFinite(amountPerCycle)) return 0;
  if (timeUnit === 'g_per_sec' && isMassMaterial(materialId)) {
    return Number(((amountPerCycle * 1000) / 600).toFixed(2));
  }
  return Number(amountPerCycle.toFixed(2));
}

export function displayToPresetAmount(
  displayValue: number,
  materialId: string,
  timeUnit: TimeUnit,
): number {
  if (!Number.isFinite(displayValue) || displayValue < 0) return 0;
  if (timeUnit === 'g_per_sec' && isMassMaterial(materialId)) {
    return (displayValue * 600) / 1000;
  }
  return displayValue;
}

/**
 * Find matching non-logistics Buildings, Critters, and Plants that consume (for preset 'input')
 * or produce (for preset 'output') a specific material.
 */
export function findPresetFlowCandidates(
  direction: PresetFlowDirection,
  materialId: string,
  targetPerCycle: number,
  enabledDlcs?: DlcId[],
): PresetUnitCandidate[] {
  if (!materialId) return [];
  const enabledSet = enabledDlcs ? new Set<DlcId>(['base', ...enabledDlcs]) : null;
  const target = Math.max(0, targetPerCycle || 0);
  const calcCount = (rate: number) =>
    target > 0 && rate > 1e-6 ? Math.max(1, Math.ceil(target / rate - 1e-6)) : 1;

  const buildings: PresetUnitCandidate[] = [];
  for (const b of getActiveBuildings(enabledDlcs)) {
    if (b.logisticsSpec) continue;
    if (enabledSet && !enabledSet.has(b.dlc)) continue;
    const ios = direction === 'input' ? b.inputs : b.outputs;
    let rate = 0;
    for (const io of ios) {
      if (io.materialId === materialId && io.amountPerCycle > 0) {
        rate += io.amountPerCycle;
      }
    }
    if (rate <= 1e-6) continue;
    const powerTag =
      b.powerW < 0
        ? `发电 ${Math.abs(b.powerW)}W`
        : b.powerW > 0
          ? `耗电 ${b.powerW}W`
          : '零耗电';
    buildings.push({
      key: `bld:${b.id}`,
      kind: 'building',
      id: b.id,
      name: b.name,
      subtitle: b.recipeLabel ? `${b.recipeLabel} · ${powerTag}` : powerTag,
      dlc: b.dlc,
      ratePerUnitPerCycle: rate,
      suggestedCount: calcCount(rate),
      powerW: b.powerW,
      isMultiIoForDirection: ios.length > 1,
    });
  }
  buildings.sort((a, b) => b.ratePerUnitPerCycle - a.ratePerUnitPerCycle);

  const critters: PresetUnitCandidate[] = [];
  for (const c of CRITTERS) {
    if (enabledSet && !enabledSet.has(c.dlc)) continue;
    if (direction === 'input') {
      for (const diet of c.diets) {
        if (diet.input && diet.input.materialId === materialId && diet.input.amountPerCycle > 0) {
          const rate = diet.input.amountPerCycle;
          critters.push({
            key: `crt:${c.id}:${diet.id}`,
            kind: 'critter',
            id: c.id,
            name: c.name,
            subtitle: `食谱：${diet.label}`,
            dlc: c.dlc,
            ratePerUnitPerCycle: rate,
            suggestedCount: calcCount(rate),
            dietId: diet.id,
            dietLabel: diet.label,
          });
        }
      }
    } else {
      const metrics = computeCritterEggAndSpaceMetrics(
        c,
        1,
        true,
        Boolean(c.isAquatic),
        'hatch_meat',
      );
      let passiveRate = 0;
      if (c.shearingOutputs) {
        for (const sh of c.shearingOutputs) {
          if (sh.materialId !== materialId) continue;
          if (c.id === 'seaquine' && sh.materialId === 'ovolene') {
            passiveRate += metrics.seaquineOvoleneKgPerCycle;
          } else if (sh.amountPerCycle > 0) {
            passiveRate += sh.amountPerCycle;
          }
        }
      }
      if (metrics.meatKgPerCycle > 0 && metrics.meatMaterialId === materialId) {
        passiveRate += metrics.meatKgPerCycle;
      }
      if (metrics.eggShellKgPerCycle > 0 && materialId === 'egg_shell') {
        passiveRate += metrics.eggShellKgPerCycle;
      }
      if (
        metrics.starvationPassiveOutput &&
        metrics.starvationPassiveOutput.materialId === materialId &&
        metrics.starvationPassiveOutput.amountPerCycle > 0
      ) {
        passiveRate += metrics.starvationPassiveOutput.amountPerCycle;
      }

      let matchedDietSpecific = false;
      for (const diet of c.diets) {
        let dietOut = 0;
        for (const out of diet.outputs) {
          if (out.materialId === materialId && out.amountPerCycle > 0) {
            dietOut += out.amountPerCycle;
          }
        }
        if (dietOut > 1e-6) {
          matchedDietSpecific = true;
          const totalRate = dietOut + passiveRate;
          critters.push({
            key: `crt:${c.id}:${diet.id}`,
            kind: 'critter',
            id: c.id,
            name: c.name,
            subtitle: `食谱：${diet.label}`,
            dlc: c.dlc,
            ratePerUnitPerCycle: totalRate,
            suggestedCount: calcCount(totalRate),
            dietId: diet.id,
            dietLabel: diet.label,
          });
        }
      }
      if (!matchedDietSpecific && passiveRate > 1e-6 && c.diets[0]) {
        const d0 = c.diets[0];
        critters.push({
          key: `crt:${c.id}:${d0.id}`,
          kind: 'critter',
          id: c.id,
          name: c.name,
          subtitle: `养殖副产/修剪 · 默认食谱：${d0.label}`,
          dlc: c.dlc,
          ratePerUnitPerCycle: passiveRate,
          suggestedCount: calcCount(passiveRate),
          dietId: d0.id,
          dietLabel: d0.label,
        });
      }
    }
  }
  critters.sort((a, b) => b.ratePerUnitPerCycle - a.ratePerUnitPerCycle);

  const plants: PresetUnitCandidate[] = [];
  for (const p of WIKI_PLANTS) {
    if (enabledSet && !enabledSet.has(p.dlc)) continue;
    const rates = computePlantEffectiveRates(p, { count: 1, wild: false });
    const list = direction === 'input' ? rates.inputs : rates.outputs;
    let rate = 0;
    for (const io of list) {
      if (io.materialId === materialId && io.amountPerCycle > 0) {
        rate += io.amountPerCycle;
      }
    }
    if (rate <= 1e-6) continue;
    plants.push({
      key: `plt:${p.id}`,
      kind: 'plant',
      id: p.id,
      name: p.name,
      subtitle: `${rates.wildOnly ? '仅野生' : '人工培育'} · ${p.enName}`,
      dlc: p.dlc,
      ratePerUnitPerCycle: rate,
      suggestedCount: calcCount(rate),
      wildOnly: rates.wildOnly,
    });
  }
  plants.sort((a, b) => b.ratePerUnitPerCycle - a.ratePerUnitPerCycle);

  return [...buildings, ...critters, ...plants];
}
