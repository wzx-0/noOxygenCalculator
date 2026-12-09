import { DlcId } from '../types/oni';

export type NuclearReactorType = 'research_reactor' | 'ir_abwr_reactor';
export type NuclearTurbineType = 'steam_turbine' | 'ir_steam_engine_generator';
export type NuclearCoolantType = 'polluted_water' | 'nuclear_waste' | 'super_coolant';
export type NuclearStabilityLevel = 'safe' | 'caution' | 'clrr_optimal' | 'high_risk' | 'meltdown';

export interface NuclearCalcInput {
  reactorType: NuclearReactorType;
  reactorCount: number;
  /** Pipe water flow setpoint per reactor in g/s (research_reactor: 800..5000, ir_abwr_reactor: 1200..6000) */
  waterFlowPerReactorGs: number;
  /** Inlet coolant water temperature in °C (typical 30°C fresh or 95°C closed turbine return) */
  waterInletTempC: number;
  /** Target steam chamber steady temperature in °C (typical 125..250°C, 200°C optimal) */
  steamRoomTempC: number;
  /** Preferred turbine type for headline sizing */
  turbineType: NuclearTurbineType;
  /** Whether steam turbines are cooled by Aquatuners placed inside the steam chamber */
  useAquatunerCooling: boolean;
  /** Aquatuner loop coolant for cooling steam turbines */
  coolantType: NuclearCoolantType;
}

export interface AquatunerCoolantSpec {
  id: NuclearCoolantType;
  name: string;
  shortName: string;
  shc: number;
  /** Cooling capacity per 1200W Aquatuner at 10 kg/s (-14°C) in kDTU/s */
  coolingKdtuPerUnit: number;
  /** Exact max turbines 1 Aquatuner can cool at current steamRoomTempC */
  maxTurbinesPerUnit: number;
  /** Safe integer turbines 1 Aquatuner can handle (floor) */
  safeTurbinesPerUnit: number;
  /** Required Aquatuners for current system */
  unitsNeededExact: number;
  unitsNeededCeil: number;
  /** Safe pipe freezing/boiling note */
  tempRangeNote: string;
}

export interface TurbineSizingSummary {
  turbineId: NuclearTurbineType;
  name: string;
  footprint: string;
  widthTiles: number;
  ratedPowerW: number;
  effectivePowerPerUnitW: number;
  maxSteamGs: number;
  heatDeletionPerUnitKdtu: number;
  selfHeatPerUnitKdtu: number;
  /** Pure reactor turbine count without Aquatuner heat return (Wiki standard baseline) */
  pureCountByHeat: number;
  /** Effective turbine count including Aquatuner heat return when useAquatunerCooling is true */
  exactCountByHeat: number;
  exactCountBySteam: number;
  recommendedCount: number;
  totalWidthTiles: number;
  grossPowerW: number;
  totalSelfHeatKdtu: number;
  /** Aquatuner sizing for active coolant */
  useAquatunerCooling: boolean;
  aquatunerCoolingPerUnitKdtu: number;
  maxTurbinesPerAquatuner: number;
  safeTurbinesPerAquatuner: number;
  aquatunerExact: number;
  aquatunerCount: number;
  aquatunerLoadPercent: number;
  aquatunerAvgPowerW: number;
  netPowerW: number;
  refinedMetalKg: number;
  secondaryMatName: string;
  secondaryMatKg: number;
  wastedHeatPercent: number;
  /** Side-by-side "1 Aquatuner cools how many turbines" table across 3 coolants */
  aquatunerMatrix: AquatunerCoolantSpec[];
}

export interface UraniumSupplyRoute {
  id: 'centrifuge' | 'beeta' | 'ir_primary' | 'ir_reprocess';
  name: string;
  dlc: DlcId;
  yieldLabel: string;
  buildingsSummary: string;
  primaryBuildingId: string;
  primaryBuildingIconCategory: 'building' | 'critter';
  exactUnitsText: string;
  avgPowerW: number;
  peakPowerW: number;
  uraniumOreKgPerCycle: number;
  extraInputs: Array<{ name: string; amountText: string }>;
  byproducts: Array<{ name: string; amountText: string }>;
  constructionMats: string;
  highlights: string;
  availableWithDlcs: boolean;
}

export interface NuclearCurvePoint {
  waterFlowGs: number;
  effectiveWaterGs: number;
  coreTempC: number;
  steamExhaustTempC: number;
  thermalOutputKdtu: number;
  grossPowerW: number;
  vanillaTurbinesPure: number;
  vanillaTurbinesLoop: number;
  stability: NuclearStabilityLevel;
}

export interface WikiTempCalibrationRow {
  steamTempC: number;
  heatKdtu: number;
  pureVanillaTurbines: number;
  loopVanillaTurbines: number;
  pureGrossPowerW: number;
  wastedHeatPercent: number;
}

