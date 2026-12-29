import type { DlcId } from './oni';

export type BlueprintOverlay =
  | 'all'
  | 'room'
  | 'gas_env'
  | 'liquid'
  | 'gas'
  | 'power'
  | 'automation'
  | 'conveyor';

export type BlueprintTool =
  | 'select'
  | 'place'
  | 'conduit'
  | 'liquid_paint'
  | 'gas_paint'
  | 'plant_place'
  | 'critter_place'
  | 'erase'
  | 'disconnect'
  | 'eyedropper'
  | 'measure'
  | 'note_place'
  | 'paste'
  | 'copy_settings'
  | 'pan';

export type BlueprintRotation = 0 | 90 | 180 | 270;

export type BlueprintBuildRule =
  | 'Anywhere'
  | 'OnFloor'
  | 'OnCeiling'
  | 'OnWall'
  | 'OnBackWall'
  | 'InCorner'
  | 'Tile'
  | 'Backwall'
  | 'OnFloorOrWall'
  | 'OnFoundationRotatable'
  | 'BuildingAttachPoint'
  | 'NotInTiles'
  | 'Conduit'
  | 'WireBridge'
  | 'LogicBridge'
  | 'HighWattBridgeTile'
  | 'WallFloor'
  | 'NoLiquidConduitAtOrigin'
  | 'OnFloorOrBuildingAttachPoint'
  | 'OnRocketEnvelope';

export type BlueprintCategory =
  | 'structure'
  | 'geysers'
  | 'liquid_brush'
  | 'oxygen'
  | 'power'
  | 'plumbing'
  | 'ventilation'
  | 'refining'
  | 'thermal'
  | 'ranching_farm'
  | 'food'
  | 'automation'
  | 'shipping'
  | 'living_science'
  | 'medical'
  | 'decor'
  | 'rocketry'
  | 'rocket_modules';

export type ConduitLayerType =
  | 'liquid'
  | 'gas'
  | 'power'
  | 'automation'
  | 'conveyor';

export type WireTierId =
  | 'wire_1kw'
  | 'wire_2kw'
  | 'wire_4kw_insulated'
  | 'heavi_20kw'
  | 'heavi_50kw';

export type ConduitVariantId =
  | 'liquid_pipe'
  | 'insulated_liquid_pipe'
  | 'radiant_liquid_pipe'
  | 'hp_liquid_pipe'
  | 'hp_radiant_liquid_pipe'
  | 'gas_pipe'
  | 'insulated_gas_pipe'
  | 'radiant_gas_pipe'
  | 'hp_gas_pipe'
  | 'hp_radiant_gas_pipe'
  | WireTierId
  | 'logic_wire'
  | 'logic_ribbon'
  | 'conveyor_rail'
  | 'logistic_rail'
  | 'hpa_solid_rail'
  | 'hpa_solid_rail_insulated';

export type BlueprintPortKind =
  | 'liquid_in'
  | 'liquid_out'
  | 'gas_in'
  | 'gas_out'
  | 'power_in'
  | 'power_out'
  | 'power_joint'
  | 'logic_in'
  | 'logic_out'
  | 'logic_reset'
  | 'conveyor_in'
  | 'conveyor_out';

export interface BlueprintPortDef {
  /** Offset X relative to top-left of unrotated building footprint (0..width-1) */
  dx: number;
  /** Offset Y relative to top-left of unrotated building footprint (0..height-1) */
  dy: number;
  kind: BlueprintPortKind;
  label?: string;
}

export type BlueprintRoomTag =
  | 'ranch_station'
  | 'critter_drop'
  | 'farm_station'
  | 'power_station'
  | 'power_gen'
  | 'bed'
  | 'comfy_bed'
  | 'mess_table'
  | 'rec_building'
  | 'toilet'
  | 'sink'
  | 'kitchen_station'
  | 'industrial'
  | 'light'
  | 'decor';

