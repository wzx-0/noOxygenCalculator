import { getActiveMaterialMap } from './activeCatalog';
import type {
  BlueprintBuildingDef,
  BlueprintConstructionSlot,
  ConduitVariantId,
  OniBuildMaterialCategory,
} from '../types/blueprint';
import type { DlcId, MaterialItem } from '../types/oni';

export interface OniMaterialCategoryMeta {
  id: OniBuildMaterialCategory;
  label: string;
  defaultMaterialId: string;
  selectableMaterialIds: readonly string[];
}

const RAW_MINERAL_IDS = [
  'igneous_rock',
  'granite',
  'sandstone',
  'sedimentary_rock',
  'mafic_rock',
  'shale',
  'coquina',
  'obsidian',
  'ceramic',
  'fossil',
  'insulation',
] as const;

const METAL_ORE_IDS = [
  'iron_ore',
  'copper_ore',
  'gold_amalgam',
  'aluminum_ore',
  'cobalt_ore',
  'wolframite',
  'nickel_ore',
  'cinnabar_ore',
  'uranium_ore',
  // In ONI, Steel / Niobium / Iridium / Thermium also carry the Metal tag (buildable for Aquatuners, Pumps, etc.)
  'steel',
  'niobium',
  'iridium',
  'thermium',
] as const;

const REFINED_METAL_IDS = [
  'gold',
  'copper',
  'iron',
  'aluminum',
  'cobalt',
  'tungsten',
  'lead',
  'steel',
  'nickel',
  'niobium',
  'iridium',
  'thermium',
  'depleted_uranium',
] as const;

const WOOD_IDS = ['wood', 'plywood', 'gum_wood'] as const;
const PLASTIC_IDS = ['plastic', 'plastium'] as const;
const RUBBER_OR_PLASTIC_IDS = ['plastic', 'rubber', 'plastium'] as const;
const GLASS_IDS = ['glass', 'diamond', 'pearl', 'amber'] as const;
const FARMABLE_IDS = ['dirt', 'clay', 'sand', 'algae', 'slime', 'fertilizer', 'regolith'] as const;
const ICE_IDS = ['ice', 'polluted_ice', 'brine_ice', 'snow'] as const;
const FIBER_IDS = ['reed_fiber', 'feather_fiber'] as const;
const FOSSIL_IDS = ['fossil', 'amber'] as const;
const PRECIOUS_ROCK_IDS = ['diamond', 'granite', 'obsidian', 'igneous_rock'] as const;

const ANY_BUILDABLE_IDS = [
  ...RAW_MINERAL_IDS,
  ...METAL_ORE_IDS.filter((id) => id !== 'steel' && id !== 'niobium' && id !== 'thermium'),
  ...REFINED_METAL_IDS,
  ...GLASS_IDS,
  ...PLASTIC_IDS,
  ...WOOD_IDS,
  'dirt',
  'ice',
  'snow',
] as const;

export const ONI_MATERIAL_CATEGORY_META: Record<OniBuildMaterialCategory, OniMaterialCategoryMeta> = {
  raw_mineral: {
    id: 'raw_mineral',
    label: '矿物原料',
    defaultMaterialId: 'igneous_rock',
    selectableMaterialIds: RAW_MINERAL_IDS,
  },
  raw_mineral_or_metal: {
    id: 'raw_mineral_or_metal',
    label: '矿物 / 金属矿',
    defaultMaterialId: 'igneous_rock',
    selectableMaterialIds: [...RAW_MINERAL_IDS, ...METAL_ORE_IDS],
  },
  raw_mineral_or_wood: {
    id: 'raw_mineral_or_wood',
    label: '矿物 / 木材',
    defaultMaterialId: 'igneous_rock',
    selectableMaterialIds: [...RAW_MINERAL_IDS, ...WOOD_IDS],
  },
  any_buildable: {
    id: 'any_buildable',
    label: '任意可建固体',
    defaultMaterialId: 'igneous_rock',
    selectableMaterialIds: ANY_BUILDABLE_IDS,
  },
  metal_ore: {
    id: 'metal_ore',
    label: '金属矿石',
    defaultMaterialId: 'iron_ore',
    selectableMaterialIds: METAL_ORE_IDS,
  },
  refined_metal: {
    id: 'refined_metal',
    label: '精炼金属',
    defaultMaterialId: 'gold',
    selectableMaterialIds: REFINED_METAL_IDS,
  },
  steel: {
    id: 'steel',
    label: '钢（固定）',
    defaultMaterialId: 'steel',
    selectableMaterialIds: ['steel'],
  },
  plastic: {
    id: 'plastic',
    label: '塑料',
    defaultMaterialId: 'plastic',
    selectableMaterialIds: PLASTIC_IDS,
  },
  gasket: {
    id: 'gasket',
    label: '垫片（塑料/橡胶）',
    defaultMaterialId: 'plastic',
    selectableMaterialIds: RUBBER_OR_PLASTIC_IDS,
  },
  rubber_or_plastic: {
    id: 'rubber_or_plastic',
    label: '橡胶 / 塑料',
    defaultMaterialId: 'plastic',
    selectableMaterialIds: RUBBER_OR_PLASTIC_IDS,
  },
  rubber: {
    id: 'rubber',
    label: '橡胶',
    defaultMaterialId: 'rubber',
    selectableMaterialIds: ['rubber'],
  },
  glass: {
    id: 'glass',
    label: '透明材料',
    defaultMaterialId: 'glass',
    selectableMaterialIds: GLASS_IDS,
  },
  farmable: {
    id: 'farmable',
    label: '农业土壤',
    defaultMaterialId: 'dirt',
    selectableMaterialIds: FARMABLE_IDS,
  },
  wood: {
    id: 'wood',
    label: '木材',
    defaultMaterialId: 'wood',
    selectableMaterialIds: WOOD_IDS,
  },
  snow: {
    id: 'snow',
    label: '雪',
    defaultMaterialId: 'snow',
    selectableMaterialIds: ['snow'],
  },
  ice: {
    id: 'ice',
    label: '冰',
    defaultMaterialId: 'ice',
    selectableMaterialIds: ICE_IDS,
  },
  ceramic: {
    id: 'ceramic',
    label: '陶瓷',
    defaultMaterialId: 'ceramic',
    selectableMaterialIds: ['ceramic'],
  },
  obsidian: {
    id: 'obsidian',
    label: '黑曜石',
    defaultMaterialId: 'obsidian',
    selectableMaterialIds: ['obsidian'],
  },
  diamond: {
    id: 'diamond',
    label: '钻石',
    defaultMaterialId: 'diamond',
    selectableMaterialIds: ['diamond'],
  },
  lead: {
    id: 'lead',
    label: '铅',
    defaultMaterialId: 'lead',
    selectableMaterialIds: ['lead'],
  },
  sand: {
    id: 'sand',
    label: '沙子',
    defaultMaterialId: 'sand',
    selectableMaterialIds: ['sand'],
  },
  fiber: {
    id: 'fiber',
    label: '纤维',
    defaultMaterialId: 'reed_fiber',
    selectableMaterialIds: FIBER_IDS,
  },
  fossil: {
    id: 'fossil',
    label: '化石',
    defaultMaterialId: 'fossil',
    selectableMaterialIds: FOSSIL_IDS,
  },
  precious_rock: {
    id: 'precious_rock',
    label: '珍贵岩石',
    defaultMaterialId: 'diamond',
    selectableMaterialIds: PRECIOUS_ROCK_IDS,
  },
  none: {
    id: 'none',
    label: '自然地貌 / POI（无需建造）',
    defaultMaterialId: '',
    selectableMaterialIds: [],
  },
};

