import { getActiveBuildings, getActiveMaterials, getDlcCatalogKey } from './activeCatalog';
import { getLoadedPackGeysers, subscribeContentPacks } from './contentPackRegistry';
import { GEYSERS } from './geysers';
import { applyBlueprintConstruction } from './blueprintConstruction';
import { EXTRA_BLUEPRINT_BUILDING_DEFS } from './blueprintExtraBuildings';
import { applyDecompMissingPorts } from './blueprintDecompPorts';
import type {
  BlueprintBuildRule,
  BlueprintBuildingDef,
  BlueprintCategory,
  BlueprintPortDef,
  BlueprintRoomTag,
  ConduitLayerType,
  ConduitVariantId,
  WireTierId,
} from '../types/blueprint';
import type { BuildingRecipe, DlcId, GeyserSpec, MaterialItem } from '../types/oni';

export interface WireTierSpec {
  id: WireTierId;
  name: string;
  shortName: string;
  enName: string;
  maxWatts: number;
  dlc: DlcId;
  massPerTileKg: number;
  defaultMaterialId: string;
  strokeColor: string;
  jacketColor?: string;
  lineWidth: number;
  note: string;
}

export const WIRE_TIER_SPECS: Record<WireTierId, WireTierSpec> = {
  wire_1kw: {
    id: 'wire_1kw',
    name: '电线 (1 kW)',
    shortName: '1kW 电线',
    enName: 'Wire',
    maxWatts: 1000,
    dlc: 'base',
    massPerTileKg: 25,
    defaultMaterialId: 'iron_ore',
    strokeColor: '#F59E0B',
    lineWidth: 2.2,
    note: '基础支路线缆，上限 1,000 W（25 kg 金属矿），可穿过砖块铺设。',
  },
  wire_2kw: {
    id: 'wire_2kw',
    name: '导线 (2 kW)',
    shortName: '2kW 导线',
    enName: 'Conductive Wire',
    maxWatts: 2000,
    dlc: 'base',
    massPerTileKg: 25,
    defaultMaterialId: 'gold',
    strokeColor: '#FACC15',
    lineWidth: 3.2,
    note: '精炼金属支路线缆，上限 2,000 W（25 kg 精炼金属），装饰惩罚 0。',
  },
  wire_4kw_insulated: {
    id: 'wire_4kw_insulated',
    name: '绝缘导线 (4 kW)',
    shortName: '4kW 绝缘导线',
    enName: 'Insulated Conductive Wire',
    maxWatts: 4000,
    dlc: 'aquatic',
    massPerTileKg: 35,
    defaultMaterialId: 'gold',
    strokeColor: '#FDE047',
    jacketColor: '#0EA5E9',
    lineWidth: 4.0,
    note: '水生 DLC / U60 新版 4,000 W 绝缘导线（25 kg 精炼金属 + 10 kg 橡胶/塑料），完美匹配大型变压器 4 kW 支路输出！',
  },
  heavi_20kw: {
    id: 'heavi_20kw',
    name: '高负荷电线 (20 kW)',
    shortName: '20kW 高负荷',
    enName: 'Heavi-Watt Wire',
    maxWatts: 20000,
    dlc: 'base',
    massPerTileKg: 100,
    defaultMaterialId: 'iron_ore',
    strokeColor: '#EA580C',
    jacketColor: '#7C2D12',
    lineWidth: 5.5,
    note: '主干供电线缆，上限 20,000 W（100 kg 金属矿），不可直接穿过砖块（需用接合板）。',
  },
  heavi_50kw: {
    id: 'heavi_50kw',
    name: '高负荷导线 (50 kW)',
    shortName: '50kW 高负荷导线',
    enName: 'Heavi-Watt Conductive Wire',
    maxWatts: 50000,
    dlc: 'base',
    massPerTileKg: 100,
    defaultMaterialId: 'gold',
    strokeColor: '#FB923C',
    jacketColor: '#431407',
    lineWidth: 6.4,
    note: '超高压精炼金属主干线缆，上限 50,000 W（100 kg 精炼金属），配合接合板跨墙。',
  },
};

export interface ConduitVariantSpec {
  id: ConduitVariantId;
  layer: ConduitLayerType;
  name: string;
  shortName: string;
  enName: string;
  dlc: DlcId;
  color: string;
  accentColor?: string;
  lineWidth: number;
  massPerTileKg: number;
  defaultMaterialId: string;
  maxWatts?: number;
  note: string;
}

export const CONDUIT_VARIANT_SPECS: Record<ConduitVariantId, ConduitVariantSpec> = {
  liquid_pipe: {
    id: 'liquid_pipe',
    layer: 'liquid',
    name: '液体管道',
    shortName: '普通水管',
    enName: 'Liquid Pipe',
    dlc: 'base',
    color: '#0EA5E9',
    lineWidth: 4.2,
    massPerTileKg: 100,
    defaultMaterialId: 'igneous_rock',
    note: '标准输液管，流量上限 10 kg/s。',
  },
  insulated_liquid_pipe: {
    id: 'insulated_liquid_pipe',
    layer: 'liquid',
    name: '隔热液体管道',
    shortName: '隔热水管',
    enName: 'Insulated Liquid Pipe',
    dlc: 'base',
    color: '#0284C7',
    accentColor: '#F59E0B',
    lineWidth: 5.2,
    massPerTileKg: 400,
    defaultMaterialId: 'igneous_rock',
    note: '大幅降低管道内液体与环境换热，适合液冷/高温流体。',
  },
  radiant_liquid_pipe: {
    id: 'radiant_liquid_pipe',
    layer: 'liquid',
    name: '导热液体管道',
    shortName: '导热水管',
    enName: 'Radiant Liquid Pipe',
    dlc: 'base',
    color: '#38BDF8',
    accentColor: '#E0F2FE',
    lineWidth: 4.8,
    massPerTileKg: 50,
    defaultMaterialId: 'gold',
    note: '双倍导热系数（50 kg 精炼金属），用于蒸汽室冷却、散热盘管与模块温控。',
  },
  gas_pipe: {
    id: 'gas_pipe',
    layer: 'gas',
    name: '气体管道',
    shortName: '普通气管',
    enName: 'Gas Pipe',
    dlc: 'base',
    color: '#10B981',
    lineWidth: 4.0,
    massPerTileKg: 25,
    defaultMaterialId: 'igneous_rock',
    note: '标准输气管（25 kg 矿物/金属矿），流量上限 1 kg/s (1,000 g/s)。',
  },
  insulated_gas_pipe: {
    id: 'insulated_gas_pipe',
    layer: 'gas',
    name: '隔热气体管道',
    shortName: '隔热气管',
    enName: 'Insulated Gas Pipe',
    dlc: 'base',
    color: '#059669',
    accentColor: '#F59E0B',
    lineWidth: 5.0,
    massPerTileKg: 400,
    defaultMaterialId: 'igneous_rock',
    note: '减少高温氧气/氢气/天然气输运散热（400 kg 矿物原料）。',
  },
  radiant_gas_pipe: {
    id: 'radiant_gas_pipe',
    layer: 'gas',
    name: '导热气体管道',
    shortName: '导热气管',
    enName: 'Radiant Gas Pipe',
    dlc: 'base',
    color: '#34D399',
    accentColor: '#D1FAE5',
    lineWidth: 4.6,
    massPerTileKg: 25,
    defaultMaterialId: 'iron_ore',
    note: '强化气体与周围环境热交换（25 kg 金属矿），适合制氧出气预冷。',
  },
  wire_1kw: {
    id: 'wire_1kw',
    layer: 'power',
    name: WIRE_TIER_SPECS.wire_1kw.name,
    shortName: WIRE_TIER_SPECS.wire_1kw.shortName,
    enName: WIRE_TIER_SPECS.wire_1kw.enName,
    dlc: 'base',
    color: WIRE_TIER_SPECS.wire_1kw.strokeColor,
    lineWidth: WIRE_TIER_SPECS.wire_1kw.lineWidth,
    massPerTileKg: WIRE_TIER_SPECS.wire_1kw.massPerTileKg,
    defaultMaterialId: WIRE_TIER_SPECS.wire_1kw.defaultMaterialId,
    maxWatts: 1000,
    note: WIRE_TIER_SPECS.wire_1kw.note,
  },
  wire_2kw: {
    id: 'wire_2kw',
    layer: 'power',
    name: WIRE_TIER_SPECS.wire_2kw.name,
    shortName: WIRE_TIER_SPECS.wire_2kw.shortName,
    enName: WIRE_TIER_SPECS.wire_2kw.enName,
    dlc: 'base',
    color: WIRE_TIER_SPECS.wire_2kw.strokeColor,
    lineWidth: WIRE_TIER_SPECS.wire_2kw.lineWidth,
    massPerTileKg: WIRE_TIER_SPECS.wire_2kw.massPerTileKg,
    defaultMaterialId: WIRE_TIER_SPECS.wire_2kw.defaultMaterialId,
    maxWatts: 2000,
    note: WIRE_TIER_SPECS.wire_2kw.note,
  },
  wire_4kw_insulated: {
    id: 'wire_4kw_insulated',
    layer: 'power',
    name: WIRE_TIER_SPECS.wire_4kw_insulated.name,
    shortName: WIRE_TIER_SPECS.wire_4kw_insulated.shortName,
    enName: WIRE_TIER_SPECS.wire_4kw_insulated.enName,
    dlc: 'aquatic',
    color: WIRE_TIER_SPECS.wire_4kw_insulated.strokeColor,
    accentColor: WIRE_TIER_SPECS.wire_4kw_insulated.jacketColor,
    lineWidth: WIRE_TIER_SPECS.wire_4kw_insulated.lineWidth,
    massPerTileKg: WIRE_TIER_SPECS.wire_4kw_insulated.massPerTileKg,
    defaultMaterialId: WIRE_TIER_SPECS.wire_4kw_insulated.defaultMaterialId,
    maxWatts: 4000,
    note: WIRE_TIER_SPECS.wire_4kw_insulated.note,
  },
  heavi_20kw: {
    id: 'heavi_20kw',
    layer: 'power',
    name: WIRE_TIER_SPECS.heavi_20kw.name,
    shortName: WIRE_TIER_SPECS.heavi_20kw.shortName,
    enName: WIRE_TIER_SPECS.heavi_20kw.enName,
    dlc: 'base',
    color: WIRE_TIER_SPECS.heavi_20kw.strokeColor,
    accentColor: WIRE_TIER_SPECS.heavi_20kw.jacketColor,
    lineWidth: WIRE_TIER_SPECS.heavi_20kw.lineWidth,
    massPerTileKg: WIRE_TIER_SPECS.heavi_20kw.massPerTileKg,
    defaultMaterialId: WIRE_TIER_SPECS.heavi_20kw.defaultMaterialId,
    maxWatts: 20000,
    note: WIRE_TIER_SPECS.heavi_20kw.note,
  },
  heavi_50kw: {
    id: 'heavi_50kw',
    layer: 'power',
    name: WIRE_TIER_SPECS.heavi_50kw.name,
    shortName: WIRE_TIER_SPECS.heavi_50kw.shortName,
    enName: WIRE_TIER_SPECS.heavi_50kw.enName,
    dlc: 'base',
    color: WIRE_TIER_SPECS.heavi_50kw.strokeColor,
    accentColor: WIRE_TIER_SPECS.heavi_50kw.jacketColor,
    lineWidth: WIRE_TIER_SPECS.heavi_50kw.lineWidth,
    massPerTileKg: WIRE_TIER_SPECS.heavi_50kw.massPerTileKg,
    defaultMaterialId: WIRE_TIER_SPECS.heavi_50kw.defaultMaterialId,
    maxWatts: 50000,
    note: WIRE_TIER_SPECS.heavi_50kw.note,
  },
  logic_wire: {
    id: 'logic_wire',
    layer: 'automation',
    name: '自动化信号线',
    shortName: '信号线',
    enName: 'Automation Wire',
    dlc: 'base',
    color: '#22C55E',
    accentColor: '#EF4444',
    lineWidth: 2.6,
    massPerTileKg: 5,
    defaultMaterialId: 'gold',
    note: '传递绿/红自动化控制信号（5 kg 精炼金属）。',
  },
  logic_ribbon: {
    id: 'logic_ribbon',
    layer: 'automation',
    name: '信号线组',
    shortName: '信号线组',
    enName: 'Automation Ribbon',
    dlc: 'base',
    color: '#16A34A',
    accentColor: '#FACC15',
    lineWidth: 4.4,
    massPerTileKg: 25,
    defaultMaterialId: 'gold',
    note: '4 位并行自动化信号总线（25 kg 精炼金属），可配合读写器、选择器和分配器使用。',
  },
  // Industrial Revolution High-Pressure Liquid & Gas Conduits
  hp_liquid_pipe: {
    id: 'hp_liquid_pipe',
    layer: 'liquid',
    name: '高压液体管道',
    shortName: '高压液管',
    enName: 'High-Pressure Liquid Pipe',
    dlc: 'industrial_rev',
    color: '#0284C7',
    accentColor: '#7DD3FC',
    lineWidth: 5.4,
    massPerTileKg: 15,
    defaultMaterialId: 'steel',
    note: '[High Pressure] 高压液体管道（10 kg 钢/钨 + 5 kg 塑料），默认单格 40 kg/s（4×）。',
  },
  hp_radiant_liquid_pipe: {
    id: 'hp_radiant_liquid_pipe',
    layer: 'liquid',
    name: '高压导热液体管道',
    shortName: '高压导热液',
    enName: 'High-Pressure Radiant Liquid Pipe',
    dlc: 'industrial_rev',
    color: '#0369A1',
    accentColor: '#FDE047',
    lineWidth: 5.6,
    massPerTileKg: 30,
    defaultMaterialId: 'steel',
    note: '[High Pressure] 高压导热液体管道（30 kg 钢/钨），默认单格 40 kg/s（4×）并高效率换热。',
  },
  hp_gas_pipe: {
    id: 'hp_gas_pipe',
    layer: 'gas',
    name: '高压气体管道',
    shortName: '高压气管',
    enName: 'High-Pressure Gas Pipe',
    dlc: 'industrial_rev',
    color: '#0D9488',
    accentColor: '#99F6E4',
    lineWidth: 5.0,
    massPerTileKg: 15,
    defaultMaterialId: 'steel',
    note: '[High Pressure] 高压气体管道（10 kg 钢/钨 + 5 kg 塑料），默认单格 10 kg/s（10×）。',
  },
  hp_radiant_gas_pipe: {
    id: 'hp_radiant_gas_pipe',
    layer: 'gas',
    name: '高压导热气体管道',
    shortName: '高压导热气',
    enName: 'High-Pressure Radiant Gas Pipe',
    dlc: 'industrial_rev',
    color: '#0F766E',
    accentColor: '#FDE047',
    lineWidth: 5.2,
    massPerTileKg: 30,
    defaultMaterialId: 'steel',
    note: '[High Pressure] 高压导热气体管道（30 kg 钢/钨），默认单格 10 kg/s（10×）并高效率换热。',
  },
  conveyor_rail: {
    id: 'conveyor_rail',
    layer: 'conveyor',
    name: '运输轨道',
    shortName: '运输轨道',
    enName: 'Conveyor Rail',
    dlc: 'base',
    color: '#94A3B8',
    accentColor: '#CBD5E1',
    lineWidth: 4.4,
    massPerTileKg: 100,
    defaultMaterialId: 'iron_ore',
    note: '固体物料轨道输送（100 kg 金属矿），单格最高 20 kg/s。',
  },
  logistic_rail: {
    id: 'logistic_rail',
    layer: 'conveyor',
    name: '物流轨道',
    shortName: '物流轨道',
    enName: 'Logistic Rail',
    dlc: 'industrial_rev',
    color: '#38BDF8',
    accentColor: '#0284C7',
    lineWidth: 3.6,
    massPerTileKg: 50,
    defaultMaterialId: 'iron_ore',
    note: '[Dupes Logistics] 轻型固体物流轨道（50 kg 金属矿），默认单格 10 kg/s（0.5×）。',
  },
  hpa_solid_rail: {
    id: 'hpa_solid_rail',
    layer: 'conveyor',
    name: '重型轨道',
    shortName: '重型轨道',
    enName: 'Heavy Conveyor Rail',
    dlc: 'industrial_rev',
    color: '#EA580C',
    accentColor: '#FDBA74',
    lineWidth: 5.4,
    massPerTileKg: 100,
    defaultMaterialId: 'steel',
    note: '[High Pressure] 大容量工业重型轨道（100 kg 钢/钨），默认单格 200 kg/s（10×）。',
  },
  hpa_solid_rail_insulated: {
    id: 'hpa_solid_rail_insulated',
    layer: 'conveyor',
    name: '隔热重型轨道',
    shortName: '隔热重轨',
    enName: 'Insulated Heavy Rail',
    dlc: 'industrial_rev',
    color: '#C2410C',
    accentColor: '#E2E8F0',
    lineWidth: 5.8,
    massPerTileKg: 150,
    defaultMaterialId: 'steel',
    note: '[High Pressure] 隔热重型轨道（125 kg 钢/钨 + 25 kg 玻璃），默认单格 200 kg/s（10×）并阻隔内容物换热。',
  },
};

export const CONDUIT_VARIANTS_BY_LAYER: Record<ConduitLayerType, ConduitVariantId[]> = {
  liquid: ['liquid_pipe', 'insulated_liquid_pipe', 'radiant_liquid_pipe', 'hp_liquid_pipe', 'hp_radiant_liquid_pipe'],
  gas: ['gas_pipe', 'insulated_gas_pipe', 'radiant_gas_pipe', 'hp_gas_pipe', 'hp_radiant_gas_pipe'],
  power: ['wire_1kw', 'wire_2kw', 'wire_4kw_insulated', 'heavi_20kw', 'heavi_50kw'],
  automation: ['logic_wire', 'logic_ribbon'],
  conveyor: ['conveyor_rail', 'logistic_rail', 'hpa_solid_rail', 'hpa_solid_rail_insulated'],
};

export type LiquidVisualTextureKind = 'clear' | 'murky' | 'oily' | 'molten' | 'luminous' | 'creamy';

export interface LiquidVisualPreset {
  fill: string;
  surface: string;
  deep: string;
  texture?: LiquidVisualTextureKind;
  label?: string;
}

/**
 * Game-authentic ONI liquid colors calibrated against Klei's exported element sprites
 * (scratch/ONI_Icons_Export/matched/materials/*.png) and in-world liquid shader palette.
 */
export const LIQUID_MATERIAL_COLORS: Record<string, LiquidVisualPreset> = {
  // Core water family
  water: { fill: '#2B87E8', surface: '#7ED0FF', deep: '#1253A8', texture: 'clear', label: '清水' },
  polluted_water: { fill: '#8E8F26', surface: '#C6C852', deep: '#555613', texture: 'murky', label: '污水' },
  salt_water: { fill: '#93ABD8', surface: '#D2E0FA', deep: '#5C73A6', texture: 'clear', label: '盐水' },
  brine: { fill: '#7AC4C1', surface: '#C0F2F0', deep: '#468A88', texture: 'clear', label: '浓盐水' },
  polluted_brine: { fill: '#4B6B5C', surface: '#81A896', deep: '#2B4036', texture: 'murky', label: '污染浓盐水' },
  // Hydrocarbons & oils
  crude_oil: { fill: '#351B52', surface: '#6C4894', deep: '#1B0B2E', texture: 'oily', label: '原油' },
  petroleum: { fill: '#E8AC1A', surface: '#FFE26A', deep: '#A67208', texture: 'oily', label: '石油' },
  naphtha: { fill: '#A32CE0', surface: '#DF88FF', deep: '#641294', texture: 'oily', label: '石脑油' },
  ethanol: { fill: '#1FD16A', surface: '#7EFFB5', deep: '#0B853E', texture: 'clear', label: '乙醇' },
  biodiesel: { fill: '#D9BC4A', surface: '#F7E494', deep: '#947C22', texture: 'oily', label: '生物柴油' },
  phyto_oil: { fill: '#94A62C', surface: '#CCD968', deep: '#5E6B15', texture: 'oily', label: '植物油' },
  gunk: { fill: '#4A3F38', surface: '#7C6D63', deep: '#261F1B', texture: 'oily', label: '粘渣油' },
  lubricant: { fill: '#B684A8', surface: '#E8C2DD', deep: '#7A4F6E', texture: 'oily', label: '齿轮膏' },
  // High-tech & cryogenic liquids
  super_coolant: { fill: '#36B89D', surface: '#8BF5DF', deep: '#1B7A67', texture: 'luminous', label: '超冷' },
  visco_gel: { fill: '#5B2DC9', surface: '#A784FF', deep: '#35128A', texture: 'luminous', label: '粘性凝胶' },
  nuclear_waste: { fill: '#7BB30A', surface: '#C8F74A', deep: '#4B7004', texture: 'luminous', label: '核废料' },
  liquid_oxygen: { fill: '#4EA3B8', surface: '#9BE4F5', deep: '#286978', texture: 'clear', label: '液氧' },
  liquid_hydrogen: { fill: '#E82074', surface: '#FF85BA', deep: '#9E0E4B', texture: 'luminous', label: '液氢' },
  liquid_methane: { fill: '#E89012', surface: '#FFD075', deep: '#9E5C04', texture: 'clear', label: '液态甲烷' },
  liquid_chlorine: { fill: '#38B82E', surface: '#8CF084', deep: '#1E7518', texture: 'clear', label: '液态氯' },
  liquid_co2: { fill: '#767FA8', surface: '#B4BDE3', deep: '#495070', texture: 'clear', label: '液态二氧化碳' },
  // Bio & DLC specialty liquids
  brackene: { fill: '#C8E8E2', surface: '#F2FFFC', deep: '#8FB5AE', texture: 'creamy', label: '咸乳' },
  nectar: { fill: '#EFE6C6', surface: '#FFFDF0', deep: '#C2B488', texture: 'creamy', label: '花蜜' },
  resin: { fill: '#C98918', surface: '#F7C65E', deep: '#875608', texture: 'oily', label: '树液' },
  natural_resin: { fill: '#CC8B1B', surface: '#F8CA66', deep: '#8A590A', texture: 'oily', label: '树脂' },
  mercury: { fill: '#7B98B5', surface: '#C5DCF0', deep: '#4B6680', texture: 'oily', label: '汞' },
  raw_egg: { fill: '#E8AE42', surface: '#FFE08A', deep: '#A6751E', texture: 'creamy', label: '生蛋' },
  mucin: { fill: '#82A182', surface: '#BCD9BC', deep: '#526E52', texture: 'creamy', label: '粘蛋白' },
  ovolene: { fill: '#D484C2', surface: '#F7C1EC', deep: '#944C84', texture: 'creamy', label: '卵浆' },
  squid_ink: { fill: '#32247A', surface: '#7262C7', deep: '#1A114A', texture: 'oily', label: '鱿鱼墨汁' },
  latex: { fill: '#A2D4D9', surface: '#DAF6F9', deep: '#6A9DA3', texture: 'creamy', label: '胶乳' },
  liquid_sucrose: { fill: '#E6DEC8', surface: '#FFFBF0', deep: '#B8AC90', texture: 'creamy', label: '液态蔗糖' },
  molten_sucrose: { fill: '#E6DEC8', surface: '#FFFBF0', deep: '#B8AC90', texture: 'creamy', label: '熔融蔗糖' },
  // Molten & volcanic liquids
  magma: { fill: '#DE3412', surface: '#FFB538', deep: '#8F1204', texture: 'molten', label: '岩浆' },
  molten_glass: { fill: '#5ECBE6', surface: '#C2F4FF', deep: '#2E8FA8', texture: 'molten', label: '熔融玻璃' },
  liquid_sulfur: { fill: '#E6DC19', surface: '#FFF885', deep: '#A39B08', texture: 'molten', label: '液态硫' },
  liquid_phosphorus: { fill: '#8680B0', surface: '#C2BCEB', deep: '#555078', texture: 'molten', label: '液态磷' },
  molten_salt: { fill: '#EB826A', surface: '#FFC1B0', deep: '#A84C38', texture: 'molten', label: '熔融盐' },
  molten_copper: { fill: '#DF3C12', surface: '#FF9A5C', deep: '#941E05', texture: 'molten', label: '熔融铜' },
  molten_iron: { fill: '#5E92A8', surface: '#A8D8EB', deep: '#355D6E', texture: 'molten', label: '熔融铁' },
  molten_gold: { fill: '#EE5808', surface: '#FFB94A', deep: '#A33000', texture: 'molten', label: '熔融金' },
  molten_aluminum: { fill: '#6498AD', surface: '#B0DEF0', deep: '#3B6375', texture: 'molten', label: '熔融铝' },
  molten_cobalt: { fill: '#1C3AE0', surface: '#7A94FF', deep: '#0B1D8F', texture: 'molten', label: '熔融钴' },
  molten_tungsten: { fill: '#E32E12', surface: '#FF8D66', deep: '#941404', texture: 'molten', label: '熔融钨' },
  molten_lead: { fill: '#EB5C10', surface: '#FFAE5C', deep: '#9E3304', texture: 'molten', label: '熔融铅' },
  molten_steel: { fill: '#E82E52', surface: '#FF8AA1', deep: '#99122E', texture: 'molten', label: '熔融钢' },
  molten_niobium: { fill: '#4FE09B', surface: '#A8FFD4', deep: '#229660', texture: 'molten', label: '熔融铌' },
  molten_iridium: { fill: '#C9758A', surface: '#F7B5C6', deep: '#8A4355', texture: 'molten', label: '熔融铱' },
  molten_nickel: { fill: '#AED1C0', surface: '#E0F7EC', deep: '#749686', texture: 'molten', label: '熔融镍' },
  molten_uranium: { fill: '#96D410', surface: '#D6FF6B', deep: '#5E8A04', texture: 'luminous', label: '熔融铀' },
};

export const POPULAR_LIQUID_IDS = [
  'water',
  'polluted_water',
  'salt_water',
  'brine',
  'crude_oil',
  'petroleum',
  'naphtha',
  'ethanol',
  'super_coolant',
  'visco_gel',
  'nuclear_waste',
  'phyto_oil',
] as const;

export function getLiquidVisualStyle(materialId: string): {
  fill: string;
  surface: string;
  deep: string;
  texture: LiquidVisualTextureKind;
  label: string;
} {
  const preset = LIQUID_MATERIAL_COLORS[materialId];
  if (preset) {
    return {
      fill: preset.fill,
      surface: preset.surface,
      deep: preset.deep,
      texture: preset.texture || 'clear',
      label: preset.label || materialId,
    };
  }
  const mat = getActiveMaterials().find((m) => m.id === materialId);
  let hash = 0;
  for (let i = 0; i < materialId.length; i++) {
    hash = (hash * 31 + materialId.charCodeAt(i)) >>> 0;
  }
  const hue = 180 + (hash % 150);
  return {
    fill: `hsl(${hue}, 58%, 44%)`,
    surface: `hsl(${hue}, 78%, 72%)`,
    deep: `hsl(${hue}, 62%, 28%)`,
    texture: 'clear',
    label: mat?.name || materialId,
  };
}

export function getBlueprintLiquidMaterials(enabledDlcs?: DlcId[]): MaterialItem[] {
  const mats = getActiveMaterials(enabledDlcs).filter((m) => m.state === 'liquid');
  const popIdx = new Map<string, number>(POPULAR_LIQUID_IDS.map((id, i) => [id, i]));
  return [...mats].sort((a, b) => {
    const pa = popIdx.has(a.id) ? popIdx.get(a.id)! : 999;
    const pb = popIdx.has(b.id) ? popIdx.get(b.id)! : 999;
    if (pa !== pb) return pa - pb;
    return a.name.localeCompare(b.name, 'zh-CN');
  });
}

