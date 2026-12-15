import { useEffect, useMemo, useRef, useState } from 'react';
import { ExportImportModal } from '@oni-src/components/ExportImportModal';
import { GeyserCalculatorModule } from '@oni-src/components/GeyserCalculatorModule';
import { MaterialLoopModule } from '@oni-src/components/MaterialLoopModule';
import { MaterialReferenceModule } from '@oni-src/components/MaterialReferenceModule';
import { NuclearPowerModule } from '@oni-src/components/NuclearPowerModule';
import { ProductionPlannerModule } from '@oni-src/components/ProductionPlannerModule';
import { RanchingModule } from '@oni-src/components/RanchingModule';
import { Sidebar } from '@oni-src/components/Sidebar';
import { TopControlBar } from '@oni-src/components/TopControlBar';
import { WikiGraphModule } from '@oni-src/components/WikiGraphModule';
import { MobileWorkspace } from '@oni-src/components/mobile/MobileWorkspace';
import { usePlatformMode } from '@oni-src/utils/platformMode';
import { CRITTER_MAP } from '@oni-src/data/critters';
import { createDefaultGeyserInstance } from '@oni-src/data/geysers';
import { COLONY_PRESETS } from '@oni-src/data/presets';
import {
  WIKI_PLANT_MAP,
  buildWikiGraphDataset,
  validateExternalGraphJson,
} from '@oni-src/data/wikiGraph';
import type {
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
} from '@oni-src/types/oni';
import {
  type LinkedModuleContribution,
  computeColonyBalance,
  generateMarkdownReport,
  normalizeLegacyBuildingEntry,
} from '@oni-src/utils/calculations';
import { applyResolvedTheme, resolveTheme } from '@oni-src/utils/theme';
import {
  clonePlantsForDraft,
  cloneRanchesForDraft,
  mergeDraftIntoColonyLedger,
} from '@oni-src/utils/ranchDraftMerge';
import {
  type LinkModuleToColonyResult,
  sanitizeColonyMapProfile,
  sanitizeIncludedModules,
  sanitizeUniqueInstanceIds,
} from '@oni-src/utils/ledgerSanitizer';
import { computeCustomModuleAnalysis, createBlankCustomModule } from '@oni-src/utils/workbenchCalc';
import {
  type HeyboxSessionState,
  heyboxBridge,
  readScopedJson,
  writeScopedJson,
} from './sdk/heyboxBridge';

const STATE_BUCKET = 'colony_state_v2';
const THEME_BUCKET = 'theme_pref_v1';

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

const TAB_SHORT_TITLE: Record<NavTab, string> = {
  wiki_graph: '关系导图',
  production: '模块配比',
  ranching: '动植物种养',
  geyser_calc: '间歇泉计算',
  nuclear_calc: '核电设计',
  material_loop: '殖民地总账',
  reference: '参数速查',
};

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

function createDefaultState(): SavedColonyState {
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
  };
}