/** Grouped materials for multi-selection batch material replacement UI */
export const BATCH_MATERIAL_GROUPS: Array<{ label: string; materialIds: readonly string[] }> = [
  { label: '矿物原料（砖块/管道/隔热）', materialIds: RAW_MINERAL_IDS },
  { label: '金属矿石（气闸/水泵/轨道/电线）', materialIds: METAL_ORE_IDS },
  { label: '精炼金属（导线/逻辑/金属砖/汽轮机）', materialIds: REFINED_METAL_IDS },
  { label: '特种材料（玻璃/塑料/土壤/木材）', materialIds: ['glass', 'diamond', 'plastic', 'rubber', 'plastium', 'dirt', 'wood'] },
];

/**
 * Compact verified ONI building construction recipes extracted directly from
 * scratch/decomp_latest/*Config.cs + BuildingLoader.RegisterMassPerUnitOverride("BuildingGasket", 50f).
 * Tuple: [OniBuildMaterialCategory, massKg, optionalUnitCount]
 */
type CompactSlot = readonly [OniBuildMaterialCategory, number] | readonly [OniBuildMaterialCategory, number, number];

export const DECOMP_CONSTRUCTION_BY_PREFAB: Record<string, readonly CompactSlot[]> = {
  AdvancedCraftingTable: [['metal_ore', 200]],
  AdvancedDoctorStation: [['refined_metal', 200]],
  AdvancedResearchCenter: [['metal_ore', 400]],
  AirBorneCritterCondo: [['plastic', 200]],
  AirConditioner: [['metal_ore', 200]],
  AirFilter: [['raw_mineral', 100]],
  AlgaeDistillery: [['metal_ore', 200]],
  AlgaeHabitat: [['farmable', 400]],
  Apothecary: [['metal_ore', 400]],
  ArcadeMachine: [['refined_metal', 400]],
  ArtifactAnalysisStation: [['metal_ore', 800]],
  ArtifactCargoBay: [['refined_metal', 200]],
  AstronautTrainingCenter: [['refined_metal', 800]],
  AutoMiner: [['refined_metal', 200]],
  Battery: [['metal_ore', 200]],
  BatteryMedium: [['metal_ore', 400]],
  BatteryModule: [['metal_ore', 400]],
  BatterySmart: [['refined_metal', 200]],
  BeachChair: [['raw_mineral', 400], ['fiber', 2, 2]],
  Bed: [['raw_mineral_or_wood', 200]],
  BiodieselEngine: [['steel', 200]],
  BiodieselEngineCluster: [['steel', 200]],
  BottleEmptier: [['raw_mineral', 400]],
  BottleEmptierConduitGas: [['refined_metal', 100]],
  BottleEmptierConduitLiquid: [['refined_metal', 100]],
  BottleEmptierGas: [['refined_metal', 100]],
  BunkerDoor: [['steel', 500]],
  BunkerTile: [['steel', 100]],
  CO2Engine: [['metal_ore', 500]],
  CO2Scrubber: [['metal_ore', 100]],
  Campfire: [['metal_ore', 100]],
  Canvas: [['metal_ore', 400], ['fiber', 1, 1]],
  CanvasTall: [['metal_ore', 400], ['fiber', 1, 1]],
  CanvasWide: [['metal_ore', 400], ['fiber', 1, 1]],
  CargoBay: [['raw_mineral', 1000], ['steel', 1000]],
  CargoBayCluster: [['steel', 1000]],
  CarpetTile: [['raw_mineral', 200], ['fiber', 2, 2]],
  CeilingFossilSculpture: [['fossil', 400]],
  CeilingLight: [['metal_ore', 50]],
  Checkpoint: [['refined_metal', 100]],
  ChemicalRefinery: [['refined_metal', 200], ['glass', 100]],
  Chlorinator: [['refined_metal', 800]],
  ClothingAlterationStation: [['refined_metal', 200]],
  ClothingFabricator: [['refined_metal', 200]],
  ClusterTelescope: [['metal_ore', 400]],
  ClusterTelescopeEnclosed: [['metal_ore', 400]],
  CometDetector: [['refined_metal', 25]],
  CommandModule: [['steel', 200]],
  Compost: [['raw_mineral', 800]],
  ContactConductivePipeBridge: [['refined_metal', 100]],
  CookingStation: [['metal_ore', 400]],
  CornerMoulding: [['raw_mineral', 100]],
  CosmicResearchCenter: [['metal_ore', 400]],
  CraftingTable: [['metal_ore', 200]],
  CreatureAirTrap: [['metal_ore', 50]],
  CreatureDeliveryPoint: [['metal_ore', 50]],
  CreatureFeeder: [['metal_ore', 200]],
  CreatureGroundTrap: [['metal_ore', 200]],
  CritterCondo: [['raw_mineral', 200], ['fiber', 10, 10]],
  CritterDropOff: [['metal_ore', 50]],
  CritterPickUp: [['metal_ore', 50]],
  CrownMoulding: [['raw_mineral', 100]],
  DLC1CosmicResearchCenter: [['metal_ore', 400]],
  DataMiner: [['metal_ore', 400]],
  DecontaminationShower: [['metal_ore', 800], ['lead', 100]],
  Deepfryer: [['metal_ore', 400]],
  Desalinator: [['metal_ore', 200]],
  DiamondPress: [['metal_ore', 800]],
  DiningTable: [['metal_ore', 200]],
  DoctorStation: [['raw_mineral', 200]],
  Door: [['metal_ore', 100]],
  EggCracker: [['metal_ore', 50]],
  EggIncubator: [['refined_metal', 200]],
  ElectrobankCharger: [['refined_metal', 100]],
  Electrolyzer: [['metal_ore', 200]],
  EspressoMachine: [['refined_metal', 400]],
  EthanolDistillery: [['metal_ore', 200]],
  ExobaseHeadquarters: [['raw_mineral', 50]],
  ExteriorWall: [['raw_mineral_or_wood', 100]],
  FabricatedWoodMaker: [['metal_ore', 200]],
  FarmStation: [['metal_ore', 400]],
  FarmTile: [['farmable', 100]],
  FertilizerMaker: [['metal_ore', 200]],
  FirePole: [['metal_ore', 100]],
  FishDeliveryPoint: [['metal_ore', 50]],
  FishFeeder: [['metal_ore', 200]],
  FishPickUp: [['metal_ore', 50]],
  FloorLamp: [['metal_ore', 50]],
  FloorSwitch: [['refined_metal', 50]],
  FlowerVase: [['raw_mineral', 50]],
  FlowerVaseHanging: [['metal_ore', 50]],
  FlowerVaseHangingFancy: [['glass', 50]],
  FlowerVaseWall: [['metal_ore', 50]],
  FlushToilet: [['metal_ore', 400]],
  FoodDehydrator: [['refined_metal', 200], ['gasket', 100, 2]],
  FoodRehydrator: [['refined_metal', 100], ['gasket', 50, 1]],
  ForgeTools: [['ceramic', 600], ['refined_metal', 200]],
  FossilSculpture: [['fossil', 400]],
  Gantry: [['steel', 200]],
  GasBottler: [['metal_ore', 400]],
  GasCargoBay: [['steel', 1000]],
  GasCargoBayCluster: [['steel', 1000]],
  GasCargoBaySmall: [['refined_metal', 200]],
  GasConduit: [['raw_mineral_or_metal', 25]],
  GasConduitBridge: [['raw_mineral', 50]],
  GasConduitDiseaseSensor: [['refined_metal', 25], ['plastic', 50]],
  GasConduitElementSensor: [['refined_metal', 25]],
  GasConduitRadiant: [['metal_ore', 25]],
  GasConduitTemperatureSensor: [['refined_metal', 25]],
  GasFilter: [['metal_ore', 50]],
  GasLimitValve: [['refined_metal', 25], ['gasket', 50, 1]],
  GasLogicValve: [['refined_metal', 50]],
  GasMiniPump: [['plastic', 50]],
  GasPermeableMembrane: [['metal_ore', 100]],
  GasPump: [['metal_ore', 50]],
  GasReservoir: [['metal_ore', 400]],
  GasValve: [['metal_ore', 50]],
  GasVent: [['metal_ore', 50]],
  GasVentHighPressure: [['refined_metal', 200], ['gasket', 50, 1]],
  Generator: [['metal_ore', 800]],
  GeneticAnalysisStation: [['metal_ore', 400]],
  GeoTuner: [['refined_metal', 400]],
  GlassCeilingLight: [['glass', 50]],
  GlassExteriorWall: [['glass', 100]],
  GlassForge: [['raw_mineral', 800]],
  GlassTile: [['glass', 100]],
  GourmetCookingStation: [['metal_ore', 400]],
  Grave: [['raw_mineral', 800]],
  GunkEmptier: [['metal_ore', 400]],
  HEPBattery: [['refined_metal', 400]],
  HEPBridgeTile: [['plastic', 200]],
  HEPEngine: [['steel', 500]],
  HabitatModuleMedium: [['metal_ore', 500]],
  HabitatModuleSmall: [['metal_ore', 200]],
  HandSanitizer: [['metal_ore', 100]],
  HighEnergyParticleRedirector: [['raw_mineral', 400]],
  HighEnergyParticleSpawner: [['raw_mineral', 400]],
  HighWattageWire: [['metal_ore', 100]],
  HotTub: [['metal_ore', 200], ['wood', 200]],
  HydrogenEngine: [['steel', 500]],
  HydrogenEngineCluster: [['steel', 500]],
  HydrogenGenerator: [['metal_ore', 800]],
  HydroponicFarm: [['metal_ore', 100]],
  IceCooledFan: [['metal_ore', 400]],
  IceKettle: [['metal_ore', 400]],
  IceMachine: [['metal_ore', 400]],
  IceSculpture: [['ice', 400]],
  InsulatedDoor: [['raw_mineral', 800], ['fiber', 2, 2]],
  InsulatedGasConduit: [['raw_mineral', 400]],
  InsulatedLiquidConduit: [['raw_mineral', 400]],
  InsulationTile: [['raw_mineral', 400]],
  ItemPedestal: [['raw_mineral', 100]],
  JetSuitLocker: [['refined_metal', 200]],
  JetSuitMarker: [['refined_metal', 200]],
  Juicer: [['metal_ore', 400]],
  KeroseneEngine: [['steel', 200]],
  KeroseneEngineCluster: [['steel', 200]],
  KeroseneEngineClusterSmall: [['refined_metal', 200]],
  Kiln: [['metal_ore', 200]],
  KitchenTools: [['refined_metal', 200]],
  Ladder: [['raw_mineral_or_wood', 100]],
  LadderBed: [['refined_metal', 200]],
  LadderFast: [['plastic', 50]],
  LandingBeacon: [['refined_metal', 100]],
  LargeBackwallFarm: [['metal_ore', 100], ['glass', 50]],
  LargeElectrobankDischarger: [['refined_metal', 400]],
  LaunchPad: [['refined_metal', 800]],
  LeadSuitLocker: [['refined_metal', 100]],
  LeadSuitMarker: [['refined_metal', 100]],
  LiquidBottler: [['metal_ore', 400]],
  LiquidCargoBay: [['steel', 1000]],
  LiquidCargoBayCluster: [['steel', 1000]],
  LiquidCargoBaySmall: [['refined_metal', 200]],
  LiquidConditioner: [['metal_ore', 1200]],
  LiquidConduit: [['raw_mineral_or_metal', 100]],
  LiquidConduitBridge: [['raw_mineral', 100]],
  LiquidConduitDiseaseSensor: [['refined_metal', 25], ['plastic', 50]],
  LiquidConduitElementSensor: [['refined_metal', 25]],
  LiquidConduitRadiant: [['refined_metal', 50]],
  LiquidConduitTemperatureSensor: [['refined_metal', 25]],
  LiquidFilter: [['metal_ore', 200]],
  LiquidFuelTank: [['steel', 100]],
  LiquidFuelTankCluster: [['steel', 100]],
  LiquidHeater: [['metal_ore', 400]],
  LiquidLimitValve: [['refined_metal', 25], ['gasket', 50, 1]],
  LiquidLogicValve: [['refined_metal', 50]],
  LiquidMiniPump: [['plastic', 100]],
  LiquidPump: [['metal_ore', 400]],
  LiquidPumpingStation: [['raw_mineral', 400]],
  LiquidReservoir: [['metal_ore', 400]],
  LiquidValve: [['metal_ore', 200]],
  LiquidVent: [['metal_ore', 400]],
  LogicAlarm: [['refined_metal', 25]],
  LogicClusterLocationSensor: [['refined_metal', 25]],
  LogicCounter: [['refined_metal', 25]],
  LogicCritterCountSensor: [['refined_metal', 25]],
  LogicDiseaseSensor: [['refined_metal', 25], ['plastic', 50]],
  LogicDuplicantSensor: [['refined_metal', 25]],
  LogicElementSensorGas: [['refined_metal', 25]],
  LogicElementSensorLiquid: [['refined_metal', 25]],
  LogicGateAND: [['refined_metal', 25]],
  LogicGateBUFFER: [['refined_metal', 25]],
  LogicGateDemultiplexer: [['refined_metal', 25]],
  LogicGateFILTER: [['refined_metal', 25]],
  LogicGateMultiplexer: [['refined_metal', 25]],
  LogicGateNOT: [['refined_metal', 25]],
  LogicGateOR: [['refined_metal', 25]],
  LogicGateXOR: [['refined_metal', 25]],
  LogicHEPSensor: [['refined_metal', 25]],
  LogicHammer: [['refined_metal', 25]],
  LogicInterasteroidReceiver: [['refined_metal', 100]],
  LogicInterasteroidSender: [['refined_metal', 100]],
  LogicLightSensor: [['refined_metal', 25], ['glass', 25]],
  LogicMemory: [['refined_metal', 25]],
  LogicPowerRelay: [['metal_ore', 100]],
  LogicPressureSensorGas: [['refined_metal', 25]],
  LogicPressureSensorLiquid: [['refined_metal', 25]],
  LogicRadiationSensor: [['refined_metal', 25]],
  LogicRibbon: [['refined_metal', 25]],
  LogicRibbonBridge: [['refined_metal', 25]],
  LogicRibbonReader: [['refined_metal', 25]],
  LogicRibbonWriter: [['refined_metal', 25]],
  LogicSwitch: [['refined_metal', 25]],
  LogicTemperatureSensor: [['refined_metal', 25]],
  LogicTimeOfDaySensor: [['refined_metal', 25]],
  LogicTimerSensor: [['refined_metal', 25]],
  LogicWattageSensor: [['refined_metal', 25]],
  LogicWire: [['refined_metal', 5]],
  LogicWireBridge: [['refined_metal', 5]],
  LuxuryBed: [['plastic', 200]],
  ManualGenerator: [['metal_ore', 200]],
  ManualHighEnergyParticleSpawner: [['raw_mineral', 800]],
  ManualPressureDoor: [['metal_ore', 200]],
  MarbleSculpture: [['precious_rock', 400]],
  MassageTable: [['raw_mineral', 200]],
  MassiveHeatSink: [['metal_ore', 800]],
  MechanicalSurfboard: [['metal_ore', 400]],
  MedicalCot: [['raw_mineral', 200]],
  MercuryCeilingLight: [['metal_ore', 200]],
  MeshTile: [['metal_ore', 100]],
  MetalRefinery: [['raw_mineral', 800]],
  MetalSculpture: [['refined_metal', 400]],
  MetalTile: [['refined_metal', 100]],
  MethaneGenerator: [['metal_ore', 800]],
  MicrobeMusher: [['metal_ore', 400]],
  MilkFatSeparator: [['refined_metal', 800]],
  MilkFeeder: [['refined_metal', 400], ['glass', 100]],
  MilkPress: [['raw_mineral', 400]],
  MilkingStation: [['refined_metal', 400], ['gasket', 200, 4]],
  MineralDeoxidizer: [['metal_ore', 200]],
  MiniFridge: [['raw_mineral', 100], ['gasket', 50, 1]],
  MissileFabricator: [['refined_metal', 800]],
  MissileLauncher: [['metal_ore', 400]],
  MissionControl: [['refined_metal', 400]],
  MissionControlCluster: [['refined_metal', 400]],
  ModularLaunchpadPortBridge: [['refined_metal', 200]],
  ModularLaunchpadPortGas: [['refined_metal', 400]],
  ModularLaunchpadPortGasUnloader: [['refined_metal', 400]],
  ModularLaunchpadPortLiquid: [['refined_metal', 400]],
  ModularLaunchpadPortLiquidUnloader: [['refined_metal', 400]],
  ModularLaunchpadPortSolid: [['refined_metal', 400]],
  ModularLaunchpadPortSolidUnloader: [['refined_metal', 400]],
  MonumentBottom: [['steel', 7500], ['obsidian', 2500]],
  MonumentMiddle: [['ceramic', 2500], ['plastic', 2500], ['steel', 5000]],
  MonumentTop: [['glass', 2500], ['diamond', 2500], ['steel', 5000]],
  MultiMinionDiningTable: [['wood', 400]],
  NoseconeBasic: [['refined_metal', 400], ['raw_mineral', 200]],
  NoseconeHarvest: [['refined_metal', 400], ['gasket', 200, 4]],
  NuclearReactor: [['refined_metal', 800]],
  NuclearResearchCenter: [['refined_metal', 400]],
  ObjectDispenser: [['metal_ore', 400]],
  OilChanger: [['metal_ore', 400]],
  OilRefinery: [['metal_ore', 200]],
  OilWellCap: [['refined_metal', 200]],
  OrbitalCargoModule: [['metal_ore', 400]],
  OrbitalResearchCenter: [['plastic', 200]],
  OreScrubber: [['metal_ore', 200]],
  Outhouse: [['raw_mineral_or_wood', 200]],
  OxidizerTank: [['steel', 100]],
  OxidizerTankCluster: [['steel', 100]],
  OxidizerTankLiquid: [['steel', 100]],
  OxidizerTankLiquidCluster: [['steel', 100]],
  OxygenMaskLocker: [['metal_ore', 100]],
  OxygenMaskMarker: [['metal_ore', 100]],
  OxyliteRefinery: [['refined_metal', 800], ['gasket', 100, 2]],
  Oxysconce: [['metal_ore', 25]],
  ParkSign: [['any_buildable', 50]],
  PeatGenerator: [['metal_ore', 800]],
  PetroleumGenerator: [['metal_ore', 800]],
  Phonobox: [['metal_ore', 400]],
  PioneerModule: [['refined_metal', 200]],
  PixelPack: [['glass', 100], ['refined_metal', 25]],
  PlanterBox: [['farmable', 100]],
  PlasticTile: [['plastic', 100]],
  Polymerizer: [['metal_ore', 400]],
  PowerControlStation: [['refined_metal', 200]],
  PowerTransformer: [['refined_metal', 200]],
  PowerTransformerSmall: [['metal_ore', 200]],
  PressureDoor: [['metal_ore', 400]],
  RadiationLight: [['metal_ore', 50]],
  RailGun: [['metal_ore', 400]],
  RailGunPayloadOpener: [['metal_ore', 100]],
  RanchStation: [['metal_ore', 400]],
  RationBox: [['raw_mineral', 400]],
  ReefGenerator: [['metal_ore', 800], ['gasket', 50, 1]],
  Refrigerator: [['raw_mineral', 400]],
  RemoteWorkTerminal: [['metal_ore', 100]],
  RemoteWorkerDock: [['plastic', 400]],
  ResearchArchives: [['raw_mineral', 400], ['fiber', 2, 2]],
  ResearchCenter: [['metal_ore', 400]],
  ResearchClusterModule: [['steel', 1000]],
  ResearchModule: [['steel', 200]],
  ResetSkillsStation: [['metal_ore', 400]],
  RoboPilotCommandModule: [['steel', 200]],
  RoboPilotModule: [['steel', 200]],
  RockCrusher: [['metal_ore', 800]],
  RocketControlStation: [['metal_ore', 100]],
  RocketInteriorGasInput: [['metal_ore', 25]],
  RocketInteriorGasOutput: [['metal_ore', 25]],
  RocketInteriorLiquidInput: [['metal_ore', 25]],
  RocketInteriorLiquidOutput: [['metal_ore', 25]],
  RocketInteriorPowerPlug: [['metal_ore', 25]],
  RocketInteriorSolidInput: [['metal_ore', 25]],
  RocketInteriorSolidOutput: [['metal_ore', 25]],
  RubberMaker: [['refined_metal', 200]],
  RubberTile: [['rubber', 100]],
  RustDeoxidizer: [['metal_ore', 200]],
  SandboxBuilding: [['raw_mineral', 200], ['sand', 800]],
  Sauna: [['metal_ore', 100], ['wood', 100]],
  ScannerModule: [['steel', 350], ['plastic', 1000]],
  ScoutModule: [['metal_ore', 200]],
  Sculpture: [['raw_mineral', 400]],
  ShearingStation: [['metal_ore', 400]],
  Shelf: [['wood', 50]],
  Shower: [['metal_ore', 400]],
  SludgePress: [['raw_mineral', 200]],
  SmallElectrobankDischarger: [['metal_ore', 100]],
  SmallOxidizerTank: [['metal_ore', 200]],
  SmallSculpture: [['raw_mineral', 200]],
  Smoker: [['metal_ore', 400]],
  SnowTile: [['snow', 30]],
  SodaFountain: [['refined_metal', 200]],
  SolarPanel: [['glass', 200]],
  SolarPanelModule: [['glass', 200]],
  SolidBooster: [['steel', 200]],
  SolidCargoBaySmall: [['refined_metal', 200]],
  SolidConduit: [['metal_ore', 100]],
  HighPressureGasConduit: [['steel', 10], ['plastic', 5]],
  HighPressureGasConduitRadiant: [['steel', 30]],
  HighPressureLiquidConduit: [['steel', 10], ['plastic', 5]],
  HighPressureLiquidConduitRadiant: [['steel', 30]],
  LogisticRail: [['metal_ore', 50]],
  HPA_SolidRail: [['steel', 100]],
  HPA_SolidRail_Insulated: [['steel', 125], ['glass', 25]],
  SolidConduitBridge: [['metal_ore', 400]],
  SolidConduitDiseaseSensor: [['refined_metal', 25], ['plastic', 50]],
  SolidConduitElementSensor: [['refined_metal', 25]],
  SolidConduitInbox: [['refined_metal', 200]],
  SolidConduitOutbox: [['metal_ore', 200]],
  SolidConduitTemperatureSensor: [['refined_metal', 25]],
  SolidFilter: [['metal_ore', 50]],
  SolidLimitValve: [['refined_metal', 25], ['gasket', 50, 1]],
  SolidLogicValve: [['refined_metal', 100]],
  SolidTransferArm: [['refined_metal', 200]],
  SolidVent: [['metal_ore', 200]],
  SpaceHeater: [['metal_ore', 400]],
  SpecialCargoBay: [['steel', 1000]],
  SpecialCargoBayCluster: [['refined_metal', 200]],
  SpiceGrinder: [['metal_ore', 400]],
  SteamEngine: [['steel', 2400]],
  SteamEngineCluster: [['refined_metal', 200]],
  SteamTurbine2: [['refined_metal', 800], ['gasket', 200, 4]],
  StorageLocker: [['raw_mineral_or_metal', 400]],
  StorageLockerSmart: [['refined_metal', 200]],
  StorageTile: [['refined_metal', 100], ['glass', 100]],
  SublimationStation: [['metal_ore', 200]],
  SugarEngine: [['metal_ore', 500]],
  SuitFabricator: [['refined_metal', 400]],
  SuitLocker: [['refined_metal', 100]],
  SuitMarker: [['refined_metal', 100]],
  SunLamp: [['refined_metal', 200], ['glass', 50]],
  SupermaterialRefinery: [['metal_ore', 800]],
  SushiBar: [['wood', 400]],
  SweepBotStation: [['refined_metal', 100]],
  Switch: [['metal_ore', 100]],
  Telephone: [['metal_ore', 400]],
  Telescope: [['metal_ore', 400]],
  ThermalBlock: [['any_buildable', 800]],
  Tile: [['raw_mineral', 200]],
  TouristModule: [['steel', 200]],
  Trampoline: [['refined_metal', 200], ['rubber', 100]],
  TravelTube: [['plastic', 50]],
  TravelTubeEntrance: [['refined_metal', 800]],
  TravelTubeWallBridge: [['plastic', 100]],
  UnderwaterBreathingStation: [['metal_ore', 100]],
  UnderwaterCritterCondo: [['plastic', 200]],
  UnderwaterMilkFeeder: [['refined_metal', 200], ['glass', 50]],
  UnderwaterMilkingStation: [['refined_metal', 400], ['gasket', 200, 4]],
  UnderwaterRanchStation: [['metal_ore', 400]],
  UnderwaterShearingStation: [['refined_metal', 400]],
  UnderwaterVentDrill: [['refined_metal', 400], ['gasket', 50, 1]],
  UraniumCentrifuge: [['refined_metal', 800], ['gasket', 100, 2]],
  VerticalWindTunnel: [['plastic', 1200]],
  WallToilet: [['metal_ore', 100], ['gasket', 100, 2]],
  WashBasin: [['raw_mineral_or_metal', 50]],
  WashSink: [['metal_ore', 400]],
  WaterCooler: [['raw_mineral', 400]],
  WaterPurifier: [['metal_ore', 200]],
  WaterTrap: [['metal_ore', 200]],
  WideFarmTile: [['metal_ore', 200], ['glass', 100]],
  Wire: [['metal_ore', 25]],
  WireBridge: [['metal_ore', 25]],
  WireBridgeHighWattage: [['metal_ore', 200]],
  WireRefined: [['refined_metal', 25]],
  WireRefinedBridge: [['refined_metal', 25]],
  WireRefinedBridgeHighWattage: [['refined_metal', 100]],
  WireRefinedHighWattage: [['refined_metal', 100]],
  WireRubber: [['refined_metal', 25], ['rubber_or_plastic', 10]],
  WireRubberBridge: [['refined_metal', 25], ['rubber_or_plastic', 10]],
  WoodGasGenerator: [['metal_ore', 800]],
  WoodSculpture: [['wood', 400]],
  WoodTile: [['wood', 200]],
  WoodenDoor: [['wood', 100]],
  WorkshopTools: [['metal_ore', 400], ['wood', 100]],
};