export type BlueprintObjectLayer =
  | 'building'
  | 'tile'
  | 'door'
  | 'backwall'
  | 'bridge_liquid'
  | 'bridge_gas'
  | 'bridge_power'
  | 'bridge_automation'
  | 'bridge_conveyor'
  | 'logic_node'
  | 'pipe_sensor_liquid'
  | 'pipe_sensor_gas'
  | 'pipe_sensor_conveyor';

export type OniBuildMaterialCategory =
  | 'raw_mineral'
  | 'raw_mineral_or_metal'
  | 'raw_mineral_or_wood'
  | 'any_buildable'
  | 'metal_ore'
  | 'refined_metal'
  | 'steel'
  | 'plastic'
  | 'gasket'
  | 'rubber_or_plastic'
  | 'rubber'
  | 'glass'
  | 'farmable'
  | 'wood'
  | 'snow'
  | 'ice'
  | 'ceramic'
  | 'obsidian'
  | 'diamond'
  | 'lead'
  | 'sand'
  | 'fiber'
  | 'fossil'
  | 'precious_rock'
  | 'none';

export interface BlueprintConstructionSlot {
  /** Real ONI material category from BuildingDef.MaterialCategory */
  category: OniBuildMaterialCategory;
  /** Effective construction mass in kg (gasket units multiplied by 50 kg/unit per BuildingLoader) */
  massKg: number;
  /** Default material ID applying project defaults (火成岩 / 铁矿 / 精炼金属 / 液冷机钢) */
  defaultMaterialId: string;
  /** Optional unit count for unit-based materials (e.g. 4 gaskets, 2 reed fibers) */
  unitCount?: number;
  /** Optional display unit suffix (e.g. '个垫片', '单位纤维') */
  unitLabel?: string;
}

export interface BlueprintBuildingDef {
  id: string;
  name: string;
  enName: string;
  category: BlueprintCategory;
  dlc: DlcId;
  /** Real ONI footprint width in tiles (unrotated) */
  width: number;
  /** Real ONI footprint height in tiles (unrotated) */
  height: number;
  /** Real ONI placement constraint rule */
  buildRule: BlueprintBuildRule;
  /** Object collision & overlay layer */
  objectLayer: BlueprintObjectLayer;
  /** Optional relative cells [dx, dy] that behave as solid floor/wall tiles (e.g. Steam Turbine bottom row) */
  solidOffsets?: Array<[number, number]>;
  /** True if the entire footprint is solid (blocks liquids & duplicants, acts as room boundary) */
  isSolidTile?: boolean;
  /** True if acts as an ONI room boundary (solid tiles, airflow/mesh tiles, doors, joint plates) */
  isRoomBoundary?: boolean;
  /** True if liquids can occupy the same cells (mesh tiles, pneumatic doors, pumps, sensors, submerged gear) */
  isLiquidPassable?: boolean;
  /** True if buildings can be placed on top of this (e.g. tiles/doors support buildings above) */
  providesFloorSupport?: boolean;
  /** True if bridge middle cells allow overlapping other bridges/pipes cleanly */
  isBridge?: boolean;
  /** Allowed rotation steps */
  rotatable?: boolean;
  /** Supports horizontal flip (F key) */
  flippable?: boolean;
  /** White/Green/Power/Logic/Conveyor ports relative to top-left (dx, dy) */
  ports: BlueprintPortDef[];
  /** Positive = consumes W, Negative = generates W */
  powerW?: number;
  /** For power transformers: max transfer wattage (1000 or 4000) */
  transformerCapW?: number;
  /** For auto-sweeper: Chebyshev reach radius in tiles (4 => 9x9 area) */
  sweepRadius?: number;
  /** Construction mass in kg for BOM estimation (sum of all real ONI construction slots) */
  buildCostKg?: number;
  /** Default build material ID (primary slot) */
  defaultMaterialId?: string;
  /** Real ONI primary construction material category */
  materialCategory?: OniBuildMaterialCategory;
  /** Full multi-material ONI construction recipe slots (primary + secondary materials) */
  constructionSlots?: BlueprintConstructionSlot[];
  /** Linked catalog building recipe ID (for Workbench 6-stage sync) */
  catalogBuildingId?: string;
  /** Linked catalog machineGroup ID (for multi-recipe switching) */
  catalogGroupId?: string;
  /** Explicit icon key matching shared/icons-index.json (e.g. 'buildings/electrolyzer') */
  iconKey?: string;
  /** ONI Unity prefab ID to assist future real-sprite matching */
  gamePrefabId?: string;
  /** Accent hex color for schematic CAD fallback when sprite is not yet exported */
  schematicColor?: string;
  /** Short 2-4 char label for compact schematic rendering */
  shortLabel?: string;
  /** Semantic tags for ONI room classification */
  roomTags?: BlueprintRoomTag[];
  /** Linked geyser spec ID in shared/catalog.json (for geyser/volcano natural POIs) */
  geyserId?: string;
  /** Primary eruption/sample cell offset in Web top-left coords (verified from Geyser.cs / EntityTemplates.GenerateOffsets) */
  eruptionOffset?: { dx: number; dy: number };
  /** Max pressure threshold (kg) before emitter blocks (overpressure) */
  eruptionMaxPressureKg?: number;
  /** Sim ElementEmitter.emitRange (generic geysers use emitRange = 2) */
  emitRange?: number;
  /** Additional spout/attach offsets in Web top-left coords (e.g. UnderwaterVent sulfur drop, OilWell/Reef attach point) */
  secondarySpoutOffsets?: Array<{
    dx: number;
    dy: number;
    kind: 'solid_drop' | 'attach_point';
    label: string;
  }>;
  /** Width of auto-placed Neutronium foundation beneath this geyser (default 4) */
  neutroniumBaseWidth?: number;
  /** Short engineering note */
  note?: string;
}

