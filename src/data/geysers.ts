import { IR_GEYSERS, IR_MATERIALS } from './industrialRevolution';
import { MATERIAL_MAP } from './materials';
import { FissureStageMode, GeyserInstance, GeyserSpec } from '../types/oni';

const COMBINED_MATERIAL_MAP = Object.fromEntries([
  ...Object.entries(MATERIAL_MAP),
  ...IR_MATERIALS.map((m) => [m.id, m] as const),
]);

export const GEYSERS: GeyserSpec[] = [
  // === WATER & LIQUID GEYSERS ===
  {
    id: 'cool_steam_vent',
    name: '低温蒸汽喷孔',
    enName: 'Cool Steam Vent',
    dlc: 'base',
    category: 'water',
    outputMaterialId: 'steam',
    outputTempC: 110,
    defaultEruptionRateGs: 4500,
    defaultEruptionDurationSec: 360,
    defaultEruptionPeriodSec: 600,
    defaultActiveCycles: 65,
    defaultTotalPeriodCycles: 115,
    note: '输出 110°C 蒸汽，需冷凝降温后供水；全周期均值约 1,500 g/s（900 kg/周期）。',
  },
  {
    id: 'steam_vent',
    name: '蒸汽喷孔',
    enName: 'Steam Vent',
    dlc: 'base',
    category: 'water',
    outputMaterialId: 'steam',
    outputTempC: 500,
    defaultEruptionRateGs: 2250,
    defaultEruptionDurationSec: 360,
    defaultEruptionPeriodSec: 600,
    defaultActiveCycles: 65,
    defaultTotalPeriodCycles: 115,
    note: '输出 500°C 高温蒸汽，可直接驱动蒸汽涡轮机发电并回收 95°C 清水。',
  },
  {
    id: 'water_geyser',
    name: '清水泉',
    enName: 'Water Geyser',
    dlc: 'base',
    category: 'water',
    outputMaterialId: 'water',
    outputTempC: 95,
    defaultEruptionRateGs: 9000,
    defaultEruptionDurationSec: 360,
    defaultEruptionPeriodSec: 600,
    defaultActiveCycles: 65,
    defaultTotalPeriodCycles: 115,
    note: '最稳定的纯水源，95°C 热水直接进电解器（SPOM）或油井零浪费，均值约 3,000 g/s。',
  },
  {
    id: 'cool_slush_geyser',
    name: '低温泥浆泉',
    enName: 'Cool Slush Geyser',
    dlc: 'base',
    category: 'water',
    outputMaterialId: 'polluted_water',
    outputTempC: -10,
    defaultEruptionRateGs: 4500,
    defaultEruptionDurationSec: 360,
    defaultEruptionPeriodSec: 600,
    defaultActiveCycles: 65,
    defaultTotalPeriodCycles: 115,
    note: '-10°C 极品低温污染水，先为工业区/SPOM 散热升温，再经净水器变纯净水。',
  },
  {
    id: 'cool_salt_slush_geyser',
    name: '低温盐泥泉',
    enName: 'Cool Salt Slush Geyser',
    dlc: 'base',
    category: 'water',
    outputMaterialId: 'brine',
    outputTempC: -10,
    defaultEruptionRateGs: 4500,
    defaultEruptionDurationSec: 360,
    defaultEruptionPeriodSec: 600,
    defaultActiveCycles: 65,
    defaultTotalPeriodCycles: 115,
    note: '-10°C 浓盐水，换热升温后脱盐产出 70% 清水 + 30% 盐（铁锈脱氧机/漂白石绝配）。',
  },
  {
    id: 'polluted_water_vent',
    name: '污水泉',
    enName: 'Polluted Water Vent',
    dlc: 'base',
    category: 'water',
    outputMaterialId: 'polluted_water',
    outputTempC: 30,
    defaultEruptionRateGs: 9000,
    defaultEruptionDurationSec: 360,
    defaultEruptionPeriodSec: 600,
    defaultActiveCycles: 65,
    defaultTotalPeriodCycles: 115,
    note: '30°C 含菌污染水，极高流量（~3,000 g/s），适合顶针芦苇、乔木树或杀菌净水。',
  },
  {
    id: 'salt_water_geyser',
    name: '盐水泉',
    enName: 'Salt Water Geyser',
    dlc: 'base',
    category: 'water',
    outputMaterialId: 'salt_water',
    outputTempC: 95,
    defaultEruptionRateGs: 9000,
    defaultEruptionDurationSec: 360,
    defaultEruptionPeriodSec: 600,
    defaultActiveCycles: 65,
    defaultTotalPeriodCycles: 115,
    note: '95°C 高流量盐水（~3,000 g/s），脱盐可得 93% 清水 + 7% 盐。',
  },

  // === GAS VENTS ===
  {
    id: 'natural_gas_geyser',
    name: '天然气喷孔',
    enName: 'Natural Gas Geyser',
    dlc: 'base',
    category: 'gas',
    outputMaterialId: 'natural_gas',
    outputTempC: 150,
    defaultEruptionRateGs: 315,
    defaultEruptionDurationSec: 360,
    defaultEruptionPeriodSec: 600,
    defaultActiveCycles: 65,
    defaultTotalPeriodCycles: 115,
    note: '均值约 105 g/s（63 kg/周期），休眠期储气后可全年满载养活 1.16 台天然气发电机。',
  },
  {
    id: 'hydrogen_vent',
    name: '氢气喷孔',
    enName: 'Hydrogen Vent',
    dlc: 'base',
    category: 'gas',
    outputMaterialId: 'hydrogen',
    outputTempC: 500,
    defaultEruptionRateGs: 315,
    defaultEruptionDurationSec: 360,
    defaultEruptionPeriodSec: 600,
    defaultActiveCycles: 65,
    defaultTotalPeriodCycles: 115,
    note: '500°C 高温氢气（~105 g/s），蒸汽室先降温发电，氢气再进发电机或液氢火箭。',
  },
  {
    id: 'chlorine_gas_vent',
    name: '氯气喷孔',
    enName: 'Chlorine Gas Vent',
    dlc: 'base',
    category: 'gas',
    outputMaterialId: 'chlorine',
    outputTempC: 60,
    defaultEruptionRateGs: 315,
    defaultEruptionDurationSec: 360,
    defaultEruptionPeriodSec: 600,
    defaultActiveCycles: 65,
    defaultTotalPeriodCycles: 115,
    note: '稳定供应氯气（~105 g/s），用于盐藤、杀菌室、洁净飞鱼或冷凝液氯种释气草。',
  },
  {
    id: 'cool_chlorine_gas_vent',
    name: '低温氯气喷孔',
    enName: 'Cool Chlorine Gas Vent',
    dlc: 'base',
    category: 'gas',
    outputMaterialId: 'chlorine',
    outputTempC: 5,
    defaultEruptionRateGs: 315,
    defaultEruptionDurationSec: 360,
    defaultEruptionPeriodSec: 600,
    defaultActiveCycles: 65,
    defaultTotalPeriodCycles: 115,
    note: '5°C 低温氯气（均值约 105 g/s，产率 70–140 kg/周期），更易直接冷凝液氯或供盐藤/杀菌室。',
  },
  {
    id: 'co2_vent',
    name: '二氧化碳喷孔',
    enName: 'Carbon Dioxide Vent',
    dlc: 'base',
    category: 'gas',
    outputMaterialId: 'carbon_dioxide',
    outputTempC: 500,
    defaultEruptionRateGs: 315,
    defaultEruptionDurationSec: 360,
    defaultEruptionPeriodSec: 600,
    defaultActiveCycles: 65,
    defaultTotalPeriodCycles: 115,
    note: '500°C 高温 CO2，供给熔岩浮油生物产石油、史前叶块兽产藻或寒霜气囊芦荟产氧石。',
  },
  {
    id: 'co2_geyser',
    name: '二氧化碳泉',
    enName: 'Carbon Dioxide Geyser',
    dlc: 'base',
    category: 'gas',
    outputMaterialId: 'liquid_co2',
    outputTempC: -55.15,
    defaultEruptionRateGs: 315,
    defaultEruptionDurationSec: 360,
    defaultEruptionPeriodSec: 600,
    defaultActiveCycles: 65,
    defaultTotalPeriodCycles: 115,
    note: '-55.15°C 液态 CO2，可先作为局部冷源再气化供给浮油生物/气囊芦荟/碳酸饮料机。',
  },
  {
    id: 'hot_po2_vent',
    name: '高温污氧喷孔',
    enName: 'Hot Polluted Oxygen Vent',
    dlc: 'base',
    category: 'gas',
    outputMaterialId: 'polluted_oxygen',
    outputTempC: 500,
    defaultEruptionRateGs: 315,
    defaultEruptionDurationSec: 360,
    defaultEruptionPeriodSec: 600,
    defaultActiveCycles: 65,
    defaultTotalPeriodCycles: 115,
    note: '500°C 无菌污染氧（~105 g/s），降温后配空气净化器产出氧气 + 粘土（烧陶瓷）或喂喷浮飞鱼。',
  },
  {
    id: 'infectious_po2_vent',
    name: '含菌污氧喷孔',
    enName: 'Infectious Polluted Oxygen Vent',
    dlc: 'base',
    category: 'gas',
    outputMaterialId: 'polluted_oxygen',
    outputTempC: 60,
    defaultEruptionRateGs: 315,
    defaultEruptionDurationSec: 360,
    defaultEruptionPeriodSec: 600,
    defaultActiveCycles: 65,
    defaultTotalPeriodCycles: 115,
    note: '60°C 含粘液肺病菌污染氧（~105 g/s），空气净化器净化为纯氧+粘土后病菌自动消亡。',
  },

  // === OIL, SULFUR & MAGMA VOLCANOES ===
  {
    id: 'leaky_oil_fissure',
    name: '渗油裂缝',
    enName: 'Leaky Oil Fissure',
    dlc: 'base',
    category: 'volcano_oil',
    outputMaterialId: 'crude_oil',
    outputTempC: 326.85,
    defaultEruptionRateGs: 200,
    defaultEruptionDurationSec: 600,
    defaultEruptionPeriodSec: 600,
    defaultActiveCycles: 100,
    defaultTotalPeriodCycles: 100,
    note: '无休眠持续渗出 326.85°C 高温原油（均值约 100~250 g/s），微加热即可热裂解为石油。',
  },
  {
    id: 'sulfur_geyser',
    name: '液硫泉',
    enName: 'Liquid Sulfur Geyser',
    dlc: 'spaced_out',
    category: 'volcano_oil',
    outputMaterialId: 'sulfur',
    outputTempC: 165.2,
    defaultEruptionRateGs: 4500,
    defaultEruptionDurationSec: 360,
    defaultEruptionPeriodSec: 600,
    defaultActiveCycles: 65,
    defaultTotalPeriodCycles: 115,
    note: '眼冒金星专属：均值约 1,500 g/s（900 kg/周期）液硫，冷却后支撑大规模虫果果虫/甜素甲虫与虫果种植。',
  },
  {
    id: 'minor_volcano',
    name: '小型火山',
    enName: 'Minor Volcano',
    dlc: 'base',
    category: 'volcano_oil',
    outputMaterialId: 'magma',
    outputTempC: 1726.85,
    defaultEruptionRateGs: 15000,
    defaultEruptionDurationSec: 60,
    defaultEruptionPeriodSec: 1200,
    defaultActiveCycles: 65,
    defaultTotalPeriodCycles: 115,
    note: '1726.85°C 岩浆（全周期均值约 424 g/s，常见区间 400~600 g/s），固化产出火成岩供石壳哈奇产煤，并可驱动热裂解塔或地热发电。',
  },
  {
    id: 'major_volcano',
    name: '火山',
    enName: 'Volcano',
    dlc: 'base',
    category: 'volcano_oil',
    outputMaterialId: 'magma',
    outputTempC: 1726.85,
    defaultEruptionRateGs: 30000,
    defaultEruptionDurationSec: 65,
    defaultEruptionPeriodSec: 1200,
    defaultActiveCycles: 65,
    defaultTotalPeriodCycles: 115,
    note: '大型热源（全周期均值约 918 g/s，常见区间 800~1,200 g/s 岩浆），同时提供海量火成岩与 ~1,200+ W 持续地热发电潜能。',
  },

  // === METAL VOLCANOES (ALL 8 WIKI TYPES) ===
  {
    id: 'copper_volcano',
    name: '铜火山',
    enName: 'Copper Volcano',
    dlc: 'base',
    category: 'metal_volcano',
    outputMaterialId: 'copper',
    outputTempC: 2226.85,
    defaultEruptionRateGs: 10000,
    defaultEruptionDurationSec: 30,
    defaultEruptionPeriodSec: 600,
    defaultActiveCycles: 65,
    defaultTotalPeriodCycles: 115,
    note: 'Wiki 均值 ~300 g/s（180 kg/周期）精炼铜，2226.85°C 高温金属配 1 台蒸汽涡轮机即可完全驯服冷却。',
  },
  {
    id: 'iron_volcano',
    name: '铁火山',
    enName: 'Iron Volcano',
    dlc: 'base',
    category: 'metal_volcano',
    outputMaterialId: 'iron',
    outputTempC: 2526.85,
    defaultEruptionRateGs: 10000,
    defaultEruptionDurationSec: 30,
    defaultEruptionPeriodSec: 600,
    defaultActiveCycles: 65,
    defaultTotalPeriodCycles: 115,
    note: '炼钢核心永动源！均值 ~300 g/s（180 kg/周期）精炼铁，2526.85°C 高热量建议配 1~2 台蒸汽涡轮机。',
  },
  {
    id: 'gold_volcano',
    name: '金火山',
    enName: 'Gold Volcano',
    dlc: 'base',
    category: 'metal_volcano',
    outputMaterialId: 'gold',
    outputTempC: 2626.85,
    defaultEruptionRateGs: 10000,
    defaultEruptionDurationSec: 30,
    defaultEruptionPeriodSec: 600,
    defaultActiveCycles: 65,
    defaultTotalPeriodCycles: 115,
    note: '精炼金比热容极低 (0.129)，发热量最小最易开发，均值 ~300 g/s（180 kg/周期），氧石/超级冷却剂必备。',
  },
  {
    id: 'aluminum_volcano',
    name: '铝火山',
    enName: 'Aluminum Volcano',
    dlc: 'spaced_out',
    category: 'metal_volcano',
    outputMaterialId: 'aluminum',
    outputTempC: 1726.85,
    defaultEruptionRateGs: 10000,
    defaultEruptionDurationSec: 30,
    defaultEruptionPeriodSec: 600,
    defaultActiveCycles: 65,
    defaultTotalPeriodCycles: 115,
    note: '眼冒金星最高导热常规金属 (TC=205) 且高比热 (0.91)，热通量巨大，需 2 台蒸汽涡轮机驯服。',
  },
  {
    id: 'cobalt_volcano',
    name: '钴火山',
    enName: 'Cobalt Volcano',
    dlc: 'spaced_out',
    category: 'metal_volcano',
    outputMaterialId: 'cobalt',
    outputTempC: 2226.85,
    defaultEruptionRateGs: 10000,
    defaultEruptionDurationSec: 30,
    defaultEruptionPeriodSec: 600,
    defaultActiveCycles: 65,
    defaultTotalPeriodCycles: 115,
    note: '眼冒金星常见精炼金属源，均值 ~300 g/s（180 kg/周期），导热与耐热均衡。',
  },
  {
    id: 'tungsten_volcano',
    name: '钨火山',
    enName: 'Tungsten Volcano',
    dlc: 'spaced_out',
    category: 'metal_volcano',
    outputMaterialId: 'tungsten',
    outputTempC: 3726.85,
    defaultEruptionRateGs: 10000,
    defaultEruptionDurationSec: 30,
    defaultEruptionPeriodSec: 600,
    defaultActiveCycles: 65,
    defaultTotalPeriodCycles: 115,
    note: '眼冒金星终极耐高温金属（3726.85°C 喷发），是合成导热质 (Thermium) 的核心原料。',
  },
  {
    id: 'niobium_volcano',
    name: '铌火山',
    enName: 'Niobium Volcano',
    dlc: 'spaced_out',
    category: 'metal_volcano',
    outputMaterialId: 'niobium',
    outputTempC: 3226.85,
    defaultEruptionRateGs: 25000,
    defaultEruptionDurationSec: 18,
    defaultEruptionPeriodSec: 600,
    defaultActiveCycles: 65,
    defaultTotalPeriodCycles: 115,
    note: '眼冒金星超导星专属，产出高价值精炼铌（均值约 400~800 g/s），用于合成导热质。',
  },
  {
    id: 'nickel_volcano',
    name: '镍火山',
    enName: 'Nickel Volcano',
    dlc: 'prehistoric',
    category: 'metal_volcano',
    outputMaterialId: 'nickel',
    outputTempC: 2226.85,
    defaultEruptionRateGs: 10000,
    defaultEruptionDurationSec: 30,
    defaultEruptionPeriodSec: 600,
    defaultActiveCycles: 65,
    defaultTotalPeriodCycles: 115,
    note: '史前行星专属金属火山，均值 ~300 g/s（180 kg/周期）精炼镍，性能近似精炼铁。',
  },

  // ======================== AQUATIC PLANET PACK GEYSERS ========================
  {
    id: 'polluted_brine_vent',
    name: '污染浓盐泉',
    enName: 'Polluted Brine Vent',
    dlc: 'aquatic',
    category: 'water',
    outputMaterialId: 'polluted_brine',
    outputTempC: 95.0,
    defaultEruptionRateGs: 3000,
    defaultEruptionDurationSec: 300,
    defaultEruptionPeriodSec: 600,
    defaultActiveCycles: 65,
    defaultTotalPeriodCycles: 115,
    note: '水生深渊生态专属喷孔，活跃期均值 1,500 g/s（含休眠全周期约 848 g/s）污染浓盐水；可直接灌溉管虫产塑料，或加热蒸发淡化提盐与清水。',
  },
  {
    id: 'thermal_gas_fissure',
    name: '深海热气裂缝',
    enName: 'Thermal Gas Fissure',
    dlc: 'aquatic',
    category: 'gas',
    outputMaterialId: 'natural_gas',
    outputTempC: 150.0,
    defaultEruptionRateGs: 260,
    defaultEruptionDurationSec: 360,
    defaultEruptionPeriodSec: 600,
    defaultActiveCycles: 65,
    defaultTotalPeriodCycles: 115,
    twoStageDrill: {
      drillOutputMaterialId: 'sulfur',
      defaultDrillOutputKgPerCycle: 500,
      drillInputMaterialId: 'diamond',
      defaultDrillInputKgPerCycle: 10,
      drillPeakPowerW: 960,
      defaultDrillDutyFraction: 0.15,
      stage1Label: '第一段：喷发天然气',
      stage2Label: '第二段：钻机破除产硫',
      drillBuildingName: '海洋钻机',
    },
    note: '水生深渊两段式裂缝：① 喷发段释放 150°C 高压天然气，随喷发逐渐凝结硫壳并堵塞；② 破除段需架设海洋钻机（峰值 960W、耗钻石）清理硫堵塞产出固态硫（默认 ~500 kg/周期）后方可恢复天然气喷发。',
  },
  {
    id: 'tidal_spring',
    name: '潮汐泉',
    enName: 'Tidal Spring',
    dlc: 'aquatic',
    category: 'water',
    outputMaterialId: 'salt_water',
    outputTempC: 25.0,
    defaultEruptionRateGs: 4000,
    defaultEruptionDurationSec: 240,
    defaultEruptionPeriodSec: 600,
    defaultActiveCycles: 70,
    defaultTotalPeriodCycles: 115,
    note: '水生沙滩生态涌泉：周期性高流量涌出常温盐水，可驱动潮汐涡轮机 (Tidal Turbine) 进行水力发电！',
  },
];