/**
 * Explicit default-material overrides requested by engineering conventions:
 * - LiquidConditioner (液温调节器 / Thermo Aquatuner) defaults to Steel (钢) for +200°C overheat safety.
 */
export const PRIMARY_DEFAULT_MATERIAL_BY_PREFAB: Record<string, string> = {
  LiquidConditioner: 'steel',
};

export const PRIMARY_DEFAULT_MATERIAL_BY_DEF_ID: Record<string, string> = {
  thermo_aquatuner: 'steel',
};

/** Natural POI / world terrain prefabs that are not built by duplicants (0 kg BOM) */
const NON_BUILDABLE_DEF_IDS = new Set<string>([
  'natural_tile',
  'neutronium',
  'metal_volcano',
  'experiment_52b',
]);

const NON_BUILDABLE_PREFABS = new Set<string>([
  'NaturalTile',
  'Unobtanium',
  'SapTree',
  'GeyserGeneric_molten_copper',
]);

/** Synthetic / non-vanilla Blueprint defs without a standard Config.cs */
const FALLBACK_SLOTS_BY_DEF_ID: Record<string, readonly CompactSlot[]> = {
  glass_drywall: [['glass', 100]],
  steam_condenser_cycle: [
    ['refined_metal', 800],
    ['gasket', 200, 4],
  ],
  thermal_liquid_boiler: [['steel', 2000]],
  thermal_gas_condenser: [['steel', 1600]],
  thermal_organic_phase: [['refined_metal', 200]],
  thermal_metal_melter: [['steel', 4000]],
  thermal_ice_melter: [['metal_ore', 400]],
  thermal_cryo_melter: [['metal_ore', 400]],
};