export interface GasVisualPreset {
  fill: string;
  stroke: string;
  mist: string;
  density?: 'light' | 'mid' | 'heavy';
  label?: string;
}

/**
 * Game-authentic ONI gas colors calibrated against Klei's in-world atmosphere shader
 * and exported gas element icons (scratch/ONI_Icons_Export/matched/materials/*.png).
 */
export const GAS_MATERIAL_COLORS: Record<string, GasVisualPreset> = {
  oxygen: { fill: '#6ED4F5', stroke: '#2BA4D4', mist: '#C4F7FF', density: 'mid', label: '氧气' },
  polluted_oxygen: { fill: '#8CA35D', stroke: '#5F7536', mist: '#C4D696', density: 'mid', label: '污染氧' },
  hydrogen: { fill: '#DF52A8', stroke: '#A82274', mist: '#FFA6DE', density: 'light', label: '氢气' },
  carbon_dioxide: { fill: '#484B59', stroke: '#282A36', mist: '#7A7E91', density: 'heavy', label: '二氧化碳' },
  natural_gas: { fill: '#F58020', stroke: '#C25308', mist: '#FFC285', density: 'mid', label: '天然气' },
  chlorine: { fill: '#5BC964', stroke: '#2D8F3C', mist: '#B2F5B4', density: 'heavy', label: '氯气' },
  steam: { fill: '#BBD8E8', stroke: '#739EB8', mist: '#F0FAFF', density: 'light', label: '蒸汽' },
  sour_gas: { fill: '#943B7D', stroke: '#611B4F', mist: '#D689C2', density: 'light', label: '高硫天然气' },
};

export const POPULAR_GAS_IDS = [
  'oxygen',
  'hydrogen',
  'steam',
  'carbon_dioxide',
  'chlorine',
  'natural_gas',
  'polluted_oxygen',
  'sour_gas',
] as const;

export function getGasVisualStyle(materialId: string): {
  fill: string;
  stroke: string;
  mist: string;
  density: 'light' | 'mid' | 'heavy';
  label: string;
} {
  const preset = GAS_MATERIAL_COLORS[materialId];
  if (preset) {
    return {
      fill: preset.fill,
      stroke: preset.stroke,
      mist: preset.mist,
      density: preset.density || 'mid',
      label: preset.label || materialId,
    };
  }
  const mat = getActiveMaterials().find((m) => m.id === materialId);
  let hash = 0;
  for (let i = 0; i < materialId.length; i++) {
    hash = (hash * 31 + materialId.charCodeAt(i)) >>> 0;
  }
  const hue = hash % 360;
  return {
    fill: `hsl(${hue}, 56%, 58%)`,
    stroke: `hsl(${hue}, 58%, 36%)`,
    mist: `hsl(${hue}, 74%, 82%)`,
    density: 'mid',
    label: mat?.name || materialId,
  };
}

export function getBlueprintGasMaterials(enabledDlcs?: DlcId[]): MaterialItem[] {
  const mats = getActiveMaterials(enabledDlcs).filter((m) => m.state === 'gas');
  const popIdx = new Map<string, number>(POPULAR_GAS_IDS.map((id, i) => [id, i]));
  return [...mats].sort((a, b) => {
    const pa = popIdx.has(a.id) ? popIdx.get(a.id)! : 999;
    const pb = popIdx.has(b.id) ? popIdx.get(b.id)! : 999;
    if (pa !== pb) return pa - pb;
    return a.name.localeCompare(b.name, 'zh-CN');
  });
}

export const BLUEPRINT_CATEGORY_META: Array<{
  id: BlueprintCategory;
  label: string;
  shortLabel: string;
}> = [
  // Ordered to match ONI TUNING/BUILDINGS.cs PLANORDER
  { id: 'structure', label: '基地 / 墙砖与门梯', shortLabel: '基地' },
  { id: 'oxygen', label: '氧气与净化', shortLabel: '氧气' },
  { id: 'power', label: '电力与线缆', shortLabel: '电力' },
  { id: 'food', label: '食物与烹饪', shortLabel: '食物' },
  { id: 'ranching_farm', label: '农牧与养殖', shortLabel: '农牧' },
  { id: 'plumbing', label: '液体管网', shortLabel: '水管' },
  { id: 'ventilation', label: '气体管网', shortLabel: '气管' },
  { id: 'refining', label: '精炼与化工', shortLabel: '精炼' },
  { id: 'medical', label: '医疗与卫生', shortLabel: '医疗' },
  { id: 'decor', label: '家具与装饰', shortLabel: '家具' },
  { id: 'living_science', label: '站点与科研', shortLabel: '站点' },
  { id: 'thermal', label: '实用 / 温控与辐射', shortLabel: '实用' },
  { id: 'automation', label: '自动化与逻辑', shortLabel: '自控' },
  { id: 'shipping', label: '运输与轨道', shortLabel: '物流' },
  { id: 'rocketry', label: '航天建筑（发射台/接口/观测）', shortLabel: '航天' },
  { id: 'rocket_modules', label: '火箭舱段（引擎/燃料/太空舱）', shortLabel: '火箭舱' },
  // Blueprint studio extensions
  { id: 'geysers', label: '间歇泉与地貌', shortLabel: '间歇泉' },
  { id: 'liquid_brush', label: '液体与气体', shortLabel: '气液' },
];

/**
 * Exact vanilla ONI build-menu prefab ordering extracted from:
 * - scratch/decomp_latest/TUNING/BUILDINGS.cs (PLANORDER)
 * - scratch/decomp_latest/SelectModuleSideScreen.cs (moduleButtonSortOrder)
 */
const VANILLA_PLANORDER_LIST: readonly string[] = [
  // Base
  'Ladder', 'FirePole', 'LadderFast', 'Tile', 'SnowTile', 'WoodTile', 'GasPermeableMembrane', 'MeshTile', 'RubberTile', 'InsulationTile',
  'PlasticTile', 'MetalTile', 'GlassTile', 'StorageTile', 'BunkerTile', 'CarpetTile', 'ExteriorWall', 'GlassExteriorWall', 'ExobaseHeadquarters', 'Door',
  'WoodenDoor', 'ManualPressureDoor', 'InsulatedDoor', 'PressureDoor', 'BunkerDoor', 'StorageLocker', 'StorageLockerSmart', 'LiquidReservoir', 'GasReservoir', 'ObjectDispenser',
  'TravelTube', 'TravelTubeEntrance', 'TravelTubeWallBridge',
  // Oxygen
  'MineralDeoxidizer', 'SublimationStation', 'Oxysconce', 'AlgaeHabitat', 'AirFilter', 'CO2Scrubber', 'Electrolyzer', 'RustDeoxidizer', 'UnderwaterBreathingStation',
  // Power
  'ManualGenerator', 'Generator', 'WoodGasGenerator', 'PeatGenerator', 'ReefGenerator', 'HydrogenGenerator', 'MethaneGenerator', 'PetroleumGenerator', 'SteamTurbine2', 'SolarPanel',
  'Wire', 'WireBridge', 'HighWattageWire', 'WireBridgeHighWattage', 'WireRefined', 'WireRefinedBridge', 'WireRefinedHighWattage', 'WireRefinedBridgeHighWattage', 'WireRubber', 'WireRubberBridge',
  'Battery', 'BatteryMedium', 'BatterySmart', 'ElectrobankCharger', 'SmallElectrobankDischarger', 'LargeElectrobankDischarger', 'PowerTransformerSmall', 'PowerTransformer',
  'Switch', 'LogicPowerRelay', 'TemperatureControlledSwitch', 'PressureSwitchLiquid', 'PressureSwitchGas',
  // Food
  'MicrobeMusher', 'CookingStation', 'Deepfryer', 'GourmetCookingStation', 'SpiceGrinder', 'FoodDehydrator', 'FoodRehydrator', 'Smoker', 'SushiBar', 'EggCracker',
  'KitchenTools', 'RationBox', 'Refrigerator', 'MiniFridge',
  // Farm / Ranching
  'PlanterBox', 'FarmTile', 'HydroponicFarm', 'WideFarmTile', 'LargeBackwallFarm', 'FarmStation', 'GeneticAnalysisStation', 'UnderwaterMilkFeeder',
  'CreatureDeliveryPoint', 'CritterPickUp', 'CritterDropOff', 'FishPickUp', 'FishDeliveryPoint', 'CreatureFeeder', 'FishFeeder', 'MilkFeeder', 'EggIncubator',
  'CreatureGroundTrap', 'WaterTrap', 'CreatureAirTrap', 'CritterCondo', 'UnderwaterCritterCondo', 'AirBorneCritterCondo',
  'RanchStation', 'ShearingStation', 'MilkingStation', 'UnderwaterRanchStation', 'UnderwaterShearingStation', 'UnderwaterMilkingStation',
  // Plumbing
  'Outhouse', 'FlushToilet', 'WallToilet', 'Shower', 'GunkEmptier', 'LiquidPumpingStation', 'BottleEmptier', 'BottleEmptierConduitLiquid', 'LiquidBottler',
  'LiquidConduit', 'InsulatedLiquidConduit', 'LiquidConduitRadiant', 'LiquidConduitBridge', 'LiquidPump', 'LiquidMiniPump', 'LiquidVent',
  'LiquidFilter', 'LiquidValve', 'LiquidLogicValve', 'LiquidLimitValve',
  'LiquidConduitElementSensor', 'LiquidConduitDiseaseSensor', 'LiquidConduitTemperatureSensor',
  'ModularLaunchpadPortLiquid', 'ModularLaunchpadPortLiquidUnloader', 'ContactConductivePipeBridge',
  // HVAC
  'GasConduit', 'InsulatedGasConduit', 'GasConduitRadiant', 'GasConduitBridge', 'GasPump', 'GasMiniPump', 'GasVent', 'GasVentHighPressure',
  'GasFilter', 'GasValve', 'GasLogicValve', 'GasLimitValve', 'GasBottler', 'BottleEmptierGas', 'BottleEmptierConduitGas',
  'ModularLaunchpadPortGas', 'ModularLaunchpadPortGasUnloader',
  'GasConduitElementSensor', 'GasConduitDiseaseSensor', 'GasConduitTemperatureSensor',
  // Refining
  'FabricatedWoodMaker', 'Compost', 'WaterPurifier', 'Desalinator', 'FertilizerMaker', 'AlgaeDistillery', 'EthanolDistillery', 'RockCrusher', 'Kiln', 'SludgePress',
  'MetalRefinery', 'GlassForge', 'OilRefinery', 'Polymerizer', 'RubberMaker', 'OxyliteRefinery', 'Chlorinator', 'ChemicalRefinery', 'SupermaterialRefinery', 'DiamondPress',
  'MilkFatSeparator', 'MilkPress', 'ForgeTools',
  // Medical
  'WashBasin', 'WashSink', 'HandSanitizer', 'DecontaminationShower', 'OilChanger', 'Apothecary', 'DoctorStation', 'AdvancedDoctorStation', 'MedicalCot', 'MassageTable', 'Grave',
  // Furniture / Decor
  'Shelf', 'Bed', 'LuxuryBed', 'LadderBed', 'FloorLamp', 'CeilingLight', 'GlassCeilingLight', 'SunLamp', 'MercuryCeilingLight',
  'DiningTable', 'MultiMinionDiningTable', 'WaterCooler', 'Phonobox', 'ArcadeMachine', 'EspressoMachine', 'HotTub', 'MechanicalSurfboard', 'Sauna', 'Juicer', 'SodaFountain',
  'BeachChair', 'VerticalWindTunnel', 'Trampoline', 'PixelPack', 'Telephone', 'SandboxBuilding', 'AstronautTrainingCenter',
  'FlowerVase', 'FlowerVaseWall', 'FlowerVaseHanging', 'FlowerVaseHangingFancy',
  'SmallSculpture', 'Sculpture', 'IceSculpture', 'WoodSculpture', 'MarbleSculpture', 'MetalSculpture', 'FossilSculpture', 'CeilingFossilSculpture',
  'CrownMoulding', 'CornerMoulding', 'Canvas', 'CanvasWide', 'CanvasTall', 'ItemPedestal', 'MonumentBottom', 'MonumentMiddle', 'MonumentTop', 'ParkSign',
  // Equipment / Science
  'ResearchCenter', 'AdvancedResearchCenter', 'NuclearResearchCenter', 'OrbitalResearchCenter', 'CosmicResearchCenter', 'DLC1CosmicResearchCenter',
  'Telescope', 'GeoTuner', 'DataMiner', 'PowerControlStation', 'RoleStation', 'ResetSkillsStation', 'ArtifactAnalysisStation', 'ResearchArchives',
  'WorkshopTools', 'RemoteWorkerDock', 'RemoteWorkTerminal', 'MissileFabricator', 'CraftingTable', 'AdvancedCraftingTable',
  'ClothingFabricator', 'ClothingAlterationStation', 'SuitFabricator',
  'OxygenMaskMarker', 'OxygenMaskLocker', 'SuitMarker', 'SuitLocker', 'JetSuitMarker', 'JetSuitLocker', 'LeadSuitMarker', 'LeadSuitLocker',
  // Utilities / Thermal + HEP
  'UnderwaterVentDrill', 'Campfire', 'IceKettle', 'SpaceHeater', 'LiquidHeater', 'LiquidCooledFan', 'IceCooledFan', 'IceMachine',
  'AirConditioner', 'LiquidConditioner', 'OreScrubber', 'OilWellCap', 'ThermalBlock', 'SweepBotStation',
  'RadiationLight', 'ManualHighEnergyParticleSpawner', 'NuclearReactor', 'UraniumCentrifuge', 'HighEnergyParticleSpawner', 'HighEnergyParticleRedirector', 'HEPBattery', 'HEPBridgeTile',
  // Automation
  'LogicWire', 'LogicWireBridge', 'LogicRibbon', 'LogicRibbonBridge', 'LogicSwitch', 'LogicDuplicantSensor',
  'LogicPressureSensorGas', 'LogicPressureSensorLiquid', 'LogicTemperatureSensor', 'LogicLightSensor', 'LogicWattageSensor',
  'LogicTimeOfDaySensor', 'LogicTimerSensor', 'LogicDiseaseSensor', 'LogicElementSensorGas', 'LogicElementSensorLiquid',
  'LogicCritterCountSensor', 'LogicRadiationSensor', 'LogicHEPSensor', 'LogicCounter', 'LogicAlarm', 'LogicHammer',
  'LogicInterasteroidSender', 'LogicInterasteroidReceiver', 'LogicRibbonReader', 'LogicRibbonWriter', 'FloorSwitch', 'Checkpoint', 'CometDetector',
  'LogicGateNOT', 'LogicGateAND', 'LogicGateOR', 'LogicGateBUFFER', 'LogicGateFILTER', 'LogicGateXOR', 'LogicMemory', 'LogicGateMultiplexer', 'LogicGateDemultiplexer',
  // Conveyance / Shipping
  'SolidTransferArm', 'SolidConduit', 'SolidConduitBridge', 'SolidConduitInbox', 'SolidConduitOutbox', 'SolidFilter', 'SolidVent',
  'SolidLogicValve', 'SolidLimitValve', 'SolidConduitDiseaseSensor', 'SolidConduitElementSensor', 'SolidConduitTemperatureSensor',
  'AutoMiner', 'ModularLaunchpadPortSolid', 'ModularLaunchpadPortSolidUnloader',
  // Rocketry (general buildings)
  'ClusterTelescope', 'ClusterTelescopeEnclosed', 'MissionControl', 'MissionControlCluster', 'LaunchPad', 'Gantry',
  'RocketControlStation', 'RocketInteriorPowerPlug', 'RocketInteriorLiquidInput', 'RocketInteriorLiquidOutput',
  'RocketInteriorGasInput', 'RocketInteriorGasOutput', 'RocketInteriorSolidInput', 'RocketInteriorSolidOutput',
  'LogicClusterLocationSensor', 'RailGun', 'RailGunPayloadOpener', 'LandingBeacon', 'MissileLauncher', 'ModularLaunchpadPortBridge',
  // Rocket Modules (SelectModuleSideScreen.moduleButtonSortOrder + base-game modules)
  'CO2Engine', 'SugarEngine', 'SteamEngineCluster', 'KeroseneEngineClusterSmall', 'KeroseneEngineCluster', 'BiodieselEngineCluster', 'HEPEngine', 'HydrogenEngineCluster',
  'HabitatModuleSmall', 'HabitatModuleMedium', 'RoboPilotModule', 'NoseconeBasic', 'NoseconeHarvest',
  'OrbitalCargoModule', 'ScoutModule', 'PioneerModule', 'LiquidFuelTankCluster', 'SmallOxidizerTank', 'OxidizerTankCluster', 'OxidizerTankLiquidCluster',
  'SolidCargoBaySmall', 'LiquidCargoBaySmall', 'GasCargoBaySmall', 'CargoBayCluster', 'LiquidCargoBayCluster', 'GasCargoBayCluster',
  'ResearchClusterModule', 'SpecialCargoBayCluster', 'BatteryModule', 'SolarPanelModule', 'ArtifactCargoBay', 'ScannerModule',
  'SteamEngine', 'KeroseneEngine', 'BiodieselEngine', 'SolidBooster', 'LiquidFuelTank', 'OxidizerTank', 'OxidizerTankLiquid',
  'CargoBay', 'GasCargoBay', 'LiquidCargoBay', 'CommandModule', 'RoboPilotCommandModule', 'TouristModule', 'ResearchModule', 'SpecialCargoBay', 'HydrogenEngine',
];

export const VANILLA_PLANORDER_INDEX: Record<string, number> = Object.fromEntries(
  VANILLA_PLANORDER_LIST.map((prefab, idx) => [prefab, idx]),
);

/**
 * Exact vanilla ONI PlanScreen category per gamePrefabId from scratch/decomp_latest/TUNING/BUILDINGS.cs.
 * Applied inside getBlueprintCatalog() (except split 'rocket_modules') so all 400+ buildings match
 * the in-game build menu tabs without mutating shared/catalog.json.
 */
const VANILLA_PLANORDER_CATEGORY: Record<string, BlueprintCategory> = {
  // Base -> structure
  Ladder: 'structure', FirePole: 'structure', LadderFast: 'structure', Tile: 'structure', SnowTile: 'structure',
  WoodTile: 'structure', GasPermeableMembrane: 'structure', MeshTile: 'structure', RubberTile: 'structure', InsulationTile: 'structure',
  PlasticTile: 'structure', MetalTile: 'structure', GlassTile: 'structure', StorageTile: 'structure', BunkerTile: 'structure',
  CarpetTile: 'structure', ExteriorWall: 'structure', GlassExteriorWall: 'structure', ExobaseHeadquarters: 'structure', Door: 'structure',
  WoodenDoor: 'structure', ManualPressureDoor: 'structure', InsulatedDoor: 'structure', PressureDoor: 'structure', BunkerDoor: 'structure',
  StorageLocker: 'structure', StorageLockerSmart: 'structure', LiquidReservoir: 'structure', GasReservoir: 'structure', ObjectDispenser: 'structure',
  TravelTube: 'structure', TravelTubeEntrance: 'structure', TravelTubeWallBridge: 'structure',
  // Oxygen
  MineralDeoxidizer: 'oxygen', SublimationStation: 'oxygen', Oxysconce: 'oxygen', AlgaeHabitat: 'oxygen', AirFilter: 'oxygen',
  CO2Scrubber: 'oxygen', Electrolyzer: 'oxygen', RustDeoxidizer: 'oxygen', UnderwaterBreathingStation: 'oxygen',
  // Power
  ManualGenerator: 'power', Generator: 'power', WoodGasGenerator: 'power', PeatGenerator: 'power', ReefGenerator: 'power',
  HydrogenGenerator: 'power', MethaneGenerator: 'power', PetroleumGenerator: 'power', SteamTurbine: 'power', SteamTurbine2: 'power',
  SolarPanel: 'power', Wire: 'power', WireBridge: 'power', HighWattageWire: 'power', WireBridgeHighWattage: 'power',
  WireRefined: 'power', WireRefinedBridge: 'power', WireRefinedHighWattage: 'power', WireRefinedBridgeHighWattage: 'power', WireRubber: 'power',
  WireRubberBridge: 'power', Battery: 'power', BatteryMedium: 'power', BatterySmart: 'power', ElectrobankCharger: 'power',
  SmallElectrobankDischarger: 'power', LargeElectrobankDischarger: 'power', PowerTransformerSmall: 'power', PowerTransformer: 'power', Switch: 'power',
  LogicPowerRelay: 'power', TemperatureControlledSwitch: 'power', PressureSwitchLiquid: 'power', PressureSwitchGas: 'power',
  // Food
  MicrobeMusher: 'food', CookingStation: 'food', Deepfryer: 'food', GourmetCookingStation: 'food', SpiceGrinder: 'food',
  FoodDehydrator: 'food', FoodRehydrator: 'food', Smoker: 'food', SushiBar: 'food', EggCracker: 'food',
  KitchenTools: 'food', RationBox: 'food', Refrigerator: 'food', MiniFridge: 'food',
  HightechSmallFridge: 'food', HightechBigFridge: 'food',
  // Farm -> ranching_farm
  PlanterBox: 'ranching_farm', FarmTile: 'ranching_farm', HydroponicFarm: 'ranching_farm', WideFarmTile: 'ranching_farm', LargeBackwallFarm: 'ranching_farm',
  FarmStation: 'ranching_farm', GeneticAnalysisStation: 'ranching_farm', UnderwaterMilkFeeder: 'ranching_farm', CreatureDeliveryPoint: 'ranching_farm', CritterPickUp: 'ranching_farm',
  CritterDropOff: 'ranching_farm', FishPickUp: 'ranching_farm', FishDeliveryPoint: 'ranching_farm', CreatureFeeder: 'ranching_farm', FishFeeder: 'ranching_farm',
  MilkFeeder: 'ranching_farm', EggIncubator: 'ranching_farm', CreatureGroundTrap: 'ranching_farm', WaterTrap: 'ranching_farm', CreatureAirTrap: 'ranching_farm',
  CritterCondo: 'ranching_farm', UnderwaterCritterCondo: 'ranching_farm', AirBorneCritterCondo: 'ranching_farm', RanchStation: 'ranching_farm', ShearingStation: 'ranching_farm',
  MilkingStation: 'ranching_farm', UnderwaterRanchStation: 'ranching_farm', UnderwaterShearingStation: 'ranching_farm', UnderwaterMilkingStation: 'ranching_farm',
  // Plumbing
  Outhouse: 'plumbing', FlushToilet: 'plumbing', WallToilet: 'plumbing', Shower: 'plumbing', GunkEmptier: 'plumbing',
  LiquidPumpingStation: 'plumbing', BottleEmptier: 'plumbing', BottleEmptierConduitLiquid: 'plumbing', LiquidBottler: 'plumbing', LiquidConduit: 'plumbing',
  InsulatedLiquidConduit: 'plumbing', LiquidConduitRadiant: 'plumbing', LiquidConduitBridge: 'plumbing', LiquidPump: 'plumbing', LiquidMiniPump: 'plumbing',
  LiquidVent: 'plumbing', LiquidFilter: 'plumbing', LiquidValve: 'plumbing', LiquidLogicValve: 'plumbing', LiquidLimitValve: 'plumbing',
  LiquidConduitElementSensor: 'plumbing', LiquidConduitDiseaseSensor: 'plumbing', LiquidConduitTemperatureSensor: 'plumbing', ModularLaunchpadPortLiquid: 'plumbing', ModularLaunchpadPortLiquidUnloader: 'plumbing',
  ContactConductivePipeBridge: 'plumbing',
  // HVAC -> ventilation
  GasConduit: 'ventilation', InsulatedGasConduit: 'ventilation', GasConduitRadiant: 'ventilation', GasConduitBridge: 'ventilation', GasPump: 'ventilation',
  GasMiniPump: 'ventilation', GasVent: 'ventilation', GasVentHighPressure: 'ventilation', GasFilter: 'ventilation', GasValve: 'ventilation',
  GasLogicValve: 'ventilation', GasLimitValve: 'ventilation', GasBottler: 'ventilation', BottleEmptierGas: 'ventilation', BottleEmptierConduitGas: 'ventilation',
  ModularLaunchpadPortGas: 'ventilation', ModularLaunchpadPortGasUnloader: 'ventilation', GasConduitElementSensor: 'ventilation', GasConduitDiseaseSensor: 'ventilation', GasConduitTemperatureSensor: 'ventilation',
  // Refining
  FabricatedWoodMaker: 'refining', Compost: 'refining', WaterPurifier: 'refining', Desalinator: 'refining', FertilizerMaker: 'refining',
  AlgaeDistillery: 'refining', EthanolDistillery: 'refining', RockCrusher: 'refining', Kiln: 'refining', SludgePress: 'refining',
  MetalRefinery: 'refining', GlassForge: 'refining', OilRefinery: 'refining', Polymerizer: 'refining', RubberMaker: 'refining',
  OxyliteRefinery: 'refining', Chlorinator: 'refining', ChemicalRefinery: 'refining', SupermaterialRefinery: 'refining', DiamondPress: 'refining',
  MilkFatSeparator: 'refining', MilkPress: 'refining', ForgeTools: 'refining',
  // Medical
  WashBasin: 'medical', WashSink: 'medical', HandSanitizer: 'medical', DecontaminationShower: 'medical', OilChanger: 'medical',
  Apothecary: 'medical', DoctorStation: 'medical', AdvancedDoctorStation: 'medical', MedicalCot: 'medical', MassageTable: 'medical',
  Grave: 'medical',
  // Furniture -> decor
  Shelf: 'decor', Bed: 'decor', LuxuryBed: 'decor', LadderBed: 'decor', FloorLamp: 'decor',
  CeilingLight: 'decor', GlassCeilingLight: 'decor', SunLamp: 'decor', MercuryCeilingLight: 'decor', DiningTable: 'decor',
  MultiMinionDiningTable: 'decor', WaterCooler: 'decor', Phonobox: 'decor', ArcadeMachine: 'decor', EspressoMachine: 'decor',
  HotTub: 'decor', MechanicalSurfboard: 'decor', Sauna: 'decor', Juicer: 'decor', SodaFountain: 'decor',
  BeachChair: 'decor', VerticalWindTunnel: 'decor', Trampoline: 'decor', PixelPack: 'decor', Telephone: 'decor',
  SandboxBuilding: 'decor', AstronautTrainingCenter: 'decor', FlowerVase: 'decor', FlowerVaseWall: 'decor', FlowerVaseHanging: 'decor',
  FlowerVaseHangingFancy: 'decor', SmallSculpture: 'decor', Sculpture: 'decor', IceSculpture: 'decor', WoodSculpture: 'decor',
  MarbleSculpture: 'decor', MetalSculpture: 'decor', FossilSculpture: 'decor', CeilingFossilSculpture: 'decor', CrownMoulding: 'decor',
  CornerMoulding: 'decor', Canvas: 'decor', CanvasWide: 'decor', CanvasTall: 'decor', ItemPedestal: 'decor',
  MonumentBottom: 'decor', MonumentMiddle: 'decor', MonumentTop: 'decor', ParkSign: 'decor',
  // Equipment -> living_science
  ResearchCenter: 'living_science', AdvancedResearchCenter: 'living_science', NuclearResearchCenter: 'living_science', OrbitalResearchCenter: 'living_science', CosmicResearchCenter: 'living_science',
  DLC1CosmicResearchCenter: 'living_science', Telescope: 'living_science', GeoTuner: 'living_science', DataMiner: 'living_science', PowerControlStation: 'living_science',
  RoleStation: 'living_science', ResetSkillsStation: 'living_science', ArtifactAnalysisStation: 'living_science', ResearchArchives: 'living_science', WorkshopTools: 'living_science',
  RemoteWorkerDock: 'living_science', RemoteWorkTerminal: 'living_science', MissileFabricator: 'living_science', CraftingTable: 'living_science', AdvancedCraftingTable: 'living_science',
  ClothingFabricator: 'living_science', ClothingAlterationStation: 'living_science', SuitFabricator: 'living_science', OxygenMaskMarker: 'living_science', OxygenMaskLocker: 'living_science',
  SuitMarker: 'living_science', SuitLocker: 'living_science', JetSuitMarker: 'living_science', JetSuitLocker: 'living_science', LeadSuitMarker: 'living_science',
  LeadSuitLocker: 'living_science',
  // Utilities & HEP -> thermal
  UnderwaterVentDrill: 'thermal', Campfire: 'thermal', IceKettle: 'thermal', SpaceHeater: 'thermal', LiquidHeater: 'thermal',
  LiquidCooledFan: 'thermal', IceCooledFan: 'thermal', IceMachine: 'thermal', AirConditioner: 'thermal', LiquidConditioner: 'thermal',
  OreScrubber: 'thermal', OilWellCap: 'thermal', ThermalBlock: 'thermal', SweepBotStation: 'thermal', RadiationLight: 'thermal',
  ManualHighEnergyParticleSpawner: 'thermal', NuclearReactor: 'thermal', UraniumCentrifuge: 'thermal', HighEnergyParticleSpawner: 'thermal', HighEnergyParticleRedirector: 'thermal',
  HEPBattery: 'thermal', HEPBridgeTile: 'thermal',
  // Automation
  LogicWire: 'automation', LogicWireBridge: 'automation', LogicRibbon: 'automation', LogicRibbonBridge: 'automation', LogicSwitch: 'automation',
  LogicDuplicantSensor: 'automation', LogicPressureSensorGas: 'automation', LogicPressureSensorLiquid: 'automation', LogicTemperatureSensor: 'automation', LogicLightSensor: 'automation',
  LogicWattageSensor: 'automation', LogicTimeOfDaySensor: 'automation', LogicTimerSensor: 'automation', LogicDiseaseSensor: 'automation', LogicElementSensorGas: 'automation',
  LogicElementSensorLiquid: 'automation', LogicCritterCountSensor: 'automation', LogicRadiationSensor: 'automation', LogicHEPSensor: 'automation', LogicCounter: 'automation',
  LogicAlarm: 'automation', LogicHammer: 'automation', LogicInterasteroidSender: 'automation', LogicInterasteroidReceiver: 'automation', LogicRibbonReader: 'automation',
  LogicRibbonWriter: 'automation', FloorSwitch: 'automation', Checkpoint: 'automation', CometDetector: 'automation', LogicGateNOT: 'automation',
  LogicGateAND: 'automation', LogicGateOR: 'automation', LogicGateBUFFER: 'automation', LogicGateFILTER: 'automation', LogicGateXOR: 'automation',
  LogicMemory: 'automation', LogicGateMultiplexer: 'automation', LogicGateDemultiplexer: 'automation',
  // Conveyance -> shipping
  SolidTransferArm: 'shipping', SolidConduit: 'shipping', SolidConduitBridge: 'shipping', SolidConduitInbox: 'shipping', SolidConduitOutbox: 'shipping',
  SolidFilter: 'shipping', SolidVent: 'shipping', SolidLogicValve: 'shipping', SolidLimitValve: 'shipping', SolidConduitDiseaseSensor: 'shipping',
  SolidConduitElementSensor: 'shipping', SolidConduitTemperatureSensor: 'shipping', AutoMiner: 'shipping', ModularLaunchpadPortSolid: 'shipping', ModularLaunchpadPortSolidUnloader: 'shipping',
  // Rocketry (ground/station; stackable modules stay in 'rocket_modules')
  ClusterTelescope: 'rocketry', ClusterTelescopeEnclosed: 'rocketry', MissionControl: 'rocketry', MissionControlCluster: 'rocketry', LaunchPad: 'rocketry',
  Gantry: 'rocketry', RocketControlStation: 'rocketry', RocketInteriorPowerPlug: 'rocketry', RocketInteriorLiquidInput: 'rocketry', RocketInteriorLiquidOutput: 'rocketry',
  RocketInteriorGasInput: 'rocketry', RocketInteriorGasOutput: 'rocketry', RocketInteriorSolidInput: 'rocketry', RocketInteriorSolidOutput: 'rocketry', LogicClusterLocationSensor: 'rocketry',
  RailGun: 'rocketry', RailGunPayloadOpener: 'rocketry', LandingBeacon: 'rocketry', MissileLauncher: 'rocketry', ModularLaunchpadPortBridge: 'rocketry',
};