function loadStateForAccount(accountKey: string): SavedColonyState {
  const fallbackMods = defaultInitialCustomModules();
  const parsed = readScopedJson<Partial<SavedColonyState>>(STATE_BUCKET, accountKey);
  if (
    parsed &&
    Array.isArray(parsed.enabledDlcs) &&
    parsed.duplicants &&
    Array.isArray(parsed.buildings)
  ) {
    const dlcs: DlcId[] = Array.from(
      new Set<DlcId>(
        parsed.enabledDlcs.includes('base') ? parsed.enabledDlcs : ['base', ...parsed.enabledDlcs],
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
    const sanitizedRawMaps = Array.isArray(parsed.maps)
      ? parsed.maps.map((m) => sanitizeColonyMapProfile(m, loadedMods))
      : undefined;
    const { maps, activeMapId } = ensureMapsFromState(
      sanitizedRawMaps,
      parsed.activeMapId,
      baseColony,
    );
    return {
      enabledDlcs: dlcs,
      timeUnit: parsed.timeUnit === 'g_per_sec' ? 'g_per_sec' : 'kg_per_cycle',
      stochasticYieldMode:
        parsed.stochasticYieldMode === 'conservative' || parsed.stochasticYieldMode === 'optimistic'
          ? parsed.stochasticYieldMode
          : 'expected',
      ...baseColony,
      plannerRanches: sanitizeUniqueInstanceIds(
        Array.isArray(parsed.plannerRanches)
          ? parsed.plannerRanches
          : cloneRanchesForDraft(baseColony.ranches),
        'pr',
      ),
      plannerPlants: sanitizeUniqueInstanceIds(
        Array.isArray(parsed.plannerPlants)
          ? parsed.plannerPlants
          : clonePlantsForDraft(baseColony.plants),
        'pp',
      ),
      customModules: loadedMods,
      activeCustomModuleId: activeModId,
      maps,
      activeMapId,
    };
  }
  return createDefaultState();
}

function loadThemeForAccount(accountKey: string): ThemePreference {
  const saved = readScopedJson<ThemePreference>(THEME_BUCKET, accountKey);
  if (saved === 'light' || saved === 'dark' || saved === 'system') return saved;
  return 'system';
}

export default function MiniApp() {
  const [session, setSession] = useState<HeyboxSessionState>(() => heyboxBridge.getState());
  const loadedAccountRef = useRef<string>(session.accountKey);
  const initial = useMemo(() => loadStateForAccount(session.accountKey), []);

  const [activeTab, setActiveTab] = useState<NavTab>('wiki_graph');
  const [graphStandalone, setGraphStandalone] = useState<boolean>(false);
  const [mobileConfigOpen, setMobileConfigOpen] = useState(false);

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

  const [themePref, setThemePref] = useState<ThemePreference>(() =>
    loadThemeForAccount(session.accountKey),
  );

  const pendingPersistRef = useRef<{ accountKey: string; payload: SavedColonyState } | null>(null);
  const persistTimerRef = useRef<number | null>(null);
  const skipNextPersistRef = useRef<boolean>(true);

  const flushPendingPersist = () => {
    if (persistTimerRef.current !== null) {
      window.clearTimeout(persistTimerRef.current);
      persistTimerRef.current = null;
    }
    if (!pendingPersistRef.current) return;
    const { accountKey, payload } = pendingPersistRef.current;
    pendingPersistRef.current = null;
    writeScopedJson(STATE_BUCKET, accountKey, payload);
  };

  // Subscribe to official Heybox SDK lifecycle & login events
  useEffect(() => {
    const unsubscribe = heyboxBridge.subscribe(setSession);
    return unsubscribe;
  }, []);

  // Reload isolated colony data whenever the Heybox accountKey changes
  useEffect(() => {
    if (session.accountKey === loadedAccountRef.current) return;
    // Commit any buffered writes for the previous account before switching
    flushPendingPersist();
    loadedAccountRef.current = session.accountKey;
    skipNextPersistRef.current = true;
    const next = loadStateForAccount(session.accountKey);
    setEnabledDlcs(next.enabledDlcs);
    setTimeUnit(next.timeUnit);
    setStochasticYieldMode(next.stochasticYieldMode ?? 'expected');
    setDuplicants(next.duplicants);
    setBuildings(next.buildings);
    setStockpiles(next.stockpiles);
    setRanches(next.ranches);
    setPlants(next.plants);
    setPlannerRanches(next.plannerRanches);
    setPlannerPlants(next.plannerPlants);
    setGeysers(next.geysers);
    setCustomModules(next.customModules);
    setActiveCustomModuleId(next.activeCustomModuleId);
    setIncludedModules(next.includedModules);
    setIncludeBuildingsInLoop(next.includeBuildingsInLoop);
    setIncludeRanchesInLoop(next.includeRanchesInLoop);
    setIncludePlantsInLoop(next.includePlantsInLoop);
    setIncludeGeysersInLoop(next.includeGeysersInLoop);
    setMaps(next.maps);
    setActiveMapId(next.activeMapId);
    setThemePref(loadThemeForAccount(session.accountKey));
  }, [session.accountKey]);

  // Apply light/dark theme + sync Heybox Host navigation bar foreground style
  useEffect(() => {
    writeScopedJson(THEME_BUCKET, session.accountKey, themePref);
    try {
      window.localStorage.setItem('oni_hb_last_theme', themePref);
    } catch {
      // Ignore storage quota errors
    }
    const applyAll = () => {
      const resolved = resolveTheme(themePref);
      applyResolvedTheme(resolved);
      void heyboxBridge.syncNavigationBarTheme(resolved);
    };
    applyAll();
    if (themePref !== 'system' || typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', applyAll);
    return () => mq.removeEventListener('change', applyAll);
  }, [themePref, session.accountKey]);

  // Defer full Wiki Graph rebuild while editing other tabs to keep ledger interactions responsive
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

  // Debounced persistence scoped to current Heybox accountKey (flushed on hide/background/account-switch)
  useEffect(() => {
    if (session.accountKey !== loadedAccountRef.current) return;
    if (skipNextPersistRef.current) {
      skipNextPersistRef.current = false;
      return;
    }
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
    pendingPersistRef.current = { accountKey: session.accountKey, payload };
    if (persistTimerRef.current !== null) {
      window.clearTimeout(persistTimerRef.current);
    }
    persistTimerRef.current = window.setTimeout(flushPendingPersist, 300);
  }, [
    session.accountKey,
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
    if (session.lifecycle === 'background') {
      flushPendingPersist();
    }
  }, [session.lifecycle]);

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
    void heyboxBridge.showToast(`已新建地图：${fresh.name}`, 'success');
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
    const targetMod = customModules.find((m) => m.id === activeCustomModuleId) || customModules[0];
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
    void heyboxBridge.showToast(`已添加到模块：${targetMod.name}`, 'success');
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
    fresh.notes = '从种养配比模块一键生成。';
    setCustomModules((prev) => [fresh, ...prev]);
    setActiveCustomModuleId(fresh.id);
    void heyboxBridge.showToast(`已创建：${fresh.name}`, 'success');
    return fresh.name;
  };

  const activeMapName = syncedMaps.find((m) => m.id === activeMapId)?.name || '类地主星';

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
        void heyboxBridge.showToast(`已重新启用「${mod.name}」并入总账`, 'success');
        return { status: 'reenabled', copies: existing.copies, moduleName: mod.name };
      }
      void heyboxBridge.showToast(`「${mod.name}」已在总账中，不会重复累加`);
      return { status: 'already_linked', copies: existing.copies, moduleName: mod.name };
    }
    setIncludedModules((prev) => {
      if (prev.some((l) => l.moduleId === moduleId)) {
        return prev.map((l) => (l.moduleId === moduleId ? { ...l, enabled: true } : l));
      }
      return [...prev, { moduleId, copies: 1, enabled: true }];
    });
    void heyboxBridge.showToast(`已按模块关联并入「${activeMapName}」总账`, 'success');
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
    void heyboxBridge.showToast(`已清空「${activeMapName}」总账`, 'success');
  };

  const handleImportModuleToColony = (
    entries: BuildingEntry[],
    requiredDlcs: DlcId[],
    extra?: { ranches?: RanchEntry[]; geysers?: GeyserInstance[] },
  ) => {
    setEnabledDlcs((prev) => Array.from(new Set<DlcId>([...prev, ...requiredDlcs])));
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
    void heyboxBridge.showToast('已导入殖民地总账', 'success');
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
    const touched = res.ranchesAdded + res.ranchesUpdated + res.plantsAdded + res.plantsUpdated;
    if (touched > 0) {
      void heyboxBridge.showToast(`已合并入「${activeMapName}」总账`, 'success');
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
    void heyboxBridge.showToast('已从总账载入草稿副本', 'success');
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
      if (Array.isArray(parsed.nodes) && Array.isArray(parsed.edges)) {
        const res = validateExternalGraphJson(raw);
        if (res.ok) {
          setCustomExternalGraph(res.dataset);
          setActiveTab('wiki_graph');
          void heyboxBridge.showToast('已载入外部关系导图', 'success');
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
      const nextCustomMods: UserCustomModule[] =
        Array.isArray(parsed.customModules) && parsed.customModules.length > 0
          ? parsed.customModules.map((m: UserCustomModule) => ({
              ...m,
              buildings: Array.isArray(m.buildings)
                ? sanitizeUniqueInstanceIds(m.buildings.map(normalizeLegacyBuildingEntry), 'mb')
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
      const importedIncludedModules = sanitizeIncludedModules(
        Array.isArray(parsed.includedModules) ? parsed.includedModules : [],
        nextCustomMods,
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
          'pr',
        ),
      );
      setPlannerPlants(
        sanitizeUniqueInstanceIds<PlantEntry>(
          Array.isArray(parsed.plannerPlants)
            ? parsed.plannerPlants
            : clonePlantsForDraft(importedPlants),
          'pp',
        ),
      );
      if (Array.isArray(parsed.geysers)) setGeysers(importedGeysers);
      if (Array.isArray(parsed.customModules) && parsed.customModules.length > 0) {
        setCustomModules(nextCustomMods);
        setActiveCustomModuleId(parsed.activeCustomModuleId || nextCustomMods[0].id);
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
        setIncludedModules(importedIncludedModules);
      }
      const importedColony = {
        duplicants: parsed.duplicants,
        buildings: importedBuildings,
        stockpiles: parsed.stockpiles || {},
        ranches: importedRanches,
        plants: importedPlants,
        geysers: importedGeysers,
        includedModules: importedIncludedModules,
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
      const sanitizedImportedMaps = Array.isArray(parsed.maps)
        ? parsed.maps.map((m: ColonyMapProfile) => sanitizeColonyMapProfile(m, nextCustomMods))
        : undefined;
      const importedMaps = ensureMapsFromState(
        sanitizedImportedMaps,
        parsed.activeMapId,
        importedColony,
      );
      setMaps(importedMaps.maps);
      setActiveMapId(importedMaps.activeMapId);
      void heyboxBridge.showToast('配置已导入', 'success');
      return { ok: true };
    } catch (e) {
      return {
        ok: false,
        error: e instanceof Error ? `解析错误：${e.message}` : 'JSON 语法错误。',
      };
    }
  };

  const platformMode = usePlatformMode(session.hostPlatform);

  if (platformMode === 'mobile') {
    return (
      <>
        <MobileWorkspace
          activeTab={activeTab}
          onSelectTab={(tab) => {
            setGraphStandalone(false);
            setActiveTab(tab);
          }}
          hostSubtitle={`${session.isHeyboxHost ? '小黑盒工坊宿主' : '本地预览模式'} · ${
            session.isLoggedIn ? '黑盒账号独立存档' : '游客本地存档'
          }`}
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
          onCopyText={(text) => heyboxBridge.writeClipboard(text)}
          hideFileDownload={session.isHeyboxHost}
        />
      </>
    );
  }

  // Desktop / Heybox PC Client — 100% Parity with Web SPA Desktop
  return (
    <div className="h-[100dvh] overflow-hidden bg-oni-bg text-oni-text flex flex-col">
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
        onToggleMobileNav={() => setMobileConfigOpen((v) => !v)}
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
            mobileOpen={mobileConfigOpen}
            onCloseMobile={() => setMobileConfigOpen(false)}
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
                onToggleStandalone={() => setGraphStandalone((prev) => !prev)}
                onImportBuildingsToColony={handleImportModuleToColony}
                includedModules={includedModules}
                onLinkModuleToColony={handleLinkModuleToColony}
                onJumpToLedger={() => {
                  setGraphStandalone(false);
                  setActiveTab('material_loop');
                }}
                externalSeed={designerSeed}
                onCopyText={(text) => heyboxBridge.writeClipboard(text)}
                hideFileDownload={session.isHeyboxHost}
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
                onImportModuleToColony={handleImportModuleToColony}
                includedModules={includedModules}
                onLinkModuleToColony={handleLinkModuleToColony}
                onJumpToLedger={() => setActiveTab('material_loop')}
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
                activeMapName={activeMapName}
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
                activeMapName={activeMapName}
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
                onNavigateTab={setActiveTab}
                onClearLedger={handleClearCurrentLedger}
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
        onCopyText={(text) => heyboxBridge.writeClipboard(text)}
        hideFileDownload={session.isHeyboxHost}
      />
    </div>
  );
}