export interface NuclearCalcResult {
  input: NuclearCalcInput;
  /** Single-reactor steady-state metrics */
  perReactor: {
    enrichedUraniumKgPerCycle: number;
    /** Pipe setpoint flow in g/s */
    waterSetGs: number;
    /** Maximum water rate reactor can consume at current inlet temp (400°C full-water equilibrium) */
    fullWaterFlowGs: number;
    /** Actual water intake consumed by reactor (min(waterSetGs, fullWaterFlowGs)) */
    waterInGs: number;
    waterInKgPerCycle: number;
    isPipeBackedUp: boolean;
    reactedWaterGs: number;
    steamOutGs: number;
    steamOutKgPerCycle: number;
    nuclearWasteGs: number;
    nuclearWasteKgPerCycle: number;
    coreTempC: number;
    steamExhaustTempC: number;
    steamHeatKdtu: number;
    wasteHeatKdtu: number;
    totalHeatKdtu: number;
    meltdownMarginC: number;
    /** True when emitted waste exceeds liquid waste boiling point (526.85°C) — must drop into steam chamber to avoid Nuclear Fallout vaporization */
    wasteBoilingWarning: boolean;
    stability: NuclearStabilityLevel;
    stabilityLabel: string;
    stabilityAdvice: string;
  };
  /** Total across all reactors */
  total: {
    enrichedUraniumKgPerCycle: number;
    waterInGs: number;
    waterInKgPerCycle: number;
    steamOutGs: number;
    steamOutKgPerCycle: number;
    nuclearWasteGs: number;
    nuclearWasteKgPerCycle: number;
    totalHeatKdtu: number;
    /** Active selected turbine summary */
    selectedTurbine: TurbineSizingSummary;
    /** Side-by-side comparison */
    vanillaTurbine: TurbineSizingSummary;
    irSmallTurbine: TurbineSizingSummary;
    /** Water recycling metrics: turbines return 95°C water, net makeup = reactedWaterGs (0 for vanilla Research Reactor!) */
    netWaterMakeupGs: number;
    netWaterMakeupKgPerCycle: number;
    /** Peak safe single-reactor reference (coreTemp ~2,450°C) */
    peakSafeWaterFlowGs: number;
    peakSafeHeatKdtuPerReactor: number;
    peakSafeGrossPowerWPerReactor: number;
  };
  uraniumRoutes: UraniumSupplyRoute[];
  curvePoints: NuclearCurvePoint[];
  /** Official Wiki 4-temperature full-water calibration reference (at 30°C inlet) */
  wikiCalibrationRows: WikiTempCalibrationRow[];
}

export interface NuclearPreset {
  id: string;
  label: string;
  subtitle: string;
  reactorType: NuclearReactorType;
  reactorCount: number;
  waterFlowPerReactorGs: number;
  waterInletTempC: number;
  steamRoomTempC: number;
  useAquatunerCooling?: boolean;
  coolantType?: NuclearCoolantType;
  turbineType?: NuclearTurbineType;
}

export const MELTDOWN_TEMP_C = 2726.85; // 3000 K in ONI
export const WASTE_BOILING_TEMP_C = 526.85; // 800 K: Liquid Nuclear Waste -> Nuclear Fallout
export const REACTOR_OVERPRESSURE_KG = 150; // >150 kg/tile blocks coolant vent -> meltdown
const WATER_SHC = 4.179; // DTU / (g * °C)
const WASTE_SHC = 7.44; // Liquid Nuclear Waste SHC
const SUPER_COOLANT_SHC = 8.44;
const TURBINE_RETURN_TEMP_C = 95;
const SECONDS_PER_CYCLE = 600;
/**
 * Calibrated internal fission heat transferred to coolant water in ONI Research Reactor (kDTU/s).
 * Matches all 4 ONI Chinese Wiki full-water (30°C inlet) calibration points to 0.01 turbine:
 * 250°C -> 5.61, 225°C -> 6.97, 200°C -> 8.99, 175°C -> 12.26.
 */
const RESEARCH_REACTOR_FISSION_KDTU = 5882;
const RESEARCH_REACTOR_WASTE_KG_PER_CYCLE = 1000; // 100x Enriched Uranium (10 kg/c -> 1,000 kg/c)
const RESEARCH_REACTOR_WASTE_GS = (RESEARCH_REACTOR_WASTE_KG_PER_CYCLE * 1000) / SECONDS_PER_CYCLE; // 1666.6667 g/s

export const COOLANT_META: Record<
  NuclearCoolantType,
  { name: string; shortName: string; shc: number; tempRangeNote: string }
> = {
  polluted_water: {
    name: '污染水 / 清水',
    shortName: '污/清水',
    shc: WATER_SHC,
    tempRangeNote: '污水 -20~119°C（最通用，不挑材料）',
  },
  nuclear_waste: {
    name: '液态核废料（本堆自产）',
    shortName: '核废料',
    shc: WASTE_SHC,
    tempRangeNote: '26.9~526.8°C（本堆免费自产，单台带载接近超冷）',
  },
  super_coolant: {
    name: '超级冷却剂',
    shortName: '超冷',
    shc: SUPER_COOLANT_SHC,
    tempRangeNote: '-271~436°C（后期极限能效，单台液冷带载最高）',
  },
};

export const NUCLEAR_PRESETS: NuclearPreset[] = [
  {
    id: 'wiki_30c_full',
    label: 'Wiki 满水基准 (30°C)',
    subtitle: '30°C 满水 (~3,804 g/s) · 裸堆 8.99 台 / 含液冷 10 台蒸汽机 · 官方 Wiki 校准点',
    reactorType: 'research_reactor',
    reactorCount: 1,
    waterFlowPerReactorGs: 4000,
    waterInletTempC: 30,
    steamRoomTempC: 200,
    useAquatunerCooling: true,
    coolantType: 'polluted_water',
  },
  {
    id: 'closed_loop_95c',
    label: '95°C 闭环满水稳态',
    subtitle: '95°C 蒸汽机回水闭环 (~4,615 g/s，净补水 0) · 约 12 台蒸汽机 (~9 kW)',
    reactorType: 'research_reactor',
    reactorCount: 1,
    waterFlowPerReactorGs: 5000,
    waterInletTempC: 95,
    steamRoomTempC: 200,
    useAquatunerCooling: true,
    coolantType: 'nuclear_waste',
  },
  {
    id: 'clrr_safe',
    label: '稳健限流 CLRR (1,500 g/s)',
    subtitle: '95°C 回水限流 1,500 g/s · 堆芯 ~1,393°C · 约 27 台蒸汽机 (~20 kW 净)',
    reactorType: 'research_reactor',
    reactorCount: 1,
    waterFlowPerReactorGs: 1500,
    waterInletTempC: 95,
    steamRoomTempC: 200,
    useAquatunerCooling: true,
    coolantType: 'nuclear_waste',
  },
  {
    id: 'clrr_high',
    label: '高压限流 CLRR (1,050 g/s)',
    subtitle: '95°C 回水限流 1,050 g/s · 堆芯 ~2,130°C · 约 38 台蒸汽机 (~28 kW 净)',
    reactorType: 'research_reactor',
    reactorCount: 1,
    waterFlowPerReactorGs: 1050,
    waterInletTempC: 95,
    steamRoomTempC: 200,
    useAquatunerCooling: true,
    coolantType: 'super_coolant',
  },
  {
    id: 'ir_abwr_compact',
    label: '工业革命 ABWR 堆',
    subtitle: '6,000 g/s · 搭配小型蒸汽机 · 紧凑加压零熔毁',
    reactorType: 'ir_abwr_reactor',
    reactorCount: 1,
    waterFlowPerReactorGs: 6000,
    waterInletTempC: 95,
    steamRoomTempC: 200,
    useAquatunerCooling: true,
    coolantType: 'polluted_water',
    turbineType: 'ir_steam_engine_generator',
  },
];

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function getResearchReactorFullWaterGs(waterInletTempC: number): number {
  const inlet = clamp(waterInletTempC, 5, 95);
  return RESEARCH_REACTOR_FISSION_KDTU / ((WATER_SHC * Math.max(50, 400 - inlet)) / 1000);
}