/** Conduit variant -> ONI game prefab ID */
export const CONDUIT_VARIANT_PREFAB_MAP: Record<ConduitVariantId, string> = {
  liquid_pipe: 'LiquidConduit',
  insulated_liquid_pipe: 'InsulatedLiquidConduit',
  radiant_liquid_pipe: 'LiquidConduitRadiant',
  hp_liquid_pipe: 'HighPressureLiquidConduit',
  hp_radiant_liquid_pipe: 'HighPressureLiquidConduitRadiant',
  gas_pipe: 'GasConduit',
  insulated_gas_pipe: 'InsulatedGasConduit',
  radiant_gas_pipe: 'GasConduitRadiant',
  hp_gas_pipe: 'HighPressureGasConduit',
  hp_radiant_gas_pipe: 'HighPressureGasConduitRadiant',
  wire_1kw: 'Wire',
  wire_2kw: 'WireRefined',
  wire_4kw_insulated: 'WireRubber',
  heavi_20kw: 'HighWattageWire',
  heavi_50kw: 'WireRefinedHighWattage',
  logic_wire: 'LogicWire',
  logic_ribbon: 'LogicRibbon',
  conveyor_rail: 'SolidConduit',
  logistic_rail: 'LogisticRail',
  hpa_solid_rail: 'HPA_SolidRail',
  hpa_solid_rail_insulated: 'HPA_SolidRail_Insulated',
};