function applyVanillaCategory(def: BlueprintBuildingDef): BlueprintBuildingDef {
  if (def.category === 'rocket_modules' || !def.gamePrefabId) return def;
  const vanillaCat = VANILLA_PLANORDER_CATEGORY[def.gamePrefabId];
  if (!vanillaCat || vanillaCat === def.category) return def;
  return {
    ...def,
    category: vanillaCat,
    schematicColor: CATEGORY_SCHEMATIC_COLOR[vanillaCat],
  };
}

/**
 * Built-in structural tiles, doors, ladders, backwalls, bridges, valves, vents,
 * automation sensors/gates, ranching/farming/living buildings that do not live in
 * the production recipe catalog.
 */
export const STRUCTURAL_AND_UTILITY_DEFS: BlueprintBuildingDef[] = [
  // === Structure: Tiles ===
  {
    id: 'tile',
    name: '砖块',
    enName: 'Tile',
    category: 'structure',
    dlc: 'base',
    width: 1,
    height: 1,
    buildRule: 'Tile',
    objectLayer: 'tile',
    isSolidTile: true,
    isRoomBoundary: true,
    providesFloorSupport: true,
    ports: [],
    buildCostKg: 200,
    defaultMaterialId: 'igneous_rock',
    gamePrefabId: 'Tile',
    schematicColor: '#64748B',
    shortLabel: '砖',
    note: '标准实心砖块，构成房间边界与地板支撑。',
  },
  {
    id: 'insulated_tile',
    name: '隔热砖',
    enName: 'Insulated Tile',
    category: 'structure',
    dlc: 'base',
    width: 1,
    height: 1,
    buildRule: 'Tile',
    objectLayer: 'tile',
    isSolidTile: true,
    isRoomBoundary: true,
    providesFloorSupport: true,
    ports: [],
    buildCostKg: 400,
    defaultMaterialId: 'igneous_rock',
    gamePrefabId: 'InsulationTile',
    schematicColor: '#B45309',
    shortLabel: '隔热',
    note: '隔绝蒸汽室、工业区与冷库间热量传导。',
  },
  {
    id: 'metal_tile',
    name: '金属砖',
    enName: 'Metal Tile',
    category: 'structure',
    dlc: 'base',
    width: 1,
    height: 1,
    buildRule: 'Tile',
    objectLayer: 'tile',
    isSolidTile: true,
    isRoomBoundary: true,
    providesFloorSupport: true,
    ports: [],
    buildCostKg: 100,
    defaultMaterialId: 'refined_metal',
    gamePrefabId: 'MetalTile',
    schematicColor: '#0284C7',
    shortLabel: '金属',
    note: '高导热实心砖，用于冷热交换壁与加速通行。',
  },
  {
    id: 'airflow_tile',
    name: '透气砖',
    enName: 'Airflow Tile',
    category: 'structure',
    dlc: 'base',
    width: 1,
    height: 1,
    buildRule: 'Tile',
    objectLayer: 'tile',
    isSolidTile: false,
    isRoomBoundary: true,
    isLiquidPassable: false,
    providesFloorSupport: true,
    ports: [],
    buildCostKg: 100,
    defaultMaterialId: 'copper_ore',
    gamePrefabId: 'GasPermeableMembrane',
    schematicColor: '#0D9488',
    shortLabel: '透气',
    note: '气体自由穿透、液体阻挡，且作为合法房间边界。',
  },
  {
    id: 'mesh_tile',
    name: '网格砖',
    enName: 'Mesh Tile',
    category: 'structure',
    dlc: 'base',
    width: 1,
    height: 1,
    buildRule: 'Tile',
    objectLayer: 'tile',
    isSolidTile: false,
    isRoomBoundary: true,
    isLiquidPassable: true,
    providesFloorSupport: true,
    ports: [],
    buildCostKg: 100,
    defaultMaterialId: 'copper_ore',
    gamePrefabId: 'MeshTile',
    schematicColor: '#475569',
    shortLabel: '网格',
    note: '气液皆可自由穿透，可叠加液体格，仍算房间边界。',
  },
  {
    id: 'window_tile',
    name: '窗户砖',
    enName: 'Window Tile',
    category: 'structure',
    dlc: 'base',
    width: 1,
    height: 1,
    buildRule: 'Tile',
    objectLayer: 'tile',
    isSolidTile: true,
    isRoomBoundary: true,
    providesFloorSupport: true,
    ports: [],
    buildCostKg: 100,
    defaultMaterialId: 'glass',
    gamePrefabId: 'GlassTile',
    schematicColor: '#38BDF8',
    shortLabel: '窗砖',
    note: '透光实心导热砖，适合钻石热传导与采光。',
  },
  {
    id: 'bunker_tile',
    name: '掩体砖',
    enName: 'Bunker Tile',
    category: 'structure',
    dlc: 'base',
    width: 1,
    height: 1,
    buildRule: 'Tile',
    objectLayer: 'tile',
    isSolidTile: true,
    isRoomBoundary: true,
    providesFloorSupport: true,
    ports: [],
    buildCostKg: 100,
    defaultMaterialId: 'steel',
    gamePrefabId: 'BunkerTile',
    schematicColor: '#334155',
    shortLabel: '掩体',
    note: '防陨石撞击的高强度钢砖。',
  },
  {
    id: 'natural_tile',
    name: '自然土块',
    enName: 'Natural Tile',
    category: 'structure',
    dlc: 'base',
    width: 1,
    height: 1,
    buildRule: 'Tile',
    objectLayer: 'tile',
    isSolidTile: true,
    isRoomBoundary: true,
    providesFloorSupport: true,
    ports: [],
    buildCostKg: 100,
    defaultMaterialId: 'dirt',
    gamePrefabId: 'NaturalTile',
    schematicColor: '#92400E',
    shortLabel: '自然土',
    note: '未挖掘或人工造出的自然实心土块，供树鼠野生种植与地貌还原。',
  },
  {
    id: 'neutronium',
    name: '中子质底座',
    enName: 'Neutronium',
    category: 'structure',
    dlc: 'base',
    width: 1,
    height: 1,
    buildRule: 'Tile',
    objectLayer: 'tile',
    isSolidTile: true,
    isRoomBoundary: true,
    providesFloorSupport: true,
    ports: [],
    buildCostKg: 0,
    defaultMaterialId: 'obsidian',
    gamePrefabId: 'Unobtanium',
    schematicColor: '#1E293B',
    shortLabel: '中子质',
    note: '不可挖掘的火山、间歇泉与试验体 52B 底座砖。',
  },
  {
    id: 'metal_volcano',
    name: '金属火山（通用）',
    enName: 'Metal Volcano',
    category: 'geysers',
    dlc: 'base',
    width: 3,
    height: 3,
    buildRule: 'OnFloor',
    objectLayer: 'building',
    isLiquidPassable: true,
    ports: [],
    buildCostKg: 0,
    materialCategory: 'none',
    defaultMaterialId: '',
    gamePrefabId: 'GeyserGeneric_molten_copper',
    iconKey: 'geysers/copper_volcano',
    schematicColor: '#EA580C',
    shortLabel: '金属火山',
    eruptionOffset: { dx: 1, dy: 1 },
    eruptionMaxPressureKg: 150,
    emitRange: 2,
    neutroniumBaseWidth: 4,
    note: '3×3 通用金属火山占位（兼容旧预设；新设计推荐直接选择具体金属火山，喷口位于正中心 (1,1)，超压上限 150 kg）。',
  },
  {
    id: 'farm_tile',
    name: '土培砖',
    enName: 'Farm Tile',
    category: 'ranching_farm',
    dlc: 'base',
    width: 1,
    height: 1,
    buildRule: 'Tile',
    objectLayer: 'tile',
    isSolidTile: true,
    isRoomBoundary: true,
    providesFloorSupport: true,
    rotatable: true,
    flippable: true,
    ports: [],
    buildCostKg: 100,
    defaultMaterialId: 'dirt',
    gamePrefabId: 'FarmTile',
    schematicColor: '#65A30D',
    shortLabel: '土培',
    note: '固体施肥农田砖，构成温室地面；按 R 可旋转 180° 倒置吊挂露饵花/火椒藤。',
  },
  {
    id: 'hydroponic_tile',
    name: '水培砖',
    enName: 'Hydroponic Farm',
    category: 'ranching_farm',
    dlc: 'base',
    width: 1,
    height: 1,
    buildRule: 'Tile',
    objectLayer: 'tile',
    isSolidTile: true,
    isRoomBoundary: true,
    providesFloorSupport: true,
    rotatable: true,
    flippable: true,
    ports: [{ dx: 0, dy: 0, kind: 'liquid_in', label: '灌溉进液' }],
    buildCostKg: 100,
    defaultMaterialId: 'copper_ore',
    gamePrefabId: 'HydroponicFarm',
    schematicColor: '#16A34A',
    shortLabel: '水培',
    note: '直连液体管道自动灌溉作物；按 R 可旋转 180° 倒置吊挂作物。',
  },
  {
    id: 'flower_pot',
    name: '花盆',
    enName: 'Flower Pot',
    category: 'ranching_farm',
    dlc: 'base',
    width: 1,
    height: 1,
    buildRule: 'OnFloor',
    objectLayer: 'building',
    isLiquidPassable: true,
    ports: [],
    buildCostKg: 50,
    defaultMaterialId: 'clay',
    gamePrefabId: 'FlowerVase',
    schematicColor: '#A16207',
    shortLabel: '花盆',
    note: '装饰植物或花盆白嫖机制种植位。',
  },
  {
    id: 'planter_box',
    name: '种植箱',
    enName: 'Planter Box',
    category: 'ranching_farm',
    dlc: 'base',
    width: 1,
    height: 1,
    buildRule: 'OnFloor',
    objectLayer: 'building',
    isLiquidPassable: true,
    ports: [],
    buildCostKg: 100,
    defaultMaterialId: 'igneous_rock',
    gamePrefabId: 'PlanterBox',
    schematicColor: '#4D7C0F',
    shortLabel: '植箱',
    note: '放置在地板上的独立种植箱。',
  },
  // === Structure: Doors, Ladders, Backwalls ===
  {
    id: 'pneumatic_door',
    name: '气动门',
    enName: 'Pneumatic Door',
    category: 'structure',
    dlc: 'base',
    width: 1,
    height: 2,
    buildRule: 'Tile',
    objectLayer: 'door',
    isRoomBoundary: true,
    isLiquidPassable: true,
    providesFloorSupport: true,
    rotatable: true,
    ports: [{ dx: 0, dy: 1, kind: 'logic_in', label: '开关信号' }],
    buildCostKg: 100,
    defaultMaterialId: 'copper_ore',
    gamePrefabId: 'Door',
    schematicColor: '#0EA5E9',
    shortLabel: '气动门',
    note: '标准房间分隔门（1×2，可水平旋转），不阻挡气液，可限行动物。',
  },
  {
    id: 'manual_airlock',
    name: '手动气闸',
    enName: 'Manual Airlock',
    category: 'structure',
    dlc: 'base',
    width: 1,
    height: 2,
    buildRule: 'Tile',
    objectLayer: 'door',
    isRoomBoundary: true,
    isLiquidPassable: false,
    providesFloorSupport: true,
    rotatable: true,
    ports: [],
    buildCostKg: 200,
    defaultMaterialId: 'copper_ore',
    gamePrefabId: 'ManualPressureDoor',
    schematicColor: '#D97706',
    shortLabel: '手动闸',
    note: '关闭时阻隔气液的 1×2 气闸门（可旋转为水平门）。',
  },
  {
    id: 'bunker_door',
    name: '掩体门',
    enName: 'Bunker Door',
    category: 'structure',
    dlc: 'base',
    width: 4,
    height: 1,
    buildRule: 'Tile',
    objectLayer: 'door',
    isRoomBoundary: true,
    providesFloorSupport: true,
    rotatable: true,
    powerW: 120,
    ports: [
      { dx: 1, dy: 0, kind: 'power_in', label: '电力输入' },
      { dx: 0, dy: 0, kind: 'logic_in', label: '开关信号' },
    ],
    buildCostKg: 500,
    defaultMaterialId: 'steel',
    gamePrefabId: 'BunkerDoor',
    schematicColor: '#475569',
    shortLabel: '掩体门',
    note: '4×1 防陨石重型门，需自动化控制开关。',
  },
  {
    id: 'ladder',
    name: '梯子',
    enName: 'Ladder',
    category: 'structure',
    dlc: 'base',
    width: 1,
    height: 1,
    buildRule: 'Anywhere',
    objectLayer: 'building',
    isLiquidPassable: true,
    ports: [],
    buildCostKg: 100,
    defaultMaterialId: 'igneous_rock',
    gamePrefabId: 'Ladder',
    schematicColor: '#A16207',
    shortLabel: '梯',
    note: '复制人垂直攀爬通道，不阻挡气液。',
  },
  {
    id: 'fire_pole',
    name: '防火杆',
    enName: 'Fire Pole',
    category: 'structure',
    dlc: 'base',
    width: 1,
    height: 1,
    buildRule: 'Anywhere',
    objectLayer: 'building',
    isLiquidPassable: true,
    ports: [],
    buildCostKg: 100,
    defaultMaterialId: 'copper_ore',
    gamePrefabId: 'FirePole',
    schematicColor: '#EAB308',
    shortLabel: '滑杆',
    note: '高速下行滑杆，常与梯子并列布置。',
  },
  {
    id: 'drywall',
    name: '干板墙',
    enName: 'Drywall',
    category: 'structure',
    dlc: 'base',
    width: 1,
    height: 1,
    buildRule: 'Backwall',
    objectLayer: 'backwall',
    isLiquidPassable: true,
    rotatable: true,
    ports: [],
    buildCostKg: 100,
    defaultMaterialId: 'granite',
    gamePrefabId: 'ExteriorWall',
    schematicColor: '#94A3B8',
    shortLabel: '干板',
    note: '太空防气液泄漏背景墙，可与前景建筑/液体共占同格。',
  },
  {
    id: 'tempshift_plate',
    name: '变温板',
    enName: 'Tempshift Plate',
    category: 'thermal',
    dlc: 'base',
    width: 1,
    height: 1,
    buildRule: 'Backwall',
    objectLayer: 'backwall',
    isLiquidPassable: true,
    ports: [],
    buildCostKg: 800,
    defaultMaterialId: 'diamond',
    gamePrefabId: 'ThermalBlock',
    schematicColor: '#06B6D4',
    shortLabel: '变温',
    note: '与周围 3×3 范围强力换热且具备 800 kg 热容，放置于背景层。',
  },
  // === Plumbing Nodes & Bridges ===
  {
    id: 'liquid_bridge',
    name: '液体管桥',
    enName: 'Liquid Bridge',
    category: 'plumbing',
    dlc: 'base',
    width: 3,
    height: 1,
    buildRule: 'Conduit',
    objectLayer: 'bridge_liquid',
    isBridge: true,
    isLiquidPassable: true,
    rotatable: true,
    ports: [
      { dx: 0, dy: 0, kind: 'liquid_in', label: '桥进液(白)' },
      { dx: 2, dy: 0, kind: 'liquid_out', label: '桥出液(绿)' },
    ],
    buildCostKg: 100,
    defaultMaterialId: 'igneous_rock',
    gamePrefabId: 'LiquidConduitBridge',
    schematicColor: '#0284C7',
    shortLabel: '液桥',
    note: '跨越一格铺设液体管道，同时常用于优先级合流与溢流分流。',
  },
  {
    id: 'liquid_vent',
    name: '排水口',
    enName: 'Liquid Vent',
    category: 'plumbing',
    dlc: 'base',
    width: 1,
    height: 1,
    buildRule: 'Anywhere',
    objectLayer: 'building',
    isLiquidPassable: true,
    ports: [
      { dx: 0, dy: 0, kind: 'liquid_in', label: '排水输入' },
      { dx: 0, dy: 0, kind: 'logic_in', label: '开关信号' },
    ],
    buildCostKg: 400,
    defaultMaterialId: 'copper_ore',
    gamePrefabId: 'LiquidVent',
    schematicColor: '#0EA5E9',
    shortLabel: '排水口',
    note: '将管内液体排入环境（环境液位 ≤1,000 kg）。',
  },
  {
    id: 'liquid_valve',
    name: '液体阀门',
    enName: 'Liquid Valve',
    category: 'plumbing',
    dlc: 'base',
    width: 1,
    height: 2,
    buildRule: 'Anywhere',
    objectLayer: 'building',
    isLiquidPassable: true,
    rotatable: true,
    ports: [
      { dx: 0, dy: 1, kind: 'liquid_in', label: '进液' },
      { dx: 0, dy: 0, kind: 'liquid_out', label: '限流出液' },
    ],
    buildCostKg: 200,
    defaultMaterialId: 'copper_ore',
    gamePrefabId: 'LiquidValve',
    schematicColor: '#0369A1',
    shortLabel: '液阀',
    note: '手动调节液体流量（0–10,000 g/s），1kg 以下限流可防相变爆管。',
  },
  {
    id: 'liquid_pipe_temp_sensor',
    name: '管道液体温度传感器',
    enName: 'Liquid Pipe Thermo Sensor',
    category: 'plumbing',
    dlc: 'base',
    width: 1,
    height: 1,
    buildRule: 'Anywhere',
    objectLayer: 'pipe_sensor_liquid',
    isLiquidPassable: true,
    ports: [{ dx: 0, dy: 0, kind: 'logic_out', label: '温度信号' }],
    buildCostKg: 25,
    defaultMaterialId: 'refined_metal',
    gamePrefabId: 'LiquidConduitTemperatureSensor',
    schematicColor: '#0284C7',
    shortLabel: '液温传',
    note: '检测液管内液体温度并输出自动化信号，液冷回路标配。',
  },
  {
    id: 'liquid_pipe_element_sensor',
    name: '管道液体元素传感器',
    enName: 'Liquid Pipe Element Sensor',
    category: 'plumbing',
    dlc: 'base',
    width: 1,
    height: 1,
    buildRule: 'Anywhere',
    objectLayer: 'pipe_sensor_liquid',
    isLiquidPassable: true,
    ports: [{ dx: 0, dy: 0, kind: 'logic_out', label: '元素信号' }],
    buildCostKg: 25,
    defaultMaterialId: 'refined_metal',
    gamePrefabId: 'LiquidConduitElementSensor',
    schematicColor: '#0EA5E9',
    shortLabel: '液元传',
    note: '配合液体截断阀实现 10W 低功耗筛选。',
  },
  {
    id: 'bottle_emptier',
    name: '倒瓶器',
    enName: 'Bottle Emptier',
    category: 'plumbing',
    dlc: 'base',
    width: 1,
    height: 3,
    buildRule: 'OnFloor',
    objectLayer: 'building',
    isLiquidPassable: true,
    flippable: true,
    ports: [],
    buildCostKg: 100,
    defaultMaterialId: 'igneous_rock',
    catalogBuildingId: 'bottle_drainer',
    gamePrefabId: 'BottleEmptier',
    schematicColor: '#0284C7',
    shortLabel: '倒瓶器',
    note: '复制人手工倾倒瓶装液体（常用于建水门与初次灌水）。',
  },
  // === Ventilation Nodes & Bridges ===
  {
    id: 'gas_bridge',
    name: '气体管桥',
    enName: 'Gas Bridge',
    category: 'ventilation',
    dlc: 'base',
    width: 3,
    height: 1,
    buildRule: 'Conduit',
    objectLayer: 'bridge_gas',
    isBridge: true,
    isLiquidPassable: true,
    rotatable: true,
    ports: [
      { dx: 0, dy: 0, kind: 'gas_in', label: '桥进气(白)' },
      { dx: 2, dy: 0, kind: 'gas_out', label: '桥出气(绿)' },
    ],
    buildCostKg: 50,
    defaultMaterialId: 'igneous_rock',
    gamePrefabId: 'GasConduitBridge',
    schematicColor: '#10B981',
    shortLabel: '气桥',
    note: '跨越一格铺设气体管道，支持优先合流与机械滤波。',
  },
  {
    id: 'gas_vent',
    name: '排气口',
    enName: 'Gas Vent',
    category: 'ventilation',
    dlc: 'base',
    width: 1,
    height: 1,
    buildRule: 'Anywhere',
    objectLayer: 'building',
    isLiquidPassable: true,
    ports: [
      { dx: 0, dy: 0, kind: 'gas_in', label: '排气输入' },
      { dx: 0, dy: 0, kind: 'logic_in', label: '开关信号' },
    ],
    buildCostKg: 50,
    defaultMaterialId: 'copper_ore',
    gamePrefabId: 'GasVent',
    schematicColor: '#10B981',
    shortLabel: '排气口',
    note: '将管内气体排入环境（超压阈值 2 kg）。',
  },
  {
    id: 'high_pressure_gas_vent',
    name: '高压排气口',
    enName: 'High Pressure Gas Vent',
    category: 'ventilation',
    dlc: 'base',
    width: 1,
    height: 1,
    buildRule: 'Anywhere',
    objectLayer: 'building',
    isLiquidPassable: true,
    ports: [
      { dx: 0, dy: 0, kind: 'gas_in', label: '高压排气' },
      { dx: 0, dy: 0, kind: 'logic_in', label: '开关信号' },
    ],
    buildCostKg: 200,
    defaultMaterialId: 'refined_metal',
    gamePrefabId: 'GasVentHighPressure',
    schematicColor: '#059669',
    shortLabel: '高压排',
    note: '高压排气口，超压阈值高达 20 kg。',
  },
  {
    id: 'gas_valve',
    name: '气体阀门',
    enName: 'Gas Valve',
    category: 'ventilation',
    dlc: 'base',
    width: 1,
    height: 2,
    buildRule: 'Anywhere',
    objectLayer: 'building',
    isLiquidPassable: true,
    rotatable: true,
    ports: [
      { dx: 0, dy: 1, kind: 'gas_in', label: '进气' },
      { dx: 0, dy: 0, kind: 'gas_out', label: '限流出气' },
    ],
    buildCostKg: 50,
    defaultMaterialId: 'copper_ore',
    gamePrefabId: 'GasValve',
    schematicColor: '#047857',
    shortLabel: '气阀',
    note: '手动调节气体流量（0–1,000 g/s），常用于无电机械筛选。',
  },
  {
    id: 'gas_pipe_element_sensor',
    name: '管道气体元素传感器',
    enName: 'Gas Pipe Element Sensor',
    category: 'ventilation',
    dlc: 'base',
    width: 1,
    height: 1,
    buildRule: 'Anywhere',
    objectLayer: 'pipe_sensor_gas',
    isLiquidPassable: true,
    ports: [{ dx: 0, dy: 0, kind: 'logic_out', label: '元素信号' }],
    buildCostKg: 25,
    defaultMaterialId: 'refined_metal',
    gamePrefabId: 'GasConduitElementSensor',
    schematicColor: '#10B981',
    shortLabel: '气元传',
    note: '检测气管元素并驱动气体截断阀低功耗分拣。',
  },
  // === Power Bridges, Joint Plates, Transformers, Batteries ===
  {
    id: 'wire_bridge_1kw',
    name: '电线桥 (1 kW)',
    enName: 'Wire Bridge',
    category: 'power',
    dlc: 'base',
    width: 3,
    height: 1,
    buildRule: 'WireBridge',
    objectLayer: 'bridge_power',
    isBridge: true,
    isLiquidPassable: true,
    rotatable: true,
    ports: [
      { dx: 0, dy: 0, kind: 'power_in', label: '电桥端 A' },
      { dx: 2, dy: 0, kind: 'power_in', label: '电桥端 B' },
    ],
    buildCostKg: 25,
    defaultMaterialId: 'copper_ore',
    gamePrefabId: 'WireBridge',
    schematicColor: '#F59E0B',
    shortLabel: '1k电桥',
    note: '跨接 1 kW 普通电线。',
  },
  {
    id: 'wire_bridge_2kw',
    name: '导线桥 (2 kW)',
    enName: 'Conductive Wire Bridge',
    category: 'power',
    dlc: 'base',
    width: 3,
    height: 1,
    buildRule: 'WireBridge',
    objectLayer: 'bridge_power',
    isBridge: true,
    isLiquidPassable: true,
    rotatable: true,
    ports: [
      { dx: 0, dy: 0, kind: 'power_in', label: '导桥端 A' },
      { dx: 2, dy: 0, kind: 'power_in', label: '导桥端 B' },
    ],
    buildCostKg: 25,
    defaultMaterialId: 'refined_metal',
    gamePrefabId: 'WireRefinedBridge',
    schematicColor: '#FACC15',
    shortLabel: '2k导桥',
    note: '跨接 2 kW 精炼金属导线。',
  },
  {
    id: 'wire_bridge_4kw',
    name: '绝缘导线桥 (4 kW)',
    enName: 'Insulated Conductive Wire Bridge',
    category: 'power',
    dlc: 'aquatic',
    width: 3,
    height: 1,
    buildRule: 'WireBridge',
    objectLayer: 'bridge_power',
    isBridge: true,
    isLiquidPassable: true,
    rotatable: true,
    ports: [
      { dx: 0, dy: 0, kind: 'power_in', label: '4k桥端 A' },
      { dx: 2, dy: 0, kind: 'power_in', label: '4k桥端 B' },
    ],
    buildCostKg: 35,
    defaultMaterialId: 'refined_metal',
    gamePrefabId: 'WireRubberBridge',
    schematicColor: '#38BDF8',
    shortLabel: '4k绝桥',
    note: '水生 DLC / U60 新版 4 kW 绝缘导线专用过桥。',
  },
  {
    id: 'heavi_joint_plate_20kw',
    name: '高负荷电线接合板 (20 kW)',
    enName: 'Heavi-Watt Joint Plate',
    category: 'power',
    dlc: 'base',
    width: 1,
    height: 1,
    buildRule: 'HighWattBridgeTile',
    objectLayer: 'tile',
    isSolidTile: true,
    isRoomBoundary: true,
    providesFloorSupport: true,
    rotatable: true,
    ports: [{ dx: 0, dy: 0, kind: 'power_joint', label: '20kW 穿墙接点' }],
    buildCostKg: 200,
    defaultMaterialId: 'copper_ore',
    gamePrefabId: 'WireBridgeHighWattage',
    schematicColor: '#EA580C',
    shortLabel: '20k接合',
    note: '使 20 kW 高负荷电线穿过墙体并保持房间气密。',
  },
  {
    id: 'heavi_joint_plate_50kw',
    name: '高负荷导线接合板 (50 kW)',
    enName: 'Heavi-Watt Conductive Joint Plate',
    category: 'power',
    dlc: 'base',
    width: 1,
    height: 1,
    buildRule: 'HighWattBridgeTile',
    objectLayer: 'tile',
    isSolidTile: true,
    isRoomBoundary: true,
    providesFloorSupport: true,
    rotatable: true,
    ports: [{ dx: 0, dy: 0, kind: 'power_joint', label: '50kW 穿墙接点' }],
    buildCostKg: 100,
    defaultMaterialId: 'refined_metal',
    gamePrefabId: 'WireRefinedBridgeHighWattage',
    schematicColor: '#C2410C',
    shortLabel: '50k接合',
    note: '使 50 kW 高负荷导线穿过墙体并保持气密。',
  },
  {
    id: 'power_transformer_small',
    name: '电力变压器 (1 kW)',
    enName: 'Power Transformer',
    category: 'power',
    dlc: 'base',
    width: 2,
    height: 2,
    buildRule: 'OnFloor',
    objectLayer: 'building',
    isLiquidPassable: true,
    flippable: true,
    transformerCapW: 1000,
    ports: [
      { dx: 0, dy: 0, kind: 'power_in', label: '主干高压进(上)' },
      { dx: 1, dy: 1, kind: 'power_out', label: '1kW 支路出(下)' },
    ],
    buildCostKg: 200,
    defaultMaterialId: 'copper_ore',
    gamePrefabId: 'PowerTransformerSmall',
    schematicColor: '#D97706',
    shortLabel: '1k变压',
    note: '从主干电网隔离并输出最高 1 kW 支路电力（两台并联可配 2 kW 导线）。',
  },
  {
    id: 'smart_battery',
    name: '智能电池',
    enName: 'Smart Battery',
    category: 'power',
    dlc: 'base',
    width: 2,
    height: 2,
    buildRule: 'OnFloor',
    objectLayer: 'building',
    isLiquidPassable: true,
    ports: [
      { dx: 0, dy: 1, kind: 'power_in', label: '电力接点' },
      { dx: 0, dy: 1, kind: 'logic_out', label: '电量信号' },
    ],
    buildCostKg: 200,
    defaultMaterialId: 'refined_metal',
    gamePrefabId: 'BatterySmart',
    schematicColor: '#EAB308',
    shortLabel: '智电池',
    note: '蓄电 20 kJ，按高/低阈值输出自动化信号控制发电机启停。',
  },
  {
    id: 'jumbo_battery',
    name: '巨型电池',
    enName: 'Jumbo Battery',
    category: 'power',
    dlc: 'base',
    width: 2,
    height: 2,
    buildRule: 'OnFloor',
    objectLayer: 'building',
    isLiquidPassable: true,
    ports: [
      { dx: 0, dy: 1, kind: 'power_in', label: '电力接点' },
    ],
    buildCostKg: 400,
    defaultMaterialId: 'copper_ore',
    gamePrefabId: 'BatteryMedium',
    schematicColor: '#CA8A04',
    shortLabel: '大电池',
    note: '蓄电 40 kJ。',
  },
  {
    id: 'power_shutoff',
    name: '电力截断器',
    enName: 'Power Shutoff',
    category: 'power',
    dlc: 'base',
    width: 1,
    height: 1,
    buildRule: 'Anywhere',
    objectLayer: 'building',
    isLiquidPassable: true,
    rotatable: false,
    ports: [
      { dx: 0, dy: 0, kind: 'logic_in', label: '通断信号' },
    ],
    buildCostKg: 100,
    defaultMaterialId: 'refined_metal',
    gamePrefabId: 'LogicPowerRelay',
    schematicColor: '#F59E0B',
    shortLabel: '电截断',
    note: '通过自动化信号通断支路电力。',
  },
  // === Automation Sensors & Logic Gates ===
  {
    id: 'logic_bridge',
    name: '自动化线桥',
    enName: 'Automation Wire Bridge',
    category: 'automation',
    dlc: 'base',
    width: 3,
    height: 1,
    buildRule: 'LogicBridge',
    objectLayer: 'bridge_automation',
    isBridge: true,
    isLiquidPassable: true,
    rotatable: true,
    ports: [
      { dx: 0, dy: 0, kind: 'logic_in', label: '桥端 A' },
      { dx: 2, dy: 0, kind: 'logic_out', label: '桥端 B' },
    ],
    buildCostKg: 5,
    defaultMaterialId: 'refined_metal',
    gamePrefabId: 'LogicWireBridge',
    schematicColor: '#22C55E',
    shortLabel: '信桥',
    note: '跨接两条交叉自动化信号线。',
  },
  {
    id: 'atmo_sensor',
    name: '气压传感器',
    enName: 'Atmo Sensor',
    category: 'automation',
    dlc: 'base',
    width: 1,
    height: 1,
    buildRule: 'Anywhere',
    objectLayer: 'logic_node',
    isLiquidPassable: true,
    ports: [{ dx: 0, dy: 0, kind: 'logic_out', label: '气压信号' }],
    buildCostKg: 25,
    defaultMaterialId: 'refined_metal',
    gamePrefabId: 'LogicPressureSensorGas',
    schematicColor: '#10B981',
    shortLabel: '气压传',
    note: '监测所在格气压（如 SPOM 控制氢泵/氧泵启停保气层）。',
  },
  {
    id: 'hydro_sensor',
    name: '液压传感器',
    enName: 'Hydro Sensor',
    category: 'automation',
    dlc: 'base',
    width: 1,
    height: 1,
    buildRule: 'Anywhere',
    objectLayer: 'logic_node',
    isLiquidPassable: true,
    ports: [{ dx: 0, dy: 0, kind: 'logic_out', label: '液压信号' }],
    buildCostKg: 25,
    defaultMaterialId: 'refined_metal',
    gamePrefabId: 'LogicPressureSensorLiquid',
    schematicColor: '#0EA5E9',
    shortLabel: '液压传',
    note: '监测液池液位高度并输出信号。',
  },
  {
    id: 'thermo_sensor',
    name: '温度传感器',
    enName: 'Thermo Sensor',
    category: 'automation',
    dlc: 'base',
    width: 1,
    height: 1,
    buildRule: 'Anywhere',
    objectLayer: 'logic_node',
    isLiquidPassable: true,
    ports: [{ dx: 0, dy: 0, kind: 'logic_out', label: '温度信号' }],
    buildCostKg: 25,
    defaultMaterialId: 'refined_metal',
    gamePrefabId: 'LogicTemperatureSensor',
    schematicColor: '#EF4444',
    shortLabel: '温度传',
    note: '检测环境温度控制蒸汽机或机械气闸传热。',
  },
  {
    id: 'critter_sensor',
    name: '小动物传感器',
    enName: 'Critter Sensor',
    category: 'automation',
    dlc: 'base',
    width: 1,
    height: 1,
    buildRule: 'Anywhere',
    objectLayer: 'logic_node',
    isLiquidPassable: true,
    ports: [{ dx: 0, dy: 0, kind: 'logic_out', label: '数量信号' }],
    buildCostKg: 25,
    defaultMaterialId: 'refined_metal',
    gamePrefabId: 'LogicCritterCountSensor',
    schematicColor: '#84CC16',
    shortLabel: '动物传',
    note: '统计当前房间内小动物和/或蛋的数量，全自动畜舍核心。',
  },
  {
    id: 'timer_sensor',
    name: '时间传感器',
    enName: 'Timer Sensor',
    category: 'automation',
    dlc: 'base',
    width: 1,
    height: 1,
    buildRule: 'Anywhere',
    objectLayer: 'logic_node',
    isLiquidPassable: true,
    ports: [{ dx: 0, dy: 0, kind: 'logic_out', label: '周期脉冲' }],
    buildCostKg: 25,
    defaultMaterialId: 'refined_metal',
    gamePrefabId: 'LogicTimerSensor',
    schematicColor: '#22C55E',
    shortLabel: '计时传',
    note: '按绿灯/红灯秒数循环脉冲（常用于孵化器省电循环）。',
  },
  {
    id: 'logic_switch',
    name: '信号开关',
    enName: 'Signal Switch',
    category: 'automation',
    dlc: 'base',
    width: 1,
    height: 1,
    buildRule: 'Anywhere',
    objectLayer: 'logic_node',
    isLiquidPassable: true,
    ports: [{ dx: 0, dy: 0, kind: 'logic_out', label: '手动信号' }],
    buildCostKg: 25,
    defaultMaterialId: 'refined_metal',
    gamePrefabId: 'LogicSwitch',
    schematicColor: '#16A34A',
    shortLabel: '开关',
    note: '手动切换绿/红自动化信号。',
  },
  {
    id: 'not_gate',
    name: '非门 (NOT)',
    enName: 'NOT Gate',
    category: 'automation',
    dlc: 'base',
    width: 2,
    height: 1,
    buildRule: 'Anywhere',
    objectLayer: 'logic_node',
    isLiquidPassable: true,
    rotatable: true,
    ports: [
      { dx: 0, dy: 0, kind: 'logic_in', label: '输入' },
      { dx: 1, dy: 0, kind: 'logic_out', label: '反相输出' },
    ],
    buildCostKg: 25,
    defaultMaterialId: 'refined_metal',
    gamePrefabId: 'LogicGateNOT',
    schematicColor: '#22C55E',
    shortLabel: 'NOT',
    note: '反转输入信号（绿→红，红→绿）。',
  },
  {
    id: 'and_gate',
    name: '与门 (AND)',
    enName: 'AND Gate',
    category: 'automation',
    dlc: 'base',
    width: 2,
    height: 2,
    buildRule: 'Anywhere',
    objectLayer: 'logic_node',
    isLiquidPassable: true,
    rotatable: true,
    ports: [
      { dx: 0, dy: 0, kind: 'logic_in', label: '输入 A' },
      { dx: 0, dy: 1, kind: 'logic_in', label: '输入 B' },
      { dx: 1, dy: 1, kind: 'logic_out', label: '输出' },
    ],
    buildCostKg: 25,
    defaultMaterialId: 'refined_metal',
    gamePrefabId: 'LogicGateAND',
    schematicColor: '#22C55E',
    shortLabel: 'AND',
    note: '两路输入同时为绿时输出绿信号。',
  },
  {
    id: 'or_gate',
    name: '或门 (OR)',
    enName: 'OR Gate',
    category: 'automation',
    dlc: 'base',
    width: 2,
    height: 2,
    buildRule: 'Anywhere',
    objectLayer: 'logic_node',
    isLiquidPassable: true,
    rotatable: true,
    ports: [
      { dx: 0, dy: 0, kind: 'logic_in', label: '输入 A' },
      { dx: 0, dy: 1, kind: 'logic_in', label: '输入 B' },
      { dx: 1, dy: 1, kind: 'logic_out', label: '输出' },
    ],
    buildCostKg: 25,
    defaultMaterialId: 'refined_metal',
    gamePrefabId: 'LogicGateOR',
    schematicColor: '#22C55E',
    shortLabel: 'OR',
    note: '任一路输入为绿时输出绿信号。',
  },
  {
    id: 'buffer_gate',
    name: '缓冲门 (BUFFER)',
    enName: 'BUFFER Gate',
    category: 'automation',
    dlc: 'base',
    width: 2,
    height: 1,
    buildRule: 'Anywhere',
    objectLayer: 'logic_node',
    isLiquidPassable: true,
    rotatable: true,
    ports: [
      { dx: 0, dy: 0, kind: 'logic_in', label: '输入' },
      { dx: 1, dy: 0, kind: 'logic_out', label: '延时保绿' },
    ],
    buildCostKg: 25,
    defaultMaterialId: 'refined_metal',
    gamePrefabId: 'LogicGateBUFFER',
    schematicColor: '#16A34A',
    shortLabel: 'BUF',
    note: '输入变红后继续保持绿信号设定秒数。',
  },
  {
    id: 'filter_gate',
    name: '过滤门 (FILTER)',
    enName: 'FILTER Gate',
    category: 'automation',
    dlc: 'base',
    width: 2,
    height: 1,
    buildRule: 'Anywhere',
    objectLayer: 'logic_node',
    isLiquidPassable: true,
    rotatable: true,
    ports: [
      { dx: 0, dy: 0, kind: 'logic_in', label: '输入' },
      { dx: 1, dy: 0, kind: 'logic_out', label: '防抖输出' },
    ],
    buildCostKg: 25,
    defaultMaterialId: 'refined_metal',
    gamePrefabId: 'LogicGateFILTER',
    schematicColor: '#15803D',
    shortLabel: 'FLT',
    note: '输入持续为绿超过设定秒数后才输出绿信号。',
  },
  // === Shipping Bridges & Sensors ===
  {
    id: 'conveyor_bridge',
    name: '运输轨道桥',
    enName: 'Conveyor Bridge',
    category: 'shipping',
    dlc: 'base',
    width: 3,
    height: 1,
    buildRule: 'Conduit',
    objectLayer: 'bridge_conveyor',
    isBridge: true,
    isLiquidPassable: true,
    rotatable: true,
    ports: [
      { dx: 0, dy: 0, kind: 'conveyor_in', label: '轨道进(白)' },
      { dx: 2, dy: 0, kind: 'conveyor_out', label: '轨道出(绿)' },
    ],
    buildCostKg: 400,
    defaultMaterialId: 'copper_ore',
    gamePrefabId: 'SolidConduitBridge',
    schematicColor: '#64748B',
    shortLabel: '轨桥',
    note: '跨越一格铺设运输轨道。',
  },
  {
    id: 'conveyor_temp_sensor',
    name: '轨道温度传感器',
    enName: 'Conveyor Rail Thermo Sensor',
    category: 'shipping',
    dlc: 'base',
    width: 1,
    height: 1,
    buildRule: 'Anywhere',
    objectLayer: 'pipe_sensor_conveyor',
    isLiquidPassable: true,
    ports: [{ dx: 0, dy: 0, kind: 'logic_out', label: '温度信号' }],
    buildCostKg: 25,
    defaultMaterialId: 'refined_metal',
    gamePrefabId: 'SolidConduitTemperatureSensor',
    schematicColor: '#64748B',
    shortLabel: '轨温传',
    note: '火山开发降温闭环核心，低于目标温度才放行金属出室。',
  },
  // === Ranching / Farming / Colony Room Core Buildings ===
  {
    id: 'grooming_station',
    name: '照料站',
    enName: 'Grooming Station',
    category: 'ranching_farm',
    dlc: 'base',
    width: 2,
    height: 3,
    buildRule: 'OnFloor',
    objectLayer: 'building',
    isLiquidPassable: true,
    ports: [
      { dx: 0, dy: 2, kind: 'logic_in', label: '启停信号' },
    ],
    buildCostKg: 400,
    defaultMaterialId: 'copper_ore',
    gamePrefabId: 'RanchStation',
    schematicColor: '#65A30D',
    shortLabel: '照料站',
    roomTags: ['ranch_station'],
    note: '畜舍核心建筑（2×3），房间 ≤96 格即成立畜舍（每 12 格养 1 只陆地动物）。',
  },
  {
    id: 'shearing_station',
    name: '修剪站',
    enName: 'Shearing Station',
    category: 'ranching_farm',
    dlc: 'base',
    width: 3,
    height: 3,
    buildRule: 'OnFloor',
    objectLayer: 'building',
    isLiquidPassable: true,
    powerW: 60,
    ports: [{ dx: 1, dy: 2, kind: 'power_in', label: '60W 电力' }],
    buildCostKg: 400,
    defaultMaterialId: 'copper_ore',
    gamePrefabId: 'ShearingStation',
    schematicColor: '#84CC16',
    shortLabel: '修剪站',
    roomTags: ['ranch_station'],
    note: '畜舍建筑（3×3），修剪毛鳞壁虎/滑鳞壁虎/绒犸兔。',
  },
  {
    id: 'critter_drop_off',
    name: '小动物放生点',
    enName: 'Critter Drop-Off',
    category: 'ranching_farm',
    dlc: 'base',
    width: 1,
    height: 3,
    buildRule: 'OnFloor',
    objectLayer: 'building',
    isLiquidPassable: true,
    ports: [],
    buildCostKg: 50,
    defaultMaterialId: 'igneous_rock',
    gamePrefabId: 'CreatureDeliveryPoint',
    schematicColor: '#4D7C0F',
    shortLabel: '放生点',
    roomTags: ['critter_drop'],
    note: '将捆绑的小动物释放到畜舍内（1×3）。',
  },
  {
    id: 'critter_pickup',
    name: '小动物拾取点',
    enName: 'Critter Pick-Up',
    category: 'ranching_farm',
    dlc: 'base',
    width: 1,
    height: 3,
    buildRule: 'OnFloor',
    objectLayer: 'building',
    isLiquidPassable: true,
    ports: [
      { dx: 0, dy: 2, kind: 'logic_in', label: '启停信号' },
    ],
    buildCostKg: 50,
    defaultMaterialId: 'igneous_rock',
    gamePrefabId: 'CritterPickUp',
    schematicColor: '#65A30D',
    shortLabel: '拾取点',
    roomTags: ['critter_drop'],
    note: '将房间内多余小动物自动捆绑运走（1×3）。',
  },
  {
    id: 'critter_feeder',
    name: '小动物喂食器',
    enName: 'Critter Feeder',
    category: 'ranching_farm',
    dlc: 'base',
    width: 1,
    height: 2,
    buildRule: 'OnFloor',
    objectLayer: 'building',
    isLiquidPassable: true,
    ports: [],
    buildCostKg: 200,
    defaultMaterialId: 'copper_ore',
    gamePrefabId: 'CreatureFeeder',
    schematicColor: '#84CC16',
    shortLabel: '喂食器',
    note: '向陆地小动物投喂固体饲料（1×2）。',
  },
  {
    id: 'fish_feeder',
    name: '帕库鱼喂食器',
    enName: 'Fish Feeder',
    category: 'ranching_farm',
    dlc: 'base',
    width: 1,
    height: 3,
    buildRule: 'Anywhere',
    objectLayer: 'building',
    isLiquidPassable: true,
    ports: [],
    buildCostKg: 200,
    defaultMaterialId: 'copper_ore',
    gamePrefabId: 'FishFeeder',
    schematicColor: '#0EA5E9',
    shortLabel: '鱼喂食',
    note: '架设在液池上方投喂水生动物（1×3，底格悬入水面）。',
  },
  {
    id: 'fish_release',
    name: '帕库鱼放生点',
    enName: 'Fish Release',
    category: 'ranching_farm',
    dlc: 'base',
    width: 1,
    height: 3,
    buildRule: 'Anywhere',
    objectLayer: 'building',
    isLiquidPassable: true,
    ports: [
      { dx: 0, dy: 2, kind: 'logic_in', label: '启停信号' },
    ],
    buildCostKg: 50,
    defaultMaterialId: 'copper_ore',
    gamePrefabId: 'FishDeliveryPoint',
    schematicColor: '#0284C7',
    shortLabel: '鱼放生',
    note: '将装袋水生动物放生至下方液池（1×3）。',
  },
  {
    id: 'farm_station',
    name: '农业站',
    enName: 'Farm Station',
    category: 'ranching_farm',
    dlc: 'base',
    width: 2,
    height: 3,
    buildRule: 'OnFloor',
    objectLayer: 'building',
    isLiquidPassable: true,
    ports: [
      { dx: 0, dy: 2, kind: 'logic_in', label: '启停信号' },
    ],
    buildCostKg: 400,
    defaultMaterialId: 'copper_ore',
    gamePrefabId: 'FarmStation',
    schematicColor: '#16A34A',
    shortLabel: '农业站',
    roomTags: ['farm_station'],
    note: '温室核心建筑（2×3），房间 ≤96 格即可使用微肥 +100% 生长速度。',
  },
  {
    id: 'power_control_station',
    name: '电控站',
    enName: 'Power Control Station',
    category: 'power',
    dlc: 'base',
    width: 2,
    height: 4,
    buildRule: 'OnFloor',
    objectLayer: 'building',
    isLiquidPassable: true,
    ports: [
      { dx: 0, dy: 3, kind: 'logic_in', label: '启停信号' },
    ],
    buildCostKg: 200,
    defaultMaterialId: 'refined_metal',
    gamePrefabId: 'PowerControlStation',
    schematicColor: '#EAB308',
    shortLabel: '电控站',
    roomTags: ['power_station'],
    note: '发电厂核心建筑（2×4），房间 ≤96 格可对发电机调谐 +50% 功率。',
  },
  {
    id: 'storage_bin',
    name: '存储箱',
    enName: 'Storage Bin',
    category: 'shipping',
    dlc: 'base',
    width: 1,
    height: 2,
    buildRule: 'OnFloor',
    objectLayer: 'building',
    isLiquidPassable: true,
    ports: [],
    buildCostKg: 400,
    defaultMaterialId: 'igneous_rock',
    gamePrefabId: 'StorageLocker',
    schematicColor: '#64748B',
    shortLabel: '存储箱',
    note: '存放最多 20 t 固体物资（1×2）。',
  },
  {
    id: 'auto_dispenser',
    name: '自动分配器',
    enName: 'Automatic Dispenser',
    category: 'shipping',
    dlc: 'base',
    width: 1,
    height: 2,
    buildRule: 'OnFloor',
    objectLayer: 'building',
    isLiquidPassable: true,
    flippable: true,
    powerW: 60,
    ports: [
      { dx: 0, dy: 1, kind: 'power_in', label: '60W 电力' },
      { dx: 0, dy: 0, kind: 'logic_in', label: '倾倒控制' },
    ],
    buildCostKg: 400,
    defaultMaterialId: 'copper_ore',
    gamePrefabId: 'ObjectDispenser',
    schematicColor: '#475569',
    shortLabel: '分配器',
    note: '单格垃圾场/精炼集中落料核心（断电自动倾倒）。',
  },
  {
    id: 'cot',
    name: '床铺',
    enName: 'Cot',
    category: 'living_science',
    dlc: 'base',
    width: 2,
    height: 2,
    buildRule: 'OnFloor',
    objectLayer: 'building',
    isLiquidPassable: true,
    ports: [],
    buildCostKg: 200,
    defaultMaterialId: 'igneous_rock',
    gamePrefabId: 'Bed',
    schematicColor: '#6366F1',
    shortLabel: '床铺',
    roomTags: ['bed'],
    note: '宿舍基础床位（2×2，宿舍上限 64 格）。',
  },
  {
    id: 'comfy_bed',
    name: '舒适的床',
    enName: 'Comfy Bed',
    category: 'living_science',
    dlc: 'base',
    width: 4,
    height: 2,
    buildRule: 'OnFloor',
    objectLayer: 'building',
    isLiquidPassable: true,
    ports: [],
    buildCostKg: 200,
    defaultMaterialId: 'plastic',
    gamePrefabId: 'LuxuryBed',
    schematicColor: '#8B5CF6',
    shortLabel: '舒适床',
    roomTags: ['bed', 'comfy_bed'],
    note: '豪华卧室床位（4×2，需至少 4 格层高）。',
  },
  {
    id: 'mess_table',
    name: '餐桌',
    enName: 'Mess Table',
    category: 'living_science',
    dlc: 'base',
    width: 1,
    height: 1,
    buildRule: 'OnFloor',
    objectLayer: 'building',
    isLiquidPassable: true,
    ports: [],
    buildCostKg: 200,
    defaultMaterialId: 'copper_ore',
    gamePrefabId: 'DiningTable',
    schematicColor: '#EC4899',
    shortLabel: '餐桌',
    roomTags: ['mess_table'],
    note: '餐厅/高档餐厅核心建筑（1×1）。',
  },
  {
    id: 'water_cooler',
    name: '饮水机',
    enName: 'Water Cooler',
    category: 'living_science',
    dlc: 'base',
    width: 2,
    height: 2,
    buildRule: 'OnFloor',
    objectLayer: 'building',
    isLiquidPassable: true,
    ports: [],
    buildCostKg: 400,
    defaultMaterialId: 'igneous_rock',
    gamePrefabId: 'WaterCooler',
    schematicColor: '#38BDF8',
    shortLabel: '饮水机',
    roomTags: ['rec_building'],
    note: '娱乐建筑（2×2），配餐桌与装饰即可成高档餐厅（≤120 格）。',
  },
  {
    id: 'ceiling_light',
    name: '吸顶灯',
    enName: 'Ceiling Light',
    category: 'living_science',
    dlc: 'base',
    width: 1,
    height: 1,
    buildRule: 'OnCeiling',
    objectLayer: 'building',
    isLiquidPassable: true,
    powerW: 10,
    ports: [
      { dx: 0, dy: 0, kind: 'power_in', label: '10W 电力' },
    ],
    buildCostKg: 50,
    defaultMaterialId: 'copper_ore',
    gamePrefabId: 'CeilingLight',
    schematicColor: '#FDE047',
    shortLabel: '顶灯',
    roomTags: ['light'],
    note: '悬挂在天花板砖块下方的照明灯（10 W）。',
  },
];

