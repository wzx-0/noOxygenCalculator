import {
  ALL_BUILDING_MAP,
  getActiveBuildings,
  getActiveMaterialMap,
  isIndustrialRevEnabled,
} from '../data/activeCatalog';
import { CRITTERS, CRITTER_MAP } from '../data/critters';
import { getPlantOutputMultiplier, isWildOnlyPlant } from '../data/envSpecs';
import { WIKI_PLANTS, WIKI_PLANT_MAP } from '../data/wikiGraph';
import {
  BuildingEntry,
  DlcId,
  EggOutputMode,
  ModuleCritterItem,
  ModulePlantItem,
  ResourceFlow,
} from '../types/oni';
import {
  computeCritterEggAndSpaceMetrics,
  isStochasticBuilding,
  isStochasticFlow,
} from './calculations';

export type ProducerKind = 'building' | 'critter' | 'plant';

export interface FoodEnergySpec {
  /** kcal per 1 material unit (1 for food_kcal, kcal/kg for meat/egg/fillet, kcal/份 for crops) */
  kcalPerUnit: number;
  unitLabel: string;
  isCookedEnergy?: boolean;
  basisLabel: string;
}

/**
 * Food energy metadata for reverse balancing food targets in kcal/cycle.
 * Covers both cooked dish energy (food_kcal) and raw edible food materials.
 */
export const FOOD_ENERGY_BY_MATERIAL: Record<string, FoodEnergySpec> = {
  food_kcal: {
    kcalPerUnit: 1,
    unitLabel: 'kcal',
    isCookedEnergy: true,
    basisLabel: '成品料理热量',
  },
  meat: { kcalPerUnit: 1600, unitLabel: 'kg', basisLabel: '生肉 1,600 kcal/kg' },
  pacu_fillet: { kcalPerUnit: 1000, unitLabel: 'kg', basisLabel: '生鱼片 1,000 kcal/kg' },
  tough_meat: { kcalPerUnit: 1600, unitLabel: 'kg', basisLabel: '硬肉 1,600 kcal/kg' },
  raw_egg: { kcalPerUnit: 2800, unitLabel: 'kg', basisLabel: '生蛋(煎蛋卷等效) 2,800 kcal/kg' },
  omelette: { kcalPerUnit: 2800, unitLabel: '份', basisLabel: '煎蛋卷(产蛋失活加热) 2,800 kcal/份' },
  meal_lice: { kcalPerUnit: 600, unitLabel: '份', basisLabel: '米虱 600 kcal/份' },
  bristle_berry: { kcalPerUnit: 1600, unitLabel: '份', basisLabel: '毛刺浆果 1,600 kcal/份' },
  mushroom: { kcalPerUnit: 2400, unitLabel: '份', basisLabel: '蘑菇 2,400 kcal/份' },
  lettuce: { kcalPerUnit: 400, unitLabel: '份', basisLabel: '海生菜 400 kcal/份' },
  bog_jelly: { kcalPerUnit: 1840, unitLabel: '份', basisLabel: '沼浆果冻 1,840 kcal/份' },
  grubfruit: { kcalPerUnit: 250, unitLabel: '份', basisLabel: '虫果 250 kcal/份' },
  spindly_grubfruit: { kcalPerUnit: 800, unitLabel: '份', basisLabel: '贫瘠虫果 800 kcal/份' },
  pikeapple: { kcalPerUnit: 800, unitLabel: '个', basisLabel: '刺壳果 800 kcal/个' },
  plume_squash_fruit: { kcalPerUnit: 4000, unitLabel: '个', basisLabel: '羽叶果薯 4,000 kcal/个' },
  sherberry: { kcalPerUnit: 800, unitLabel: '份', basisLabel: '雪莓 800 kcal/份' },
  ovagro_fig: { kcalPerUnit: 325, unitLabel: '颗', basisLabel: '漫花果 325 kcal/颗' },
  sweatcorn: { kcalPerUnit: 800, unitLabel: '份', basisLabel: '汗甜玉米 800 kcal/份' },
  snac_fruit: { kcalPerUnit: 800, unitLabel: '份', basisLabel: '菌斑果 800 kcal/份' },
  pretzel_root: { kcalPerUnit: 600, unitLabel: '个', basisLabel: '盐棒 600 kcal/个' },
  mush_bar: { kcalPerUnit: 800, unitLabel: '份', basisLabel: '软泥棒 800 kcal/份' },
  tonic_root: { kcalPerUnit: 1200, unitLabel: '份', basisLabel: '美味根果 1,200 kcal/份' },
};

export function getFoodEnergySpec(materialId: string): FoodEnergySpec | null {
  return FOOD_ENERGY_BY_MATERIAL[materialId] || null;
}

export interface ProducerCandidate {
  /** Unique key e.g. "bld:electrolyzer", "crt:stone_hatch:igneous", "crt:pacu:algae_pacu:egg", "plt:plant_clampum" */
  key: string;
  kind: ProducerKind;
  entityId: string;
  dietId?: string;
  /** Egg handling mode applied when converting critter candidates into module entries */
  eggMode?: EggOutputMode;
  dlc: DlcId;
  label: string;
  /** Clean display title without bracket prefix for icon-based pickers */
  displayName?: string;
  /** Concise mode/route note for picker subtitle */
  routeTag?: string;
  /** Unified icon key for EntityIcon */
  iconKey?: string;
  unitLabel: '台' | '只' | '株';
  /** Amount of the queried output material produced per 1 unit per cycle */
  outputPerUnitPerCycle: number;
  /** All inputs per 1 unit per cycle */
  inputsPerUnit: ResourceFlow[];
  /** All outputs per 1 unit per cycle */
  outputsPerUnit: ResourceFlow[];
  powerW: number;
  heatKdtu: number;
  tilesPerCritter?: number;
  isWildOnly?: boolean;
  /** True when the candidate produces probabilistic/range mining outputs (reverse solver always uses expected yield) */
  isStochastic?: boolean;
  /** Ranking hint (lower = preferred default) */
  priority: number;
}

