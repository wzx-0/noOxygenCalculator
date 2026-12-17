import {
  getLoadedPackGeysers,
  getLoadedPackMaterials,
  subscribeContentPacks,
} from './contentPackRegistry';
import { MATERIAL_MAP } from './materials';
import { SHARED_CATALOG } from './sharedCatalog';
import { FissureStageMode, GeyserInstance, GeyserSpec, MaterialItem } from '../types/oni';

const COMBINED_MATERIAL_MAP: Record<string, MaterialItem> = { ...MATERIAL_MAP };

export const GEYSERS: GeyserSpec[] = SHARED_CATALOG.geysers;

export const GEYSER_MAP: Record<string, GeyserSpec> = Object.fromEntries(
  GEYSERS.map((g) => [g.id, g]),
);

const COMBINED_GEYSER_MAP: Record<string, GeyserSpec> = { ...GEYSER_MAP };

function syncCombinedGeyserMaps() {
  for (const k of Object.keys(COMBINED_MATERIAL_MAP)) {
    if (!(k in MATERIAL_MAP)) delete COMBINED_MATERIAL_MAP[k];
  }
  for (const m of getLoadedPackMaterials()) {
    COMBINED_MATERIAL_MAP[m.id] = m;
  }
  for (const k of Object.keys(COMBINED_GEYSER_MAP)) {
    if (!(k in GEYSER_MAP)) delete COMBINED_GEYSER_MAP[k];
  }
  for (const g of getLoadedPackGeysers()) {
    COMBINED_GEYSER_MAP[g.id] = g;
  }
}

subscribeContentPacks(syncCombinedGeyserMaps);
syncCombinedGeyserMaps();

export interface GeyserCalcMetrics {
  spec: GeyserSpec;
  activeAvgGs: number;
  overallAvgGs: number;
  overallKgPerCycle: number;
  dormantCycles: number;
  dormancyBufferKg: number;
  reservoirsNeeded: number;
  reservoirTypeLabel: string;
  /** Geotuner amplification fields (0..5 tuners, +20% mass each, up to 2.0x) */
  geotunerCount: number;
  boostMultiplier: number;
  tunedTempC: number;
  geotunerMaterialId: string;
  geotunerConsumedKgPerCycle: number;
  geotunerPowerW: number;
  /** Thermal power released when cooled to 125°C (for hot/geotuned vents > 130°C) in kDTU/s */
  extractableHeatKdtu: number;
  /** Estimated Steam Turbine power (W) from heat extraction */
  estimatedTurbineW: number;
  /** Geotuned phase-change outputs (e.g. Salt Water >=102.7°C -> 93% Steam + 7% Salt) */
  phaseChanged: boolean;
  phaseChangeNote?: string;
  effectiveOutputs: Array<{ materialId: string; amountPerCycle: number }>;
  /** Two-stage fissure metrics (e.g. Thermal Gas Fissure: Stage 1 Natural Gas + Stage 2 Marine Drill Sulfur) */
  fissureStageMode?: FissureStageMode;
  secondaryOutputMaterialId?: string;
  secondaryOutputKgPerCycle: number;
  drillInputMaterialId?: string;
  drillInputKgPerCycle: number;
  drillAvgPowerW: number;
  drillPeakPowerW: number;
}

