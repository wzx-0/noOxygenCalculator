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
  | 'blueprint'
  | 'geyser_calc'
  | 'nuclear_calc'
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
  /** Minimum ambient radiation requirement when mutated (e.g. "≥250 拉德/周期") */
  radiationNote?: string;
  /** Additional mutation-derived environmental / hygiene / harvest tags */
  mutationTags?: Array<{ label: string; tone?: 'rad' | 'bio' | 'power' | 'heat' | 'muted' }>;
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
  /** Unified 3-platform icon key, e.g. 'materials/water' */
  iconKey?: string;
  /** Suggested ONI Unity Prefab / SimHashes element ID for local sprite extraction */
  gamePrefabId?: string;
}

export type StochasticYieldMode = 'conservative' | 'expected' | 'optimistic';

export type StochasticOutputKind =
  | 'guaranteed_range'
  | 'probabilistic'
  | 'weighted_pool';

export interface ResourceFlow {
  materialId: string;
  /** Base rate in kg per cycle (600s), or native unit per cycle for special items like radbolt/power_bank/unit. For stochastic outputs, this is always the mathematical expectation. */
  amountPerCycle: number;
  /** Optional stochastic output classification for random mining/beneficiation outputs */
  stochasticKind?: StochasticOutputKind;
  /** Per-batch trigger chance or pool probability weight (0..1) */
  chance?: number;
  /** Per-batch minimum mass in kg (for read-only loot table display) */
  batchMinKg?: number;
  /** Per-batch maximum mass in kg (for read-only loot table display) */
  batchMaxKg?: number;
  /** Conservative per-cycle yield estimate (used in 'conservative' mode) */
  minPerCycle?: number;
  /** Optimistic per-cycle yield estimate (used in 'optimistic' mode) */
  maxPerCycle?: number;
  /** Short mechanism label shown in read-only loot tables */
  poolNote?: string;
  /** Optional output temperature in °C (overrides recipe-level outputTempC for this specific output flow) */
  outputTempC?: number;
}