/** Pure equilibrium temperature helper (no advice/recursion) used by both physics & binary search */
function computeResearchReactorTemps(waterInGs: number, fullWaterFlowGs: number, inlet: number): {
  steamExhaustTempC: number;
  coreTempC: number;
  ratio: number;
} {
  const ratio = clamp(waterInGs / Math.max(1, fullWaterFlowGs), 0.14, 1.0);
  if (waterInGs >= fullWaterFlowGs - 0.5) {
    return { steamExhaustTempC: 400, coreTempC: 445, ratio };
  }
  const steamExhaustTempC = Math.min(
    MELTDOWN_TEMP_C,
    inlet + RESEARCH_REACTOR_FISSION_KDTU / ((waterInGs * WATER_SHC) / 1000),
  );
  const coreTempC = steamExhaustTempC + 45 / Math.pow(ratio, 1.85);
  return { steamExhaustTempC, coreTempC, ratio };
}

/** Find the safe minimum CLRR water flow that keeps coreTemp <= ~2,450°C */
export function getSafeMinClrrWaterGs(waterInletTempC: number): number {
  const inlet = clamp(waterInletTempC, 5, 95);
  const fullW = getResearchReactorFullWaterGs(inlet);
  let lo = 700;
  let hi = fullW;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    const { coreTempC } = computeResearchReactorTemps(Math.min(mid, fullW), fullW, inlet);
    if (coreTempC > 2450) lo = mid;
    else hi = mid;
  }
  return Math.ceil(hi / 10) * 10;
}

