import { BUILDINGS, BUILDING_MAP } from './buildings';
import { GEYSERS, GEYSER_MAP } from './geysers';
import {
  IR_BUILDINGS,
  IR_GEYSERS,
  IR_MATERIALS,
  IR_PRESET_MODULES,
  IR_VANILLA_BUILDING_OVERRIDES,
} from './industrialRevolution';
import { MATERIALS, MATERIAL_MAP } from './materials';
import { PRODUCTION_MODULES } from './modules';
import {
  BuildingRecipe,
  DlcId,
  GeyserSpec,
  MaterialItem,
  ProductionModuleTemplate,
} from '../types/oni';

export function isIndustrialRevEnabled(enabledDlcs?: DlcId[]): boolean {
  return Boolean(enabledDlcs && enabledDlcs.includes('industrial_rev'));
}

// Precomputed IR-enabled catalogs for zero-allocation hot paths
const IR_MERGED_MATERIALS: MaterialItem[] = [...MATERIALS, ...IR_MATERIALS];
const IR_MERGED_MATERIAL_MAP: Record<string, MaterialItem> = Object.fromEntries(
  IR_MERGED_MATERIALS.map((m) => [m.id, m]),
);

const IR_MERGED_BUILDINGS: BuildingRecipe[] = [
  ...BUILDINGS.map((b) => {
    const override = IR_VANILLA_BUILDING_OVERRIDES[b.id];
    if (!override) return b;
    return {
      ...b,
      ...override,
    };
  }),
  ...IR_BUILDINGS,
];

const IR_MERGED_BUILDING_MAP: Record<string, BuildingRecipe> = Object.fromEntries(
  IR_MERGED_BUILDINGS.map((b) => [b.id, b]),
);

const IR_MERGED_GEYSERS: GeyserSpec[] = [...GEYSERS, ...IR_GEYSERS];
const IR_MERGED_GEYSER_MAP: Record<string, GeyserSpec> = Object.fromEntries(
  IR_MERGED_GEYSERS.map((g) => [g.id, g]),
);

const IR_MERGED_MODULES: ProductionModuleTemplate[] = [
  ...PRODUCTION_MODULES,
  ...IR_PRESET_MODULES,
];

/** Fallback universal lookups so saved modules with mod items never lose labels if mod is toggled off */
export const ALL_MATERIAL_MAP: Record<string, MaterialItem> = IR_MERGED_MATERIAL_MAP;
export const ALL_BUILDING_MAP: Record<string, BuildingRecipe> = IR_MERGED_BUILDING_MAP;
export const ALL_GEYSER_MAP: Record<string, GeyserSpec> = IR_MERGED_GEYSER_MAP;

export function getActiveMaterials(enabledDlcs?: DlcId[]): MaterialItem[] {
  return isIndustrialRevEnabled(enabledDlcs) ? IR_MERGED_MATERIALS : MATERIALS;
}

export function getActiveMaterialMap(enabledDlcs?: DlcId[]): Record<string, MaterialItem> {
  return isIndustrialRevEnabled(enabledDlcs) ? IR_MERGED_MATERIAL_MAP : MATERIAL_MAP;
}

function areBuildingMaterialsEnabled(
  b: BuildingRecipe,
  enabledSet: Set<DlcId>,
  matMap: Record<string, MaterialItem>,
): boolean {
  // Only enforce material-DLC compatibility for buildings whose own DLC is active
  // (keeps inactive-DLC catalog entries intact for UI preset badges while eliminating cross-DLC broken links).
  if (!enabledSet.has(b.dlc)) return true;
  for (const io of b.inputs) {
    const m = matMap[io.materialId];
    if (m && !enabledSet.has(m.dlc)) return false;
  }
  for (const io of b.outputs) {
    const m = matMap[io.materialId];
    if (m && !enabledSet.has(m.dlc)) return false;
  }
  return true;
}

const ACTIVE_BUILDINGS_CACHE = new Map<string, BuildingRecipe[]>();
const ACTIVE_BUILDING_MAP_CACHE = new Map<string, Record<string, BuildingRecipe>>();
const RECIPE_GROUP_INFO_CACHE = new Map<string, Map<string, BuildingRecipeGroupInfo | null>>();

export function getDlcCatalogKey(enabledDlcs?: DlcId[]): string {
  if (!enabledDlcs || enabledDlcs.length === 0) return '__default__';
  if (enabledDlcs.length === 1) return enabledDlcs[0];
  return Array.from(new Set(enabledDlcs)).sort().join(',');
}

