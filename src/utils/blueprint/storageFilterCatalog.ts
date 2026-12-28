import { getActiveMaterials } from '../../data/activeCatalog';
import type { DlcId } from '../../types/oni';
import { materialIdToSimName, simNameToMaterialId } from './oniSimHash';
import { PLANT_SEED_CATALOG } from './plantRegistry';

const ALL_DLCS: DlcId[] = ['base', 'spaced_out', 'frosty', 'bionic', 'prehistoric', 'aquatic'];

export interface StorageFilterItem {
  /** Exact ONI prefab/element leaf Tag (matches TreeFilterable.acceptedTagSet) */
  tag: string;
  /** Chinese display name */
  nameZh: string;
  /** Optional English/alias search hint */
  enName?: string;
}

export interface StorageFilterGroup {
  id: string;
  label: string;
  /** Short badge label used when most/all items in this group are selected */
  shortLabel: string;
  items: StorageFilterItem[];
}

export interface StorageFilterPreset {
  id: string;
  label: string;
  tags: string[];
  /** Optional default Automatable.automationOnly value */
  automationOnly?: boolean;
}

/**
 * Buildings that carry ONI's TreeFilterable component (verified in scratch/decomp_latest/*Config.cs).
 */
export const TREE_FILTERABLE_DEF_IDS = new Set<string>([
  'conveyor_loader',
  'ir_hp_conveyor_loader',
  'storage_bin',
  'smart_storage_bin',
  'auto_dispenser',
]);

/**
 * Buildings that carry ONI's Automatable component ("Allow Manual Use" / automationOnly toggle).
 * Verified against decompiled source: ONLY SolidConduitInbox (conveyor_loader) and HPA_InBox
 * (ir_hp_conveyor_loader) carry Automatable; StorageLocker / StorageLockerSmart / ObjectDispenser do NOT.
 * Note: SolidConduitInbox defaults to automationOnly = true in game.
 */
export const AUTOMATABLE_DEF_IDS = new Set<string>([
  'conveyor_loader',
  'ir_hp_conveyor_loader',
]);

/**
 * Buildings whose Storage supports "Sweep Only" (onlyFetchMarkedItems).
 * Verified in Storage.cs: allowSettingOnlyFetchMarkedItems defaults to true on all five.
 */
export const SWEEP_ONLY_DEF_IDS = new Set<string>([
  'conveyor_loader',
  'ir_hp_conveyor_loader',
  'storage_bin',
  'smart_storage_bin',
  'auto_dispenser',
]);

export function isTreeFilterableBuilding(defId: string): boolean {
  return TREE_FILTERABLE_DEF_IDS.has(defId);
}

export function hasAutomatableComponent(defId: string): boolean {
  return AUTOMATABLE_DEF_IDS.has(defId);
}

export function supportsSweepOnlyToggle(defId: string): boolean {
  return SWEEP_ONLY_DEF_IDS.has(defId);
}