interface CatalogGeometryOverride {
  width: number;
  height: number;
  buildRule: BlueprintBuildRule;
  category?: BlueprintCategory;
  objectLayer?: BlueprintBuildingDef['objectLayer'];
  solidOffsets?: Array<[number, number]>;
  isRoomBoundary?: boolean;
  isLiquidPassable?: boolean;
  providesFloorSupport?: boolean;
  rotatable?: boolean;
  flippable?: boolean;
  ports: BlueprintPortDef[];
  buildCostKg?: number;
  transformerCapW?: number;
  sweepRadius?: number;
  roomTags?: BlueprintRoomTag[];
  shortLabel?: string;
}

/**
 * Real ONI footprints, build rules, solid offsets, and port coordinates
 * for ALL 122 official physical buildings in shared/catalog.json.
 * Coordinates (dx, dy) are 0-indexed from top-left of unrotated building footprint.
 */
export const CATALOG_GEOMETRY_SPECS: Record<string, CatalogGeometryOverride> = {
  // --- Oxygen ---
  electrolyzer: {
    width: 2,
    height: 2,
    buildRule: 'OnFloor',
    category: 'oxygen',
    isLiquidPassable: true,
    buildCostKg: 200,
    ports: [
      { dx: 0, dy: 1, kind: 'liquid_in', label: '进水(1 kg/s)' },
      { dx: 1, dy: 1, kind: 'power_in', label: '120W 电力' },
      { dx: 1, dy: 0, kind: 'logic_in', label: '启停信号' },
    ],
    shortLabel: '电解器',
  },
  oxygen_diffuser: {
    width: 1,
    height: 2,
    buildRule: 'OnFloor',
    category: 'oxygen',
    isLiquidPassable: true,
    ports: [
      { dx: 0, dy: 1, kind: 'power_in', label: '120W' },
      { dx: 0, dy: 0, kind: 'logic_in', label: '信号' },
    ],
    shortLabel: '氧扩散',
  },
  deodorizer: {
    width: 1,
    height: 1,
    buildRule: 'OnFloor',
    category: 'oxygen',
    isLiquidPassable: true,
    ports: [
      { dx: 0, dy: 0, kind: 'power_in', label: '5W' },
    ],
    shortLabel: '净化器',
  },
  carbon_skimmer: {
    width: 2,
    height: 2,
    buildRule: 'OnFloor',
    category: 'oxygen',
    isLiquidPassable: true,
    flippable: true,
    buildCostKg: 100,
    ports: [
      { dx: 0, dy: 1, kind: 'liquid_in', label: '清水进' },
      { dx: 1, dy: 0, kind: 'liquid_out', label: '污水出' },
      { dx: 0, dy: 1, kind: 'power_in', label: '120W' },
      { dx: 1, dy: 1, kind: 'logic_in', label: '信号' },
    ],
    shortLabel: '碳脱',
  },
  rust_deoxidizer: {
    width: 2,
    height: 3,
    buildRule: 'OnFloor',
    category: 'oxygen',
    isLiquidPassable: true,
    buildCostKg: 200,
    ports: [
      { dx: 1, dy: 2, kind: 'power_in', label: '60W' },
      { dx: 1, dy: 1, kind: 'logic_in', label: '信号' },
    ],
    shortLabel: '铁锈氧',
  },
  sublimation_station: {
    width: 2,
    height: 1,
    buildRule: 'OnFloor',
    category: 'oxygen',
    isLiquidPassable: true,
    buildCostKg: 200,
    ports: [
      { dx: 0, dy: 0, kind: 'power_in', label: '60W' },
      { dx: 0, dy: 0, kind: 'logic_in', label: '信号' },
    ],
    shortLabel: '升华站',
  },
  algae_terrarium: {
    width: 1,
    height: 2,
    buildRule: 'OnFloor',
    category: 'oxygen',
    isLiquidPassable: true,
    buildCostKg: 400,
    ports: [],
    shortLabel: '藻类箱',
  },
  oxylite_refinery: {
    width: 3,
    height: 3,
    buildRule: 'OnFloor',
    category: 'oxygen',
    isLiquidPassable: true,
    ports: [
      { dx: 2, dy: 2, kind: 'gas_in', label: '氧气输入' },
      { dx: 1, dy: 2, kind: 'power_in', label: '1200W' },
      { dx: 1, dy: 1, kind: 'logic_in', label: '信号' },
    ],
    roomTags: ['industrial'],
    shortLabel: '氧石炉',
  },
  bleach_stone_hopper: {
    width: 3,
    height: 3,
    buildRule: 'OnFloor',
    category: 'oxygen',
    isLiquidPassable: true,
    flippable: true,
    buildCostKg: 800,
    ports: [
      { dx: 1, dy: 2, kind: 'power_in', label: '480W' },
      { dx: 1, dy: 1, kind: 'logic_in', label: '信号' },
    ],
    roomTags: ['industrial'],
    shortLabel: '漂白斗',
  },

  // --- Power ---
  hydrogen_generator: {
    width: 4,
    height: 3,
    buildRule: 'OnFloor',
    category: 'power',
    isLiquidPassable: true,
    ports: [
      { dx: 0, dy: 2, kind: 'gas_in', label: '氢气输入' },
      { dx: 2, dy: 2, kind: 'power_out', label: '800W 发电' },
      { dx: 0, dy: 2, kind: 'logic_in', label: '启停信号' },
    ],
    roomTags: ['power_gen'],
    shortLabel: '氢发',
  },
  coal_generator: {
    width: 3,
    height: 3,
    buildRule: 'OnFloor',
    category: 'power',
    isLiquidPassable: true,
    ports: [
      { dx: 1, dy: 2, kind: 'power_out', label: '600W 发电' },
      { dx: 1, dy: 2, kind: 'logic_in', label: '启停信号' },
    ],
    roomTags: ['power_gen', 'industrial'],
    shortLabel: '煤发',
  },
  natural_gas_generator: {
    width: 4,
    height: 3,
    buildRule: 'OnFloor',
    category: 'power',
    isLiquidPassable: true,
    ports: [
      { dx: 1, dy: 2, kind: 'gas_in', label: '天然气进' },
      { dx: 3, dy: 0, kind: 'gas_out', label: 'CO2 排出' },
      { dx: 1, dy: 2, kind: 'power_out', label: '800W 发电' },
      { dx: 1, dy: 2, kind: 'logic_in', label: '启停信号' },
    ],
    roomTags: ['power_gen', 'industrial'],
    shortLabel: '天发',
  },
  petroleum_generator: {
    width: 3,
    height: 4,
    buildRule: 'OnFloor',
    category: 'power',
    isLiquidPassable: true,
    ports: [
      { dx: 0, dy: 3, kind: 'liquid_in', label: '燃料进液' },
      { dx: 2, dy: 3, kind: 'power_out', label: '2000W 发电' },
      { dx: 1, dy: 3, kind: 'logic_in', label: '启停信号' },
    ],
    roomTags: ['power_gen', 'industrial'],
    shortLabel: '油发',
  },
  steam_turbine: {
    width: 5,
    height: 3,
    buildRule: 'OnFloor',
    category: 'power',
    flippable: true,
    buildCostKg: 804,
    ports: [
      { dx: 4, dy: 0, kind: 'liquid_out', label: '95°C 回水口' },
      { dx: 3, dy: 2, kind: 'power_out', label: '850W 发电' },
      { dx: 2, dy: 2, kind: 'logic_in', label: '启停信号' },
    ],
    roomTags: ['power_gen'],
    shortLabel: '蒸汽机',
  },
  wood_burner: {
    width: 2,
    height: 2,
    buildRule: 'OnFloor',
    category: 'power',
    isLiquidPassable: true,
    buildCostKg: 800,
    ports: [
      { dx: 0, dy: 1, kind: 'power_out', label: '300W 发电' },
      { dx: 1, dy: 0, kind: 'logic_in', label: '启停信号' },
    ],
    roomTags: ['power_gen', 'industrial'],
    shortLabel: '木发',
  },
  peat_burner: {
    width: 3,
    height: 2,
    buildRule: 'OnFloor',
    category: 'power',
    isLiquidPassable: true,
    buildCostKg: 800,
    ports: [
      { dx: 1, dy: 1, kind: 'power_out', label: '480W 发电' },
      { dx: 1, dy: 1, kind: 'logic_in', label: '信号' },
    ],
    roomTags: ['power_gen', 'industrial'],
    shortLabel: '泥炭发',
  },
  solar_panel: {
    width: 7,
    height: 3,
    buildRule: 'Anywhere',
    category: 'power',
    solidOffsets: [
      [0, 2],
      [1, 2],
      [2, 2],
      [3, 2],
      [4, 2],
      [5, 2],
      [6, 2],
    ],
    isRoomBoundary: true,
    providesFloorSupport: true,
    ports: [
      { dx: 3, dy: 2, kind: 'power_out', label: '380W 发电' },
    ],
    shortLabel: '太阳能',
  },
  manual_generator: {
    width: 2,
    height: 2,
    buildRule: 'OnFloor',
    category: 'power',
    isLiquidPassable: true,
    buildCostKg: 200,
    ports: [
      { dx: 0, dy: 1, kind: 'power_out', label: '400W 发电' },
      { dx: 0, dy: 1, kind: 'logic_in', label: '信号输入' },
    ],
    shortLabel: '人力发',
  },
  tidal_turbine: {
    width: 3,
    height: 3,
    buildRule: 'BuildingAttachPoint',
    category: 'power',
    isLiquidPassable: true,
    buildCostKg: 800,
    ports: [
      { dx: 2, dy: 0, kind: 'power_out', label: '300W 发电' },
      { dx: 0, dy: 0, kind: 'logic_in', label: '启停信号' },
    ],
    roomTags: ['power_gen'],
    shortLabel: '潮汐发',
  },
  power_transformer: {
    width: 3,
    height: 2,
    buildRule: 'OnFloor',
    category: 'power',
    isLiquidPassable: true,
    flippable: true,
    transformerCapW: 4000,
    ports: [
      { dx: 0, dy: 0, kind: 'power_in', label: '高压输入' },
      { dx: 2, dy: 1, kind: 'power_out', label: '4kW 输出' },
    ],
    shortLabel: '4k变压',
  },
  power_bank_charger: {
    width: 2,
    height: 2,
    buildRule: 'OnFloor',
    category: 'power',
    isLiquidPassable: true,
    buildCostKg: 100,
    ports: [
      { dx: 0, dy: 1, kind: 'power_in', label: '480W' },
      { dx: 0, dy: 1, kind: 'logic_in', label: '信号' },
    ],
    shortLabel: '充电机',
  },

  // --- Plumbing & Ventilation Logistics ---
  gas_pump: {
    width: 2,
    height: 2,
    buildRule: 'Anywhere',
    category: 'ventilation',
    isLiquidPassable: true,
    ports: [
      { dx: 1, dy: 0, kind: 'gas_out', label: '出气(500g/s)' },
      { dx: 0, dy: 0, kind: 'power_in', label: '240W' },
      { dx: 0, dy: 0, kind: 'logic_in', label: '启停信号' },
    ],
    shortLabel: '气泵',
  },
  mini_gas_pump: {
    width: 1,
    height: 2,
    buildRule: 'Anywhere',
    category: 'ventilation',
    isLiquidPassable: true,
    rotatable: true,
    ports: [
      { dx: 0, dy: 0, kind: 'gas_out', label: '出气(50g/s)' },
      { dx: 0, dy: 1, kind: 'power_in', label: '60W' },
      { dx: 0, dy: 0, kind: 'logic_in', label: '信号' },
    ],
    shortLabel: '小气泵',
  },
  gas_filter: {
    width: 3,
    height: 1,
    buildRule: 'Anywhere',
    category: 'ventilation',
    isLiquidPassable: true,
    rotatable: true,
    ports: [
      { dx: 0, dy: 0, kind: 'gas_in', label: '混合进气' },
      { dx: 1, dy: 0, kind: 'gas_out', label: '筛选出气(橘)' },
      { dx: 2, dy: 0, kind: 'gas_out', label: '常规出气(绿)' },
      { dx: 1, dy: 0, kind: 'power_in', label: '120W' },
    ],
    shortLabel: '气筛',
  },
  gas_shutoff: {
    width: 1,
    height: 2,
    buildRule: 'Anywhere',
    category: 'ventilation',
    isLiquidPassable: true,
    rotatable: true,
    ports: [
      { dx: 0, dy: 1, kind: 'gas_in', label: '进气' },
      { dx: 0, dy: 0, kind: 'gas_out', label: '出气' },
      { dx: 0, dy: 0, kind: 'power_in', label: '10W' },
      { dx: 0, dy: 1, kind: 'logic_in', label: '信号' },
    ],
    shortLabel: '气截断',
  },
  gas_reservoir: {
    width: 5,
    height: 3,
    buildRule: 'OnFloor',
    category: 'ventilation',
    isLiquidPassable: true,
    ports: [
      { dx: 3, dy: 0, kind: 'gas_in', label: '储气进' },
      { dx: 2, dy: 2, kind: 'gas_out', label: '储气出' },
      { dx: 2, dy: 2, kind: 'logic_out', label: '储量信号' },
    ],
    shortLabel: '储气库',
  },
  canister_filler: {
    width: 3,
    height: 2,
    buildRule: 'OnFloor',
    category: 'ventilation',
    isLiquidPassable: true,
    buildCostKg: 400,
    ports: [
      { dx: 1, dy: 1, kind: 'gas_in', label: '进气装罐' },
    ],
    shortLabel: '装罐器',
  },
  canister_emptier: {
    width: 1,
    height: 3,
    buildRule: 'OnFloor',
    category: 'ventilation',
    isLiquidPassable: true,
    flippable: true,
    ports: [],
    shortLabel: '排罐器',
  },
  liquid_pump: {
    width: 2,
    height: 2,
    buildRule: 'Anywhere',
    category: 'plumbing',
    isLiquidPassable: true,
    buildCostKg: 400,
    ports: [
      { dx: 1, dy: 0, kind: 'liquid_out', label: '出液(10kg/s)' },
      { dx: 0, dy: 0, kind: 'power_in', label: '240W' },
      { dx: 0, dy: 0, kind: 'logic_in', label: '启停信号' },
    ],
    shortLabel: '液泵',
  },
  mini_liquid_pump: {
    width: 1,
    height: 2,
    buildRule: 'Anywhere',
    category: 'plumbing',
    isLiquidPassable: true,
    rotatable: true,
    buildCostKg: 100,
    ports: [
      { dx: 0, dy: 0, kind: 'liquid_out', label: '出液(1kg/s)' },
      { dx: 0, dy: 1, kind: 'power_in', label: '60W' },
      { dx: 0, dy: 0, kind: 'logic_in', label: '信号' },
    ],
    shortLabel: '小液泵',
  },
  liquid_filter: {
    width: 3,
    height: 1,
    buildRule: 'Anywhere',
    category: 'plumbing',
    isLiquidPassable: true,
    rotatable: true,
    buildCostKg: 200,
    ports: [
      { dx: 0, dy: 0, kind: 'liquid_in', label: '混合进液' },
      { dx: 1, dy: 0, kind: 'liquid_out', label: '筛选出液(橘)' },
      { dx: 2, dy: 0, kind: 'liquid_out', label: '常规出液(绿)' },
      { dx: 1, dy: 0, kind: 'power_in', label: '120W' },
    ],
    shortLabel: '液筛',
  },
  liquid_shutoff: {
    width: 1,
    height: 2,
    buildRule: 'Anywhere',
    category: 'plumbing',
    isLiquidPassable: true,
    rotatable: true,
    ports: [
      { dx: 0, dy: 1, kind: 'liquid_in', label: '进液' },
      { dx: 0, dy: 0, kind: 'liquid_out', label: '出液' },
      { dx: 0, dy: 0, kind: 'power_in', label: '10W' },
      { dx: 0, dy: 1, kind: 'logic_in', label: '信号' },
    ],
    shortLabel: '液截断',
  },
  liquid_reservoir: {
    width: 2,
    height: 3,
    buildRule: 'OnFloor',
    category: 'plumbing',
    isLiquidPassable: true,
    ports: [
      { dx: 1, dy: 0, kind: 'liquid_in', label: '储液进' },
      { dx: 0, dy: 2, kind: 'liquid_out', label: '储液出' },
      { dx: 0, dy: 2, kind: 'logic_out', label: '储量信号' },
    ],
    shortLabel: '储液库',
  },
  bottle_drainer: {
    width: 1,
    height: 3,
    buildRule: 'OnFloor',
    category: 'plumbing',
    isLiquidPassable: true,
    flippable: true,
    buildCostKg: 400,
    ports: [],
    shortLabel: '排桶器',
  },
  liquid_bottler: {
    width: 3,
    height: 2,
    buildRule: 'OnFloor',
    category: 'plumbing',
    isLiquidPassable: true,
    buildCostKg: 400,
    ports: [
      { dx: 1, dy: 1, kind: 'liquid_in', label: '装桶进液' },
    ],
    shortLabel: '装桶器',
  },
  water_sieve: {
    width: 4,
    height: 3,
    buildRule: 'OnFloor',
    category: 'plumbing',
    isLiquidPassable: true,
    flippable: true,
    ports: [
      { dx: 0, dy: 0, kind: 'liquid_in', label: '污水进' },
      { dx: 3, dy: 0, kind: 'liquid_out', label: '清水出' },
      { dx: 3, dy: 2, kind: 'power_in', label: '120W' },
      { dx: 0, dy: 2, kind: 'logic_in', label: '信号' },
    ],
    shortLabel: '净水器',
  },
  desalinator: {
    width: 4,
    height: 3,
    buildRule: 'OnFloor',
    category: 'plumbing',
    isLiquidPassable: true,
    flippable: true,
    ports: [
      { dx: 0, dy: 2, kind: 'liquid_in', label: '盐水进' },
      { dx: 1, dy: 2, kind: 'liquid_out', label: '清水出' },
      { dx: 1, dy: 2, kind: 'power_in', label: '480W' },
    ],
    shortLabel: '脱盐器',
  },

  // --- Shipping / Automation ---
  auto_sweeper: {
    width: 3,
    height: 1,
    buildRule: 'Anywhere',
    category: 'shipping',
    isLiquidPassable: true,
    rotatable: true,
    sweepRadius: 4, // 9x9 real ONI Auto-Sweeper reach!
    ports: [
      { dx: 1, dy: 0, kind: 'power_in', label: '120W' },
      { dx: 1, dy: 0, kind: 'logic_in', label: '信号' },
    ],
    shortLabel: '清扫器',
  },
  conveyor_loader: {
    width: 1,
    height: 2,
    buildRule: 'Anywhere',
    category: 'shipping',
    isLiquidPassable: true,
    rotatable: true,
    ports: [
      { dx: 0, dy: 1, kind: 'conveyor_out', label: '轨道输出' },
      { dx: 0, dy: 0, kind: 'power_in', label: '120W' },
      { dx: 0, dy: 0, kind: 'logic_in', label: '信号' },
    ],
    shortLabel: '装载器',
  },
  conveyor_receptacle: {
    width: 1,
    height: 2,
    buildRule: 'Anywhere',
    category: 'shipping',
    isLiquidPassable: true,
    rotatable: true,
    ports: [
      { dx: 0, dy: 1, kind: 'conveyor_in', label: '轨道输入' },
    ],
    shortLabel: '存放器',
  },
  solid_filter: {
    width: 3,
    height: 1,
    buildRule: 'Anywhere',
    category: 'shipping',
    isLiquidPassable: true,
    rotatable: true,
    buildCostKg: 50,
    ports: [
      { dx: 0, dy: 0, kind: 'conveyor_in', label: '轨道进' },
      { dx: 1, dy: 0, kind: 'conveyor_out', label: '筛选出(橘)' },
      { dx: 2, dy: 0, kind: 'conveyor_out', label: '常规出(绿)' },
      { dx: 1, dy: 0, kind: 'power_in', label: '120W' },
    ],
    shortLabel: '固筛',
  },
  conveyor_shutoff: {
    width: 1,
    height: 2,
    buildRule: 'Anywhere',
    category: 'shipping',
    isLiquidPassable: true,
    rotatable: true,
    buildCostKg: 100,
    ports: [
      { dx: 0, dy: 1, kind: 'conveyor_in', label: '轨道进' },
      { dx: 0, dy: 0, kind: 'conveyor_out', label: '轨道出' },
      { dx: 0, dy: 0, kind: 'power_in', label: '10W' },
      { dx: 0, dy: 1, kind: 'logic_in', label: '信号' },
    ],
    shortLabel: '轨截断',
  },
  conveyor_chute: {
    width: 1,
    height: 1,
    buildRule: 'Anywhere',
    category: 'shipping',
    isLiquidPassable: true,
    buildCostKg: 200,
    ports: [
      { dx: 0, dy: 0, kind: 'conveyor_in', label: '轨道落料' },
      { dx: 0, dy: 0, kind: 'logic_in', label: '开关信号' },
    ],
    shortLabel: '滑槽',
  },
  robo_miner: {
    width: 2,
    height: 2,
    buildRule: 'OnFoundationRotatable',
    category: 'shipping',
    isLiquidPassable: true,
    rotatable: true,
    ports: [
      { dx: 0, dy: 1, kind: 'power_in', label: '120W' },
      { dx: 0, dy: 1, kind: 'logic_in', label: '信号' },
    ],
    shortLabel: '采矿机',
  },
  smart_storage_bin: {
    width: 1,
    height: 2,
    buildRule: 'OnFloor',
    category: 'shipping',
    isLiquidPassable: true,
    ports: [
      { dx: 0, dy: 0, kind: 'logic_out', label: '满箱信号' },
    ],
    shortLabel: '智储箱',
  },
  sweepy_dock: {
    width: 2,
    height: 2,
    buildRule: 'OnFloor',
    category: 'shipping',
    isLiquidPassable: true,
    buildCostKg: 100,
    ports: [
      { dx: 0, dy: 1, kind: 'power_in', label: '240W' },
    ],
    shortLabel: '扫扫站',
  },
  mechanized_airlock: {
    width: 1,
    height: 2,
    buildRule: 'Tile',
    category: 'structure',
    objectLayer: 'door',
    isRoomBoundary: true,
    providesFloorSupport: true,
    rotatable: true,
    buildCostKg: 400,
    ports: [
      { dx: 0, dy: 1, kind: 'power_in', label: '120W 电力' },
      { dx: 0, dy: 1, kind: 'logic_in', label: '开关信号' },
    ],
    shortLabel: '机械闸',
  },

  // --- Thermal ---
  thermo_aquatuner: {
    width: 2,
    height: 2,
    buildRule: 'OnFloor',
    category: 'thermal',
    isLiquidPassable: true,
    flippable: true,
    ports: [
      { dx: 0, dy: 1, kind: 'liquid_in', label: '冷却液进' },
      { dx: 1, dy: 1, kind: 'liquid_out', label: '-14°C 出液' },
      { dx: 1, dy: 1, kind: 'power_in', label: '1200W' },
      { dx: 1, dy: 0, kind: 'logic_in', label: '控温信号' },
    ],
    roomTags: ['industrial'],
    shortLabel: '液冷机',
  },
  thermo_regulator: {
    width: 2,
    height: 2,
    buildRule: 'OnFloor',
    category: 'thermal',
    isLiquidPassable: true,
    flippable: true,
    ports: [
      { dx: 0, dy: 0, kind: 'gas_in', label: '气体进' },
      { dx: 1, dy: 1, kind: 'gas_out', label: '-14°C 出气' },
      { dx: 1, dy: 1, kind: 'power_in', label: '240W' },
      { dx: 0, dy: 0, kind: 'logic_in', label: '信号' },
    ],
    shortLabel: '气冷机',
  },
  liquid_tepidizer: {
    width: 4,
    height: 1,
    buildRule: 'Anywhere',
    category: 'thermal',
    isLiquidPassable: true,
    buildCostKg: 400,
    ports: [
      { dx: 1, dy: 0, kind: 'power_in', label: '960W' },
      { dx: 2, dy: 0, kind: 'logic_in', label: '信号' },
    ],
    shortLabel: '液加热',
  },
  space_heater: {
    width: 2,
    height: 2,
    buildRule: 'OnFloor',
    category: 'thermal',
    isLiquidPassable: true,
    buildCostKg: 400,
    ports: [
      { dx: 0, dy: 1, kind: 'power_in', label: '120W' },
      { dx: 1, dy: 1, kind: 'logic_in', label: '信号' },
    ],
    shortLabel: '电暖器',
  },
  wood_heater: {
    width: 1,
    height: 2,
    buildRule: 'OnFloor',
    category: 'thermal',
    isLiquidPassable: true,
    buildCostKg: 100,
    ports: [],
    roomTags: ['light'],
    shortLabel: '柴火炉',
  },
  ice_maker: {
    width: 2,
    height: 3,
    buildRule: 'OnFloor',
    category: 'thermal',
    isLiquidPassable: true,
    ports: [
      { dx: 0, dy: 2, kind: 'power_in', label: '240W' },
    ],
    shortLabel: '制冰机',
  },
  ice_kettle: {
    width: 2,
    height: 2,
    buildRule: 'OnFloor',
    category: 'thermal',
    isLiquidPassable: true,
    ports: [],
    shortLabel: '融冰壶',
  },
  aetn: {
    width: 4,
    height: 4,
    buildRule: 'OnFloor',
    category: 'thermal',
    isLiquidPassable: true,
    buildCostKg: 800,
    ports: [
      { dx: 1, dy: 3, kind: 'gas_in', label: '氢气输入(10g/s)' },
    ],
    shortLabel: '反熵机',
  },
  // Virtual thermal phase-change chambers (kept supported for 100% catalog coverage)
  steam_condenser_cycle: {
    width: 2,
    height: 2,
    buildRule: 'Anywhere',
    category: 'thermal',
    isLiquidPassable: true,
    ports: [
      { dx: 0, dy: 1, kind: 'gas_in', label: '蒸汽入' },
      { dx: 1, dy: 1, kind: 'liquid_out', label: '冷凝水出' },
    ],
    shortLabel: '冷凝室',
  },
  thermal_liquid_boiler: {
    width: 2,
    height: 2,
    buildRule: 'Anywhere',
    category: 'thermal',
    isLiquidPassable: true,
    ports: [
      { dx: 0, dy: 1, kind: 'liquid_in', label: '相变进液' },
      { dx: 1, dy: 1, kind: 'liquid_out', label: '相变出液' },
    ],
    shortLabel: '热裂解',
  },
  thermal_gas_condenser: {
    width: 2,
    height: 2,
    buildRule: 'Anywhere',
    category: 'thermal',
    isLiquidPassable: true,
    ports: [
      { dx: 0, dy: 1, kind: 'gas_in', label: '深冷进气' },
      { dx: 1, dy: 1, kind: 'liquid_out', label: '液化出液' },
    ],
    shortLabel: '深冷室',
  },
  thermal_organic_phase: {
    width: 2,
    height: 2,
    buildRule: 'Anywhere',
    category: 'thermal',
    isLiquidPassable: true,
    ports: [{ dx: 1, dy: 1, kind: 'liquid_out', label: '产物' }],
    shortLabel: '热解室',
  },
  thermal_metal_melter: {
    width: 2,
    height: 2,
    buildRule: 'Anywhere',
    category: 'thermal',
    isLiquidPassable: true,
    ports: [{ dx: 1, dy: 1, kind: 'liquid_out', label: '熔融物' }],
    shortLabel: '熔融炉',
  },
  thermal_ice_melter: {
    width: 2,
    height: 2,
    buildRule: 'Anywhere',
    category: 'thermal',
    isLiquidPassable: true,
    ports: [{ dx: 1, dy: 1, kind: 'liquid_out', label: '融水' }],
    shortLabel: '融冰池',
  },
  thermal_cryo_melter: {
    width: 2,
    height: 2,
    buildRule: 'Anywhere',
    category: 'thermal',
    isLiquidPassable: true,
    ports: [{ dx: 1, dy: 1, kind: 'liquid_out', label: '融液' }],
    shortLabel: '干冰融',
  },

  // --- Refining & Industrial ---
  metal_refinery: {
    width: 3,
    height: 4,
    buildRule: 'OnFloor',
    category: 'refining',
    isLiquidPassable: true,
    ports: [
      { dx: 0, dy: 2, kind: 'liquid_in', label: '冷却液进' },
      { dx: 2, dy: 3, kind: 'liquid_out', label: '热冷却液出' },
      { dx: 1, dy: 3, kind: 'power_in', label: '1200W' },
    ],
    roomTags: ['industrial'],
    shortLabel: '精炼器',
  },
  rock_crusher: {
    width: 4,
    height: 4,
    buildRule: 'OnFloor',
    category: 'refining',
    isLiquidPassable: true,
    buildCostKg: 800,
    ports: [
      { dx: 1, dy: 3, kind: 'power_in', label: '240W' },
    ],
    roomTags: ['industrial'],
    shortLabel: '碎石机',
  },
  kiln: {
    width: 2,
    height: 2,
    buildRule: 'OnFloor',
    category: 'refining',
    isLiquidPassable: true,
    buildCostKg: 200,
    ports: [
      { dx: 0, dy: 0, kind: 'logic_in', label: '信号输入' },
    ],
    roomTags: ['industrial'],
    shortLabel: '窑炉',
  },
  glass_forge: {
    width: 5,
    height: 4,
    buildRule: 'OnFloor',
    category: 'refining',
    isLiquidPassable: true,
    buildCostKg: 1200,
    ports: [
      { dx: 3, dy: 0, kind: 'liquid_out', label: '熔融玻璃出' },
      { dx: 2, dy: 3, kind: 'power_in', label: '1200W' },
    ],
    roomTags: ['industrial'],
    shortLabel: '玻璃炉',
  },
  oil_well: {
    width: 4,
    height: 4,
    buildRule: 'BuildingAttachPoint',
    category: 'refining',
    isLiquidPassable: true,
    buildCostKg: 200,
    ports: [
      { dx: 1, dy: 2, kind: 'liquid_in', label: '注水(1kg/s)' },
      { dx: 2, dy: 2, kind: 'power_in', label: '240W' },
      { dx: 1, dy: 3, kind: 'logic_in', label: '信号' },
    ],
    shortLabel: '油井',
  },
  oil_refinery: {
    width: 4,
    height: 4,
    buildRule: 'OnFloor',
    category: 'refining',
    isLiquidPassable: true,
    flippable: true,
    buildCostKg: 200,
    ports: [
      { dx: 1, dy: 3, kind: 'liquid_in', label: '原油进(10kg/s)' },
      { dx: 2, dy: 2, kind: 'liquid_out', label: '石油出(5kg/s)' },
      { dx: 2, dy: 3, kind: 'power_in', label: '480W' },
    ],
    roomTags: ['industrial'],
    shortLabel: '原油精',
  },
  polymer_press: {
    width: 3,
    height: 3,
    buildRule: 'OnFloor',
    category: 'refining',
    isLiquidPassable: true,
    flippable: true,
    ports: [
      { dx: 1, dy: 2, kind: 'liquid_in', label: '石油进' },
      { dx: 1, dy: 1, kind: 'gas_out', label: '出气口' },
      { dx: 1, dy: 2, kind: 'power_in', label: '240W' },
      { dx: 1, dy: 1, kind: 'logic_in', label: '信号' },
    ],
    roomTags: ['industrial'],
    shortLabel: '压塑器',
  },
  ethanol_distiller: {
    width: 4,
    height: 3,
    buildRule: 'OnFloor',
    category: 'refining',
    isLiquidPassable: true,
    buildCostKg: 200,
    ports: [
      { dx: 0, dy: 2, kind: 'liquid_out', label: '乙醇出' },
      { dx: 3, dy: 2, kind: 'power_in', label: '240W' },
    ],
    roomTags: ['industrial'],
    shortLabel: '乙醇馏',
  },
  algae_distiller: {
    width: 3,
    height: 4,
    buildRule: 'OnFloor',
    category: 'refining',
    isLiquidPassable: true,
    buildCostKg: 200,
    ports: [
      { dx: 2, dy: 3, kind: 'liquid_out', label: '污水出' },
      { dx: 2, dy: 3, kind: 'power_in', label: '120W' },
      { dx: 1, dy: 2, kind: 'logic_in', label: '信号' },
    ],
    shortLabel: '藻蒸馏',
  },
  fertilizer_synthesizer: {
    width: 4,
    height: 3,
    buildRule: 'OnFloor',
    category: 'refining',
    isLiquidPassable: true,
    buildCostKg: 200,
    ports: [
      { dx: 1, dy: 2, kind: 'liquid_in', label: '污水进' },
      { dx: 2, dy: 2, kind: 'power_in', label: '120W' },
      { dx: 0, dy: 2, kind: 'logic_in', label: '信号' },
    ],
    roomTags: ['industrial'],
    shortLabel: '肥料合',
  },
  compost: {
    width: 2,
    height: 2,
    buildRule: 'OnFloor',
    category: 'refining',
    isLiquidPassable: true,
    buildCostKg: 800,
    ports: [],
    shortLabel: '堆肥堆',
  },
  sludge_press: {
    width: 4,
    height: 3,
    buildRule: 'OnFloor',
    category: 'refining',
    isLiquidPassable: true,
    buildCostKg: 200,
    ports: [
      { dx: 2, dy: 2, kind: 'liquid_out', label: '出液口' },
      { dx: 1, dy: 2, kind: 'power_in', label: '120W' },
    ],
    roomTags: ['industrial'],
    shortLabel: '泥浆分',
  },
  molecular_forge: {
    width: 4,
    height: 5,
    buildRule: 'OnFloor',
    category: 'refining',
    isLiquidPassable: true,
    buildCostKg: 800,
    ports: [
      { dx: 1, dy: 4, kind: 'power_in', label: '1200W' },
    ],
    roomTags: ['industrial'],
    shortLabel: '分子炉',
  },
  diamond_press: {
    width: 3,
    height: 5,
    buildRule: 'OnFloor',
    category: 'refining',
    isLiquidPassable: true,
    buildCostKg: 800,
    ports: [
      { dx: 1, dy: 4, kind: 'power_in', label: '240W' },
      { dx: 1, dy: 2, kind: 'logic_out', label: '辐射粒子储量信号' },
    ],
    roomTags: ['industrial'],
    shortLabel: '钻石压',
  },
  uranium_centrifuge: {
    width: 3,
    height: 4,
    buildRule: 'OnFloor',
    category: 'refining',
    isLiquidPassable: true,
    buildCostKg: 400,
    ports: [
      { dx: 2, dy: 0, kind: 'liquid_out', label: '核废料出' },
      { dx: 1, dy: 3, kind: 'power_in', label: '480W' },
      { dx: 1, dy: 3, kind: 'logic_in', label: '启停信号' },
    ],
    roomTags: ['industrial'],
    shortLabel: '铀离心',
  },
  plywood_press: {
    width: 4,
    height: 3,
    buildRule: 'OnFloor',
    category: 'refining',
    isLiquidPassable: true,
    buildCostKg: 200,
    ports: [
      { dx: 1, dy: 2, kind: 'liquid_in', label: '进液口' },
      { dx: 1, dy: 2, kind: 'power_in', label: '240W' },
      { dx: 2, dy: 2, kind: 'logic_in', label: '信号输入' },
    ],
    roomTags: ['industrial'],
    shortLabel: '胶合压',
  },
  plant_pulverizer: {
    width: 2,
    height: 3,
    buildRule: 'OnFloor',
    category: 'refining',
    isLiquidPassable: true,
    ports: [
      { dx: 1, dy: 2, kind: 'liquid_out', label: '出液口' },
      { dx: 1, dy: 2, kind: 'logic_in', label: '信号输入' },
    ],
    shortLabel: '植物粉',
  },
  emulsifier: {
    width: 4,
    height: 3,
    buildRule: 'OnFloor',
    category: 'refining',
    isLiquidPassable: true,
    buildCostKg: 200,
    ports: [
      { dx: 1, dy: 2, kind: 'liquid_in', label: '进液' },
      { dx: 3, dy: 1, kind: 'liquid_out', label: '出液' },
      { dx: 2, dy: 2, kind: 'power_in', label: '480W' },
      { dx: 1, dy: 2, kind: 'logic_in', label: '信号输入' },
    ],
    roomTags: ['industrial'],
    shortLabel: '乳化器',
  },
  vulcanizer_rubber: {
    width: 3,
    height: 3,
    buildRule: 'OnFloor',
    category: 'refining',
    isLiquidPassable: true,
    buildCostKg: 200,
    ports: [
      { dx: 2, dy: 2, kind: 'liquid_in', label: '进液口' },
      { dx: 1, dy: 2, kind: 'power_in', label: '480W' },
      { dx: 1, dy: 1, kind: 'logic_in', label: '信号输入' },
    ],
    roomTags: ['industrial'],
    shortLabel: '硫化器',
  },
  ovolene_processor: {
    width: 4,
    height: 4,
    buildRule: 'OnFloor',
    category: 'refining',
    isLiquidPassable: true,
    flippable: true,
    buildCostKg: 800,
    ports: [
      { dx: 1, dy: 3, kind: 'liquid_in', label: '卵浆进' },
      { dx: 3, dy: 1, kind: 'liquid_out', label: '出液口' },
      { dx: 1, dy: 3, kind: 'power_in', label: '480W' },
    ],
    roomTags: ['industrial'],
    shortLabel: '提炼器',
  },
  marine_drill: {
    width: 4,
    height: 4,
    buildRule: 'BuildingAttachPoint',
    category: 'refining',
    isLiquidPassable: true,
    buildCostKg: 400,
    ports: [
      { dx: 1, dy: 0, kind: 'power_in', label: '960W' },
      { dx: 2, dy: 0, kind: 'logic_in', label: '信号' },
    ],
    shortLabel: '海钻机',
  },
  textile_loom: {
    width: 4,
    height: 3,
    buildRule: 'OnFloor',
    category: 'refining',
    isLiquidPassable: true,
    buildCostKg: 200,
    ports: [
      { dx: 3, dy: 2, kind: 'power_in', label: '240W' },
    ],
    shortLabel: '纺织机',
  },
  exosuit_forge: {
    width: 4,
    height: 3,
    buildRule: 'OnFloor',
    category: 'refining',
    isLiquidPassable: true,
    ports: [
      { dx: 2, dy: 2, kind: 'power_in', label: '480W' },
    ],
    shortLabel: '太空服',
  },
  crafting_table: {
    width: 2,
    height: 2,
    buildRule: 'OnFloor',
    category: 'refining',
    isLiquidPassable: true,
    ports: [
      { dx: 1, dy: 1, kind: 'power_in', label: '60W' },
    ],
    shortLabel: '工作台',
  },
  gunk_extractor: {
    width: 3,
    height: 3,
    buildRule: 'OnFloor',
    category: 'living_science',
    isLiquidPassable: true,
    buildCostKg: 400,
    ports: [
      { dx: 0, dy: 2, kind: 'liquid_out', label: '粘渣油出' },
    ],
    roomTags: ['toilet'],
    shortLabel: '排渣站',
  },
  lubrication_station: {
    width: 3,
    height: 3,
    buildRule: 'OnFloor',
    category: 'living_science',
    isLiquidPassable: true,
    buildCostKg: 400,
    ports: [
      { dx: 2, dy: 0, kind: 'liquid_in', label: '润滑油进' },
      { dx: 2, dy: 2, kind: 'power_in', label: '电力输入' },
    ],
    shortLabel: '润滑站',
  },

  // --- Food & Kitchen ---
  electric_grill: {
    width: 3,
    height: 2,
    buildRule: 'OnFloor',
    category: 'food',
    isLiquidPassable: true,
    buildCostKg: 400,
    ports: [
      { dx: 1, dy: 1, kind: 'power_in', label: '60W' },
    ],
    roomTags: ['kitchen_station'],
    shortLabel: '电烤炉',
  },
  gas_range: {
    width: 3,
    height: 3,
    buildRule: 'OnFloor',
    category: 'food',
    isLiquidPassable: true,
    ports: [
      { dx: 0, dy: 2, kind: 'gas_in', label: '天然气进' },
      { dx: 2, dy: 2, kind: 'power_in', label: '240W' },
    ],
    roomTags: ['kitchen_station'],
    shortLabel: '燃气灶',
  },
  microbe_musher: {
    width: 2,
    height: 3,
    buildRule: 'OnFloor',
    category: 'food',
    isLiquidPassable: true,
    ports: [
      { dx: 0, dy: 2, kind: 'power_in', label: '240W' },
    ],
    roomTags: ['kitchen_station'],
    shortLabel: '压制器',
  },
  prehistoric_smoker: {
    width: 4,
    height: 3,
    buildRule: 'OnFloor',
    category: 'food',
    isLiquidPassable: true,
    ports: [
      { dx: 2, dy: 1, kind: 'gas_out', label: '出气口' },
    ],
    roomTags: ['kitchen_station'],
    shortLabel: '熏炉',
  },
  deep_fryer: {
    width: 2,
    height: 2,
    buildRule: 'OnFloor',
    category: 'food',
    isLiquidPassable: true,
    ports: [
      { dx: 0, dy: 1, kind: 'power_in', label: '480W' },
    ],
    roomTags: ['kitchen_station'],
    shortLabel: '油炸锅',
  },
  sushi_bar: {
    width: 4,
    height: 2,
    buildRule: 'OnFloor',
    category: 'food',
    isLiquidPassable: true,
    buildCostKg: 400,
    ports: [],
    roomTags: ['kitchen_station'],
    shortLabel: '寿司台',
  },
  refrigerator: {
    width: 1,
    height: 2,
    buildRule: 'OnFloor',
    category: 'food',
    isLiquidPassable: true,
    ports: [
      { dx: 0, dy: 1, kind: 'power_in', label: '120W' },
      { dx: 0, dy: 0, kind: 'logic_out', label: '满箱信号' },
    ],
    shortLabel: '冰箱',
  },
  egg_cracker: {
    width: 2,
    height: 2,
    buildRule: 'OnFloor',
    category: 'food',
    isLiquidPassable: true,
    buildCostKg: 50,
    ports: [
      { dx: 0, dy: 1, kind: 'logic_in', label: '信号输入' },
    ],
    shortLabel: '敲蛋桌',
  },
  dehydrator: {
    width: 3,
    height: 3,
    buildRule: 'OnFloor',
    category: 'food',
    isLiquidPassable: true,
    ports: [
      { dx: 0, dy: 2, kind: 'gas_in', label: '燃气进' },
      { dx: 1, dy: 2, kind: 'logic_in', label: '信号输入' },
    ],
    shortLabel: '脱水机',
  },
  rehydrator: {
    width: 1,
    height: 2,
    buildRule: 'OnFloor',
    category: 'food',
    isLiquidPassable: true,
    buildCostKg: 100,
    ports: [
      { dx: 0, dy: 1, kind: 'liquid_in', label: '清水进' },
      { dx: 0, dy: 1, kind: 'power_in', label: '60W' },
    ],
    shortLabel: '充水机',
  },
  spice_grinder: {
    width: 2,
    height: 3,
    buildRule: 'OnFloor',
    category: 'food',
    isLiquidPassable: true,
    buildCostKg: 400,
    ports: [
      { dx: 0, dy: 2, kind: 'logic_in', label: '信号输入' },
    ],
    roomTags: ['kitchen_station'],
    shortLabel: '香料磨',
  },

  // --- Ranching (Catalog) ---
  incubator: {
    width: 2,
    height: 3,
    buildRule: 'OnFloor',
    category: 'ranching_farm',
    isLiquidPassable: true,
    ports: [
      { dx: 0, dy: 2, kind: 'power_in', label: '240W' },
    ],
    shortLabel: '孵化器',
  },
  aquatic_grooming_station: {
    width: 2,
    height: 3,
    buildRule: 'OnBackWall',
    category: 'ranching_farm',
    isLiquidPassable: true,
    buildCostKg: 400,
    ports: [
      { dx: 0, dy: 2, kind: 'logic_in', label: '信号输入' },
    ],
    roomTags: ['ranch_station'],
    shortLabel: '水梳理',
  },
  aquatic_shearing_station: {
    width: 3,
    height: 3,
    buildRule: 'OnBackWall',
    category: 'ranching_farm',
    isLiquidPassable: true,
    buildCostKg: 400,
    ports: [
      { dx: 1, dy: 2, kind: 'power_in', label: '60W' },
    ],
    roomTags: ['ranch_station'],
    shortLabel: '水修剪',
  },
  aquatic_milking_station: {
    width: 3,
    height: 3,
    buildRule: 'OnBackWall',
    category: 'ranching_farm',
    isLiquidPassable: true,
    buildCostKg: 400,
    ports: [
      { dx: 2, dy: 1, kind: 'liquid_out', label: '咸乳输出' },
      { dx: 1, dy: 2, kind: 'logic_in', label: '启停信号' },
    ],
    roomTags: ['ranch_station'],
    shortLabel: '水挤奶',
  },
  experiment_52b: {
    width: 5,
    height: 5,
    buildRule: 'Anywhere',
    category: 'ranching_farm',
    isLiquidPassable: true,
    ports: [],
    shortLabel: '树液树',
  },

  // --- Living / Hygiene / Science / Radiation ---
  lavatory: {
    width: 2,
    height: 3,
    buildRule: 'OnFloor',
    category: 'living_science',
    isLiquidPassable: true,
    flippable: true,
    buildCostKg: 400,
    ports: [
      { dx: 0, dy: 2, kind: 'liquid_in', label: '清水进' },
      { dx: 1, dy: 1, kind: 'liquid_out', label: '污水出' },
    ],
    roomTags: ['toilet'],
    shortLabel: '马桶',
  },
  sink: {
    width: 2,
    height: 3,
    buildRule: 'OnFloor',
    category: 'living_science',
    isLiquidPassable: true,
    buildCostKg: 400,
    ports: [
      { dx: 0, dy: 2, kind: 'liquid_in', label: '清水进' },
      { dx: 1, dy: 1, kind: 'liquid_out', label: '污水出' },
    ],
    roomTags: ['sink'],
    shortLabel: '洗手池',
  },
  shower: {
    width: 2,
    height: 4,
    buildRule: 'OnFloor',
    category: 'living_science',
    isLiquidPassable: true,
    buildCostKg: 400,
    ports: [
      { dx: 0, dy: 3, kind: 'liquid_in', label: '清水进' },
      { dx: 1, dy: 2, kind: 'liquid_out', label: '污水出' },
    ],
    shortLabel: '淋浴间',
  },
  outhouse: {
    width: 2,
    height: 3,
    buildRule: 'OnFloor',
    category: 'living_science',
    isLiquidPassable: true,
    ports: [],
    roomTags: ['toilet'],
    shortLabel: '旱厕',
  },
  hand_sanitizer: {
    width: 1,
    height: 3,
    buildRule: 'OnFloor',
    category: 'living_science',
    isLiquidPassable: true,
    ports: [],
    roomTags: ['sink'],
    shortLabel: '消毒站',
  },
  ore_scrubber: {
    width: 3,
    height: 3,
    buildRule: 'OnFloor',
    category: 'living_science',
    isLiquidPassable: true,
    buildCostKg: 200,
    ports: [
      { dx: 2, dy: 1, kind: 'gas_in', label: '氯气进' },
    ],
    shortLabel: '矿洗涤',
  },
  apothecary: {
    width: 2,
    height: 3,
    buildRule: 'OnFloor',
    category: 'living_science',
    isLiquidPassable: true,
    ports: [],
    shortLabel: '配药桌',
  },
  mercury_ceiling_light: {
    width: 3,
    height: 1,
    buildRule: 'OnCeiling',
    category: 'living_science',
    isLiquidPassable: true,
    buildCostKg: 200,
    ports: [
      { dx: 1, dy: 0, kind: 'liquid_in', label: '汞进液' },
      { dx: 1, dy: 0, kind: 'power_in', label: '60W' },
    ],
    roomTags: ['light'],
    shortLabel: '汞顶灯',
  },
  research_station: {
    width: 2,
    height: 2,
    buildRule: 'OnFloor',
    category: 'living_science',
    isLiquidPassable: true,
    ports: [
      { dx: 0, dy: 1, kind: 'power_in', label: '60W' },
    ],
    shortLabel: '研究站',
  },
  super_computer: {
    width: 3,
    height: 3,
    buildRule: 'OnFloor',
    category: 'living_science',
    isLiquidPassable: true,
    ports: [
      { dx: 1, dy: 2, kind: 'power_in', label: '120W' },
    ],
    shortLabel: '超算',
  },
  virtual_planetarium: {
    width: 4,
    height: 4,
    buildRule: 'OnFloor',
    category: 'living_science',
    isLiquidPassable: true,
    buildCostKg: 400,
    ports: [
      { dx: 1, dy: 3, kind: 'power_in', label: '120W' },
    ],
    shortLabel: '天象仪',
  },
  materials_study_terminal: {
    width: 5,
    height: 3,
    buildRule: 'OnFloor',
    category: 'living_science',
    isLiquidPassable: true,
    buildCostKg: 400,
    ports: [
      { dx: 2, dy: 2, kind: 'power_in', label: '120W' },
      { dx: 4, dy: 0, kind: 'logic_out', label: '信号输出' },
    ],
    shortLabel: '材料研',
  },
  geotuner: {
    width: 4,
    height: 3,
    buildRule: 'OnFloor',
    category: 'living_science',
    isLiquidPassable: true,
    flippable: true,
    ports: [
      { dx: 1, dy: 2, kind: 'power_in', label: '120W' },
      { dx: 0, dy: 1, kind: 'logic_out', label: '信号输出' },
    ],
    shortLabel: '调谐仪',
  },
  data_miner: {
    width: 3,
    height: 2,
    buildRule: 'OnFloor',
    category: 'living_science',
    isLiquidPassable: true,
    buildCostKg: 400,
    ports: [
      { dx: 1, dy: 1, kind: 'power_in', label: '1000W' },
      { dx: 1, dy: 1, kind: 'logic_in', label: '信号' },
    ],
    shortLabel: '数据矿',
  },
  research_reactor: {
    width: 5,
    height: 6,
    buildRule: 'OnFloor',
    category: 'living_science',
    isLiquidPassable: true,
    buildCostKg: 800,
    ports: [
      { dx: 0, dy: 3, kind: 'liquid_in', label: '冷却水进' },
      { dx: 2, dy: 5, kind: 'logic_in', label: '燃料控制' },
    ],
    shortLabel: '核反应',
  },
  radbolt_generator: {
    width: 1,
    height: 2,
    buildRule: 'NotInTiles',
    category: 'living_science',
    isLiquidPassable: true,
    rotatable: true,
    buildCostKg: 400,
    ports: [
      { dx: 0, dy: 1, kind: 'power_in', label: '480W' },
    ],
    shortLabel: '辐发器',
  },
  radbolt_reflector: {
    width: 1,
    height: 2,
    buildRule: 'NotInTiles',
    category: 'living_science',
    isLiquidPassable: true,
    rotatable: true,
    buildCostKg: 400,
    ports: [
      { dx: 0, dy: 0, kind: 'logic_in', label: '信号' },
    ],
    shortLabel: '辐变向',
  },
  radiation_lamp: {
    width: 1,
    height: 1,
    buildRule: 'OnWall',
    category: 'living_science',
    isLiquidPassable: true,
    flippable: true,
    buildCostKg: 50,
    ports: [
      { dx: 0, dy: 0, kind: 'power_in', label: '60W' },
    ],
    shortLabel: '辐射灯',
  },
  // ── Industrial Revolution MOD (verified against scratch/decomp_ir/*Config.cs) ──
  ir_small_liquid_reservoir: {
    width: 1,
    height: 3,
    buildRule: 'OnFloor',
    category: 'plumbing',
    isLiquidPassable: true,
    ports: [
      { dx: 0, dy: 0, kind: 'liquid_in', label: '进液口' },
      { dx: 0, dy: 2, kind: 'liquid_out', label: '出液口' },
      { dx: 0, dy: 2, kind: 'logic_out', label: '储量信号' },
    ],
    shortLabel: '小液罐',
  },
  ir_small_gas_reservoir: {
    width: 1,
    height: 3,
    buildRule: 'OnFloor',
    category: 'ventilation',
    isLiquidPassable: true,
    ports: [
      { dx: 0, dy: 0, kind: 'gas_in', label: '进气口' },
      { dx: 0, dy: 2, kind: 'gas_out', label: '出气口' },
      { dx: 0, dy: 2, kind: 'logic_out', label: '储量信号' },
    ],
    shortLabel: '小气罐',
  },
  ir_large_liquid_reservoir: {
    width: 3,
    height: 4,
    buildRule: 'OnFloor',
    category: 'plumbing',
    isLiquidPassable: true,
    ports: [
      { dx: 0, dy: 0, kind: 'liquid_in', label: '上进液口' },
      { dx: 2, dy: 3, kind: 'liquid_in', label: '下进液口' },
      { dx: 0, dy: 3, kind: 'liquid_out', label: '下出液口' },
      { dx: 2, dy: 0, kind: 'liquid_out', label: '上出液口' },
      { dx: 1, dy: 3, kind: 'logic_out', label: '储量信号' },
    ],
    shortLabel: '中液罐',
  },
  ir_large_gas_reservoir: {
    width: 3,
    height: 4,
    buildRule: 'OnFloor',
    category: 'ventilation',
    isLiquidPassable: true,
    ports: [
      { dx: 0, dy: 0, kind: 'gas_in', label: '上进气口' },
      { dx: 2, dy: 3, kind: 'gas_in', label: '下进气口' },
      { dx: 0, dy: 3, kind: 'gas_out', label: '下出气口' },
      { dx: 2, dy: 0, kind: 'gas_out', label: '上出气口' },
      { dx: 1, dy: 3, kind: 'logic_out', label: '储量信号' },
    ],
    shortLabel: '中气罐',
  },
  ir_custom_petroleum_generator: {
    width: 1,
    height: 4,
    buildRule: 'OnFloor',
    category: 'power',
    isLiquidPassable: true,
    ports: [
      { dx: 0, dy: 3, kind: 'liquid_in', label: '燃油进液' },
      { dx: 0, dy: 3, kind: 'power_out', label: '发电输出' },
      { dx: 0, dy: 2, kind: 'liquid_out', label: '污染水出液' },
      { dx: 0, dy: 0, kind: 'gas_out', label: '废气出气' },
      { dx: 0, dy: 3, kind: 'logic_in', label: '控制信号' },
    ],
    roomTags: ['power_gen'],
    shortLabel: '小燃油机',
  },
  ir_custom_gas_generator: {
    width: 1,
    height: 4,
    buildRule: 'OnFloor',
    category: 'power',
    isLiquidPassable: true,
    ports: [
      { dx: 0, dy: 3, kind: 'gas_in', label: '燃气进气' },
      { dx: 0, dy: 3, kind: 'power_out', label: '发电输出' },
      { dx: 0, dy: 2, kind: 'liquid_out', label: '污染水出液' },
      { dx: 0, dy: 0, kind: 'gas_out', label: '废气出气' },
      { dx: 0, dy: 3, kind: 'logic_in', label: '控制信号' },
    ],
    roomTags: ['power_gen'],
    shortLabel: '小燃气机',
  },
  ir_coke_generator: {
    width: 2,
    height: 4,
    buildRule: 'OnFloor',
    category: 'power',
    isLiquidPassable: true,
    ports: [
      { dx: 0, dy: 3, kind: 'power_out', label: '发电输出' },
      { dx: 0, dy: 0, kind: 'gas_out', label: '废气出气' },
      { dx: 1, dy: 3, kind: 'logic_in', label: '控制信号' },
    ],
    roomTags: ['power_gen'],
    shortLabel: '精炼碳机',
  },
  ir_steam_engine_generator: {
    width: 1,
    height: 5,
    buildRule: 'OnFloor',
    category: 'power',
    isLiquidPassable: true,
    ports: [
      { dx: 0, dy: 4, kind: 'power_out', label: '发电输出' },
      { dx: 0, dy: 1, kind: 'liquid_out', label: '冷凝水出液' },
      { dx: 0, dy: 4, kind: 'logic_in', label: '控制信号' },
    ],
    roomTags: ['power_gen'],
    shortLabel: '小蒸汽机',
  },
  ir_oil_cracker: {
    width: 4,
    height: 5,
    buildRule: 'OnFloor',
    category: 'refining',
    isLiquidPassable: true,
    ports: [
      { dx: 3, dy: 4, kind: 'liquid_in', label: '原油进液' },
      { dx: 3, dy: 3, kind: 'gas_in', label: '蒸汽进气' },
      { dx: 0, dy: 4, kind: 'liquid_out', label: '沥青/酸水出液' },
      { dx: 0, dy: 3, kind: 'liquid_out', label: '石油出液' },
      { dx: 3, dy: 1, kind: 'liquid_out', label: '石脑油出液' },
      { dx: 0, dy: 1, kind: 'gas_out', label: '天然气出气 (1 kg/s)' },
      { dx: 2, dy: 3, kind: 'power_in', label: '480W 电力' },
      { dx: 2, dy: 4, kind: 'logic_in', label: '控制信号' },
    ],
    roomTags: ['industrial'],
    shortLabel: '原油精炼',
  },
  ir_naphtha_reformer: {
    width: 4,
    height: 7,
    buildRule: 'OnFloor',
    category: 'refining',
    isLiquidPassable: true,
    ports: [
      { dx: 3, dy: 6, kind: 'liquid_in', label: '石脑油进液' },
      { dx: 3, dy: 3, kind: 'gas_in', label: '氢气进气' },
      { dx: 0, dy: 6, kind: 'liquid_out', label: '石油出液' },
      { dx: 0, dy: 3, kind: 'gas_out', label: '天然气出气' },
      { dx: 2, dy: 3, kind: 'power_in', label: '360W 电力' },
      { dx: 2, dy: 6, kind: 'logic_in', label: '控制信号' },
    ],
    roomTags: ['industrial'],
    shortLabel: '石脑重整',
  },
  ir_bioplastic_extruder: {
    width: 4,
    height: 4,
    buildRule: 'OnFloor',
    category: 'refining',
    isLiquidPassable: true,
    ports: [
      { dx: 3, dy: 3, kind: 'liquid_in', label: '原料进液' },
      { dx: 2, dy: 3, kind: 'gas_in', label: '气体输入' },
      { dx: 2, dy: 3, kind: 'liquid_out', label: '副产液输出' },
      { dx: 1, dy: 3, kind: 'power_in', label: '电力输入' },
      { dx: 0, dy: 3, kind: 'logic_in', label: '控制信号' },
    ],
    roomTags: ['industrial'],
    shortLabel: '生物塑料',
  },
  ir_raw_gas_refinery: {
    width: 3,
    height: 4,
    buildRule: 'OnFloor',
    category: 'refining',
    isLiquidPassable: true,
    ports: [
      { dx: 0, dy: 3, kind: 'gas_in', label: '高硫气进气' },
      { dx: 2, dy: 2, kind: 'gas_out', label: '天然气出气' },
      { dx: 1, dy: 3, kind: 'power_in', label: '电力输入' },
      { dx: 1, dy: 2, kind: 'logic_in', label: '控制信号' },
    ],
    roomTags: ['industrial'],
    shortLabel: '酸气脱硫',
  },
  ir_hp_gas_pump: {
    width: 2,
    height: 3,
    buildRule: 'Anywhere',
    category: 'ventilation',
    isLiquidPassable: true,
    ports: [
      { dx: 0, dy: 0, kind: 'gas_out', label: '高压出气' },
      { dx: 0, dy: 1, kind: 'power_in', label: '电力输入' },
      { dx: 1, dy: 2, kind: 'logic_in', label: '控制信号' },
    ],
    shortLabel: '高压气泵',
  },
  ir_hp_liquid_pump: {
    width: 2,
    height: 3,
    buildRule: 'Anywhere',
    category: 'plumbing',
    isLiquidPassable: true,
    ports: [
      { dx: 1, dy: 0, kind: 'liquid_out', label: '高压出液' },
      { dx: 0, dy: 1, kind: 'power_in', label: '电力输入' },
      { dx: 0, dy: 2, kind: 'logic_in', label: '控制信号' },
    ],
    shortLabel: '高压液泵',
  },
  ir_hp_gas_vent: {
    width: 1,
    height: 1,
    buildRule: 'Anywhere',
    category: 'ventilation',
    isLiquidPassable: true,
    ports: [
      { dx: 0, dy: 0, kind: 'gas_in', label: '高压进气' },
      { dx: 0, dy: 0, kind: 'power_in', label: '120W' },
    ],
    shortLabel: '高压气口',
  },
  ir_hp_liquid_vent: {
    width: 1,
    height: 1,
    buildRule: 'Anywhere',
    category: 'plumbing',
    isLiquidPassable: true,
    ports: [
      { dx: 0, dy: 0, kind: 'liquid_in', label: '高压进液' },
      { dx: 0, dy: 0, kind: 'power_in', label: '120W' },
    ],
    shortLabel: '高压液口',
  },
  ir_hp_decompress_valve: {
    width: 2,
    height: 1,
    buildRule: 'Anywhere',
    category: 'ventilation',
    isLiquidPassable: true,
    rotatable: true,
    ports: [
      { dx: 0, dy: 0, kind: 'gas_in', label: '高压进气' },
      { dx: 1, dy: 0, kind: 'gas_out', label: '常压出气' },
    ],
    shortLabel: '减压阀',
  },
  ir_hp_conveyor_loader: {
    width: 3,
    height: 1,
    buildRule: 'Anywhere',
    category: 'shipping',
    isLiquidPassable: true,
    rotatable: true,
    ports: [
      { dx: 1, dy: 0, kind: 'conveyor_out', label: '重轨输出' },
      { dx: 1, dy: 0, kind: 'power_in', label: '960W' },
      { dx: 1, dy: 0, kind: 'logic_in', label: '自动化' },
    ],
    roomTags: ['industrial'],
    shortLabel: '重型装载',
  },
  ir_filtered_gas_pump: {
    width: 1,
    height: 1,
    buildRule: 'Anywhere',
    category: 'ventilation',
    isLiquidPassable: true,
    ports: [
      { dx: 0, dy: 0, kind: 'gas_out', label: '单气出气' },
      { dx: 0, dy: 0, kind: 'power_in', label: '电力输入' },
    ],
    shortLabel: '滤气泵',
  },
  ir_drillbit_forge: {
    width: 7,
    height: 4,
    buildRule: 'OnFloor',
    category: 'refining',
    isLiquidPassable: true,
    ports: [
      { dx: 1, dy: 2, kind: 'liquid_in', label: '冷却液进' },
      { dx: 3, dy: 3, kind: 'power_in', label: '1000W' },
    ],
    roomTags: ['industrial'],
    shortLabel: '数控站',
  },
  ir_ball_crusher_mill: {
    width: 5,
    height: 3,
    buildRule: 'OnFloor',
    category: 'refining',
    isLiquidPassable: true,
    ports: [{ dx: 0, dy: 2, kind: 'power_in', label: '800W' }],
    roomTags: ['industrial'],
    shortLabel: '球磨机',
  },
  ir_crude_oil_refinery_staged: {
    width: 6,
    height: 5,
    buildRule: 'OnFloor',
    category: 'refining',
    isLiquidPassable: true,
    ports: [
      // Verified against Chemical_CrudeOilRefineryStagedConfig.cs (x0=-2, h=5)
      { dx: 5, dy: 4, kind: 'liquid_in', label: '原油进液 (9.5 kg/s · 一级蒸馏)' },
      { dx: 5, dy: 3, kind: 'gas_in', label: '蒸汽进气 (0.5 kg/s · 一级蒸馏)' },
      { dx: 5, dy: 2, kind: 'gas_in', label: '氢气进气 (210 g/s · 二级重整)' },
      { dx: 5, dy: 1, kind: 'gas_out', label: '天然气出气 (1.25 kg/s)' },
      { dx: 0, dy: 4, kind: 'liquid_out', label: '石油出液 (6.125 kg/s)' },
      { dx: 0, dy: 3, kind: 'liquid_out', label: '石脑油出液 (旁路/二级)' },
      { dx: 0, dy: 2, kind: 'liquid_in', label: '石脑油进液 (二级重整)' },
      { dx: 0, dy: 1, kind: 'liquid_out', label: '酸水出液 (1 kg/s)' },
      { dx: 3, dy: 4, kind: 'power_in', label: '960W 电力' },
    ],
    roomTags: ['industrial'],
    shortLabel: '多级原油',
  },
  ir_raw_gas_refinery_staged: {
    width: 8,
    height: 5,
    buildRule: 'OnFloor',
    category: 'refining',
    isLiquidPassable: true,
    ports: [
      // Verified against Chemical_RawGasRefineryStagedConfig.cs (x0=-3, h=5)
      { dx: 5, dy: 1, kind: 'gas_in', label: '原料天然气进气 (1 kg/s · 一级)' },
      { dx: 1, dy: 4, kind: 'gas_in', label: '蒸汽进气 (0.5 kg/s · 一级)' },
      { dx: 6, dy: 2, kind: 'gas_in', label: '氢气进气 (0.1 kg/s · 二级)' },
      { dx: 6, dy: 3, kind: 'gas_in', label: '丙烷进气 (二级)' },
      { dx: 6, dy: 1, kind: 'gas_in', label: '高硫天然气进气 (外部补气/三级脱硫)' },
      { dx: 7, dy: 4, kind: 'liquid_in', label: '硝酸进液 (0.15 kg/s · 三级脱硫)' },
      { dx: 6, dy: 4, kind: 'gas_out', label: '丙烷出气 (一级)' },
      { dx: 1, dy: 1, kind: 'gas_out', label: '天然气出气 (1 kg/s)' },
      { dx: 1, dy: 2, kind: 'gas_out', label: '高硫天然气出气 (三级未供硝酸时旁路输出)' },
      { dx: 1, dy: 3, kind: 'gas_out', label: '氨气出气 (0.15 kg/s · 三级)' },
      { dx: 0, dy: 4, kind: 'liquid_out', label: '水出液 (0.35 kg/s · 三级)' },
      { dx: 4, dy: 4, kind: 'power_in', label: '640W 电力' },
    ],
    roomTags: ['industrial'],
    shortLabel: '多级气炼',
  },
  ir_raw_gas_refinery_raw: {
    width: 4,
    height: 5,
    buildRule: 'OnFloor',
    category: 'refining',
    isLiquidPassable: true,
    ports: [
      // Verified against Chemical_RawGasRefineryConfig.cs (x0=-1, h=5)
      { dx: 3, dy: 4, kind: 'gas_in', label: '原料天然气进气 (1 kg/s)' },
      { dx: 3, dy: 3, kind: 'gas_in', label: '蒸汽进气 (0.5 kg/s)' },
      { dx: 0, dy: 1, kind: 'gas_out', label: '天然气出气 (750 g/s)' },
      { dx: 3, dy: 1, kind: 'gas_out', label: '丙烷出气 (525 g/s)' },
      { dx: 0, dy: 3, kind: 'liquid_out', label: '酸水出液 (225 g/s)' },
      { dx: 2, dy: 4, kind: 'power_in', label: '420W 电力' },
    ],
    roomTags: ['industrial'],
    shortLabel: '原料气炼',
  },
  ir_propane_reformer: {
    width: 4,
    height: 7,
    buildRule: 'OnFloor',
    category: 'refining',
    isLiquidPassable: true,
    ports: [
      // Verified against Chemical_PropaneReformerConfig.cs (x0=-1, h=7, yOff=-2)
      { dx: 3, dy: 6, kind: 'gas_in', label: '丙烷进气 (525 g/s)' },
      { dx: 3, dy: 5, kind: 'gas_in', label: '蒸汽进气 (200 g/s)' },
      { dx: 0, dy: 3, kind: 'gas_out', label: '氢气出气 (435 g/s)' },
      { dx: 3, dy: 3, kind: 'gas_out', label: '二氧化碳出气 (72.5 g/s)' },
      { dx: 0, dy: 6, kind: 'liquid_out', label: '污染水出液 (217.5 g/s)' },
      { dx: 2, dy: 3, kind: 'power_in', label: '320W 电力' },
    ],
    roomTags: ['industrial'],
    shortLabel: '丙烷重整',
  },
  ir_sour_water_stripper: {
    width: 6,
    height: 4,
    buildRule: 'OnFloor',
    category: 'refining',
    isLiquidPassable: true,
    ports: [
      // Verified against Chemical_SourWaterStripperConfig.cs (x0=-2, h=4)
      { dx: 5, dy: 1, kind: 'liquid_in', label: '酸水进液 (5 kg/s)' },
      { dx: 5, dy: 3, kind: 'gas_in', label: '蒸汽进气 (250 g/s)' },
      { dx: 0, dy: 3, kind: 'liquid_out', label: '清水出液 (4.25 kg/s)' },
      { dx: 0, dy: 1, kind: 'gas_out', label: '高硫天然气出气 (750 g/s)' },
      { dx: 0, dy: 2, kind: 'gas_out', label: '氨气出气 (500 g/s)' },
      { dx: 3, dy: 3, kind: 'power_in', label: '360W 电力' },
    ],
    roomTags: ['industrial'],
    shortLabel: '酸水脱硫',
  },
  ir_chemical_mixer: {
    width: 6,
    height: 4,
    buildRule: 'OnFloor',
    category: 'refining',
    isLiquidPassable: true,
    ports: [
      // Verified against Chemical_MixingUnitConfig.cs (x0=-2, h=4)
      { dx: 0, dy: 2, kind: 'liquid_in', label: '水/液进' },
      { dx: 5, dy: 1, kind: 'liquid_in', label: '石油进液' },
      { dx: 5, dy: 2, kind: 'gas_in', label: '氮气进气' },
      { dx: 5, dy: 3, kind: 'gas_in', label: '氨气进气' },
      { dx: 0, dy: 3, kind: 'gas_in', label: '丙烷进气' },
      { dx: 3, dy: 3, kind: 'liquid_out', label: '液体输出' },
      { dx: 3, dy: 3, kind: 'gas_out', label: '气体输出' },
      { dx: 3, dy: 3, kind: 'power_in', label: '电力输入' },
    ],
    roomTags: ['industrial'],
    shortLabel: '化学混合',
  },
  ir_chemical_desalinator: {
    width: 7,
    height: 3,
    buildRule: 'OnFloor',
    category: 'refining',
    isLiquidPassable: true,
    ports: [
      // Verified against Chemical_ThermalDesalinatorConfig.cs (x0=-3, h=3)
      { dx: 6, dy: 1, kind: 'liquid_in', label: '盐水/浓盐水进液' },
      { dx: 6, dy: 2, kind: 'liquid_in', label: '氨水进液' },
      { dx: 6, dy: 0, kind: 'gas_in', label: '蒸汽进气' },
      { dx: 0, dy: 2, kind: 'liquid_out', label: '清水出液' },
      { dx: 0, dy: 1, kind: 'liquid_out', label: '水出液' },
      { dx: 0, dy: 0, kind: 'gas_out', label: '氨气出气' },
      { dx: 4, dy: 2, kind: 'power_in', label: '电力输入' },
    ],
    roomTags: ['industrial'],
    shortLabel: '热脱盐器',
  },
  ir_biodiesel_refinery: {
    width: 7,
    height: 5,
    buildRule: 'OnFloor',
    category: 'refining',
    isLiquidPassable: true,
    ports: [
      // Verified against Biochemistry_BiodieselRefineryConfig.cs (x0=-3, h=5)
      { dx: 0, dy: 3, kind: 'liquid_in', label: '植物油进液' },
      { dx: 0, dy: 1, kind: 'liquid_in', label: '乙醇进液' },
      { dx: 6, dy: 1, kind: 'liquid_out', label: '生物柴油出液' },
      { dx: 6, dy: 3, kind: 'liquid_out', label: '污染水出液' },
      { dx: 3, dy: 4, kind: 'power_in', label: '电力输入' },
    ],
    roomTags: ['industrial'],
    shortLabel: '生物柴油',
  },
  ir_syngas_reformer: {
    width: 2,
    height: 4,
    buildRule: 'OnFloor',
    category: 'refining',
    isLiquidPassable: true,
    ports: [
      { dx: 1, dy: 3, kind: 'gas_out', label: '合成气出气' },
      { dx: 0, dy: 3, kind: 'liquid_out', label: '液体输出' },
      { dx: 0, dy: 3, kind: 'power_in', label: '电力输入' },
    ],
    roomTags: ['industrial'],
    shortLabel: '合成气炼',
  },
  ir_sulfuric_acid: {
    width: 1,
    height: 4,
    buildRule: 'OnFloor',
    category: 'refining',
    isLiquidPassable: true,
    ports: [
      { dx: 0, dy: 0, kind: 'gas_in', label: '二氧化硫进气' },
      { dx: 0, dy: 1, kind: 'gas_in', label: '氧气进气' },
      { dx: 0, dy: 3, kind: 'liquid_out', label: '硫酸出液' },
      { dx: 0, dy: 3, kind: 'power_in', label: '电力输入' },
    ],
    roomTags: ['industrial'],
    shortLabel: '硫酸合成',
  },
  ir_nitric_acid: {
    width: 1,
    height: 4,
    buildRule: 'OnFloor',
    category: 'refining',
    isLiquidPassable: true,
    ports: [
      { dx: 0, dy: 0, kind: 'liquid_in', label: '硫酸进液' },
      { dx: 0, dy: 0, kind: 'gas_in', label: '氨气进气' },
      { dx: 0, dy: 1, kind: 'gas_in', label: '氧气进气' },
      { dx: 0, dy: 3, kind: 'liquid_out', label: '硝酸出液' },
      { dx: 0, dy: 3, kind: 'gas_out', label: '蒸汽出气' },
      { dx: 0, dy: 3, kind: 'power_in', label: '电力输入' },
    ],
    roomTags: ['industrial'],
    shortLabel: '硝酸合成',
  },
  ir_air_separator_o2: {
    width: 3,
    height: 3,
    buildRule: 'OnFloor',
    category: 'refining',
    isLiquidPassable: true,
    ports: [
      { dx: 1, dy: 0, kind: 'gas_in', label: '氨气进气' },
      { dx: 0, dy: 0, kind: 'gas_out', label: '氢气出气' },
      { dx: 2, dy: 0, kind: 'gas_out', label: '氮气出气' },
      { dx: 1, dy: 2, kind: 'power_in', label: '电力输入' },
    ],
    roomTags: ['industrial'],
    shortLabel: '氨气裂解',
  },
  ir_ammonia_compressor: {
    width: 3,
    height: 3,
    buildRule: 'OnFloor',
    category: 'refining',
    isLiquidPassable: true,
    ports: [
      { dx: 2, dy: 2, kind: 'gas_in', label: '氨气进气' },
      { dx: 0, dy: 2, kind: 'liquid_out', label: '液氨出液' },
      { dx: 2, dy: 2, kind: 'power_in', label: '电力输入' },
    ],
    roomTags: ['industrial'],
    shortLabel: '氨压缩机',
  },
  ir_co2_compressor: {
    width: 3,
    height: 3,
    buildRule: 'OnFloor',
    category: 'refining',
    isLiquidPassable: true,
    ports: [
      { dx: 2, dy: 2, kind: 'gas_in', label: 'CO₂进气' },
      { dx: 0, dy: 2, kind: 'liquid_out', label: '液态CO₂出液' },
      { dx: 2, dy: 2, kind: 'power_in', label: '电力输入' },
    ],
    roomTags: ['industrial'],
    shortLabel: 'CO₂压缩',
  },
  ir_chlorine_compressor: {
    width: 3,
    height: 3,
    buildRule: 'OnFloor',
    category: 'refining',
    isLiquidPassable: true,
    ports: [
      { dx: 2, dy: 2, kind: 'gas_in', label: '氯气进气' },
      { dx: 0, dy: 2, kind: 'liquid_out', label: '液氯出液' },
      { dx: 2, dy: 2, kind: 'power_in', label: '电力输入' },
    ],
    roomTags: ['industrial'],
    shortLabel: '氯压缩机',
  },
  ir_abwr_reactor: {
    width: 7,
    height: 11,
    buildRule: 'OnFloor',
    category: 'living_science',
    isLiquidPassable: true,
    ports: [
      { dx: 0, dy: 8, kind: 'liquid_in', label: '冷却水进' },
      { dx: 3, dy: 10, kind: 'logic_in', label: '控制信号' },
    ],
    shortLabel: 'ABWR堆',
  },
};

