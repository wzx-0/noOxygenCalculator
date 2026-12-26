import { getActiveMaterials } from '../../data/activeCatalog';
import type { DlcId } from '../../types/oni';

const ALL_DLCS: DlcId[] = ['base', 'spaced_out', 'frosty', 'bionic', 'prehistoric', 'aquatic'];

/**
 * Exact replica of Klei ONI `Hash.SDBMLower(string)` returning a signed 32-bit integer.
 * Verified against `SimHashes.cs` (e.g. `sdbmLower('IgneousRock') === -355957251`).
 */
export function sdbmLower(input: string): number {
  let hash = 0;
  for (let i = 0; i < input.length; i++) {
    const c = input.toLowerCase().charCodeAt(i);
    hash = (c + (hash << 6) + (hash << 16) - hash) | 0;
  }
  return hash;
}

/**
 * Explicit alias table mapping Web `materialId` -> canonical ONI `SimHashes` / `Tag` name.
 * Covers every element where `catalog.json`'s `gamePrefabId` differs from the C# `SimHashes` enum.
 */
export const MATERIAL_ID_TO_ONI_SIM_NAME: Record<string, string> = {
  // Gases
  oxygen: 'Oxygen',
  polluted_oxygen: 'ContaminatedOxygen',
  hydrogen: 'Hydrogen',
  carbon_dioxide: 'CarbonDioxide',
  natural_gas: 'Methane',
  chlorine: 'ChlorineGas',
  steam: 'Steam',
  sour_gas: 'SourGas',
  helium: 'Helium',
  propane: 'Propane',
  rock_gas: 'RockGas',

  // Liquids
  water: 'Water',
  polluted_water: 'DirtyWater',
  salt_water: 'SaltWater',
  brine: 'Brine',
  polluted_brine: 'PollutedBrine',
  crude_oil: 'CrudeOil',
  petroleum: 'Petroleum',
  naphtha: 'Naphtha',
  ethanol: 'Ethanol',
  biodiesel: 'Biodiesel',
  phyto_oil: 'PhytoOil',
  gunk: 'LiquidGunk',
  lubricant: 'SolidLubricant',
  super_coolant: 'SuperCoolant',
  visco_gel: 'ViscoGel',
  nuclear_waste: 'NuclearWaste',
  liquid_oxygen: 'LiquidOxygen',
  liquid_hydrogen: 'LiquidHydrogen',
  liquid_methane: 'LiquidMethane',
  liquid_chlorine: 'LiquidChlorine',
  liquid_co2: 'LiquidCarbonDioxide',
  brackene: 'Milk',
  nectar: 'Nectar',
  resin: 'Resin',
  natural_resin: 'NaturalResin',
  mercury: 'Mercury',
  magma: 'Magma',
  molten_glass: 'MoltenGlass',
  liquid_sulfur: 'LiquidSulfur',
  liquid_phosphorus: 'LiquidPhosphorus',
  molten_salt: 'MoltenSalt',
  molten_copper: 'MoltenCopper',
  molten_iron: 'MoltenIron',
  molten_gold: 'MoltenGold',
  molten_aluminum: 'MoltenAluminum',
  molten_cobalt: 'MoltenCobalt',
  molten_tungsten: 'MoltenTungsten',
  molten_lead: 'MoltenLead',
  molten_steel: 'MoltenSteel',
  molten_niobium: 'MoltenNiobium',
  molten_iridium: 'MoltenIridium',
  molten_nickel: 'MoltenNickel',
  molten_uranium: 'MoltenUranium',
  molten_sucrose: 'MoltenSucrose',
  liquid_sucrose: 'MoltenSucrose',

  // Solids - Minerals & Rocks
  igneous_rock: 'IgneousRock',
  granite: 'Granite',
  sandstone: 'SandStone',
  sedimentary_rock: 'SedimentaryRock',
  mafic_rock: 'MaficRock',
  obsidian: 'Obsidian',
  shale: 'Shale',
  silt_stone: 'SiltStone',
  abyssalite: 'Katairite',
  ceramic: 'Ceramic',
  fossil: 'Fossil',
  insulation: 'SuperInsulator',
  dirt: 'Dirt',
  clay: 'Clay',
  sand: 'Sand',
  regolith: 'Regolith',
  polluted_dirt: 'Dirty',
  slime: 'SlimeMold',
  mud: 'Mud',
  polluted_mud: 'ToxicMud',
  algae: 'Algae',
  salt: 'Salt',
  bleach_stone: 'BleachStone',
  oxylite: 'OxyRock',
  lime: 'Lime',
  phosphorite: 'Phosphorite',
  fertilizer: 'Fertilizer',
  sulfur: 'Sulfur',
  bitumen: 'Bitumen',
  coal: 'Carbon',
  refined_carbon: 'RefinedCarbon',
  glass: 'Glass',
  diamond: 'Diamond',
  ice: 'Ice',
  polluted_ice: 'DirtyIce',
  brine_ice: 'BrineIce',
  snow: 'Snow',
  crushed_ice: 'CrushedIce',
  crushed_rock: 'CrushedRock',
  wood: 'WoodLog',
  plywood: 'Plywood',
  gum_wood: 'GumWood',
  plastic: 'Polypropylene',
  plastium: 'HardPolypropylene',
  rubber: 'SolidViscoGel',

  // Solids - Metal Ores
  copper_ore: 'Cuprite',
  iron_ore: 'IronOre',
  gold_amalgam: 'GoldAmalgam',
  aluminum_ore: 'AluminumOre',
  cobalt_ore: 'Cobaltite',
  wolframite: 'Wolframite',
  nickel_ore: 'NickelOre',
  cinnabar_ore: 'Cinnabar',
  uranium_ore: 'UraniumOre',
  rust: 'Rust',

  // Solids - Refined Metals & Alloys
  copper: 'Copper',
  iron: 'Iron',
  gold: 'Gold',
  aluminum: 'Aluminum',
  cobalt: 'Cobalt',
  tungsten: 'Tungsten',
  lead: 'Lead',
  steel: 'Steel',
  nickel: 'Nickel',
  niobium: 'Niobium',
  iridium: 'Iridium',
  thermium: 'TempConductorSolid',
  depleted_uranium: 'DepletedUranium',
  enriched_uranium: 'EnrichedUranium',
  refined_metal: 'Iron',

  // Special non-SimHash building tags
  reed_fiber: 'BasicFabric',
  feather_fiber: 'FeatherFiber',
  isoresin: 'SolidResin',
  tallow: 'Tallow',
  amber: 'Amber',
  peat: 'Peat',
};

