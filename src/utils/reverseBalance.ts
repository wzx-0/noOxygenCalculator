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
  ModuleCritterItem,
  ModulePlantItem,
  ResourceFlow,
} from '../types/oni';
import { computeCritterEggAndSpaceMetrics } from './calculations';

export type ProducerKind = 'building' | 'critter' | 'plant';

export interface ProducerCandidate {
  /** Unique key e.g. "bld:electrolyzer", "crt:stone_hatch:igneous", "plt:plant_clampum" */
  key: string;
  kind: ProducerKind;
  entityId: string;
  dietId?: string;
  dlc: DlcId;
  label: string;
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
  actualOutputPerCycle: number;
  stoppedReason?: 'external' | 'max_depth' | 'cycle_guard' | 'no_producer';
}

export interface AggregatedProducerUnit {
  candidate: ProducerCandidate;
  exactUnits: number;
  appliedUnits: number;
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
  'carbon_dioxide',
  'chlorine',
  'natural_gas',
  'sulfur',
]);

export function buildProducerIndex(enabledDlcs: DlcId[]): Map<string, ProducerCandidate[]> {
  const index = new Map<string, ProducerCandidate[]>();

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
    for (const out of b.outputs) {
      if (out.amountPerCycle <= 0) continue;
      const key = `bld:${b.id}`;
      const isPreferred = getPreferredKey(out.materialId) === key;
      const isThermal = b.category === 'thermal_phase';
      pushCandidate(out.materialId, {
        key,
        kind: 'building',
        entityId: b.id,
        dlc: b.dlc,
        label: `[建筑] ${b.name}${b.vanillaOverrideSummary ? ' (工业革命改版)' : ''}`,
        unitLabel: '台',
        outputPerUnitPerCycle: out.amountPerCycle,
        inputsPerUnit: b.inputs,
        outputsPerUnit: b.outputs,
        powerW: b.powerW,
        heatKdtu: b.heatKdtu,
        priority: isPreferred ? 0 : isThermal ? 25 : 10,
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

    for (const out of effectiveOutputs) {
      if (out.amountPerCycle <= 0) continue;
      const key = `plt:${p.id}`;
      const isPreferred = getPreferredKey(out.materialId) === key;
      pushCandidate(out.materialId, {
        key,
        kind: 'plant',
        entityId: p.id,
        dlc: p.dlc,
        label: `[植物] ${p.name.split('(')[0].trim()}${wildOnly ? ' (仅野生)' : ''}`,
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
    const metrics = computeCritterEggAndSpaceMetrics(c, 1, true, c.isAquatic, 'hatch_meat');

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

      const outMap = new Map<string, number>();
      const addOut = (matId: string, amt: number) => {
        if (amt <= 0) return;
        outMap.set(matId, (outMap.get(matId) || 0) + amt);
      };
      for (const o of diet.outputs) addOut(o.materialId, o.amountPerCycle);
      for (const sh of c.shearingOutputs || []) {
        if (c.id === 'seaquine' && sh.materialId === 'ovolene') {
          if (metrics.seaquineOvoleneKgPerCycle > 0) addOut('ovolene', metrics.seaquineOvoleneKgPerCycle);
        } else {
          addOut(sh.materialId, sh.amountPerCycle);
        }
      }
      if (metrics.meatKgPerCycle > 0) addOut(metrics.meatMaterialId, metrics.meatKgPerCycle);
      if (metrics.eggShellKgPerCycle > 0) addOut('egg_shell', metrics.eggShellKgPerCycle);

      const outputs: ResourceFlow[] = Array.from(outMap.entries()).map(([materialId, amountPerCycle]) => ({
        materialId,
        amountPerCycle,
      }));

      for (const out of outputs) {
        const key = `crt:${c.id}:${diet.id}`;
        const isPreferred = getPreferredKey(out.materialId) === key;
        const dietShort = diet.label.split('(')[0].trim();
        pushCandidate(out.materialId, {
          key,
          kind: 'critter',
          entityId: c.id,
          dietId: diet.id,
          dlc: c.dlc,
          label: `[动物] ${c.name} · ${dietShort}`,
          unitLabel: '只',
          outputPerUnitPerCycle: out.amountPerCycle,
          inputsPerUnit: inputs,
          outputsPerUnit: outputs,
          powerW: 0,
          heatKdtu: 0,
          tilesPerCritter: c.tilesPerCritter,
          priority: isPreferred ? 0 : 22,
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
}): ReverseBalanceResult {
  const {
    targetMaterialId,
    targetAmountPerCycle,
    maxDepth,
    enabledDlcs,
    producerOverrides = {},
    roundUp = true,
    expandMode = 'all',
  } = params;

  const index = buildProducerIndex(enabledDlcs);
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
    const overrideKey = producerOverrides[materialId];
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
    const actualOutputPerCycle = appliedUnits * producer.outputPerUnitPerCycle;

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
      actualOutputPerCycle,
    });

    const existing = aggregatedMap.get(producer.key);
    if (existing) {
      existing.exactUnits += exactUnits;
      existing.appliedUnits = roundUp
        ? Math.max(1, Math.ceil(existing.exactUnits - 1e-6))
        : Number(existing.exactUnits.toFixed(2));
    } else {
      aggregatedMap.set(producer.key, {
        candidate: producer,
        exactUnits,
        appliedUnits,
      });
    }

    // Recurse on upstream inputs using exactUnits (or appliedUnits when roundUp)
    const nextAncestors = new Set(ancestors);
    nextAncestors.add(materialId);
    const scaleForInputs = roundUp ? appliedUnits : exactUnits;
    const isPrimaryOnly = expandMode === 'primary_only';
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
    const count = item.appliedUnits;
    netPowerW -= item.candidate.powerW * count; // negative building.powerW = generation -> positive netPowerW
    netHeatKdtu += item.candidate.heatKdtu * count;
    if (item.candidate.kind === 'critter' && item.candidate.tilesPerCritter) {
      totalCritterTiles += Math.ceil(count) * item.candidate.tilesPerCritter;
    }
    for (const inp of item.candidate.inputsPerUnit) {
      const cur = flowMap.get(inp.materialId) || { prod: 0, cons: 0 };
      cur.cons += inp.amountPerCycle * count;
      flowMap.set(inp.materialId, cur);
    }
    for (const out of item.candidate.outputsPerUnit) {
      const cur = flowMap.get(out.materialId) || { prod: 0, cons: 0 };
      cur.prod += out.amountPerCycle * count;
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
      // If exactUnits < count, suggest exact matching uptime% when fractional!
      const suggestedUptime =
        !result.roundUp && item.exactUnits < count
          ? Math.max(5, Math.min(100, Math.round((item.exactUnits / count) * 100)))
          : 100;
      buildings.push({
        instanceId: `ub-rev-${ts}-${idx}-${c.entityId}`,
        buildingId: c.entityId,
        count,
        uptimePercent: suggestedUptime,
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
        eggMode: 'hatch_meat',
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