function evaluateSingleReactorPhysics(
  reactorType: NuclearReactorType,
  waterFlowGsRaw: number,
  waterInletTempC: number,
  steamRoomTempC: number,
) {
  const inlet = clamp(waterInletTempC, 5, 95);
  const tRoom = clamp(steamRoomTempC, 125, 350);

  if (reactorType === 'ir_abwr_reactor') {
    // Industrial Revolution ABWR: 10 kg/cycle Enriched Uranium + up to 6,000 g/s Water -> 5,900 g/s Steam + 70 kg/cycle (116.67 g/s) Nuclear Waste + 120 kDTU/s hull heat
    const w = clamp(waterFlowGsRaw, 1200, 6000);
    const reactedWaterGs = 100; // 60 kg/cycle
    const steamOutGs = Math.max(0, w - reactedWaterGs);
    const nuclearWasteGs = 70000 / SECONDS_PER_CYCLE; // 116.6667 g/s
    const loadRatio = (6000 - w) / (6000 - 1200);
    const coreTempC = 385 + 195 * loadRatio + (inlet - 30) * 0.25;
    const steamExhaustTempC = 345 + 145 * loadRatio + (inlet - 30) * 0.2;
    const steamHeatKdtu =
      (steamOutGs * WATER_SHC * Math.max(0, steamExhaustTempC - TURBINE_RETURN_TEMP_C)) / 1000;
    const wasteHeatKdtu =
      (nuclearWasteGs * WASTE_SHC * Math.max(0, coreTempC - tRoom)) / 1000;
    const totalHeatKdtu = steamHeatKdtu + wasteHeatKdtu + 120;
    const meltdownMarginC = MELTDOWN_TEMP_C - coreTempC;

    return {
      enrichedUraniumKgPerCycle: 10,
      waterSetGs: w,
      fullWaterFlowGs: 6000,
      waterInGs: w,
      waterInKgPerCycle: (w * SECONDS_PER_CYCLE) / 1000,
      isPipeBackedUp: false,
      reactedWaterGs,
      steamOutGs,
      steamOutKgPerCycle: (steamOutGs * SECONDS_PER_CYCLE) / 1000,
      nuclearWasteGs,
      nuclearWasteKgPerCycle: 70,
      coreTempC,
      steamExhaustTempC,
      steamHeatKdtu,
      wasteHeatKdtu,
      totalHeatKdtu,
      meltdownMarginC,
      wasteBoilingWarning: coreTempC > WASTE_BOILING_TEMP_C,
      stability: 'safe' as NuclearStabilityLevel,
      stabilityLabel: '加压稳态（安全）',
      stabilityAdvice:
        'ABWR 沸水堆自带加压稳态控温，无需限流卡温技巧；供水越接近 6,000 g/s 总发热量与蒸汽产量越高。',
    };
  }

  // Vanilla Spaced Out! Research Reactor (研究性反应堆) — Official ONI Wiki First-Law Model
  // - Fuel burn: 10 kg/cycle (16.67 g/s) Enriched Uranium -> 1,000 kg/cycle (1,666.67 g/s) Liquid Nuclear Waste (100x mass!)
  // - Coolant water: 100% converts to Steam (0 g/s chemically consumed => 0 g/s net water makeup in 95°C closed return loop)
  // - Full-water consumption depends on inlet temp: ~3,804 g/s at 30°C, ~4,615 g/s at 95°C
  const waterSetGs = clamp(waterFlowGsRaw, 700, 5000);
  const fullWaterFlowGs = getResearchReactorFullWaterGs(inlet);
  const waterInGs = Math.min(waterSetGs, fullWaterFlowGs);
  const isPipeBackedUp = waterSetGs > fullWaterFlowGs + 5;
  const reactedWaterGs = 0; // No water chemically destroyed in ONI Research Reactor!
  const steamOutGs = waterInGs;

  const { steamExhaustTempC, coreTempC, ratio } = computeResearchReactorTemps(
    waterInGs,
    fullWaterFlowGs,
    inlet,
  );

  // First-law heat delivered to steam chamber when steam condenses at 95°C turbine return and waste cools from coreTempC to steamRoomTempC
  const steamHeatKdtu =
    (steamOutGs * WATER_SHC * Math.max(0, steamExhaustTempC - TURBINE_RETURN_TEMP_C)) / 1000;
  const wasteHeatKdtu =
    (RESEARCH_REACTOR_WASTE_GS * WASTE_SHC * Math.max(0, coreTempC - tRoom)) / 1000;
  const totalHeatKdtu = steamHeatKdtu + wasteHeatKdtu;
  const meltdownMarginC = MELTDOWN_TEMP_C - coreTempC;
  const wasteBoilingWarning = coreTempC > WASTE_BOILING_TEMP_C;

  let stability: NuclearStabilityLevel;
  let stabilityLabel: string;
  let stabilityAdvice: string;
  if (coreTempC >= MELTDOWN_TEMP_C - 20) {
    stability = 'meltdown';
    stabilityLabel = '熔毁红线（禁止直连）';
    stabilityAdvice =
      `堆芯平衡温度已触及 2,726.85°C (3000K) 熔毁阈值！在当前 ${Math.round(inlet)}°C 进水下必须提高供水至 ≥${Math.round(getSafeMinClrrWaterGs(inlet))} g/s，同时确保反应堆周围气压 <${REACTOR_OVERPRESSURE_KG} kg/格 以免排汽受阻熔毁。`;
  } else if (coreTempC >= 2300) {
    stability = 'high_risk';
    stabilityLabel = '极限高压限流（需双液库防断水）';
    stabilityAdvice =
      `堆芯裕度不足 430°C，断水或反应堆附近气压超过 ${REACTOR_OVERPRESSURE_KG} kg/格 极易触发熔毁；排出核废料温度 ${Math.round(coreTempC)}°C 远高于 526.85°C 沸点，必须落入高温蒸汽室快速换热防止气化为放射性尘埃。`;
  } else if (coreTempC >= 1100) {
    stability = 'clrr_optimal';
    stabilityLabel = '限流高效区（CLRR 推荐）';
    stabilityAdvice =
      `处于限流水热倍增高效区（实际耗水 ${Math.round(waterInGs)} g/s），1,667 g/s 高比热容核废料携带 ${Math.round(wasteHeatKdtu / 100) / 10} MDTU/s 巨量热能；务必让液态核废料经网格砖直接滴入蒸汽室充分换热，避免局部 >526.85°C 气化。`;
  } else if (!isPipeBackedUp && ratio < 0.96) {
    stability = 'caution';
    stabilityLabel = '轻度限流（稳健增益）';
    stabilityAdvice =
      `堆芯安全裕度 >1,600°C，容错极高，且 95°C 蒸汽机回水闭环后净补水为 0 g/s。保持蒸汽室气压在 20~120 kg/格（严禁超过 ${REACTOR_OVERPRESSURE_KG} kg/格）。`;
  } else {
    stability = 'safe';
    stabilityLabel = '标准满水稳态（官方 Wiki 基准）';
    stabilityAdvice =
      `反应堆按当前 ${Math.round(inlet)}°C 进水已达满水自平衡（实际仅吸收 ${Math.round(fullWaterFlowGs)} g/s${isPipeBackedUp ? '，超出流量在管路背压排队' : ''}），堆芯恒定约 445°C、核废料不气化，容错率最高。`;
  }

  return {
    enrichedUraniumKgPerCycle: 10,
    waterSetGs,
    fullWaterFlowGs,
    waterInGs,
    waterInKgPerCycle: (waterInGs * SECONDS_PER_CYCLE) / 1000,
    isPipeBackedUp,
    reactedWaterGs,
    steamOutGs,
    steamOutKgPerCycle: (steamOutGs * SECONDS_PER_CYCLE) / 1000,
    nuclearWasteGs: RESEARCH_REACTOR_WASTE_GS,
    nuclearWasteKgPerCycle: RESEARCH_REACTOR_WASTE_KG_PER_CYCLE,
    coreTempC,
    steamExhaustTempC,
    steamHeatKdtu,
    wasteHeatKdtu,
    totalHeatKdtu,
    meltdownMarginC,
    wasteBoilingWarning,
    stability,
    stabilityLabel,
    stabilityAdvice,
  };
}