/** Common extra ONI SimHashes / tags for reverse lookup display & round-trip */
const EXTRA_ONI_HASH_NAMES: string[] = [
  'BasicFabric',
  'FeatherFiber',
  'BuildingWood',
  'Brick',
  'SiltStone',
  'ZincOre',
  'Zinc',
  'Brass',
  'Bronze',
  'Bioplastic',
  'SandStone',
  'Cuprite',
  'Cobaltite',
  'Polypropylene',
  'HardPolypropylene',
  'SuperInsulator',
  'TempConductorSolid',
  'WoodLog',
  'Katairite',
  'DirtyWater',
  'Dirty',
  'DirtyIce',
  'ToxicMud',
  'SlimeMold',
  'ContaminatedOxygen',
  'Methane',
  'ChlorineGas',
  'Carbon',
  'OxyRock',
  'LiquidGunk',
  'Milk',
  'SolidResin',
  'SolidViscoGel',
];

const EXTRA_SIM_TO_MAT_ID: Record<string, string> = {
  Brick: 'ceramic',
  SiltStone: 'sedimentary_rock',
  BuildingWood: 'wood',
  Bioplastic: 'plastic',
  SolidResin: 'resin',
  Milk: 'brackene',
  DirtyWater: 'polluted_water',
  Dirty: 'polluted_dirt',
  DirtyIce: 'polluted_ice',
  ToxicMud: 'polluted_mud',
  SlimeMold: 'slime',
  ContaminatedOxygen: 'polluted_oxygen',
  Methane: 'natural_gas',
  ChlorineGas: 'chlorine',
  Carbon: 'coal',
  OxyRock: 'oxylite',
  Katairite: 'abyssalite',
  SandStone: 'sandstone',
  Cuprite: 'copper_ore',
  Cobaltite: 'cobalt_ore',
  Polypropylene: 'plastic',
  HardPolypropylene: 'plastium',
  SuperInsulator: 'insulation',
  TempConductorSolid: 'thermium',
  WoodLog: 'wood',
  BasicFabric: 'reed_fiber',
  FeatherFiber: 'feather_fiber',
};