export interface BlueprintModOriginalData {
  selectedElements?: number[];
  orientation?: number;
  flags?: number;
  buildingData?: Array<{ Key: string; Value: Record<string, unknown> }>;
  width?: number;
  height?: number;
}

export interface BlueprintRecipeQueueItem {
  id: string;
  /** Linked catalog building recipe ID */
  catalogBuildingId: string;
  /** 'forever' = continuous ∞ loop; 'count' = fixed batch target N */
  mode: 'forever' | 'count';
  /** Target batch count when mode === 'count' (integer >= 1) */
  count: number;
  /** Whether this queue item is active (defaults to true) */
  enabled?: boolean;
}

export interface BlueprintCopySettingsScope {
  materials: boolean;
  recipes: boolean;
  automation: boolean;
  storage: boolean;
  plant: boolean;
  door: boolean;
}

export interface BlueprintBuildingInstance {
  uid: string;
  defId: string;
  /** Active catalog recipe ID if this building supports multiple recipes */
  catalogBuildingId?: string;
  /** Optional multi-recipe queue (ONI ComplexFabricator style: product-grouped, multi-recipe, count or forever) */
  recipeQueue?: BlueprintRecipeQueueItem[];
  /** Top-left grid X coordinate */
  x: number;
  /** Top-left grid Y coordinate */
  y: number;
  rotation: BlueprintRotation;
  flippedX?: boolean;
  /** For doors only: true renders the door in its retracted open state */
  isOpen?: boolean;
  materialId?: string;
  /** Optional per-slot construction material IDs (index 0 mirrors materialId; index 1+ for secondary slots) */
  materialIds?: string[];
  note?: string;
  /** Optional ONI seed prefab ID assigned to a planter/farm tile/flower vase (SingleEntityReceptacle.requestedEntityTag) */
  plantedSeedId?: string;
  /** Optional ONI additional filter tag (e.g. 'ForestTree_Original' or mutant subspecies ID) */
  plantedFilterTag?: string;
  /** Optional ONI SingleEntityReceptacle.autoReplaceEntity flag */
  autoReplacePlant?: boolean;
  /** Optional bound GeyserInstance.instanceId from global geyser calculator or linked module */
  boundGeyserInstanceId?: string;
  /** Optional ONI TreeFilterable.acceptedTagSet leaf item/element Tags (for conveyor loader, storage bin, etc.) */
  storageFilterTags?: string[];
  /** Optional ONI Automatable.automationOnly flag (loader default true; false = allow manual duplicant loading) */
  automationOnly?: boolean;
  /** Optional ONI Storage.onlyFetchMarkedItems flag (sweep only) */
  onlyFetchMarkedItems?: boolean;
  /** Optional raw prefab ID when keeping an unknown/3rd-party Mod building placeholder */
  modPrefabId?: string;
  /** Preserved raw BlueprintsV2 metadata/buildingData for lossless round-trip export */
  modOriginal?: BlueprintModOriginalData;
}