export function getActiveBuildings(enabledDlcs?: DlcId[]): BuildingRecipe[] {
  const baseList = isIndustrialRevEnabled(enabledDlcs) ? IR_MERGED_BUILDINGS : BUILDINGS;
  if (!enabledDlcs) return baseList;
  const cacheKey = getDlcCatalogKey(enabledDlcs);
  const cached = ACTIVE_BUILDINGS_CACHE.get(cacheKey);
  if (cached) return cached;
  const enabledSet = new Set<DlcId>(enabledDlcs);
  const matMap = getActiveMaterialMap(enabledDlcs);
  const filtered = baseList.filter((b) => areBuildingMaterialsEnabled(b, enabledSet, matMap));
  ACTIVE_BUILDINGS_CACHE.set(cacheKey, filtered);
  return filtered;
}

export function getActiveBuildingMap(enabledDlcs?: DlcId[]): Record<string, BuildingRecipe> {
  if (!enabledDlcs) return BUILDING_MAP;
  const cacheKey = getDlcCatalogKey(enabledDlcs);
  const cached = ACTIVE_BUILDING_MAP_CACHE.get(cacheKey);
  if (cached) return cached;
  const list = getActiveBuildings(enabledDlcs);
  const map = Object.fromEntries(list.map((b) => [b.id, b]));
  ACTIVE_BUILDING_MAP_CACHE.set(cacheKey, map);
  return map;
}

export function getActiveGeysers(enabledDlcs?: DlcId[]): GeyserSpec[] {
  return isIndustrialRevEnabled(enabledDlcs) ? IR_MERGED_GEYSERS : GEYSERS;
}

export function getActiveGeyserMap(enabledDlcs?: DlcId[]): Record<string, GeyserSpec> {
  return isIndustrialRevEnabled(enabledDlcs) ? IR_MERGED_GEYSER_MAP : GEYSER_MAP;
}

export function getActiveProductionModules(enabledDlcs?: DlcId[]): ProductionModuleTemplate[] {
  return isIndustrialRevEnabled(enabledDlcs) ? IR_MERGED_MODULES : PRODUCTION_MODULES;
}

export function getVanillaBuildingBaseline(buildingId: string): BuildingRecipe | undefined {
  return BUILDING_MAP[buildingId];
}

export function getOverriddenVanillaBuildingIds(): string[] {
  return Object.keys(IR_VANILLA_BUILDING_OVERRIDES);
}

/**
 * Multi-recipe machine groups: buildings representing different recipes of the
 * same physical ONI/Mod machine, enabling in-row recipe switching (just like critter diets).
 */
interface RawMachineGroup {
  groupId: string;
  machineName: string;
  buildingIds: string[];
}