function materializeSlots(
  rawSlots: readonly CompactSlot[],
  primaryDefaultOverride?: string,
): BlueprintConstructionSlot[] {
  return rawSlots.map((slot, idx) => {
    const [category, massKg, unitCount] = slot;
    const meta = ONI_MATERIAL_CATEGORY_META[category];
    const defaultMaterialId =
      idx === 0 && primaryDefaultOverride ? primaryDefaultOverride : meta.defaultMaterialId;
    const unitLabel =
      category === 'gasket'
        ? '个垫片'
        : category === 'fiber'
          ? '单位'
          : undefined;
    return {
      category,
      massKg,
      defaultMaterialId,
      ...(unitCount !== undefined ? { unitCount, unitLabel } : {}),
    };
  });
}

/** Infer a sensible ONI category for any future/MOD building not in DECOMP_CONSTRUCTION_BY_PREFAB */
function inferFallbackCategoryFromMaterial(matId?: string): OniBuildMaterialCategory {
  if (!matId) return 'metal_ore';
  if (matId === 'steel') return 'steel';
  if (matId === 'glass' || matId === 'diamond') return 'glass';
  if (matId === 'plastic' || matId === 'plastium') return 'plastic';
  if (matId === 'rubber') return 'rubber';
  if (matId === 'wood' || matId === 'plywood' || matId === 'gum_wood') return 'wood';
  if (matId === 'snow') return 'snow';
  if (matId === 'ice') return 'ice';
  if (matId === 'dirt' || matId === 'clay' || matId === 'sand') return 'farmable';
  if (matId === 'refined_metal' || (REFINED_METAL_IDS as readonly string[]).includes(matId)) {
    return 'refined_metal';
  }
  if ((METAL_ORE_IDS as readonly string[]).includes(matId)) return 'metal_ore';
  return 'raw_mineral';
}