export interface BlueprintBackwallCell {
  defId: 'drywall' | 'glass_drywall' | 'tempshift_plate' | 'pixel_pack';
  materialId?: string;
}

export type LiquidFillLevel = 'drop' | 'half' | 'full';

export interface BlueprintLiquidCell {
  materialId: string;
  /** Mass in kg (e.g. 0.03 for 30g drop lock, 300 for T-lock, 1000 for full pool) */
  massKg: number;
  fillLevel: LiquidFillLevel;
}

export interface BlueprintGasCell {
  materialId: string;
  /** Mass in kg (e.g. 1.5 for 1.5kg oxygen, 2.0 for 2kg hydrogen) */
  massKg: number;
}

/** 4-bit NESW connection bitmask: N=1, E=2, S=4, W=8 */
export const DIR_N = 1;
export const DIR_E = 2;
export const DIR_S = 4;
export const DIR_W = 8;

export interface BlueprintConduitCell {
  variant: ConduitVariantId;
  materialId?: string;
  /** Explicit 4-bit NESW connection mask (allows disconnecting adjacent parallel lines) */
  connections: number;
}

export interface BlueprintPlantInstance {
  uid: string;
  plantId: string;
  /** Grid X coordinate */
  x: number;
  /** Grid Y coordinate (bottom-aligned for upright plants, top-aligned for hanging plants) */
  y: number;
  /** True for ceiling-hanging plants like Lura Plant / Pincha Pepperplant */
  hanging?: boolean;
  /** Optional wild vs domestic preview flag */
  wild?: boolean;
  note?: string;
}

export interface BlueprintCritterInstance {
  uid: string;
  critterId: string;
  /** Grid X coordinate */
  x: number;
  /** Grid Y coordinate */
  y: number;
  flippedX?: boolean;
  note?: string;
}

export type BlueprintNoteColor = 'cyan' | 'amber' | 'emerald' | 'rose' | 'violet' | 'slate';

export type BlueprintNoteSymbol =
  | 'info'
  | 'warn'
  | 'question'
  | 'arrow_u'
  | 'arrow_d'
  | 'arrow_l'
  | 'arrow_r'
  | 'arrow_ul'
  | 'arrow_ur'
  | 'arrow_dl'
  | 'arrow_dr'
  | 'num_0'
  | 'num_1'
  | 'num_2'
  | 'num_3'
  | 'num_4'
  | 'num_5'
  | 'num_6'
  | 'num_7'
  | 'num_8'
  | 'num_9';

export interface BlueprintNoteInstance {
  uid: string;
  /** Grid X anchor coordinate */
  x: number;
  /** Grid Y anchor coordinate */
  y: number;
  /** Optional note title (synced with BlueprintsV2 TextNote.title) */
  title?: string;
  /** Text label rendered on canvas */
  text: string;
  /** Accent color tag */
  color?: BlueprintNoteColor;
  /** Optional icon symbol (synced with BlueprintsV2 TextNote.symbol) */
  symbol?: BlueprintNoteSymbol;
}

export type BlueprintPresetCategory =
  | 'oxygen_thermal'
  | 'farming'
  | 'ranching'
  | 'industry'
  | 'volcano_nuclear';

