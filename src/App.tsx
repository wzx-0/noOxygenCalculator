import { useEffect, useMemo, useRef, useState } from 'react';
import { ExportImportModal } from './components/ExportImportModal';
import { GeyserCalculatorModule } from './components/GeyserCalculatorModule';
import { MaterialLoopModule } from './components/MaterialLoopModule';
import { MaterialReferenceModule } from './components/MaterialReferenceModule';
import { NuclearPowerModule } from './components/NuclearPowerModule';
import { ProductionPlannerModule } from './components/ProductionPlannerModule';
import { RanchingModule } from './components/RanchingModule';
import { Sidebar } from './components/Sidebar';
import { TopControlBar } from './components/TopControlBar';
import { WikiGraphModule } from './components/WikiGraphModule';
import { MobileWorkspace } from './components/mobile/MobileWorkspace';
import { usePlatformMode } from './utils/platformMode';
import { CRITTER_MAP } from './data/critters';
import { createDefaultGeyserInstance } from './data/geysers';
import { COLONY_PRESETS } from './data/presets';
import {
  WIKI_PLANT_MAP,
  buildWikiGraphDataset,
  validateExternalGraphJson,
} from './data/wikiGraph';
import {
  BuildingEntry,
  ColonyMapProfile,
  ColonyModuleLink,
  DlcId,
  DuplicantConfig,
  GeyserInstance,
  ModuleCritterItem,
  ModulePlantItem,
  NavTab,
  PlantEntry,
  RanchEntry,
  StochasticYieldMode,
  ThemePreference,
  TimeUnit,
  UserCustomModule,
  WikiGraphDataset,
} from './types/oni';
import {
  LinkedModuleContribution,
  computeColonyBalance,
  generateMarkdownReport,
  normalizeLegacyBuildingEntry,
} from './utils/calculations';
import {
  applyResolvedTheme,
  loadThemePreference,
  resolveTheme,
  saveThemePreference,
} from './utils/theme';
import {
  clonePlantsForDraft,
  cloneRanchesForDraft,
  mergeDraftIntoColonyLedger,
} from './utils/ranchDraftMerge';
import {
  type LinkModuleToColonyResult,
  sanitizeColonyMapProfile,
  sanitizeIncludedModules,
  sanitizeUniqueInstanceIds,
} from './utils/ledgerSanitizer';
import { computeCustomModuleAnalysis, createBlankCustomModule } from './utils/workbenchCalc';

const STORAGE_KEY = 'oni_u60_planner_state_v2';

interface SavedColonyState {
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
}

const DEFAULT_PRESET = COLONY_PRESETS[0];

function defaultInitialGeysers(): GeyserInstance[] {
  return [
    createDefaultGeyserInstance('salt_water_geyser', '盐水泉 #1'),
    createDefaultGeyserInstance('iron_volcano', '铁火山 #1'),
  ];
}

function defaultInitialCustomModules(): UserCustomModule[] {
  return [createBlankCustomModule('industrial', '我的自定义模块 #1')];
}

function ensureMapsFromState(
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

function loadInitialState(): SavedColonyState {
  const fallbackMods = defaultInitialCustomModules();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SavedColonyState>;
      if (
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
                  ? m.buildings.map(normalizeLegacyBuildingEntry)
                  : [],
              }))
            : fallbackMods;
        const activeModId =
          parsed.activeCustomModuleId &&
          loadedMods.some((m) => m.id === parsed.activeCustomModuleId)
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
            typeof parsed.includeBuildingsInLoop === 'boolean'
              ? parsed.includeBuildingsInLoop
              : true,
          includeRanchesInLoop:
            typeof parsed.includeRanchesInLoop === 'boolean'
              ? parsed.includeRanchesInLoop
              : true,
          includePlantsInLoop:
            typeof parsed.includePlantsInLoop === 'boolean'
              ? parsed.includePlantsInLoop
              : typeof parsed.includeRanchesInLoop === 'boolean'
                ? parsed.includeRanchesInLoop
                : true,
          includeGeysersInLoop:
            typeof parsed.includeGeysersInLoop === 'boolean'
              ? parsed.includeGeysersInLoop
              : true,
        };
        const ensured = ensureMapsFromState(parsed.maps, parsed.activeMapId, baseColony);
        const maps = ensured.maps.map((m) => sanitizeColonyMapProfile(m, loadedMods));
        const activeMapId = ensured.activeMapId;
        const parsedStochasticMode: StochasticYieldMode =
          parsed.stochasticYieldMode === 'conservative' ||
          parsed.stochasticYieldMode === 'optimistic'
            ? parsed.stochasticYieldMode
            : 'expected';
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
        };
      }
    }
  } catch {
    // Fallback to initial default map
  }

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
  };
}

function isGraphStandaloneFromUrl(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return params.get('view') === 'graph';
}