export interface ResolvedBlueprintConstruction {
  materialCategory: OniBuildMaterialCategory;
  defaultMaterialId: string;
  buildCostKg: number;
  constructionSlots: BlueprintConstructionSlot[];
}

export function resolveBuildingConstruction(def: BlueprintBuildingDef): ResolvedBlueprintConstruction {
  if (
    def.materialCategory === 'none' ||
    Boolean(def.geyserId) ||
    NON_BUILDABLE_DEF_IDS.has(def.id) ||
    (def.gamePrefabId && NON_BUILDABLE_PREFABS.has(def.gamePrefabId))
  ) {
    return {
      materialCategory: 'none',
      defaultMaterialId: '',
      buildCostKg: 0,
      constructionSlots: [],
    };
  }

  const primaryOverride =
    PRIMARY_DEFAULT_MATERIAL_BY_DEF_ID[def.id] ||
    (def.gamePrefabId ? PRIMARY_DEFAULT_MATERIAL_BY_PREFAB[def.gamePrefabId] : undefined);

  const rawSlots =
    (def.gamePrefabId && DECOMP_CONSTRUCTION_BY_PREFAB[def.gamePrefabId]) ||
    FALLBACK_SLOTS_BY_DEF_ID[def.id];

  if (rawSlots && rawSlots.length > 0) {
    const slots = materializeSlots(rawSlots, primaryOverride);
    const totalKg = slots.reduce((s, slot) => s + slot.massKg, 0);
    return {
      materialCategory: slots[0].category,
      defaultMaterialId: slots[0].defaultMaterialId,
      buildCostKg: totalKg,
      constructionSlots: slots,
    };
  }

  // Fallback for MOD / custom buildings (e.g. Industrial Revolution)
  const fallbackCat = inferFallbackCategoryFromMaterial(def.defaultMaterialId);
  const meta = ONI_MATERIAL_CATEGORY_META[fallbackCat];
  const fallbackMass = def.buildCostKg ?? def.width * def.height * 100;
  const fallbackDefault = primaryOverride || meta.defaultMaterialId;
  const slots: BlueprintConstructionSlot[] =
    fallbackMass > 0
      ? [{ category: fallbackCat, massKg: fallbackMass, defaultMaterialId: fallbackDefault }]
      : [];
  return {
    materialCategory: fallbackCat,
    defaultMaterialId: fallbackDefault,
    buildCostKg: fallbackMass,
    constructionSlots: slots,
  };
}