export interface BlueprintDocument {
  id: string;
  name: string;
  description?: string;
  /** Optional folder name matching Blueprints Expanded subfolders */
  folder?: string;
  /** Preserved dig commands from imported Blueprints Expanded files (Web coordinates) */
  modDigCells?: Array<{ x: number; y: number }>;
  /** Preserved metadata map from Blueprints Expanded files */
  modMetadata?: Record<string, string>;
  /** Optional preset catalog metadata (for drop-in JSON presets) */
  presetCategory?: BlueprintPresetCategory;
  presetSubtitle?: string;
  presetOrder?: number;
  presetSource?: string;
  /** When set, rows y >= this value hold a mirrored alternate variant of rows above (excluded from Workbench sync and BOM to avoid double counting) */
  alternateVariantFromY?: number;
  width: number;
  height: number;
  /** Optional linked UserCustomModule ID in Module Workbench */
  linkedModuleId?: string | null;
  /** When true, liquid cells sealing passages act as enclosed room boundaries (ONI liquid locks) */
  liquidLockEnclosesRoom?: boolean;
  /** Foreground buildings, tiles, doors, bridges, sensors, logic gates */
  buildings: BlueprintBuildingInstance[];
  /** Background wall tiles keyed by "x,y" */
  backwalls: Record<string, BlueprintBackwallCell>;
  /** Liquid cells (liquid locks & pools) keyed by "x,y" */
  liquids: Record<string, BlueprintLiquidCell>;
  /** Optional gas cells (oxygen / hydrogen / steam / CO2 preview) keyed by "x,y" */
  gases?: Record<string, BlueprintGasCell>;
  /** 5 conduit layers keyed by "x,y" */
  conduits: Record<ConduitLayerType, Record<string, BlueprintConduitCell>>;
  /** Optional preview plants placed inside farm/hydroponic tiles */
  plants?: BlueprintPlantInstance[];
  /** Optional preview critters placed inside stables/pools */
  critters?: BlueprintCritterInstance[];
  /** Optional canvas text remark tags anchored to grid coordinates */
  notes?: BlueprintNoteInstance[];
  /** Optional user-assigned critterId per room anchor key "x,y" for ranching capacity readout */
  roomCritterPrefs?: Record<string, string>;
  updatedAt: number;
}

export interface BlueprintPlacementValidation {
  ok: boolean;
  /** Hard collision errors that block placement */
  errors: string[];
  /** Soft ONI build-rule advisories (e.g. needs floor/ceiling support) */
  warnings: string[];
  /** Cells that have hard conflicts */
  conflictCells: Array<{ x: number; y: number }>;
  /** Cells that are occupied by the candidate building */
  occupiedCells: Array<{ x: number; y: number }>;
}

export type OniRoomTypeId =
  | 'stable'
  | 'greenhouse'
  | 'power_plant'
  | 'kitchen'
  | 'great_hall'
  | 'mess_hall'
  | 'bedroom'
  | 'barracks'
  | 'washroom'
  | 'latrine'
  | 'industrial'
  | 'enclosed'
  | 'oversized';

export interface DetectedRoomInfo {
  id: string;
  /** Top-left-most cell key "x,y" used as stable preference key */
  anchorKey: string;
  cells: Array<{ x: number; y: number }>;
  tileCount: number;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  width: number;
  height: number;
  centerX: number;
  centerY: number;
  roomType: OniRoomTypeId;
  roomTypeName: string;
  maxRecommendedTiles: number | null;
  isOversized: boolean;
  /** Number of liquid tiles inside this enclosed room */
  liquidTileCount: number;
  /** Largest contiguous liquid pool inside this room */
  maxLiquidPoolTiles: number;
  /** Dominant liquid material inside this room (if any) */
  dominantLiquidId?: string;
  /** Building defs present inside this room */
  buildingUids: string[];
  /** Helpful ONI engineering notes (e.g. missing grooming station, >96 tiles) */
  notes: string[];
}

export interface DetectedLiquidPool {
  id: string;
  cells: Array<{ x: number; y: number }>;
  tileCount: number;
  totalMassKg: number;
  dominantMaterialId: string;
  centerX: number;
  centerY: number;
  isEnclosed: boolean;
}