// Verified against scratch/decomp_latest/*Config.cs (EGG_ID constants)
const EGG_ITEMS: StorageFilterItem[] = [
  { tag: 'HatchEgg', nameZh: '好吃哈奇蛋', enName: 'Hatch Egg' },
  { tag: 'HatchHardEgg', nameZh: '石壳哈奇蛋', enName: 'Stone Hatch Egg' },
  { tag: 'HatchVeggieEgg', nameZh: '草质哈奇蛋', enName: 'Sage Hatch Egg' },
  { tag: 'HatchMetalEgg', nameZh: '光滑哈奇蛋', enName: 'Smooth Hatch Egg' },
  { tag: 'DreckoEgg', nameZh: '毛鳞壁虎蛋', enName: 'Drecko Egg' },
  { tag: 'DreckoPlasticEgg', nameZh: '滑鳞壁虎蛋', enName: 'Glossy Drecko Egg' },
  { tag: 'PuftEgg', nameZh: '喷浮飞鱼蛋', enName: 'Puft Egg' },
  { tag: 'PuftOxyliteEgg', nameZh: '厚壳飞鱼蛋', enName: 'Dense Puft Egg' },
  { tag: 'PuftBleachstoneEgg', nameZh: '净白飞鱼蛋', enName: 'Squeaky Puft Egg' },
  { tag: 'PuftAlphaEgg', nameZh: '喷浮飞鱼王蛋', enName: 'Puft Prince Egg' },
  { tag: 'PacuEgg', nameZh: '帕库鱼蛋', enName: 'Pacu Egg' },
  { tag: 'PacuTropicalEgg', nameZh: '热带帕库鱼蛋', enName: 'Gulp/Tropical Pacu Egg' },
  { tag: 'PacuCleanerEgg', nameZh: '净水帕库鱼蛋', enName: 'Gulp Fish Egg' },
  { tag: 'OilfloaterEgg', nameZh: '浮油生物蛋', enName: 'Slickster Egg' },
  { tag: 'OilfloaterHighTempEgg', nameZh: '熔岩浮油生物蛋', enName: 'Molten Slickster Egg' },
  { tag: 'OilfloaterDecorEgg', nameZh: '长毛浮油生物蛋', enName: 'Longhair Slickster Egg' },
  { tag: 'SquirrelEgg', nameZh: '树鼠蛋', enName: 'Pip Egg' },
  { tag: 'SquirrelHugEgg', nameZh: '绒毛树鼠蛋', enName: 'Cuddle Pip Egg' },
  { tag: 'SquirrelAquaticEgg', nameZh: '水栖树鼠蛋', enName: 'Aquatic Pip Egg' },
  { tag: 'LightBugEgg', nameZh: '发光虫蛋', enName: 'Shine Bug Egg' },
  { tag: 'LightBugOrangeEgg', nameZh: '日光虫蛋', enName: 'Sun Bug Egg' },
  { tag: 'LightBugPurpleEgg', nameZh: '皇家虫蛋', enName: 'Royal Bug Egg' },
  { tag: 'LightBugPinkEgg', nameZh: '珊瑚虫蛋', enName: 'Coral Bug Egg' },
  { tag: 'LightBugBlueEgg', nameZh: '天青虫蛋', enName: 'Azure Bug Egg' },
  { tag: 'LightBugBlackEgg', nameZh: '深渊虫蛋', enName: 'Abyss Bug Egg' },
  { tag: 'LightBugCrystalEgg', nameZh: '辉光虫蛋', enName: 'Radiant Bug Egg' },
  { tag: 'CrabEgg', nameZh: '抛壳蟹蛋', enName: 'Pokeshell Egg' },
  { tag: 'CrabWoodEgg', nameZh: '橡壳蟹蛋', enName: 'Oakshell Egg' },
  { tag: 'CrabFreshWaterEgg', nameZh: '净壳蟹蛋', enName: 'Sanishell Egg' },
  { tag: 'MoleEgg', nameZh: '田鼠蛋', enName: 'Shove Vole Egg' },
  { tag: 'MoleDelicacyEgg', nameZh: '美味田鼠蛋', enName: 'Delecta Vole Egg' },
  { tag: 'DivergentBeetleEgg', nameZh: '甜素甲虫蛋', enName: 'Sweetle Egg' },
  { tag: 'DivergentWormEgg', nameZh: '虫果虫蛋', enName: 'Grubgrub Egg' },
  { tag: 'StaterpillarEgg', nameZh: '电弧蛞蝓蛋', enName: 'Plug Slug Egg' },
  { tag: 'StaterpillarGasEgg', nameZh: '烟雾蛞蝓蛋', enName: 'Smog Slug Egg' },
  { tag: 'StaterpillarLiquidEgg', nameZh: '海绵蛞蝓蛋', enName: 'Sponge Slug Egg' },
  { tag: 'WoodDeerEgg', nameZh: '绒鹿蛋', enName: 'Flox Egg' },
  { tag: 'GlassDeerEgg', nameZh: '晶鹿蛋', enName: 'Glass Flox Egg' },
  { tag: 'IceBellyEgg', nameZh: '冰腹兽蛋', enName: 'Bammoth Egg' },
  { tag: 'GoldBellyEgg', nameZh: '金腹兽蛋', enName: 'Regal Bammoth Egg' },
  { tag: 'SealEgg', nameZh: '尖嘴海豹蛋', enName: 'Spigot Seal Egg' },
  { tag: 'StegoEgg', nameZh: '剑龙蛋', enName: 'Lumb Egg' },
  { tag: 'AlgaeStegoEgg', nameZh: '藻剑龙蛋', enName: 'Leafy Lumb Egg' },
  { tag: 'RaptorEgg', nameZh: '迅猛龙蛋', enName: 'Rhex Egg' },
  { tag: 'PrehistoricPacuEgg', nameZh: '巨齿帕库鱼蛋', enName: 'Jawbo Egg' },
  { tag: 'ChameleonEgg', nameZh: '变色龙蛋', enName: 'Dartle Egg' },
  { tag: 'MosquitoEgg', nameZh: '蚊虫蛋', enName: 'Gnits Egg' },
  { tag: 'SquidEgg', nameZh: '荧光乌贼蛋', enName: 'Glo Squid Egg' },
  { tag: 'ParrotFishEgg', nameZh: '鹦鹉鱼蛋', enName: 'Parrot Fish Egg' },
  { tag: 'PufferFishEgg', nameZh: '河豚蛋', enName: 'Puffer Fish Egg' },
  { tag: 'SeaHorseEgg', nameZh: '海马蛋', enName: 'Sea Horse Egg' },
  { tag: 'SeaTurtleEgg', nameZh: '海龟蛋', enName: 'Sea Turtle Egg' },
  { tag: 'SnailEgg', nameZh: '海螺蛋', enName: 'Snail Egg' },
  { tag: 'SnailIronEgg', nameZh: '铁壳螺蛋', enName: 'Iron Snail Egg' },
];