export function applyBlueprintConstruction(def: BlueprintBuildingDef): BlueprintBuildingDef {
  const resolved = resolveBuildingConstruction(def);
  return {
    ...def,
    materialCategory: resolved.materialCategory,
    defaultMaterialId: resolved.defaultMaterialId,
    buildCostKg: resolved.buildCostKg,
    constructionSlots: resolved.constructionSlots,
  };
}

export interface ResolvedConduitConstruction {
  materialCategory: OniBuildMaterialCategory;
  defaultMaterialId: string;
  massPerTileKg: number;
  slots: BlueprintConstructionSlot[];
}

export function resolveConduitConstruction(variant: ConduitVariantId): ResolvedConduitConstruction {
  const prefab = CONDUIT_VARIANT_PREFAB_MAP[variant];
  const rawSlots = DECOMP_CONSTRUCTION_BY_PREFAB[prefab];
  if (rawSlots && rawSlots.length > 0) {
    const slots = materializeSlots(rawSlots);
    const totalKg = slots.reduce((s, slot) => s + slot.massKg, 0);
    return {
      materialCategory: slots[0].category,
      defaultMaterialId: slots[0].defaultMaterialId,
      massPerTileKg: totalKg,
      slots,
    };
  }
  return {
    materialCategory: 'raw_mineral',
    defaultMaterialId: 'igneous_rock',
    massPerTileKg: 100,
    slots: [{ category: 'raw_mineral', massKg: 100, defaultMaterialId: 'igneous_rock' }],
  };
}

export function isMaterialAllowedForCategory(
  materialId: string | undefined,
  category: OniBuildMaterialCategory,
): boolean {
  if (!materialId || category === 'none') return false;
  const meta = ONI_MATERIAL_CATEGORY_META[category];
  return (meta.selectableMaterialIds as readonly string[]).includes(materialId);
}

/**
 * Returns the effective primary material ID for a building/conduit instance.
 * Legacy/generic ('refined_metal') or incompatible overrides (e.g. 'copper' on an Insulated Tile
 * or 'iron' on a Conveyor Rail) cleanly fall back to the verified category default.
 */
export function resolveEffectivePrimaryMaterialId(
  requestedMaterialId: string | undefined,
  category: OniBuildMaterialCategory,
  defaultMaterialId: string,
): string {
  if (category === 'none') return '';
  if (!requestedMaterialId || requestedMaterialId === 'refined_metal') {
    return defaultMaterialId;
  }
  if (isMaterialAllowedForCategory(requestedMaterialId, category)) {
    return requestedMaterialId;
  }
  return defaultMaterialId;
}

/**
 * Returns selectable material IDs for a building's ONI material category,
 * filtered to materials available in the active DLC catalog (always ensuring the default is included).
 */
export function getSelectableMaterialsForCategory(
  category: OniBuildMaterialCategory,
  enabledDlcs?: DlcId[],
  defaultMaterialId?: string,
): string[] {
  if (category === 'none') return [];
  const meta = ONI_MATERIAL_CATEGORY_META[category];
  const matMap = getActiveMaterialMap(enabledDlcs);
  const out: string[] = [];
  const pushUnique = (id: string) => {
    if (!id || out.includes(id)) return;
    if (matMap[id]) out.push(id);
  };
  if (defaultMaterialId) pushUnique(defaultMaterialId);
  for (const id of meta.selectableMaterialIds) {
    pushUnique(id);
  }
  return out;
}

export interface MaterialBuildBonusInfo {
  /** Overheat temperature modifier in °C (from LegacyModMain.cs) */
  overheatModC: number;
  /** Decor multiplier bonus in % (e.g. 50 means +50%, from LegacyModMain.cs) */
  decorPct: number;
  /** Concise thermal conductivity / specialty highlight */
  shortTags: string[];
  /** Compact one-line summary for dropdown option hints */
  optionHint: string;
  /** Full compact summary for small text below the selector */
  detailLine: string;
}