function buildTurbineSummary(
  turbineId: NuclearTurbineType,
  totalHeatKdtu: number,
  totalSteamOutGs: number,
  steamRoomTempC: number,
  useAquatunerCooling: boolean,
  coolantType: NuclearCoolantType,
): TurbineSizingSummary {
  const tRoom = clamp(steamRoomTempC, 125, 350);
  const deltaT = Math.max(30, tRoom - TURBINE_RETURN_TEMP_C);
  const isSmall = turbineId === 'ir_steam_engine_generator';

  const maxSteamGs = isSmall ? 2000 / 3 : 2000;
  const ratedPowerW = isSmall ? 850 / 3 : 850;
  const baseSelfHeat = isSmall ? 1.5 : 4;
  const heatDeletionPerUnitKdtu = (maxSteamGs * WATER_SHC * deltaT) / 1000;
  const effectivePowerPerUnitW = Math.min(ratedPowerW, ratedPowerW * (deltaT / 105));
  // Self-heat per turbine: Vanilla = 4 + 10% heat deleted; IR small = 1.5 + 10% heat deleted
  const selfHeatPerUnitKdtu = baseSelfHeat + 0.1 * heatDeletionPerUnitKdtu;

  // Wiki pure turbine count (ignoring Aquatuner heat return)
  const pureCountByHeat = totalHeatKdtu / Math.max(1e-3, heatDeletionPerUnitKdtu);

  // Exact closed-loop equilibrium when Aquatuners sit inside steam chamber:
  // N * Q_del = Q_reactor + N * (baseSelfHeat + 0.1 * Q_del) => N = Q_reactor / (0.9 * Q_del - baseSelfHeat)
  const netHeatRemovalPerUnitInLoop = Math.max(1e-3, 0.9 * heatDeletionPerUnitKdtu - baseSelfHeat);
  const exactCountByHeat = useAquatunerCooling
    ? totalHeatKdtu / netHeatRemovalPerUnitInLoop
    : pureCountByHeat;

  const exactCountBySteam = totalSteamOutGs / maxSteamGs;
  const exactCount = Math.max(exactCountByHeat, exactCountBySteam);
  const recommendedCount = Math.max(1, Math.ceil(exactCount - 1e-4));

  const grossPowerW = exactCountByHeat * effectivePowerPerUnitW;
  const totalSelfHeatKdtu = exactCount * selfHeatPerUnitKdtu;

  // Build "1 Aquatuner cools how many turbines" matrix across all 3 coolants
  const coolantIds: NuclearCoolantType[] = ['polluted_water', 'nuclear_waste', 'super_coolant'];
  const aquatunerMatrix: AquatunerCoolantSpec[] = coolantIds.map((cid) => {
    const meta = COOLANT_META[cid];
    // 10 kg/s * 14°C * SHC = 140 * SHC kDTU/s
    const coolingKdtuPerUnit = 140 * meta.shc;
    const maxTurbinesPerUnit = coolingKdtuPerUnit / Math.max(1e-3, selfHeatPerUnitKdtu);
    const safeTurbinesPerUnit = Math.max(1, Math.floor(maxTurbinesPerUnit));
    const unitsNeededExact = useAquatunerCooling
      ? totalSelfHeatKdtu / coolingKdtuPerUnit
      : 0;
    const unitsNeededCeil = useAquatunerCooling
      ? Math.max(1, Math.ceil(unitsNeededExact - 1e-4))
      : 0;
    return {
      id: cid,
      name: meta.name,
      shortName: meta.shortName,
      shc: meta.shc,
      coolingKdtuPerUnit,
      maxTurbinesPerUnit,
      safeTurbinesPerUnit,
      unitsNeededExact,
      unitsNeededCeil,
      tempRangeNote: meta.tempRangeNote,
    };
  });

  const activeAqSpec =
    aquatunerMatrix.find((m) => m.id === coolantType) || aquatunerMatrix[0];

  const aquatunerExact = activeAqSpec.unitsNeededExact;
  const aquatunerCount = activeAqSpec.unitsNeededCeil;
  const aquatunerLoadPercent =
    aquatunerCount > 0 ? Math.min(100, (aquatunerExact / aquatunerCount) * 100) : 0;
  const aquatunerAvgPowerW = useAquatunerCooling ? aquatunerExact * 1200 : 0;
  const netPowerW = grossPowerW - aquatunerAvgPowerW;

  const widthTiles = isSmall ? 1 : 5;
  const refinedMetalKg = recommendedCount * (isSmall ? 250 : 800);
  const secondaryMatName = isSmall ? '硫化橡胶' : '塑料';
  const secondaryMatKg = recommendedCount * (isSmall ? 1 : 200);
  // Heat wasted above 200°C (steam turbine power caps at 200°C / 850W)
  const wastedHeatPercent = tRoom > 200 ? ((tRoom - 200) / deltaT) * 100 : 0;

  return {
    turbineId,
    name: isSmall ? '小型蒸汽机 (工业革命)' : '原版蒸汽涡轮机',
    footprint: isSmall ? '1×5 (单格宽)' : '5×3',
    widthTiles,
    ratedPowerW,
    effectivePowerPerUnitW,
    maxSteamGs,
    heatDeletionPerUnitKdtu,
    selfHeatPerUnitKdtu,
    pureCountByHeat,
    exactCountByHeat,
    exactCountBySteam,
    recommendedCount,
    totalWidthTiles: recommendedCount * widthTiles,
    grossPowerW,
    totalSelfHeatKdtu,
    useAquatunerCooling,
    aquatunerCoolingPerUnitKdtu: activeAqSpec.coolingKdtuPerUnit,
    maxTurbinesPerAquatuner: activeAqSpec.maxTurbinesPerUnit,
    safeTurbinesPerAquatuner: activeAqSpec.safeTurbinesPerUnit,
    aquatunerExact,
    aquatunerCount,
    aquatunerLoadPercent,
    aquatunerAvgPowerW,
    netPowerW,
    refinedMetalKg,
    secondaryMatName,
    secondaryMatKg,
    wastedHeatPercent,
    aquatunerMatrix,
  };
}