// Verified against scratch/decomp_latest/TUNING/FOOD.cs
const FOOD_ITEMS: StorageFilterItem[] = [
  { tag: 'Meat', nameZh: '肉', enName: 'Meat' },
  { tag: 'RawEgg', nameZh: '生蛋', enName: 'Raw Egg' },
  { tag: 'FishMeat', nameZh: '帕库鱼肉', enName: 'Pacu Fillet' },
  { tag: 'ShellfishMeat', nameZh: '贝肉', enName: 'Shellfish Meat' },
  { tag: 'PrehistoricPacuFillet', nameZh: '巨齿鱼排', enName: 'Jawbo Fillet' },
  { tag: 'CookedMeat', nameZh: '烤肉串', enName: 'Barbeque' },
  { tag: 'CookedFish', nameZh: '烤鱼排', enName: 'Cooked Seafood' },
  { tag: 'CookedEgg', nameZh: '煎蛋卷', enName: 'Omelette' },
  { tag: 'BasicPlantFood', nameZh: '米虱', enName: 'Meal Lice' },
  { tag: 'PrickleFruit', nameZh: '毛刺浆果', enName: 'Bristle Berry' },
  { tag: 'Mushroom', nameZh: '蘑菇', enName: 'Mushroom' },
  { tag: 'Lettuce', nameZh: '海生菜', enName: 'Lettuce' },
  { tag: 'SwampFruit', nameZh: '沼浆果', enName: 'Bog Jelly' },
  { tag: 'WormBasicFruit', nameZh: '虫果', enName: 'Grubfruit' },
  { tag: 'WormSuperFruit', nameZh: '超级虫果', enName: 'Spindly Grubfruit' },
  { tag: 'PlantMeat', nameZh: '植物肉', enName: 'Plant Meat' },
  { tag: 'SpiceNut', nameZh: '火椒粒', enName: 'Pincha Peppernut' },
  { tag: 'PickledMeal', nameZh: '腌制米虱', enName: 'Pickled Meal' },
  { tag: 'MushBar', nameZh: '软泥糕', enName: 'Mush Bar' },
  { tag: 'FieldRation', nameZh: '营养棒', enName: 'Nutrient Bar' },
  { tag: 'HardSkinBerry', nameZh: '硬皮浆果', enName: 'Pikeapple' },
  { tag: 'Carrot', nameZh: '羽衣胡萝卜', enName: 'Plume Squash' },
  { tag: 'Pemmican', nameZh: '肉干', enName: 'Pemmican' },
  { tag: 'BerryPie', nameZh: '浆果派', enName: 'Berry Pie' },
  { tag: 'Burger', nameZh: '冰霜汉堡', enName: 'Frost Burger' },
  { tag: 'VineFruit', nameZh: '藤蔓果', enName: 'Ovagro Fig' },
  { tag: 'GardenFoodPlantFood', nameZh: '园艺根茎', enName: 'Sweatcorn' },
  { tag: 'ButterflyFood', nameZh: '拟花果', enName: 'Mimika Food' },
];

