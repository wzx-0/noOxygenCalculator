export type DlcId =
  | 'base'
  | 'spaced_out'
  | 'frosty'
  | 'bionic'
  | 'prehistoric'
  | 'aquatic'
  | 'industrial_rev';

export type ThemePreference = 'system' | 'light' | 'dark';
export type ResolvedTheme = 'light' | 'dark';

export type TimeUnit = 'kg_per_cycle' | 'g_per_sec';

export type NavTab =
  | 'wiki_graph'
  | 'production'
  | 'geyser_calc'
  | 'ranching'
  | 'material_loop'
  | 'reference';

export type MaterialState = 'gas' | 'liquid' | 'solid' | 'special';

export type ModuleDomain = 'industrial' | 'ranching' | 'farming' | 'hybrid';

export type CultivationType = 'domestic' | 'wild_only' | 'predator' | 'symbiotic';

export interface EntityEnvironmentSpec {
  /** Safe operating / body temperature range in °C */
  minTempC: number;
  maxTempC: number;
  /** Required atmosphere / liquid medium (e.g. "氧气 / 污染氧 / CO₂", "完全淹没于盐水", "深渊水下") */
  medium: string;
  /** Pressure / submersion threshold if applicable (e.g. ">150 g", ">350 kg 液淹") */
  pressureNote?: string;
  /** Light requirement (e.g. "无要求", "需黑暗", "需光照", "高照度 ≥10,000 Lux") */
  lightLux?: string;
  /** Tile / planter / stable space requirement (e.g. "1×2 土培/水培", "12 格/只 (96格=8只)") */
  tileOrSpace: string;
  /** Cultivation / ecological mode */
  cultivationType: CultivationType;
  /** Short Wiki caveat or special feeding/environment tip */
  specialNote?: string;
}

export type SupportToolType =
  | 'workshop'
  | 'culinary'
  | 'forging'
  | 'research';

export interface DlcInfo {
  id: DlcId;
  name: string;
  shortName: string;
  enName: string;
  accentColor: string;
  locked?: boolean;
  isMod?: boolean;
  description: string;
}

export interface SupportToolInfo {
  id: SupportToolType;
  name: string;
  enName: string;
  speedBonusPerUnit: number; // e.g. 0.25 = +25%
  stackable: boolean;
  maxStacks: number;
  rangeNote: string;
  description: string;
}

export interface MaterialItem {
  id: string;
  name: string;
  enName: string;
  state: MaterialState;
  dlc: DlcId;
  unitType?: 'mass' | 'power_bank' | 'radbolt' | 'kcal' | 'unit';
  /** Degrees Celsius */
  freezeTemp: number | null;
  freezeProduct?: string;
  /** Degrees Celsius */
  boilTemp: number | null;
  boilProduct?: string;
  /** Specific Heat Capacity (DTU / g / °C) */
  shc: number;
  /** Thermal Conductivity (DTU / m / s / °C) */
  tc: number;
  molarMass?: number;
  category: string;
  note?: string;
  /** Optional sub-module tag for overhaul mods (e.g. Ronivan's Legacy) */
  modSubmodule?: string;
  /** Hazard / handling warning (e.g. acid burn) */
  hazardNote?: string;
}

export interface ResourceFlow {
  materialId: string;
  /** Base rate in kg per cycle (600s), or native unit per cycle for special items like radbolt/power_bank/unit */
  amountPerCycle: number;
}

export interface ConstructionMaterial {
  materialId: string;
  amountKg: number;
}

export type LogisticsMedium = 'gas' | 'liquid' | 'solid' | 'thermal' | 'control';

export type LogisticsRole =
  | 'pump'
  | 'loader'
  | 'sweeper'
  | 'filter'
  | 'shutoff'
  | 'cooling'
  | 'heating'
  | 'ranch_util'
  | 'storage'
  | 'power_util';

