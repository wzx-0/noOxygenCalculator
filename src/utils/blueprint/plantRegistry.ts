import { WIKI_PLANT_MAP } from '../../data/plants';
import type {
  BlueprintBuildingDef,
  BlueprintBuildingInstance,
  BlueprintDocument,
  BlueprintPlantInstance,
  BlueprintRotation,
} from '../../types/blueprint';

/**
 * ONI seed category tags verified against scratch/decomp_latest/*Config.cs.
 * Note: FlowerVase / FlowerVaseWall / FlowerVaseHanging* accept DecorSeed natively,
 * and players also use the flower-pot trick to plant Crop/Water/Large/Backwall seeds in them.
 */
export type OniSeedTag = 'CropSeed' | 'WaterSeed' | 'DecorSeed' | 'LargeSeed' | 'BackwallSeed';

export type OniReceptacleDirection = 'Top' | 'Bottom';

export interface PlantSeedEntry {
  /** ONI plant prefab ID (matches *Config.ID in decomp) */
  plantPrefabId: string;
  /** ONI seed prefab ID (matches SingleEntityReceptacle.requestedEntityTag) */
  seedId: string;
  /** Web WIKI_PLANTS id when this plant participates in Workbench/production planning */
  webPlantId?: string;
  /** Concise Chinese display name */
  nameZh: string;
  /** Required receptacle direction (Top = upright, Bottom = ceiling-hanging) */
  direction: OniReceptacleDirection;
  /** Primary ONI deposit tags from CreateAndRegisterSeedForPlant */
  seedTags: OniSeedTag[];
  /** Vertical clearance in grid tiles from decomp CreateAndRegisterPreviewForPlant */
  verticalTiles: number;
  /** Horizontal footprint width (1 for normal plants, 2 for Backwall coral, 3 for trees/large) */
  widthTiles: number;
  /** True for decor-only plants not tracked in WIKI_PLANTS */
  isDecorOnly?: boolean;
}

export interface PlanterBuildingSpec {
  defId: string;
  nameZh: string;
  /** Native allowed ONI deposit tags from AddDepositTag(...) */
  allowedTags: OniSeedTag[];
  /** Supports flipping 0° <-> 180° (FarmTile / HydroponicFarm) */
  supportsFlipV: boolean;
  /** Native orientation mode */
  nativeDirection: 'Top' | 'Both';
  /** If true, allows any seed via flower-pot trick (warning instead of blocking) */
  supportsFlowerPotTrick?: boolean;
  /** True when plant visually sits inside the same cell (wall/hanging pot) instead of above/below */
  plantInSameCell?: boolean;
  /** Offset from planter instance top-left (x, y) to the synced plant anchor cell */
  getPlantAnchor: (
    x: number,
    y: number,
    rotation: BlueprintRotation,
  ) => { x: number; y: number; hanging: boolean };
}

/**
 * Exact vanilla ONI planter/vase rules verified against:
 * PlanterBoxConfig, FarmTileConfig, HydroponicFarmConfig, WideFarmTileConfig,
 * LargeBackwallFarmConfig, FlowerVaseConfig, FlowerVaseWallConfig,
 * FlowerVaseHangingConfig, FlowerVaseHangingFancyConfig.
 */