const EXTRA_MISC_ITEMS: StorageFilterItem[] = [
  { tag: 'EggShell', nameZh: '蛋壳', enName: 'Egg Shell' },
  { tag: 'CrabShell', nameZh: '抛壳蟹蜕', enName: 'Pokeshell Molt' },
  { tag: 'CrabWoodShell', nameZh: '橡壳蟹蜕', enName: 'Oakshell Molt' },
  { tag: 'TableSalt', nameZh: '食盐', enName: 'Table Salt' },
  { tag: 'RotPile', nameZh: '腐烂物', enName: 'Rot Pile' },
  { tag: 'Spice', nameZh: '香料', enName: 'Spice' },
  { tag: 'Tallow', nameZh: '动物油脂', enName: 'Tallow' },
  { tag: 'Amber', nameZh: '琥珀', enName: 'Amber' },
  { tag: 'Peat', nameZh: '泥炭', enName: 'Peat' },
  { tag: 'BasicFabric', nameZh: '芦苇纤维', enName: 'Reed Fiber' },
  { tag: 'FeatherFiber', nameZh: '羽绒纤维', enName: 'Feather Fiber' },
];

const REFINED_METAL_IDS = new Set([
  'copper', 'iron', 'gold', 'aluminum', 'cobalt', 'tungsten', 'lead', 'steel',
  'nickel', 'niobium', 'iridium', 'thermium', 'depleted_uranium', 'enriched_uranium',
]);

const METAL_ORE_IDS = new Set([
  'copper_ore', 'iron_ore', 'gold_amalgam', 'aluminum_ore', 'cobalt_ore',
  'wolframite', 'nickel_ore', 'cinnabar_ore', 'uranium_ore', 'rust',
]);

const MINERAL_IDS = new Set([
  'igneous_rock', 'granite', 'sandstone', 'sedimentary_rock', 'mafic_rock',
  'shale', 'obsidian', 'ceramic', 'fossil', 'insulation', 'abyssalite',
  'salt', 'crushed_rock', 'silt_stone',
]);

const ORGANIC_IDS = new Set([
  'dirt', 'polluted_dirt', 'slime', 'algae', 'fertilizer', 'phosphorite',
  'sand', 'clay', 'regolith', 'mud', 'polluted_mud', 'sulfur', 'lime',
  'bleach_stone', 'oxylite', 'snow', 'ice', 'polluted_ice', 'brine_ice',
  'crushed_ice', 'wood', 'plywood', 'gum_wood', 'peat',
]);

const FUEL_AND_INDUSTRIAL_IDS = new Set([
  'coal', 'refined_carbon', 'bitumen', 'glass', 'diamond', 'plastic',
  'plastium', 'rubber', 'isoresin', 'reed_fiber', 'feather_fiber', 'amber', 'tallow',
]);

let _cachedTagNameMap: Map<string, string> | null = null;
function getTagNameMap(): Map<string, string> {
  if (_cachedTagNameMap) return _cachedTagNameMap;
  const map = new Map<string, string>();
  const mats = getActiveMaterials(ALL_DLCS);
  for (const m of mats) {
    const sim = materialIdToSimName(m.id);
    if (sim) map.set(sim, m.name);
    if (m.gamePrefabId && !map.has(m.gamePrefabId)) map.set(m.gamePrefabId, m.name);
  }
  for (const it of [...EGG_ITEMS, ...FOOD_ITEMS, ...EXTRA_MISC_ITEMS]) {
    if (!map.has(it.tag)) map.set(it.tag, it.nameZh);
  }
  for (const s of PLANT_SEED_CATALOG) {
    if (!map.has(s.seedId)) map.set(s.seedId, `${s.nameZh}种子`);
  }
  _cachedTagNameMap = map;
  return map;
}

