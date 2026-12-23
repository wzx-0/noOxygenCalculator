import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '..');
const sharedDir = path.join(repoRoot, 'shared');
const catalogPath = path.join(sharedDir, 'catalog.json');
const manifestPath = path.join(sharedDir, 'icons-manifest.json');
const atlasSlotsPath = path.join(sharedDir, 'atlas-slots.json');
const bpAtlasMapPath = path.join(sharedDir, 'runtime', 'bp-atlas-map.json');
const webAtlasDir = path.join(repoRoot, 'public', 'a');
const miniappSharedDir = path.join(repoRoot, 'heybox-miniapp', 'src', 'shared-data');
const miniappPublicDir = path.join(repoRoot, 'heybox-miniapp', 'public');
const workshopCatalogPath = path.join(
  repoRoot,
  'oni-mod',
  'workshop',
  'OniModulePlanner',
  'data',
  'catalog.json',
);

export type IconCategory = 'building' | 'critter' | 'plant' | 'material' | 'geyser';

interface IconManifestEntry {
  key: string;
  category: IconCategory;
  id: string;
  name: string;
  enName: string;
  dlc: string;
  gamePrefabId: string;
  /** Relative URL path under public/ (e.g. 'icons/buildings/electrolyzer.png') */
  relativePath: string;
  /** 'ready' if an actual .webp/.png exists in public/icons, else 'placeholder' */
  status: 'ready' | 'placeholder';
  /** Actual resolved file extension when ready */
  fileExt?: 'webp' | 'png';
}