export interface ReverseChainStep {
  stepId: string;
  depth: number;
  materialId: string;
  requiredPerCycle: number;
  selectedKey: string; // '__external__' or ProducerCandidate.key
  selectedProducer: ProducerCandidate | null;
  candidates: ProducerCandidate[];
  exactUnits: number;
  appliedUnits: number;
  /** Suggested operating uptime% when a building is rounded up above exactUnits */
  suggestedUptimePercent?: number;
  actualOutputPerCycle: number;
  stoppedReason?: 'external' | 'max_depth' | 'cycle_guard' | 'no_producer';
}

export interface AggregatedProducerUnit {
  candidate: ProducerCandidate;
  exactUnits: number;
  appliedUnits: number;
  suggestedUptimePercent?: number;
}

export interface ReverseBalanceResult {
  targetMaterialId: string;
  targetAmountPerCycle: number;
  maxDepth: number;
  roundUp: boolean;
  steps: ReverseChainStep[];
  aggregatedUnits: AggregatedProducerUnit[];
  externalInputs: Array<{ materialId: string; amountPerCycle: number }>;
  netOutputs: Array<{ materialId: string; amountPerCycle: number }>;
  netPowerW: number;
  netHeatKdtu: number;
  totalCritterTiles: number;
}

const PREFERRED_PRODUCER_BY_MATERIAL: Record<string, string> = {
  oxygen: 'bld:electrolyzer',
  hydrogen: 'bld:electrolyzer',
  steel: 'bld:metal_refinery_steel',
  iron: 'bld:metal_refinery_iron',
  copper: 'bld:metal_refinery_copper',
  gold: 'bld:metal_refinery_gold',
  aluminum: 'bld:metal_refinery_aluminum',
  cobalt: 'bld:metal_refinery_cobalt',
  tungsten: 'bld:metal_refinery_tungsten',
  nickel: 'bld:metal_refinery_nickel',
  refined_carbon: 'bld:kiln_carbon',
  ceramic: 'bld:kiln_ceramic',
  glass: 'bld:glass_forge',
  plastic: 'bld:polymer_press',
  petroleum: 'bld:thermal_oil_boiler',
  crude_oil: 'bld:oil_well',
  ethanol: 'bld:ethanol_distiller',
  bleach_stone: 'bld:bleach_stone_hopper',
  oxylite: 'bld:oxylite_refinery',
  lime: 'bld:rock_crusher_lime',
  sand: 'bld:rock_crusher_sand',
  water: 'bld:water_sieve',
  caviar: 'bld:ovolene_processor',
  ovolene: 'crt:seaquine:pearl_seaquine',
  pearl: 'plt:plant_clampum',
  rubber: 'bld:vulcanizer_rubber',
  latex: 'bld:plant_pulverizer_latex',
  gum_wood: 'plt:plant_gum_palm',
  phyto_oil: 'bld:plant_pulverizer_phyto',
  seakomb_leaf: 'plt:plant_seakomb',
  plywood: 'bld:plywood_press',
  biodiesel: 'bld:emulsifier_biodiesel',
  enriched_uranium: 'bld:uranium_centrifuge',
  diamond: 'bld:diamond_press',
  thermium: 'bld:molecular_forge_thermium',
  insulation: 'bld:molecular_forge_insulation',
  super_coolant: 'bld:molecular_forge_super_coolant',
  visco_gel: 'bld:molecular_forge_visco_gel',
  fullerene: 'bld:molecular_forge_fullerene',
  plastium: 'bld:molecular_forge_plastium',
  coal: 'crt:stone_hatch:igneous',
  wood: 'plt:plant_arbor_tree',
  reed_fiber: 'plt:plant_thimble_reed',
  feather_fiber: 'crt:rhex:dartle_meat_rhex',
  brine_ice: 'crt:rhex:dartle_meat_rhex',
  dewdrip: 'plt:plant_dewdripper',
  algae: 'crt:leafy_lumb:ovagro_leafy',
  meat: 'crt:stone_hatch:igneous',
  tough_meat: 'crt:lumb:ovagro_lumb_base',
  pacu_fillet: 'crt:pacu:algae_pacu',
  raw_egg: 'crt:pacu:algae_pacu:egg',
  omelette: 'crt:pacu:algae_pacu:omelette',
  food_kcal: 'bld:microbe_musher_berry_sludge',
  bristle_berry: 'plt:plant_bristle_blossom',
  sleet_wheat_grain: 'plt:plant_sleet_wheat',
  mushroom: 'plt:plant_dusk_cap',
  meal_lice: 'plt:plant_mealwood',
  pincha_peppernut: 'plt:plant_pincha_pepper',
  nosh_bean: 'plt:plant_nosh_sprout',
  lettuce: 'plt:plant_waterweed',
  bog_jelly: 'plt:plant_bog_bucket',
  grubfruit: 'plt:plant_grubfruit',
  spindly_grubfruit: 'plt:plant_spindly_grubfruit',
  plume_squash_fruit: 'plt:plant_plume_squash',
  pikeapple: 'plt:plant_pikeapple_bush',
  sweatcorn: 'plt:plant_sweatcorn',
  sherberry: 'plt:plant_sherberry',
  snac_fruit: 'plt:plant_snactus',
  mush_bar: 'bld:microbe_musher_mush_bar',
  tonic_root: 'crt:delecta_vole:regolith_delecta',
  gear_balm: 'bld:crafting_table_gear_balm',
  nori: 'plt:plant_aquatic_kelp',
  amber: 'plt:plant_lura',
  resin: 'bld:emulsifier_amber_resin',
  isoresin: 'bld:resin_isoresin_boiler',
  peat: 'crt:lumb:ovagro_lumb_base',
  ovagro_fig: 'plt:plant_ovagro_vine',
  brackene: 'bld:plant_pulverizer_brackene',
  brackwax: 'bld:brackwax_boiler',
  tallow: 'crt:spigot_seal:nectar_seal',
  nectar: 'plt:plant_bonbon_tree',
  lubricant: 'bld:emulsifier_lubricant',
  liquid_chlorine: 'bld:chlorine_condenser',
  liquid_oxygen: 'bld:liquid_oxygen_condenser',
  liquid_hydrogen: 'bld:liquid_hydrogen_condenser',
  liquid_methane: 'bld:methane_condenser',
  // Ronivan's Legacy - Industrial Revolution preferred producers (官方 Wiki 校准)
  rayon_fiber: 'bld:ir_rayon_loom',
  sulfuric_acid: 'bld:ir_sulfuric_acid_synth',
  sulfur_dioxide: 'bld:ir_sulfuric_acid_boiler',
  nitric_acid: 'bld:ir_nitric_acid_synth',
  ammonia_gas: 'bld:ir_chemical_desalinator_brine',
  ammonia_water: 'bld:ir_endothermic_unit',
  nitrate_crystal: 'bld:ir_chemical_mixer_nitrate',
  refined_phosphorus: 'bld:ir_jaw_crusher_phosphorus',
  sour_water: 'bld:ir_oil_cracker',
  raw_natural_gas: 'bld:oil_well',
  propane: 'bld:ir_raw_gas_refinery_raw',
  nitrogen_gas: 'bld:ir_air_separator_o2',
  syngas: 'bld:ir_syngas_reformer',
  wood_gas: 'bld:ir_charcoal_kiln_wood_gas',
  borax: 'bld:ir_jaw_crusher_salt',
  crushed_rock: 'bld:ir_jaw_crusher',
  slag_cement: 'bld:ir_advanced_kiln_cement',
  metallurgical_coke: 'bld:ir_advanced_kiln_coke',
  vulcanized_rubber: 'bld:ir_drillbit_forge_diamond',
  vegetable_oil: 'bld:ir_expeller_press',
  biomass: 'bld:ir_expeller_press',
  bioplastic: 'bld:ir_bioplastic_extruder',
  low_grade_metallic_sand: 'bld:ir_ball_crusher_mill_low',
  high_grade_metallic_sand: 'bld:ir_ball_crusher_mill_high',
  brass: 'bld:ir_arc_furnace_brass',
  electrum: 'bld:ir_arc_furnace_electrum',
  silver: 'bld:ir_metal_refinery_silver',
  zinc: 'bld:ir_metal_refinery_zinc',
  drillbit_copper: 'bld:ir_drillbit_forge_copper',
  drillbit_steel: 'bld:ir_drillbit_forge_steel',
  drillbit_tungsten: 'bld:ir_drillbit_forge_tungsten',
  drillbit_diamond: 'bld:ir_drillbit_forge_diamond_bit',
  yellowcake: 'bld:ir_voloxidation_calcinator',
  plutonium: 'bld:ir_zippe_centrifuge_reprocess',
  radium: 'bld:ir_zippe_centrifuge_reprocess',
  radfuel_pellet: 'bld:ir_radfuel_press',
  asphalt: 'bld:ir_oil_cracker',
  carbon_fiber: 'bld:ir_carbon_fiber_loom',
};