let _initialized = false;
const _hashToMatId = new Map<number, string>();
const _hashToSimName = new Map<number, string>();
const _matIdToHash = new Map<string, number>();
const _matIdToSimName = new Map<string, string>();
const _simNameToMatId = new Map<string, string>();
const _simNameToHash = new Map<string, number>();
const _zhNameToMatId = new Map<string, string>();

function ensureInit(): void {
  if (_initialized) return;
  _initialized = true;

  const mats = getActiveMaterials(ALL_DLCS);
  // 1. Register all explicit aliases first
  for (const [matId, simName] of Object.entries(MATERIAL_ID_TO_ONI_SIM_NAME)) {
    const h = sdbmLower(simName);
    _matIdToSimName.set(matId, simName);
    _matIdToHash.set(matId, h);
    _simNameToHash.set(simName, h);
    _hashToSimName.set(h, simName);
    if (!_hashToMatId.has(h)) _hashToMatId.set(h, matId);
    if (!_simNameToMatId.has(simName)) _simNameToMatId.set(simName, matId);
  }

  // 2. Register all catalog materials via gamePrefabId (fills any not explicitly listed)
  for (const m of mats) {
    _zhNameToMatId.set(m.name, m.id);
    if (m.enName) _zhNameToMatId.set(m.enName.toLowerCase(), m.id);
    const gp = m.gamePrefabId;
    if (gp) {
      const h = sdbmLower(gp);
      if (!_matIdToSimName.has(m.id)) _matIdToSimName.set(m.id, gp);
      if (!_matIdToHash.has(m.id)) _matIdToHash.set(m.id, h);
      if (!_simNameToHash.has(gp)) _simNameToHash.set(gp, h);
      if (!_hashToSimName.has(h)) _hashToSimName.set(h, gp);
      if (!_hashToMatId.has(h)) _hashToMatId.set(h, m.id);
      if (!_simNameToMatId.has(gp)) _simNameToMatId.set(gp, m.id);
    }
  }

  // 3. Register extra fallback names
  for (const name of EXTRA_ONI_HASH_NAMES) {
    const h = sdbmLower(name);
    if (!_hashToSimName.has(h)) _hashToSimName.set(h, name);
    if (!_simNameToHash.has(name)) _simNameToHash.set(name, h);
    const mapped = EXTRA_SIM_TO_MAT_ID[name];
    if (mapped && !_hashToMatId.has(h)) _hashToMatId.set(h, mapped);
    if (mapped && !_simNameToMatId.has(name)) _simNameToMatId.set(name, mapped);
  }

  // Common colloquial Chinese aliases used in blueprint notes / automation filters
  _zhNameToMatId.set('清水', 'water');
  _zhNameToMatId.set('污水', 'polluted_water');
  _zhNameToMatId.set('污染水', 'polluted_water');
  _zhNameToMatId.set('浓盐水', 'brine');
  _zhNameToMatId.set('盐水', 'salt_water');
  _zhNameToMatId.set('超级冷却剂', 'super_coolant');
  _zhNameToMatId.set('超冷', 'super_coolant');
  _zhNameToMatId.set('粘性凝胶', 'visco_gel');
  _zhNameToMatId.set('精炼金', 'gold');
  _zhNameToMatId.set('金', 'gold');
  _zhNameToMatId.set('铁', 'iron');
  _zhNameToMatId.set('铜', 'copper');
  _zhNameToMatId.set('铝', 'aluminum');
  _zhNameToMatId.set('钴', 'cobalt');
  _zhNameToMatId.set('钨', 'tungsten');
  _zhNameToMatId.set('铅', 'lead');
  _zhNameToMatId.set('火成岩', 'igneous_rock');
  _zhNameToMatId.set('核废料', 'nuclear_waste');
  _zhNameToMatId.set('水蒸汽', 'steam');
  _zhNameToMatId.set('水蒸气', 'steam');
  _zhNameToMatId.set('泥土', 'dirt');
}