export interface BuildingLogisticsSpec {
  medium: LogisticsMedium;
  role: LogisticsRole;
  /** Maximum mass throughput capacity in kg/cycle (600s), if applicable */
  maxThroughputKgPerCycle?: number;
  /** Typical operating duty cycle range [min%, max%] for intermittent estimation */
  typicalDutyRange: [number, number];
  /** Short capacity label for UI display */
  capacityLabel: string;
}

export interface BuildingRecipe {
  id: string;
  name: string;
  enName: string;
  category:
    | 'oxygen'
    | 'power'
    | 'refining'
    | 'thermal_phase'
    | 'food'
    | 'ranching_farm'
    | 'science_rad'
    | 'bionic'
    | 'aquatic_prehistoric'
    | 'logistics'
    | 'utility';
  dlc: DlcId;
  /** Positive = consumes power (W), Negative = generates power (W) */
  powerW: number;
  /** Positive = generates heat (kDTU/s), Negative = deletes/absorbs heat (kDTU/s) */
  heatKdtu: number;
  /** Default uptime fraction (0..1) */
  defaultUptime: number;
  supportCategory?: SupportToolType;
  /** Present on pumping, shipping, filtering, thermal loop, and utility machines */
  logisticsSpec?: BuildingLogisticsSpec;
  inputs: ResourceFlow[];
  outputs: ResourceFlow[];
  construction: ConstructionMaterial[];
  note?: string;
  u60Highlight?: string;
  /** Sub-module label for overhaul mods (e.g. "化工工业改版" / "冶金") */
  modSubmodule?: string;
  /** Present when an enabled overhaul mod modifies a vanilla building recipe */
  vanillaOverrideSummary?: string;
  /** True for Industrial Revolution machines requiring all pipe ports connected */
  requiresAllPipes?: boolean;
  /** Shared physical machine group ID for multi-recipe buildings (enables in-row recipe switching) */
  machineGroup?: string;
  /** Display name of the shared physical machine (e.g. '螺旋榨油压机', '金属精炼器') */
  machineName?: string;
  /** Short recipe label shown inside the in-row recipe switcher dropdown */
  recipeLabel?: string;
}

export interface BuildingEntry {
  instanceId: string;
  buildingId: string;
  count: number;
  /** Active duty cycle percentage (0 - 100) */
  uptimePercent: number;
  /** When true, duty cycle is auto-estimated from module transport flow (logistics) or module-internal input supply (production) */
  autoDutyFromFlow?: boolean;
  /** Whether covered by U60 Support Building */
  supportEnabled: boolean;
  /** Stack count for stackable Research Tools (1 - 4) */
  supportStacks: number;
}

export interface DuplicantConfig {
  normalCount: number;
  bionicCount: number;
  flydoCount: number;
  normalOxygenModifier: number; // 1.0 standard, 1.5 mouth breather, 0.5 diver's lungs
  bionicPowerBankType: 'eco' | 'metal';
  includeDupeFoodKcal: boolean;
}

export interface LivePlantGrazing {
  plantName: string;
  enPlantName: string;
  /** Domestic plants required per 1 tame happy critter */
  domesticPerCritter: number;
  /** Wild plants required per 1 tame happy critter (4x slower growth) */
  wildPerCritter: number;
  /** Optional fertilizer input per domestic plant per cycle */
  plantFertilizer?: ResourceFlow;
  note?: string;
}

export interface CritterDietOption {
  id: string;
  label: string;
  /** Direct solid/liquid/gas consumption per tame happy critter per cycle (kg/cycle) */
  input?: ResourceFlow;
  /** Live plant grazing requirement */
  livePlant?: LivePlantGrazing;
  /** Primary excretion/output per tame happy critter per cycle */
  outputs: ResourceFlow[];
  environmentNote?: string;
}