function buildUraniumRoutes(
  requiredEnrichedKgPerCycle: number,
  reactorWasteKgPerCycle: number,
  enabledDlcs: DlcId[],
): UraniumSupplyRoute[] {
  const hasSO = enabledDlcs.includes('spaced_out');
  const hasIR = enabledDlcs.includes('industrial_rev');

  // Route 1: Vanilla Uranium Centrifuge (150 Ore -> 30 Enriched + 120 Depleted, 480W, 800kg Refined Metal)
  const centExact = requiredEnrichedKgPerCycle / 30;
  const centUnits = Math.max(1, Math.ceil(centExact - 1e-4));
  const centOre = requiredEnrichedKgPerCycle * 5;
  const centDepleted = requiredEnrichedKgPerCycle * 4;

  // Route 2: Beeta Hive (10 Ore -> 9 Enriched, 90% yield, 0W, <0°C)
  const beetaExact = requiredEnrichedKgPerCycle / 9;
  const beetaUnits = Math.max(1, Math.ceil(beetaExact - 1e-4));
  const beetaOre = requiredEnrichedKgPerCycle / 0.9;

  // Route 3: IR Primary (Voloxidation Calcinator + Zippe Centrifuge)
  const irYellowcake = requiredEnrichedKgPerCycle / 0.7;
  const irCalcExact = irYellowcake / 750;
  const irCalcUnits = Math.max(1, Math.ceil(irCalcExact - 1e-4));
  const irZippeExact = requiredEnrichedKgPerCycle / 21;
  const irZippeUnits = Math.max(1, Math.ceil(irZippeExact - 1e-4));
  const irRadbolts = (irYellowcake / 750) * 150;
  const irDepleted = requiredEnrichedKgPerCycle * (9 / 21);
  const irPrimaryAvgW = irCalcExact * 3000 + irZippeExact * 800;
  const irPrimaryPeakW = irCalcUnits * 3000 + irZippeUnits * 800;

  // Route 4: IR Waste Reprocessing Closed Loop (Voloxidation Waste + Zippe Centrifuge)
  const repYellowcake = requiredEnrichedKgPerCycle / 0.7;
  const repCalcExact = repYellowcake / 750;
  const repCalcUnits = Math.max(1, Math.ceil(repCalcExact - 1e-4));
  const repZippeExact = requiredEnrichedKgPerCycle / 21;
  const repZippeUnits = Math.max(1, Math.ceil(repZippeExact - 1e-4));
  const repWasteNeeded = repCalcExact * 500.25;
  const repDepletedNeeded = repCalcExact * 249.75;
  const repDepletedFromZippe = repZippeExact * 9;
  const repDepletedNetMakeup = Math.max(0, repDepletedNeeded - repDepletedFromZippe);
  const repRadbolts = repCalcExact * 375;
  const repAvgW = repCalcExact * 3000 + repZippeExact * 800;
  const repPeakW = repCalcUnits * 3000 + repZippeUnits * 800;
  const wasteSurplus = Math.max(0, reactorWasteKgPerCycle - repWasteNeeded);
  const wasteSharePct = Math.min(
    100,
    (repWasteNeeded / Math.max(1, reactorWasteKgPerCycle)) * 100,
  );

  return [
    {
      id: 'centrifuge',
      name: '原版铀素离心机',
      dlc: 'spaced_out',
      yieldLabel: '20% 提纯率（最简搭建）',
      buildingsSummary: `${centUnits} 台铀素离心机`,
      primaryBuildingId: 'uranium_centrifuge',
      primaryBuildingIconCategory: 'building',
      exactUnitsText: `需 ${centUnits} 台（实需 ${centExact.toFixed(2)} 台，稼动 ${Math.min(100, Math.round((centExact / centUnits) * 100))}%）`,
      avgPowerW: centExact * 480,
      peakPowerW: centUnits * 480,
      uraniumOreKgPerCycle: centOre,
      extraInputs: [],
      byproducts: [{ name: '贫铀', amountText: `${centDepleted.toFixed(1)} kg/周期` }],
      constructionMats: `${(centUnits * 800).toLocaleString('en-US')} kg 精炼金属`,
      highlights: '无需低温与辐射粒子，随时可建；缺点是铀矿消耗高（5 倍浓缩铀需求）。',
      availableWithDlcs: hasSO,
    },
    {
      id: 'beeta',
      name: '辐射蜂巢生物提纯',
      dlc: 'spaced_out',
      yieldLabel: '90% 提纯率（0W 极省矿）',
      buildingsSummary: `${beetaUnits} 个辐射蜂巢`,
      primaryBuildingId: 'beeta',
      primaryBuildingIconCategory: 'critter',
      exactUnitsText: `需 ${beetaUnits} 个蜂巢（实需 ${beetaExact.toFixed(2)} 个，低温 <0°C）`,
      avgPowerW: 0,
      peakPowerW: 0,
      uraniumOreKgPerCycle: beetaOre,
      extraInputs: [{ name: '环境要求', amountText: '< 0°C 低温室 + 防辐射采集' }],
      byproducts: [{ name: '核废料（微量）', amountText: `约 ${(beetaExact * 1).toFixed(1)} kg/周期` }],
      constructionMats: '0 建筑耗材（需自动清扫器 + 冷却管道）',
      highlights: '原版最高铀矿利用率（比离心机省 77.8% 铀矿）且零耗电，中后期主力方案。',
      availableWithDlcs: hasSO,
    },
    {
      id: 'ir_primary',
      name: '工业革命一次线（煅烧 + 齐佩）',
      dlc: 'industrial_rev',
      yieldLabel: '70% 提纯率（大产能工业线）',
      buildingsSummary: `${irCalcUnits} 台氧化煅烧炉 + ${irZippeUnits} 台齐佩离心机`,
      primaryBuildingId: 'ir_zippe_centrifuge',
      primaryBuildingIconCategory: 'building',
      exactUnitsText: `煅烧炉 ${irCalcUnits} 台(${(irCalcExact * 100).toFixed(1)}%) + 齐佩 ${irZippeUnits} 台(${Math.min(100, Math.round((irZippeExact / irZippeUnits) * 100))}%)`,
      avgPowerW: irPrimaryAvgW,
      peakPowerW: irPrimaryPeakW,
      uraniumOreKgPerCycle: irYellowcake,
      extraInputs: [
        { name: '氧石', amountText: `${irYellowcake.toFixed(1)} kg/周期` },
        { name: '辐射粒子', amountText: `${irRadbolts.toFixed(1)} 颗/周期` },
      ],
      byproducts: [{ name: '贫铀', amountText: `${irDepleted.toFixed(1)} kg/周期` }],
      constructionMats: `${irCalcUnits}×煅烧炉 + ${irZippeUnits}×齐佩（钢/精炼金属/塑料）`,
      highlights: '无需低温蜂巢即可实现 70% 高提纯率，适合常温工业区集中量产。',
      availableWithDlcs: hasIR,
    },
    {
      id: 'ir_reprocess',
      name: '工业革命核废料再生闭环',
      dlc: 'industrial_rev',
      yieldLabel: '近零铀矿闭环（废料自循环）',
      buildingsSummary: `${repCalcUnits} 台废料煅烧炉 + ${repZippeUnits} 台齐佩离心机`,
      primaryBuildingId: 'ir_voloxidation_calcinator_waste',
      primaryBuildingIconCategory: 'building',
      exactUnitsText: `废料煅烧 ${repCalcUnits} 台(${(repCalcExact * 100).toFixed(1)}%) + 齐佩 ${repZippeUnits} 台(${Math.min(100, Math.round((repZippeExact / repZippeUnits) * 100))}%)`,
      avgPowerW: repAvgW,
      peakPowerW: repPeakW,
      uraniumOreKgPerCycle: 0,
      extraInputs: [
        {
          name: '本堆核废料回用',
          amountText: `${repWasteNeeded.toFixed(1)} kg/周期（仅占产出 ${wasteSharePct.toFixed(2)}%）`,
        },
        { name: '净补贫铀', amountText: `${repDepletedNetMakeup.toFixed(2)} kg/周期` },
        { name: '氧石', amountText: `${repYellowcake.toFixed(1)} kg/周期` },
        { name: '辐射粒子', amountText: `${repRadbolts.toFixed(1)} 颗/周期` },
      ],
      byproducts: [{ name: '剩余可利用核废料', amountText: `${wasteSurplus.toFixed(1)} kg/周期` }],
      constructionMats: `${repCalcUnits}×废料煅烧炉 + ${repZippeUnits}×齐佩（钢/精炼金属/塑料）`,
      highlights: `单堆产 1,000 kg/周期核废料，仅需回用 ${wasteSharePct.toFixed(1)}% 即可反哺 100% 浓缩铀，几乎彻底摆脱铀矿依赖！`,
      availableWithDlcs: hasIR,
    },
  ];
}