export function resolveGeyserPhaseOutputs(
  outputMaterialId: string,
  tunedTempC: number,
  overallKgPerCycle: number,
): {
  phaseChanged: boolean;
  phaseChangeNote?: string;
  outputs: Array<{ materialId: string; amountPerCycle: number }>;
} {
  if (overallKgPerCycle <= 0) {
    return { phaseChanged: false, outputs: [] };
  }
  if (outputMaterialId === 'salt_water' && tunedTempC >= 102.7) {
    return {
      phaseChanged: true,
      phaseChangeNote: `调谐后 ${tunedTempC}°C 超过盐水沸点 (99.7°C)，直出 93% 蒸汽 + 7% 盐`,
      outputs: [
        { materialId: 'steam', amountPerCycle: overallKgPerCycle * 0.93 },
        { materialId: 'salt', amountPerCycle: overallKgPerCycle * 0.07 },
      ],
    };
  }
  if (outputMaterialId === 'brine' && tunedTempC >= 105.8) {
    return {
      phaseChanged: true,
      phaseChangeNote: `调谐后 ${tunedTempC}°C 超过浓盐水沸点 (102.8°C)，直出 70% 蒸汽 + 30% 盐`,
      outputs: [
        { materialId: 'steam', amountPerCycle: overallKgPerCycle * 0.7 },
        { materialId: 'salt', amountPerCycle: overallKgPerCycle * 0.3 },
      ],
    };
  }
  if (outputMaterialId === 'polluted_water' && tunedTempC >= 122.4) {
    return {
      phaseChanged: true,
      phaseChangeNote: `调谐后 ${tunedTempC}°C 超过污染水沸点 (119.4°C)，直出 99% 蒸汽 + 1% 泥土`,
      outputs: [
        { materialId: 'steam', amountPerCycle: overallKgPerCycle * 0.99 },
        { materialId: 'dirt', amountPerCycle: overallKgPerCycle * 0.01 },
      ],
    };
  }
  if (outputMaterialId === 'water' && tunedTempC >= 102.4) {
    return {
      phaseChanged: true,
      phaseChangeNote: `调谐后 ${tunedTempC}°C 超过清水沸点 (99.4°C)，直出 100% 蒸汽`,
      outputs: [{ materialId: 'steam', amountPerCycle: overallKgPerCycle }],
    };
  }
  if (outputMaterialId === 'polluted_brine' && tunedTempC >= 109.8) {
    return {
      phaseChanged: true,
      phaseChangeNote: `调谐后 ${tunedTempC}°C 超过污染浓盐水沸点 (106.8°C)，直出 68% 蒸汽 + 28% 盐 + 4% 污染土`,
      outputs: [
        { materialId: 'steam', amountPerCycle: overallKgPerCycle * 0.68 },
        { materialId: 'salt', amountPerCycle: overallKgPerCycle * 0.28 },
        { materialId: 'polluted_dirt', amountPerCycle: overallKgPerCycle * 0.04 },
      ],
    };
  }
  if (outputMaterialId === 'liquid_co2' && tunedTempC >= -45.15) {
    return {
      phaseChanged: true,
      phaseChangeNote: `调谐后 ${tunedTempC}°C 超过液态 CO₂ 沸点 (-48.2°C)，直出 100% 二氧化碳气体`,
      outputs: [{ materialId: 'carbon_dioxide', amountPerCycle: overallKgPerCycle }],
    };
  }
  if (outputMaterialId === 'crude_oil' && tunedTempC >= 402.85) {
    return {
      phaseChanged: true,
      phaseChangeNote: `调谐后 ${tunedTempC}°C 超过原油裂解点 (399.9°C)，直出 100% 石油`,
      outputs: [{ materialId: 'petroleum', amountPerCycle: overallKgPerCycle }],
    };
  }
  return {
    phaseChanged: false,
    outputs: [{ materialId: outputMaterialId, amountPerCycle: overallKgPerCycle }],
  };
}