export interface CritterSpec {
  id: string;
  name: string;
  enName: string;
  dlc: DlcId;
  isAquatic: boolean;
  /** Tile requirement per critter in standard stable (e.g. 12 tiles -> 8 per 96-tile room) */
  tilesPerCritter: number;
  /** Eggs laid per cycle when Tame & Happy (or Groomed via Aquatic Grooming Station) */
  eggsPerCycleHappy: number;
  /** Eggs laid per cycle when Wild / Ungroomed */
  eggsPerCycleWild: number;
  /** Meat kcal equivalent per egg/critter lifecycle (or raw meat kg per critter) */
  meatKgPerDeath: number;
  meatType: 'meat' | 'pacu_fillet' | 'tough_meat';
  eggShellKgPerEgg: number;
  /** Extra shearing / shedding output per cycle when tame & happy */
  shearingOutputs?: ResourceFlow[];
  diets: CritterDietOption[];
  u60Note?: string;
}

export type EggOutputMode = 'hatch_meat' | 'crack_egg';

export interface CritterByproductProcessor {
  id: string;
  inputMaterialId: string;
  /** Short button label, e.g. "分离产鱼子酱 + 黏液素" */
  label: string;
  /** Building or thermal process used, e.g. "卵素分离机" */
  station: string;
  /** Output mass ratio per 1 kg of inputMaterialId */
  outputsPerKg: Array<{ materialId: string; ratio: number }>;
  /** Optional extra auxiliary input mass per 1 kg of inputMaterialId (e.g. Salt Water for Coquina Press) */
  extraInputsPerKg?: Array<{ materialId: string; ratio: number }>;
  note?: string;
}

export interface RanchEntry {
  instanceId: string;
  critterId: string;
  dietId: string;
  count: number;
  tameHappy: boolean;
  aquaticGroomed: boolean;
  plantMode: 'domestic' | 'wild';
  /** 'hatch_meat' = 孵化成体产肉 + 100% 蛋壳; 'crack_egg' = 敲蛋机直接打蛋 (50% 生蛋 + 50% 蛋壳) */
  eggMode?: EggOutputMode;
  /** Downstream byproduct processing choices keyed by raw output materialId (e.g. { ovolene: 'ovolene_to_caviar', egg_shell: 'egg_shell_to_lime' }) */
  processingOptions?: Record<string, string>;
}

export interface PlantEntry {
  instanceId: string;
  plantId: string;
  count: number;
  /** false = 人工培育 (100% 产出 + 需施肥/灌溉), true = 野生零肥 (25% 产出) */
  wild: boolean;
}

export interface FoodRecipeIngredient {
  materialId: string;
  /** Quantity required per 1 cooked portion (kg for mass materials, count for crop units like lettuce/mushroom/grain) */
  amountPerUnit: number;
  unitLabel: 'kg' | '份' | '个' | '粒';
  role: 'secondary' | 'fuel';
  /** Optional intermediate cooking step description, e.g. "先烤为 1 份霜面包" */
  intermediateLabel?: string;
  /** Optional suggested plant ID in WIKI_PLANTS to cover deficits */
  suggestedPlantId?: string;
  /** Optional suggested critter ID in CRITTER_SPECS to cover deficits */
  suggestedCritterId?: string;
  note?: string;
}

export interface FoodRecipe {
  id: string;
  name: string;
  enName: string;
  dlc: DlcId;
  kcalPerUnit: number;
  quality: number;
  /** Primary critter ID that supplies this recipe */
  recommendedCritterId: string;
  /** Primary animal-derived raw material ID (meat, pacu_fillet, tough_meat, raw_egg) */
  primaryMaterialId: 'meat' | 'pacu_fillet' | 'tough_meat' | 'raw_egg';
  /** Primary material kg required per 1 cooked portion */
  primaryAmountPerUnit: number;
  /** Additional ingredients & fuels needed per 1 cooked portion */
  otherIngredients: FoodRecipeIngredient[];
  /** Alternative or secondary critter/plant notes */
  ingredientsSummary: string;
  /** Required raw meat / fillet / egg kg per 1000 kcal of final cooked food */
  rawMeatKgPer1000Kcal: number;
  /** Optional plant supplement per duplicant per cycle */
  plantSupplementNote?: string;
  cookedIn: string;
}