const IR_PREFERRED_OVERRIDES: Record<string, string> = {
  steel: 'bld:ir_arc_furnace_steel',
  biodiesel: 'bld:ir_biodiesel_refinery',
  enriched_uranium: 'bld:ir_zippe_centrifuge',
  algae: 'bld:ir_algae_growing_basin',
  steam: 'bld:ir_electric_boiler',
  fertilizer: 'bld:ir_soil_mixer_fertilizer',
  phyto_oil: 'bld:ir_bio_lubricant_mixer',
  resin: 'bld:ir_expeller_press_amber',
};

/** Raw earth/geyser/base resources that usually stop recursion unless overridden */
const NATURAL_LEAF_MATERIALS = new Set<string>([
  'water',
  'polluted_water',
  'salt_water',
  'brine',
  'polluted_brine',
  'sandstone',
  'igneous_rock',
  'granite',
  'sedimentary_rock',
  'abyssalite',
  'iron_ore',
  'copper_ore',
  'gold_amalgam',
  'aluminum_ore',
  'cobalt_ore',
  'wolframite',
  'uranium_ore',
  'cinnabar_ore',
  'nickel_ore',
  'graphite',
  'niobium',
  'regolith',
  'snow',
  'ice',
  'dirt',
  'carbon_dioxide',
  'chlorine',
  'natural_gas',
  'sulfur',
]);

