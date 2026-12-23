import { CRITTER_MAP } from '../data/critters';
import { createDefaultGeyserInstance } from '../data/geysers';
import { COLONY_PRESETS } from '../data/presets';
import { WIKI_PLANT_MAP } from '../data/plants';
import type {
  BuildingEntry,
  ColonyMapProfile,
  ColonyModuleLink,
  DlcId,
  DuplicantConfig,
  GeyserInstance,
  ModuleCritterItem,
  ModulePlantItem,
  PlantEntry,
  RanchEntry,
  StochasticYieldMode,
  TimeUnit,
  UserCustomModule,
} from '../types/oni';
import { normalizeLegacyBuildingEntry } from '../utils/calculations';
import {
  sanitizeColonyMapProfile,
  sanitizeIncludedModules,
  sanitizeUniqueInstanceIds,
} from '../utils/ledgerSanitizer';
import { clonePlantsForDraft, cloneRanchesForDraft } from '../utils/ranchDraftMerge';
import { createBlankCustomModule } from '../utils/workbenchCalc';
import type { BlueprintDocument } from '../types/blueprint';
import { sanitizeBlueprintDocument } from '../utils/blueprint/shareCode';
import { migrateRawColonyPayload } from './stateMigrations';

export const PLANNER_JSON_VERSION = 'ONI-U60-Planner-1.1';

export interface SavedColonyState {
  enabledDlcs: DlcId[];
  timeUnit: TimeUnit;
  stochasticYieldMode?: StochasticYieldMode;
  duplicants: DuplicantConfig;
  buildings: BuildingEntry[];
  stockpiles: Record<string, number>;
  ranches: RanchEntry[];
  plants: PlantEntry[];
  plannerRanches: RanchEntry[];
  plannerPlants: PlantEntry[];
  geysers: GeyserInstance[];
  customModules: UserCustomModule[];
  activeCustomModuleId: string;
  includedModules: ColonyModuleLink[];
  includeBuildingsInLoop: boolean;
  includeRanchesInLoop: boolean;
  includePlantsInLoop: boolean;
  includeGeysersInLoop: boolean;
  activeMapId: string;
  maps: ColonyMapProfile[];
  /** Optional interactive 2D module blueprints (forward-compatible with C# Mod & legacy saves) */
  blueprints?: BlueprintDocument[];
  activeBlueprintId?: string;
}

const DEFAULT_PRESET = COLONY_PRESETS[0];

export function createEmptyDuplicants(): DuplicantConfig {
  return {
    normalCount: 0,
    bionicCount: 0,
    flydoCount: 0,
    normalOxygenModifier: 1,
    bionicPowerBankType: 'eco',
    includeDupeFoodKcal: true,
  };
}

export function defaultInitialGeysers(): GeyserInstance[] {
  return [
    createDefaultGeyserInstance('salt_water_geyser', '盐水泉 #1'),
    createDefaultGeyserInstance('iron_volcano', '铁火山 #1'),
  ];
}

export function defaultInitialCustomModules(): UserCustomModule[] {
  return [createBlankCustomModule('industrial', '我的自定义模块 #1')];
}

export function ensureMapsFromState(
  rawMaps: ColonyMapProfile[] | undefined,
  rawActiveMapId: string | undefined,
  fallback: Omit<ColonyMapProfile, 'id' | 'name'>,
): { maps: ColonyMapProfile[]; activeMapId: string } {
  if (Array.isArray(rawMaps) && rawMaps.length > 0) {
    const validId =
      rawActiveMapId && rawMaps.some((m) => m.id === rawActiveMapId)
        ? rawActiveMapId
        : rawMaps[0].id;
    return { maps: rawMaps, activeMapId: validId };
  }
  const defMap: ColonyMapProfile = {
    id: 'map-default',
    name: '类地主星',
    worldId: null,
    ...fallback,
  };
  return { maps: [defMap], activeMapId: defMap.id };
}