export function formatStorageTagZh(tag: string): string {
  const hit = getTagNameMap().get(tag);
  if (hit) return hit;
  const matId = simNameToMaterialId(tag);
  if (matId) {
    const mat = getActiveMaterials(ALL_DLCS).find((m) => m.id === matId);
    if (mat) return mat.name;
  }
  return tag;
}

/**
 * Build grouped solid item filter catalog matching ONI TreeFilterableSideScreen categories.
 */
export function getStorageFilterGroups(enabledDlcs?: DlcId[]): StorageFilterGroup[] {
  const mats = getActiveMaterials(enabledDlcs ?? ALL_DLCS);
  const refined: StorageFilterItem[] = [];
  const ores: StorageFilterItem[] = [];
  const minerals: StorageFilterItem[] = [];
  const organics: StorageFilterItem[] = [];
  const industrial: StorageFilterItem[] = [];
  const seenTags = new Set<string>();

  const pushUnique = (arr: StorageFilterItem[], item: StorageFilterItem) => {
    if (!item.tag || seenTags.has(item.tag)) return;
    seenTags.add(item.tag);
    arr.push(item);
  };

  for (const m of mats) {
    if (m.state !== 'solid') continue;
    const tag = materialIdToSimName(m.id) || m.gamePrefabId;
    if (!tag || tag === 'RefinedMetal') continue;
    const entry: StorageFilterItem = { tag, nameZh: m.name, enName: m.enName };
    if (REFINED_METAL_IDS.has(m.id)) pushUnique(refined, entry);
    else if (METAL_ORE_IDS.has(m.id)) pushUnique(ores, entry);
    else if (MINERAL_IDS.has(m.id)) pushUnique(minerals, entry);
    else if (ORGANIC_IDS.has(m.id)) pushUnique(organics, entry);
    else if (FUEL_AND_INDUSTRIAL_IDS.has(m.id)) pushUnique(industrial, entry);
  }

  for (const it of EXTRA_MISC_ITEMS) {
    pushUnique(industrial, it);
  }

  const seedItems: StorageFilterItem[] = [];
  const seedSeen = new Set<string>();
  for (const s of PLANT_SEED_CATALOG) {
    if (seedSeen.has(s.seedId)) continue;
    seedSeen.add(s.seedId);
    seedItems.push({
      tag: s.seedId,
      nameZh: `${s.nameZh}种子`,
      enName: s.seedId,
    });
  }

  return [
    { id: 'refined_metal', label: '精炼金属', shortLabel: '精炼金属', items: refined },
    { id: 'metal_ore', label: '金属矿石', shortLabel: '金属矿', items: ores },
    { id: 'mineral', label: '矿物原料', shortLabel: '矿物', items: minerals },
    { id: 'organic', label: '农业与有机', shortLabel: '有机/泥土', items: organics },
    { id: 'fuel_ind', label: '燃料与工业', shortLabel: '燃料/工业', items: industrial },
    { id: 'egg', label: '小动物蛋', shortLabel: '动物蛋', items: EGG_ITEMS },
    { id: 'food', label: '食物与食材', shortLabel: '食物', items: FOOD_ITEMS },
    { id: 'seed', label: '植物种子', shortLabel: '种子', items: seedItems },
  ].filter((g) => g.items.length > 0);
}

/**
 * Common one-click presets for Conveyor Loaders in ranching/volcano/industrial modules.
 */