export const BUILDING_RECIPE_GROUPS: RawMachineGroup[] = [
  // ---- Vanilla & Official DLCs ----
  {
    groupId: 'metal_refinery',
    machineName: '金属精炼器',
    buildingIds: [
      'metal_refinery_steel',
      'metal_refinery_iron',
      'metal_refinery_copper',
      'metal_refinery_gold',
      'metal_refinery_aluminum',
      'metal_refinery_cobalt',
      'metal_refinery_tungsten',
      'metal_refinery_nickel',
      'ir_metal_refinery_silver',
      'ir_metal_refinery_zinc',
      'ir_metal_refinery_electrum',
      'ir_metal_refinery_pyrite',
    ],
  },
  {
    groupId: 'rock_crusher',
    machineName: '碎石机',
    buildingIds: [
      'rock_crusher_sand',
      'rock_crusher_shale',
      'rock_crusher_lime',
      'rock_crusher_fossil',
      'rock_crusher_pokeshell',
      'rock_crusher_oakshell',
      'rock_crusher_exoskeleton',
      'rock_crusher_salt',
      'rock_crusher_copper',
      'rock_crusher_iron',
      'rock_crusher_gold',
      'rock_crusher_aluminum',
      'rock_crusher_cobalt',
      'rock_crusher_wolframite',
      'rock_crusher_nickel',
      'rock_crusher_cinnabar',
      'rock_crusher_slogo',
      'rock_crusher_glidgo',
      'rock_crusher_fullerene_graphite',
    ],
  },
  {
    groupId: 'diamond_press',
    machineName: '钻石压机',
    buildingIds: ['diamond_press', 'coquina_pearl_press'],
  },
  {
    groupId: 'molecular_forge',
    machineName: '分子熔炉',
    buildingIds: [
      'molecular_forge_thermium',
      'molecular_forge_insulation',
      'molecular_forge_insulation_feather',
      'ir_molecular_forge_insulation_rayon',
      'molecular_forge_super_coolant',
      'molecular_forge_visco_gel',
      'molecular_forge_fullerene',
      'molecular_forge_plastium',
      'molecular_forge_atomic_power_bank',
    ],
  },
  {
    groupId: 'kiln',
    machineName: '窑炉',
    buildingIds: [
      'kiln_carbon',
      'kiln_carbon_wood',
      'kiln_carbon_plywood',
      'kiln_carbon_gum_wood',
      'kiln_carbon_peat',
      'kiln_ceramic',
      'kiln_ceramic_plywood',
      'kiln_ceramic_peat',
    ],
  },
  {
    groupId: 'ethanol_distiller',
    machineName: '乙醇蒸馏器',
    buildingIds: ['ethanol_distiller', 'ethanol_distiller_plywood', 'ethanol_distiller_gum_wood'],
  },
  {
    groupId: 'wood_burner',
    machineName: '木材燃烧器',
    buildingIds: ['wood_burner', 'wood_burner_plywood', 'wood_burner_gum_wood'],
  },
  {
    groupId: 'prehistoric_smoker',
    machineName: '熏炉',
    buildingIds: [
      'prehistoric_smoker',
      'prehistoric_smoker_plywood',
      'prehistoric_smoker_peat',
      'prehistoric_smoker_tough_meat',
      'prehistoric_smoker_tough_meat_peat',
      'prehistoric_smoker_fish',
      'prehistoric_smoker_fish_peat',
      'prehistoric_smoker_veggie_poppers',
      'prehistoric_smoker_veggie_poppers_peat',
      'prehistoric_smoker_veggie_poppers_grubfruit',
      'prehistoric_smoker_veggie_poppers_grubfruit_peat',
      'prehistoric_smoker_veggies_pikeapple',
      'prehistoric_smoker_veggie_poppers_pikeapple_peat',
      'prehistoric_smoker_veggies',
      'prehistoric_smoker_veggies_peat',
    ],
  },
  {
    groupId: 'polymer_press',
    machineName: '聚合物压塑器',
    buildingIds: ['polymer_press', 'polymer_press_nectar', 'polymer_press_resin', 'polymer_press_brackwax'],
  },
  {
    groupId: 'deodorizer',
    machineName: '空气净化器',
    buildingIds: ['deodorizer', 'deodorizer_regolith'],
  },
  {
    groupId: 'water_sieve',
    machineName: '净水器',
    buildingIds: ['water_sieve', 'water_sieve_regolith'],
  },
  {
    groupId: 'desalinator',
    machineName: '脱盐器',
    buildingIds: ['desalinator', 'desalinator_brine'],
  },
  {
    groupId: 'sludge_press',
    machineName: '泥浆分离器',
    buildingIds: ['sludge_press', 'sludge_press_polluted'],
  },
  {
    groupId: 'plant_pulverizer',
    machineName: '植物粉碎机',
    buildingIds: [
      'plant_pulverizer_brackene',
      'plant_pulverizer_dewdrip',
      'plant_pulverizer_phyto',
      'plant_pulverizer_phyto_slime',
      'plant_pulverizer_latex',
      'emulsifier_amber_resin',
    ],
  },
  {
    groupId: 'emulsifier',
    machineName: '乳化器',
    buildingIds: [
      'emulsifier_biodiesel_phyto',
      'emulsifier_biodiesel',
      'emulsifier_lubricant',
      'emulsifier_salt_water',
    ],
  },
  {
    groupId: 'petroleum_generator',
    machineName: '石油发电机',
    buildingIds: ['petroleum_generator', 'petroleum_generator_ethanol', 'petroleum_generator_biodiesel'],
  },
  {
    groupId: 'steam_turbine',
    machineName: '蒸汽涡轮机',
    buildingIds: ['steam_turbine', 'steam_turbine_closed_loop', 'steam_condenser_cycle'],
  },
  {
    groupId: 'electric_grill',
    machineName: '电动烤炉',
    buildingIds: [
      'electric_grill',
      'electric_grill_omelette',
      'electric_grill_seafood',
      'electric_grill_gristle_berry',
      'electric_grill_fried_mushroom',
      'electric_grill_frost_bun',
      'electric_grill_pickled_meal',
      'electric_grill_mush_fry',
      'electric_grill_grubfruit_preserve',
      'electric_grill_roast_grubfruit',
      'electric_grill_swampy_delights',
      'electric_grill_pikeapple_skewer',
    ],
  },
  {
    groupId: 'microbe_musher',
    machineName: '食物压制器',
    buildingIds: [
      'microbe_musher_berry_sludge',
      'microbe_musher_pemmican',
      'microbe_musher_tofu',
      'microbe_musher_liceloaf',
      'microbe_musher_mush_bar',
    ],
  },
  {
    groupId: 'gas_range',
    machineName: '燃气灶',
    buildingIds: [
      'gas_range',
      'gas_range_frost_burger',
      'gas_range_pepper_bread',
      'gas_range_stuffed_berry',
      'gas_range_mushroom_wrap',
      'gas_range_mushroom_quiche',
      'gas_range_mushroom_quiche_omelette',
      'gas_range_spicy_tofu',
      'gas_range_curried_beans',
      'gas_range_mixed_berry_pie',
      'gas_range_bammoth_stew',
      'gas_range_caviar_platter',
    ],
  },
  {
    groupId: 'deep_fryer',
    machineName: '油炸锅',
    buildingIds: [
      'deep_fryer_squash_fries',
      'deep_fryer_nosh_noms',
      'deep_fryer_fish_taco',
      'deep_fryer_steak',
    ],
  },
  {
    groupId: 'spice_grinder',
    machineName: '香料研磨器',
    buildingIds: [
      'spice_grinder_freshener',
      'spice_grinder_brawny',
      'spice_grinder_machinist',
      'spice_grinder_rocketeer',
    ],
  },
  {
    groupId: 'apothecary',
    machineName: '配药桌',
    buildingIds: [
      'apothecary_curative',
      'apothecary_medical_pack',
      'apothecary_immuno',
      'apothecary_allergy',
      'apothecary_serum',
      'apothecary_rad_pill',
    ],
  },
  {
    groupId: 'textile_loom',
    machineName: '纺织机',
    buildingIds: ['textile_loom', 'textile_loom_feather', 'ir_textile_loom_rayon'],
  },
  {
    groupId: 'exosuit_forge',
    machineName: '太空服锻造台',
    buildingIds: [
      'exosuit_forge_atmo',
      'exosuit_forge_atmo_feather',
      'ir_exosuit_forge_atmo_rayon',
      'exosuit_forge_jet',
      'exosuit_forge_lead',
      'exosuit_forge_mask',
    ],
  },
  {
    groupId: 'crafting_table',
    machineName: '工作台',
    buildingIds: [
      'crafting_table_metal_power_bank',
      'crafting_table_uranium_power_bank',
      'crafting_table_gear_balm',
      'crafting_table_gear_balm_tallow',
    ],
  },

  // ---- Ronivan's Legacy - Industrial Revolution (官方 Wiki 全多配方建筑组) ----
  {
    groupId: 'ir_expeller_press',
    machineName: '榨油机',
    buildingIds: [
      'ir_expeller_press',
      'ir_expeller_press_nosh_bean',
      'ir_expeller_press_pincha',
      'ir_expeller_press_meal_lice',
      'ir_expeller_press_balm_lily',
      'ir_expeller_press_grubfruit',
      'ir_expeller_press_sweatcorn',
      'ir_expeller_press_seakomb',
      'ir_expeller_press_plume_squash',
      'ir_expeller_press_pikeapple',
      'ir_expeller_press_slime',
      'ir_expeller_press_seakomb_phyto',
      'ir_expeller_press_amber',
      'ir_expeller_press_gum_wood',
    ],
  },
  {
    groupId: 'ir_anaerobic_digester',
    machineName: '厌氧分解机',
    buildingIds: [
      'ir_anaerobic_digester',
      'ir_anaerobic_digester_algae',
      'ir_anaerobic_digester_husk',
      'ir_anaerobic_digester_meal_lice',
      'ir_anaerobic_digester_bristle_berry',
      'ir_anaerobic_digester_mushroom',
      'ir_anaerobic_digester_bog_jelly',
      'ir_anaerobic_digester_lettuce',
      'ir_anaerobic_digester_sweatcorn',
      'ir_anaerobic_digester_grubfruit',
      'ir_anaerobic_digester_plume_squash',
    ],
  },
  {
    groupId: 'ir_algae_photobioreactor',
    machineName: '藻类光合缸',
    buildingIds: ['ir_algae_photobioreactor', 'ir_algae_photobioreactor_water'],
  },
  {
    groupId: 'ir_slime_cultivator',
    machineName: '粘液培养缸',
    buildingIds: ['ir_slime_cultivator', 'ir_slime_cultivator_po2'],
  },
  {
    groupId: 'ir_coral_cultivator',
    machineName: '珊瑚培育池',
    buildingIds: [
      'ir_coral_cultivator',
      'ir_coral_cultivator_brine',
      'ir_coral_cultivator_chlorine',
    ],
  },
  {
    groupId: 'ir_flocculation',
    machineName: '絮凝筛',
    buildingIds: ['ir_toxic_slurry_processor', 'ir_flocculation_pwater'],
  },
  {
    groupId: 'ir_sulfuric_acid',
    machineName: '硫酸合成器',
    buildingIds: ['ir_sulfuric_acid_synth', 'ir_sulfuric_acid_so2'],
  },
  {
    groupId: 'ir_nitric_acid',
    machineName: '硝酸合成器',
    buildingIds: ['ir_nitric_acid_synth', 'ir_nitric_acid_synth_salt'],
  },
  {
    groupId: 'ir_chemical_mixer',
    machineName: '化学混合装置',
    buildingIds: [
      'ir_chemical_mixer_nitrate',
      'ir_chemical_mixer_sulfuric',
      'ir_chemical_mixer_nitric',
      'ir_chemical_mixer_fertilizer',
      'ir_chemical_mixer_supercoolant',
    ],
  },
  {
    groupId: 'ir_carbon_recycler',
    machineName: '碳回收装置',
    buildingIds: ['ir_carbon_recycler_sabatier', 'ir_carbon_recycler_bosch'],
  },
  {
    groupId: 'ir_chemical_desalinator',
    machineName: '热脱盐器',
    buildingIds: ['ir_chemical_desalinator', 'ir_chemical_desalinator_brine'],
  },
  {
    groupId: 'ir_syngas_reformer',
    machineName: '合成气精炼厂',
    buildingIds: [
      'ir_syngas_reformer',
      'ir_syngas_reformer_plywood',
      'ir_syngas_reformer_gum_wood',
      'ir_syngas_reformer_biomass',
      'ir_syngas_reformer_asphalt',
    ],
  },
  {
    groupId: 'ir_charcoal_kiln',
    machineName: '木材热解窑',
    buildingIds: [
      'ir_charcoal_kiln',
      'ir_charcoal_kiln_plywood',
      'ir_charcoal_kiln_gum_wood',
      'ir_charcoal_kiln_wood_gas',
    ],
  },
  {
    groupId: 'ir_rayon_loom',
    machineName: '人造丝织机',
    buildingIds: [
      'ir_rayon_loom',
      'ir_rayon_loom_seakomb',
      'ir_rayon_loom_plywood',
      'ir_rayon_loom_gum_wood',
    ],
  },
  {
    groupId: 'ir_custom_petroleum_generator',
    machineName: '小型燃油发电机',
    buildingIds: [
      'ir_custom_petroleum_generator',
      'ir_custom_petroleum_generator_ethanol',
      'ir_custom_petroleum_generator_biodiesel',
    ],
  },
  {
    groupId: 'ir_custom_gas_generator',
    machineName: '小型气体发电机',
    buildingIds: [
      'ir_custom_gas_generator',
      'ir_custom_gas_generator_syngas',
      'ir_custom_gas_generator_propane',
    ],
  },
  {
    groupId: 'ir_steam_boiler',
    machineName: '工业蒸汽炉',
    buildingIds: [
      'ir_fuel_boiler',
      'ir_fuel_boiler_peat',
      'ir_wood_boiler',
      'ir_wood_boiler_plywood',
      'ir_wood_boiler_gum_wood',
      'ir_gas_boiler',
      'ir_gas_boiler_syngas',
      'ir_gas_boiler_propane',
      'ir_liquid_boiler',
      'ir_liquid_boiler_ethanol',
      'ir_liquid_boiler_biodiesel',
      'ir_electric_boiler',
    ],
  },
  {
    groupId: 'ir_advanced_kiln',
    machineName: '先进窑炉',
    buildingIds: [
      'ir_advanced_kiln_carbon',
      'ir_advanced_kiln_carbon_wood',
      'ir_advanced_kiln_carbon_plywood',
      'ir_advanced_kiln_carbon_gum_wood',
      'ir_advanced_kiln_carbon_peat',
      'ir_advanced_kiln_ceramic',
      'ir_advanced_kiln_cement',
      'ir_advanced_kiln_coke',
      'ir_carbon_fiber_loom',
      'ir_carbon_fiber_loom_rayon',
      'ir_carbon_fiber_loom_feather',
    ],
  },
  {
    groupId: 'ir_soil_mixer',
    machineName: '土壤搅拌机',
    buildingIds: [
      'ir_soil_mixer',
      'ir_soil_mixer_plywood',
      'ir_soil_mixer_coal',
      'ir_soil_mixer_fertilizer',
      'ir_soil_mixer_fertilizer_phosphorite',
      'ir_soil_mixer_fertilizer_nitrate',
      'ir_soil_mixer_polluted_dirt',
      'ir_soil_mixer_dirt_biomass',
    ],
  },
  {
    groupId: 'ir_jaw_crusher',
    machineName: '颚式破碎机',
    buildingIds: [
      'ir_jaw_crusher',
      'ir_jaw_crusher_salt',
      'ir_jaw_crusher_fossil',
      'ir_jaw_crusher_phosphorus',
      'ir_jaw_crusher_crushed_rock_sand',
      'ir_jaw_crusher_obsidian_sand',
      'ir_jaw_crusher_fullerene',
      'ir_jaw_crusher_eggshell',
    ],
  },
  {
    groupId: 'ir_ball_crusher_mill',
    machineName: '球磨机 - 化学型',
    buildingIds: [
      'ir_ball_crusher_mill_low',
      'ir_ball_crusher_mill_high',
      'ir_ball_crusher_mill_crushed_rock',
    ],
  },
  {
    groupId: 'ir_arc_furnace',
    machineName: '选择性电弧炉',
    buildingIds: [
      'ir_arc_furnace_steel',
      'ir_arc_furnace_steel_lime',
      'ir_arc_furnace_brass',
      'ir_arc_furnace_electrum',
      'ir_arc_furnace_niobium',
      'ir_arc_furnace_rare',
      'ir_arc_furnace_silver_zinc',
    ],
  },
  {
    groupId: 'ir_adv_metal_refinery',
    machineName: '先进金属精炼器',
    buildingIds: [
      'ir_adv_metal_refinery_iron',
      'ir_adv_metal_refinery_copper',
      'ir_adv_metal_refinery_tungsten',
      'ir_adv_metal_refinery_gold',
      'ir_adv_metal_refinery_aluminum',
      'ir_adv_metal_refinery_cobalt',
      'ir_adv_metal_refinery_nickel',
      'ir_adv_metal_refinery_silver',
      'ir_adv_metal_refinery_zinc',
      'ir_adv_metal_refinery_pyrite',
      'ir_adv_metal_refinery_electrum',
      'ir_adv_metal_refinery_cinnabar',
    ],
  },
  {
    groupId: 'ir_plasma_furnace',
    machineName: '等离子熔炉',
    buildingIds: [
      'ir_plasma_furnace',
      'ir_plasma_furnace_iron',
      'ir_plasma_furnace_gold',
      'ir_plasma_furnace_aluminum',
      'ir_plasma_furnace_tungsten',
      'ir_plasma_furnace_cobalt',
      'ir_plasma_furnace_nickel',
      'ir_plasma_furnace_silver',
      'ir_plasma_furnace_zinc',
      'ir_plasma_furnace_pyrite',
      'ir_plasma_furnace_electrum',
      'ir_plasma_furnace_cinnabar',
      'ir_plasma_furnace_steel',
      'ir_plasma_furnace_abyssalite',
      'ir_plasma_furnace_low_sand',
      'ir_plasma_mercury_extractor',
    ],
  },
  {
    groupId: 'ir_voloxidation',
    machineName: '体积氧化煅烧炉',
    buildingIds: ['ir_voloxidation_calcinator', 'ir_voloxidation_calcinator_waste'],
  },
  {
    groupId: 'ir_zippe_centrifuge',
    machineName: '齐佩型气态离心机',
    buildingIds: ['ir_zippe_centrifuge', 'ir_zippe_centrifuge_reprocess'],
  },
  {
    groupId: 'ir_auger_drill',
    machineName: '小行星旋钻机',
    buildingIds: ['ir_auger_drill_copper', 'ir_auger_drill_iron', 'ir_auger_drill'],
  },
  {
    groupId: 'ir_laser_drill',
    machineName: 'Mk II 型小行星旋钻机',
    buildingIds: [
      'ir_laser_drill_basic',
      'ir_laser_drill_steel',
      'ir_laser_drill',
      'ir_laser_drill_guided_soft',
      'ir_laser_drill_guided_aquifer',
      'ir_laser_drill_guided_metals',
      'ir_laser_drill_guided_oil',
      'ir_laser_drill_guided_cryo',
      'ir_laser_drill_guided_mantle',
      'ir_laser_drill_guided_dlc2',
      'ir_laser_drill_guided_dlc4',
      'ir_laser_drill_guided_dlc5',
    ],
  },
  {
    groupId: 'ir_drillbit_forge',
    machineName: '数控加工站',
    buildingIds: [
      'ir_drillbit_forge_copper',
      'ir_drillbit_forge_simple_iron',
      'ir_drillbit_forge_steel',
      'ir_drillbit_forge_mk2_basic',
      'ir_drillbit_forge_mk2_steel',
      'ir_drillbit_forge_tungsten',
      'ir_cnc_drill_guidance',
      'ir_drillbit_forge_diamond',
      'ir_drillbit_forge_gasket_bioplastic',
      'ir_drillbit_forge_gasket_rubber',
      'ir_drillbit_forge_gasket_plastium',
      'ir_drillbit_forge_gasket_fiberglass',
      'ir_cnc_guidance_aquifer',
      'ir_cnc_guidance_cryosphere',
      'ir_cnc_guidance_hard_stratum',
      'ir_cnc_guidance_mantle',
      'ir_cnc_guidance_oil_reserves',
      'ir_cnc_guidance_soft_stratum',
      'ir_cnc_guidance_dlc2',
      'ir_cnc_guidance_dlc4',
      'ir_cnc_guidance_dlc5',
    ],
  },

  // ---- Virtual Thermal Phase-Change Groups (固体融化 / 蒸发裂解 / 深冷液化) ----
  {
    groupId: 'thermal_ice_melter',
    machineName: '热相变 · 冰/雪/凝冻物融化',
    buildingIds: [
      'ice_melter',
      'snow_melter',
      'polluted_ice_melter',
      'brine_ice_melter',
      'polluted_brine_ice_melter',
      'frozen_brackene_melter',
      'frozen_ovolene_melter',
      'frozen_squid_ink_melter',
      'frozen_phyto_oil_melter',
      'frozen_mucin_melter',
    ],
  },
  {
    groupId: 'thermal_cryo_melter',
    machineName: '热相变 · 固态气体/深冷液融化',
    buildingIds: [
      'solid_co2_melter',
      'solid_chlorine_melter',
      'solid_oxygen_melter',
      'solid_hydrogen_melter',
      'solid_methane_melter',
      'solid_ethanol_melter',
      'solid_crude_oil_melter',
      'solid_petroleum_melter',
      'solid_naphtha_melter',
      'solid_mercury_melter',
      'solid_super_coolant_melter',
      'solid_visco_gel_melter',
    ],
  },
  {
    groupId: 'thermal_metal_melter',
    machineName: '热相变 · 金属/矿石高温熔融',
    buildingIds: [
      'copper_ore_melter',
      'copper_melter',
      'iron_ore_melter',
      'iron_melter',
      'rust_iron_melter',
      'gold_amalgam_melter',
      'gold_melter',
      'aluminum_ore_melter',
      'aluminum_melter',
      'cobalt_ore_melter',
      'cobalt_melter',
      'wolframite_melter',
      'tungsten_melter',
      'abyssalite_tungsten_melter',
      'lead_melter',
      'steel_melter',
      'niobium_melter',
      'iridium_melter',
      'nickel_ore_melter',
      'nickel_melter',
      'uranium_ore_melter',
      'salt_melter',
      'sand_glass_melter',
      'glass_melter',
      'rock_magma_melter',
      'regolith_melter',
    ],
  },
  {
    groupId: 'thermal_organic_phase',
    machineName: '热相变 · 有机/化工熔化与热解',
    buildingIds: [
      'plastic_naphtha_melter',
      'brackwax_naphtha_melter',
      'isoresin_naphtha_melter',
      'amber_thermal_melter',
      'peat_coal_cooker',
      'phyto_oil_algae_boiler',
      'tallow_biodiesel_melter',
      'latex_plastic_cooker',
      'coal_carbon_cooker',
      'dirt_sand_cooker',
      'slime_dirt_cooker',
      'sulfur_melter',
      'sucrose_melter',
      'phosphorite_melter',
      'phosphorus_melter',
      'solid_gunk_melter',
      'solid_resin_melter',
      'solid_nuclear_waste_melter',
    ],
  },
  {
    groupId: 'thermal_liquid_boiler',
    machineName: '热相变 · 液体蒸发与高温裂解',
    buildingIds: [
      'thermal_oil_boiler',
      'crude_oil_sour_gas_boiler',
      'sour_gas_boiler',
      'petroleum_sour_gas_cracker',
      'salt_water_boiler',
      'brine_boiler',
      'pwater_boiler',
      'polluted_brine_boiler',
      'brackwax_boiler',
      'mucin_boiler',
      'resin_isoresin_boiler',
      'ir_sulfuric_acid_boiler',
    ],
  },
  {
    groupId: 'thermal_gas_condenser',
    machineName: '热相变 · 气体深冷液化',
    buildingIds: [
      'sour_gas_condenser',
      'methane_condenser',
      'liquid_oxygen_condenser',
      'liquid_hydrogen_condenser',
      'chlorine_condenser',
    ],
  },
];