export function buildProducerIndex(
  enabledDlcs: DlcId[],
  options?: { autoHeatOmelette?: boolean },
): Map<string, ProducerCandidate[]> {
  const index = new Map<string, ProducerCandidate[]>();
  const autoHeatOmelette = Boolean(options?.autoHeatOmelette);

  const pushCandidate = (materialId: string, cand: ProducerCandidate) => {
    if (cand.outputPerUnitPerCycle <= 0) return;
    const list = index.get(materialId) || [];
    list.push(cand);
    index.set(materialId, list);
  };

  // 1. Buildings (at 100% uptime, no support buff baseline)
  const activeBuildings = getActiveBuildings(enabledDlcs);
  const irOn = isIndustrialRevEnabled(enabledDlcs);
  const getPreferredKey = (matId: string): string | undefined =>
    (irOn && IR_PREFERRED_OVERRIDES[matId]) || PREFERRED_PRODUCER_BY_MATERIAL[matId];

  for (const b of activeBuildings) {
    if (!enabledDlcs.includes(b.dlc)) continue;
    if (b.outputs.length === 0) continue;
    // Egg Cracker has zero modeled inputs in catalog; raw_egg must be backed by real egg-laying critters
    if (b.id === 'egg_cracker') continue;
    const isStochastic = isStochasticBuilding(b);
    for (const out of b.outputs) {
      if (out.amountPerCycle <= 0) continue;
      const key = `bld:${b.id}`;
      const isPreferred = getPreferredKey(out.materialId) === key;
      const isThermal = b.category === 'thermal_phase';
      const outIsStochastic = isStochasticFlow(out);
      const routeTag = outIsStochastic
        ? '随机产出 · 按期望反推'
        : isStochastic
          ? '含随机伴生 · 期望口径'
          : b.vanillaOverrideSummary
            ? '工业革命改版'
            : undefined;
      pushCandidate(out.materialId, {
        key,
        kind: 'building',
        entityId: b.id,
        dlc: b.dlc,
        label: `[建筑] ${b.name}${outIsStochastic ? ' (随机期望)' : b.vanillaOverrideSummary ? ' (工业革命改版)' : ''}`,
        displayName: b.name,
        routeTag,
        iconKey: b.iconKey,
        unitLabel: '台',
        outputPerUnitPerCycle: out.amountPerCycle,
        inputsPerUnit: b.inputs,
        outputsPerUnit: b.outputs,
        powerW: b.powerW,
        heatKdtu: b.heatKdtu,
        isStochastic: outIsStochastic || isStochastic,
        priority: isPreferred ? 0 : isThermal ? 25 : outIsStochastic ? 16 : 10,
      });
    }
  }

  // 2. Plants (domestic 1.0x or wild_only natural yield)
  for (const p of WIKI_PLANTS) {
    if (!enabledDlcs.includes(p.dlc)) continue;
    if (p.outputs.length === 0) continue;
    const wildOnly = isWildOnlyPlant(p.id);
    const mult = getPlantOutputMultiplier(p.id, wildOnly);
    const effectiveInputs = wildOnly ? [] : p.inputs;
    const effectiveOutputs = p.outputs.map((o) => ({
      materialId: o.materialId,
      amountPerCycle: o.amountPerCycle * mult,
    }));
    const cleanPlantName = p.name.split('(')[0].trim();

    for (const out of effectiveOutputs) {
      if (out.amountPerCycle <= 0) continue;
      const key = `plt:${p.id}`;
      const isPreferred = getPreferredKey(out.materialId) === key;
      pushCandidate(out.materialId, {
        key,
        kind: 'plant',
        entityId: p.id,
        dlc: p.dlc,
        label: `[植物] ${cleanPlantName}${wildOnly ? ' (仅野生)' : ''}`,
        displayName: cleanPlantName,
        routeTag: wildOnly ? '仅野生种植' : '人工栽培',
        iconKey: p.iconKey,
        unitLabel: '株',
        outputPerUnitPerCycle: out.amountPerCycle,
        inputsPerUnit: effectiveInputs,
        outputsPerUnit: effectiveOutputs,
        powerW: 0,
        heatKdtu: 0,
        isWildOnly: wildOnly,
        priority: isPreferred ? 0 : wildOnly ? 45 : 18,
      });
    }
  }

  // 3. Critters (tame & happy baseline, per diet)
  for (const c of CRITTERS) {
    if (!enabledDlcs.includes(c.dlc)) continue;
    const meatMetrics = computeCritterEggAndSpaceMetrics(c, 1, true, c.isAquatic, 'hatch_meat');
    const eggMetrics =
      c.eggsPerCycleHappy > 0
        ? computeCritterEggAndSpaceMetrics(c, 1, true, c.isAquatic, 'crack_grill_omelette')
        : null;
    const binHeatMetrics =
      c.eggsPerCycleHappy > 0
        ? computeCritterEggAndSpaceMetrics(c, 1, true, c.isAquatic, 'bin_heat_omelette')
        : null;
    const autoHeatMetrics = autoHeatOmelette ? binHeatMetrics : null;

    for (const diet of c.diets) {
      const inputs: ResourceFlow[] = [];
      if (diet.input && diet.input.amountPerCycle > 0) {
        inputs.push({ materialId: diet.input.materialId, amountPerCycle: diet.input.amountPerCycle });
      }
      if (diet.livePlant?.plantFertilizer) {
        inputs.push({
          materialId: diet.livePlant.plantFertilizer.materialId,
          amountPerCycle:
            diet.livePlant.plantFertilizer.amountPerCycle * diet.livePlant.domesticPerCritter,
        });
      }

      const dietShort = diet.label.split('(')[0].trim();

      const buildBaseOutMap = (m: typeof meatMetrics) => {
        const map = new Map<string, number>();
        const addOut = (matId: string, amt: number) => {
          if (amt <= 0) return;
          map.set(matId, (map.get(matId) || 0) + amt);
        };
        for (const o of diet.outputs) addOut(o.materialId, o.amountPerCycle);
        for (const sh of c.shearingOutputs || []) {
          if (c.id === 'seaquine' && sh.materialId === 'ovolene') {
            if (m.seaquineOvoleneKgPerCycle > 0) addOut('ovolene', m.seaquineOvoleneKgPerCycle);
          } else {
            addOut(sh.materialId, sh.amountPerCycle);
          }
        }
        return { map, addOut };
      };

      // 3a. Standard hatch-for-meat ranching candidates
      const { map: meatOutMap, addOut: addMeatOut } = buildBaseOutMap(meatMetrics);
      if (meatMetrics.meatKgPerCycle > 0) {
        addMeatOut(meatMetrics.meatMaterialId, meatMetrics.meatKgPerCycle);
      }
      if (meatMetrics.eggShellKgPerCycle > 0) {
        addMeatOut('egg_shell', meatMetrics.eggShellKgPerCycle);
      }
      const meatOutputs: ResourceFlow[] = Array.from(meatOutMap.entries()).map(
        ([materialId, amountPerCycle]) => ({
          materialId,
          amountPerCycle,
        }),
      );

      for (const out of meatOutputs) {
        const key = `crt:${c.id}:${diet.id}`;
        const isPreferred = getPreferredKey(out.materialId) === key;
        pushCandidate(out.materialId, {
          key,
          kind: 'critter',
          entityId: c.id,
          dietId: diet.id,
          eggMode: 'hatch_meat',
          dlc: c.dlc,
          label: `[动物] ${c.name} · ${dietShort}`,
          displayName: c.name,
          routeTag: dietShort,
          iconKey: c.iconKey,
          unitLabel: '只',
          outputPerUnitPerCycle: out.amountPerCycle,
          inputsPerUnit: inputs,
          outputsPerUnit: meatOutputs,
          powerW: 0,
          heatKdtu: 0,
          tilesPerCritter: c.tilesPerCritter,
          priority: isPreferred ? 0 : 22,
        });
      }

      // 3b. Dedicated egg-laying candidates for raw_egg (used by Mushroom Quiche, Omelette, etc.)
      if (eggMetrics && eggMetrics.rawEggKgPerCycle > 1e-4) {
        const { map: eggOutMap, addOut: addEggOut } = buildBaseOutMap(eggMetrics);
        addEggOut('raw_egg', eggMetrics.rawEggKgPerCycle);
        if (eggMetrics.eggShellKgPerCycle > 0) {
          addEggOut('egg_shell', eggMetrics.eggShellKgPerCycle);
        }
        if (eggMetrics.meatKgPerCycle > 0) {
          addEggOut(eggMetrics.meatMaterialId, eggMetrics.meatKgPerCycle);
        }
        const eggOutputs: ResourceFlow[] = Array.from(eggOutMap.entries()).map(
          ([materialId, amountPerCycle]) => ({
            materialId,
            amountPerCycle,
          }),
        );
        const eggKey = `crt:${c.id}:${diet.id}:egg`;
        const isPreferredEgg = getPreferredKey('raw_egg') === eggKey;
        pushCandidate('raw_egg', {
          key: eggKey,
          kind: 'critter',
          entityId: c.id,
          dietId: diet.id,
          eggMode: 'crack_grill_omelette',
          dlc: c.dlc,
          label: `[动物产蛋] ${c.name} · ${dietShort}`,
          displayName: c.name,
          routeTag: `${dietShort} · 敲蛋产蛋液`,
          iconKey: c.iconKey,
          unitLabel: '只',
          outputPerUnitPerCycle: eggMetrics.rawEggKgPerCycle,
          inputsPerUnit: inputs,
          outputsPerUnit: eggOutputs,
          powerW: 0,
          heatKdtu: 0,
          tilesPerCritter: c.tilesPerCritter,
          priority: isPreferredEgg ? 0 : 14,
        });
      }

      // 3b-2. Dedicated bin-heat inactivation Omelette candidates (used by Mushroom Quiche Omelette route & direct omelette target)
      if (binHeatMetrics && binHeatMetrics.rawEggKgPerCycle > 1e-4) {
        const { map: omOutMap, addOut: addOmOut } = buildBaseOutMap(binHeatMetrics);
        addOmOut('omelette', binHeatMetrics.rawEggKgPerCycle);
        if (binHeatMetrics.eggShellKgPerCycle > 0) {
          addOmOut('egg_shell', binHeatMetrics.eggShellKgPerCycle);
        }
        if (binHeatMetrics.meatKgPerCycle > 0) {
          addOmOut(binHeatMetrics.meatMaterialId, binHeatMetrics.meatKgPerCycle);
        }
        const omOutputs: ResourceFlow[] = Array.from(omOutMap.entries()).map(
          ([materialId, amountPerCycle]) => ({
            materialId,
            amountPerCycle,
          }),
        );
        const omKey = `crt:${c.id}:${diet.id}:omelette`;
        const isPreferredOm = getPreferredKey('omelette') === omKey;
        pushCandidate('omelette', {
          key: omKey,
          kind: 'critter',
          entityId: c.id,
          dietId: diet.id,
          eggMode: 'bin_heat_omelette',
          dlc: c.dlc,
          label: `[热室煎蛋] ${c.name} · ${dietShort}`,
          displayName: c.name,
          routeTag: `${dietShort} · 产蛋失活加热 (>70.85°C 免烤炉)`,
          iconKey: c.iconKey,
          unitLabel: '只',
          outputPerUnitPerCycle: binHeatMetrics.rawEggKgPerCycle,
          inputsPerUnit: inputs,
          outputsPerUnit: omOutputs,
          powerW: 0,
          heatKdtu: 0,
          tilesPerCritter: c.tilesPerCritter,
          priority: isPreferredOm ? 0 : 12,
        });
      }

      // 3c. Auto-heated Omelette candidates (>71.1°C thermal room, 0W no Electric Grill)
      if (autoHeatMetrics && autoHeatMetrics.autoHeatedOmeletteKcalPerCycle > 1e-4) {
        const { map: heatOutMap, addOut: addHeatOut } = buildBaseOutMap(autoHeatMetrics);
        addHeatOut('food_kcal', autoHeatMetrics.autoHeatedOmeletteKcalPerCycle);
        if (autoHeatMetrics.eggShellKgPerCycle > 0) {
          addHeatOut('egg_shell', autoHeatMetrics.eggShellKgPerCycle);
        }
        if (autoHeatMetrics.meatKgPerCycle > 0) {
          addHeatOut(autoHeatMetrics.meatMaterialId, autoHeatMetrics.meatKgPerCycle);
        }
        const heatOutputs: ResourceFlow[] = Array.from(heatOutMap.entries()).map(
          ([materialId, amountPerCycle]) => ({
            materialId,
            amountPerCycle,
          }),
        );
        const autoKey = `crt:${c.id}:${diet.id}:auto_omelette`;
        const isPreferredAuto = getPreferredKey('raw_egg') === `crt:${c.id}:${diet.id}:egg`;
        pushCandidate('food_kcal', {
          key: autoKey,
          kind: 'critter',
          entityId: c.id,
          dietId: diet.id,
          eggMode: 'bin_heat_omelette',
          dlc: c.dlc,
          label: `[热室煎蛋] ${c.name} · ${dietShort}`,
          displayName: `${c.name} · 热室自动煎蛋`,
          routeTag: `${dietShort} · >71.1°C 箱子失活免烤炉`,
          iconKey: c.iconKey,
          unitLabel: '只',
          outputPerUnitPerCycle: autoHeatMetrics.autoHeatedOmeletteKcalPerCycle,
          inputsPerUnit: inputs,
          outputsPerUnit: heatOutputs,
          powerW: 0,
          heatKdtu: 0,
          tilesPerCritter: c.tilesPerCritter,
          priority: isPreferredAuto ? 0 : 12,
        });
      }
    }
  }

  // Sort candidates per material: priority asc, then output rate desc
  for (const list of index.values()) {
    list.sort((a, b) => {
      if (a.priority !== b.priority) return a.priority - b.priority;
      return b.outputPerUnitPerCycle - a.outputPerUnitPerCycle;
    });
  }

  return index;
}