export function getGeotunerProfile(spec: GeyserSpec): {
  materialId: string;
  tempBoostPerTunerC: number;
} {
  if (spec.category === 'water') {
    return { materialId: 'bleach_stone', tempBoostPerTunerC: 20 };
  }
  if (spec.category === 'metal_volcano') {
    return { materialId: 'phosphorite', tempBoostPerTunerC: 50 };
  }
  if (spec.category === 'volcano_oil') {
    if (spec.id === 'sulfur_geyser') {
      return { materialId: 'salt', tempBoostPerTunerC: 50 };
    }
    if (spec.id === 'leaky_oil_fissure') {
      return { materialId: 'abyssalite', tempBoostPerTunerC: 50 };
    }
    return { materialId: 'abyssalite', tempBoostPerTunerC: 75 };
  }
  // Gas vents
  if (spec.outputMaterialId === 'chlorine') {
    return { materialId: 'salt', tempBoostPerTunerC: 15 };
  }
  if (spec.outputMaterialId === 'hydrogen') {
    return { materialId: 'abyssalite', tempBoostPerTunerC: 15 };
  }
  if (spec.outputMaterialId === 'carbon_dioxide' || spec.outputMaterialId === 'liquid_co2') {
    return { materialId: 'bleach_stone', tempBoostPerTunerC: 15 };
  }
  return { materialId: 'phosphorite', tempBoostPerTunerC: 15 };
}