const BUILDING_TO_GROUP_MAP: Record<string, RawMachineGroup> = {};
const GROUP_BY_ID_MAP: Record<string, RawMachineGroup> = {};
for (const grp of BUILDING_RECIPE_GROUPS) {
  GROUP_BY_ID_MAP[grp.groupId] = grp;
  for (const id of grp.buildingIds) {
    BUILDING_TO_GROUP_MAP[id] = grp;
  }
}

const CATALOG_MACHINE_GROUP_IDS = new Set<string>();
for (const b of IR_MERGED_BUILDINGS) {
  if (b.machineGroup) CATALOG_MACHINE_GROUP_IDS.add(b.machineGroup);
}

export interface BuildingRecipeOption {
  buildingId: string;
  recipeLabel: string;
  building: BuildingRecipe;
}

export interface BuildingRecipeGroupInfo {
  groupId: string;
  machineName: string;
  options: BuildingRecipeOption[];
}

function buildCompactRecipeLabel(
  b: BuildingRecipe,
  machineName: string,
  matMap: Record<string, MaterialItem>,
): string {
  if (b.recipeLabel) return b.recipeLabel;
  // Extract parenthetical suffix if present, e.g. "螺旋榨油压机（小吃豆）" -> "小吃豆"
  const parenMatch = b.name.match(/[（(]([^）)]+)[）)]/);
  const shortTag = parenMatch
    ? parenMatch[1].trim()
    : b.name.replace(machineName, '').trim() || b.name;
  const inSummary = b.inputs
    .slice(0, 2)
    .map((f) => `${matMap[f.materialId]?.name || f.materialId}`)
    .join('+');
  const outSummary = b.outputs
    .slice(0, 2)
    .map((f) => `${matMap[f.materialId]?.name || f.materialId}`)
    .join('+');
  if (inSummary && outSummary) {
    return `${shortTag} (${inSummary} → ${outSummary})`;
  }
  return shortTag;
}