const KNOWN_PREFAB_OVERRIDES: Record<string, string> = {
  // Core buildings
  electrolyzer: 'Electrolyzer',
  hydrogen_generator: 'HydrogenGenerator',
  coal_generator: 'Generator',
  natural_gas_generator: 'MethaneGenerator',
  petroleum_generator: 'PetroleumGenerator',
  steam_turbine: 'SteamTurbine2',
  oil_refinery: 'OilRefinery',
  polymer_press: 'Polymerizer',
  water_sieve: 'WaterPurifier',
  desalinator: 'Desalinator',
  deodorizer: 'AirFilter',
  carbon_skimmer: 'CO2Scrubber',
  algae_deoxydizer: 'MineralDeoxidizer',
  algae_terrarium: 'AlgaeHabitat',
  rust_deoxidizer: 'RustDeoxidizer',
  fertilizer_synthesizer: 'FertilizerMaker',
  ethanol_distiller: 'EthanolDistillery',
  metal_refinery_steel: 'MetalRefinery',
  rock_crusher_sand: 'RockCrusher',
  kiln_carbon: 'Kiln',
  glass_forge: 'GlassForge',
  molecular_forge_thermium: 'SupermaterialRefinery',
  oxilite_refinery: 'OxyliteRefinery',
  bleach_stone_hopper: 'Chlorinator',
  sludge_press: 'SludgePress',
  gas_pump: 'GasPump',
  mini_gas_pump: 'GasMiniPump',
  liquid_pump: 'LiquidPump',
  mini_liquid_pump: 'LiquidMiniPump',
  auto_sweeper: 'SolidTransferArm',
  conveyor_loader: 'SolidConduitInbox',
  thermo_aquatuner: 'LiquidConditioner',
  thermo_regulator: 'AirConditioner',
  research_reactor: 'NuclearReactor',
  uranium_centrifuge: 'UraniumCentrifuge',
  radbolt_generator: 'HighEnergyParticleSpawner',
  diamond_press: 'DiamondPress',
  electric_grill: 'CookingStation',
  gas_range: 'GourmetCookingStation',
  microbe_musher_berry_sludge: 'MicrobeMusher',
  emulsifier_lubricant: 'MilkFatSeparator',
  plant_pulverizer_brackene: 'MilkPress',
  // Core critters
  hatch: 'Hatch',
  stone_hatch: 'HatchHard',
  smooth_hatch: 'HatchMetal',
  sage_hatch: 'HatchVeggie',
  drecko: 'Drecko',
  glossy_drecko: 'DreckoPlastic',
  slickster: 'Oilfloater',
  molten_slickster: 'OilfloaterHighTemp',
  longhair_slickster: 'OilfloaterDecor',
  pip: 'Squirrel',
  cuddle_pip: 'SquirrelHug',
  pacu: 'Pacu',
  gulp_fish: 'PacuCleaner',
  tropical_pacu: 'PacuTropical',
  pokeshell: 'Crab',
  oakshell: 'CrabWood',
  sanishell: 'CrabFreshWater',
  shine_bug: 'LightBug',
  puft: 'Puft',
  dense_puft: 'PuftOxylite',
  squeaky_puft: 'PuftBleachstone',
  puft_prince: 'PuftAlpha',
  gassy_moo: 'Moo',
  sweetle: 'DivergentBeetle',
  grubgrub: 'DivergentWorm',
  plug_slug: 'Staterpillar',
  beeta: 'BeeHive',
  flox: 'WoodDeer',
  bammoth: 'IceBelly',
  // Core plants
  plant_mealwood: 'BasicSingleHarvestPlant',
  plant_bristle_blossom: 'PrickleFlower',
  plant_dusk_cap: 'MushroomPlant',
  plant_pincha_pepper: 'SpiceVine',
  plant_sleet_wheat: 'ColdWheat',
  plant_nosh_sprout: 'BeanPlant',
  plant_waterweed: 'SeaLettuce',
  plant_arbor_tree: 'ForestTree',
  plant_oxyfern: 'Oxyfern',
  plant_balm_lily: 'SwampLily',
  plant_thimble_reed: 'BasicFabricPlant',
  plant_gas_grass: 'GasGrass',
  plant_bog_bucket: 'SwampHarvestPlant',
  plant_grubfruit: 'WormPlant',
  plant_saturn_critter_trap: 'CritterTrapPlant',
  plant_bonbon_tree: 'SpaceTree',
  plant_alveo_vera: 'BlueGrass',
  plant_pikeapple: 'HardSkinBerryPlant',
  plant_plume_squash: 'CarrotPlant',
  // Core geysers
  cool_steam_vent: 'GeyserGeneric_steam',
  steam_vent: 'GeyserGeneric_hot_steam',
  water_geyser: 'GeyserGeneric_hot_water',
  cool_slush_geyser: 'GeyserGeneric_slush_water',
  cool_salt_slush_geyser: 'GeyserGeneric_slush_salt_water',
  salt_water_geyser: 'GeyserGeneric_salt_water',
  polluted_water_vent: 'GeyserGeneric_filthy_water',
  natural_gas_geyser: 'GeyserGeneric_methane',
  hydrogen_vent: 'GeyserGeneric_hot_hydrogen',
  chlorine_gas_vent: 'GeyserGeneric_chlorine_gas',
  carbon_dioxide_geyser: 'GeyserGeneric_liquid_co2',
  carbon_dioxide_vent: 'GeyserGeneric_hot_co2',
  leaky_oil_fissure: 'GeyserGeneric_oil_drip',
  oil_reservoir: 'OilWell',
  minor_volcano: 'GeyserGeneric_small_volcano',
  volcano: 'GeyserGeneric_big_volcano',
  copper_volcano: 'GeyserGeneric_molten_copper',
  iron_volcano: 'GeyserGeneric_molten_iron',
  gold_volcano: 'GeyserGeneric_molten_gold',
  aluminum_volcano: 'GeyserGeneric_molten_aluminum',
  cobalt_volcano: 'GeyserGeneric_molten_cobalt',
  tungsten_volcano: 'GeyserGeneric_molten_tungsten',
  niobium_volcano: 'GeyserGeneric_molten_niobium',
  liquid_sulfur_geyser: 'GeyserGeneric_liquid_sulfur',
};

function toPascalCase(raw: string): string {
  return raw
    .replace(/^plant_/, '')
    .replace(/^ir_/, '')
    .replace(/[^a-zA-Z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : ''))
    .join('');
}