function mapCatalogCategoryToBlueprintCategory(cat: BuildingRecipe['category']): BlueprintCategory {
  switch (cat) {
    case 'oxygen':
      return 'oxygen';
    case 'power':
      return 'power';
    case 'refining':
      return 'refining';
    case 'thermal_phase':
      return 'thermal';
    case 'food':
      return 'food';
    case 'ranching_farm':
      return 'ranching_farm';
    case 'science_rad':
    case 'bionic':
      return 'living_science';
    case 'aquatic_prehistoric':
      return 'refining';
    case 'logistics':
      return 'shipping';
    case 'utility':
    default:
      return 'living_science';
  }
}

const CATEGORY_SCHEMATIC_COLOR: Record<BlueprintCategory, string> = {
  structure: '#64748B',
  geysers: '#F59E0B',
  liquid_brush: '#0284C7',
  oxygen: '#06B6D4',
  power: '#EAB308',
  plumbing: '#0284C7',
  ventilation: '#10B981',
  refining: '#EA580C',
  thermal: '#EF4444',
  ranching_farm: '#65A30D',
  food: '#EC4899',
  automation: '#22C55E',
  shipping: '#64748B',
  living_science: '#8B5CF6',
  medical: '#14B8A6',
  decor: '#F472B6',
  rocketry: '#3B82F6',
  rocket_modules: '#2563EB',
};