export function calculateGeyserMetrics(inst: GeyserInstance): GeyserCalcMetrics | null {
  const spec = COMBINED_GEYSER_MAP[inst.geyserId];
  if (!spec) return null;

  const count = Math.max(1, inst.count || 1);
  const geotunerCount = Math.max(0, Math.min(5, Math.round(inst.geotunerCount || 0)));
  const boostMultiplier = 1 + 0.2 * geotunerCount;
  const tunerProfile = getGeotunerProfile(spec);
  const tunedTempC = Number((spec.outputTempC + geotunerCount * tunerProfile.tempBoostPerTunerC).toFixed(1));

  const erPeriod = Math.max(1, inst.eruptionPeriodSec);
  const erDuty = Math.min(1, Math.max(0, inst.eruptionDurationSec / erPeriod));
  const totalPeriod = Math.max(1, inst.totalPeriodCycles);
  const actDuty = Math.min(1, Math.max(0, inst.activeCycles / totalPeriod));

  const drillSpec = spec.twoStageDrill;
  const fissureStageMode: FissureStageMode | undefined = drillSpec
    ? inst.fissureStageMode || 'dual_cycle'
    : undefined;
  const gasStageEnabled = !drillSpec || fissureStageMode !== 'drill_sulfur_only';
  const drillStageEnabled = Boolean(drillSpec && fissureStageMode !== 'gas_only');

  const rawActiveAvgGs = inst.eruptionRateGs * erDuty * count * boostMultiplier;
  const rawOverallAvgGs = rawActiveAvgGs * actDuty;
  const activeAvgGs = gasStageEnabled ? rawActiveAvgGs : 0;
  const overallAvgGs = gasStageEnabled ? rawOverallAvgGs : 0;
  const overallKgPerCycle = (overallAvgGs * 600) / 1000;
  const dormantCycles = Math.max(0, totalPeriod - inst.activeCycles);
  const dormancyBufferKg = dormantCycles * overallKgPerCycle;

  // Geotuner consumes 50 g/s (= 30 kg/cycle continuous) ONLY while the target geyser is erupting
  const geotunerConsumedKgPerCycle = gasStageEnabled
    ? 30 * erDuty * actDuty * geotunerCount * count
    : 0;
  const geotunerPowerW = gasStageEnabled ? 120 * geotunerCount * count : 0;

  // Two-stage drill metrics (Stage 2: Ocean/Marine Drill clearing sulfur blockage)
  const perFissureDrillOut =
    inst.drillOutputKgPerCycle !== undefined
      ? Math.max(0, inst.drillOutputKgPerCycle)
      : drillSpec?.defaultDrillOutputKgPerCycle || 0;
  const perFissureDrillIn =
    inst.drillInputKgPerCycle !== undefined
      ? Math.max(0, inst.drillInputKgPerCycle)
      : drillSpec?.defaultDrillInputKgPerCycle || 0;
  const secondaryOutputMaterialId = drillSpec?.drillOutputMaterialId;
  const secondaryOutputKgPerCycle = drillStageEnabled ? perFissureDrillOut * count : 0;
  const drillInputMaterialId = drillSpec?.drillInputMaterialId;
  const drillInputKgPerCycle = drillStageEnabled ? perFissureDrillIn * count : 0;
  const drillPeakPowerW = drillStageEnabled && drillSpec ? drillSpec.drillPeakPowerW * count : 0;
  const drillAvgPowerW =
    drillStageEnabled && drillSpec
      ? Math.round(
          drillSpec.drillPeakPowerW *
            (fissureStageMode === 'drill_sulfur_only' ? 1.0 : drillSpec.defaultDrillDutyFraction) *
            count,
        )
      : 0;

  const phaseRes = resolveGeyserPhaseOutputs(spec.outputMaterialId, tunedTempC, overallKgPerCycle);

  const mat = COMBINED_MATERIAL_MAP[spec.outputMaterialId];
  let reservoirCapKg = 5000;
  let reservoirTypeLabel = '储液库 (5t/座)';
  if (
    mat?.state === 'gas' ||
    (phaseRes.phaseChanged &&
      phaseRes.outputs.some((o) => o.materialId === 'steam' || o.materialId === 'carbon_dioxide'))
  ) {
    reservoirCapKg = 1000;
    reservoirTypeLabel = phaseRes.outputs.some((o) => o.materialId === 'steam')
      ? '蒸汽室/涡轮直排'
      : '储气库 (1t/座)';
  } else if (mat?.state === 'solid' || spec.category === 'metal_volcano') {
    reservoirCapKg = 20000;
    reservoirTypeLabel = '存储箱 (20t/座)';
  }
  const reservoirsNeeded = dormancyBufferKg > 0 ? Math.ceil(dormancyBufferKg / reservoirCapKg) : 0;

  // Extractable thermal energy for Steam Turbines (877.59 kDTU/s -> 850 W)
  const steamOut = phaseRes.outputs.find((o) => o.materialId === 'steam');
  let extractableHeatKdtu = 0;
  let estimatedTurbineW = 0;
  if (steamOut && steamOut.amountPerCycle > 0 && tunedTempC >= 125) {
    // Steam enters Steam Turbine >= 125°C and condenses to 95°C Water (SHC = 4.179)
    const steamGs = (steamOut.amountPerCycle * 1000) / 600;
    extractableHeatKdtu = (steamGs * 4.179 * (tunedTempC - 95)) / 1000;
    const rawPowerW = (extractableHeatKdtu / STEAM_TURBINE_MAX_HEAT_KDTU) * 850;
    // Each turbine handles 2 kg/s max (850 W cap per 2 kg/s when T > 200°C)
    const maxCapW = (steamGs / 2000) * 850;
    estimatedTurbineW = tunedTempC > 200 ? Math.min(rawPowerW, maxCapW) : rawPowerW;
  } else {
    const shc = mat?.shc || 0.45;
    const deltaT = tunedTempC > 130 ? tunedTempC - 125 : 0;
    extractableHeatKdtu = (overallAvgGs * shc * deltaT) / 1000;
    estimatedTurbineW =
      extractableHeatKdtu > 0 ? (extractableHeatKdtu / STEAM_TURBINE_MAX_HEAT_KDTU) * 850 : 0;
  }

  return {
    spec,
    activeAvgGs,
    overallAvgGs,
    overallKgPerCycle,
    dormantCycles,
    dormancyBufferKg,
    reservoirsNeeded,
    reservoirTypeLabel,
    geotunerCount,
    boostMultiplier,
    tunedTempC,
    geotunerMaterialId: tunerProfile.materialId,
    geotunerConsumedKgPerCycle,
    geotunerPowerW,
    extractableHeatKdtu,
    estimatedTurbineW,
    phaseChanged: phaseRes.phaseChanged,
    phaseChangeNote: phaseRes.phaseChangeNote,
    effectiveOutputs: phaseRes.outputs,
    fissureStageMode,
    secondaryOutputMaterialId,
    secondaryOutputKgPerCycle,
    drillInputMaterialId,
    drillInputKgPerCycle,
    drillAvgPowerW,
    drillPeakPowerW,
  };
}