/** Exact LegacyModMain.cs overheat (°C) and decor (fractional multiplier) modifiers. */
const ELEMENT_BUILD_MODIFIERS: Record<string, { overheat?: number; decor?: number; note?: string }> = {
  insulation: { overheat: 200, note: '极限绝热' },
  ceramic: { overheat: 200, decor: 20, note: '优质绝热' },
  steel: { overheat: 200, note: '高强耐热' },
  niobium: { overheat: 500, decor: 50, note: '太空合金' },
  iridium: { overheat: 500, decor: 20, note: '极高导热' },
  thermium: { overheat: 900, note: '极限导热/耐热' },
  plastium: { overheat: 900, note: '耐高温塑料' },
  diamond: { overheat: 200, decor: 100, note: '透光高导热' },
  pearl: { decor: 50, note: '透光偏绝热' },
  glass: { note: '基础透光' },
  amber: { note: '低温易熔' },
  gold: { overheat: 50, decor: 50 },
  copper: { overheat: 50, decor: 20 },
  iron: { overheat: 50 },
  tungsten: { overheat: 50, note: '极高熔点' },
  aluminum: { note: '超高导热' },
  cobalt: { note: '高导热' },
  nickel: { note: '较高导热' },
  lead: { overheat: -20, note: '易过热慎用' },
  gold_amalgam: { overheat: 50, decor: 10 },
  copper_ore: { decor: 10 },
  aluminum_ore: { note: '高导热矿石' },
  granite: { overheat: 15, decor: 20, note: '导热偏高' },
  igneous_rock: { overheat: 15, note: '均衡绝热' },
  obsidian: { overheat: 15, note: '极高熔点' },
  sandstone: { decor: 10 },
  mafic_rock: { note: '绝热佳' },
  coquina: { note: '水生基础岩' },
  wood: { decor: 50, note: '绝热' },
  dirt: { overheat: -10 },
};

export function getMaterialBuildBonusInfo(
  materialId: string | undefined,
  enabledDlcs?: DlcId[],
): MaterialBuildBonusInfo | null {
  if (!materialId) return null;
  const matMap = getActiveMaterialMap(enabledDlcs);
  const mat = matMap[materialId];
  const mod = ELEMENT_BUILD_MODIFIERS[materialId];
  const overheatModC = mod?.overheat ?? 0;
  const decorPct = mod?.decor ?? 0;
  const shortTags: string[] = [];
  if (overheatModC !== 0) {
    shortTags.push(`过热 ${overheatModC > 0 ? '+' : ''}${overheatModC}°C`);
  }
  if (decorPct !== 0) {
    shortTags.push(`装饰 +${decorPct}%`);
  }
  const tc = mat?.tc;
  const detailParts = [...shortTags];
  if (typeof tc === 'number' && Number.isFinite(tc)) {
    const tcStr = tc < 0.01 ? tc.toFixed(5) : tc < 1 ? tc.toFixed(2) : tc >= 20 ? String(Math.round(tc)) : tc.toFixed(1).replace(/\.0$/, '');
    detailParts.push(`导热 ${tcStr}`);
  }
  if (mod?.note) {
    detailParts.push(mod.note);
  }
  const optionParts = [...shortTags];
  if (optionParts.length === 0 && mod?.note) optionParts.push(mod.note);
  return {
    overheatModC,
    decorPct,
    shortTags,
    optionHint: optionParts.join(' · '),
    detailLine: detailParts.join(' · '),
  };
}

/**
 * Resolve effective material ID for any construction slot (index 0 = primary, 1+ = secondary).
 * Falls back cleanly: materialIds[slotIndex] -> (slotIndex === 0 ? materialId : undefined) -> slot.defaultMaterialId.
 */
export function resolveEffectiveSlotMaterialId(
  inst: { materialId?: string; materialIds?: readonly string[] } | null | undefined,
  slotIndex: number,
  slot: BlueprintConstructionSlot,
): string {
  if (slot.category === 'none') return '';
  const slotOverride = inst?.materialIds?.[slotIndex];
  const requested =
    slotOverride !== undefined && slotOverride !== ''
      ? slotOverride
      : slotIndex === 0
        ? inst?.materialId
        : undefined;
  return resolveEffectivePrimaryMaterialId(requested, slot.category, slot.defaultMaterialId);
}

/** Resolve all construction slot material IDs for a building instance. */
export function resolveBuildingMaterialIds(
  inst: { materialId?: string; materialIds?: readonly string[] } | null | undefined,
  slots: readonly BlueprintConstructionSlot[],
): string[] {
  return slots.map((slot, idx) => resolveEffectiveSlotMaterialId(inst, idx, slot));
}

/**
 * Produce an immutable patch updating a specific construction slot's material while
 * keeping legacy `materialId` (slot 0) and `materialIds` strictly in sync.
 */
export function patchBuildingSlotMaterial(
  inst: { materialId?: string; materialIds?: readonly string[] },
  slots: readonly BlueprintConstructionSlot[],
  slotIndex: number,
  nextMaterialId: string,
): { materialId?: string; materialIds?: string[] } {
  if (slotIndex < 0 || slotIndex >= slots.length) return {};
  const nextArr = resolveBuildingMaterialIds(inst, slots);
  nextArr[slotIndex] = nextMaterialId;
  return {
    materialId: nextArr[0],
    materialIds: slots.length > 1 ? nextArr : undefined,
  };
}

/** Format a compact Chinese recipe summary for Building Properties / Mobile Sheet */
export function formatConstructionRecipeSummary(
  slots: readonly BlueprintConstructionSlot[],
  primaryMaterialId: string | undefined,
  matMap: Record<string, MaterialItem>,
  materialIds?: readonly string[],
): string {
  if (!slots || slots.length === 0) return '自然地貌 / POI（无需建造材料）';
  return slots
    .map((slot, idx) => {
      const matId = resolveEffectiveSlotMaterialId(
        { materialId: primaryMaterialId, materialIds },
        idx,
        slot,
      );
      const matName = matMap[matId]?.name || matId;
      const massText =
        slot.category === 'fiber' && slot.unitCount
          ? `${slot.unitCount} ${slot.unitLabel || '单位'}`
          : slot.massKg >= 1000
            ? `${(slot.massKg / 1000).toFixed(slot.massKg % 1000 === 0 ? 0 : 2)} t`
            : `${slot.massKg} kg`;
      const unitHint =
        slot.category === 'gasket' && slot.unitCount
          ? `（${slot.unitCount}${slot.unitLabel || '个'}）`
          : '';
      return `${massText} ${matName}${unitHint}`;
    })
    .join(' + ');
}