/**
 * Infer real-like footprint & ports for MOD / Industrial Revolution / future catalog buildings
 * not explicitly listed in CATALOG_GEOMETRY_SPECS, so 100% of active catalog buildings work seamlessly.
 */
function inferGeometryForCatalogBuilding(
  recipes: BuildingRecipe[],
  matStateMap: Record<string, string>,
  matNameMap: Record<string, string>,
): CatalogGeometryOverride {
  const b = recipes[0];
  // Parse explicit "W×H" hint from building note if present (e.g. "[燃煤蒸汽炉 3×4 · 0W]")
  let width = 3;
  let height = 3;
  const dimMatch = b.note?.match(/(\d+)\s*[×xX]\s*(\d+)/);
  if (dimMatch) {
    width = Math.max(1, Math.min(16, Number(dimMatch[1])));
    height = Math.max(1, Math.min(16, Number(dimMatch[2])));
  } else if (b.logisticsSpec?.role === 'pump' || b.logisticsSpec?.role === 'shutoff') {
    width = 2;
    height = 2;
  } else if (b.logisticsSpec?.role === 'filter') {
    width = 3;
    height = 1;
  } else if (b.logisticsSpec?.role === 'storage') {
    width = 3;
    height = 3;
  } else if (Math.abs(b.powerW) >= 900) {
    width = 4;
    height = 3;
  } else if (b.powerW === 0 && b.inputs.length <= 1) {
    width = 2;
    height = 2;
  }

  const collectMatNames = (
    dir: 'inputs' | 'outputs',
    state: 'liquid' | 'gas',
  ): string[] => {
    const seen = new Set<string>();
    const names: string[] = [];
    for (const r of recipes) {
      for (const io of r[dir]) {
        if (matStateMap[io.materialId] !== state) continue;
        const nm = matNameMap[io.materialId] || io.materialId;
        if (!seen.has(nm)) {
          seen.add(nm);
          names.push(nm);
        }
      }
    }
    return names;
  };
  const fmtPortLabel = (prefix: string, names: string[]): string => {
    if (names.length === 0) return prefix;
    const shown = names.slice(0, 4).join(' / ');
    return names.length > 4 ? `${prefix}：${shown} 等` : `${prefix}：${shown}`;
  };

  const ports: BlueprintPortDef[] = [];
  const gasInNames = collectMatNames('inputs', 'gas');
  const gasOutNames = collectMatNames('outputs', 'gas');
  const liqInNames = collectMatNames('inputs', 'liquid');
  const liqOutNames = collectMatNames('outputs', 'liquid');

  const bottomY = height - 1;
  const role = b.logisticsSpec?.role;
  const med = b.logisticsSpec?.medium;
  if (liqInNames.length > 0 || (med === 'liquid' && (role === 'storage' || role === 'filter' || role === 'shutoff'))) {
    ports.push({
      dx: 0,
      dy: role === 'storage' ? 0 : bottomY,
      kind: 'liquid_in',
      label: fmtPortLabel('进液', liqInNames),
    });
  }
  if (liqOutNames.length > 0 || (med === 'liquid' && (role === 'storage' || role === 'pump' || role === 'filter'))) {
    ports.push({
      dx: width - 1,
      dy: bottomY,
      kind: 'liquid_out',
      label: fmtPortLabel('出液', liqOutNames),
    });
  }
  if (gasInNames.length > 0 || (med === 'gas' && (role === 'storage' || role === 'filter' || role === 'shutoff'))) {
    ports.push({
      dx: 0,
      dy: role === 'storage' ? 0 : Math.max(0, bottomY - 1),
      kind: 'gas_in',
      label: fmtPortLabel('进气', gasInNames),
    });
  }
  if (gasOutNames.length > 0 || (med === 'gas' && (role === 'storage' || role === 'pump' || role === 'filter'))) {
    ports.push({
      dx: width - 1,
      dy: role === 'storage' ? bottomY : Math.max(0, bottomY - 1),
      kind: 'gas_out',
      label: fmtPortLabel('出气', gasOutNames),
    });
  }
  if (med === 'solid' && (role === 'filter' || role === 'loader')) {
    ports.push({ dx: 0, dy: bottomY, kind: 'conveyor_in', label: '轨道输入' });
    ports.push({ dx: width - 1, dy: bottomY, kind: 'conveyor_out', label: '轨道输出' });
  }

  if (b.powerW > 0) {
    ports.push({ dx: Math.floor(width / 2), dy: bottomY, kind: 'power_in', label: `${b.powerW}W 电力` });
  } else if (b.powerW < 0) {
    ports.push({ dx: Math.floor(width / 2), dy: bottomY, kind: 'power_out', label: `${Math.abs(b.powerW)}W 发电` });
  }
  ports.push({ dx: Math.max(0, width - 1), dy: Math.max(0, bottomY - 1), kind: 'logic_in', label: '控制信号' });

  let category = mapCatalogCategoryToBlueprintCategory(b.category);
  if (b.logisticsSpec?.medium === 'liquid') category = 'plumbing';
  else if (b.logisticsSpec?.medium === 'gas') category = 'ventilation';
  else if (b.logisticsSpec?.medium === 'solid') category = 'shipping';
  else if (b.logisticsSpec?.medium === 'thermal') category = 'thermal';

  return {
    width,
    height,
    buildRule: b.logisticsSpec?.role === 'pump' || b.logisticsSpec?.role === 'filter' ? 'Anywhere' : 'OnFloor',
    category,
    isLiquidPassable: true,
    ports,
    roomTags: b.powerW < 0 ? ['power_gen'] : b.category === 'refining' ? ['industrial'] : undefined,
  };
}