export function createDefaultColonyState(): SavedColonyState {
  const fallbackMods = defaultInitialCustomModules();
  const initColony = {
    duplicants: { ...DEFAULT_PRESET.duplicants },
    buildings: DEFAULT_PRESET.buildings.map((b) => ({ ...b })),
    stockpiles: { ...DEFAULT_PRESET.stockpiles },
    ranches: DEFAULT_PRESET.ranches.map((r) => ({ ...r })),
    plants: [] as PlantEntry[],
    geysers: defaultInitialGeysers(),
    includedModules: [] as ColonyModuleLink[],
    includeBuildingsInLoop: true,
    includeRanchesInLoop: true,
    includePlantsInLoop: true,
    includeGeysersInLoop: true,
  };
  const { maps, activeMapId } = ensureMapsFromState(undefined, undefined, initColony);

  return {
    enabledDlcs: ['base', 'spaced_out', 'frosty', 'bionic', 'prehistoric', 'aquatic'],
    timeUnit: 'kg_per_cycle',
    stochasticYieldMode: 'expected',
    ...initColony,
    plannerRanches: cloneRanchesForDraft(DEFAULT_PRESET.ranches),
    plannerPlants: [],
    customModules: fallbackMods,
    activeCustomModuleId: fallbackMods[0].id,
    maps,
    activeMapId,
    blueprints: [],
    activeBlueprintId: '',
  };
}

export function sanitizeLoadedColonyState(
  rawParsed: Partial<SavedColonyState> | Record<string, unknown> | null | undefined,
): SavedColonyState {
  const fallbackMods = defaultInitialCustomModules();
  const { payload: parsed } = migrateRawColonyPayload(rawParsed);
  if (
    parsed &&
    Array.isArray(parsed.enabledDlcs) &&
    parsed.duplicants &&
    Array.isArray(parsed.buildings)
  ) {
    const dlcs: DlcId[] = Array.from(
      new Set<DlcId>(
        parsed.enabledDlcs.includes('base')
          ? parsed.enabledDlcs
          : ['base', ...parsed.enabledDlcs],
      ),
    );
    const loadedMods =
      Array.isArray(parsed.customModules) && parsed.customModules.length > 0
        ? parsed.customModules.map((m) => ({
            ...m,
            buildings: Array.isArray(m.buildings)
              ? sanitizeUniqueInstanceIds(m.buildings.map(normalizeLegacyBuildingEntry), 'mb')
              : [],
          }))
        : fallbackMods;
    const activeModId =
      parsed.activeCustomModuleId && loadedMods.some((m) => m.id === parsed.activeCustomModuleId)
        ? parsed.activeCustomModuleId
        : loadedMods[0].id;
    const baseColony = {
      duplicants: parsed.duplicants,
      buildings: sanitizeUniqueInstanceIds(
        parsed.buildings.map(normalizeLegacyBuildingEntry),
        'lb',
      ),
      stockpiles: parsed.stockpiles || {},
      ranches: sanitizeUniqueInstanceIds(
        Array.isArray(parsed.ranches) ? parsed.ranches : [],
        'lr',
      ),
      plants: sanitizeUniqueInstanceIds(
        Array.isArray(parsed.plants) ? parsed.plants : [],
        'lp',
      ),
      geysers: sanitizeUniqueInstanceIds(
        Array.isArray(parsed.geysers) ? parsed.geysers : defaultInitialGeysers(),
        'lg',
      ),
      includedModules: sanitizeIncludedModules(
        Array.isArray(parsed.includedModules) ? parsed.includedModules : [],
        loadedMods,
      ),
      includeBuildingsInLoop:
        typeof parsed.includeBuildingsInLoop === 'boolean' ? parsed.includeBuildingsInLoop : true,
      includeRanchesInLoop:
        typeof parsed.includeRanchesInLoop === 'boolean' ? parsed.includeRanchesInLoop : true,
      includePlantsInLoop:
        typeof parsed.includePlantsInLoop === 'boolean'
          ? parsed.includePlantsInLoop
          : typeof parsed.includeRanchesInLoop === 'boolean'
            ? parsed.includeRanchesInLoop
            : true,
      includeGeysersInLoop:
        typeof parsed.includeGeysersInLoop === 'boolean' ? parsed.includeGeysersInLoop : true,
    };
    const ensured = ensureMapsFromState(parsed.maps, parsed.activeMapId, baseColony);
    const maps = ensured.maps.map((m) => sanitizeColonyMapProfile(m, loadedMods));
    const activeMapId = ensured.activeMapId;
    const parsedStochasticMode: StochasticYieldMode =
      parsed.stochasticYieldMode === 'conservative' || parsed.stochasticYieldMode === 'optimistic'
        ? parsed.stochasticYieldMode
        : 'expected';

    const sanitizedBlueprints: BlueprintDocument[] = Array.isArray(parsed.blueprints)
      ? parsed.blueprints
          .map((item) => sanitizeBlueprintDocument(item))
          .filter((bp): bp is BlueprintDocument => bp !== null)
      : [];
    const activeBpId =
      typeof parsed.activeBlueprintId === 'string' &&
      sanitizedBlueprints.some((b) => b.id === parsed.activeBlueprintId)
        ? parsed.activeBlueprintId
        : sanitizedBlueprints[0]?.id || '';

    return {
      enabledDlcs: dlcs,
      timeUnit: parsed.timeUnit === 'g_per_sec' ? 'g_per_sec' : 'kg_per_cycle',
      stochasticYieldMode: parsedStochasticMode,
      ...baseColony,
      plannerRanches: sanitizeUniqueInstanceIds(
        Array.isArray(parsed.plannerRanches)
          ? parsed.plannerRanches
          : cloneRanchesForDraft(baseColony.ranches),
        'draft-rn',
      ),
      plannerPlants: sanitizeUniqueInstanceIds(
        Array.isArray(parsed.plannerPlants)
          ? parsed.plannerPlants
          : clonePlantsForDraft(baseColony.plants),
        'draft-pl',
      ),
      customModules: loadedMods,
      activeCustomModuleId: activeModId,
      maps,
      activeMapId,
      blueprints: sanitizedBlueprints,
      activeBlueprintId: activeBpId,
    };
  }

  return createDefaultColonyState();
}