export interface BuildingStochasticMeta {
  /** Batch duration in seconds */
  batchSeconds: number;
  /** Short summary of the stochastic extraction/sorting model */
  modelLabel: string;
  /** Detailed read-only explanation of the random range behavior */
  note: string;
  /** Optional hazard/occurrence note (e.g. Mk II drill underground events) */
  hazardNote?: string;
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

export interface BuildingStageSpec {
  id: string;
  name: string;
  shortLabel?: string;
  defaultEnabled?: boolean;
  powerW?: number;
  heatKdtu?: number;
  inputs: ResourceFlow[];
  outputs: ResourceFlow[];
  note?: string;
}

export interface BuildingFuelOption {
  /** Fuel materialId (e.g. 'petroleum', 'biodiesel', 'ethanol') */
  materialId: string;
  /** Optional short Chinese label shown on fuel selector buttons */
  label?: string;
  /** Fuel consumption per cycle at 100% uptime */
  amountPerCycle: number;
}

export interface BuildingFoodSpec {
  /** Display name of the consumed food (e.g. '浆果糕', '烤肉串', '毛刺浆果') */
  foodName: string;
  /** Optional English name for search matching */
  enFoodName?: string;
  /** Caloric density in kcal per kg (1 ONI food unit = 1 kg) */
  kcalPerKg: number;
  /** Physical food mass consumed per cycle at 100% uptime (kg/cycle) */
  massKgPerCycle: number;
  /** Food calories consumed per cycle at 100% uptime (kcal/cycle) */
  kcalPerCycle: number;
  /** Optional food iconKey (e.g. 'materials/food_berry_sludge') */
  iconKey?: string;
  /** True when the recipe consumes a concrete raw food materialId directly in kg rather than abstract food_kcal */
  isRawMaterial?: boolean;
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
  /** Optional thermal energy injected into circulating coolant loop at 100% uptime & 1x speed (kDTU/s), e.g. Metal Refinery / Selective Arc Furnace */
  coolantHeatKdtu?: number;
  /** Default uptime fraction (0..1) */
  defaultUptime: number;
  supportCategory?: SupportToolType;
  /** Present on pumping, shipping, filtering, thermal loop, and utility machines */
  logisticsSpec?: BuildingLogisticsSpec;
  inputs: ResourceFlow[];
  outputs: ResourceFlow[];
  /** Optional independent operating stages (e.g. Multi-Stage Raw Gas / Crude Oil Refineries, built-in filters) */
  stages?: BuildingStageSpec[];
  /** Optional selectable fuel options (e.g. Mk II Asteroid Auger Drill: petroleum / biodiesel / ethanol); swaps matching fuel input */
  fuelOptions?: BuildingFuelOption[];
  /** Optional food-consumption metadata for Experiment 52B (SapTree) food recipes */
  foodSpec?: BuildingFoodSpec;
  /** Optional stochastic output metadata for mining/metallurgy recipes with probabilistic/range outputs */
  stochasticMeta?: BuildingStochasticMeta;
  /** Optional default output temperature in °C for high-temperature building products (used in Steam Chamber cooling analysis) */
  outputTempC?: number;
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
  /** Unified 3-platform icon key, e.g. 'buildings/electrolyzer' */
  iconKey?: string;
  /** Suggested ONI BuildingDef / Prefab ID for local sprite extraction */
  gamePrefabId?: string;
}

export type AutoDutyBasis = 'supply' | 'demand';

/**
 * Per-stage independent runtime configuration for parallel multi-stage buildings
 * (e.g. Industrial Revolution Multi-Stage Raw Gas / Crude Oil Refineries & built-in filter cultivators).
 * Each stage runs concurrently up to 100%; overall machine efficiency is max(enabled stages).
 */
export interface BuildingStageRuntimeConfig {
  enabled: boolean;
  /** Manual duty cycle percentage (0 - 100) for this stage */
  uptimePercent: number;
  /** When true, this stage's duty cycle is auto-solved from module supply/demand */
  autoDutyFromFlow?: boolean;
  /** Direction for stage auto-duty: 'supply' or 'demand' */
  autoDutyBasis?: AutoDutyBasis;
  /** Optional specific input/output materialId driving stage auto-duty */
  autoDutyMaterialId?: string | null;
}

/**
 * Additional concurrent recipe slot running on the same physical machine.
 * Shares physical machine count, BOM, and peak power with the primary slot;
 * total machine uptime is the sum of all slot uptimes (proportionally capped at 100% when overloaded).
 */
export interface BuildingRecipeSlot {
  slotId: string;
  buildingId: string;
  /** Manual duty cycle percentage (0 - 100) relative to the machine pool */
  uptimePercent: number;
  /** When true, duty cycle is auto-estimated from module supply/demand */
  autoDutyFromFlow?: boolean;
  /** Direction for auto-duty: 'supply' or 'demand' */
  autoDutyBasis?: AutoDutyBasis;
  /** Optional specific input/output materialId driving auto-duty */
  autoDutyMaterialId?: string | null;
  /** Optional enabled stage IDs for multi-stage buildings */
  enabledStages?: string[];
  /** Optional per-stage independent runtime configs (parallel multi-stage machines) */
  stageConfigs?: Record<string, BuildingStageRuntimeConfig>;
  /** Optional selected fuel materialId for buildings with fuelOptions */
  selectedFuelId?: string;
}

export interface BuildingEntry {
  instanceId: string;
  buildingId: string;
  count: number;
  /** Active duty cycle percentage (0 - 100) */
  uptimePercent: number;
  /** When true, duty cycle is auto-estimated from module transport flow (logistics) or module-internal supply/demand (production) */
  autoDutyFromFlow?: boolean;
  /** Direction for non-logistics auto-duty: 'supply' (consume module inputs) or 'demand' (satisfy module outputs). Defaults to 'supply' if inputs exist else 'demand'. */
  autoDutyBasis?: AutoDutyBasis;
  /** Optional specific input/output materialId driving auto-duty; null/undefined uses automatic bottleneck (supply) or max gap (demand). */
  autoDutyMaterialId?: string | null;
  /** Optional enabled stage IDs for multi-stage buildings (omitted => use each stage's defaultEnabled) */
  enabledStages?: string[];
  /** Optional per-stage independent runtime configs (parallel multi-stage machines) */
  stageConfigs?: Record<string, BuildingStageRuntimeConfig>;
  /** Optional selected fuel materialId for buildings with fuelOptions (omitted => fuelOptions[0]) */
  selectedFuelId?: string;
  /** Optional additional recipes queued on the same physical machine (additive efficiency) */
  extraRecipes?: BuildingRecipeSlot[];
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
  /** Canonical WIKI_PLANTS id (e.g. 'plant_balm_lily', 'plant_mealwood') for exact forward/reverse pairing */
  plantId?: string;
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

export type LivePreyGroup = 'rhex_land_prey' | 'aquatic_pacu' | 'flying_critter';

export interface LivePreySpec {
  /** Ecological prey pool group ID */
  preyGroup: LivePreyGroup;
  /** 'kcal' converts prey heads via meatKgPerDeath * kcalPerKg; 'count' counts live heads 1:1 */
  consumptionUnit: 'kcal' | 'count';
  /** Base demand per 1 tame happy critter (or 1 domestic plant) per cycle */
  amountPerCycle: number;
  /** Official recommended default prey critterId (e.g. 'dartle', 'pacu', 'gnit') */
  defaultPreyCritterId: string;
  /** Compatible live prey critterIds that users can switch between */
  compatiblePreyIds: string[];
  /** Species in compatiblePreyIds that can only be hunted as babies (e.g. StegoBaby, IceBellyBaby) */
  babyOnlyPreyIds?: string[];
  /** Per-meal hunger calorie cap (SolidConsumerMonitor num = max - value). Prey above this drop leftover dead meat via Butcherable.CreateDrops */
  maxMealKcal?: number;
  /** Excretion conversion ratio when leftover dropped dead meat is eaten instead of live prey (e.g. Rhex 128/256 = 0.5) */
  overkillDeadRateRatio?: number;
  /** Optional per-prey kcal overrides when predator diet calories differ from raw meat mass (e.g. Jawbo eating Merpip) */
  preyKcalOverrides?: Record<string, number>;
  /** Concise engineering tip */
  note?: string;
}

export interface ExtraCritterDietSlot {
  /** Secondary dietId that consumes available internal loop supply before deducting from primary diet */
  dietId: string;
  /** Optional preferred live prey critterId when this extra diet is a livePrey diet */
  preferredPreyCritterId?: string;
}

export interface CritterDietOption {
  id: string;
  label: string;
  /** Direct solid/liquid/gas consumption per tame happy critter per cycle (kg/cycle) */
  input?: ResourceFlow;
  /** Live plant grazing requirement */
  livePlant?: LivePlantGrazing;
  /** Live critter predation requirement (e.g. Rhex hunting Dartle, Jawbo hunting Pacu) */
  livePrey?: LivePreySpec;
  /** Primary excretion/output per tame happy critter per cycle */
  outputs: ResourceFlow[];
  environmentNote?: string;
  /** Optional DLC/Mod requirement for this specific diet option (e.g. 'industrial_rev') */
  dlc?: DlcId;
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
  meatType:
    | 'meat'
    | 'pacu_fillet'
    | 'tough_meat'
    | 'squid_meat'
    | 'shellfish_meat'
    | 'prehistoric_pacu_fillet';
  /** Egg shell (kg) dropped when hatching or inactivating in a storage bin (PrimaryElement.Mass × eggShellRatio). */
  eggShellKgPerEgg: number;
  /** Optional raw egg (kg) per egg when egg composition differs from standard 50/50 split (e.g. Pacu/Beakon/Snail/Squid = 0 shell / 100% raw egg; Jawbo/Orehull = 1 kg shell / 2 kg raw egg; Gnit = 0; LightBug = 0.5 kg on bin inactivation). */
  rawEggKgPerEgg?: number;
  /** Optional Egg Cracker shell drop (kg) when EggCracker eggMassToDrop differs from prefab mass (e.g. LightBug 0.2 kg -> 0.1 kg shell). */
  crackEggShellKgPerEgg?: number;
  /** Optional Egg Cracker raw egg drop (kg) when EggCracker eggMassToDrop differs from prefab mass (e.g. LightBug 0.2 kg -> 0.1 kg raw egg). */
  crackRawEggKgPerEgg?: number;
  /** Optional extra outputs dropped per cracked egg at the Egg Cracker only (e.g. LightBug CUSTOM_EGG_OUTPUTS -> 5 kg NaturalResin). */
  crackBonusOutputsPerEgg?: Array<{ materialId: string; amountPerEgg: number }>;
  /** Optional non-meat outputs dropped on adult death (e.g. Spigot Seal 50 kg Tallow, Pokeshell 60 kg CrabShell, Oakshell 500 kg CrabWoodShell). */
  deathDropOutputs?: Array<{ materialId: string; amountPerDeath: number }>;
  /** Extra shearing / shedding output per cycle when tame & happy */
  shearingOutputs?: ResourceFlow[];
  diets: CritterDietOption[];
  u60Note?: string;
  /** Unified 3-platform icon key, e.g. 'critters/hatch' */
  iconKey?: string;
  /** Suggested ONI Critter Prefab ID for local sprite extraction */
  gamePrefabId?: string;
}

export type EggOutputMode =
  | 'hatch_meat'
  | 'crack_egg'
  | 'hatch_drown'
  | 'hatch_starve'
  | 'hatch_live_prey'
  | 'bin_heat_omelette'
  | 'crack_grill_omelette';

export type ResolvedEggOutputMode =
  | 'hatch_drown'
  | 'hatch_starve'
  | 'hatch_live_prey'
  | 'bin_heat_omelette'
  | 'crack_grill_omelette';

export type IncubationBoostMode = 'natural' | 'cuddle_pip' | 'incubator_lullaby';

export type SeaquineMilkMode = 'none' | 'sustain_milk' | 'full_milk';

export interface CritterLifecycleSpec {
  /** Total lifespan from hatch to old-age death in cycles */
  lifespanCycles: number;
  /** Natural unassisted egg incubation duration in cycles */
  incubationCycles: number;
  /** Juvenile baby stage duration in cycles (standard ONI = 5 cycles) */
  babyCycles: number;
  /** Approximate cycles for an unfed hatchling to starve to death */
  starveCycles: number;
  /** Whether the critter can be drowned in liquid to yield meat quickly */
  canDrown: boolean;
  /** Explanation when cannot drown (e.g. aquatic/amphibious breather) */
  nonDrownReason?: string;
  /** Passive material secreted continuously by unfed/glum critters alive in a starvation room (e.g. Slogo/Glidgo Mucin) */
  starvationPassiveOutput?: {
    materialId: string;
    amountPerCycle: number;
    note: string;
  };
}

export interface CritterByproductProcessor {
  id: string;
  inputMaterialId: string;
  /** Short button label, e.g. "分离产鱼子酱 + 粘蛋白" */
  label: string;
  /** Building or thermal process used, e.g. "提炼器" */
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
  /** Excess egg disposal strategy: drown / starve / storage bin heat omelette / egg cracker + grill */
  eggMode?: EggOutputMode;
  /** Incubation acceleration for replacement & startup simulation */
  incubationBoost?: IncubationBoostMode;
  /** Seaquine special Ovolene milking rule (-50% fertility per 100 kg milked) */
  seaquineMilkMode?: SeaquineMilkMode;
  /** Extra happiness above standard groomed baseline (+4), e.g. +3 Squid Ink fountain (=7), +5 Brackene (=9), +6 standard max (=10), +8 Beakon with surface O2 +2 (=12) */
  happinessBonus?: number;
  /** Downstream byproduct processing choices keyed by raw output materialId (e.g. { ovolene: 'ovolene_to_caviar', egg_shell: 'egg_shell_to_lime' }) */
  processingOptions?: Record<string, string>;
  /** Optional preferred live prey critterId when primary diet uses livePrey */
  preferredPreyCritterId?: string;
  /** Optional secondary diets that auto-consume internal loop supplies and deduct from primary diet */
  extraDiets?: ExtraCritterDietSlot[];
}

export type PlantCritterBoost = 'none' | 'sweetle' | 'mimika' | 'grubgrub';

export type PlantMutationId =
  | 'original'
  | 'moderatelyLoose'
  | 'moderatelyTight'
  | 'extremelyTight'
  | 'bonusLice'
  | 'sunnySpeed'
  | 'slowBurn'
  | 'blooms'
  | 'loadedWithFruit'
  | 'heavyFruit'
  | 'rottenHeaps';

export interface PlantMutationLightOverride {
  mode: 'darkness' | 'min_lux';
  minLux?: number;
  label: string;
}

export interface PlantMutationSpec {
  id: PlantMutationId;
  name: string;
  enName: string;
  shortSummary: string;
  /** Additive modifier to MaturityMax (e.g. -0.75 = 4x faster, +3.5 = 4.5x slower) */
  maturityMaxMod: number;
  /** Additive modifier to harvest yield factor (e.g. +1.0 = 2x yield, -0.25 = 0.75x) */
  yieldAmountMod: number;
  /** Additive modifier to solid/liquid fertilizer & irrigation usage (e.g. -0.9 = 10% usage, +0.5 = 150%) */
  fertilizerUsageMod: number;
  /** Additive modifier to viable temperature half-range around midpoint (e.g. -0.8 = 20% width, +0.5 = 150% width) */
  tempRangeMod: number;
  /** Minimum ambient radiation required in rads/cycle (250 for all mutated plants) */
  minRadiationRads: number;
  /** Optional light requirement override (darkness or minimum lux) */
  lightOverride?: PlantMutationLightOverride;
  /** Additive modifier to harvest chore duration (e.g. +4.0 = 5x chore time for Bountiful) */
  harvestTimeMod: number;
  /** Additive decor bonus (e.g. +20 for Blooming) */
  decorBonus: number;
  /** True for Juicy Fruits: drops produce immediately upon reaching 100% maturity */
  selfHarvestOnGrown: boolean;
  /** Extra crop dropped per single harvest (e.g. Licey: +1 meal_lice, Exuberant: +4 kg rot_pile) */
  bonusCrop?: { materialId: string; amountPerHarvest: number };
  /** Germ or floral scent hygiene warning */
  germsNote?: string;
  note: string;
}

export interface PlantEntry {
  instanceId: string;
  plantId: string;
  count: number;
  /** false = 人工培育 (100% 产出 + 需施肥/灌溉), true = 野生零肥 (25% 产出) */
  wild: boolean;
  /** 花盆白嫖：仅限纯固体施肥（无液体灌溉）植物，免固体肥料并保持 100% 培育生长速度 */
  flowerPot?: boolean;
  /** 小动物授粉/磨蹭加速（彼此互斥，与基地/微肥加算）：甜素 +5% / 拟芽 +25% / 果虫 +50% */
  critterBoost?: PlantCritterBoost;
  /** 农业站微肥加速：+100% 生长速度，消耗 5 kg/周期 肥料（仅培育/花盆生效） */
  farmerTouch?: boolean;
  /** 《眼冒金星》植物变异基因 ID（缺省或 'original' 为普通植株） */
  mutation?: PlantMutationId;
  /** Optional preferred live prey critterId for predatory plants (e.g. Lura Plant trapping Gnit) */
  preferredPreyCritterId?: string;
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
  /** Primary critter ID that supplies this recipe (for meat/egg/fish recipes) */
  recommendedCritterId?: string;
  /** Primary plant ID that supplies this recipe (for crop-based recipes) */
  recommendedPlantId?: string;
  /** Primary raw material ID (animal meats/eggs OR crop harvests like bristle_berry, sleet_wheat_grain, mushroom, etc.) */
  primaryMaterialId: string;
  /** Primary material amount required per 1 cooked portion */
  primaryAmountPerUnit: number;
  /** Display unit for primary material (defaults to 'kg') */
  primaryUnitLabel?: 'kg' | '份' | '个' | '粒';
  /** Additional ingredients & fuels needed per 1 cooked portion */
  otherIngredients: FoodRecipeIngredient[];
  /** Alternative or secondary critter/plant notes */
  ingredientsSummary: string;
  /** Required primary raw material amount per 1000 kcal of final cooked food */
  rawMeatKgPer1000Kcal: number;
  /** Optional plant supplement per duplicant per cycle */
  plantSupplementNote?: string;
  /** Optional cooked dish icon key under shared/icons-manifest.json (e.g. 'materials/food_berry_sludge') */
  iconKey?: string;
  /** Optional alternate building recipe IDs for the same dish (e.g. Pikeapple variant of Berry Sludge) */
  altBuildingIds?: string[];
  cookedIn: string;
  /** Linked cooking building recipe ID in catalog buildings[] */
  buildingId?: string;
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
    incubationBoost?: IncubationBoostMode;
    seaquineMilkMode?: SeaquineMilkMode;
    happinessBonus?: number;
    processingOptions?: Record<string, string>;
    preferredPreyCritterId?: string;
    extraDiets?: ExtraCritterDietSlot[];
  }>;
  plants?: Array<{
    plantId: string;
    count: number;
    wild?: boolean;
    flowerPot?: boolean;
    critterBoost?: PlantCritterBoost;
    farmerTouch?: boolean;
    mutation?: PlantMutationId;
    preferredPreyCritterId?: string;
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

export interface ColonyModuleLink {
  moduleId: string;
  copies: number;
  enabled: boolean;
}

export interface ColonyMapProfile {
  id: string;
  name: string;
  worldId?: number | null;
  duplicants: DuplicantConfig;
  buildings: BuildingEntry[];
  stockpiles: Record<string, number>;
  ranches: RanchEntry[];
  plants: PlantEntry[];
  geysers: GeyserInstance[];
  includedModules?: ColonyModuleLink[];
  includeBuildingsInLoop?: boolean;
  includeRanchesInLoop: boolean;
  includePlantsInLoop?: boolean;
  includeGeysersInLoop: boolean;
}

export interface MaterialBalanceRow {
  materialId: string;
  producedPerCycle: number;
  consumedPerCycle: number;
  netPerCycle: number;
  sources: Array<{ label: string; amountPerCycle: number }>;
  sinks: Array<{ label: string; amountPerCycle: number }>;
  /** True if at least one contributing source has probabilistic/range mining output */
  hasStochasticSource?: boolean;
  minProducedPerCycle?: number;
  expectedProducedPerCycle?: number;
  maxProducedPerCycle?: number;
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
  /** Unified 3-platform icon key, e.g. 'geysers/salt_water_geyser' */
  iconKey?: string;
  /** Suggested ONI Geyser Prefab ID for local sprite extraction */
  gamePrefabId?: string;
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
  /** Building auto-duty from logistics flow or module-internal supply/demand */
  autoDutyFromFlow?: boolean;
  /** Direction for non-logistics auto-duty */
  autoDutyBasis?: AutoDutyBasis;
  /** Optional specific materialId driving auto-duty */
  autoDutyMaterialId?: string | null;
  /** Optional enabled stage IDs for multi-stage buildings */
  enabledStages?: string[];
  /** Optional per-stage independent parallel runtime configs */
  stageConfigs?: Record<string, BuildingStageRuntimeConfig>;
  /** Optional selected fuel materialId for buildings with fuelOptions */
  selectedFuelId?: string;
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
  /** Critter incubation boost mode */
  incubationBoost?: IncubationBoostMode;
  /** Seaquine Ovolene milking strategy */
  seaquineMilkMode?: SeaquineMilkMode;
  /** Extra happiness above standard groomed baseline (+4) */
  happinessBonus?: number;
  /** Critter byproduct processing options */
  processingOptions?: Record<string, string>;
  /** Optional preferred live prey critterId */
  preferredPreyCritterId?: string;
  /** Optional secondary internal-loop diets */
  extraDiets?: ExtraCritterDietSlot[];
  /** Plant wild (0.25x output, 0 fertilizer) vs domestic (1x) */
  plantWild?: boolean;
  /** Plant Flower Pot trick (0 solid fertilizer, 100% domestic growth) */
  plantFlowerPot?: boolean;
  /** Plant critter pollination boost (+5% sweetle / +25% mimika / +50% grubgrub) */
  plantCritterBoost?: PlantCritterBoost;
  /** Plant Farm Station Farmer's Touch (+100% growth, 5 kg/c Fertilizer) */
  plantFarmerTouch?: boolean;
  /** Spaced Out! plant mutation ID */
  plantMutation?: PlantMutationId;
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
  incubationBoost?: IncubationBoostMode;
  seaquineMilkMode?: SeaquineMilkMode;
  happinessBonus?: number;
  processingOptions?: Record<string, string>;
  preferredPreyCritterId?: string;
  extraDiets?: ExtraCritterDietSlot[];
}

export interface ModulePlantItem {
  uid: string;
  plantId: string;
  count: number;
  wild: boolean;
  flowerPot?: boolean;
  critterBoost?: PlantCritterBoost;
  farmerTouch?: boolean;
  mutation?: PlantMutationId;
  preferredPreyCritterId?: string;
}

export type PresetFlowDirection = 'input' | 'output';

export interface ModulePresetFlow {
  id: string;
  direction: PresetFlowDirection;
  materialId: string;
  /** Canonical rate per cycle (kg/周期 for mass, kcal/周期 for food, 个/周期 for unit) */
  amountPerCycle: number;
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
  /** Optional external boundary input supply / target output flows used to drive auto-duty & track fulfillment */
  presetFlows?: ModulePresetFlow[];
  /** Optional target cooling temperature in °C for high-temperature output cooling analysis (default 35°C) */
  coolingTargetTempC?: number;
}