function makeShortLabel(name: string): string {
  const cleaned = name.replace(/[（(].*?[）)]/g, '').replace(/\s+/g, '');
  return cleaned.length <= 4 ? cleaned : cleaned.slice(0, 4);
}

const BLUEPRINT_CATALOG_CACHE = new Map<string, BlueprintBuildingDef[]>();
const BLUEPRINT_DEF_MAP_CACHE = new Map<string, Record<string, BlueprintBuildingDef>>();

subscribeContentPacks(() => {
  BLUEPRINT_CATALOG_CACHE.clear();
  BLUEPRINT_DEF_MAP_CACHE.clear();
});

/**
 * Returns the complete Blueprint building catalog for currently enabled DLCs:
 * - All structural tiles, doors, ladders, backwalls, bridges, valves, automation, ranching & colony items
 * - ALL physical machines from active shared/catalog.json (122 official + Industrial Rev MOD when enabled)
 */
interface GeyserGeometryMeta {
  width: number;
  height: number;
  gamePrefabId: string;
  eruptionOffset?: { dx: number; dy: number };
  eruptionMaxPressureKg?: number;
  emitRange?: number;
  secondarySpoutOffsets?: BlueprintBuildingDef['secondarySpoutOffsets'];
  neutroniumBaseWidth?: number;
  schematicColor: string;
}