export function serializeColonyStateJson(state: SavedColonyState): string {
  return JSON.stringify(
    {
      version: PLANNER_JSON_VERSION,
      ...state,
    },
    null,
    2,
  );
}

export function buildModuleItemsFromRanching(
  srcRanches: RanchEntry[],
  srcPlants: PlantEntry[],
): { critters: ModuleCritterItem[]; plants: ModulePlantItem[]; requiredDlcs: DlcId[] } {
  const ts = Date.now();
  const dlcSet = new Set<DlcId>(['base']);
  const critters: ModuleCritterItem[] = srcRanches
    .filter((r) => r.count > 0 && CRITTER_MAP[r.critterId])
    .map((r, idx) => {
      const spec = CRITTER_MAP[r.critterId];
      if (spec) dlcSet.add(spec.dlc);
      return {
        uid: `uc-ranch-${ts}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
        critterId: r.critterId,
        dietId: r.dietId,
        count: r.count,
        tameHappy: r.tameHappy,
        aquaticGroomed: r.aquaticGroomed,
        happinessBonus: r.happinessBonus,
        eggMode: r.eggMode,
        incubationBoost: r.incubationBoost,
        seaquineMilkMode: r.seaquineMilkMode,
        processingOptions: r.processingOptions ? { ...r.processingOptions } : undefined,
        preferredPreyCritterId: r.preferredPreyCritterId,
        extraDiets: r.extraDiets ? r.extraDiets.map((ex) => ({ ...ex })) : undefined,
      };
    });
  const modPlants: ModulePlantItem[] = srcPlants
    .filter((p) => p.count > 0 && WIKI_PLANT_MAP[p.plantId])
    .map((p, idx) => {
      const spec = WIKI_PLANT_MAP[p.plantId];
      if (spec) dlcSet.add(spec.dlc);
      return {
        uid: `up-ranch-${ts}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
        plantId: p.plantId,
        count: p.count,
        wild: p.wild,
        flowerPot: p.flowerPot,
        critterBoost: p.critterBoost,
        farmerTouch: p.farmerTouch,
        mutation: p.mutation,
        preferredPreyCritterId: p.preferredPreyCritterId,
      };
    });
  return { critters, plants: modPlants, requiredDlcs: Array.from(dlcSet) };
}