export function getProducibleMaterialIds(enabledDlcs: DlcId[]): string[] {
  const index = buildProducerIndex(enabledDlcs);
  const activeMatMap = getActiveMaterialMap(enabledDlcs);
  return Array.from(index.keys())
    .filter((id) => Boolean(activeMatMap[id]))
    .sort((a, b) => (activeMatMap[a]?.name || a).localeCompare(activeMatMap[b]?.name || b, 'zh-CN'));
}

export function getProducerSearchIndex(enabledDlcs: DlcId[]): Record<string, string> {
  const index = buildProducerIndex(enabledDlcs);
  const out: Record<string, string> = {};
  for (const [matId, list] of index.entries()) {
    out[matId] = list.map((c) => c.label).join(' ').toLowerCase();
  }
  return out;
}

export function solveReverseProductionChain(params: {
  targetMaterialId: string;
  targetAmountPerCycle: number;
  maxDepth: number;
  enabledDlcs: DlcId[];
  producerOverrides?: Record<string, string>;
  roundUp?: boolean;
  /** 'all' expands every non-leaf input; 'primary_only' expands only 1 primary internal input per layer and leaves others external unless overridden */
  expandMode?: 'all' | 'primary_only';
  /** When true and targeting Omelette, bypass Electric Grill & raw_egg and use >71.1°C thermal room auto-omelette critters */
  autoHeatOmelette?: boolean;
}): ReverseBalanceResult {
  const {
    targetMaterialId,
    targetAmountPerCycle,
    maxDepth,
    enabledDlcs,
    producerOverrides = {},
    roundUp = true,
    expandMode = 'all',
    autoHeatOmelette = false,
  } = params;

  const index = buildProducerIndex(enabledDlcs, { autoHeatOmelette });
  const steps: ReverseChainStep[] = [];
  const aggregatedMap = new Map<string, AggregatedProducerUnit>();
  let stepCounter = 0;

  const expand = (
    materialId: string,
    requiredPerCycle: number,
    depth: number,
    ancestors: Set<string>,
    defaultExternal: boolean = false,
  ) => {
    if (requiredPerCycle <= 1e-4) return;
    const candidates = index.get(materialId) || [];
    const stepId = `step-${++stepCounter}-${materialId}`;
    const rawOverrideKey = producerOverrides[materialId];
    // When auto-heat omelette mode is active for Omelette root, automatically redirect electric_grill_omelette to preferred auto_omelette critter
    let overrideKey = rawOverrideKey;
    if (
      autoHeatOmelette &&
      depth === 1 &&
      materialId === 'food_kcal' &&
      (!rawOverrideKey || rawOverrideKey === 'bld:electric_grill_omelette')
    ) {
      const preferredAuto = candidates.find((c) => c.eggMode === 'bin_heat_omelette');
      if (preferredAuto) {
        overrideKey = preferredAuto.key;
      }
    }
    const hasExplicitProducer = Boolean(
      overrideKey && overrideKey !== '__external__' && candidates.some((c) => c.key === overrideKey),
    );

    // Cycle guard
    if (ancestors.has(materialId)) {
      steps.push({
        stepId,
        depth,
        materialId,
        requiredPerCycle,
        selectedKey: '__external__',
        selectedProducer: null,
        candidates,
        exactUnits: 0,
        appliedUnits: 0,
        actualOutputPerCycle: 0,
        stoppedReason: 'cycle_guard',
      });
      return;
    }

    // No producer available
    if (candidates.length === 0) {
      steps.push({
        stepId,
        depth,
        materialId,
        requiredPerCycle,
        selectedKey: '__external__',
        selectedProducer: null,
        candidates: [],
        exactUnits: 0,
        appliedUnits: 0,
        actualOutputPerCycle: 0,
        stoppedReason: 'no_producer',
      });
      return;
    }

    // Explicit external override
    if (depth > 1 && overrideKey === '__external__') {
      steps.push({
        stepId,
        depth,
        materialId,
        requiredPerCycle,
        selectedKey: '__external__',
        selectedProducer: null,
        candidates,
        exactUnits: 0,
        appliedUnits: 0,
        actualOutputPerCycle: 0,
        stoppedReason: 'external',
      });
      return;
    }

    // Primary-only secondary input defaults to external unless user explicitly selected an internal producer
    if (defaultExternal && !hasExplicitProducer) {
      steps.push({
        stepId,
        depth,
        materialId,
        requiredPerCycle,
        selectedKey: '__external__',
        selectedProducer: null,
        candidates,
        exactUnits: 0,
        appliedUnits: 0,
        actualOutputPerCycle: 0,
        stoppedReason: 'external',
      });
      return;
    }

    // Max depth exceeded (only auto-stop when user has NOT explicitly overridden this input to internal)
    if (depth > maxDepth && !hasExplicitProducer) {
      steps.push({
        stepId,
        depth,
        materialId,
        requiredPerCycle,
        selectedKey: '__external__',
        selectedProducer: null,
        candidates,
        exactUnits: 0,
        appliedUnits: 0,
        actualOutputPerCycle: 0,
        stoppedReason: 'max_depth',
      });
      return;
    }

    // Determine selected producer
    let selectedKey: string;
    if (hasExplicitProducer && overrideKey) {
      selectedKey = overrideKey;
    } else if (depth > 1 && NATURAL_LEAF_MATERIALS.has(materialId)) {
      // Natural raw inputs default to external supply at upstream layers unless user explicitly picks a producer
      selectedKey = '__external__';
    } else {
      selectedKey = candidates[0].key;
    }

    if (selectedKey === '__external__') {
      steps.push({
        stepId,
        depth,
        materialId,
        requiredPerCycle,
        selectedKey: '__external__',
        selectedProducer: null,
        candidates,
        exactUnits: 0,
        appliedUnits: 0,
        actualOutputPerCycle: 0,
        stoppedReason: 'external',
      });
      return;
    }

    const producer = candidates.find((c) => c.key === selectedKey) || candidates[0];
    const exactUnits = requiredPerCycle / producer.outputPerUnitPerCycle;
    const appliedUnits = roundUp ? Math.max(1, Math.ceil(exactUnits - 1e-6)) : Number(exactUnits.toFixed(2));
    const suggestedUptimePercent =
      producer.kind === 'building' && exactUnits < appliedUnits - 1e-4
        ? Math.max(1, Math.min(100, Math.round((exactUnits / appliedUnits) * 100)))
        : 100;
    // Buildings throttle naturally to exact demand (uptime%); critters/plants run at integer headcount when rounded up
    const effectiveScale = producer.kind === 'building' ? exactUnits : roundUp ? appliedUnits : exactUnits;
    const actualOutputPerCycle = effectiveScale * producer.outputPerUnitPerCycle;

    steps.push({
      stepId,
      depth,
      materialId,
      requiredPerCycle,
      selectedKey: producer.key,
      selectedProducer: producer,
      candidates,
      exactUnits,
      appliedUnits,
      suggestedUptimePercent: producer.kind === 'building' ? suggestedUptimePercent : undefined,
      actualOutputPerCycle,
    });

    const existing = aggregatedMap.get(producer.key);
    if (existing) {
      existing.exactUnits += exactUnits;
      existing.appliedUnits = roundUp
        ? Math.max(1, Math.ceil(existing.exactUnits - 1e-6))
        : Number(existing.exactUnits.toFixed(2));
      if (producer.kind === 'building') {
        existing.suggestedUptimePercent =
          existing.exactUnits < existing.appliedUnits - 1e-4
            ? Math.max(1, Math.min(100, Math.round((existing.exactUnits / existing.appliedUnits) * 100)))
            : 100;
      }
    } else {
      aggregatedMap.set(producer.key, {
        candidate: producer,
        exactUnits,
        appliedUnits,
        suggestedUptimePercent: producer.kind === 'building' ? suggestedUptimePercent : undefined,
      });
    }

    // Recurse on upstream inputs:
    // Buildings ALWAYS propagate exact demand (exactUnits) so e.g. 0.20 Musher (8,000 kcal Berry Sludge)
    // asks for 2 berries (12 Bristle Blossoms) + 10 grain (10 Sleet Wheat), NEVER 60 Bristle Blossoms!
    const nextAncestors = new Set(ancestors);
    nextAncestors.add(materialId);
    const scaleForInputs = effectiveScale;
    // For multi-ingredient food dishes (depth 1 targeting food_kcal), expand ALL non-leaf culinary ingredients
    const isFoodDishRoot = depth === 1 && materialId === 'food_kcal';
    const isPrimaryOnly = expandMode === 'primary_only' && !isFoodDishRoot;
    let internalPicked = 0;

    for (const inp of producer.inputsPerUnit) {
      const inpReq = inp.amountPerCycle * scaleForInputs;
      if (inpReq <= 1e-4) continue;
      let forceExt = false;
      if (isPrimaryOnly) {
        const childOverride = producerOverrides[inp.materialId];
        const childCands = index.get(inp.materialId) || [];
        const hasChildInternal = Boolean(
          childOverride &&
          childOverride !== '__external__' &&
          childCands.some((c) => c.key === childOverride)
        );
        const canAutoExpand =
          !NATURAL_LEAF_MATERIALS.has(inp.materialId) &&
          childCands.length > 0 &&
          !nextAncestors.has(inp.materialId);
        if (hasChildInternal) {
          forceExt = false;
        } else if (internalPicked === 0 && canAutoExpand) {
          internalPicked++;
          forceExt = false;
        } else {
          forceExt = true;
        }
      }
      expand(inp.materialId, inpReq, depth + 1, nextAncestors, forceExt);
    }
  };

  expand(targetMaterialId, Math.max(0.01, targetAmountPerCycle), 1, new Set<string>(), false);

  // Compute aggregated net flows, power, heat, critter space
  const aggregatedUnits = Array.from(aggregatedMap.values());
  const flowMap = new Map<string, { prod: number; cons: number }>();
  let netPowerW = 0;
  let netHeatKdtu = 0;
  let totalCritterTiles = 0;

  for (const item of aggregatedUnits) {
    // Buildings operate at exact required throughput (count × uptime%); plants/critters run at applied count
    const effectiveCount = item.candidate.kind === 'building' ? item.exactUnits : item.appliedUnits;
    netPowerW -= item.candidate.powerW * effectiveCount; // negative building.powerW = generation -> positive netPowerW
    netHeatKdtu += item.candidate.heatKdtu * effectiveCount;
    if (item.candidate.kind === 'critter' && item.candidate.tilesPerCritter) {
      totalCritterTiles += Math.ceil(item.appliedUnits) * item.candidate.tilesPerCritter;
    }
    for (const inp of item.candidate.inputsPerUnit) {
      const cur = flowMap.get(inp.materialId) || { prod: 0, cons: 0 };
      cur.cons += inp.amountPerCycle * effectiveCount;
      flowMap.set(inp.materialId, cur);
    }
    for (const out of item.candidate.outputsPerUnit) {
      const cur = flowMap.get(out.materialId) || { prod: 0, cons: 0 };
      cur.prod += out.amountPerCycle * effectiveCount;
      flowMap.set(out.materialId, cur);
    }
  }

  const externalInputs: Array<{ materialId: string; amountPerCycle: number }> = [];
  const netOutputs: Array<{ materialId: string; amountPerCycle: number }> = [];
  for (const [materialId, v] of flowMap.entries()) {
    const net = v.prod - v.cons;
    if (net < -0.01) externalInputs.push({ materialId, amountPerCycle: -net });
    else if (net > 0.01) netOutputs.push({ materialId, amountPerCycle: net });
  }
  externalInputs.sort((a, b) => b.amountPerCycle - a.amountPerCycle);
  netOutputs.sort((a, b) => b.amountPerCycle - a.amountPerCycle);

  return {
    targetMaterialId,
    targetAmountPerCycle,
    maxDepth,
    roundUp,
    steps,
    aggregatedUnits,
    externalInputs,
    netOutputs,
    netPowerW,
    netHeatKdtu,
    totalCritterTiles,
  };
}

