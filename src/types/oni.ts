export type DlcId =
  | 'base'
  | 'spaced_out'
  | 'frosty'
  | 'bionic'
  | 'prehistoric'
  | 'aquatic';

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
}

export interface BuildingEntry {
  instanceId: string;
  buildingId: string;
  count: number;
  /** Active duty cycle percentage (0 - 100) */
  uptimePercent: number;
  /** When true on a logistics machine, duty cycle is auto-estimated from module gas/liquid/solid flow */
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

export interface RanchEntry {
  instanceId: string;
  critterId: string;
  dietId: string;
  count: number;
  tameHappy: boolean;
  aquaticGroomed: boolean;
  plantMode: 'domestic' | 'wild';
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
}

export interface WorkbenchEntry {
  uid: string;
  nodeId: string; // e.g. 'bld:electrolyzer', 'crt:stone_hatch', 'plt:plant_arbor_tree', 'gey:salt_water_geyser'
  nodeType: 'building' | 'critter' | 'plant' | 'geyser';
  count: number;
  /** Building uptime (0..100) */
  uptimePercent?: number;
  /** Building U60 support tool enabled */
  supportEnabled?: boolean;
  /** Critter dietId */
  dietId?: string;
  /** Critter tame & happy */
  tameHappy?: boolean;
  /** Aquatic critter groomed */
  aquaticGroomed?: boolean;
  /** Plant wild (0.25x output, 0 fertilizer) vs domestic (1x) */
  plantWild?: boolean;
  /** Geyser Geotuner count (0..5, +20% each) */
  geotunerCount?: number;
}

export interface ModuleCritterItem {
  uid: string;
  critterId: string;
  dietId: string;
  count: number;
  tameHappy: boolean;
  aquaticGroomed: boolean;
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