export interface ProductionModuleTemplate {
  id: string;
  name: string;
  subtitle: string;
  domain: ModuleDomain;
  dlcRequired: DlcId[];
  category: string;
  description: string;
  modSubmodule?: string;
  buildings: Array<{
    buildingId: string;
    count: number;
    uptimePercent: number;
    supportEnabled?: boolean;
    supportStacks?: number;
  }>;
  critters?: Array<{
    critterId: string;
    dietId: string;
    count: number;
    tameHappy?: boolean;
    aquaticGroomed?: boolean;
    eggMode?: EggOutputMode;
    processingOptions?: Record<string, string>;
  }>;
  plants?: Array<{
    plantId: string;
    count: number;
    wild?: boolean;
  }>;
  defaultGeysers?: Array<{
    geyserId: string;
    count: number;
    geotunerCount?: number;
    label?: string;
  }>;
  extraBom: ConstructionMaterial[];
  ratioAdvice: string[];
  u60Notes: string[];
}

export interface ColonyPreset {
  id: string;
  name: string;
  subtitle: string;
  dlcs: DlcId[];
  duplicants: DuplicantConfig;
  buildings: BuildingEntry[];
  stockpiles: Record<string, number>;
  ranches: RanchEntry[];
}

export interface MaterialBalanceRow {
  materialId: string;
  producedPerCycle: number;
  consumedPerCycle: number;
  netPerCycle: number;
  sources: Array<{ label: string; amountPerCycle: number }>;
  sinks: Array<{ label: string; amountPerCycle: number }>;
}

export type WikiNodeType = 'material' | 'building' | 'critter' | 'plant' | 'geyser';

export interface WikiGraphNode {
  id: string;
  type: WikiNodeType;
  label: string;
  enLabel: string;
  dlc: DlcId;
  category: string;
  unitLabel?: string; // e.g., '台', '只', '株', '座'
  powerW?: number;
  heatKdtu?: number;
  wikiNote?: string;
  wikiUrl?: string;
}

export interface WikiGraphEdge {
  id: string;
  source: string;
  target: string;
  /** Flow rate per 1 unit of the converter node in kg/cycle (or native unit/cycle) */
  ratePerCycle: number;
  materialId: string;
  relation: 'produces' | 'consumes' | 'grazes' | 'phase_change' | 'mutates';
  note?: string;
}

export interface WikiSubgraphPreset {
  id: string;
  name: string;
  subtitle: string;
  domain: ModuleDomain;
  dlcRequired: DlcId[];
  focusNodeId: string;
  /** Curated 3~6 representative starting nodes for progressive Mind-Map mode */
  mindMapRoots?: string[];
  nodeIds: string[];
  defaultTargetNodeId: string;
  defaultTargetRate: number;
  description: string;
}

export interface WikiGraphDataset {
  schemaVersion: string;
  gameVersion: string;
  generatedAt: string;
  sourceWiki: string;
  nodes: WikiGraphNode[];
  edges: WikiGraphEdge[];
}

export type FissureStageMode = 'dual_cycle' | 'gas_only' | 'drill_sulfur_only';

export interface GeyserTwoStageDrillSpec {
  /** Secondary solid output harvested when drilling through blockage (e.g. 'sulfur') */
  drillOutputMaterialId: string;
  /** Default harvested mass per cycle (kg/cycle) */
  defaultDrillOutputKgPerCycle: number;
  /** Auxiliary drill consumable material (e.g. 'diamond') */
  drillInputMaterialId: string;
  /** Default drill consumable mass per cycle (kg/cycle) */
  defaultDrillInputKgPerCycle: number;
  /** Marine/Ocean Drill active peak power (W) */
  drillPeakPowerW: number;
  /** Typical full-cycle average duty fraction when running in dual_cycle mode (0..1) */
  defaultDrillDutyFraction: number;
  stage1Label: string;
  stage2Label: string;
  drillBuildingName: string;
}