export const PLANTER_BUILDING_SPECS: Record<string, PlanterBuildingSpec> = {
  farm_tile: {
    defId: 'farm_tile',
    nameZh: '土培砖',
    allowedTags: ['CropSeed', 'WaterSeed'],
    supportsFlipV: true,
    nativeDirection: 'Both',
    getPlantAnchor: (x, y, rot) =>
      rot === 180 ? { x, y: y + 1, hanging: true } : { x, y: y - 1, hanging: false },
  },
  hydroponic_tile: {
    defId: 'hydroponic_tile',
    nameZh: '水培砖',
    allowedTags: ['CropSeed', 'WaterSeed'],
    supportsFlipV: true,
    nativeDirection: 'Both',
    getPlantAnchor: (x, y, rot) =>
      rot === 180 ? { x, y: y + 1, hanging: true } : { x, y: y - 1, hanging: false },
  },
  planter_box: {
    defId: 'planter_box',
    nameZh: '种植箱',
    allowedTags: ['CropSeed'],
    supportsFlipV: false,
    nativeDirection: 'Top',
    getPlantAnchor: (x, y) => ({ x, y: y - 1, hanging: false }),
  },
  wide_farm_tile: {
    defId: 'wide_farm_tile',
    nameZh: '宽幅液培砖',
    allowedTags: ['LargeSeed'],
    supportsFlipV: false,
    nativeDirection: 'Top',
    // 3×1 tile: anchor centered on middle cell above the tile
    getPlantAnchor: (x, y) => ({ x: x + 1, y: y - 1, hanging: false }),
  },
  large_backwall_farm: {
    defId: 'large_backwall_farm',
    nameZh: '大型背景花箱',
    allowedTags: ['BackwallSeed'],
    supportsFlipV: false,
    nativeDirection: 'Top',
    plantInSameCell: true,
    // 2×2 backwall box: anchored on bottom-left cell (matches MULTI_TILE_PLANT_SPECS)
    getPlantAnchor: (x, y) => ({ x, y: y + 1, hanging: false }),
  },
  flower_pot: {
    defId: 'flower_pot',
    nameZh: '花盆',
    allowedTags: ['DecorSeed'],
    supportsFlipV: false,
    nativeDirection: 'Top',
    supportsFlowerPotTrick: true,
    getPlantAnchor: (x, y) => ({ x, y: y - 1, hanging: false }),
  },
  flower_vase_wall: {
    defId: 'flower_vase_wall',
    nameZh: '壁挂花盆',
    allowedTags: ['DecorSeed'],
    supportsFlipV: false,
    nativeDirection: 'Top',
    supportsFlowerPotTrick: true,
    plantInSameCell: true,
    getPlantAnchor: (x, y) => ({ x, y, hanging: false }),
  },
  flower_vase_hanging: {
    defId: 'flower_vase_hanging',
    nameZh: '吊挂花盆',
    allowedTags: ['DecorSeed'],
    supportsFlipV: false,
    nativeDirection: 'Top',
    supportsFlowerPotTrick: true,
    plantInSameCell: true,
    getPlantAnchor: (x, y) => ({ x, y, hanging: false }),
  },
  flower_vase_hanging_fancy: {
    defId: 'flower_vase_hanging_fancy',
    nameZh: '雅致吊盆',
    allowedTags: ['DecorSeed'],
    supportsFlipV: false,
    nativeDirection: 'Top',
    supportsFlowerPotTrick: true,
    plantInSameCell: true,
    getPlantAnchor: (x, y) => ({ x, y, hanging: false }),
  },
};

export function isPlanterBuilding(defId: string): boolean {
  return defId in PLANTER_BUILDING_SPECS;
}

export function getPlanterSpec(defId: string): PlanterBuildingSpec | null {
  return PLANTER_BUILDING_SPECS[defId] ?? null;
}

/**
 * Master ONI plant & seed table verified directly against scratch/decomp_latest/*Config.cs
 * and real BlueprintsV2 SingleEntityReceptacle entries.
 */