export default function App() {
  const initial = useMemo(() => loadInitialState(), []);
  const initialStandalone = useMemo(() => isGraphStandaloneFromUrl(), []);

  // Lead with Module Design & Wiki Relationship Graph as primary workspace
  const [activeTab, setActiveTab] = useState<NavTab>('wiki_graph');
  const [graphStandalone, setGraphStandalone] = useState<boolean>(initialStandalone);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [enabledDlcs, setEnabledDlcs] = useState<DlcId[]>(initial.enabledDlcs);
  const [timeUnit, setTimeUnit] = useState<TimeUnit>(initial.timeUnit);
  const [stochasticYieldMode, setStochasticYieldMode] = useState<StochasticYieldMode>(
    initial.stochasticYieldMode ?? 'expected',
  );
  const [duplicants, setDuplicants] = useState<DuplicantConfig>(initial.duplicants);
  const [buildings, setBuildings] = useState<BuildingEntry[]>(initial.buildings);
  const [stockpiles, setStockpiles] = useState<Record<string, number>>(initial.stockpiles);
  const [ranches, setRanches] = useState<RanchEntry[]>(initial.ranches);
  const [plants, setPlants] = useState<PlantEntry[]>(initial.plants);
  const [plannerRanches, setPlannerRanches] = useState<RanchEntry[]>(initial.plannerRanches);
  const [plannerPlants, setPlannerPlants] = useState<PlantEntry[]>(initial.plannerPlants);
  const [geysers, setGeysers] = useState<GeyserInstance[]>(initial.geysers);
  const [customModules, setCustomModules] = useState<UserCustomModule[]>(initial.customModules);
  const [activeCustomModuleId, setActiveCustomModuleId] = useState<string>(
    initial.activeCustomModuleId,
  );
  const [includedModules, setIncludedModules] = useState<ColonyModuleLink[]>(
    initial.includedModules,
  );
  const [includeBuildingsInLoop, setIncludeBuildingsInLoop] = useState<boolean>(
    initial.includeBuildingsInLoop,
  );
  const [includeRanchesInLoop, setIncludeRanchesInLoop] = useState<boolean>(
    initial.includeRanchesInLoop,
  );
  const [includePlantsInLoop, setIncludePlantsInLoop] = useState<boolean>(
    initial.includePlantsInLoop,
  );
  const [includeGeysersInLoop, setIncludeGeysersInLoop] = useState<boolean>(
    initial.includeGeysersInLoop,
  );
  const [maps, setMaps] = useState<ColonyMapProfile[]>(initial.maps);
  const [activeMapId, setActiveMapId] = useState<string>(initial.activeMapId);

  const [themePref, setThemePref] = useState<ThemePreference>(() => loadThemePreference());

  useEffect(() => {
    saveThemePreference(themePref);
    applyResolvedTheme(resolveTheme(themePref));
    if (themePref !== 'system' || typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => applyResolvedTheme(resolveTheme('system'));
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [themePref]);

  // Dynamically reflect user's analyzed geysers & enabled DLCs/Mods inside the compiled Wiki Graph
  // Defer full graph rebuild when user is working in other tabs to keep ledger/workbench edits snappy.
  const needWikiGraph = activeTab === 'wiki_graph' || graphStandalone;
  const cachedGraphRef = useRef<WikiGraphDataset | null>(null);
  const builtInGraph = useMemo(() => {
    if (!needWikiGraph && cachedGraphRef.current) {
      return cachedGraphRef.current;
    }
    const next = buildWikiGraphDataset(geysers, enabledDlcs);
    cachedGraphRef.current = next;
    return next;
  }, [needWikiGraph, geysers, enabledDlcs]);
  const [customExternalGraph, setCustomExternalGraph] = useState<WikiGraphDataset | null>(null);
  const activeWikiGraph = customExternalGraph || builtInGraph;

  // Cascade-prune orphan module links across active and inactive maps whenever customModules shrinks
  useEffect(() => {
    const validIds = new Set(customModules.map((m) => m.id));
    setIncludedModules((prev) => {
      const filtered = prev.filter((l) => validIds.has(l.moduleId));
      return filtered.length === prev.length ? prev : filtered;
    });
    setMaps((prev) => {
      let changed = false;
      const next = prev.map((m) => {
        const links = m.includedModules || [];
        const filtered = links.filter((l) => validIds.has(l.moduleId));
        if (filtered.length === links.length) return m;
        changed = true;
        return { ...m, includedModules: filtered };
      });
      return changed ? next : prev;
    });
  }, [customModules]);

  // Cross-module handoff from Geyser Calculator -> Wiki Module Designer
  const [designerSeed, setDesignerSeed] = useState<{
    nodeId: string;
    amount: number;
    direction: 'upstream' | 'downstream';
    nonce: number;
  } | null>(null);

  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [exportModalTab, setExportModalTab] = useState<'markdown' | 'json'>('markdown');

  const syncedMaps = useMemo(
    () =>
      maps.map((m) =>
        m.id === activeMapId
          ? {
              ...m,
              duplicants,
              buildings,
              stockpiles,
              ranches,
              plants,
              geysers,
              includedModules,
              includeBuildingsInLoop,
              includeRanchesInLoop,
              includePlantsInLoop,
              includeGeysersInLoop,
            }
          : m,
      ),
    [
      maps,
      activeMapId,
      duplicants,
      buildings,
      stockpiles,
      ranches,
      plants,
      geysers,
      includedModules,
      includeBuildingsInLoop,
      includeRanchesInLoop,
      includePlantsInLoop,
      includeGeysersInLoop,
    ],
  );

  const pendingPersistRef = useRef<SavedColonyState | null>(null);
  const persistTimerRef = useRef<number | null>(null);
  const hasMountedPersistRef = useRef(false);

  const flushPendingPersist = () => {
    if (persistTimerRef.current !== null) {
      window.clearTimeout(persistTimerRef.current);
      persistTimerRef.current = null;
    }
    if (!pendingPersistRef.current) return;
    const payload = pendingPersistRef.current;
    pendingPersistRef.current = null;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors
    }
  };

  useEffect(() => {
    const payload: SavedColonyState = {
      enabledDlcs,
      timeUnit,
      stochasticYieldMode,
      duplicants,
      buildings,
      stockpiles,
      ranches,
      plants,
      plannerRanches,
      plannerPlants,
      geysers,
      customModules,
      activeCustomModuleId,
      includedModules,
      includeBuildingsInLoop,
      includeRanchesInLoop,
      includePlantsInLoop,
      includeGeysersInLoop,
      activeMapId,
      maps: syncedMaps,
    };
    if (!hasMountedPersistRef.current) {
      hasMountedPersistRef.current = true;
      return;
    }
    pendingPersistRef.current = payload;
    if (persistTimerRef.current !== null) {
      window.clearTimeout(persistTimerRef.current);
    }
    persistTimerRef.current = window.setTimeout(flushPendingPersist, 300);
  }, [
    enabledDlcs,
    timeUnit,
    stochasticYieldMode,
    duplicants,
    buildings,
    stockpiles,
    ranches,
    plants,
    plannerRanches,
    plannerPlants,
    geysers,
    customModules,
    activeCustomModuleId,
    includedModules,
    includeBuildingsInLoop,
    includeRanchesInLoop,
    includePlantsInLoop,
    includeGeysersInLoop,
    activeMapId,
    syncedMaps,
  ]);

  useEffect(() => {
    const onHide = () => flushPendingPersist();
    const onVisChange = () => {
      if (document.visibilityState === 'hidden') flushPendingPersist();
    };
    window.addEventListener('pagehide', onHide);
    window.addEventListener('beforeunload', onHide);
    document.addEventListener('visibilitychange', onVisChange);
    return () => {
      flushPendingPersist();
      window.removeEventListener('pagehide', onHide);
      window.removeEventListener('beforeunload', onHide);
      document.removeEventListener('visibilitychange', onVisChange);
    };
  }, []);

  const handleToggleGraphStandalone = () => {
    setGraphStandalone((prev) => {
      const next = !prev;
      if (next) setActiveTab('wiki_graph');
      try {
        const url = new URL(window.location.href);
        if (next) url.searchParams.set('view', 'graph');
        else url.searchParams.delete('view');
        window.history.replaceState({}, '', url.toString());
      } catch {
        // Ignore history restrictions
      }
      return next;
    });
  };

  const linkedModuleContributions = useMemo<LinkedModuleContribution[]>(() => {
    if (!includedModules || includedModules.length === 0) return [];
    const modMap = new Map(customModules.map((m) => [m.id, m]));
    const list: LinkedModuleContribution[] = [];
    for (const link of includedModules) {
      if (!link.enabled || link.copies <= 0) continue;
      const mod = modMap.get(link.moduleId);
      if (!mod) continue;
      const wb = computeCustomModuleAnalysis(mod, 1.0, enabledDlcs, stochasticYieldMode);
      const foodKcal =
        wb.critterSummary.meatKgPerCycle * 2000 +
        wb.critterSummary.pacuFilletKgPerCycle * 1600 +
        wb.critterSummary.rawEggKgPerCycle * 2800 +
        wb.critterSummary.toughMeatKgPerCycle * 2400;
      list.push({
        moduleId: mod.id,
        name: mod.name,
        copies: link.copies,
        powerProducedW: wb.powerProducedW,
        powerConsumedW: wb.powerConsumedW,
        netHeatKdtu: wb.netHeatKdtu,
        foodKcalPerCycle: foodKcal,
        rows: wb.allRows.map((r) => ({ materialId: r.materialId, net: r.net })),
      });
    }
    return list;
  }, [includedModules, customModules, enabledDlcs, stochasticYieldMode]);

  const balance = useMemo(
    () =>
      computeColonyBalance(
        enabledDlcs,
        duplicants,
        includeBuildingsInLoop ? buildings : [],
        ranches,
        includeRanchesInLoop,
        includeGeysersInLoop ? geysers : [],
        plants,
        WIKI_PLANT_MAP,
        linkedModuleContributions,
        includePlantsInLoop,
        stochasticYieldMode,
      ),
    [
      enabledDlcs,
      duplicants,
      buildings,
      includeBuildingsInLoop,
      ranches,
      plants,
      includeRanchesInLoop,
      includePlantsInLoop,
      includeGeysersInLoop,
      geysers,
      linkedModuleContributions,
      stochasticYieldMode,
    ],
  );

  const handleToggleDlc = (dlc: DlcId) => {
    if (dlc === 'base') return;
    setEnabledDlcs((prev) =>
      prev.includes(dlc) ? prev.filter((d) => d !== dlc) : [...prev, dlc],
    );
  };

  const applyMapState = (target: ColonyMapProfile) => {
    const safeTarget = sanitizeColonyMapProfile(target, customModules);
    setActiveMapId(safeTarget.id);
    setDuplicants(
      safeTarget.duplicants || {
        normalCount: 0,
        bionicCount: 0,
        flydoCount: 0,
        normalOxygenModifier: 1,
        bionicPowerBankType: 'eco',
        includeDupeFoodKcal: true,
      },
    );
    setBuildings(safeTarget.buildings);
    setStockpiles(safeTarget.stockpiles || {});
    setRanches(safeTarget.ranches);
    setPlants(safeTarget.plants);
    setGeysers(safeTarget.geysers);
    setIncludedModules(safeTarget.includedModules || []);
    setIncludeBuildingsInLoop(safeTarget.includeBuildingsInLoop ?? true);
    setIncludeRanchesInLoop(safeTarget.includeRanchesInLoop ?? true);
    setIncludePlantsInLoop(safeTarget.includePlantsInLoop ?? safeTarget.includeRanchesInLoop ?? true);
    setIncludeGeysersInLoop(safeTarget.includeGeysersInLoop ?? true);
  };

  const handleSwitchMap = (mapId: string) => {
    const target = syncedMaps.find((m) => m.id === mapId);
    if (!target || target.id === activeMapId) return;
    setMaps(syncedMaps);
    applyMapState(target);
  };

  const handleCreateMap = (name: string) => {
    const fresh: ColonyMapProfile = {
      id: `map-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: name.trim() || `新地图 #${syncedMaps.length + 1}`,
      worldId: null,
      duplicants: {
        normalCount: 0,
        bionicCount: 0,
        flydoCount: 0,
        normalOxygenModifier: 1,
        bionicPowerBankType: 'eco',
        includeDupeFoodKcal: true,
      },
      buildings: [],
      stockpiles: {},
      ranches: [],
      plants: [],
      geysers: [],
      includedModules: [],
      includeBuildingsInLoop: true,
      includeRanchesInLoop: true,
      includePlantsInLoop: true,
      includeGeysersInLoop: true,
    };
    setMaps([...syncedMaps, fresh]);
    applyMapState(fresh);
  };

  const handleRenameMap = (mapId: string, newName: string) => {
    setMaps(syncedMaps.map((m) => (m.id === mapId ? { ...m, name: newName } : m)));
  };

  const handleDeleteMap = (mapId: string) => {
    if (syncedMaps.length <= 1) return;
    const remaining = syncedMaps.filter((m) => m.id !== mapId);
    setMaps(remaining);
    if (activeMapId === mapId && remaining[0]) {
      applyMapState(remaining[0]);
    }
  };

  const buildModuleItemsFromRanching = (
    srcRanches: RanchEntry[],
    srcPlants: PlantEntry[],
  ): { critters: ModuleCritterItem[]; plants: ModulePlantItem[]; requiredDlcs: DlcId[] } => {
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
        };
      });
    return { critters, plants: modPlants, requiredDlcs: Array.from(dlcSet) };
  };

  const handlePushRanchToCurrentModule = (
    srcRanches: RanchEntry[],
    srcPlants: PlantEntry[],
  ): string | null => {
    const { critters, plants: modPlants, requiredDlcs } = buildModuleItemsFromRanching(
      srcRanches,
      srcPlants,
    );
    if (critters.length === 0 && modPlants.length === 0) return null;
    setEnabledDlcs((prev) => Array.from(new Set<DlcId>([...prev, ...requiredDlcs])));
    const targetMod =
      customModules.find((m) => m.id === activeCustomModuleId) || customModules[0];
    if (!targetMod) return null;
    setCustomModules((prev) =>
      prev.map((m) =>
        m.id === targetMod.id
          ? {
              ...m,
              updatedAt: new Date().toISOString(),
              critters: [...m.critters, ...critters],
              plants: [...m.plants, ...modPlants],
            }
          : m,
      ),
    );
    setActiveCustomModuleId(targetMod.id);
    return targetMod.name;
  };

  const handleCreateModuleFromRanch = (
    srcRanches: RanchEntry[],
    srcPlants: PlantEntry[],
  ): string | null => {
    const { critters, plants: modPlants, requiredDlcs } = buildModuleItemsFromRanching(
      srcRanches,
      srcPlants,
    );
    if (critters.length === 0 && modPlants.length === 0) return null;
    setEnabledDlcs((prev) => Array.from(new Set<DlcId>([...prev, ...requiredDlcs])));
    const domain =
      critters.length > 0 && modPlants.length > 0
        ? 'hybrid'
        : critters.length > 0
          ? 'ranching'
          : 'farming';
    const firstCritterName = critters[0]
      ? CRITTER_MAP[critters[0].critterId]?.name.split('(')[0].trim()
      : '';
    const firstPlantName = modPlants[0]
      ? WIKI_PLANT_MAP[modPlants[0].plantId]?.name.split('(')[0].trim()
      : '';
    const modName =
      firstCritterName && firstPlantName
        ? `${firstCritterName} + ${firstPlantName} 混养模块`
        : firstCritterName
          ? `${firstCritterName} 养殖模块`
          : firstPlantName
            ? `${firstPlantName} 种植模块`
            : '养殖配比模块';
    const fresh = createBlankCustomModule(domain, modName);
    fresh.critters = critters;
    fresh.plants = modPlants;
    fresh.notes = '从「养殖消耗与动植物混养配比」按当前规则（食谱、孵化/失活/敲蛋方式、孵化加速、海马抽卵浆及副产物加工）一键生成。';
    setCustomModules((prev) => [fresh, ...prev]);
    setActiveCustomModuleId(fresh.id);
    return fresh.name;
  };

  const handleLinkModuleToColony = (
    moduleId: string,
    requiredDlcs: DlcId[],
  ): LinkModuleToColonyResult | null => {
    const mod = customModules.find((m) => m.id === moduleId);
    if (!mod) return null;
    if (requiredDlcs.length > 0) {
      setEnabledDlcs((prev) => {
        const next = Array.from(new Set<DlcId>([...prev, ...requiredDlcs]));
        return next.length === prev.length ? prev : next;
      });
    }
    const existing = includedModules.find((l) => l.moduleId === moduleId);
    if (existing) {
      if (!existing.enabled) {
        setIncludedModules((prev) =>
          prev.map((l) => (l.moduleId === moduleId ? { ...l, enabled: true } : l)),
        );
        return { status: 'reenabled', copies: existing.copies, moduleName: mod.name };
      }
      return { status: 'already_linked', copies: existing.copies, moduleName: mod.name };
    }
    setIncludedModules((prev) => {
      if (prev.some((l) => l.moduleId === moduleId)) {
        return prev.map((l) => (l.moduleId === moduleId ? { ...l, enabled: true } : l));
      }
      return [...prev, { moduleId, copies: 1, enabled: true }];
    });
    return { status: 'added', copies: 1, moduleName: mod.name };
  };

  const handleClearCurrentLedger = () => {
    setDuplicants((prev) => ({
      ...prev,
      normalCount: 0,
      bionicCount: 0,
      flydoCount: 0,
    }));
    setBuildings([]);
    setRanches([]);
    setPlants([]);
    setGeysers([]);
    setIncludedModules([]);
    setStockpiles({});
  };

  const handleImportModuleToColony = (
    entries: BuildingEntry[],
    requiredDlcs: DlcId[],
    extra?: { ranches?: RanchEntry[]; geysers?: GeyserInstance[] },
  ) => {
    setEnabledDlcs((prev) => {
      const set = new Set<DlcId>(prev);
      for (const d of requiredDlcs) set.add(d);
      return Array.from(set);
    });
    if (entries.length > 0) {
      setBuildings((prev) => sanitizeUniqueInstanceIds([...entries, ...prev], 'lb'));
    }
    if (extra?.ranches && extra.ranches.length > 0) {
      setRanches((prev) => sanitizeUniqueInstanceIds([...extra.ranches!, ...prev], 'lr'));
      setIncludeRanchesInLoop(true);
    }
    if (extra?.geysers && extra.geysers.length > 0) {
      setGeysers((prev) => sanitizeUniqueInstanceIds([...extra.geysers!, ...prev], 'lg'));
      setIncludeGeysersInLoop(true);
    }
  };

  const handleDesignModuleFromGeyser = (geyserId: string, count: number) => {
    setDesignerSeed({
      nodeId: `gey:${geyserId}`,
      amount: Math.max(1, count),
      direction: 'downstream',
      nonce: Date.now(),
    });
    setActiveTab('wiki_graph');
  };

  const handleChangeStockpile = (materialId: string, amount: number) => {
    setStockpiles((prev) => ({ ...prev, [materialId]: amount }));
  };

  const activeCustomModuleName =
    customModules.find((m) => m.id === activeCustomModuleId)?.name ||
    customModules[0]?.name ||
    '自定义模块';

  const markdownReport = useMemo(
    () =>
      exportModalOpen
        ? generateMarkdownReport(
            enabledDlcs,
            timeUnit,
            duplicants,
            buildings,
            ranches,
            balance,
            stockpiles,
          )
        : '',
    [exportModalOpen, enabledDlcs, timeUnit, duplicants, buildings, ranches, balance, stockpiles],
  );

  const handleMergeDraftToLedger = (
    draftRanches: RanchEntry[],
    draftPlants: PlantEntry[],
  ) => {
    const res = mergeDraftIntoColonyLedger(ranches, plants, draftRanches, draftPlants);
    if (res.ranchesAdded > 0 || res.ranchesUpdated > 0) {
      setRanches(res.nextRanches);
      setIncludeRanchesInLoop(true);
    }
    if (res.plantsAdded > 0 || res.plantsUpdated > 0) {
      setPlants(res.nextPlants);
      setIncludePlantsInLoop(true);
    }
    return {
      ranchesAdded: res.ranchesAdded,
      ranchesUpdated: res.ranchesUpdated,
      plantsAdded: res.plantsAdded,
      plantsUpdated: res.plantsUpdated,
    };
  };

  const handleLoadDraftFromLedger = () => {
    const nextRanches = cloneRanchesForDraft(ranches);
    const nextPlants = clonePlantsForDraft(plants);
    setPlannerRanches(nextRanches);
    setPlannerPlants(nextPlants);
    return { ranchCount: nextRanches.length, plantCount: nextPlants.length };
  };

  const jsonConfig = useMemo(
    () =>
      exportModalOpen
        ? JSON.stringify(
            {
              version: 'ONI-U60-Planner-1.1',
              enabledDlcs,
              timeUnit,
              stochasticYieldMode,
              duplicants,
              buildings,
              stockpiles,
              ranches,
              plants,
              plannerRanches,
              plannerPlants,
              geysers,
              customModules,
              activeCustomModuleId,
              includedModules,
              includeBuildingsInLoop,
              includeRanchesInLoop,
              includePlantsInLoop,
              includeGeysersInLoop,
              activeMapId,
              maps: syncedMaps,
            },
            null,
            2,
          )
        : '',
    [
      exportModalOpen,
      enabledDlcs,
      timeUnit,
      stochasticYieldMode,
      duplicants,
      buildings,
      stockpiles,
      ranches,
      plants,
      plannerRanches,
      plannerPlants,
      geysers,
      customModules,
      activeCustomModuleId,
      includedModules,
      includeBuildingsInLoop,
      includeRanchesInLoop,
      includePlantsInLoop,
      includeGeysersInLoop,
      activeMapId,
      syncedMaps,
    ],
  );

  const handleImportJson = (raw: string): { ok: boolean; error?: string } => {
    try {
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') {
        return { ok: false, error: '配置必须为合法的 JSON 对象。' };
      }
      // Also allow importing an external Wiki Graph JSON directly if user pastes it here
      if (Array.isArray(parsed.nodes) && Array.isArray(parsed.edges)) {
        const res = validateExternalGraphJson(raw);
        if (res.ok) {
          setCustomExternalGraph(res.dataset);
          setActiveTab('wiki_graph');
          return { ok: true };
        }
      }
      if (!parsed.duplicants || !Array.isArray(parsed.buildings)) {
        return { ok: false, error: '缺少必要字段（duplicants 或 buildings）。' };
      }
      const nextDlcs: DlcId[] = Array.isArray(parsed.enabledDlcs)
        ? parsed.enabledDlcs.includes('base')
          ? parsed.enabledDlcs
          : ['base', ...parsed.enabledDlcs]
        : ['base'];
      setEnabledDlcs(nextDlcs);
      if (parsed.timeUnit === 'g_per_sec' || parsed.timeUnit === 'kg_per_cycle') {
        setTimeUnit(parsed.timeUnit);
      }
      if (
        parsed.stochasticYieldMode === 'conservative' ||
        parsed.stochasticYieldMode === 'expected' ||
        parsed.stochasticYieldMode === 'optimistic'
      ) {
        setStochasticYieldMode(parsed.stochasticYieldMode);
      }
      const normalizedMods: UserCustomModule[] =
        Array.isArray(parsed.customModules) && parsed.customModules.length > 0
          ? parsed.customModules.map((m: UserCustomModule) => ({
              ...m,
              buildings: Array.isArray(m.buildings)
                ? m.buildings.map(normalizeLegacyBuildingEntry)
                : [],
            }))
          : customModules;
      const importedBuildings = sanitizeUniqueInstanceIds<BuildingEntry>(
        parsed.buildings.map(normalizeLegacyBuildingEntry),
        'lb',
      );
      const importedRanches = sanitizeUniqueInstanceIds<RanchEntry>(
        Array.isArray(parsed.ranches) ? parsed.ranches : [],
        'lr',
      );
      const importedPlants = sanitizeUniqueInstanceIds<PlantEntry>(
        Array.isArray(parsed.plants) ? parsed.plants : [],
        'lp',
      );
      const importedGeysers = sanitizeUniqueInstanceIds<GeyserInstance>(
        Array.isArray(parsed.geysers) ? parsed.geysers : geysers,
        'lg',
      );
      const importedIncludedMods = sanitizeIncludedModules(
        Array.isArray(parsed.includedModules) ? parsed.includedModules : [],
        normalizedMods,
      );
      setDuplicants(parsed.duplicants);
      setBuildings(importedBuildings);
      setStockpiles(parsed.stockpiles || {});
      setRanches(importedRanches);
      setPlants(importedPlants);
      setPlannerRanches(
        sanitizeUniqueInstanceIds<RanchEntry>(
          Array.isArray(parsed.plannerRanches)
            ? parsed.plannerRanches
            : cloneRanchesForDraft(importedRanches),
          'draft-rn',
        ),
      );
      setPlannerPlants(
        sanitizeUniqueInstanceIds<PlantEntry>(
          Array.isArray(parsed.plannerPlants)
            ? parsed.plannerPlants
            : clonePlantsForDraft(importedPlants),
          'draft-pl',
        ),
      );
      if (Array.isArray(parsed.geysers)) {
        setGeysers(importedGeysers);
      }
      if (Array.isArray(parsed.customModules) && parsed.customModules.length > 0) {
        setCustomModules(normalizedMods);
        setActiveCustomModuleId(
          parsed.activeCustomModuleId || normalizedMods[0].id,
        );
      }
      if (typeof parsed.includeBuildingsInLoop === 'boolean') {
        setIncludeBuildingsInLoop(parsed.includeBuildingsInLoop);
      }
      if (typeof parsed.includeRanchesInLoop === 'boolean') {
        setIncludeRanchesInLoop(parsed.includeRanchesInLoop);
      }
      if (typeof parsed.includePlantsInLoop === 'boolean') {
        setIncludePlantsInLoop(parsed.includePlantsInLoop);
      }
      if (typeof parsed.includeGeysersInLoop === 'boolean') {
        setIncludeGeysersInLoop(parsed.includeGeysersInLoop);
      }
      if (Array.isArray(parsed.includedModules)) {
        setIncludedModules(importedIncludedMods);
      }
      const importedColony = {
        duplicants: parsed.duplicants,
        buildings: importedBuildings,
        stockpiles: parsed.stockpiles || {},
        ranches: importedRanches,
        plants: importedPlants,
        geysers: importedGeysers,
        includedModules: importedIncludedMods,
        includeBuildingsInLoop:
          typeof parsed.includeBuildingsInLoop === 'boolean'
            ? parsed.includeBuildingsInLoop
            : includeBuildingsInLoop,
        includeRanchesInLoop:
          typeof parsed.includeRanchesInLoop === 'boolean'
            ? parsed.includeRanchesInLoop
            : includeRanchesInLoop,
        includePlantsInLoop:
          typeof parsed.includePlantsInLoop === 'boolean'
            ? parsed.includePlantsInLoop
            : includePlantsInLoop,
        includeGeysersInLoop:
          typeof parsed.includeGeysersInLoop === 'boolean'
            ? parsed.includeGeysersInLoop
            : includeGeysersInLoop,
      };
      const importedMaps = ensureMapsFromState(
        parsed.maps,
        parsed.activeMapId,
        importedColony,
      );
      setMaps(importedMaps.maps.map((m) => sanitizeColonyMapProfile(m, normalizedMods)));
      setActiveMapId(importedMaps.activeMapId);
      return { ok: true };
    } catch (e) {
      return {
        ok: false,
        error: e instanceof Error ? `解析错误：${e.message}` : 'JSON 语法错误。',
      };
    }
  };

  const platformMode = usePlatformMode('unknown');
  const activeMapName = syncedMaps.find((m) => m.id === activeMapId)?.name || '当前地图';

  if (platformMode === 'mobile') {
    return (
      <>
        <MobileWorkspace
          activeTab={activeTab}
          onSelectTab={(tab) => {
            setGraphStandalone(false);
            setActiveTab(tab);
          }}
          hostSubtitle="网页移动版 · 本地自动存档"
          enabledDlcs={enabledDlcs}
          onToggleDlc={handleToggleDlc}
          timeUnit={timeUnit}
          onChangeTimeUnit={setTimeUnit}
          stochasticYieldMode={stochasticYieldMode}
          onChangeStochasticYieldMode={setStochasticYieldMode}
          themePref={themePref}
          onChangeThemePref={setThemePref}
          maps={syncedMaps}
          activeMapId={activeMapId}
          activeMapName={activeMapName}
          onSwitchMap={handleSwitchMap}
          onCreateMap={handleCreateMap}
          onRenameMap={handleRenameMap}
          onDeleteMap={handleDeleteMap}
          onOpenExportModal={(tab) => {
            setExportModalTab(tab);
            setExportModalOpen(true);
          }}
          wikiGraphDataset={activeWikiGraph}
          customModules={customModules}
          activeCustomModuleId={activeCustomModuleId}
          activeCustomModuleName={activeCustomModuleName}
          onChangeCustomModules={setCustomModules}
          onSelectCustomModule={setActiveCustomModuleId}
          onImportModuleToColony={handleImportModuleToColony}
          onLinkModuleToColony={handleLinkModuleToColony}
          onClearLedger={handleClearCurrentLedger}
          onOpenModuleInGraph={(modId) => {
            setActiveCustomModuleId(modId);
            setGraphStandalone(false);
            setActiveTab('wiki_graph');
          }}
          designerSeed={designerSeed}
          plannerRanches={plannerRanches}
          onChangePlannerRanches={setPlannerRanches}
          plannerPlants={plannerPlants}
          onChangePlannerPlants={setPlannerPlants}
          onMergeDraftToLedger={handleMergeDraftToLedger}
          onLoadDraftFromLedger={handleLoadDraftFromLedger}
          onPushRanchToCurrentModule={handlePushRanchToCurrentModule}
          onCreateModuleFromRanch={handleCreateModuleFromRanch}
          duplicants={duplicants}
          onChangeDuplicants={setDuplicants}
          buildings={buildings}
          onChangeBuildings={setBuildings}
          ranches={ranches}
          onChangeRanches={setRanches}
          plants={plants}
          onChangePlants={setPlants}
          geysers={geysers}
          onChangeGeysers={setGeysers}
          onDesignModuleFromGeyser={handleDesignModuleFromGeyser}
          includedModules={includedModules}
          onChangeIncludedModules={setIncludedModules}
          stockpiles={stockpiles}
          onChangeStockpile={handleChangeStockpile}
          includeBuildingsInLoop={includeBuildingsInLoop}
          onToggleIncludeBuildings={setIncludeBuildingsInLoop}
          includeRanchesInLoop={includeRanchesInLoop}
          onToggleIncludeRanches={setIncludeRanchesInLoop}
          includePlantsInLoop={includePlantsInLoop}
          onToggleIncludePlants={setIncludePlantsInLoop}
          includeGeysersInLoop={includeGeysersInLoop}
          onToggleIncludeGeysers={setIncludeGeysersInLoop}
          balance={balance}
        />

        <ExportImportModal
          open={exportModalOpen}
          initialTab={exportModalTab}
          markdownReport={markdownReport}
          jsonConfig={jsonConfig}
          onImportJson={handleImportJson}
          onClose={() => setExportModalOpen(false)}
        />
      </>
    );
  }

  return (
    <div className="h-screen overflow-hidden bg-oni-bg text-oni-text flex flex-col">
      <TopControlBar
        enabledDlcs={enabledDlcs}
        onToggleDlc={handleToggleDlc}
        timeUnit={timeUnit}
        onChangeTimeUnit={setTimeUnit}
        themePref={themePref}
        onChangeThemePref={setThemePref}
        maps={syncedMaps}
        activeMapId={activeMapId}
        onSwitchMap={handleSwitchMap}
        onCreateMap={handleCreateMap}
        onRenameMap={handleRenameMap}
        onDeleteMap={handleDeleteMap}
        onOpenExportModal={(tab) => {
          setExportModalTab(tab);
          setExportModalOpen(true);
        }}
        onToggleMobileNav={() => setMobileNavOpen((o) => !o)}
      />

      <div className="flex flex-1 min-h-0 overflow-hidden">
        {!graphStandalone && (
          <Sidebar
            activeTab={activeTab}
            onSelectTab={setActiveTab}
            netPowerW={balance.netPowerW}
            netHeatKdtu={balance.netHeatKdtu}
            deficitCount={balance.deficitCount}
            enabledDlcCount={enabledDlcs.filter((d) => d !== 'industrial_rev').length}
            industrialRevEnabled={enabledDlcs.includes('industrial_rev')}
            mobileOpen={mobileNavOpen}
            onCloseMobile={() => setMobileNavOpen(false)}
          />
        )}

        <main className="flex-1 min-w-0 h-full p-4 sm:p-6 lg:p-7 overflow-y-auto overflow-x-hidden">
          <div className={graphStandalone ? 'max-w-[1720px] mx-auto' : 'max-w-[1440px] mx-auto'}>
            {(activeTab === 'wiki_graph' || graphStandalone) && (
              <WikiGraphModule
                dataset={activeWikiGraph}
                isExternalDataset={Boolean(customExternalGraph)}
                onLoadExternalDataset={(ds) => setCustomExternalGraph(ds)}
                onResetDataset={() => setCustomExternalGraph(null)}
                enabledDlcs={enabledDlcs}
                timeUnit={timeUnit}
                stochasticYieldMode={stochasticYieldMode}
                onChangeStochasticYieldMode={setStochasticYieldMode}
                analyzedGeysers={geysers}
                customModules={customModules}
                activeCustomModuleId={activeCustomModuleId}
                onChangeCustomModules={setCustomModules}
                onSelectCustomModule={setActiveCustomModuleId}
                onOpenPlannerForModule={(modId) => {
                  setActiveCustomModuleId(modId);
                  setGraphStandalone(false);
                  setActiveTab('production');
                }}
                standaloneMode={graphStandalone}
                onToggleStandalone={handleToggleGraphStandalone}
                onImportBuildingsToColony={handleImportModuleToColony}
                includedModules={includedModules}
                onLinkModuleToColony={handleLinkModuleToColony}
                onJumpToLedger={() => {
                  setGraphStandalone(false);
                  setActiveTab('material_loop');
                }}
                externalSeed={designerSeed}
              />
            )}

            {activeTab === 'production' && !graphStandalone && (
              <ProductionPlannerModule
                enabledDlcs={enabledDlcs}
                timeUnit={timeUnit}
                stochasticYieldMode={stochasticYieldMode}
                onChangeStochasticYieldMode={setStochasticYieldMode}
                analyzedGeysers={geysers}
                customModules={customModules}
                activeCustomModuleId={activeCustomModuleId}
                onChangeCustomModules={setCustomModules}
                onSelectCustomModule={setActiveCustomModuleId}
                onOpenModuleInGraph={(modId) => {
                  setActiveCustomModuleId(modId);
                  setActiveTab('wiki_graph');
                }}
                includedModules={includedModules}
                onLinkModuleToColony={handleLinkModuleToColony}
                onJumpToLedger={() => setActiveTab('material_loop')}
                onImportModuleToColony={handleImportModuleToColony}
              />
            )}

            {activeTab === 'geyser_calc' && !graphStandalone && (
              <GeyserCalculatorModule
                enabledDlcs={enabledDlcs}
                timeUnit={timeUnit}
                geysers={geysers}
                onChangeGeysers={setGeysers}
                onDesignModuleFromGeyser={handleDesignModuleFromGeyser}
              />
            )}

            {activeTab === 'nuclear_calc' && !graphStandalone && (
              <NuclearPowerModule enabledDlcs={enabledDlcs} timeUnit={timeUnit} />
            )}

            {activeTab === 'ranching' && !graphStandalone && (
              <RanchingModule
                enabledDlcs={enabledDlcs}
                timeUnit={timeUnit}
                ranches={plannerRanches}
                onChangeRanches={setPlannerRanches}
                plants={plannerPlants}
                onChangePlants={setPlannerPlants}
                activeMapName={syncedMaps.find((m) => m.id === activeMapId)?.name || '当前地图'}
                ledgerRanchCount={ranches.length}
                ledgerPlantCount={plants.length}
                onMergeDraftToLedger={handleMergeDraftToLedger}
                onLoadDraftFromLedger={handleLoadDraftFromLedger}
                onJumpToLedger={() => setActiveTab('material_loop')}
                activeCustomModuleName={activeCustomModuleName}
                onPushRanchToCurrentModule={handlePushRanchToCurrentModule}
                onCreateModuleFromRanch={handleCreateModuleFromRanch}
                onJumpToWorkbench={() => setActiveTab('production')}
              />
            )}

            {activeTab === 'material_loop' && !graphStandalone && (
              <MaterialLoopModule
                enabledDlcs={enabledDlcs}
                timeUnit={timeUnit}
                stochasticYieldMode={stochasticYieldMode}
                onChangeStochasticYieldMode={setStochasticYieldMode}
                activeMapName={syncedMaps.find((m) => m.id === activeMapId)?.name || '当前地图'}
                duplicants={duplicants}
                onChangeDuplicants={setDuplicants}
                buildings={buildings}
                onChangeBuildings={setBuildings}
                ranches={ranches}
                onChangeRanches={setRanches}
                plants={plants}
                onChangePlants={setPlants}
                geysers={geysers}
                onChangeGeysers={setGeysers}
                customModules={customModules}
                includedModules={includedModules}
                onChangeIncludedModules={setIncludedModules}
                onOpenModuleInWorkbench={(modId) => {
                  setActiveCustomModuleId(modId);
                  setActiveTab('production');
                }}
                stockpiles={stockpiles}
                onChangeStockpile={handleChangeStockpile}
                includeBuildingsInLoop={includeBuildingsInLoop}
                onToggleIncludeBuildings={setIncludeBuildingsInLoop}
                includeRanchesInLoop={includeRanchesInLoop}
                onToggleIncludeRanches={setIncludeRanchesInLoop}
                includePlantsInLoop={includePlantsInLoop}
                onToggleIncludePlants={setIncludePlantsInLoop}
                ranchCount={ranches.length}
                plantCount={plants.length}
                includeGeysersInLoop={includeGeysersInLoop}
                onToggleIncludeGeysers={setIncludeGeysersInLoop}
                geyserCount={geysers.reduce((sum, g) => sum + g.count, 0)}
                balance={balance}
                onClearLedger={handleClearCurrentLedger}
                onNavigateTab={setActiveTab}
              />
            )}

            {activeTab === 'reference' && !graphStandalone && (
              <MaterialReferenceModule enabledDlcs={enabledDlcs} />
            )}
          </div>
        </main>
      </div>

      <ExportImportModal
        open={exportModalOpen}
        initialTab={exportModalTab}
        markdownReport={markdownReport}
        jsonConfig={jsonConfig}
        onImportJson={handleImportJson}
        onClose={() => setExportModalOpen(false)}
      />
    </div>
  );
}