export function getStorageFilterPresets(enabledDlcs?: DlcId[]): StorageFilterPreset[] {
  const groups = getStorageFilterGroups(enabledDlcs);
  const byId = new Map(groups.map((g) => [g.id, g.items.map((i) => i.tag)]));
  return [
    {
      id: 'preset_refined_metals',
      label: '全部精炼金属',
      tags: byId.get('refined_metal') ?? ['Copper', 'Iron', 'Gold', 'Aluminum', 'Cobalt', 'Tungsten', 'Steel'],
    },
    {
      id: 'preset_all_eggs',
      label: '全部小动物蛋',
      tags: byId.get('egg') ?? ['HatchEgg', 'DreckoEgg', 'PacuEgg'],
    },
    {
      id: 'preset_meat_food',
      label: '肉/蛋/海鲜',
      tags: ['Meat', 'RawEgg', 'FishMeat', 'ShellfishMeat', 'PrehistoricPacuFillet'],
    },
    {
      id: 'preset_volcano_hot',
      label: '火山金属',
      tags: ['Copper', 'Iron', 'Gold', 'Aluminum', 'Cobalt', 'Tungsten', 'Niobium', 'Nickel'],
    },
    {
      id: 'preset_shells_lime',
      label: '蛋壳/蟹蜕',
      tags: ['EggShell', 'CrabShell', 'CrabWoodShell', 'Lime'],
    },
    {
      id: 'preset_coal_fuel',
      label: '煤炭/精炼碳',
      tags: ['Carbon', 'RefinedCarbon'],
    },
  ];
}

/**
 * Exact replica of BlueprintsV2 `DataTransfer_TreeFilterable.TryGetData` serialization:
 * `JsonConvert.SerializeObject((object)HashSet<Tag>)` with ONI's Newtonsoft.Json 7.0.0.0
 * (DefaultContractResolver with IgnoreSerializableAttribute = true -> public properties Name & IsValid).
 */
export function serializeTreeFilterableTags(tags: readonly string[]): string {
  const unique: string[] = [];
  const seen = new Set<string>();
  for (const t of tags) {
    const clean = t.trim();
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    unique.push(clean);
  }
  return JSON.stringify(unique.map((name) => ({ Name: name, IsValid: true })));
}

/**
 * Parse BlueprintsV2 `TreeFilterable.acceptedTagSet` (supports double-serialized JSON string of
 * `{ Name, IsValid }` objects, plain string arrays, or already-parsed arrays).
 */
export function parseTreeFilterableTags(raw: unknown): string[] {
  let parsed: unknown = raw;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return [];
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(parsed)) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const entry of parsed) {
    let name = '';
    if (typeof entry === 'string') {
      name = entry.trim();
    } else if (entry && typeof entry === 'object') {
      const obj = entry as Record<string, unknown>;
      if (typeof obj.Name === 'string') name = obj.Name.trim();
      else if (typeof obj.name === 'string') name = obj.name.trim();
    }
    if (!name || seen.has(name)) continue;
    seen.add(name);
    out.push(name);
  }
  return out;
}

/**
 * Compact badge text rendered on canvas for Conveyor Loaders / Storage Bins.
 */
export function formatStorageFilterBadge(
  tags: readonly string[] | undefined,
  automationOnly?: boolean,
  onlyFetchMarkedItems?: boolean,
): string | null {
  const parts: string[] = [];
  if (tags && tags.length > 0) {
    if (tags.length === 1) {
      parts.push(formatStorageTagZh(tags[0]).slice(0, 6));
    } else if (tags.length === 2) {
      parts.push(
        `${formatStorageTagZh(tags[0]).slice(0, 3)}/${formatStorageTagZh(tags[1]).slice(0, 3)}`,
      );
    } else {
      // Check if selection matches a group majority cleanly
      const groups = getStorageFilterGroups();
      const selSet = new Set(tags);
      const exactGroup = groups.find(
        (g) =>
          g.items.length >= 3 &&
          g.items.length === selSet.size &&
          g.items.every((it) => selSet.has(it.tag)),
      );
      if (exactGroup) {
        parts.push(`${exactGroup.shortLabel}(${tags.length})`);
      } else {
        parts.push(`${formatStorageTagZh(tags[0]).slice(0, 3)}+${tags.length - 1}`);
      }
    }
  }
  if (automationOnly === false) {
    parts.push('人工');
  }
  if (onlyFetchMarkedItems) {
    parts.push('扫');
  }
  return parts.length > 0 ? parts.join('·') : null;
}