export const PLANT_SEED_CATALOG: PlantSeedEntry[] = [
  // === Crops (CropSeed, Upright) ===
  { plantPrefabId: 'BasicSingleHarvestPlant', seedId: 'BasicSingleHarvestPlantSeed', webPlantId: 'plant_mealwood', nameZh: '米虱木', direction: 'Top', seedTags: ['CropSeed'], verticalTiles: 2, widthTiles: 1 },
  { plantPrefabId: 'PrickleFlower', seedId: 'PrickleFlowerSeed', webPlantId: 'plant_bristle_blossom', nameZh: '毛刺花', direction: 'Top', seedTags: ['CropSeed'], verticalTiles: 2, widthTiles: 1 },
  { plantPrefabId: 'MushroomPlant', seedId: 'MushroomSeed', webPlantId: 'plant_dusk_cap', nameZh: '夜幕菇', direction: 'Top', seedTags: ['CropSeed'], verticalTiles: 2, widthTiles: 1 },
  { plantPrefabId: 'ColdWheat', seedId: 'ColdWheatSeed', webPlantId: 'plant_sleet_wheat', nameZh: '冰霜小麦', direction: 'Top', seedTags: ['CropSeed'], verticalTiles: 1, widthTiles: 1 },
  { plantPrefabId: 'BeanPlant', seedId: 'BeanPlantSeed', webPlantId: 'plant_nosh_sprout', nameZh: '小吃芽', direction: 'Top', seedTags: ['CropSeed'], verticalTiles: 2, widthTiles: 1 },
  { plantPrefabId: 'SwampLily', seedId: 'SwampLilySeed', webPlantId: 'plant_balm_lily', nameZh: '香脂百合', direction: 'Top', seedTags: ['CropSeed'], verticalTiles: 2, widthTiles: 1 },
  { plantPrefabId: 'ForestTree', seedId: 'ForestTreeSeed', webPlantId: 'plant_arbor_tree', nameZh: '乔木树', direction: 'Top', seedTags: ['CropSeed'], verticalTiles: 3, widthTiles: 3 },
  { plantPrefabId: 'Oxyfern', seedId: 'OxyfernSeed', webPlantId: 'plant_oxyfern', nameZh: '氧齿蕨', direction: 'Top', seedTags: ['CropSeed'], verticalTiles: 2, widthTiles: 1 },
  { plantPrefabId: 'GasGrass', seedId: 'GasGrassSeed', webPlantId: 'plant_gas_grass', nameZh: '释气草', direction: 'Top', seedTags: ['CropSeed'], verticalTiles: 1, widthTiles: 1 },
  { plantPrefabId: 'ColdBreather', seedId: 'ColdBreatherSeed', webPlantId: 'plant_wheezewort', nameZh: '冰息萝卜', direction: 'Top', seedTags: ['CropSeed'], verticalTiles: 2, widthTiles: 1 },
  { plantPrefabId: 'SwampHarvestPlant', seedId: 'SwampHarvestPlantSeed', webPlantId: 'plant_bog_bucket', nameZh: '沼浆笼', direction: 'Top', seedTags: ['CropSeed'], verticalTiles: 2, widthTiles: 1 },
  { plantPrefabId: 'WormPlant', seedId: 'WormPlantSeed', webPlantId: 'plant_grubfruit', nameZh: '虫果树', direction: 'Top', seedTags: ['CropSeed'], verticalTiles: 2, widthTiles: 1 },
  { plantPrefabId: 'CritterTrapPlant', seedId: 'CritterTrapPlantSeed', webPlantId: 'plant_saturn_critter_trap', nameZh: '土星动物捕草', direction: 'Top', seedTags: ['CropSeed'], verticalTiles: 2, widthTiles: 1 },
  { plantPrefabId: 'BlueGrass', seedId: 'BlueGrassSeed', webPlantId: 'plant_alveo_vera', nameZh: '气囊芦荟', direction: 'Top', seedTags: ['CropSeed'], verticalTiles: 1, widthTiles: 1 },
  { plantPrefabId: 'SpaceTree', seedId: 'SpaceTreeSeed', webPlantId: 'plant_bonbon_tree', nameZh: '糖心树', direction: 'Top', seedTags: ['CropSeed'], verticalTiles: 3, widthTiles: 3 },
  { plantPrefabId: 'CarrotPlant', seedId: 'CarrotPlantSeed', webPlantId: 'plant_plume_squash', nameZh: '羽叶果薯', direction: 'Top', seedTags: ['CropSeed'], verticalTiles: 2, widthTiles: 1 },
  { plantPrefabId: 'HardSkinBerryPlant', seedId: 'HardSkinBerryPlantSeed', webPlantId: 'plant_pikeapple_bush', nameZh: '刺壳果灌木', direction: 'Top', seedTags: ['CropSeed'], verticalTiles: 2, widthTiles: 1 },
  { plantPrefabId: 'VineMother', seedId: 'VineMotherSeed', webPlantId: 'plant_ovagro_vine', nameZh: '漫殖藤', direction: 'Top', seedTags: ['CropSeed'], verticalTiles: 2, widthTiles: 1 },
  { plantPrefabId: 'Dinofern', seedId: 'DinofernSeed', webPlantId: 'plant_megafrond', nameZh: '巨蕨', direction: 'Top', seedTags: ['CropSeed'], verticalTiles: 3, widthTiles: 3 },
  { plantPrefabId: 'GardenFoodPlant', seedId: 'GardenFoodPlantSeed', webPlantId: 'plant_sweatcorn', nameZh: '汗甜玉米', direction: 'Top', seedTags: ['CropSeed'], verticalTiles: 2, widthTiles: 1 },
  { plantPrefabId: 'ButterflyPlant', seedId: 'ButterflyPlantSeed', webPlantId: 'plant_mimika_bud', nameZh: '拟芽', direction: 'Top', seedTags: ['CropSeed'], verticalTiles: 2, widthTiles: 1 },
  { plantPrefabId: 'SaltySticksPlant', seedId: 'SaltySticksPlantSeed', webPlantId: 'plant_sodicane', nameZh: '咸蔗', direction: 'Top', seedTags: ['CropSeed'], verticalTiles: 2, widthTiles: 1 },
  { plantPrefabId: 'TubeWorm', seedId: 'TubeWormSeed', webPlantId: 'plant_tublia', nameZh: '管虫', direction: 'Top', seedTags: ['CropSeed'], verticalTiles: 2, widthTiles: 1 },
  { plantPrefabId: 'FilterPlant', seedId: 'FilterPlantSeed', webPlantId: 'plant_hydrocactus', nameZh: '仙水掌', direction: 'Top', seedTags: ['CropSeed'], verticalTiles: 2, widthTiles: 1 },

  // === Hanging Crops (CropSeed, Bottom / 180°) ===
  { plantPrefabId: 'SpiceVine', seedId: 'SpiceVineSeed', webPlantId: 'plant_pincha_pepper', nameZh: '火椒藤', direction: 'Bottom', seedTags: ['CropSeed'], verticalTiles: 3, widthTiles: 1 },
  { plantPrefabId: 'SaltPlant', seedId: 'SaltPlantSeed', webPlantId: 'plant_dasha_saltvine', nameZh: '沙盐藤', direction: 'Bottom', seedTags: ['CropSeed'], verticalTiles: 2, widthTiles: 1 },
  { plantPrefabId: 'FlyTrapPlant', seedId: 'FlyTrapPlantSeed', webPlantId: 'plant_lura', nameZh: '露饵花', direction: 'Bottom', seedTags: ['CropSeed'], verticalTiles: 2, widthTiles: 1 },
  { plantPrefabId: 'DewDripperPlant', seedId: 'DewDripperPlantSeed', webPlantId: 'plant_dewdripper', nameZh: '露珠藤', direction: 'Bottom', seedTags: ['CropSeed'], verticalTiles: 2, widthTiles: 1 },

  // === WaterSeed (FarmTile / HydroponicFarm only, NOT PlanterBox) ===
  { plantPrefabId: 'SeaLettuce', seedId: 'SeaLettuceSeed', webPlantId: 'plant_waterweed', nameZh: '水草', direction: 'Top', seedTags: ['WaterSeed'], verticalTiles: 2, widthTiles: 1 },
  { plantPrefabId: 'BasicFabricPlant', seedId: 'BasicFabricMaterialPlantSeed', webPlantId: 'plant_thimble_reed', nameZh: '顶针芦苇', direction: 'Top', seedTags: ['WaterSeed'], verticalTiles: 3, widthTiles: 1 },
  { plantPrefabId: 'KelpPlant', seedId: 'KelpPlantSeed', webPlantId: 'plant_seakomb', nameZh: '海梳蕨', direction: 'Bottom', seedTags: ['WaterSeed'], verticalTiles: 2, widthTiles: 1 },
  { plantPrefabId: 'SeaTree', seedId: 'SeaTreeSeed', webPlantId: 'plant_aquatic_kelp', nameZh: '塔藻', direction: 'Top', seedTags: ['WaterSeed'], verticalTiles: 2, widthTiles: 1 },

  // === LargeSeed (WideFarmTile 3×1 only) ===
  { plantPrefabId: 'Clam', seedId: 'ClamSeed', webPlantId: 'plant_clampum', nameZh: '巨钳蚌', direction: 'Top', seedTags: ['LargeSeed'], verticalTiles: 3, widthTiles: 3 },
  { plantPrefabId: 'DewPalm', seedId: 'DewPalmSeed', webPlantId: 'plant_gum_palm', nameZh: '粘胶棕榈', direction: 'Top', seedTags: ['LargeSeed'], verticalTiles: 4, widthTiles: 3 },
  { plantPrefabId: 'OxyCoral', seedId: 'OxyCoralSeed', webPlantId: 'plant_flue_coral', nameZh: '烟囱珊瑚', direction: 'Top', seedTags: ['LargeSeed'], verticalTiles: 2, widthTiles: 3 },

  // === BackwallSeed (LargeBackwallFarm 2×2 only) ===
  { plantPrefabId: 'PlanktonCoral', seedId: 'PlanktonCoralSeed', webPlantId: 'plant_starnacle', nameZh: '藤壶星', direction: 'Top', seedTags: ['BackwallSeed'], verticalTiles: 2, widthTiles: 2 },
  { plantPrefabId: 'UrchinPlant', seedId: 'UrchinPlantSeed', webPlantId: 'plant_pinpoket', nameZh: '针胆团', direction: 'Top', seedTags: ['BackwallSeed'], verticalTiles: 2, widthTiles: 2 },

  // === DecorSeed (FlowerVase / Wall / Hanging pots) ===
  { plantPrefabId: 'CactusPlant', seedId: 'CactusPlantSeed', nameZh: '跃刺仙人掌', direction: 'Top', seedTags: ['DecorSeed'], verticalTiles: 1, widthTiles: 1, isDecorOnly: true },
  { plantPrefabId: 'BulbPlant', seedId: 'BulbPlantSeed', nameZh: '同伴芽', direction: 'Top', seedTags: ['DecorSeed'], verticalTiles: 1, widthTiles: 1, isDecorOnly: true },
  { plantPrefabId: 'LeafyPlant', seedId: 'LeafyPlantSeed', nameZh: '快乐叶', direction: 'Top', seedTags: ['DecorSeed'], verticalTiles: 1, widthTiles: 1, isDecorOnly: true },
  { plantPrefabId: 'PrickleGrass', seedId: 'PrickleGrassSeed', nameZh: '毛刺草', direction: 'Top', seedTags: ['DecorSeed'], verticalTiles: 1, widthTiles: 1, isDecorOnly: true },
  { plantPrefabId: 'EvilFlower', seedId: 'EvilFlowerSeed', nameZh: '孢子兰', direction: 'Top', seedTags: ['DecorSeed'], verticalTiles: 1, widthTiles: 1, isDecorOnly: true },
  { plantPrefabId: 'Cylindrica', seedId: 'CylindricaSeed', nameZh: '极乐刺', direction: 'Top', seedTags: ['DecorSeed'], verticalTiles: 1, widthTiles: 1, isDecorOnly: true },
  { plantPrefabId: 'WineCups', seedId: 'WineCupsSeed', nameZh: '醇酿杯', direction: 'Top', seedTags: ['DecorSeed'], verticalTiles: 1, widthTiles: 1, isDecorOnly: true },
  { plantPrefabId: 'IceFlower', seedId: 'IceFlowerSeed', nameZh: '冰铃花', direction: 'Top', seedTags: ['DecorSeed'], verticalTiles: 1, widthTiles: 1, isDecorOnly: true },
  { plantPrefabId: 'ToePlant', seedId: 'ToePlantSeed', nameZh: '宁静趾', direction: 'Top', seedTags: ['DecorSeed'], verticalTiles: 1, widthTiles: 1, isDecorOnly: true },
  { plantPrefabId: 'GardenDecorPlant', seedId: 'GardenDecorPlantSeed', nameZh: '园艺装饰花', direction: 'Top', seedTags: ['DecorSeed'], verticalTiles: 1, widthTiles: 1, isDecorOnly: true },
  { plantPrefabId: 'Bulbloom', seedId: 'BulbloomSeed', nameZh: '灯球花', direction: 'Top', seedTags: ['DecorSeed'], verticalTiles: 1, widthTiles: 1, isDecorOnly: true },
  { plantPrefabId: 'WaterCups', seedId: 'WaterCupsSeed', nameZh: '水杯花', direction: 'Top', seedTags: ['DecorSeed'], verticalTiles: 1, widthTiles: 1, isDecorOnly: true },
  { plantPrefabId: 'FilamentPlant', seedId: 'FilamentPlantSeed', nameZh: '丝状装饰植', direction: 'Top', seedTags: ['DecorSeed'], verticalTiles: 1, widthTiles: 1, isDecorOnly: true },
];