/**
 * Exact geyser/volcano/vent geometry & emitter offsets verified against:
 * - scratch/decomp_latest/GeyserGenericConfig.cs (outputOffset=(0,1), emitRange=2)
 * - scratch/decomp_latest/EntityTemplates.cs (GenerateOffsets: originDx = w-1-floor(w/2), originDy = h-1)
 * - scratch/decomp_latest/UnderwaterVentConfig.cs (4x4, Bubble=(1,2.5), Solid=(1,1.5))
 * - scratch/decomp_latest/SmallReefGeyserConfig.cs (3x2, sampleCellOffset=(0,1))
 * - scratch/decomp_ir (ModGeysers.cs)
 */
const GEYSER_GEOMETRY_BY_ID: Record<string, GeyserGeometryMeta> = {
  // === Gas Vents (2x4, spout at Web (0,2), maxPressure 5 kg) ===
  cool_steam_vent: { width: 2, height: 4, gamePrefabId: 'GeyserGeneric_steam', eruptionOffset: { dx: 0, dy: 2 }, eruptionMaxPressureKg: 5, emitRange: 2, schematicColor: '#38BDF8' },
  steam_vent: { width: 2, height: 4, gamePrefabId: 'GeyserGeneric_hot_steam', eruptionOffset: { dx: 0, dy: 2 }, eruptionMaxPressureKg: 5, emitRange: 2, schematicColor: '#F97316' },
  natural_gas_geyser: { width: 2, height: 4, gamePrefabId: 'GeyserGeneric_methane', eruptionOffset: { dx: 0, dy: 2 }, eruptionMaxPressureKg: 5, emitRange: 2, schematicColor: '#F59E0B' },
  hydrogen_vent: { width: 2, height: 4, gamePrefabId: 'GeyserGeneric_hot_hydrogen', eruptionOffset: { dx: 0, dy: 2 }, eruptionMaxPressureKg: 5, emitRange: 2, schematicColor: '#EC4899' },
  chlorine_gas_vent: { width: 2, height: 4, gamePrefabId: 'GeyserGeneric_chlorine_gas', eruptionOffset: { dx: 0, dy: 2 }, eruptionMaxPressureKg: 5, emitRange: 2, schematicColor: '#84CC16' },
  cool_chlorine_gas_vent: { width: 2, height: 4, gamePrefabId: 'GeyserGeneric_chlorine_gas_cool', eruptionOffset: { dx: 0, dy: 2 }, eruptionMaxPressureKg: 5, emitRange: 2, schematicColor: '#65A30D' },
  co2_vent: { width: 2, height: 4, gamePrefabId: 'GeyserGeneric_hot_co2', eruptionOffset: { dx: 0, dy: 2 }, eruptionMaxPressureKg: 5, emitRange: 2, schematicColor: '#64748B' },
  hot_po2_vent: { width: 2, height: 4, gamePrefabId: 'GeyserGeneric_hot_po2', eruptionOffset: { dx: 0, dy: 2 }, eruptionMaxPressureKg: 5, emitRange: 2, schematicColor: '#D97706' },
  infectious_po2_vent: { width: 2, height: 4, gamePrefabId: 'GeyserGeneric_slimy_po2', eruptionOffset: { dx: 0, dy: 2 }, eruptionMaxPressureKg: 5, emitRange: 2, schematicColor: '#A3E635' },
  // === Liquid Geysers (4x2, spout at Web (1,0), maxPressure 500 kg / CO2 & oil 50 kg) ===
  water_geyser: { width: 4, height: 2, gamePrefabId: 'GeyserGeneric_hot_water', eruptionOffset: { dx: 1, dy: 0 }, eruptionMaxPressureKg: 500, emitRange: 2, schematicColor: '#0EA5E9' },
  cool_slush_geyser: { width: 4, height: 2, gamePrefabId: 'GeyserGeneric_slush_water', eruptionOffset: { dx: 1, dy: 0 }, eruptionMaxPressureKg: 500, emitRange: 2, schematicColor: '#22D3EE' },
  cool_salt_slush_geyser: { width: 4, height: 2, gamePrefabId: 'GeyserGeneric_slush_salt_water', eruptionOffset: { dx: 1, dy: 0 }, eruptionMaxPressureKg: 500, emitRange: 2, schematicColor: '#67E8F9' },
  polluted_water_vent: { width: 4, height: 2, gamePrefabId: 'GeyserGeneric_filthy_water', eruptionOffset: { dx: 1, dy: 0 }, eruptionMaxPressureKg: 500, emitRange: 2, schematicColor: '#84CC16' },
  salt_water_geyser: { width: 4, height: 2, gamePrefabId: 'GeyserGeneric_salt_water', eruptionOffset: { dx: 1, dy: 0 }, eruptionMaxPressureKg: 500, emitRange: 2, schematicColor: '#38BDF8' },
  co2_geyser: { width: 4, height: 2, gamePrefabId: 'GeyserGeneric_liquid_co2', eruptionOffset: { dx: 1, dy: 0 }, eruptionMaxPressureKg: 50, emitRange: 2, schematicColor: '#94A3B8' },
  leaky_oil_fissure: { width: 4, height: 2, gamePrefabId: 'GeyserGeneric_oil_drip', eruptionOffset: { dx: 1, dy: 0 }, eruptionMaxPressureKg: 50, emitRange: 2, schematicColor: '#475569' },
  sulfur_geyser: { width: 4, height: 2, gamePrefabId: 'GeyserGeneric_liquid_sulfur', eruptionOffset: { dx: 1, dy: 0 }, eruptionMaxPressureKg: 500, emitRange: 2, schematicColor: '#EAB308' },
  polluted_brine_vent: { width: 4, height: 2, gamePrefabId: 'GeyserGeneric_murky_brine', eruptionOffset: { dx: 1, dy: 0 }, eruptionMaxPressureKg: 500, emitRange: 2, schematicColor: '#0D9488' },
  // === Magma & Metal Volcanoes (3x3, spout at Web (1,1), maxPressure 150 kg) ===
  minor_volcano: { width: 3, height: 3, gamePrefabId: 'GeyserGeneric_small_volcano', eruptionOffset: { dx: 1, dy: 1 }, eruptionMaxPressureKg: 150, emitRange: 2, schematicColor: '#DC2626' },
  major_volcano: { width: 3, height: 3, gamePrefabId: 'GeyserGeneric_big_volcano', eruptionOffset: { dx: 1, dy: 1 }, eruptionMaxPressureKg: 150, emitRange: 2, schematicColor: '#B91C1C' },
  copper_volcano: { width: 3, height: 3, gamePrefabId: 'GeyserGeneric_molten_copper', eruptionOffset: { dx: 1, dy: 1 }, eruptionMaxPressureKg: 150, emitRange: 2, schematicColor: '#EA580C' },
  iron_volcano: { width: 3, height: 3, gamePrefabId: 'GeyserGeneric_molten_iron', eruptionOffset: { dx: 1, dy: 1 }, eruptionMaxPressureKg: 150, emitRange: 2, schematicColor: '#F97316' },
  gold_volcano: { width: 3, height: 3, gamePrefabId: 'GeyserGeneric_molten_gold', eruptionOffset: { dx: 1, dy: 1 }, eruptionMaxPressureKg: 150, emitRange: 2, schematicColor: '#FACC15' },
  aluminum_volcano: { width: 3, height: 3, gamePrefabId: 'GeyserGeneric_molten_aluminum', eruptionOffset: { dx: 1, dy: 1 }, eruptionMaxPressureKg: 150, emitRange: 2, schematicColor: '#CBD5E1' },
  cobalt_volcano: { width: 3, height: 3, gamePrefabId: 'GeyserGeneric_molten_cobalt', eruptionOffset: { dx: 1, dy: 1 }, eruptionMaxPressureKg: 150, emitRange: 2, schematicColor: '#3B82F6' },
  tungsten_volcano: { width: 3, height: 3, gamePrefabId: 'GeyserGeneric_molten_tungsten', eruptionOffset: { dx: 1, dy: 1 }, eruptionMaxPressureKg: 150, emitRange: 2, schematicColor: '#64748B' },
  niobium_volcano: { width: 3, height: 3, gamePrefabId: 'GeyserGeneric_molten_niobium', eruptionOffset: { dx: 1, dy: 1 }, eruptionMaxPressureKg: 150, emitRange: 2, schematicColor: '#8B5CF6' },
  nickel_volcano: { width: 3, height: 3, gamePrefabId: 'GeyserGeneric_molten_nickel', eruptionOffset: { dx: 1, dy: 1 }, eruptionMaxPressureKg: 150, emitRange: 2, schematicColor: '#14B8A6' },
  // === Aquatic DLC Special POIs ===
  thermal_gas_fissure: {
    width: 4,
    height: 4,
    gamePrefabId: 'UnderwaterVent',
    eruptionOffset: { dx: 2, dy: 1 },
    secondarySpoutOffsets: [
      { dx: 2, dy: 2, kind: 'solid_drop', label: '硫掉落' },
      { dx: 1, dy: 3, kind: 'attach_point', label: '钻机附着' },
    ],
    neutroniumBaseWidth: 4,
    schematicColor: '#0EA5E9',
  },
  tidal_spring: {
    width: 3,
    height: 2,
    gamePrefabId: 'SmallReefGeyser',
    eruptionOffset: { dx: 1, dy: 0 },
    secondarySpoutOffsets: [{ dx: 1, dy: 1, kind: 'attach_point', label: '涡轮附着' }],
    neutroniumBaseWidth: 3,
    schematicColor: '#06B6D4',
  },
  // === Industrial Revolution Mod Geysers (verified against ModGeysers.cs) ===
  ir_liquid_ammonia_geyser: { width: 4, height: 2, gamePrefabId: 'GeyserGeneric_AmmoniaGeyser', eruptionOffset: { dx: 1, dy: 0 }, eruptionMaxPressureKg: 50, emitRange: 2, schematicColor: '#0284C7' },
  ir_nitrogen_vent: { width: 2, height: 4, gamePrefabId: 'GeyserGeneric_NitrogenVent', eruptionOffset: { dx: 0, dy: 2 }, eruptionMaxPressureKg: 100, emitRange: 2, schematicColor: '#60A5FA' },
  ir_molten_salt_geyser: { width: 4, height: 2, gamePrefabId: 'GeyserGeneric_MoltenSaltGeyser', eruptionOffset: { dx: 1, dy: 0 }, eruptionMaxPressureKg: 500, emitRange: 2, schematicColor: '#FB923C' },
  ir_sulfuric_acid_geyser: { width: 4, height: 2, gamePrefabId: 'GeyserGeneric_SourWaterGeyser', eruptionOffset: { dx: 1, dy: 0 }, eruptionMaxPressureKg: 500, emitRange: 2, schematicColor: '#B45309' },
  ir_toxic_slurry_geyser: { width: 4, height: 2, gamePrefabId: 'GeyserGeneric_AmmoniumWaterGeyser', eruptionOffset: { dx: 1, dy: 0 }, eruptionMaxPressureKg: 500, emitRange: 2, schematicColor: '#9333EA' },
  ir_phosphorus_geyser: { width: 4, height: 2, gamePrefabId: 'GeyserGeneric_PhosphorusGeyser', eruptionOffset: { dx: 1, dy: 0 }, eruptionMaxPressureKg: 500, emitRange: 2, schematicColor: '#A21CAF' },
  ir_hot_mercury_gas_vent: { width: 2, height: 4, gamePrefabId: 'GeyserGeneric_HotMercuryGasVent', eruptionOffset: { dx: 0, dy: 2 }, eruptionMaxPressureKg: 5, emitRange: 2, schematicColor: '#94A3B8' },
  ir_raw_gas_vent: { width: 2, height: 4, gamePrefabId: 'GeyserGeneric_RawGasVent', eruptionOffset: { dx: 0, dy: 2 }, eruptionMaxPressureKg: 10, emitRange: 2, schematicColor: '#EA580C' },
};

const OIL_WELL_DEPOSIT_DEF: BlueprintBuildingDef = {
  id: 'oil_well_deposit',
  name: '储油石（油井底座）',
  enName: 'Oil Reservoir',
  category: 'geysers',
  dlc: 'base',
  width: 4,
  height: 2,
  buildRule: 'OnFloor',
  objectLayer: 'building',
  isLiquidPassable: true,
  ports: [],
  buildCostKg: 0,
  materialCategory: 'none',
  defaultMaterialId: '',
  gamePrefabId: 'OilWell',
  iconKey: 'buildings/oil_well',
  schematicColor: '#334155',
  shortLabel: '储油石',
  secondarySpoutOffsets: [{ dx: 1, dy: 1, kind: 'attach_point', label: '油井附着' }],
  neutroniumBaseWidth: 4,
  note: '4×2 天然储油石（OilWell），附着点位于 (1,1)，可在其上建造 4×4 油井 (OilWellCap)。',
};

function buildGeyserBlueprintDef(spec: GeyserSpec): BlueprintBuildingDef {
  const geo: GeyserGeometryMeta = GEYSER_GEOMETRY_BY_ID[spec.id] ?? {
    width: spec.category === 'gas' ? 2 : spec.category === 'metal_volcano' ? 3 : 4,
    height: spec.category === 'gas' ? 4 : spec.category === 'metal_volcano' ? 3 : 2,
    gamePrefabId: `GeyserGeneric_${spec.id}`,
    eruptionOffset:
      spec.category === 'gas'
        ? { dx: 0, dy: 2 }
        : spec.category === 'metal_volcano'
          ? { dx: 1, dy: 1 }
          : { dx: 1, dy: 0 },
    eruptionMaxPressureKg: spec.category === 'gas' ? 5 : spec.category === 'metal_volcano' ? 150 : 500,
    emitRange: 2,
    neutroniumBaseWidth: 4,
    schematicColor: '#0EA5E9',
  };
  const spoutText = geo.eruptionOffset
    ? `喷口 (${geo.eruptionOffset.dx},${geo.eruptionOffset.dy})${
        geo.eruptionMaxPressureKg ? ` · 超压上限 ${geo.eruptionMaxPressureKg} kg` : ''
      }`
    : '';
  return {
    id: `geyser_${spec.id}`,
    name: spec.name,
    enName: spec.enName,
    category: 'geysers',
    dlc: spec.dlc,
    width: geo.width,
    height: geo.height,
    buildRule: 'OnFloor',
    objectLayer: 'building',
    isLiquidPassable: true,
    ports: [],
    buildCostKg: 0,
    materialCategory: 'none',
    defaultMaterialId: '',
    iconKey: spec.iconKey || `geysers/${spec.id}`,
    gamePrefabId: geo.gamePrefabId,
    geyserId: spec.id,
    eruptionOffset: geo.eruptionOffset,
    eruptionMaxPressureKg: geo.eruptionMaxPressureKg,
    emitRange: geo.emitRange,
    secondarySpoutOffsets: geo.secondarySpoutOffsets,
    neutroniumBaseWidth: geo.neutroniumBaseWidth ?? 4,
    schematicColor: geo.schematicColor,
    shortLabel: makeShortLabel(spec.name),
    note: `${geo.width}×${geo.height} · 默认 ${spec.outputTempC}°C${spoutText ? ` · ${spoutText}` : ''}`,
  };
}

export function getBlueprintCatalog(enabledDlcs?: DlcId[]): BlueprintBuildingDef[] {
  const key = getDlcCatalogKey(enabledDlcs);
  const cached = BLUEPRINT_CATALOG_CACHE.get(key);
  if (cached) return cached;

  const allowedDlcs = enabledDlcs ? new Set<DlcId>(['base', ...enabledDlcs]) : null;
  const activeBuildings = getActiveBuildings(enabledDlcs);
  const activeMaterials = getActiveMaterials(enabledDlcs);
  const matStateMap: Record<string, string> = {};
  const matNameMap: Record<string, string> = {};
  for (const m of activeMaterials) {
    matStateMap[m.id] = m.state;
    matNameMap[m.id] = m.name;
  }

  const list: BlueprintBuildingDef[] = [];
  const seenIds = new Set<string>();

  for (const def of STRUCTURAL_AND_UTILITY_DEFS) {
    if (allowedDlcs && !allowedDlcs.has(def.dlc)) continue;
    list.push(applyVanillaCategory(applyDecompMissingPorts(applyBlueprintConstruction(def))));
    seenIds.add(def.id);
  }

/** Map the 5 individual IR steam boiler Blueprint defs to their shared/catalog.json recipe IDs */
const IR_BOILER_CATALOG_ID_BY_DEF_ID: Record<string, string> = {
  ir_auto_chemical_electric_boiler: 'ir_electric_boiler',
  ir_auto_chemical_coal_boiler: 'ir_fuel_boiler',
  ir_auto_chemical_wooden_boiler: 'ir_wood_boiler',
  ir_auto_chemical_gas_boiler: 'ir_gas_boiler',
  ir_auto_chemical_liquid_boiler: 'ir_liquid_boiler',
};

  for (const def of EXTRA_BLUEPRINT_BUILDING_DEFS) {
    if (allowedDlcs && !allowedDlcs.has(def.dlc)) continue;
    if (seenIds.has(def.id)) continue;
    const mappedCatalogId = IR_BOILER_CATALOG_ID_BY_DEF_ID[def.id];
    const enriched =
      mappedCatalogId && !def.catalogBuildingId
        ? { ...def, catalogBuildingId: mappedCatalogId }
        : def;
    list.push(applyVanillaCategory(applyDecompMissingPorts(applyBlueprintConstruction(enriched))));
    seenIds.add(def.id);
  }

  // Natural geysers, vents, volcanoes, and oil reservoir (materialCategory: 'none')
  const allGeysers = [...GEYSERS, ...getLoadedPackGeysers()];
  for (const gs of allGeysers) {
    if (allowedDlcs && !allowedDlcs.has(gs.dlc)) continue;
    const gDef = buildGeyserBlueprintDef(gs);
    if (seenIds.has(gDef.id)) continue;
    list.push(applyBlueprintConstruction(gDef));
    seenIds.add(gDef.id);
  }
  if (!seenIds.has(OIL_WELL_DEPOSIT_DEF.id)) {
    list.push(applyBlueprintConstruction(OIL_WELL_DEPOSIT_DEF));
    seenIds.add(OIL_WELL_DEPOSIT_DEF.id);
  }

  // Group active catalog recipes into unique physical machines
  const grouped = new Map<string, BuildingRecipe[]>();
  for (const b of activeBuildings) {
    if (allowedDlcs && !allowedDlcs.has(b.dlc)) continue;
    const gid = b.machineGroup || b.id;
    const arr = grouped.get(gid);
    if (arr) arr.push(b);
    else grouped.set(gid, [b]);
  }

  for (const [groupId, recipes] of grouped.entries()) {
    const primary = recipes[0];
    // Skip merged ir_steam_boiler group: all 5 real IR boilers already exist individually
    // in EXTRA_BLUEPRINT_BUILDING_DEFS (ir_auto_chemical_{electric,coal,gas,liquid,wooden}_boiler).
    if (groupId === 'ir_steam_boiler') continue;
    if (seenIds.has(groupId)) continue;
    seenIds.add(groupId);

    const spec =
      CATALOG_GEOMETRY_SPECS[groupId] ||
      CATALOG_GEOMETRY_SPECS[primary.id] ||
      inferGeometryForCatalogBuilding(recipes, matStateMap, matNameMap);

    // Industrial Revolution (OilWellCapConfig_Patches / Custom_OilWellCapConfig) adds
    // piped gas output (1,1)->Web(2,2) and crude oil liquid output (2,1)->Web(3,2) to OilWellCap.
    const hasIndustrialRev = allowedDlcs ? allowedDlcs.has('industrial_rev') : true;
    const effectivePorts =
      hasIndustrialRev && groupId === 'oil_well'
        ? [
            ...spec.ports,
            { dx: 2, dy: 2, kind: 'gas_out' as const, label: '原料气(0.12kg/s)' },
            { dx: 3, dy: 2, kind: 'liquid_out' as const, label: '原油(3.4kg/s)' },
          ]
        : spec.ports;

    const category = spec.category || mapCatalogCategoryToBlueprintCategory(primary.category);
    const cleanName =
      (recipes.length > 1 && primary.machineName) ||
      primary.name.replace(/[（(][^）)]*[）)]/g, '').trim() ||
      primary.name;

    const totalBomKg =
      spec.buildCostKg ??
      (primary.construction && primary.construction.length > 0
        ? primary.construction.reduce((s, c) => s + c.amountKg, 0)
        : spec.width * spec.height * 100);
    const defaultMat =
      primary.construction?.[0]?.materialId ||
      (primary.category === 'refining' || primary.powerW >= 480 ? 'refined_metal' : 'copper_ore');

    list.push(
      applyVanillaCategory(
        applyDecompMissingPorts(
          applyBlueprintConstruction({
        id: groupId,
        name: cleanName,
        enName: primary.enName,
        category,
        dlc: primary.dlc,
        width: spec.width,
        height: spec.height,
        buildRule: spec.buildRule,
        objectLayer: spec.objectLayer || 'building',
        solidOffsets: spec.solidOffsets,
        isRoomBoundary: spec.isRoomBoundary,
        isLiquidPassable: spec.isLiquidPassable ?? true,
        providesFloorSupport: spec.providesFloorSupport,
        rotatable: spec.rotatable,
        flippable: spec.flippable,
        ports: effectivePorts,
        powerW: primary.powerW,
        transformerCapW: spec.transformerCapW,
        sweepRadius: spec.sweepRadius,
        buildCostKg: totalBomKg,
        defaultMaterialId: defaultMat,
        catalogBuildingId: primary.id,
        catalogGroupId: groupId,
        iconKey: primary.iconKey || `buildings/${groupId}`,
        gamePrefabId: primary.gamePrefabId,
        schematicColor: CATEGORY_SCHEMATIC_COLOR[category],
        shortLabel: spec.shortLabel || makeShortLabel(cleanName),
        roomTags: spec.roomTags,
        note:
          recipes.length > 1
            ? `支持 ${recipes.length} 种配方切换（${spec.width}×${spec.height} · ${primary.powerW === 0 ? '0W' : primary.powerW < 0 ? `发电 ${Math.abs(primary.powerW)}W` : `${primary.powerW}W`}）`
            : primary.note || `${spec.width}×${spec.height}`,
        }),
        ),
      ),
    );
  }

  BLUEPRINT_CATALOG_CACHE.set(key, list);
  return list;
}

export function getBlueprintDefMap(enabledDlcs?: DlcId[]): Record<string, BlueprintBuildingDef> {
  const key = getDlcCatalogKey(enabledDlcs);
  const cached = BLUEPRINT_DEF_MAP_CACHE.get(key);
  if (cached) return cached;
  const map: Record<string, BlueprintBuildingDef> = {};
  for (const d of getBlueprintCatalog(enabledDlcs)) {
    map[d.id] = d;
    if (d.catalogBuildingId && !map[d.catalogBuildingId]) {
      map[d.catalogBuildingId] = d;
    }
  }
  BLUEPRINT_DEF_MAP_CACHE.set(key, map);
  return map;
}

/** Resolve a catalog recipe ID (e.g. 'metal_refinery_steel') to its physical BlueprintBuildingDef ID */
export function resolveBlueprintDefIdForCatalogBuilding(
  catalogBuildingId: string,
  enabledDlcs?: DlcId[],
): string | null {
  const map = getBlueprintDefMap(enabledDlcs);
  if (map[catalogBuildingId]) return map[catalogBuildingId].id;
  const active = getActiveBuildings(enabledDlcs);
  const found = active.find((b) => b.id === catalogBuildingId);
  if (!found) return null;
  const gid = found.machineGroup || found.id;
  return map[gid] ? map[gid].id : null;
}
