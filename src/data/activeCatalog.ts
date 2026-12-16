import { BUILDINGS, BUILDING_MAP } from './buildings';
import {
  getAllLoadedContentPacks,
  getContentPackRegistryVersion,
  getLoadedContentPack,
  subscribeContentPacks,
} from './contentPackRegistry';
import { GEYSERS, GEYSER_MAP } from './geysers';
import { MATERIALS, MATERIAL_MAP } from './materials';
import { PRODUCTION_MODULES } from './modules';
import { type RawMachineGroup, SHARED_CATALOG } from './sharedCatalog';
import type {
  BuildingRecipe,
  DlcId,
  GeyserSpec,
  MaterialItem,
  ProductionModuleTemplate,
} from '../types/oni';

export type { RawMachineGroup };

export function isIndustrialRevEnabled(enabledDlcs?: DlcId[]): boolean {
  return Boolean(enabledDlcs && enabledDlcs.includes('industrial_rev'));
}

/**
 * Canonical multi-recipe machine groups loaded from SSOT (shared/catalog.json -> core-catalog.json).
 * Zero duplicated hardcoded building lists between TypeScript and C#.
 */
export const BUILDING_RECIPE_GROUPS: RawMachineGroup[] = SHARED_CATALOG.machineGroups || [];

const BUILDING_TO_GROUP_MAP: Record<string, RawMachineGroup> = {};
const GROUP_BY_ID_MAP: Record<string, RawMachineGroup> = {};
const CATALOG_MACHINE_GROUP_IDS = new Set<string>();

/** Fallback universal lookups kept in sync across dynamically loaded ContentPacks */
export const ALL_MATERIAL_MAP: Record<string, MaterialItem> = { ...MATERIAL_MAP };
export const ALL_BUILDING_MAP: Record<string, BuildingRecipe> = { ...BUILDING_MAP };
export const ALL_GEYSER_MAP: Record<string, GeyserSpec> = { ...GEYSER_MAP };

const ACTIVE_MATERIALS_CACHE = new Map<string, MaterialItem[]>();
const ACTIVE_MATERIAL_MAP_CACHE = new Map<string, Record<string, MaterialItem>>();
const ACTIVE_BUILDINGS_CACHE = new Map<string, BuildingRecipe[]>();
const ACTIVE_BUILDING_MAP_CACHE = new Map<string, Record<string, BuildingRecipe>>();
const ACTIVE_GEYSERS_CACHE = new Map<string, GeyserSpec[]>();
const ACTIVE_GEYSER_MAP_CACHE = new Map<string, Record<string, GeyserSpec>>();
const ACTIVE_MODULES_CACHE = new Map<string, ProductionModuleTemplate[]>();
const RECIPE_GROUP_INFO_CACHE = new Map<string, Map<string, BuildingRecipeGroupInfo | null>>();

function rebuildUniversalIndexes() {
  for (const k of Object.keys(ALL_MATERIAL_MAP)) delete ALL_MATERIAL_MAP[k];
  for (const k of Object.keys(ALL_BUILDING_MAP)) delete ALL_BUILDING_MAP[k];
  for (const k of Object.keys(ALL_GEYSER_MAP)) delete ALL_GEYSER_MAP[k];
  for (const k of Object.keys(BUILDING_TO_GROUP_MAP)) delete BUILDING_TO_GROUP_MAP[k];
  for (const k of Object.keys(GROUP_BY_ID_MAP)) delete GROUP_BY_ID_MAP[k];
  CATALOG_MACHINE_GROUP_IDS.clear();

  Object.assign(ALL_MATERIAL_MAP, MATERIAL_MAP);
  Object.assign(ALL_GEYSER_MAP, GEYSER_MAP);

  const packs = getAllLoadedContentPacks();
  const mergedOverrides: Record<string, Partial<BuildingRecipe>> = {};
  for (const pack of packs) {
    for (const m of pack.materials) ALL_MATERIAL_MAP[m.id] = m;
    for (const g of pack.geysers || []) ALL_GEYSER_MAP[g.id] = g;
    Object.assign(mergedOverrides, pack.vanillaBuildingOverrides || {});
  }

  for (const b of BUILDINGS) {
    const ov = mergedOverrides[b.id];
    const resolved = ov ? { ...b, ...ov } : b;
    ALL_BUILDING_MAP[resolved.id] = resolved;
    if (resolved.machineGroup) CATALOG_MACHINE_GROUP_IDS.add(resolved.machineGroup);
  }
  for (const pack of packs) {
    for (const b of pack.buildings) {
      ALL_BUILDING_MAP[b.id] = b;
      if (b.machineGroup) CATALOG_MACHINE_GROUP_IDS.add(b.machineGroup);
    }
  }

  const allGroups: RawMachineGroup[] = [...BUILDING_RECIPE_GROUPS];
  for (const pack of packs) {
    if (pack.machineGroups) allGroups.push(...pack.machineGroups);
  }
  for (const grp of allGroups) {
    GROUP_BY_ID_MAP[grp.groupId] = grp;
    for (const bid of grp.buildingIds) {
      BUILDING_TO_GROUP_MAP[bid] = grp;
    }
  }

  ACTIVE_MATERIALS_CACHE.clear();
  ACTIVE_MATERIAL_MAP_CACHE.clear();
  ACTIVE_BUILDINGS_CACHE.clear();
  ACTIVE_BUILDING_MAP_CACHE.clear();
  ACTIVE_GEYSERS_CACHE.clear();
  ACTIVE_GEYSER_MAP_CACHE.clear();
  ACTIVE_MODULES_CACHE.clear();
  RECIPE_GROUP_INFO_CACHE.clear();
}