export interface PowerCircuitInfo {
  id: string;
  index: number;
  cells: Array<{ x: number; y: number }>;
  wireCount: number;
  /** Lowest wire tier capacity in this circuit (ONI overloads at weakest segment!) */
  minWireCapW: number;
  /** Highest wire tier capacity in this circuit (detects mixed wire bottlenecks) */
  maxWireCapW: number;
  minTier: WireTierId;
  /** Total potential consumer demand W */
  peakLoadW: number;
  /** Total generator capacity W */
  generationW: number;
  /** Connected transformer transfer caps */
  transformerCapW: number | null;
  isOverloaded: boolean;
  hasMixedWireBottleneck: boolean;
  consumerBuildingUids: string[];
  generatorBuildingUids: string[];
  warningText?: string;
}

export interface BlueprintBomRow {
  materialId: string;
  name: string;
  category: 'building' | 'structure' | 'conduit' | 'liquid';
  massKg: number;
}

export type BlueprintSelectedCellEntity =
  | { kind: 'liquid'; key: string }
  | { kind: 'gas'; key: string }
  | { kind: 'conduit'; layer: ConduitLayerType; key: string }
  | { kind: 'plant'; uid: string }
  | { kind: 'critter'; uid: string }
  | { kind: 'note'; uid: string };

export interface BlueprintRegionPayload {
  label?: string;
  width: number;
  height: number;
  /** Buildings positioned in local 0..width-1, 0..height-1 coordinates */
  buildings: BlueprintBuildingInstance[];
  backwalls: Record<string, BlueprintBackwallCell>;
  liquids: Record<string, BlueprintLiquidCell>;
  gases: Record<string, BlueprintGasCell>;
  conduits: Record<ConduitLayerType, Record<string, BlueprintConduitCell>>;
  plants: BlueprintPlantInstance[];
  critters: BlueprintCritterInstance[];
  notes?: BlueprintNoteInstance[];
}

export type BlueprintConnectivityIssueKind =
  | 'unconnected_port'
  | 'port_overlap'
  | 'no_producer_network'
  | 'no_consumer_network';

export interface BlueprintConnectivityIssue {
  id: string;
  kind: BlueprintConnectivityIssueKind;
  severity: 'warn' | 'error';
  layer: ConduitLayerType;
  x: number;
  y: number;
  buildingUid?: string;
  title: string;
  message: string;
}

export interface BlueprintConnectivityAudit {
  issues: BlueprintConnectivityIssue[];
  countsByLayer: Record<ConduitLayerType, number>;
  unconnectedPortKeysByLayer: Record<ConduitLayerType, string[]>;
  totalCount: number;
}

export type BlueprintPaletteShortcutItem =
  | { kind: 'building'; defId: string }
  | { kind: 'conduit'; variant: ConduitVariantId; layer: ConduitLayerType }
  | { kind: 'liquid'; materialId: string }
  | { kind: 'gas'; materialId: string };

export interface BlueprintUserPrefs {
  favorites: BlueprintPaletteShortcutItem[];
  recents: BlueprintPaletteShortcutItem[];
  showGrid: boolean;
  showCoordinates: boolean;
  showMinimap: boolean;
  showOverlayBridgesAndPorts?: boolean;
  showNotes?: boolean;
  noteOpacity?: number;
  showReachOverlay?: boolean;
  showPipeFlow?: boolean;
  /** Show geyser eruption spout & overpressure markers on canvas (default true) */
  showGeyserSpouts?: boolean;
  /** Build palette layout style: 'sidebar' (left rail) or 'vanilla' (ONI bottom categories + grid + side details) */
  paletteLayout?: 'sidebar' | 'vanilla';
  /** Resizable vanilla panel width in px (shared by checklist & building list) */
  vanillaPanelWidth?: number;
  /** Resizable vanilla building grid body max-height in px */
  vanillaGridHeight?: number;
  /** Resizable vanilla pending checklist body max-height in px */
  vanillaChecklistHeight?: number;
  /** Resizable vanilla recently-used grid body max-height in px */
  vanillaRecentsHeight?: number;
}