const SEED_BY_ID = new Map<string, PlantSeedEntry>();
const SEED_BY_WEB_PLANT_ID = new Map<string, PlantSeedEntry>();
const SEED_BY_PREFAB_ID = new Map<string, PlantSeedEntry>();

for (const entry of PLANT_SEED_CATALOG) {
  SEED_BY_ID.set(entry.seedId, entry);
  SEED_BY_PREFAB_ID.set(entry.plantPrefabId, entry);
  if (entry.webPlantId) {
    SEED_BY_WEB_PLANT_ID.set(entry.webPlantId, entry);
  }
}

export const HANGING_ONLY_PLANT_IDS = new Set<string>(
  PLANT_SEED_CATALOG.filter((e) => e.direction === 'Bottom' && e.webPlantId).map(
    (e) => e.webPlantId!,
  ),
);

export const PLANT_VERTICAL_TILES: Record<string, number> = Object.fromEntries(
  PLANT_SEED_CATALOG.filter((e) => e.webPlantId).map((e) => [e.webPlantId!, e.verticalTiles]),
);

export interface PlantFootprintSpec {
  widthTiles: number;
  heightTiles: number;
  /** 'bottom_left' for 2×2 Backwall corals anchored at bottom-left; 'bottom_center' for everything else */
  anchor: 'bottom_left' | 'bottom_center';
  /** True for ceiling-hanging crops that extend downward from the anchor cell */
  hanging: boolean;
}