subscribeContentPacks(rebuildUniversalIndexes);
rebuildUniversalIndexes();

function getEnabledLoadedPacks(enabledDlcs?: DlcId[]) {
  const loaded = getAllLoadedContentPacks();
  if (loaded.length === 0) return [];
  if (!enabledDlcs) return [];
  const enabledSet = new Set<string>(enabledDlcs);
  return loaded.filter(
    (pack) =>
      enabledSet.has(pack.packId) ||
      // Custom external packs not tied to an official DLC toggle stay active once registered
      pack.packId !== 'industrial_rev',
  );
}

export function getDlcCatalogKey(enabledDlcs?: DlcId[]): string {
  const ver = getContentPackRegistryVersion();
  const dlcPart =
    !enabledDlcs || enabledDlcs.length === 0
      ? '__default__'
      : enabledDlcs.length === 1
        ? enabledDlcs[0]
        : Array.from(new Set(enabledDlcs)).sort().join(',');
  return ver > 0 ? `${dlcPart}|p${ver}` : dlcPart;
}

export function getActiveMaterials(enabledDlcs?: DlcId[]): MaterialItem[] {
  const packs = getEnabledLoadedPacks(enabledDlcs);
  if (packs.length === 0) return MATERIALS;
  const key = getDlcCatalogKey(enabledDlcs);
  const cached = ACTIVE_MATERIALS_CACHE.get(key);
  if (cached) return cached;
  const merged = [...MATERIALS];
  for (const p of packs) merged.push(...p.materials);
  ACTIVE_MATERIALS_CACHE.set(key, merged);
  return merged;
}

export function getActiveMaterialMap(enabledDlcs?: DlcId[]): Record<string, MaterialItem> {
  const packs = getEnabledLoadedPacks(enabledDlcs);
  if (packs.length === 0) return MATERIAL_MAP;
  const key = getDlcCatalogKey(enabledDlcs);
  const cached = ACTIVE_MATERIAL_MAP_CACHE.get(key);
  if (cached) return cached;
  const map: Record<string, MaterialItem> = { ...MATERIAL_MAP };
  for (const p of packs) {
    for (const m of p.materials) map[m.id] = m;
  }
  ACTIVE_MATERIAL_MAP_CACHE.set(key, map);
  return map;
}