export function enrichBuildingWithRecipeGroup(b: BuildingRecipe): BuildingRecipe {
  const grp = BUILDING_TO_GROUP_MAP[b.id];
  if (!grp) return b;
  const matMap = ALL_MATERIAL_MAP;
  return {
    ...b,
    machineGroup: b.machineGroup || grp.groupId,
    machineName: b.machineName || grp.machineName,
    recipeLabel: b.recipeLabel || buildCompactRecipeLabel(b, grp.machineName, matMap),
  };
}

/**
 * Returns the switchable recipe group for a given buildingId, filtered to currently active DLCs/MODs.
 * Returns null if the building has only a single active recipe.
 */
export function getBuildingRecipeGroupInfo(
  buildingId: string,
  enabledDlcs?: DlcId[],
): BuildingRecipeGroupInfo | null {
  const dlcKey = getDlcCatalogKey(enabledDlcs);
  let dlcCache = RECIPE_GROUP_INFO_CACHE.get(dlcKey);
  if (!dlcCache) {
    dlcCache = new Map();
    RECIPE_GROUP_INFO_CACHE.set(dlcKey, dlcCache);
  }
  if (dlcCache.has(buildingId)) {
    return dlcCache.get(buildingId) ?? null;
  }

  const activeMap = getActiveBuildingMap(enabledDlcs);
  const activeList = getActiveBuildings(enabledDlcs);
  const matMap = getActiveMaterialMap(enabledDlcs);
  const allowedSet = enabledDlcs ? new Set<DlcId>(['base', ...enabledDlcs]) : null;
  const self = activeMap[buildingId];
  const grp =
    BUILDING_TO_GROUP_MAP[buildingId] ||
    (self?.machineGroup ? GROUP_BY_ID_MAP[self.machineGroup] : undefined) ||
    GROUP_BY_ID_MAP[buildingId];

  const groupId =
    grp?.groupId ||
    self?.machineGroup ||
    (self && CATALOG_MACHINE_GROUP_IDS.has(self.id) ? self.id : undefined);
  if (!groupId) {
    dlcCache.set(buildingId, null);
    return null;
  }

  const machineName =
    grp?.machineName ||
    self?.machineName ||
    self?.name.replace(/[（(].*?[）)]/g, '').trim() ||
    self?.name ||
    groupId;

  const options: BuildingRecipeOption[] = [];
  const seenIds = new Set<string>();

  const tryPush = (b: BuildingRecipe | undefined) => {
    if (!b || seenIds.has(b.id)) return;
    if (allowedSet && !allowedSet.has(b.dlc) && b.id !== buildingId) return;
    seenIds.add(b.id);
    options.push({
      buildingId: b.id,
      recipeLabel: buildCompactRecipeLabel(b, machineName, matMap),
      building: b,
    });
  };

  // 1. Curated order first (if this group exists in BUILDING_RECIPE_GROUPS)
  if (grp) {
    for (const id of grp.buildingIds) {
      tryPush(activeMap[id]);
    }
  }

  // 2. Auto-merge any newly added catalog recipes sharing the same machineGroup (or base groupId)
  for (const b of activeList) {
    if (b.machineGroup === groupId || b.id === groupId) {
      tryPush(b);
    }
  }

  const result =
    options.length <= 1
      ? null
      : {
          groupId,
          machineName,
          options,
        };
  dlcCache.set(buildingId, result);
  return result;
}