/** Convert an aggregated reverse-balance result into workbench module entities */
export function buildModuleEntitiesFromReverseResult(result: ReverseBalanceResult): {
  buildings: BuildingEntry[];
  critters: ModuleCritterItem[];
  plants: ModulePlantItem[];
} {
  const ts = Date.now();
  const buildings: BuildingEntry[] = [];
  const critters: ModuleCritterItem[] = [];
  const plants: ModulePlantItem[] = [];

  result.aggregatedUnits.forEach((item, idx) => {
    const c = item.candidate;
    const count = Math.max(1, Math.ceil(item.appliedUnits));
    if (c.kind === 'building') {
      const bSpec = ALL_BUILDING_MAP[c.entityId];
      if (!bSpec) return;
      // Always match actual operating uptime% when exactUnits < count so e.g. 1 Musher at 20% uptime matches 8,000 kcal
      const suggestedUptime =
        item.exactUnits < count - 1e-4
          ? Math.max(1, Math.min(100, Math.round((item.exactUnits / count) * 100)))
          : 100;
      // For stochastic multi-output drills/mills, pre-bind autoDutyBasis='demand' to the driving target mineral
      const drivingStep = result.steps.find((s) => s.selectedKey === c.key);
      const isStoch = isStochasticBuilding(bSpec);
      buildings.push({
        instanceId: `ub-rev-${ts}-${idx}-${c.entityId}`,
        buildingId: c.entityId,
        count,
        uptimePercent: suggestedUptime,
        ...(isStoch && drivingStep
          ? {
              autoDutyBasis: 'demand' as const,
              autoDutyMaterialId: drivingStep.materialId,
            }
          : {}),
        supportEnabled: false,
        supportStacks: 1,
      });
    } else if (c.kind === 'critter') {
      const crtSpec = CRITTER_MAP[c.entityId];
      if (!crtSpec) return;
      critters.push({
        uid: `uc-rev-${ts}-${idx}-${c.entityId}`,
        critterId: c.entityId,
        dietId: c.dietId || crtSpec.diets[0]?.id || '',
        count,
        tameHappy: true,
        aquaticGroomed: crtSpec.isAquatic,
        eggMode: c.eggMode || 'hatch_meat',
      });
    } else if (c.kind === 'plant') {
      const pltSpec = WIKI_PLANT_MAP[c.entityId];
      if (!pltSpec) return;
      plants.push({
        uid: `up-rev-${ts}-${idx}-${c.entityId}`,
        plantId: c.entityId,
        count,
        wild: isWildOnlyPlant(c.entityId),
      });
    }
  });

  return { buildings, critters, plants };
}