/**
 * Fallback footprints for WIKI_PLANTS entries that either share a seed prefab with another entry
 * (e.g. plant_spindly_grubfruit -> WormPlant) or are wild-only / non-planter species.
 */
const EXTRA_PLANT_FOOTPRINTS: Record<string, PlantFootprintSpec> = {
  plant_spindly_grubfruit: { widthTiles: 1, heightTiles: 2, anchor: 'bottom_center', hanging: false },
  plant_sherberry: { widthTiles: 1, heightTiles: 1, anchor: 'bottom_center', hanging: false },
  plant_snactus: { widthTiles: 1, heightTiles: 1, anchor: 'bottom_center', hanging: false },
  plant_mussel_sprout: { widthTiles: 1, heightTiles: 1, anchor: 'bottom_center', hanging: false },
};

const BOTTOM_LEFT_MULTI_PLANTS = new Set(['plant_starnacle', 'plant_pinpoket']);

/**
 * Resolve true tile footprint (width × height) and anchor alignment for any web plantId.
 */
export function getPlantFootprint(plantId: string): PlantFootprintSpec {
  const entry = SEED_BY_WEB_PLANT_ID.get(plantId);
  if (entry) {
    return {
      widthTiles: Math.max(1, entry.widthTiles),
      heightTiles: Math.max(1, entry.verticalTiles),
      anchor: BOTTOM_LEFT_MULTI_PLANTS.has(plantId) ? 'bottom_left' : 'bottom_center',
      hanging: entry.direction === 'Bottom',
    };
  }
  const extra = EXTRA_PLANT_FOOTPRINTS[plantId];
  if (extra) return extra;
  return { widthTiles: 1, heightTiles: 1, anchor: 'bottom_center', hanging: false };
}