export interface GeyserSpec {
  id: string;
  name: string;
  enName: string;
  dlc: DlcId;
  category: 'water' | 'gas' | 'metal_volcano' | 'volcano_oil';
  outputMaterialId: string;
  outputTempC: number;
  /** Default typical Wiki analyzed parameters */
  defaultEruptionRateGs: number;
  defaultEruptionDurationSec: number;
  defaultEruptionPeriodSec: number;
  defaultActiveCycles: number;
  defaultTotalPeriodCycles: number;
  /** Present on two-stage fissures (e.g. Thermal Gas Fissure: Stage 1 Natural Gas + Stage 2 Marine Drill Sulfur) */
  twoStageDrill?: GeyserTwoStageDrillSpec;
  modSubmodule?: string;
  note: string;
}

export interface GeyserInstance {
  instanceId: string;
  geyserId: string;
  customLabel: string;
  count: number;
  eruptionRateGs: number;
  eruptionDurationSec: number;
  eruptionPeriodSec: number;
  activeCycles: number;
  totalPeriodCycles: number;
  /** Number of Geotuners assigned (0..5, each adds +20% mass & raises temp) */
  geotunerCount?: number;
  /** Operating stage mode for two-stage fissures (defaults to 'dual_cycle') */
  fissureStageMode?: FissureStageMode;
  /** Customizable Stage-2 drill output kg/cycle per fissure (e.g. sulfur) */
  drillOutputKgPerCycle?: number;
  /** Customizable Stage-2 drill consumable kg/cycle per fissure (e.g. diamond) */
  drillInputKgPerCycle?: number;
}

export interface WorkbenchEntry {
  uid: string;
  nodeId: string; // e.g. 'bld:electrolyzer', 'crt:stone_hatch', 'plt:plant_arbor_tree', 'gey:salt_water_geyser'
  nodeType: 'building' | 'critter' | 'plant' | 'geyser';
  count: number;
  /** Building uptime (0..100) */
  uptimePercent?: number;
  /** Building auto-duty from logistics flow or module-internal input supply */
  autoDutyFromFlow?: boolean;
  /** Building U60 support tool enabled */
  supportEnabled?: boolean;
  /** Critter dietId */
  dietId?: string;
  /** Critter tame & happy */
  tameHappy?: boolean;
  /** Aquatic critter groomed */
  aquaticGroomed?: boolean;
  /** Critter egg output mode */
  eggMode?: EggOutputMode;
  /** Critter byproduct processing options */
  processingOptions?: Record<string, string>;
  /** Plant wild (0.25x output, 0 fertilizer) vs domestic (1x) */
  plantWild?: boolean;
  /** Geyser Geotuner count (0..5, +20% each) */
  geotunerCount?: number;
  /** Two-stage fissure mode */
  fissureStageMode?: FissureStageMode;
}

export interface ModuleCritterItem {
  uid: string;
  critterId: string;
  dietId: string;
  count: number;
  tameHappy: boolean;
  aquaticGroomed: boolean;
  eggMode?: EggOutputMode;
  processingOptions?: Record<string, string>;
}

export interface ModulePlantItem {
  uid: string;
  plantId: string;
  count: number;
  wild: boolean;
}

export interface UserCustomModule {
  id: string;
  name: string;
  domain: ModuleDomain;
  notes: string;
  updatedAt: string;
  buildings: BuildingEntry[];
  critters: ModuleCritterItem[];
  plants: ModulePlantItem[];
  geysers: GeyserInstance[];
  extraBom: ConstructionMaterial[];
}