function buildWikiCalibrationRows(): WikiTempCalibrationRow[] {
  // Official ONI Chinese Wiki benchmark table: 30°C inlet full-water Research Reactor at 250/225/200/175°C
  const temps = [250, 225, 200, 175];
  return temps.map((steamTempC) => {
    const p = evaluateSingleReactorPhysics('research_reactor', 5000, 30, steamTempC);
    const tPure = buildTurbineSummary('steam_turbine', p.totalHeatKdtu, p.steamOutGs, steamTempC, false, 'polluted_water');
    const tLoop = buildTurbineSummary('steam_turbine', p.totalHeatKdtu, p.steamOutGs, steamTempC, true, 'polluted_water');
    return {
      steamTempC,
      heatKdtu: p.totalHeatKdtu,
      pureVanillaTurbines: tPure.pureCountByHeat,
      loopVanillaTurbines: tLoop.exactCountByHeat,
      pureGrossPowerW: tPure.grossPowerW,
      wastedHeatPercent: tPure.wastedHeatPercent,
    };
  });
}

export function computeNuclearPlan(
  rawInput: NuclearCalcInput,
  enabledDlcs: DlcId[],
): NuclearCalcResult {
  const reactorCount = Math.max(1, Math.min(20, Math.round(rawInput.reactorCount || 1)));
  const maxWater = rawInput.reactorType === 'ir_abwr_reactor' ? 6000 : 5000;
  const minWater = rawInput.reactorType === 'ir_abwr_reactor' ? 1200 : 700;
  const input: NuclearCalcInput = {
    ...rawInput,
    reactorCount,
    waterFlowPerReactorGs: clamp(rawInput.waterFlowPerReactorGs, minWater, maxWater),
    waterInletTempC: clamp(rawInput.waterInletTempC, 5, 95),
    steamRoomTempC: clamp(rawInput.steamRoomTempC, 125, 350),
    useAquatunerCooling: rawInput.useAquatunerCooling ?? true,
  };

  const perReactor = evaluateSingleReactorPhysics(
    input.reactorType,
    input.waterFlowPerReactorGs,
    input.waterInletTempC,
    input.steamRoomTempC,
  );

  const totalHeatKdtu = perReactor.totalHeatKdtu * reactorCount;
  const totalSteamOutGs = perReactor.steamOutGs * reactorCount;
  const totalEnrichedKg = perReactor.enrichedUraniumKgPerCycle * reactorCount;
  const totalWasteKg = perReactor.nuclearWasteKgPerCycle * reactorCount;

  const vanillaTurbine = buildTurbineSummary(
    'steam_turbine',
    totalHeatKdtu,
    totalSteamOutGs,
    input.steamRoomTempC,
    input.useAquatunerCooling,
    input.coolantType,
  );
  const irSmallTurbine = buildTurbineSummary(
    'ir_steam_engine_generator',
    totalHeatKdtu,
    totalSteamOutGs,
    input.steamRoomTempC,
    input.useAquatunerCooling,
    input.coolantType,
  );
  const selectedTurbine =
    input.turbineType === 'ir_steam_engine_generator' ? irSmallTurbine : vanillaTurbine;

  // Peak safe reference per single reactor
  const peakSafeWaterFlowGs =
    input.reactorType === 'ir_abwr_reactor'
      ? 6000
      : getSafeMinClrrWaterGs(input.waterInletTempC);
  const peakPhys = evaluateSingleReactorPhysics(
    input.reactorType,
    peakSafeWaterFlowGs,
    input.waterInletTempC,
    input.steamRoomTempC,
  );
  const peakTurbine = buildTurbineSummary(
    input.turbineType,
    peakPhys.totalHeatKdtu,
    peakPhys.steamOutGs,
    input.steamRoomTempC,
    input.useAquatunerCooling,
    input.coolantType,
  );

  const uraniumRoutes = buildUraniumRoutes(totalEnrichedKg, totalWasteKg, enabledDlcs);

  // Build curve sample points for interactive SVG chart
  const curvePoints: NuclearCurvePoint[] = [];
  const startW = input.reactorType === 'ir_abwr_reactor' ? 1200 : 800;
  const endW = maxWater;
  const steps = 28;
  for (let i = 0; i <= steps; i++) {
    const w = startW + ((endW - startW) * i) / steps;
    const p = evaluateSingleReactorPhysics(
      input.reactorType,
      w,
      input.waterInletTempC,
      input.steamRoomTempC,
    );
    const t = buildTurbineSummary(
      'steam_turbine',
      p.totalHeatKdtu,
      p.steamOutGs,
      input.steamRoomTempC,
      input.useAquatunerCooling,
      input.coolantType,
    );
    curvePoints.push({
      waterFlowGs: Math.round(w),
      effectiveWaterGs: Math.round(p.waterInGs),
      coreTempC: p.coreTempC,
      steamExhaustTempC: p.steamExhaustTempC,
      thermalOutputKdtu: p.totalHeatKdtu,
      grossPowerW: t.grossPowerW,
      vanillaTurbinesPure: t.pureCountByHeat,
      vanillaTurbinesLoop: t.exactCountByHeat,
      stability: p.stability,
    });
  }

  return {
    input,
    perReactor,
    total: {
      enrichedUraniumKgPerCycle: totalEnrichedKg,
      waterInGs: perReactor.waterInGs * reactorCount,
      waterInKgPerCycle: perReactor.waterInKgPerCycle * reactorCount,
      steamOutGs: totalSteamOutGs,
      steamOutKgPerCycle: perReactor.steamOutKgPerCycle * reactorCount,
      nuclearWasteGs: perReactor.nuclearWasteGs * reactorCount,
      nuclearWasteKgPerCycle: totalWasteKg,
      totalHeatKdtu,
      selectedTurbine,
      vanillaTurbine,
      irSmallTurbine,
      netWaterMakeupGs: perReactor.reactedWaterGs * reactorCount,
      netWaterMakeupKgPerCycle:
        ((perReactor.reactedWaterGs * SECONDS_PER_CYCLE) / 1000) * reactorCount,
      peakSafeWaterFlowGs,
      peakSafeHeatKdtuPerReactor: peakPhys.totalHeatKdtu,
      peakSafeGrossPowerWPerReactor: peakTurbine.grossPowerW,
    },
    uraniumRoutes,
    curvePoints,
    wikiCalibrationRows: buildWikiCalibrationRows(),
  };
}