/**
 * Return every grid cell occupied by a plant placed at anchor (x, y).
 * - Upright plants extend upward from y: [y - (h - 1) .. y]
 * - Hanging plants extend downward from y: [y .. y + (h - 1)]
 * - bottom_left multi-tile plants extend rightward: [x .. x + (w - 1)]
 * - bottom_center odd-width plants center horizontally: [x - floor(w/2) .. x + floor((w-1)/2)]
 */
export function getPlantOccupiedCells(
  plantId: string,
  x: number,
  y: number,
  hanging?: boolean,
): Array<{ x: number; y: number }> {
  const fp = getPlantFootprint(plantId);
  const isHanging = hanging ?? fp.hanging;
  const xStart =
    fp.anchor === 'bottom_left' ? x : x - Math.floor((fp.widthTiles - 1) / 2);
  const cells: Array<{ x: number; y: number }> = [];
  for (let dy = 0; dy < fp.heightTiles; dy++) {
    const cy = isHanging ? y + dy : y - dy;
    for (let dx = 0; dx < fp.widthTiles; dx++) {
      cells.push({ x: xStart + dx, y: cy });
    }
  }
  return cells;
}

/**
 * Constant radiation emission range for plants (verified against ColdBreatherConfig.cs).
 */
export function getPlantRadiationSpec(
  plantId: string,
): { radiusX: number; radiusY: number; emitRads: number } | null {
  if (plantId === 'plant_wheezewort') {
    return { radiusX: 6, radiusY: 6, emitRads: 480 };
  }
  return null;
}

export function getSeedEntryBySeedId(seedId: string | undefined): PlantSeedEntry | null {
  if (!seedId) return null;
  return SEED_BY_ID.get(seedId) ?? null;
}

export function getSeedEntryByWebPlantId(webPlantId: string | undefined): PlantSeedEntry | null {
  if (!webPlantId) return null;
  return SEED_BY_WEB_PLANT_ID.get(webPlantId) ?? null;
}

export function getSeedEntryByPlantPrefab(plantPrefabId: string | undefined): PlantSeedEntry | null {
  if (!plantPrefabId) return null;
  return SEED_BY_PREFAB_ID.get(plantPrefabId) ?? null;
}

export function getSeedDisplayName(seedId: string | undefined): string {
  if (!seedId) return '未选择';
  const entry = SEED_BY_ID.get(seedId);
  if (!entry) return seedId.replace(/Seed$/, '');
  if (entry.webPlantId) {
    const wp = WIKI_PLANT_MAP[entry.webPlantId];
    if (wp?.name) return wp.name.split('(')[0].split('（')[0].trim();
  }
  return entry.nameZh;
}

