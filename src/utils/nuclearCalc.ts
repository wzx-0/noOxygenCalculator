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

export interface UraniumRouteMachine {
  name: string;
  buildingId: string;
  iconCategory: 'building' | 'critter';
  count: number;
  exactUnits: number;
  /** Utilization / duty cycle percentage across `count` built machines (0..100) */
  dutyCyclePercent: number;
  avgPowerW: number;
  peakPowerW: number;
  recipeNote: string;
}

export interface UraniumSupplyRoute {
  id: 'centrifuge' | 'beeta' | 'ir_primary' | 'ir_hybrid_loop' | 'ir_reprocess';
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
  /** Yellowcake throughput in kg/cycle (for IR routes, 0 for vanilla) */
  yellowcakeKgPerCycle: number;
  /** Recycled depleted uranium looped back into calcinator (kg/cycle) */
  recycledDepletedKgPerCycle: number;
  /** Structured per-machine breakdown for duty cycle & efficiency display */
  machines: UraniumRouteMachine[];
  /** Step-by-step material flow summary */
  flowSteps: string[];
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
    /** Coolant reserve tank buffer time in seconds at current intake rate (Vanilla 90kg vs ABWR 36kg) */
    coolantBufferSeconds: number;
    /** Reactor physical spec metadata from decompiled source */
    footprint: string;
    coolantCapacityKg: number;
    fuelCapacityKg: number;
    ventCellCount: number;
    emissionRads: number;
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
 * Exact fission heat from decompiled Reactor.cs (`React(dt)`):
 * `EnergyToTemperatureDelta(-100f * dt * activeFuel.Mass, activeFuel)`
 * Fuel cycles between 59.5 kg and 60.0 kg (mean 59.75 kg) => 5,975 kDTU/s steady-state average (6,000 kDTU/s peak).
 * Industrial Revolution ABWR (`LightReactor`) inherits `Reactor` directly with identical fission & waste physics.
 */
const REACTOR_FISSION_KDTU = 5975;
const RESEARCH_REACTOR_WASTE_KG_PER_CYCLE = 1000; // 100x Enriched Uranium (10 kg/c -> 1,000 kg/c)
const RESEARCH_REACTOR_WASTE_GS = (RESEARCH_REACTOR_WASTE_KG_PER_CYCLE * 1000) / SECONDS_PER_CYCLE; // 1666.6667 g/s

export const REACTOR_SPEC_META: Record<
  NuclearReactorType,
  {
    name: string;
    footprint: string;
    coolantCapacityKg: number;
    fuelCapacityKg: number;
    ventCellCount: number;
    emissionRads: number;
    radRadius: number;
    wasteGermsPerKg: number;
  }
> = {
  research_reactor: {
    name: '研究性反应堆',
    footprint: '5×6',
    coolantCapacityKg: 90,
    fuelCapacityKg: 180,
    ventCellCount: 10,
    emissionRads: 2400,
    radRadius: 25,
    wasteGermsPerKg: 50,
  },
  ir_abwr_reactor: {
    name: 'ABWR 沸水堆 (工业革命)',
    footprint: '2×6 (悬空)',
    coolantCapacityKg: 36,
    fuelCapacityKg: 72,
    ventCellCount: 2,
    emissionRads: 105,
    radRadius: 4,
    wasteGermsPerKg: 500,
  },
};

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
    label: '30°C 满水基准',
    subtitle: '30°C 满水 (~3,864 g/s) · 裸堆 9.07 台 / 含液冷 11 台蒸汽机 · 源码精确基准',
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
    label: '95°C 闭环满水',
    subtitle: '95°C 蒸汽机回水闭环 (~4,688 g/s，净补水 0) · 约 12 台蒸汽机 (~9.7 kW)',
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
    subtitle: '95°C 回水限流 1,500 g/s · 堆芯 ~1,400°C · 约 27 台蒸汽机 (~22.6 kW 毛)',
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
    subtitle: '95°C 回水限流 1,050 g/s · 堆芯 ~2,150°C · 约 39 台蒸汽机 (~32.6 kW 毛)',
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
    label: '工业革命 ABWR 满水',
    subtitle: '2×6 紧凑悬空堆（与原版同源码热力学，36kg水箱/2排气格/105 rads）· 95°C 满水闭环',
    reactorType: 'ir_abwr_reactor',
    reactorCount: 1,
    waterFlowPerReactorGs: 5000,
    waterInletTempC: 95,
    steamRoomTempC: 200,
    useAquatunerCooling: true,
    coolantType: 'nuclear_waste',
    turbineType: 'ir_steam_engine_generator',
  },
];

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function getResearchReactorFullWaterGs(waterInletTempC: number): number {
  const inlet = clamp(waterInletTempC, 5, 95);
  return REACTOR_FISSION_KDTU / ((WATER_SHC * Math.max(50, 400 - inlet)) / 1000);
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
    inlet + REACTOR_FISSION_KDTU / ((waterInGs * WATER_SHC) / 1000),
  );
  // Conduction delta-T from GameUtil.ForceConduction (k_water=0.609, 5x conduction scale)
  const coreTempC = Math.min(
    MELTDOWN_TEMP_C + 50,
    steamExhaustTempC + 45 / Math.pow(ratio, 1.85),
  );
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
  const spec = REACTOR_SPEC_META[reactorType];
  const isAbwr = reactorType === 'ir_abwr_reactor';

  // Both Vanilla Research Reactor (`NuclearReactor`) and IR ABWR (`LightReactor : Reactor`)
  // execute the exact same `Reactor.cs` fission/coolant/waste physics:
  // - Fuel burn: 10 kg/cycle (16.67 g/s) Enriched Uranium -> 1,000 kg/cycle (1,666.67 g/s) Liquid Nuclear Waste
  // - Fission heat: 100 * activeFuel.Mass (~5,975 kDTU/s average)
  // - Coolant water: 100% converts to Steam (0 g/s chemically consumed => 0 g/s net water makeup in 95°C closed return loop)
  const waterSetGs = clamp(waterFlowGsRaw, 700, 5000);
  const fullWaterFlowGs = getResearchReactorFullWaterGs(inlet);
  const waterInGs = Math.min(waterSetGs, fullWaterFlowGs);
  const isPipeBackedUp = waterSetGs > fullWaterFlowGs + 5;
  const reactedWaterGs = 0;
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
  const coolantBufferSeconds = (spec.coolantCapacityKg * 1000) / Math.max(1, waterInGs);
  const abwrExtraNote = isAbwr
    ? ` [ABWR 注意：水箱仅 36 kg（断水缓冲 ${coolantBufferSeconds.toFixed(1)} 秒）且仅 2 个底部排气格，务必严控气压 <${REACTOR_OVERPRESSURE_KG} kg/格]`
    : '';

  let stability: NuclearStabilityLevel;
  let stabilityLabel: string;
  let stabilityAdvice: string;
  if (coreTempC >= MELTDOWN_TEMP_C - 20) {
    stability = 'meltdown';
    stabilityLabel = '熔毁红线（禁止直连）';
    stabilityAdvice =
      `堆芯平衡温度已触及 2,726.85°C (3000K) 熔毁阈值！在当前 ${Math.round(inlet)}°C 进水下必须提高供水至 ≥${Math.round(getSafeMinClrrWaterGs(inlet))} g/s，同时确保反应堆周围气压 <${REACTOR_OVERPRESSURE_KG} kg/格 以免排汽受阻熔毁。${abwrExtraNote}`;
  } else if (coreTempC >= 2300) {
    stability = 'high_risk';
    stabilityLabel = '极限高压限流（需双液库防断水）';
    stabilityAdvice =
      `堆芯裕度不足 430°C，断水或排气格气压超过 ${REACTOR_OVERPRESSURE_KG} kg/格 极易触发熔毁；排出核废料温度 ${Math.round(coreTempC)}°C 远高于 526.85°C 沸点，必须落入高温蒸汽室快速换热防止气化。${abwrExtraNote}`;
  } else if (coreTempC >= 1100) {
    stability = 'clrr_optimal';
    stabilityLabel = '限流高效区（CLRR 推荐）';
    stabilityAdvice =
      `处于限流水热倍增高效区（实际耗水 ${Math.round(waterInGs)} g/s），1,667 g/s 高比热容核废料携带 ${(wasteHeatKdtu / 1000).toFixed(2)} MDTU/s 巨量热能；务必让液态核废料经网格砖直接滴入蒸汽室充分换热。${abwrExtraNote}`;
  } else if (!isPipeBackedUp && ratio < 0.96) {
    stability = 'caution';
    stabilityLabel = '轻度限流（稳健增益）';
    stabilityAdvice =
      `堆芯安全裕度 >1,600°C，容错极高，且 95°C 蒸汽机回水闭环后净补水为 0 g/s。保持蒸汽室气压在 20~120 kg/格（严禁超过 ${REACTOR_OVERPRESSURE_KG} kg/格）。${abwrExtraNote}`;
  } else {
    stability = 'safe';
    stabilityLabel = isAbwr ? 'ABWR 满水稳态（同原版热力学）' : '标准满水稳态（源码精确基准）';
    stabilityAdvice =
      `反应堆按当前 ${Math.round(inlet)}°C 进水已达满水自平衡（实际仅吸收 ${Math.round(fullWaterFlowGs)} g/s${isPipeBackedUp ? '，超出流量在管路背压排队' : ''}），堆芯恒定约 445°C、核废料不气化，容错率最高。${abwrExtraNote}`;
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
    coolantBufferSeconds,
    footprint: spec.footprint,
    coolantCapacityKg: spec.coolantCapacityKg,
    fuelCapacityKg: spec.fuelCapacityKg,
    ventCellCount: spec.ventCellCount,
    emissionRads: spec.emissionRads,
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
  // Exact SelfHeatKilowattsWhenActive from CustomSteamGeneratorConfig.cs (4/3 = 1.3333 kDTU/s) vs Vanilla (4 kDTU/s)
  const baseSelfHeat = isSmall ? 4 / 3 : 4;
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
  const centDuty = Math.min(100, (centExact / centUnits) * 100);
  const centOre = requiredEnrichedKgPerCycle * 5;
  const centDepleted = requiredEnrichedKgPerCycle * 4;

  // Route 2: Beeta Hive (10 Ore -> 9 Enriched, 90% yield, 0W, <0°C)
  const beetaExact = requiredEnrichedKgPerCycle / 9;
  const beetaUnits = Math.max(1, Math.ceil(beetaExact - 1e-4));
  const beetaDuty = Math.min(100, (beetaExact / beetaUnits) * 100);
  const beetaOre = requiredEnrichedKgPerCycle / 0.9;

  // Shared Zippe Centrifuge demand for all IR routes:
  // HepCentrifugeConfig.cs: 50 g/s Yellowcake -> 35 g/s Enriched (70%, 21 kg/c) + 15 g/s Depleted (30%, 9 kg/c), 800W
  const totalYellowcake = requiredEnrichedKgPerCycle / 0.7;
  const zippeExact = requiredEnrichedKgPerCycle / 21;
  const zippeUnits = Math.max(1, Math.ceil(zippeExact - 1e-4));
  const zippeDuty = Math.min(100, (zippeExact / zippeUnits) * 100);
  const zippeDepletedOut = totalYellowcake * 0.3; // = 3/7 * E

  // HepCalcinatorConfig.cs: 80s batch -> 100 kg Yellowcake => 750 kg/cycle per machine, 3000W
  // Recipe 1 (Ore): 100 Ore + 100 Oxylite + 20 HEP -> 100 Yellowcake
  // Recipe 2 (Waste): 33.33 Depleted + 66.66 Waste + 100 Oxylite + 50 HEP -> 100 Yellowcake
  const totalCalcExact = totalYellowcake / 750;
  const totalCalcUnits = Math.max(1, Math.ceil(totalCalcExact - 1e-4));
  const totalCalcDuty = Math.min(100, (totalCalcExact / totalCalcUnits) * 100);

  // Route 3: IR Primary (100% Ore -> Yellowcake, Depleted NOT recycled)
  const irPrimaryRadbolts = totalYellowcake * 0.2;
  const irPrimaryAvgW = totalCalcExact * 3000 + zippeExact * 800;
  const irPrimaryPeakW = totalCalcUnits * 3000 + zippeUnits * 800;

  // Route 4: IR Depleted-Uranium Loop + Ore Makeup (0 net depleted uranium!)
  // Zippe outputs 0.3 * Y Depleted -> Recipe 2 turns 0.3 * Y Depleted + 0.6 * Y Waste into 0.9 * Y Yellowcake!
  // Only remaining 0.1 * Y Yellowcake needs Ore (Recipe 1)!
  const hybYellowcakeRecycled = totalYellowcake * 0.9;
  const hybYellowcakeFromOre = totalYellowcake * 0.1;
  const hybCalcRecExact = hybYellowcakeRecycled / 750;
  const hybCalcOreExact = hybYellowcakeFromOre / 750;
  const hybWasteUsed = hybYellowcakeRecycled * (2 / 3); // = 0.6 * Y
  const hybWasteSurplus = Math.max(0, reactorWasteKgPerCycle - hybWasteUsed);
  const hybWasteSharePct = Math.min(100, (hybWasteUsed / Math.max(1, reactorWasteKgPerCycle)) * 100);
  const hybRadbolts = hybYellowcakeRecycled * 0.5 + hybYellowcakeFromOre * 0.2;
  const hybAvgW = totalCalcExact * 3000 + zippeExact * 800;
  const hybPeakW = totalCalcUnits * 3000 + zippeUnits * 800;

  // Route 5: IR Pure Waste Reprocessing (0 Ore, small external Depleted Uranium makeup)
  const repWasteNeeded = totalYellowcake * (2 / 3);
  const repDepletedTotalNeeded = totalYellowcake * (1 / 3);
  const repDepletedNetMakeup = Math.max(0, repDepletedTotalNeeded - zippeDepletedOut);
  const repRadbolts = totalYellowcake * 0.5;
  const repAvgW = totalCalcExact * 3000 + zippeExact * 800;
  const repPeakW = totalCalcUnits * 3000 + zippeUnits * 800;
  const repWasteSurplus = Math.max(0, reactorWasteKgPerCycle - repWasteNeeded);
  const repWasteSharePct = Math.min(100, (repWasteNeeded / Math.max(1, reactorWasteKgPerCycle)) * 100);

  return [
    {
      id: 'centrifuge',
      name: '原版铀素离心机（20% 提纯）',
      dlc: 'spaced_out',
      yieldLabel: '20% 提纯率（最简搭建）',
      buildingsSummary: `${centUnits} 台铀素离心机`,
      primaryBuildingId: 'uranium_centrifuge',
      primaryBuildingIconCategory: 'building',
      exactUnitsText: `需 ${centUnits} 台（实需 ${centExact.toFixed(2)} 台，稼动 ${centDuty.toFixed(1)}%）`,
      avgPowerW: centExact * 480,
      peakPowerW: centUnits * 480,
      uraniumOreKgPerCycle: centOre,
      yellowcakeKgPerCycle: 0,
      recycledDepletedKgPerCycle: 0,
      machines: [
        {
          name: '铀素离心机',
          buildingId: 'uranium_centrifuge',
          iconCategory: 'building',
          count: centUnits,
          exactUnits: centExact,
          dutyCyclePercent: centDuty,
          avgPowerW: centExact * 480,
          peakPowerW: centUnits * 480,
          recipeNote: '150 kg/周铀矿 → 30 kg/周浓缩铀 + 120 kg/周贫铀（480 W）',
        },
      ],
      flowSteps: [
        `铀矿 ${centOre.toFixed(1)} kg/周 → 铀素离心机 (${centUnits}台, ${centDuty.toFixed(1)}%) → 浓缩铀 ${requiredEnrichedKgPerCycle.toFixed(1)} kg/周 + 贫铀 ${centDepleted.toFixed(1)} kg/周`,
      ],
      extraInputs: [],
      byproducts: [{ name: '贫铀', amountText: `${centDepleted.toFixed(1)} kg/周期` }],
      constructionMats: `${(centUnits * 800).toLocaleString('en-US')} kg 精炼金属`,
      highlights: '无需低温与辐射粒子，随时可建；缺点是铀矿消耗高（5 倍浓缩铀需求）。',
      availableWithDlcs: hasSO,
    },
    {
      id: 'beeta',
      name: '辐射蜂巢生物提纯（90% 提纯）',
      dlc: 'spaced_out',
      yieldLabel: '90% 提纯率（0W 极省矿）',
      buildingsSummary: `${beetaUnits} 个辐射蜂巢`,
      primaryBuildingId: 'beeta',
      primaryBuildingIconCategory: 'critter',
      exactUnitsText: `需 ${beetaUnits} 个蜂巢（实需 ${beetaExact.toFixed(2)} 个，稼动 ${beetaDuty.toFixed(1)}%）`,
      avgPowerW: 0,
      peakPowerW: 0,
      uraniumOreKgPerCycle: beetaOre,
      yellowcakeKgPerCycle: 0,
      recycledDepletedKgPerCycle: 0,
      machines: [
        {
          name: '辐射蜂巢',
          buildingId: 'beeta',
          iconCategory: 'critter',
          count: beetaUnits,
          exactUnits: beetaExact,
          dutyCyclePercent: beetaDuty,
          avgPowerW: 0,
          peakPowerW: 0,
          recipeNote: '10 kg/周铀矿 → 9 kg/周浓缩铀（0 W，需 <0°C 低温室）',
        },
      ],
      flowSteps: [
        `铀矿 ${beetaOre.toFixed(1)} kg/周 → 辐射蜂巢 (${beetaUnits}个, ${beetaDuty.toFixed(1)}%) → 浓缩铀 ${requiredEnrichedKgPerCycle.toFixed(1)} kg/周`,
      ],
      extraInputs: [{ name: '环境要求', amountText: '< 0°C 低温室 + 防辐射采集' }],
      byproducts: [{ name: '核废料（微量）', amountText: `约 ${(beetaExact * 1).toFixed(1)} kg/周期` }],
      constructionMats: '0 建筑耗材（需自动清扫器 + 冷却管道）',
      highlights: '原版最高铀矿利用率（比离心机省 77.8% 铀矿）且零耗电，中后期主力方案。',
      availableWithDlcs: hasSO,
    },
    {
      id: 'ir_hybrid_loop',
      name: '工业革命 · 贫铀循环 + 铀矿补足（推荐闭环）',
      dlc: 'industrial_rev',
      yieldLabel: '90% 黄饼自循环（仅需 10% 铀矿，0 贫铀净耗）',
      buildingsSummary: `${totalCalcUnits} 台氧化煅烧炉 + ${zippeUnits} 台齐佩离心机`,
      primaryBuildingId: 'ir_voloxidation_calcinator_waste',
      primaryBuildingIconCategory: 'building',
      exactUnitsText: `煅烧炉 ${totalCalcUnits} 台(${totalCalcDuty.toFixed(1)}%) + 齐佩 ${zippeUnits} 台(${zippeDuty.toFixed(1)}%)`,
      avgPowerW: hybAvgW,
      peakPowerW: hybPeakW,
      uraniumOreKgPerCycle: hybYellowcakeFromOre,
      yellowcakeKgPerCycle: totalYellowcake,
      recycledDepletedKgPerCycle: zippeDepletedOut,
      machines: [
        {
          name: '氧化煅烧炉（合并跑双配方）',
          buildingId: 'ir_voloxidation_calcinator_waste',
          iconCategory: 'building',
          count: totalCalcUnits,
          exactUnits: totalCalcExact,
          dutyCyclePercent: totalCalcDuty,
          avgPowerW: totalCalcExact * 3000,
          peakPowerW: totalCalcUnits * 3000,
          recipeNote: `废料线占 ${(hybCalcRecExact / totalCalcUnits * 100).toFixed(2)}%（产 ${hybYellowcakeRecycled.toFixed(1)} kg黄饼）+ 铀矿线占 ${(hybCalcOreExact / totalCalcUnits * 100).toFixed(2)}%（补 ${hybYellowcakeFromOre.toFixed(1)} kg黄饼）`,
        },
        {
          name: '齐佩离心机',
          buildingId: 'ir_zippe_centrifuge',
          iconCategory: 'building',
          count: zippeUnits,
          exactUnits: zippeExact,
          dutyCyclePercent: zippeDuty,
          avgPowerW: zippeExact * 800,
          peakPowerW: zippeUnits * 800,
          recipeNote: `吃 ${totalYellowcake.toFixed(1)} kg/周黄饼 → 产 ${requiredEnrichedKgPerCycle.toFixed(1)} kg/周浓缩铀 + ${zippeDepletedOut.toFixed(1)} kg/周贫铀（100% 回炉）`,
        },
      ],
      flowSteps: [
        `① 铀矿补足：${hybYellowcakeFromOre.toFixed(2)} kg 铀矿 + ${hybYellowcakeFromOre.toFixed(2)} kg 氧石 → 产 ${hybYellowcakeFromOre.toFixed(2)} kg 黄饼 (10%)`,
        `② 贫铀回炉：${zippeDepletedOut.toFixed(2)} kg 齐佩贫铀 + ${hybWasteUsed.toFixed(2)} kg 核废料 + ${hybYellowcakeRecycled.toFixed(2)} kg 氧石 → 产 ${hybYellowcakeRecycled.toFixed(2)} kg 黄饼 (90%)`,
        `③ 齐佩分离：合计 ${totalYellowcake.toFixed(2)} kg 黄饼 → ${requiredEnrichedKgPerCycle.toFixed(1)} kg 浓缩铀 + ${zippeDepletedOut.toFixed(2)} kg 贫铀（闭环回到②）`,
      ],
      extraInputs: [
        { name: '本堆核废料回用', amountText: `${hybWasteUsed.toFixed(2)} kg/周期（仅占产出 ${hybWasteSharePct.toFixed(2)}%）` },
        { name: '氧石（总计）', amountText: `${totalYellowcake.toFixed(2)} kg/周期` },
        { name: '辐射粒子（总计）', amountText: `${hybRadbolts.toFixed(2)} 颗/周期` },
      ],
      byproducts: [
        { name: '净贫铀余缺', amountText: '0.00 kg/周期（100% 内部循环）' },
        { name: '剩余可利用核废料', amountText: `${hybWasteSurplus.toFixed(1)} kg/周期` },
      ],
      constructionMats: `${totalCalcUnits}×煅烧炉 + ${zippeUnits}×齐佩（精炼金属/铅/垫片）`,
      highlights: `把齐佩副产的 30% 贫铀配核废料回炉，直接反产 90% 黄饼！铀矿需求仅 ${hybYellowcakeFromOre.toFixed(2)} kg/周期（比纯一次线省 90%，比原版离心机省 97.1%），且无需外部补贫铀。`,
      availableWithDlcs: hasIR,
    },
    {
      id: 'ir_primary',
      name: '工业革命 · 纯一次线（铀矿 → 黄饼，不循环）',
      dlc: 'industrial_rev',
      yieldLabel: '70% 提纯率（贫铀外排不回用）',
      buildingsSummary: `${totalCalcUnits} 台氧化煅烧炉 + ${zippeUnits} 台齐佩离心机`,
      primaryBuildingId: 'ir_zippe_centrifuge',
      primaryBuildingIconCategory: 'building',
      exactUnitsText: `煅烧炉 ${totalCalcUnits} 台(${totalCalcDuty.toFixed(1)}%) + 齐佩 ${zippeUnits} 台(${zippeDuty.toFixed(1)}%)`,
      avgPowerW: irPrimaryAvgW,
      peakPowerW: irPrimaryPeakW,
      uraniumOreKgPerCycle: totalYellowcake,
      yellowcakeKgPerCycle: totalYellowcake,
      recycledDepletedKgPerCycle: 0,
      machines: [
        {
          name: '氧化煅烧炉（铀矿配方）',
          buildingId: 'ir_voloxidation_calcinator',
          iconCategory: 'building',
          count: totalCalcUnits,
          exactUnits: totalCalcExact,
          dutyCyclePercent: totalCalcDuty,
          avgPowerW: totalCalcExact * 3000,
          peakPowerW: totalCalcUnits * 3000,
          recipeNote: '100 铀矿 + 100 氧石 + 20 粒子 → 100 黄饼（80s/批，3000 W）',
        },
        {
          name: '齐佩离心机',
          buildingId: 'ir_zippe_centrifuge',
          iconCategory: 'building',
          count: zippeUnits,
          exactUnits: zippeExact,
          dutyCyclePercent: zippeDuty,
          avgPowerW: zippeExact * 800,
          peakPowerW: zippeUnits * 800,
          recipeNote: '30 kg/周黄饼 → 21 kg/周浓缩铀 + 9 kg/周贫铀（800 W）',
        },
      ],
      flowSteps: [
        `① 铀矿 ${totalYellowcake.toFixed(2)} kg/周 + 氧石 ${totalYellowcake.toFixed(2)} kg/周 → 煅烧炉 → 黄饼 ${totalYellowcake.toFixed(2)} kg/周`,
        `② 黄饼 ${totalYellowcake.toFixed(2)} kg/周 → 齐佩离心机 → 浓缩铀 ${requiredEnrichedKgPerCycle.toFixed(1)} kg/周 + 贫铀 ${zippeDepletedOut.toFixed(2)} kg/周`,
      ],
      extraInputs: [
        { name: '氧石', amountText: `${totalYellowcake.toFixed(2)} kg/周期` },
        { name: '辐射粒子', amountText: `${irPrimaryRadbolts.toFixed(2)} 颗/周期` },
      ],
      byproducts: [{ name: '贫铀（未回用）', amountText: `${zippeDepletedOut.toFixed(2)} kg/周期` }],
      constructionMats: `${totalCalcUnits}×煅烧炉 + ${zippeUnits}×齐佩（精炼金属/铅/垫片）`,
      highlights: '管路最简单，无需接入核废料，但铀矿消耗是“贫铀循环方案”的 10 倍。',
      availableWithDlcs: hasIR,
    },
    {
      id: 'ir_reprocess',
      name: '工业革命 · 纯废料再生（0 铀矿，补少量贫铀）',
      dlc: 'industrial_rev',
      yieldLabel: '0 铀矿（需外部补微量贫铀）',
      buildingsSummary: `${totalCalcUnits} 台氧化煅烧炉 + ${zippeUnits} 台齐佩离心机`,
      primaryBuildingId: 'ir_voloxidation_calcinator_waste',
      primaryBuildingIconCategory: 'building',
      exactUnitsText: `煅烧炉 ${totalCalcUnits} 台(${totalCalcDuty.toFixed(1)}%) + 齐佩 ${zippeUnits} 台(${zippeDuty.toFixed(1)}%)`,
      avgPowerW: repAvgW,
      peakPowerW: repPeakW,
      uraniumOreKgPerCycle: 0,
      yellowcakeKgPerCycle: totalYellowcake,
      recycledDepletedKgPerCycle: zippeDepletedOut,
      machines: [
        {
          name: '氧化煅烧炉（废料再生配方）',
          buildingId: 'ir_voloxidation_calcinator_waste',
          iconCategory: 'building',
          count: totalCalcUnits,
          exactUnits: totalCalcExact,
          dutyCyclePercent: totalCalcDuty,
          avgPowerW: totalCalcExact * 3000,
          peakPowerW: totalCalcUnits * 3000,
          recipeNote: '33.33 贫铀 + 66.66 核废料 + 100 氧石 + 50 粒子 → 100 黄饼（80s/批）',
        },
        {
          name: '齐佩离心机',
          buildingId: 'ir_zippe_centrifuge',
          iconCategory: 'building',
          count: zippeUnits,
          exactUnits: zippeExact,
          dutyCyclePercent: zippeDuty,
          avgPowerW: zippeExact * 800,
          peakPowerW: zippeUnits * 800,
          recipeNote: `产 ${requiredEnrichedKgPerCycle.toFixed(1)} kg/周浓缩铀 + ${zippeDepletedOut.toFixed(2)} kg/周贫铀（全部回炉）`,
        },
      ],
      flowSteps: [
        `① 贫铀 ${repDepletedTotalNeeded.toFixed(2)} kg（齐佩自产 ${zippeDepletedOut.toFixed(2)} + 外补 ${repDepletedNetMakeup.toFixed(2)}）+ 核废料 ${repWasteNeeded.toFixed(2)} kg → 产 ${totalYellowcake.toFixed(2)} kg 黄饼`,
        `② 黄饼 ${totalYellowcake.toFixed(2)} kg → 齐佩离心机 → ${requiredEnrichedKgPerCycle.toFixed(1)} kg 浓缩铀 + ${zippeDepletedOut.toFixed(2)} kg 贫铀（回炉）`,
      ],
      extraInputs: [
        { name: '本堆核废料回用', amountText: `${repWasteNeeded.toFixed(2)} kg/周期（仅占产出 ${repWasteSharePct.toFixed(2)}%）` },
        { name: '外部净补贫铀', amountText: `${repDepletedNetMakeup.toFixed(2)} kg/周期` },
        { name: '氧石', amountText: `${totalYellowcake.toFixed(2)} kg/周期` },
        { name: '辐射粒子', amountText: `${repRadbolts.toFixed(2)} 颗/周期` },
      ],
      byproducts: [{ name: '剩余可利用核废料', amountText: `${repWasteSurplus.toFixed(1)} kg/周期` }],
      constructionMats: `${totalCalcUnits}×煅烧炉 + ${zippeUnits}×齐佩（精炼金属/铅/垫片）`,
      highlights: `完全不消耗铀矿！仅需消化反应堆 ${repWasteSharePct.toFixed(2)}% 的核废料并外补 ${repDepletedNetMakeup.toFixed(2)} kg/周贫铀（适合前期囤有大量贫铀的存档）。`,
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
  const maxWater = 5000;
  const minWater = 700;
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

  // Peak safe reference per single reactor (both Vanilla and ABWR share Reactor.cs CLRR physics)
  const peakSafeWaterFlowGs = getSafeMinClrrWaterGs(input.waterInletTempC);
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
  const startW = 800;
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

  // Both Vanilla Research Reactor and IR ABWR share the monotonic safe CLRR branch [safeMinW .. fullWaterW]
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