export const GEYSER_MAP: Record<string, GeyserSpec> = Object.fromEntries(
  GEYSERS.map((g) => [g.id, g]),
);

const COMBINED_GEYSER_MAP: Record<string, GeyserSpec> = Object.fromEntries(
  [...GEYSERS, ...IR_GEYSERS].map((g) => [g.id, g]),
);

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
  if (mat?.state === 'gas' || (phaseRes.phaseChanged && phaseRes.outputs.some((o) => o.materialId === 'steam' || o.materialId === 'carbon_dioxide'))) {
    reservoirCapKg = 1000;
    reservoirTypeLabel = phaseRes.outputs.some((o) => o.materialId === 'steam') ? '蒸汽室/涡轮直排' : '储气库 (1t/座)';
  } else if (mat?.state === 'solid' || spec.category === 'metal_volcano') {
    reservoirCapKg = 20000;
    reservoirTypeLabel = '存储箱 (20t/座)';
  }
  const reservoirsNeeded = dormancyBufferKg > 0 ? Math.ceil(dormancyBufferKg / reservoirCapKg) : 0;

  // Extractable thermal energy for Steam Turbines (877.6 kDTU/s -> 850 W)
  const steamOut = phaseRes.outputs.find((o) => o.materialId === 'steam');
  let extractableHeatKdtu = 0;
  let estimatedTurbineW = 0;
  if (steamOut && steamOut.amountPerCycle > 0 && tunedTempC >= 125) {
    // Steam enters Steam Turbine >= 125°C and condenses to 95°C Water (SHC = 4.179)
    const steamGs = (steamOut.amountPerCycle * 1000) / 600;
    extractableHeatKdtu = (steamGs * 4.179 * (tunedTempC - 95)) / 1000;
    const rawPowerW = (extractableHeatKdtu / 877.6) * 850;
    // Each turbine handles 2 kg/s max (850 W cap per 2 kg/s when T > 200°C)
    const maxCapW = (steamGs / 2000) * 850;
    estimatedTurbineW = tunedTempC > 200 ? Math.min(rawPowerW, maxCapW) : rawPowerW;
  } else {
    const shc = mat?.shc || 0.45;
    const deltaT = tunedTempC > 130 ? tunedTempC - 125 : 0;
    extractableHeatKdtu = (overallAvgGs * shc * deltaT) / 1000;
    estimatedTurbineW = extractableHeatKdtu > 0 ? (extractableHeatKdtu / 877.6) * 850 : 0;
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