export function isSeedNativelyCompatible(
  defId: string,
  rotation: BlueprintRotation,
  seed: PlantSeedEntry,
): { ok: boolean; isTrick: boolean; reason?: string } {
  const spec = PLANTER_BUILDING_SPECS[defId];
  if (!spec) return { ok: false, isTrick: false, reason: '非种植建筑' };

  const hasMatchingTag = seed.seedTags.some((t) => spec.allowedTags.includes(t));
  const expectedDir: OniReceptacleDirection =
    spec.supportsFlipV && rotation === 180 ? 'Bottom' : 'Top';

  if (spec.supportsFlowerPotTrick) {
    if (hasMatchingTag && seed.direction === 'Top') {
      return { ok: true, isTrick: false };
    }
    if (seed.direction === 'Bottom') {
      return {
        ok: true,
        isTrick: true,
        reason: '倒挂植物放入花盆属于非常规用法（需配合倒挂/模组或花盆白嫖技巧）',
      };
    }
    return {
      ok: true,
      isTrick: true,
      reason: '花盆原生仅支持装饰植物（当前为花盆白嫖跨类种植）',
    };
  }

  if (!hasMatchingTag) {
    return {
      ok: false,
      isTrick: false,
      reason: `「${spec.nameZh}」仅支持 ${spec.allowedTags.map(formatSeedTagZh).join('/')}，不支持「${seed.nameZh}」`,
    };
  }

  if (seed.direction !== expectedDir) {
    return {
      ok: false,
      isTrick: false,
      reason:
        seed.direction === 'Bottom'
          ? `「${seed.nameZh}」为倒挂作物，需将${spec.nameZh}旋转 180°`
          : `「${seed.nameZh}」为直立作物，需将${spec.nameZh}旋转回 0°`,
    };
  }

  return { ok: true, isTrick: false };
}

export function formatSeedTagZh(tag: OniSeedTag): string {
  switch (tag) {
    case 'CropSeed':
      return '普通作物';
    case 'WaterSeed':
      return '水生作物';
    case 'DecorSeed':
      return '装饰植物';
    case 'LargeSeed':
      return '大型植物';
    case 'BackwallSeed':
      return '背景珊瑚';
  }
}

export function getCompatibleSeedsForPlanter(
  defId: string,
  rotation: BlueprintRotation,
  includeAllOverride = false,
): Array<{ entry: PlantSeedEntry; native: boolean; isTrick: boolean }> {
  const spec = PLANTER_BUILDING_SPECS[defId];
  if (!spec) return [];
  const results: Array<{ entry: PlantSeedEntry; native: boolean; isTrick: boolean }> = [];
  for (const entry of PLANT_SEED_CATALOG) {
    const check = isSeedNativelyCompatible(defId, rotation, entry);
    if (check.ok && !check.isTrick) {
      results.push({ entry, native: true, isTrick: false });
    } else if (includeAllOverride) {
      results.push({ entry, native: false, isTrick: check.isTrick || !check.ok });
    }
  }
  return results;
}

/**
 * Find the planter building instance linked to a plant placed at (plant.x, plant.y).
 */
export function findPlanterForPlant(
  doc: BlueprintDocument,
  plant: Pick<BlueprintPlantInstance, 'x' | 'y' | 'hanging'>,
): BlueprintBuildingInstance | null {
  for (const inst of doc.buildings) {
    const spec = PLANTER_BUILDING_SPECS[inst.defId];
    if (!spec) continue;
    const anchor = spec.getPlantAnchor(inst.x, inst.y, inst.rotation);
    if (anchor.x === plant.x && anchor.y === plant.y && Boolean(anchor.hanging) === Boolean(plant.hanging)) {
      return inst;
    }
  }
  return null;
}

/**
 * Find the synced BlueprintPlantInstance occupying a planter's anchor cell.
 */
export function findPlantForPlanter(
  doc: BlueprintDocument,
  inst: Pick<BlueprintBuildingInstance, 'defId' | 'x' | 'y' | 'rotation'>,
): BlueprintPlantInstance | null {
  const spec = PLANTER_BUILDING_SPECS[inst.defId];
  if (!spec || !doc.plants || doc.plants.length === 0) return null;
  const anchor = spec.getPlantAnchor(inst.x, inst.y, inst.rotation);
  return (
    doc.plants.find(
      (p) => p.x === anchor.x && p.y === anchor.y && Boolean(p.hanging) === Boolean(anchor.hanging),
    ) ?? null
  );
}

/**
 * Build BlueprintsV2 SingleEntityReceptacle payload for a planter.
 */