function inferPrefabId(category: IconCategory, id: string, enName: string, machineGroup?: string): string {
  if (KNOWN_PREFAB_OVERRIDES[id]) return KNOWN_PREFAB_OVERRIDES[id];
  if (machineGroup && KNOWN_PREFAB_OVERRIDES[machineGroup]) return KNOWN_PREFAB_OVERRIDES[machineGroup];
  if (category === 'geyser') {
    return `GeyserGeneric_${id.replace(/^ir_/, '')}`;
  }
  const cleanEn = (enName || id).split(/[(/·—]/)[0].trim();
  const pascal = toPascalCase(cleanEn || id);
  if (category === 'material') {
    return pascal; // Matches ONI SimHashes convention (e.g. Water, DirtyWater, Oxygen)
  }
  return pascal || id;
}

function categoryFolder(cat: IconCategory): string {
  switch (cat) {
    case 'building':
      return 'buildings';
    case 'critter':
      return 'critters';
    case 'plant':
      return 'plants';
    case 'material':
      return 'materials';
    case 'geyser':
      return 'geysers';
  }
}

interface AtlasSlotsDocument {
  schemaVersion: string;
  cellSize: number;
  pad: number;
  stride: number;
  cols: number;
  maxRows: number;
  slotsPerSheet: number;
  sheets: Array<{ url: string; w: number; h: number; rows: number }>;
  slots: Record<string, number>;
  trims?: Record<string, [number, number, number, number]>;
}

let atlasSlots: AtlasSlotsDocument | null = null;

function resolvePhysicalIcon(
  folder: string,
  fileBase: string,
): { status: 'ready' | 'placeholder'; relativePath: string; fileExt?: 'webp' | 'png' } {
  const iconKey = `${folder}/${fileBase}`;
  if (atlasSlots && typeof atlasSlots.slots[iconKey] === 'number') {
    const slotIdx = atlasSlots.slots[iconKey];
    const sheetIdx = Math.floor(slotIdx / atlasSlots.slotsPerSheet);
    const sheet = atlasSlots.sheets[sheetIdx];
    if (sheet) {
      return {
        status: 'ready',
        relativePath: sheet.url,
        fileExt: 'webp',
      };
    }
  }
  return {
    status: 'placeholder',
    relativePath: `icons/${folder}/${fileBase}.webp`,
  };
}

function main() {
  if (!fs.existsSync(catalogPath)) {
    throw new Error(`Missing single source of truth catalog at ${catalogPath}`);
  }
  if (!fs.existsSync(atlasSlotsPath)) {
    throw new Error(`Missing atlas slot index at ${atlasSlotsPath}. Run: python scripts/pack_atlases.py --pack-from-dirs`);
  }
  atlasSlots = JSON.parse(fs.readFileSync(atlasSlotsPath, 'utf8')) as AtlasSlotsDocument;

  const catalog = JSON.parse(fs.readFileSync(catalogPath, 'utf8'));
  const entriesByKey = new Map<string, IconManifestEntry>();

  const registerEntity = (
    category: IconCategory,
    item: {
      id: string;
      name: string;
      enName?: string;
      dlc?: string;
      machineGroup?: string;
      iconKey?: string;
      gamePrefabId?: string;
    },
  ) => {
    const folder = categoryFolder(category);
    // Multi-recipe buildings share the same physical building icon via machineGroup
    const iconFileBase = category === 'building' && item.machineGroup ? item.machineGroup : item.id;
    const iconKey = `${folder}/${iconFileBase}`;
    const prefabId =
      item.gamePrefabId || inferPrefabId(category, item.id, item.enName || item.name, item.machineGroup);

    item.iconKey = iconKey;
    item.gamePrefabId = prefabId;

    const physical = resolvePhysicalIcon(folder, iconFileBase);
    if (!entriesByKey.has(iconKey)) {
      entriesByKey.set(iconKey, {
        key: iconKey,
        category,
        id: iconFileBase,
        name: item.name,
        enName: item.enName || item.id,
        dlc: item.dlc || 'base',
        gamePrefabId: prefabId,
        relativePath: physical.relativePath,
        status: physical.status,
        ...(physical.fileExt ? { fileExt: physical.fileExt } : {}),
      });
    }
  };

  for (const m of catalog.materials || []) registerEntity('material', m);
  for (const b of catalog.buildings || []) {
    registerEntity('building', b);
    const fsIconKey = b?.foodSpec?.iconKey;
    if (typeof fsIconKey === 'string' && fsIconKey.startsWith('materials/') && !entriesByKey.has(fsIconKey)) {
      const iconFileBase = fsIconKey.slice('materials/'.length);
      const physical = resolvePhysicalIcon('materials', iconFileBase);
      entriesByKey.set(fsIconKey, {
        key: fsIconKey,
        category: 'material',
        id: iconFileBase,
        name: b.foodSpec.foodName || b.name,
        enName: b.foodSpec.enFoodName || b.enName || b.id,
        dlc: b.dlc || 'base',
        gamePrefabId: b.foodSpec.enFoodName || b.gamePrefabId || b.id,
        relativePath: physical.relativePath,
        status: physical.status,
        ...(physical.fileExt ? { fileExt: physical.fileExt } : {}),
      });
    }
  }
  for (const c of catalog.critters || []) registerEntity('critter', c);
  for (const p of catalog.plants || []) registerEntity('plant', p);
  for (const g of catalog.geysers || []) registerEntity('geyser', g);

  // Also register cooked food dish icons referenced by foodRecipes
  for (const fr of catalog.foodRecipes || []) {
    if (typeof fr.iconKey === 'string' && fr.iconKey.startsWith('materials/')) {
      const iconFileBase = fr.iconKey.slice('materials/'.length);
      const physical = resolvePhysicalIcon('materials', iconFileBase);
      if (!entriesByKey.has(fr.iconKey)) {
        entriesByKey.set(fr.iconKey, {
          key: fr.iconKey,
          category: 'material',
          id: iconFileBase,
          name: fr.name,
          enName: fr.enName || fr.id,
          dlc: fr.dlc || 'base',
          gamePrefabId: fr.enName || fr.id,
          relativePath: physical.relativePath,
          status: physical.status,
          ...(physical.fileExt ? { fileExt: physical.fileExt } : {}),
        });
      }
    }
  }

  if (catalog.industrialRev) {
    for (const m of catalog.industrialRev.materials || []) registerEntity('material', m);
    for (const b of catalog.industrialRev.buildings || []) registerEntity('building', b);
    for (const g of catalog.industrialRev.geysers || []) registerEntity('geyser', g);
  }

  // Register extra blueprint-only building icons present in atlas-slots.json (tiles, doors, bridges, sensors, logic, ranching/living)
  for (const iconKey of Object.keys(atlasSlots.slots)) {
    if (!iconKey.startsWith('buildings/') || entriesByKey.has(iconKey)) continue;
    const base = iconKey.slice('buildings/'.length);
    const physical = resolvePhysicalIcon('buildings', base);
    if (physical.status !== 'ready') continue;
    entriesByKey.set(iconKey, {
      key: iconKey,
      category: 'building',
      id: base,
      name: base,
      enName: base,
      dlc: 'base',
      gamePrefabId: base,
      relativePath: physical.relativePath,
      status: 'ready',
      fileExt: 'webp',
    });
  }

  // Write enriched canonical shared/catalog.json (full expanded SSOT for C# Mod & tooling)
  catalog.exportedAt = new Date().toISOString();
  fs.writeFileSync(catalogPath, JSON.stringify(catalog, null, 2), 'utf8');

  // Build shared/icons-manifest.json for local extraction agents
  const items = Array.from(entriesByKey.values()).sort((a, b) =>
    a.category === b.category ? a.id.localeCompare(b.id) : a.category.localeCompare(b.category),
  );
  const readyCount = items.filter((i) => i.status === 'ready').length;
  const summary = {
    total: items.length,
    ready: readyCount,
    placeholder: items.length - readyCount,
    byCategory: {
      building: items.filter((i) => i.category === 'building').length,
      critter: items.filter((i) => i.category === 'critter').length,
      plant: items.filter((i) => i.category === 'plant').length,
      material: items.filter((i) => i.category === 'material').length,
      geyser: items.filter((i) => i.category === 'geyser').length,
    },
  };
  const manifest = {
    schemaVersion: 'ONI-Icon-Manifest-1.0',
    generatedAt: new Date().toISOString(),
    baseDir: 'a',
    recommendedSizePx: atlasSlots.cellSize,
    supportedFormats: ['webp'],
    summary,
    items,
  };
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), 'utf8');

  // Build compact runtime shared/icons-index.json (atlas mode: single integer slot index per icon!)
  const atlasReadyMap: Record<string, number> = {};
  const atlasTrimsMap: Record<string, [number, number, number, number]> = {};
  for (const item of items) {
    if (item.status === 'ready' && typeof atlasSlots.slots[item.key] === 'number') {
      atlasReadyMap[item.key] = atlasSlots.slots[item.key];
      const trim =
        item.category === 'material' || item.category === 'geyser'
          ? undefined
          : atlasSlots.trims?.[item.key];
      if (trim) {
        atlasTrimsMap[item.key] = trim;
      }
    }
  }
  const iconsIndexDoc = {
    schemaVersion: 'ONI-Icon-Index-2.0',
    mode: 'atlas' as const,
    cellSize: atlasSlots.cellSize,
    pad: atlasSlots.pad,
    stride: atlasSlots.stride,
    cols: atlasSlots.cols,
    slotsPerSheet: atlasSlots.slotsPerSheet,
    sheets: atlasSlots.sheets,
    summary,
    ready: atlasReadyMap,
    trims: atlasTrimsMap,
  };
  const iconsIndexStr = JSON.stringify(iconsIndexDoc);
  const iconsIndexPath = path.join(sharedDir, 'icons-index.json');
  fs.writeFileSync(iconsIndexPath, iconsIndexStr, 'utf8');

  // Build split minified runtime JSON bundles under shared/runtime/
  const runtimeDir = path.join(sharedDir, 'runtime');
  const runtimePacksDir = path.join(runtimeDir, 'packs');
  fs.mkdirSync(runtimePacksDir, { recursive: true });

  const {
    industrialRev,
    wikiSubgraphPresets,
    dlcRouteShortcuts,
    graphExtraLinks,
    ...coreCatalog
  } = catalog;

  const coreCatalogPath = path.join(runtimeDir, 'core-catalog.json');
  const graphPackPath = path.join(runtimeDir, 'graph-pack.json');
  const irPackPath = path.join(runtimePacksDir, 'industrial_rev.pack.json');

  const graphPack = {
    schemaVersion: 'ONI-GraphPack-1.0',
    wikiSubgraphPresets: wikiSubgraphPresets || [],
    dlcRouteShortcuts: dlcRouteShortcuts || [],
    graphExtraLinks: graphExtraLinks || [],
  };

  const irPack = {
    schemaVersion: 'ONI-ContentPack-1.0',
    packId: 'industrial_rev',
    displayName: "工业革命 (Ronivan's Legacy)",
    requiresDlcs: ['base'],
    ...(industrialRev || {
      submodules: [],
      intentionalNonMassBuildings: [],
      materials: [],
      buildings: [],
      geysers: [],
      productionModules: [],
      vanillaBuildingOverrides: {},
      preferredProducerOverrides: {},
    }),
  };

  const coreJsonStr = JSON.stringify(coreCatalog);
  const graphJsonStr = JSON.stringify(graphPack);
  const irJsonStr = JSON.stringify(irPack);
  fs.writeFileSync(coreCatalogPath, coreJsonStr, 'utf8');
  fs.writeFileSync(graphPackPath, graphJsonStr, 'utf8');
  fs.writeFileSync(irPackPath, irJsonStr, 'utf8');

  // Referential integrity check across SSOT entities & machineGroups
  const allBuildingIds = new Set<string>([
    ...(catalog.buildings || []).map((b: { id: string }) => b.id),
    ...(industrialRev?.buildings || []).map((b: { id: string }) => b.id),
  ]);
  let orphanGroupRefs = 0;
  for (const grp of catalog.machineGroups || []) {
    for (const bid of grp.buildingIds || []) {
      if (!allBuildingIds.has(bid)) orphanGroupRefs += 1;
    }
  }
  if (orphanGroupRefs > 0) {
    console.warn(`[sync-catalog] Warning: ${orphanGroupRefs} machineGroup buildingIds not found in catalog.`);
  }

  // Sync to Heybox miniapp (real file copies, ZERO symlinks; only 6 atlas sheets + runtime JSON)
  if (fs.existsSync(path.join(repoRoot, 'heybox-miniapp'))) {
    const miniappRuntimeDir = path.join(miniappSharedDir, 'runtime');
    const miniappPacksDir = path.join(miniappRuntimeDir, 'packs');
    fs.mkdirSync(miniappPacksDir, { recursive: true });
    // Remove legacy unused full catalog.json & icons-manifest.json copies (miniapp consumes runtime/* + icons-index.json)
    for (const staleFile of ['catalog.json', 'icons-manifest.json']) {
      const stalePath = path.join(miniappSharedDir, staleFile);
      if (fs.existsSync(stalePath)) {
        fs.rmSync(stalePath, { force: true });
      }
    }
    fs.copyFileSync(coreCatalogPath, path.join(miniappRuntimeDir, 'core-catalog.json'));
    fs.copyFileSync(graphPackPath, path.join(miniappRuntimeDir, 'graph-pack.json'));
    fs.copyFileSync(irPackPath, path.join(miniappPacksDir, 'industrial_rev.pack.json'));
    if (fs.existsSync(bpAtlasMapPath)) {
      fs.copyFileSync(bpAtlasMapPath, path.join(miniappRuntimeDir, 'bp-atlas-map.json'));
    }
    fs.writeFileSync(path.join(miniappSharedDir, 'icons-index.json'), iconsIndexStr, 'utf8');

    // Remove legacy loose icon & blueprint folders so no duplicates bloat the bundle
    for (const legacyDir of ['icons', 'i', 'bp-sprites', 'bp-tiles', 'bp-conduits', 'bp-ports']) {
      const p = path.join(miniappPublicDir, legacyDir);
      if (fs.existsSync(p)) {
        fs.rmSync(p, { recursive: true, force: true });
      }
    }

    const miniappAtlasDir = path.join(miniappPublicDir, 'a');
    if (fs.existsSync(miniappAtlasDir)) {
      fs.rmSync(miniappAtlasDir, { recursive: true, force: true });
    }
    if (fs.existsSync(webAtlasDir)) {
      fs.cpSync(webAtlasDir, miniappAtlasDir, { recursive: true, force: true });
      const atlasCnt = fs.readdirSync(miniappAtlasDir).length;
      console.log(
        `[sync-catalog] Synced runtime split packs + atlas icons-index.json (${(iconsIndexStr.length / 1024).toFixed(1)}KB) + ${atlasCnt} atlas files -> heybox-miniapp/public/a/`,
      );
    } else {
      console.warn(`[sync-catalog] Warning: missing ${webAtlasDir}; run python scripts/pack_atlases.py`);
    }
  }

  // Sync to ONI C# Mod workshop folder if present
  if (fs.existsSync(path.dirname(workshopCatalogPath))) {
    fs.copyFileSync(catalogPath, workshopCatalogPath);
    console.log(`[sync-catalog] Synced catalog.json to oni-mod/workshop/OniModulePlanner/data/catalog.json`);
  }

  console.log(
    `[sync-catalog] SSOT ready: ${items.length} icons (${readyCount} ready) | core=${(coreJsonStr.length / 1024).toFixed(1)}KB, graph=${(graphJsonStr.length / 1024).toFixed(1)}KB, ir-pack=${(irJsonStr.length / 1024).toFixed(1)}KB, icons-index=${(iconsIndexStr.length / 1024).toFixed(1)}KB.`,
  );
}

main();