/**
 * Bi-directional solver: given a desired total net power (W),
 * automatically compute required reactor count and per-reactor coolant water flow (g/s).
 */
export function solveNuclearInputForTargetPower(
  targetNetPowerW: number,
  currentInput: NuclearCalcInput,
  enabledDlcs: DlcId[],
): NuclearCalcInput {
  const safeTarget = Math.max(1000, Math.min(600000, targetNetPowerW));

  if (currentInput.reactorType === 'ir_abwr_reactor') {
    const maxOne = computeNuclearPlan(
      { ...currentInput, reactorCount: 1, waterFlowPerReactorGs: 6000 },
      enabledDlcs,
    ).total.selectedTurbine.netPowerW;
    const minOne = computeNuclearPlan(
      { ...currentInput, reactorCount: 1, waterFlowPerReactorGs: 1200 },
      enabledDlcs,
    ).total.selectedTurbine.netPowerW;
    const reactorCount = Math.max(1, Math.min(20, Math.ceil(safeTarget / Math.max(1, maxOne))));
    const perTarget = safeTarget / reactorCount;
    if (perTarget <= minOne) {
      return { ...currentInput, reactorCount, waterFlowPerReactorGs: 1200 };
    }
    if (perTarget >= maxOne) {
      return { ...currentInput, reactorCount, waterFlowPerReactorGs: 6000 };
    }
    let lo = 1200;
    let hi = 6000;
    for (let iter = 0; iter < 24; iter++) {
      const mid = (lo + hi) / 2;
      const p = computeNuclearPlan(
        { ...currentInput, reactorCount: 1, waterFlowPerReactorGs: mid },
        enabledDlcs,
      ).total.selectedTurbine.netPowerW;
      if (p < perTarget) lo = mid;
      else hi = mid;
    }
    return { ...currentInput, reactorCount, waterFlowPerReactorGs: Math.round((lo + hi) / 2) };
  }

  // Vanilla Research Reactor: monotonic safe CLRR branch is [safeMinW (peak power) .. fullWaterW (min power)]
  const safeMinW = getSafeMinClrrWaterGs(currentInput.waterInletTempC);
  const fullWaterW = Math.ceil(getResearchReactorFullWaterGs(currentInput.waterInletTempC));

  const peakOne = computeNuclearPlan(
    { ...currentInput, reactorCount: 1, waterFlowPerReactorGs: safeMinW },
    enabledDlcs,
  ).total.selectedTurbine.netPowerW;
  const fullWaterOne = computeNuclearPlan(
    { ...currentInput, reactorCount: 1, waterFlowPerReactorGs: fullWaterW },
    enabledDlcs,
  ).total.selectedTurbine.netPowerW;

  const reactorCount = Math.max(1, Math.min(20, Math.ceil(safeTarget / Math.max(1, peakOne))));
  const perTarget = safeTarget / reactorCount;

  if (perTarget <= fullWaterOne) {
    return { ...currentInput, reactorCount, waterFlowPerReactorGs: fullWaterW };
  }
  if (perTarget >= peakOne) {
    return { ...currentInput, reactorCount, waterFlowPerReactorGs: safeMinW };
  }

  // Lower water flow => higher power on [safeMinW, fullWaterW]
  let lo = safeMinW;
  let hi = fullWaterW;
  for (let iter = 0; iter < 24; iter++) {
    const mid = (lo + hi) / 2;
    const p = computeNuclearPlan(
      { ...currentInput, reactorCount: 1, waterFlowPerReactorGs: mid },
      enabledDlcs,
    ).total.selectedTurbine.netPowerW;
    if (p > perTarget) {
      lo = mid; // need less power => increase water flow
    } else {
      hi = mid; // need more power => decrease water flow
    }
  }

  return {
    ...currentInput,
    reactorCount,
    waterFlowPerReactorGs: Math.round((lo + hi) / 2),
  };
}