export function simHashToMaterialId(hash: number): string | null {
  ensureInit();
  return _hashToMatId.get(hash | 0) ?? null;
}

export function materialIdToSimHash(materialId: string | undefined): number | null {
  if (!materialId) return null;
  ensureInit();
  const direct = _matIdToHash.get(materialId);
  if (direct !== undefined) return direct;
  // Handle refined_metal generic fallback
  if (materialId === 'refined_metal') return _matIdToHash.get('gold') ?? sdbmLower('Gold');
  return null;
}

export function materialIdToSimName(materialId: string | undefined): string | null {
  if (!materialId) return null;
  ensureInit();
  return _matIdToSimName.get(materialId) ?? null;
}

export function simNameToMaterialId(simName: string | undefined): string | null {
  if (!simName) return null;
  ensureInit();
  return _simNameToMatId.get(simName) ?? _simNameToMatId.get(simName.trim()) ?? null;
}

export function simHashToSimName(hash: number): string | null {
  ensureInit();
  return _hashToSimName.get(hash | 0) ?? null;
}

export function elementNameZhToMaterialId(name: string | undefined): string | null {
  if (!name) return null;
  ensureInit();
  const t = name.trim();
  return _zhNameToMatId.get(t) ?? _zhNameToMatId.get(t.toLowerCase()) ?? _simNameToMatId.get(t) ?? null;
}

export function elementTagToMaterialId(tag: string | undefined): string | null {
  if (!tag) return null;
  ensureInit();
  const direct = _simNameToMatId.get(tag);
  if (direct) return direct;
  return _hashToMatId.get(sdbmLower(tag)) ?? null;
}

/** Reasonable default temperature (Celsius) when exporting Web gas/liquid cells as ElementNotes */
export function getDefaultElementTempC(materialId: string): number {
  switch (materialId) {
    case 'liquid_hydrogen':
      return -255;
    case 'liquid_oxygen':
      return -190;
    case 'liquid_methane':
      return -170;
    case 'liquid_chlorine':
      return -50;
    case 'liquid_co2':
      return -55;
    case 'steam':
      return 150;
    case 'magma':
      return 1500;
    case 'molten_glass':
      return 1200;
    case 'liquid_sulfur':
      return 140;
    case 'liquid_phosphorus':
      return 60;
    case 'molten_copper':
      return 1200;
    case 'molten_iron':
      return 1650;
    case 'molten_gold':
      return 1150;
    case 'molten_aluminum':
      return 750;
    case 'molten_cobalt':
      return 1600;
    case 'molten_tungsten':
      return 3500;
    case 'molten_lead':
      return 400;
    case 'molten_steel':
      return 2500;
    case 'molten_niobium':
      return 2550;
    case 'molten_salt':
      return 850;
    case 'sour_gas':
      return 550;
    case 'super_coolant':
      return -10;
    case 'crude_oil':
      return 80;
    case 'petroleum':
      return 120;
    case 'naphtha':
      return 60;
    case 'nuclear_waste':
      return 40;
    default:
      return 20;
  }
}