function areBuildingMaterialsEnabled(
  b: BuildingRecipe,
  enabledSet: Set<DlcId>,
  matMap: Record<string, MaterialItem>,
): boolean {
  // Only enforce material-DLC compatibility for buildings whose own DLC is active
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

export function getActiveBuildings(enabledDlcs?: DlcId[]): BuildingRecipe[] {
  const packs = getEnabledLoadedPacks(enabledDlcs);
  if (!enabledDlcs && packs.length === 0) return BUILDINGS;
  const cacheKey = getDlcCatalogKey(enabledDlcs);
  const cached = ACTIVE_BUILDINGS_CACHE.get(cacheKey);
  if (cached) return cached;

  let baseList: BuildingRecipe[];
  if (packs.length === 0) {
    baseList = BUILDINGS;
  } else {
    const overrides: Record<string, Partial<BuildingRecipe>> = {};
    for (const p of packs) {
      Object.assign(overrides, p.vanillaBuildingOverrides || {});
    }
    baseList = BUILDINGS.map((b) => {
      const ov = overrides[b.id];
      return ov ? { ...b, ...ov } : b;
    });
    for (const p of packs) {
      baseList.push(...p.buildings);
    }
  }

  if (!enabledDlcs) {
    ACTIVE_BUILDINGS_CACHE.set(cacheKey, baseList);
    return baseList;
  }

  const enabledSet = new Set<DlcId>(enabledDlcs);
  const matMap = getActiveMaterialMap(enabledDlcs);
  const filtered = baseList.filter((b) => areBuildingMaterialsEnabled(b, enabledSet, matMap));
  ACTIVE_BUILDINGS_CACHE.set(cacheKey, filtered);
  return filtered;
}

export function getActiveBuildingMap(enabledDlcs?: DlcId[]): Record<string, BuildingRecipe> {
  if (!enabledDlcs && getAllLoadedContentPacks().length === 0) return BUILDING_MAP;
  const cacheKey = getDlcCatalogKey(enabledDlcs);
  const cached = ACTIVE_BUILDING_MAP_CACHE.get(cacheKey);
  if (cached) return cached;
  const list = getActiveBuildings(enabledDlcs);
  const map = Object.fromEntries(list.map((b) => [b.id, b]));
  ACTIVE_BUILDING_MAP_CACHE.set(cacheKey, map);
  return map;
}

export function getActiveGeysers(enabledDlcs?: DlcId[]): GeyserSpec[] {
  const packs = getEnabledLoadedPacks(enabledDlcs);
  if (packs.length === 0) return GEYSERS;
  const key = getDlcCatalogKey(enabledDlcs);
  const cached = ACTIVE_GEYSERS_CACHE.get(key);
  if (cached) return cached;
  const merged = [...GEYSERS];
  for (const p of packs) {
    if (p.geysers) merged.push(...p.geysers);
  }
  ACTIVE_GEYSERS_CACHE.set(key, merged);
  return merged;
}

export function getActiveGeyserMap(enabledDlcs?: DlcId[]): Record<string, GeyserSpec> {
  const packs = getEnabledLoadedPacks(enabledDlcs);
  if (packs.length === 0) return GEYSER_MAP;
  const key = getDlcCatalogKey(enabledDlcs);
  const cached = ACTIVE_GEYSER_MAP_CACHE.get(key);
  if (cached) return cached;
  const map: Record<string, GeyserSpec> = { ...GEYSER_MAP };
  for (const p of packs) {
    for (const g of p.geysers || []) map[g.id] = g;
  }
  ACTIVE_GEYSER_MAP_CACHE.set(key, map);
  return map;
}

export function getActiveProductionModules(enabledDlcs?: DlcId[]): ProductionModuleTemplate[] {
  const packs = getEnabledLoadedPacks(enabledDlcs);
  if (packs.length === 0) return PRODUCTION_MODULES;
  const key = getDlcCatalogKey(enabledDlcs);
  const cached = ACTIVE_MODULES_CACHE.get(key);
  if (cached) return cached;
  const merged = [...PRODUCTION_MODULES];
  for (const p of packs) {
    if (p.productionModules) merged.push(...p.productionModules);
  }
  ACTIVE_MODULES_CACHE.set(key, merged);
  return merged;
}

export function getVanillaBuildingBaseline(buildingId: string): BuildingRecipe | undefined {
  return BUILDING_MAP[buildingId];
}

export function getOverriddenVanillaBuildingIds(): string[] {
  const irPack = getLoadedContentPack('industrial_rev');
  const ids = new Set<string>(Object.keys(irPack?.vanillaBuildingOverrides || {}));
  for (const p of getAllLoadedContentPacks()) {
    for (const k of Object.keys(p.vanillaBuildingOverrides || {})) ids.add(k);
  }
  return Array.from(ids);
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
 * Returns the switchable recipe group for a given buildingId, filtered to currently active DLCs/ContentPacks.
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

  if (grp) {
    for (const id of grp.buildingIds) {
      tryPush(activeMap[id]);
    }
  }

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