export function buildSingleEntityReceptacleValue(
  seedId: string,
  filterTag?: string,
  autoReplace?: boolean,
): Record<string, unknown> {
  const entry = getSeedEntryBySeedId(seedId);
  const resolvedFilter =
    filterTag !== undefined
      ? filterTag
      : entry
        ? `${entry.plantPrefabId}_Original`
        : '';
  return {
    requestedEntityTag: seedId,
    requestedEntityAdditionalFilterTag: resolvedFilter,
    autoReplaceEntity: Boolean(autoReplace),
  };
}

/**
 * Synchronously update a planter's assigned seed AND its canvas BlueprintPlantInstance.
 * Passing seedId=undefined/'' clears both the planter seed and any synced plant at its anchor cell.
 */
export function applySeedToPlanterInDoc(
  doc: BlueprintDocument,
  planterUid: string,
  seedId: string | undefined,
  opts?: {
    filterTag?: string;
    autoReplacePlant?: boolean;
    keepExistingWildPlant?: boolean;
  },
): BlueprintDocument {
  const inst = doc.buildings.find((b) => b.uid === planterUid);
  if (!inst) return doc;
  const spec = PLANTER_BUILDING_SPECS[inst.defId];
  if (!spec) return doc;

  const anchor = spec.getPlantAnchor(inst.x, inst.y, inst.rotation);
  const cleanSeedId = seedId?.trim() || undefined;
  const entry = getSeedEntryBySeedId(cleanSeedId);

  const nextBuildings = doc.buildings.map((b) => {
    if (b.uid !== planterUid) return b;
    if (!cleanSeedId) {
      return {
        ...b,
        plantedSeedId: undefined,
        plantedFilterTag: undefined,
        autoReplacePlant: undefined,
      };
    }
    const nextFilter =
      opts?.filterTag !== undefined
        ? opts.filterTag
        : b.plantedSeedId === cleanSeedId
          ? b.plantedFilterTag
          : entry
            ? `${entry.plantPrefabId}_Original`
            : '';
    return {
      ...b,
      plantedSeedId: cleanSeedId,
      plantedFilterTag: nextFilter || undefined,
      autoReplacePlant:
        opts?.autoReplacePlant !== undefined ? opts.autoReplacePlant || undefined : b.autoReplacePlant,
    };
  });

  // Update synced doc.plants entry (only for WIKI_PLANTS; decor-only seeds render directly from building.plantedSeedId)
  const existingPlants = doc.plants || [];
  let nextPlants = existingPlants.filter((p) => {
    if (opts?.keepExistingWildPlant && p.wild) return true;
    return !(p.x === anchor.x && p.y === anchor.y);
  });

  if (entry?.webPlantId) {
    // Preserve UID if replacing an existing plant at the same anchor
    const prev = existingPlants.find((p) => p.x === anchor.x && p.y === anchor.y);
    const syncedPlant: BlueprintPlantInstance = {
      uid: prev?.uid ?? `pl-sync-${planterUid}`,
      plantId: entry.webPlantId,
      x: anchor.x,
      y: anchor.y,
      hanging: anchor.hanging || undefined,
      wild: false,
    };
    nextPlants = [...nextPlants, syncedPlant];
  }

  // Ensure buildings reference stays consistent and avoid empty array clutter when originally undefined
  return {
    ...doc,
    buildings: nextBuildings,
    plants: nextPlants.length > 0 || (doc.plants && doc.plants.length > 0) ? nextPlants : undefined,
  };
}

/**
 * Helper to look up a planter's effective seed (explicit plantedSeedId OR inferred from attached domestic plant).
 */
export function resolveEffectivePlanterSeed(
  doc: BlueprintDocument,
  inst: BlueprintBuildingInstance,
  _def?: BlueprintBuildingDef,
): { seedId: string; filterTag?: string; autoReplace?: boolean; fromPlant?: boolean } | null {
  if (inst.plantedSeedId) {
    return {
      seedId: inst.plantedSeedId,
      filterTag: inst.plantedFilterTag,
      autoReplace: inst.autoReplacePlant,
    };
  }
  const plant = findPlantForPlanter(doc, inst);
  if (plant && !plant.wild) {
    const entry = getSeedEntryByWebPlantId(plant.plantId);
    if (entry) {
      return {
        seedId: entry.seedId,
        filterTag: `${entry.plantPrefabId}_Original`,
        autoReplace: inst.autoReplacePlant,
        fromPlant: true,
      };
    }
  }
  return null;
}