export function createDefaultGeyserInstance(
  geyserId: string,
  customLabel?: string,
  geotunerCount = 0,
): GeyserInstance {
  const spec = COMBINED_GEYSER_MAP[geyserId] || GEYSERS[0];
  return {
    instanceId: `gey-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    geyserId: spec.id,
    customLabel: customLabel || spec.name,
    count: 1,
    eruptionRateGs: spec.defaultEruptionRateGs,
    eruptionDurationSec: spec.defaultEruptionDurationSec,
    eruptionPeriodSec: spec.defaultEruptionPeriodSec,
    activeCycles: spec.defaultActiveCycles,
    totalPeriodCycles: spec.defaultTotalPeriodCycles,
    geotunerCount,
    ...(spec.twoStageDrill
      ? {
          fissureStageMode: 'dual_cycle' as FissureStageMode,
          drillOutputKgPerCycle: spec.twoStageDrill.defaultDrillOutputKgPerCycle,
          drillInputKgPerCycle: spec.twoStageDrill.defaultDrillInputKgPerCycle,
        }
      : {}),
  };
}

export const COOLING_TARGET_PRESETS = [30, 45, 95, 125] as const;
export const DEFAULT_COOLING_TARGET_TEMP_C = 35;
export const HOT_SOURCE_THRESHOLD_C = 60;
/** Single 200°C Steam Turbine max heat deletion (2 kg/s * 4.179 * 105°C = 877.59 kDTU/s, 850 W) */
export const STEAM_TURBINE_MAX_HEAT_KDTU = 877.59;
/** Single 200°C Steam Turbine self-heat from SteamTurbine.cs (4 + 10% * 877.59 = 91.759 kDTU/s) */
export const STEAM_TURBINE_SELF_HEAT_KDTU = 4 + 0.1 * STEAM_TURBINE_MAX_HEAT_KDTU;
/** Net external heat deletion per 200°C Steam Turbine in closed AT+ST loop (877.59 - 91.759 = 785.831 kDTU/s) */
export const STEAM_TURBINE_NET_HEAT_KDTU =
  STEAM_TURBINE_MAX_HEAT_KDTU - STEAM_TURBINE_SELF_HEAT_KDTU;
/** Single Polluted Water / Water Thermo Aquatuner heat transfer (10 kg/s * 4.179 * 14°C = 585.06 kDTU/s, 1200 W) */
export const AQUATUNER_PWATER_HEAT_KDTU = 585.06;

export interface CoolingHeatItem {
  sourceKind: 'building' | 'geyser' | 'coolant';
  sourceId: string;
  sourceName: string;
  materialId: string;
  amountPerCycle: number;
  massGs: number;
  shc: number;
  outputTempC: number;
  targetTempC: number;
  /** Total sensible / coolant heat rejection (kDTU/s) */
  heatKdtu: number;
  /** Portion above 125°C (or refinery coolant heat) directly absorbed by steam chamber (kDTU/s) */
  highTempHeatKdtu: number;
  /** Portion below 125°C requiring Aquatuner active cooling loop (kDTU/s) */
  lowTempHeatKdtu: number;
}

export interface ModuleCoolingAnalysis {
  targetTempC: number;
  hasHotSources: boolean;
  totalHeatKdtu: number;
  highTempHeatKdtu: number;
  lowTempHeatKdtu: number;
  /** Portion of totalHeatKdtu from Metal Refinery / Arc Furnace circulating coolant (kDTU/s) */
  coolantHeatKdtu: number;
  /** Self-heat generated by the recommended Steam Turbines (4 + 10% absorbed, kDTU/s) */
  turbineSelfHeatKdtu: number;
  /** Total Aquatuner load including low-temp product cooling + turbine self-heat cooling (kDTU/s) */
  aquatunerLoadKdtu: number;
  exactTurbines: number;
  recommendedTurbines: number;
  estimatedTurbinePowerW: number;
  exactAquatuners: number;
  recommendedAquatuners: number;
  existingTurbines: number;
  existingAquatuners: number;
  /** True when the module produces open steam (e.g. Steam Vent, geotuned boiling geyser, boiler) so adding a Steam Turbine should condense steam into 95°C water */
  hasOpenSteamSource?: boolean;
  items: CoolingHeatItem[];
}

export function buildCoolingHeatItem(params: {
  sourceKind: 'building' | 'geyser';
  sourceId: string;
  sourceName: string;
  materialId: string;
  amountPerCycle: number;
  outputTempC: number;
  targetTempC: number;
  shcOverride?: number;
}): CoolingHeatItem | null {
  const mat = COMBINED_MATERIAL_MAP[params.materialId];
  if (mat?.unitType && mat.unitType !== 'mass') return null;
  if (!(params.amountPerCycle > 0) || !Number.isFinite(params.outputTempC)) return null;

  const shc =
    params.shcOverride && params.shcOverride > 0
      ? params.shcOverride
      : mat?.shc && mat.shc > 0
        ? mat.shc
        : 0.45;
  const massGs = (params.amountPerCycle * 1000) / 600;
  const deltaT = Math.max(0, params.outputTempC - params.targetTempC);
  const heatKdtu = (massGs * shc * deltaT) / 1000;
  const lowDeltaT =
    params.targetTempC < 125
      ? Math.max(0, Math.min(params.outputTempC, 125) - params.targetTempC)
      : 0;
  const lowTempHeatKdtu = (massGs * shc * lowDeltaT) / 1000;
  const highTempHeatKdtu = Math.max(0, heatKdtu - lowTempHeatKdtu);

  return {
    sourceKind: params.sourceKind,
    sourceId: params.sourceId,
    sourceName: params.sourceName,
    materialId: params.materialId,
    amountPerCycle: params.amountPerCycle,
    massGs,
    shc,
    outputTempC: params.outputTempC,
    targetTempC: params.targetTempC,
    heatKdtu,
    highTempHeatKdtu,
    lowTempHeatKdtu,
  };
}

export function finalizeCoolingAnalysis(
  items: CoolingHeatItem[],
  targetTempC: number,
  hasHotSources: boolean,
  existingTurbines = 0,
  existingAquatuners = 0,
  hasOpenSteamSource = false,
): ModuleCoolingAnalysis {
  const sorted = [...items].sort((a, b) => b.heatKdtu - a.heatKdtu);
  const totalHeatKdtu = sorted.reduce((s, it) => s + it.heatKdtu, 0);
  const highTempHeatKdtu = sorted.reduce((s, it) => s + it.highTempHeatKdtu, 0);
  const lowTempHeatKdtu = sorted.reduce((s, it) => s + it.lowTempHeatKdtu, 0);
  const coolantHeatKdtu = sorted
    .filter((it) => it.sourceKind === 'coolant')
    .reduce((s, it) => s + it.heatKdtu, 0);
  // Closed AT+ST thermal coupling from SteamTurbine.cs:
  // Each 200°C turbine absorbs 877.59 kDTU/s and emits 4 + 10% * 877.59 = 91.759 kDTU/s self-heat.
  // When an Aquatuner returns turbine self-heat back to the steam chamber:
  //   N * 877.59 = totalHeatKdtu + N * 91.759  =>  N = totalHeatKdtu / 785.831
  const exactTurbines = totalHeatKdtu > 0 ? totalHeatKdtu / STEAM_TURBINE_NET_HEAT_KDTU : 0;
  const recommendedTurbines = totalHeatKdtu > 0.5 ? Math.ceil(exactTurbines) : 0;
  const turbineSelfHeatKdtu = exactTurbines * STEAM_TURBINE_SELF_HEAT_KDTU;
  const estimatedTurbinePowerW = exactTurbines * 850;
  const aquatunerLoadKdtu = lowTempHeatKdtu + turbineSelfHeatKdtu;
  const exactAquatuners = aquatunerLoadKdtu > 0 ? aquatunerLoadKdtu / AQUATUNER_PWATER_HEAT_KDTU : 0;
  const recommendedAquatuners = aquatunerLoadKdtu > 0.5 ? Math.ceil(exactAquatuners) : 0;

  return {
    targetTempC,
    hasHotSources: hasHotSources || sorted.length > 0,
    totalHeatKdtu,
    highTempHeatKdtu,
    lowTempHeatKdtu,
    coolantHeatKdtu,
    turbineSelfHeatKdtu,
    aquatunerLoadKdtu,
    exactTurbines,
    recommendedTurbines,
    estimatedTurbinePowerW,
    exactAquatuners,
    recommendedAquatuners,
    existingTurbines,
    existingAquatuners,
    hasOpenSteamSource,
    items: sorted,
  };
}

export function computeGeyserCoolingLoad(
  metrics: GeyserCalcMetrics,
  targetTempC: number = DEFAULT_COOLING_TARGET_TEMP_C,
  sourceName?: string,
  sourceId?: string,
): ModuleCoolingAnalysis {
  const safeTarget = Math.max(-50, Math.min(300, Number.isFinite(targetTempC) ? targetTempC : DEFAULT_COOLING_TARGET_TEMP_C));
  const hasHotSources = metrics.tunedTempC >= HOT_SOURCE_THRESHOLD_C && metrics.overallKgPerCycle > 0;
  const items: CoolingHeatItem[] = [];
  if (hasHotSources && metrics.tunedTempC > safeTarget) {
    for (const eff of metrics.effectiveOutputs) {
      if (eff.amountPerCycle <= 0) continue;
      const item = buildCoolingHeatItem({
        sourceKind: 'geyser',
        sourceId: sourceId || metrics.spec.id,
        sourceName: sourceName || metrics.spec.name,
        materialId: eff.materialId,
        amountPerCycle: eff.amountPerCycle,
        outputTempC: metrics.tunedTempC,
        targetTempC: safeTarget,
      });
      if (item && item.heatKdtu > 0.01) {
        items.push(item);
      }
    }
  }
  return finalizeCoolingAnalysis(items, safeTarget, hasHotSources, 0, 0);
}

export function aggregateGeysersCoolingAnalysis(
  geysers: GeyserInstance[],
  targetTempC: number = DEFAULT_COOLING_TARGET_TEMP_C,
): ModuleCoolingAnalysis {
  const safeTarget = Math.max(-50, Math.min(300, Number.isFinite(targetTempC) ? targetTempC : DEFAULT_COOLING_TARGET_TEMP_C));
  let hasHotSources = false;
  const items: CoolingHeatItem[] = [];
  for (const g of geysers) {
    const metrics = calculateGeyserMetrics(g);
    if (!metrics) continue;
    const label = `${g.customLabel || metrics.spec.name}${g.count > 1 ? ` ×${g.count}` : ''}`;
    if (metrics.tunedTempC >= HOT_SOURCE_THRESHOLD_C && metrics.overallKgPerCycle > 0) {
      hasHotSources = true;
      if (metrics.tunedTempC > safeTarget) {
        for (const eff of metrics.effectiveOutputs) {
          if (eff.amountPerCycle <= 0) continue;
          const item = buildCoolingHeatItem({
            sourceKind: 'geyser',
            sourceId: g.instanceId,
            sourceName: label,
            materialId: eff.materialId,
            amountPerCycle: eff.amountPerCycle,
            outputTempC: metrics.tunedTempC,
            targetTempC: safeTarget,
          });
          if (item && item.heatKdtu > 0.01) {
            items.push(item);
          }
        }
      }
    }
  }
  return finalizeCoolingAnalysis(items, safeTarget, hasHotSources, 0, 0);
}

